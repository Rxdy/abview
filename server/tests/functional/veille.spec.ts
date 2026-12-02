import { test } from '@japa/runner'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import VeilleService from '#services/veille'

const AUTH = { Authorization: 'Bearer secret-de-test' }

// L'état de la veille vit dans un fichier du volume des données : chaque test a le sien.
test.group('Mode veille', (group) => {
  const jetonOrigine = process.env.ABVIEW_ADMIN_TOKEN
  const donneesOrigine = process.env.DONNEES_DIR
  let dossier: string

  group.each.setup(() => {
    dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-veille-'))
    process.env.DONNEES_DIR = dossier
    process.env.ABVIEW_ADMIN_TOKEN = 'secret-de-test'
    return async () => {
      fs.rmSync(dossier, { recursive: true, force: true })
      if (jetonOrigine === undefined) delete process.env.ABVIEW_ADMIN_TOKEN
      else process.env.ABVIEW_ADMIN_TOKEN = jetonOrigine
      if (donneesOrigine === undefined) delete process.env.DONNEES_DIR
      else process.env.DONNEES_DIR = donneesOrigine
    }
  })

  const regler = async (client: any, actif: boolean) => {
    const r = await client.put('/veille').headers(AUTH).json({ actif })
    r.assertStatus(200)
    return r.body()
  }

  test('par défaut l’écran est en mode normal', async ({ client, assert }) => {
    const r = await client.get('/veille')
    r.assertStatus(200)
    assert.deepEqual(r.body(), { actif: false, depuis: null, expireLe: null })
  })

  test('on active puis on désactive : l’état suit, avec l’heure d’entrée en veille', async ({
    client,
    assert,
  }) => {
    const entree = await regler(client, true)
    assert.isTrue(entree.actif)
    assert.isFalse(Number.isNaN(Date.parse(entree.depuis)))
    const lu = await client.get('/veille')
    assert.deepEqual(lu.body(), entree)

    const sortie = await regler(client, false)
    assert.deepEqual(sortie, { actif: false, depuis: null, expireLe: null })
  })

  test('réactiver une veille déjà active garde l’heure d’entrée', async ({ client, assert }) => {
    const premiere = await regler(client, true)
    const seconde = await regler(client, true)
    assert.equal(seconde.depuis, premiere.depuis)
    await regler(client, false)
  })

  test('refuse sans jeton ou avec un mauvais jeton, et ne change rien', async ({
    client,
    assert,
  }) => {
    const sans = await client.put('/veille').json({ actif: true })
    sans.assertStatus(401)
    const faux = await client
      .put('/veille')
      .headers({ Authorization: 'Bearer faux' })
      .json({ actif: true })
    faux.assertStatus(401)
    const etat = await client.get('/veille')
    assert.isFalse(etat.body().actif)
  })

  test('sans ABVIEW_ADMIN_TOKEN sur le serveur, l’écriture est coupée (503) mais la lecture marche', async ({
    client,
  }) => {
    delete process.env.ABVIEW_ADMIN_TOKEN
    const r = await client.put('/veille').headers(AUTH).json({ actif: true })
    r.assertStatus(503)
    const lecture = await client.get('/veille')
    lecture.assertStatus(200)
  })

  test('refuse une valeur qui n’est pas vrai ou faux (400)', async ({ client }) => {
    for (const actif of ['oui', 1, null, undefined]) {
      const r = await client.put('/veille').headers(AUTH).json({ actif })
      r.assertStatus(400)
    }
    const vide = await client.put('/veille').headers(AUTH).json({})
    vide.assertStatus(400)
  })

  test('l’état survit au redémarrage du serveur (il est relu depuis le volume des données)', async ({
    client,
    assert,
  }) => {
    const entree = await regler(client, true)
    assert.isTrue(fs.existsSync(path.join(dossier, 'veille.json')))
    // un service neuf (comme après un redémarrage) retrouve la veille en cours
    assert.deepEqual(new VeilleService().etat(), entree)
    const lu = await client.get('/veille')
    assert.deepEqual(lu.body(), entree)
  })

  test('un fichier d’état illisible ou sans veille active donne l’écran normal', async ({
    assert,
  }) => {
    fs.writeFileSync(path.join(dossier, 'veille.json'), '{pas du json')
    assert.isFalse(new VeilleService().etat().actif)
    fs.writeFileSync(path.join(dossier, 'veille.json'), JSON.stringify({ actif: 'oui' }))
    assert.isFalse(new VeilleService().etat().actif)
    fs.writeFileSync(path.join(dossier, 'veille.json'), JSON.stringify({ actif: true }))
    assert.deepEqual(new VeilleService().etat(), { actif: true, depuis: null, expireLe: null })
  })

  test('une veille avec « valideSecondes » expire seule : l’écran se rallume si le capteur se tait', async ({
    client,
    assert,
  }) => {
    const r = await client.put('/veille').headers(AUTH).json({ actif: true, valideSecondes: 90 })
    r.assertStatus(200)
    const { depuis, expireLe } = r.body()
    assert.isAbove(Date.parse(expireLe), Date.now() + 80_000)

    const service = new VeilleService()
    assert.isTrue(service.etat(Date.parse(expireLe) - 1).actif)
    assert.deepEqual(service.etat(Date.parse(expireLe) + 1), {
      actif: false,
      depuis: null,
      expireLe: null,
    })
    assert.isNotNull(depuis)
  })

  test('renouveler une veille garde son heure d’entrée et repousse son expiration', async ({
    assert,
  }) => {
    const service = new VeilleService()
    const t0 = Date.parse('2026-12-01T22:00:00Z')
    const premiere = service.regler(true, 90, t0)
    const renouvelee = service.regler(true, 90, t0 + 60_000)
    assert.equal(renouvelee.depuis, premiere.depuis)
    assert.equal(renouvelee.expireLe, new Date(t0 + 150_000).toISOString())
    // une veille expirée puis redemandée repart avec une nouvelle heure d'entrée
    const apres = service.regler(true, 90, t0 + 10 * 60_000)
    assert.equal(apres.depuis, new Date(t0 + 10 * 60_000).toISOString())
  })

  test('refuse une durée de validité hors limites ou qui n’est pas un entier (400)', async ({
    client,
    assert,
  }) => {
    for (const valideSecondes of [5, 86_401, 90.5, '90', null]) {
      const r = await client.put('/veille').headers(AUTH).json({ actif: true, valideSecondes })
      r.assertStatus(400)
    }
    const etat = await client.get('/veille')
    assert.isFalse(etat.body().actif)
  })

  test('quitter la veille efface son expiration', async ({ client, assert }) => {
    await client.put('/veille').headers(AUTH).json({ actif: true, valideSecondes: 60 })
    const sortie = await regler(client, false)
    assert.isNull(sortie.expireLe)
  })
})
