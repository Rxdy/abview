import { test } from '@japa/runner'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import StatsService from '#services/stats'

/** Exécute `fn` avec une horloge figée à `fixed` (les appels à `new Date()` sans argument la lisent). */
function avecDate<T>(fixed: Date, fn: () => T): T {
  const RealDate = Date
  globalThis.Date = class extends RealDate {
    constructor(...args: any[]) {
      if (args.length === 0) super(fixed.getTime())
      else super(...(args as [number]))
    }
  } as DateConstructor
  globalThis.Date.now = () => fixed.getTime()
  try {
    return fn()
  } finally {
    globalThis.Date = RealDate
  }
}

test.group('StatsService', (group) => {
  let tmpDir: string
  let originalCwd: string

  group.each.setup(() => {
    originalCwd = process.cwd()
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-stats-'))
    process.chdir(tmpDir)
    const recapAvant = process.env.RECAP_DIR
    delete process.env.RECAP_DIR
    return () => {
      process.chdir(originalCwd)
      if (recapAvant === undefined) delete process.env.RECAP_DIR
      else process.env.RECAP_DIR = recapAvant
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  test('initialise des fichiers de stats vides à la première utilisation', ({ assert }) => {
    const service = new StatsService()
    const stats = service.getCurrentYearStats()

    assert.equal(stats.year, new Date().getFullYear())
    assert.deepEqual(stats.tasks, [])
    assert.deepEqual(stats.userStats, [])
    assert.deepEqual(stats.listStats, [])
  })

  test('recordTaskCreated ajoute une tâche à une nouvelle liste', ({ assert }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')

    const stats = service.getCurrentYearStats()
    assert.lengthOf(stats.tasks, 1)
    assert.equal(stats.tasks[0].listId, 'list-1')
    assert.equal(stats.tasks[0].created, 1)
  })

  test('recordTaskCreated ne compte pas deux fois le même taskId', ({ assert }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')

    const stats = service.getCurrentYearStats()
    assert.equal(stats.tasks[0].created, 1)
  })

  test('recordTaskCompleted incrémente completed pour un nouveau taskId', ({ assert }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')
    service.recordTaskCompleted('list-1', 'Rudy', 'task-1')

    const stats = service.getCurrentYearStats()
    assert.equal(stats.tasks[0].completed, 1)
  })

  test('recordTaskCompleted sans taskId incrémente en fallback', ({ assert }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')
    service.recordTaskCompleted('list-1', 'Rudy')
    service.recordTaskCompleted('list-1', 'Rudy')

    const stats = service.getCurrentYearStats()
    assert.equal(stats.tasks[0].completed, 2)
  })

  test('updateTaskStatsFromCurrentState recalcule les compteurs depuis zéro', ({ assert }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'stale-task')

    service.updateTaskStatsFromCurrentState([
      {
        id: 'list-1',
        title: 'Rudy',
        tasks: [
          { id: 'task-a', title: 'A', status: 'completed' },
          { id: 'task-b', title: 'B', status: 'needsAction' },
        ],
      },
    ])

    const stats = service.getCurrentYearStats()
    assert.equal(stats.tasks[0].created, 2)
    assert.equal(stats.tasks[0].completed, 1)
  })

  test('updateTaskStatsFromCurrentState crée une nouvelle entrée de liste si besoin', ({
    assert,
  }) => {
    const service = new StatsService()

    service.updateTaskStatsFromCurrentState([
      {
        id: 'list-2',
        title: 'Courses',
        tasks: [{ id: 't1', title: 'Pain', status: 'needsAction' }],
      },
    ])

    const stats = service.getCurrentYearStats()
    assert.lengthOf(stats.tasks, 1)
    assert.equal(stats.tasks[0].listTitle, 'Courses')
    assert.equal(stats.tasks[0].created, 1)
    assert.equal(stats.tasks[0].completed, 0)
  })

  test('getPastYearStats retourne null sans archive : jamais les données de l’année en cours', ({
    assert,
  }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')

    assert.isNull(service.getPastYearStats())
  })

  test('getPastYearWeatherStats retourne null sans archive', ({ assert }) => {
    const service = new StatsService()
    service.recordWeatherDay({
      datetime: '2026-06-01',
      temp: 20,
      tempmax: 25,
      tempmin: 15,
      humidity: 50,
      precip: 0,
      precipProb: 10,
      windSpeed: 5,
      windGust: 8,
      description: 'Clear sky',
      icon: 'clear-day',
      sunrise: '06:00',
      sunset: '21:00',
    })

    assert.isNull(service.getPastYearWeatherStats())
  })

  test('archiveTaskStats archive les tâches de leur propre année (rattrapage) et repart de l’année en cours', ({
    assert,
  }) => {
    const service = new StatsService()
    const anneeCourante = new Date().getFullYear()
    const recapDir = path.join(tmpDir, 'app', 'database', 'recap')
    fs.writeFileSync(
      path.join(recapDir, 'yearly-stats.json'),
      JSON.stringify({
        year: anneeCourante - 1,
        tasks: [
          {
            listId: 'l1',
            listTitle: 'Courses',
            created: 3,
            completed: 2,
            createdIds: ['a'],
            completedIds: ['b'],
          },
        ],
        userStats: [],
        listStats: [],
      })
    )

    service.checkAndArchiveIfNeeded()

    const archive = JSON.parse(
      fs.readFileSync(path.join(recapDir, `yearly-stats-${anneeCourante - 1}.json`), 'utf8')
    )
    assert.equal(archive.year, anneeCourante - 1)
    assert.equal(archive.tasks[0].created, 3)
    assert.equal(service.getCurrentYearStats().year, anneeCourante)
    assert.lengthOf(service.getCurrentYearStats().tasks, 0)
    assert.isNotNull(service.getPastYearStats())
  })

  test('getPastYearStats lit une archive existante et génère userStats/listStats', ({ assert }) => {
    const service = new StatsService()
    const pastYear = new Date().getFullYear() - 1
    const archivePath = path.join(
      tmpDir,
      'app',
      'database',
      'recap',
      `yearly-stats-${pastYear}.json`
    )

    fs.writeFileSync(
      archivePath,
      JSON.stringify({
        year: pastYear,
        tasks: [
          {
            listId: 'list-1',
            listTitle: 'Rudy',
            createdIds: ['t1', 't2'],
            completedIds: ['t1'],
            created: 2,
            completed: 1,
          },
        ],
      })
    )

    const past = service.getPastYearStats()
    assert.isNotNull(past)
    assert.lengthOf(past!.userStats, 5) // Rudy, Caroline, Julie, Luis, Courses
    const rudyStats = past!.userStats.find((u) => u.user === 'Rudy')
    assert.equal(rudyStats?.totalCreated, 2)
    assert.equal(rudyStats?.totalCompleted, 1)
    assert.equal(rudyStats?.completionRate, 50)
    assert.lengthOf(past!.listStats, 1)
    assert.equal(past!.listStats[0].listTitle, 'Rudy')
  })

  test('archiveCurrentYear n’archive rien tant que l’année n’est pas révolue', ({ assert }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')
    const currentYear = new Date().getFullYear()

    service.archiveCurrentYear()

    const archivePath = path.join(
      tmpDir,
      'app',
      'database',
      'recap',
      `yearly-stats-${currentYear}.json`
    )
    assert.isFalse(fs.existsSync(archivePath))
    assert.lengthOf(service.getCurrentYearStats().tasks, 1)
  })

  test('recordWeatherDay calcule isRainy/isSunny et les agrégats', ({ assert }) => {
    const service = new StatsService()

    service.recordWeatherDay({
      temp: 20,
      tempMin: 15,
      tempMax: 25,
      feelsLike: 19,
      humidity: 60,
      precip: 0,
      precipProb: 10,
      windSpeed: 5,
      windGust: 8,
      description: 'Clear sky',
      icon: 'clear-day',
      sunrise: '06:00',
      sunset: '21:00',
    })

    const weatherStats = service.getCurrentYearWeatherStats()
    assert.isNotNull(weatherStats)
    assert.equal(weatherStats!.days.length, 1)
    assert.isTrue(weatherStats!.days[0].isSunny)
    assert.isFalse(weatherStats!.days[0].isRainy)
    assert.equal(weatherStats!.averageTemp, 20)
    assert.equal(weatherStats!.sunnyDays, 1)
  })

  test('recordWeatherDay détecte un jour pluvieux', ({ assert }) => {
    const service = new StatsService()

    service.recordWeatherDay({
      temp: 12,
      tempMin: 10,
      tempMax: 14,
      feelsLike: 11,
      humidity: 90,
      precip: 5,
      precipProb: 80,
      windSpeed: 10,
      windGust: 15,
      description: 'Pluie forte',
      icon: 'rain',
      sunrise: '06:00',
      sunset: '21:00',
    })

    const weatherStats = service.getCurrentYearWeatherStats()
    assert.isTrue(weatherStats!.days[0].isRainy)
    assert.isFalse(weatherStats!.days[0].isSunny)
    assert.equal(weatherStats!.rainyDays, 1)
  })

  test("recordWeatherDay n'enregistre pas deux fois le même jour", ({ assert }) => {
    const service = new StatsService()
    const day = {
      temp: 20,
      tempMin: 15,
      tempMax: 25,
      feelsLike: 19,
      humidity: 60,
      precip: 0,
      precipProb: 10,
      windSpeed: 5,
      windGust: 8,
      description: 'Clear',
      icon: 'clear-day',
      sunrise: '06:00',
      sunset: '21:00',
    }
    service.recordWeatherDay(day)
    service.recordWeatherDay(day)

    const weatherStats = service.getCurrentYearWeatherStats()
    assert.equal(weatherStats!.days.length, 1)
  })

  test('getCurrentYearStats retombe sur des stats vierges si le fichier est corrompu', ({
    assert,
  }) => {
    const service = new StatsService()
    fs.writeFileSync(path.join(tmpDir, 'app', 'database', 'recap', 'yearly-stats.json'), '{invalid')

    const stats = service.getCurrentYearStats()
    assert.equal(stats.year, new Date().getFullYear())
    assert.deepEqual(stats.tasks, [])
  })

  test("getCurrentYearStats archive automatiquement les données d'une année précédente", ({
    assert,
  }) => {
    const service = new StatsService()
    const recapDir = path.join(tmpDir, 'app', 'database', 'recap')
    const pastYear = new Date().getFullYear() - 1
    fs.writeFileSync(
      path.join(recapDir, 'yearly-stats.json'),
      JSON.stringify({
        year: pastYear,
        tasks: [
          {
            listId: 'list-1',
            listTitle: 'Rudy',
            createdIds: ['t1'],
            completedIds: [],
            created: 1,
            completed: 0,
          },
        ],
        userStats: [],
        listStats: [],
      })
    )

    const stats = service.getCurrentYearStats()

    assert.equal(stats.year, new Date().getFullYear())
    assert.deepEqual(stats.tasks, [])
    const archived = JSON.parse(
      fs.readFileSync(path.join(recapDir, `yearly-stats-${pastYear}.json`), 'utf8')
    )
    assert.equal(archived.year, pastYear)
    assert.deepEqual(archived.tasks[0].createdIds, ['t1'])
  })

  test('recordTaskCompleted crée une entrée pour une liste encore inconnue', ({ assert }) => {
    const service = new StatsService()
    service.recordTaskCompleted('list-9', 'Julie', 'task-1')

    const stats = service.getCurrentYearStats()
    assert.lengthOf(stats.tasks, 1)
    assert.equal(stats.tasks[0].listTitle, 'Julie')
    assert.equal(stats.tasks[0].created, 0)
    assert.equal(stats.tasks[0].completed, 1)
  })

  test("getPastYearStats retourne null si l'archive est corrompue", ({ assert }) => {
    const service = new StatsService()
    const pastYear = new Date().getFullYear() - 1
    fs.writeFileSync(
      path.join(tmpDir, 'app', 'database', 'recap', `yearly-stats-${pastYear}.json`),
      '{invalid'
    )

    assert.isNull(service.getPastYearStats())
  })

  test('getPastYearWeatherStats lit une archive météo sans liste de jours', ({ assert }) => {
    const service = new StatsService()
    const pastYear = new Date().getFullYear() - 1
    fs.writeFileSync(
      path.join(tmpDir, 'app', 'database', 'recap', `weather-yearly-stats-${pastYear}.json`),
      JSON.stringify({ year: pastYear })
    )

    const stats = service.getPastYearWeatherStats()
    assert.equal(stats?.year, pastYear)
  })

  test('une écriture impossible des stats de tâches est journalisée sans faire échouer le service', ({
    assert,
  }) => {
    const recapDir = path.join(tmpDir, 'app', 'database', 'recap')
    fs.mkdirSync(recapDir, { recursive: true })
    // Un dossier à la place du fichier : la lecture comme l'écriture échouent
    fs.mkdirSync(path.join(recapDir, 'yearly-stats.json'))
    const erreurs: unknown[][] = []
    const origine = console.error
    console.error = (...args: unknown[]) => {
      erreurs.push(args)
    }
    try {
      const service = new StatsService()
      service.updateTaskStatsFromCurrentState([])
    } finally {
      console.error = origine
    }

    assert.isTrue(erreurs.some((a) => String(a[0]).includes('Error saving stats')))
  })

  test("getPastYearWeatherStats retourne null si l'archive météo est corrompue", ({ assert }) => {
    const service = new StatsService()
    const pastYear = new Date().getFullYear() - 1
    fs.writeFileSync(
      path.join(tmpDir, 'app', 'database', 'recap', `weather-yearly-stats-${pastYear}.json`),
      '{invalid'
    )

    assert.isNull(service.getPastYearWeatherStats())
  })

  test("les stats météo d'une année précédente sont archivées puis remises à zéro", ({
    assert,
  }) => {
    const service = new StatsService()
    const recapDir = path.join(tmpDir, 'app', 'database', 'recap')
    const pastYear = new Date().getFullYear() - 1
    fs.writeFileSync(
      path.join(recapDir, 'weather-yearly-stats.json'),
      JSON.stringify({
        year: pastYear,
        days: [{ date: `${pastYear}-06-01`, temp: 20, isRainy: false, isSunny: true }],
        averageTemp: 20,
        rainyDays: 0,
        sunnyDays: 1,
        description: 'ensoleillée',
      })
    )

    // Le fichier courant date de l'an dernier : à la lecture il est archivé automatiquement puis repart vierge.
    const stats = service.getCurrentYearWeatherStats()

    assert.isNotNull(stats)
    assert.deepEqual(stats!.days, [])
    const archived = JSON.parse(
      fs.readFileSync(path.join(recapDir, `weather-yearly-stats-${pastYear}.json`), 'utf8')
    )
    assert.equal(archived.year, pastYear)
    assert.lengthOf(archived.days, 1)
  })

  test('les stats météo corrompues retombent sur les valeurs par défaut', ({ assert }) => {
    const service = new StatsService()
    fs.writeFileSync(
      path.join(tmpDir, 'app', 'database', 'recap', 'weather-yearly-stats.json'),
      '{invalid'
    )

    const stats = service.getCurrentYearWeatherStats()
    assert.isNotNull(stats)
    assert.deepEqual(stats!.days, [])
    assert.equal(stats!.averageTemp, 15)
  })

  test('recordWeatherDay ne plante pas si le fichier météo est illisible/inécrivable', ({
    assert,
  }) => {
    const service = new StatsService()
    const weatherFile = path.join(tmpDir, 'app', 'database', 'recap', 'weather-yearly-stats.json')
    fs.rmSync(weatherFile)
    fs.mkdirSync(weatherFile) // readFileSync et writeFileSync échoueront (EISDIR)

    assert.doesNotThrow(() =>
      service.recordWeatherDay({
        temp: 20,
        tempMin: 15,
        tempMax: 25,
        feelsLike: 19,
        humidity: 60,
        precip: 0,
        precipProb: 10,
        windSpeed: 5,
        windGust: 8,
        description: 'Clear',
        icon: 'clear-day',
        sunrise: '06:00',
        sunset: '21:00',
      })
    )
  })

  test("recordWeatherDay: mi-soleil mi-nuages donne 'ensoleillée avec quelques nuages'", ({
    assert,
  }) => {
    const service = new StatsService()
    const year = new Date().getFullYear()
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0]
    fs.writeFileSync(
      path.join(tmpDir, 'app', 'database', 'recap', 'weather-yearly-stats.json'),
      JSON.stringify({
        year,
        days: [{ date: yesterday, temp: 10, isRainy: false, isSunny: false }],
        averageTemp: 10,
        rainyDays: 0,
        sunnyDays: 0,
        description: 'variable',
      })
    )

    service.recordWeatherDay({
      temp: 20,
      tempMin: 15,
      tempMax: 25,
      feelsLike: 19,
      humidity: 60,
      precip: 0,
      precipProb: 10,
      windSpeed: 5,
      windGust: 8,
      description: 'Clear',
      icon: 'clear-day',
      sunrise: '06:00',
      sunset: '21:00',
    })

    // 1 jour ensoleillé sur 2 = 50 % → entre 40 et 60 %
    const stats = service.getCurrentYearWeatherStats()
    assert.equal(stats!.description, 'ensoleillée avec quelques nuages')
  })

  test("recordWeatherDay: un jour couvert donne 'variable'", ({ assert }) => {
    const service = new StatsService()

    service.recordWeatherDay({
      temp: 15,
      tempMin: 12,
      tempMax: 18,
      feelsLike: 14,
      humidity: 70,
      precip: 0,
      precipProb: 20,
      windSpeed: 5,
      windGust: 8,
      description: 'Cloudy',
      icon: 'cloudy',
      sunrise: '06:00',
      sunset: '21:00',
    })

    // Ni pluvieux ni ensoleillé → 0 % des deux côtés
    const stats = service.getCurrentYearWeatherStats()
    assert.isFalse(stats!.days[0].isRainy)
    assert.isFalse(stats!.days[0].isSunny)
    assert.equal(stats!.description, 'variable')
  })

  test('le 31 décembre rien n’est archivé : une tâche terminée le soir est comptée dans l’année qui se termine', ({
    assert,
  }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')
    const currentYear = new Date().getFullYear()

    avecDate(new Date(currentYear, 11, 31, 12, 0, 0), () => {
      service.checkAndArchiveIfNeeded()
      service.recordTaskCompleted('list-1', 'Rudy', 'task-1')
    })

    const recapDir = path.join(tmpDir, 'app', 'database', 'recap')
    assert.isFalse(fs.existsSync(path.join(recapDir, `yearly-stats-${currentYear}.json`)))
    assert.isFalse(fs.existsSync(path.join(recapDir, `yearly-stats-${currentYear + 1}.json`)))
    const live = JSON.parse(fs.readFileSync(path.join(recapDir, 'yearly-stats.json'), 'utf8'))
    assert.equal(live.year, currentYear)
    assert.equal(live.tasks[0].completed, 1)
  })

  test('le 1er janvier à minuit, le récap trouve l’archive de l’année écoulée complète', ({
    assert,
  }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')
    const currentYear = new Date().getFullYear()

    avecDate(new Date(currentYear, 11, 31, 23, 59, 0), () => {
      service.recordTaskCompleted('list-1', 'Rudy', 'task-1')
    })
    const passe = avecDate(new Date(currentYear + 1, 0, 1, 0, 0, 0), () =>
      service.getPastYearStats()
    )

    assert.isNotNull(passe)
    assert.equal(passe!.year, currentYear)
    assert.equal(passe!.tasks[0].created, 1)
    assert.equal(passe!.tasks[0].completed, 1)
  })

  test('une archive existante n’est jamais écrasée par le rattrapage', ({ assert }) => {
    const service = new StatsService()
    const anneeCourante = new Date().getFullYear()
    const recapDir = path.join(tmpDir, 'app', 'database', 'recap')
    const archive = path.join(recapDir, `yearly-stats-${anneeCourante - 1}.json`)
    fs.writeFileSync(
      archive,
      JSON.stringify({
        year: anneeCourante - 1,
        tasks: [
          {
            listId: 'l',
            listTitle: 'L',
            created: 9,
            completed: 9,
            createdIds: [],
            completedIds: [],
          },
        ],
        userStats: [],
        listStats: [],
      })
    )
    fs.writeFileSync(
      path.join(recapDir, 'yearly-stats.json'),
      JSON.stringify({ year: anneeCourante - 1, tasks: [], userStats: [], listStats: [] })
    )

    service.checkAndArchiveIfNeeded()

    assert.equal(JSON.parse(fs.readFileSync(archive, 'utf8')).tasks[0].created, 9)
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(recapDir, 'yearly-stats.json'), 'utf8')).year,
      anneeCourante
    )
  })

  test('la météo du 1er janvier à minuit est datée du jour local, pas de la veille UTC', ({
    assert,
  }) => {
    const service = new StatsService()
    const annee = new Date().getFullYear()
    const tzAvant = process.env.TZ
    process.env.TZ = 'Europe/Paris' // en UTC (fuseau des tests) la veille UTC et le jour local se confondent
    try {
      avecDate(new Date(annee, 0, 1, 0, 30, 0), () => {
        service.recordWeatherDay({ description: 'clear', icon: 'clear-day', temp: 5 })
      })
    } finally {
      if (tzAvant === undefined) delete process.env.TZ
      else process.env.TZ = tzAvant
    }
    const jours = JSON.parse(
      fs.readFileSync(
        path.join(tmpDir, 'app', 'database', 'recap', 'weather-yearly-stats.json'),
        'utf8'
      )
    ).days
    assert.equal(jours[0].date, `${annee}-01-01`)
  })

  test('les données météo sont purgées en février', ({ assert }) => {
    const service = new StatsService()
    const weatherFile = path.join(tmpDir, 'app', 'database', 'recap', 'weather-yearly-stats.json')
    const currentYear = new Date().getFullYear()
    fs.writeFileSync(
      weatherFile,
      JSON.stringify({
        year: currentYear,
        days: [{ date: `${currentYear}-01-15`, temp: 5, isRainy: true, isSunny: false }],
        averageTemp: 5,
        rainyDays: 1,
        sunnyDays: 0,
        description: 'pluvieuse',
      })
    )

    const RealDate = Date
    const fixed = new RealDate(currentYear, 1, 15) // 15 février
    globalThis.Date = class extends RealDate {
      constructor(...args: any[]) {
        if (args.length === 0) {
          super(fixed.getTime())
        } else {
          super(...(args as [number]))
        }
      }
    } as DateConstructor
    globalThis.Date.now = () => fixed.getTime()

    try {
      ;(service as any).meteo.cleanOldWeatherData()
    } finally {
      globalThis.Date = RealDate
    }

    const saved = JSON.parse(fs.readFileSync(weatherFile, 'utf8'))
    assert.deepEqual(saved.days, [])
    assert.equal(saved.averageTemp, 15)
    assert.equal(saved.description, 'ensoleillée')
  })

  test('startArchivingCheck vérifie à minuit pile puis toutes les heures', ({ assert }) => {
    const originalSetInterval = global.setInterval
    const originalSetTimeout = global.setTimeout
    let intervalCb: (() => void) | null = null
    let intervalDelay = 0
    let timeoutDelay = 0
    global.setInterval = ((cb: any, delay: number) => {
      intervalCb = cb
      intervalDelay = delay
      return 0 as any
    }) as typeof setInterval
    global.setTimeout = ((_cb: any, delay: number) => {
      timeoutDelay = delay
      return 0 as any
    }) as typeof setTimeout

    try {
      avecDate(new Date(2026, 11, 31, 23, 0, 0), () => StatsService.startArchivingCheck())
      assert.equal(intervalDelay, 60 * 60 * 1000)
      assert.equal(timeoutDelay, 60 * 60 * 1000 + 1000) // 1 s après minuit
      assert.doesNotThrow(() => intervalCb!())
    } finally {
      global.setInterval = originalSetInterval
      global.setTimeout = originalSetTimeout
    }
  })

  test("checkAndArchiveIfNeeded n'archive pas l'année en cours", ({ assert }) => {
    const service = new StatsService()
    service.recordTaskCreated('list-1', 'Rudy', 'task-1')

    service.checkAndArchiveIfNeeded()
    const archivePath = path.join(
      tmpDir,
      'app',
      'database',
      'recap',
      `yearly-stats-${new Date().getFullYear()}.json`
    )
    assert.isFalse(fs.existsSync(archivePath))
  })

  test('une archive tronquée par une coupure de courant est remplacée, jamais conservée', ({
    assert,
  }) => {
    const service = new StatsService()
    const anneeCourante = new Date().getFullYear()
    const recapDir = path.join(tmpDir, 'app', 'database', 'recap')
    const archive = path.join(recapDir, `yearly-stats-${anneeCourante - 1}.json`)
    fs.writeFileSync(archive, '{"year": 20')
    fs.writeFileSync(
      path.join(recapDir, 'yearly-stats.json'),
      JSON.stringify({
        year: anneeCourante - 1,
        tasks: [
          {
            listId: 'l',
            listTitle: 'L',
            created: 4,
            completed: 3,
            createdIds: ['a'],
            completedIds: ['b'],
          },
        ],
        userStats: [],
        listStats: [],
      })
    )

    service.checkAndArchiveIfNeeded()

    assert.equal(JSON.parse(fs.readFileSync(archive, 'utf8')).tasks[0].created, 4)
    assert.isFalse(fs.existsSync(`${archive}.tmp`))
  })
})
