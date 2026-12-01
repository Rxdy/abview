import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const loadConfig = vi.fn().mockResolvedValue(undefined)
const startAutoThemeUpdate = vi.fn()
const fetchTasks = vi.fn().mockResolvedValue(undefined)
const fetchWeather = vi.fn().mockResolvedValue(undefined)
const fetchAll = vi.fn().mockResolvedValue(undefined)

vi.mock('../stores/dashboardStore', () => ({ useDashboardStore: () => ({ loadConfig }) }))
vi.mock('../stores/themeStore', () => ({ useThemeStore: () => ({ startAutoThemeUpdate }) }))
vi.mock('../stores/notificationsStore', () => ({ useNotificationsStore: () => ({}) }))
vi.mock('../stores/tasksStore', () => ({ useTasksStore: () => ({ fetchTasks }) }))
vi.mock('../stores/weatherStore', () => ({ useWeatherStore: () => ({ fetchWeather }) }))
vi.mock('../stores/calendarStore', () => ({ useCalendarStore: () => ({ fetchAll }) }))
vi.mock('../App.vue', () => ({ default: { template: '<div class="app-simulee">ok</div>' } }))
vi.mock('../assets/main.css', () => ({}))

const demarrer = async () => {
  vi.resetModules()
  document.body.innerHTML = '<div id="app"></div>'
  await import('../main')
  await vi.waitFor(() => expect(document.querySelector('#app .app-simulee')).not.toBeNull())
}
const outils = ['themeStore', 'notificationsStore', 'tasksStore', 'weatherStore', 'calendarStore', 'globalRefresh'] as const

describe('main : démarrage selon le mode', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    for (const o of outils) delete (window as any)[o]
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    for (const o of outils) delete (window as any)[o]
  })

  it('en développement : les stores et « globalRefresh » sont accessibles depuis la console', async () => {
    vi.stubEnv('DEV', true)
    await demarrer()

    for (const o of outils) expect((window as any)[o], o).toBeDefined()
  })

  it('« globalRefresh » recharge les tâches, la météo et l’agenda ensemble', async () => {
    vi.stubEnv('DEV', true)
    await demarrer()
    await (window as any).globalRefresh()

    expect(fetchTasks).toHaveBeenCalledWith(true)
    expect(fetchWeather).toHaveBeenCalledWith(true)
    expect(fetchAll).toHaveBeenCalledWith(true)
  })

  it('en production : rien n’est exposé sur window, l’application démarre quand même', async () => {
    vi.stubEnv('DEV', false)
    await demarrer()

    for (const o of outils) expect((window as any)[o], o).toBeUndefined()
    expect(startAutoThemeUpdate).toHaveBeenCalledOnce()
  })
})
