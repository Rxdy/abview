import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from '@japa/runner'
import { google } from 'googleapis'
import GoogleCalendarService from '#services/calendar'

const fakeEvent = (overrides: Partial<any> = {}) => ({
  id: 'evt-1',
  summary: 'Réunion',
  start: { dateTime: '2026-01-01T10:00:00Z' },
  end: { dateTime: '2026-01-01T11:00:00Z' },
  description: 'Desc',
  location: 'Bureau',
  ...overrides,
})

test.group('GoogleCalendarService', (group) => {
  let originalCalendar: typeof google.calendar

  group.each.setup(() => {
    originalCalendar = google.calendar
    return () => {
      google.calendar = originalCalendar
    }
  })

  /** Service dont les archives vont dans un dossier temporaire (jamais dans le dépôt). */
  function serviceTemporaire() {
    const service = new GoogleCalendarService()
    service.dossierArchives = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-archives-'))
    return service
  }

  function mockCalendarApi(listImpl: (params: any) => Promise<any>) {
    google.calendar = (() => ({
      events: { list: listImpl },
    })) as unknown as typeof google.calendar
  }

  test('listEvents transforme les événements Google Calendar', async ({ assert }) => {
    mockCalendarApi(async () => ({ data: { items: [fakeEvent()] } }))

    const service = new GoogleCalendarService()
    const events = await service.listEvents()

    assert.lengthOf(events, 1)
    assert.equal(events[0].id, 'evt-1')
    assert.equal(events[0].summary, 'Réunion')
    assert.equal(events[0].start, '2026-01-01T10:00:00Z')
  })

  test('listEvents transmet la catégorie privée et la couleur Google', async ({ assert }) => {
    mockCalendarApi(async () => ({
      data: {
        items: [
          fakeEvent({
            extendedProperties: { private: { categorie: 'travail', planning_relay: 'x' } },
            colorId: '3',
          }),
          fakeEvent({ id: 'evt-sans' }),
        ],
      },
    }))

    const events = await new GoogleCalendarService().listEvents()

    assert.equal(events[0].categorie, 'travail')
    assert.equal(events[0].couleur, '3')
    assert.isNull(events[1].categorie)
    assert.isNull(events[1].couleur)
  })

  test('listEvents gère les événements sans champs optionnels', async ({ assert }) => {
    mockCalendarApi(async () => ({
      data: {
        items: [
          {
            id: 'evt-2',
            start: { date: '2026-01-02' },
            end: { date: '2026-01-03' },
          },
        ],
      },
    }))

    const service = new GoogleCalendarService()
    const events = await service.listEvents()

    assert.equal(events[0].summary, '')
    assert.equal(events[0].description, '')
    assert.equal(events[0].location, '')
    assert.equal(events[0].start, '2026-01-02')
  })

  test('listEvents retourne un tableau vide si pas d’items', async ({ assert }) => {
    mockCalendarApi(async () => ({ data: {} }))

    const service = new GoogleCalendarService()
    const events = await service.listEvents()

    assert.deepEqual(events, [])
  })

  test('listEvents met en cache et ne refait pas d’appel avant expiration', async ({ assert }) => {
    let callCount = 0
    mockCalendarApi(async () => {
      callCount++
      return { data: { items: [fakeEvent()] } }
    })

    const service = new GoogleCalendarService()
    await service.listEvents()
    await service.listEvents()

    assert.equal(callCount, 1)
  })

  test('listEvents revérifie Google après 30 s, pas avant', async ({ assert }) => {
    let callCount = 0
    mockCalendarApi(async () => {
      callCount++
      return { data: { items: [fakeEvent()] } }
    })

    const service = new GoogleCalendarService()
    await service.listEvents()
    ;(service as any).lastRefresh = Date.now() - 20_000
    await service.listEvents()
    assert.equal(callCount, 1, 'à 20 s : encore le cache')
    ;(service as any).lastRefresh = Date.now() - 31_000
    await service.listEvents()
    assert.equal(callCount, 2, 'à 31 s : nouvel appel Google')
  })

  test('des requêtes simultanées partagent un seul appel Google', async ({ assert }) => {
    let callCount = 0
    mockCalendarApi(async () => {
      callCount++
      await new Promise((r) => setTimeout(r, 20))
      return { data: { items: [fakeEvent()] } }
    })

    const service = new GoogleCalendarService()
    await Promise.all([service.listEvents(), service.listEvents(), service.listEvents()])
    assert.equal(callCount, 1)
  })

  test('listPastYearEvents archive l’année civile écoulée puis relit l’archive sans rappeler Google', async ({
    assert,
  }) => {
    const appels: any[] = []
    mockCalendarApi(async (params) => {
      appels.push(params)
      return { data: { items: [fakeEvent()] } }
    })

    const service = serviceTemporaire()
    const annee = new Date().getFullYear() - 1
    const premiers = await service.listPastYearEvents()
    const seconds = await service.listPastYearEvents()

    assert.equal(appels.length, 1)
    assert.deepEqual(seconds, premiers)
    // L'année civile écoulée, du 1er janvier au 1er janvier suivant
    assert.equal(appels[0].timeMin, new Date(annee, 0, 1).toISOString())
    assert.equal(appels[0].timeMax, new Date(annee + 1, 0, 1).toISOString())
    assert.isTrue(fs.existsSync(path.join(service.dossierArchives, `events-${annee}.json`)))
  })

  test('archiveYearEvents suit les pages de résultats de Google', async ({ assert }) => {
    mockCalendarApi(async (params) =>
      params.pageToken
        ? { data: { items: [fakeEvent({ id: 'page-2' })] } }
        : { data: { items: [fakeEvent({ id: 'page-1' })], nextPageToken: 'suite' } }
    )

    const evenements = await serviceTemporaire().archiveYearEvents(2026)

    assert.deepEqual(
      evenements.map((e) => e.id),
      ['page-1', 'page-2']
    )
  })

  test('une archive illisible est refaite', async ({ assert }) => {
    mockCalendarApi(async () => ({ data: { items: [fakeEvent()] } }))
    const service = serviceTemporaire()
    const annee = new Date().getFullYear() - 1
    fs.writeFileSync(path.join(service.dossierArchives, `events-${annee}.json`), '{ pas du json')

    const evenements = await service.listPastYearEvents()

    assert.lengthOf(evenements, 1)
  })

  test('archiverSiNecessaire : le 31 décembre archive l’année, un jour ordinaire ne fait rien', async ({
    assert,
  }) => {
    let appels = 0
    mockCalendarApi(async () => {
      appels++
      return { data: { items: [fakeEvent()] } }
    })
    const service = serviceTemporaire()

    assert.isFalse(await service.archiverSiNecessaire(new Date(2026, 5, 15)))
    assert.equal(appels, 0)
    assert.isTrue(await service.archiverSiNecessaire(new Date(2026, 11, 31, 23, 10)))
    assert.isTrue(fs.existsSync(path.join(service.dossierArchives, 'events-2026.json')))
  })

  test('archiverSiNecessaire : le 1er janvier, une archive d’avant minuit est refaite une fois', async ({
    assert,
  }) => {
    mockCalendarApi(async () => ({ data: { items: [fakeEvent()] } }))
    const service = serviceTemporaire()
    const fichier = path.join(service.dossierArchives, 'events-2026.json')
    fs.writeFileSync(fichier, '[]')
    // Archive datée du 31 décembre
    fs.utimesSync(fichier, new Date(2026, 11, 31, 22), new Date(2026, 11, 31, 22))

    assert.isTrue(await service.archiverSiNecessaire(new Date(2027, 0, 1, 0, 5)))
    // Archive désormais récente : plus de rappel
    fs.utimesSync(fichier, new Date(2027, 0, 1, 0, 6), new Date(2027, 0, 1, 0, 6))
    assert.isFalse(await service.archiverSiNecessaire(new Date(2027, 0, 1, 3)))
  })

  test('listEvents gère un événement sans start ni end', async ({ assert }) => {
    mockCalendarApi(async () => ({ data: { items: [{ id: 'evt-3', summary: 'Sans dates' }] } }))

    const service = new GoogleCalendarService()
    const events = await service.listEvents()

    assert.equal(events[0].start, '')
    assert.equal(events[0].end, '')
  })

  test('listPastYearEvents applique les valeurs par défaut sur les champs manquants', async ({
    assert,
  }) => {
    mockCalendarApi(async () => ({
      data: {
        items: [{ id: 'evt-4', start: { date: '2025-06-01' }, end: { date: '2025-06-02' } }],
      },
    }))

    const service = serviceTemporaire()
    const events = await service.listPastYearEvents()

    assert.equal(events[0].summary, '')
    assert.equal(events[0].start, '2025-06-01')
    assert.equal(events[0].end, '2025-06-02')
    assert.equal(events[0].description, '')
    assert.equal(events[0].location, '')
  })

  test('listPastYearEvents retourne un tableau vide si pas d’items', async ({ assert }) => {
    mockCalendarApi(async () => ({ data: {} }))

    const service = serviceTemporaire()
    const events = await service.listPastYearEvents()

    assert.deepEqual(events, [])
  })

  test('getLastRefresh retourne null avant le premier fetch', ({ assert }) => {
    const service = new GoogleCalendarService()
    assert.isNull(service.getLastRefresh())
  })

  test('getLastRefresh retourne une date après un fetch', async ({ assert }) => {
    mockCalendarApi(async () => ({ data: { items: [] } }))

    const service = new GoogleCalendarService()
    await service.listEvents()

    assert.instanceOf(service.getLastRefresh(), Date)
  })
})
