import { test } from '@japa/runner'
import GoogleCalendarService from '#services/calendar'
import StatsService from '#services/stats'

// GoogleDataController.getRecapData réutilise le singleton calendarService
// partagé avec /calendar (déjà mocké ou non selon l'ordre d'exécution des
// fichiers). On vérifie donc la forme de la réponse plutôt qu'un contenu
// précis pour rester robuste quel que soit l'ordre des specs.
test.group('Route /recap', () => {
  test('GET /recap retourne les données archivées de l’année passée', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/recap')

    response.assertStatus(200)
    const body = response.body()
    assert.equal(body.year, new Date().getFullYear() - 1)
    assert.property(body, 'tasks')
    assert.property(body, 'weather')
    assert.isArray(body.events)
    assert.isString(body.generatedAt)
    // Quelle source a des données : l'écran saute les diapositives vides
    assert.deepEqual(Object.keys(body.disponible).sort(), ['events', 'tasks', 'weather'])
    assert.isBoolean(body.disponible.events)
  })

  test('GET /recap garde les tâches et la météo quand les événements sont indisponibles', async ({
    client,
    assert,
  }) => {
    const origine = GoogleCalendarService.prototype.listPastYearEvents
    GoogleCalendarService.prototype.listPastYearEvents = async () => {
      throw new Error('agenda indisponible')
    }
    try {
      const response = await client.get('/recap')
      response.assertStatus(200)
      assert.deepEqual(response.body().events, [])
      assert.isFalse(response.body().disponible.events)
    } finally {
      GoogleCalendarService.prototype.listPastYearEvents = origine
    }
  })

  test('GET /recap annonce toutes les sources disponibles quand les trois ont des données', async ({
    client,
    assert,
  }) => {
    const tachesOrigine = StatsService.prototype.getPastYearStats
    const meteoOrigine = StatsService.prototype.getPastYearWeatherStats
    const evenementsOrigine = GoogleCalendarService.prototype.listPastYearEvents
    StatsService.prototype.getPastYearStats = () => ({ tasks: [{ listId: 'l1' }] }) as any
    StatsService.prototype.getPastYearWeatherStats = () =>
      ({ days: [{ datetime: '2025-06-01' }] }) as any
    GoogleCalendarService.prototype.listPastYearEvents = async () => [{ id: 'e1' }] as any
    try {
      const response = await client.get('/recap')
      response.assertStatus(200)
      assert.deepEqual(response.body().disponible, { tasks: true, weather: true, events: true })
    } finally {
      StatsService.prototype.getPastYearStats = tachesOrigine
      StatsService.prototype.getPastYearWeatherStats = meteoOrigine
      GoogleCalendarService.prototype.listPastYearEvents = evenementsOrigine
    }
  })

  test('GET /recap répond 500 quand les archives ne peuvent pas être lues', async ({
    client,
    assert,
  }) => {
    const origine = StatsService.prototype.getPastYearStats
    StatsService.prototype.getPastYearStats = () => {
      throw new Error('archive illisible')
    }
    try {
      const response = await client.get('/recap')
      response.assertStatus(500)
      assert.deepEqual(response.body(), { error: 'Failed to load recap data' })
    } finally {
      StatsService.prototype.getPastYearStats = origine
    }
  })

  test('GET /calendar/past-year retourne les événements de l’année passée', async ({
    client,
    assert,
  }) => {
    const jeton = process.env.ABVIEW_ADMIN_TOKEN
    process.env.ABVIEW_ADMIN_TOKEN = 'secret-de-test'
    const origine = GoogleCalendarService.prototype.listPastYearEvents
    GoogleCalendarService.prototype.listPastYearEvents = async () =>
      [{ id: 'e1', summary: 'Un événement' }] as any
    try {
      const response = await client
        .get('/calendar/past-year')
        .headers({ Authorization: 'Bearer secret-de-test' })
      response.assertStatus(200)
      assert.deepEqual(response.body(), { events: [{ id: 'e1', summary: 'Un événement' }] })
    } finally {
      GoogleCalendarService.prototype.listPastYearEvents = origine
      if (jeton === undefined) delete process.env.ABVIEW_ADMIN_TOKEN
      else process.env.ABVIEW_ADMIN_TOKEN = jeton
    }
  })
})
