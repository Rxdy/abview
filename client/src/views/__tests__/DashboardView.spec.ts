import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DashboardView from '../../views/DashboardView.vue'

// Mock the stores
const mockNotificationsStore: any = {
  currentNotification: null,
  isModalVisible: false,
  closeNotification: vi.fn(),
  checkUpcomingEvents: vi.fn()
}

vi.mock('../../stores/notificationsStore', () => ({
  useNotificationsStore: () => mockNotificationsStore
}))

vi.mock('../../config/rappels', () => ({ RAPPELS_VISUELS_ACTIFS: true }))

const placement = (el: Element) => { const s = (el as HTMLElement).style; return `grid-column: ${s.gridColumn}; grid-row: ${s.gridRow}` }

describe('DashboardView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('renders all main components', () => {
    const wrapper = mount(DashboardView, {
      stubs: ['CalendarModule', 'WeatherModule', 'TasksModule', 'NotificationModal']
    })

    expect(wrapper.findComponent({ name: 'CalendarModule' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'WeatherModule' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'TasksModule' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'NotificationModal' }).exists()).toBe(true)
  })

  it('passes correct props to NotificationModal', () => {
    mockNotificationsStore.currentNotification = { event: { title: 'Test' }, type: '1h' }
    mockNotificationsStore.isModalVisible = true

    const wrapper = mount(DashboardView, {
      stubs: ['CalendarModule', 'WeatherModule', 'TasksModule']
    })

    const modal = wrapper.findComponent({ name: 'NotificationModal' })
    expect(modal.props('event')).toEqual({ title: 'Test' })
    expect(modal.props('type')).toBe('1h')
    expect(modal.props('isVisible')).toBe(true)
  })

  it('calls closeNotification on modal close', async () => {
    mockNotificationsStore.isModalVisible = true

    const wrapper = mount(DashboardView, {
      stubs: ['CalendarModule', 'WeatherModule', 'TasksModule']
    })

    const modal = wrapper.findComponent({ name: 'NotificationModal' })
    await modal.vm.$emit('close')

    expect(mockNotificationsStore.closeNotification).toHaveBeenCalled()
  })
})
describe('DashboardView : rappels d’événements', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  const montee = (props: any = {}) =>
    mount(DashboardView, {
      props,
      global: { stubs: { CalendarModule: true, WeatherModule: true, TasksModule: true, NotificationModal: true } },
    })

  it('lance le contrôle des événements proches au chargement puis chaque minute', () => {
    montee()
    expect(mockNotificationsStore.checkUpcomingEvents).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(60_000)
    expect(mockNotificationsStore.checkUpcomingEvents).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(120_000)
    expect(mockNotificationsStore.checkUpcomingEvents).toHaveBeenCalledTimes(4)
  })

  it('relance le contrôle quand l’agenda change', async () => {
    const { useCalendarStore } = await import('../../stores/calendarStore')
    montee()
    mockNotificationsStore.checkUpcomingEvents.mockClear()

    useCalendarStore().calendarEvents = [{ id: 'x', summary: 'Nouveau', start: new Date(Date.now() + 3_600_000).toISOString(), end: new Date(Date.now() + 7_200_000).toISOString() }] as any
    await Promise.resolve()

    expect(mockNotificationsStore.checkUpcomingEvents).toHaveBeenCalled()
  })

  it('n’envoie aucun rappel dans l’aperçu de l’éditeur (disposition figée)', () => {
    montee({ figee: true })
    vi.advanceTimersByTime(180_000)
    expect(mockNotificationsStore.checkUpcomingEvents).not.toHaveBeenCalled()
  })

  it('arrête le contrôle quand la vue est retirée', () => {
    const wrapper = montee()
    mockNotificationsStore.checkUpcomingEvents.mockClear()
    wrapper.unmount()
    vi.advanceTimersByTime(180_000)
    expect(mockNotificationsStore.checkUpcomingEvents).not.toHaveBeenCalled()
  })
})

describe('DashboardView : disposition pilotée par la configuration', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  const montee = async (configuration?: any) => {
    const { useDashboardStore } = await import('../../stores/dashboardStore')
    const store = useDashboardStore()
    if (configuration) store.configuration = configuration
    return mount(DashboardView, {
      global: {
        stubs: { CalendarModule: true, WeatherModule: true, TasksModule: true, NotificationModal: true },
      },
    })
  }

  it('place chaque module sur ses cases (disposition standard)', async () => {
    const wrapper = await montee()
    // placement lu propriété par propriété : jsdom 31 regroupe grid-row et grid-column en « grid-area » dans l'attribut style
    const style = (m: string) => placement(wrapper.find(`[data-module=${m}]`).element)

    expect(style('calendrier')).toContain('grid-column: 1 / span 12')
    expect(style('calendrier')).toContain('grid-row: 1 / span 5')
    expect(style('meteo')).toContain('grid-column: 1 / span 4')
    expect(style('meteo')).toContain('grid-row: 6 / span 3')
    expect(style('taches')).toContain('grid-column: 5 / span 8')
  })

  it('un module absent de la configuration n’est pas affiché', async () => {
    const wrapper = await montee({
      nom: 'Sans météo',
      placements: [
        { id: 'calendrier', module: 'calendrier', x: 1, y: 1 },
        { id: 'taches', module: 'taches', x: 5, y: 6 },
      ],
    })
    expect(wrapper.find('[data-module=meteo]').exists()).toBe(false)
    expect(wrapper.find('[data-module=calendrier]').exists()).toBe(true)
  })

  it('suit la taille de la variante et sa position', async () => {
    const wrapper = await montee({
      nom: 'Déplacée',
      placements: [{ id: 'm', module: 'meteo', x: 9, y: 1 }],
    })
    const style = placement(wrapper.find('[data-module=meteo]').element)
    expect(style).toContain('grid-column: 9 / span 4')
    expect(style).toContain('grid-row: 1 / span 3')
  })

  it('la météo est sur une carte, l’agenda et les tâches dessinent leurs cartes', async () => {
    const wrapper = await montee()
    expect(wrapper.find('[data-module=meteo]').classes()).toContain('carte')
    expect(wrapper.find('[data-module=calendrier]').classes()).not.toContain('carte')
    expect(wrapper.find('[data-module=taches]').classes()).not.toContain('carte')
  })

  it('transmet la variante choisie (ou la première par défaut) aux modules', async () => {
    const wrapper = await montee({
      nom: 'Variantes',
      placements: [
        { id: 'calendrier', module: 'calendrier', x: 1, y: 1 },
        { id: 'meteo', module: 'meteo', variante: 'compact', x: 1, y: 6 },
      ],
    })
    expect(wrapper.findComponent({ name: 'WeatherModule' }).props('variante')).toBe('compact')
    expect(wrapper.findComponent({ name: 'CalendarModule' }).props('variante')).toBe('large')
  })

  it('une taille de météo différente change les cases occupées', async () => {
    const wrapper = await montee({
      nom: 'Large',
      placements: [{ id: 'meteo', module: 'meteo', variante: 'large', x: 1, y: 1 }],
    })
    const style = wrapper.find('[data-module=meteo]').attributes('style')
    expect(style).toContain('span 6')
    expect(style).toContain('span 3')
  })
})

describe('DashboardView : rappels visuels coupés', () => {
  it('ne lance aucun contrôle de rappel quand l’interrupteur est coupé', async () => {
    vi.resetModules()
    mockNotificationsStore.checkUpcomingEvents.mockClear()
    vi.doMock('../../config/rappels', () => ({ RAPPELS_VISUELS_ACTIFS: false }))
    vi.useFakeTimers()
    const { default: Vue } = await import('../../views/DashboardView.vue')
    mount(Vue, { global: { stubs: { CalendarModule: true, WeatherModule: true, TasksModule: true, NotificationModal: true } } })
    vi.advanceTimersByTime(180_000)
    expect(mockNotificationsStore.checkUpcomingEvents).not.toHaveBeenCalled()
    vi.useRealTimers()
    vi.doUnmock('../../config/rappels')
  })
})
