import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AnnualRecapWrapper from '../AnnualRecapWrapper.vue'

// Mock the stores
const mockAnnualRecapStore: any = {
  isLoading: false,
  error: null,
  totalEvents: 45,
  totalTasksCreated: 250,
  totalTasksCompleted: 230,
  eventsByMonth: {
    0: [{ id: '1', summary: 'Event 1', start: '2025-01-01', end: '2025-01-01' }],
    1: [{ id: '2', summary: 'Event 2', start: '2025-02-01', end: '2025-02-01' }]
  },
  tasksByList: [
    { listId: '1', listTitle: 'Travail', created: 150, completed: 140, completionRate: 93.33 },
    { listId: '2', listTitle: 'Perso', created: 100, completed: 95, completionRate: 95 }
  ],
  averageTemp: 18,
  rainyDays: 12,
  sunnyDays: 18,
  weatherDescription: 'climat agréable',
  weatherStats: {
    averageTemp: 18,
    coldestDay: { date: '2025-01-15', temp: 5 },
    hottestDay: { date: '2025-07-20', temp: 35 },
    rainiestDay: { date: '2025-04-10', precip: 25 },
    rainyDays: 12,
    sunnyDays: 18,
    totalDays: 365
  },
  topUsersByTasks: [
    { user: 'Rudy', totalCreated: 150, totalCompleted: 140, completionRate: 93.33 },
    { user: 'Caroline', totalCreated: 120, totalCompleted: 110, completionRate: 91.67 }
  ],
  fetchPastYearData: vi.fn()
}

vi.mock('../../stores/annualRecapStore', () => ({
  useAnnualRecapStore: () => mockAnnualRecapStore
}))

describe('AnnualRecapWrapper', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
    // Jour fixe, hors 1er janvier : le test ne dépend pas de la date à laquelle la suite tourne
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0))
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders loading state', async () => {
    mockAnnualRecapStore.isLoading = true

    const wrapper = mount(AnnualRecapWrapper)
    
    // Manually show the component
    wrapper.vm.isVisible = true
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.loading').exists()).toBe(true)
    expect(wrapper.find('.loading').text()).toContain('Chargement de vos souvenirs')
  })

  it('renders error state', async () => {
    mockAnnualRecapStore.isLoading = false
    mockAnnualRecapStore.error = 'Erreur de chargement'

    const wrapper = mount(AnnualRecapWrapper)
    
    // Manually show the component
    wrapper.vm.isVisible = true
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.error').exists()).toBe(true)
    expect(wrapper.find('.error').text()).toContain('Erreur de chargement')
  })

  it('renders recap slides when loaded', async () => {
    mockAnnualRecapStore.isLoading = false
    mockAnnualRecapStore.error = null

    const wrapper = mount(AnnualRecapWrapper)
    
    // Manually show the component
    wrapper.vm.isVisible = true
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.recap-slides').exists()).toBe(true)
    expect(wrapper.find('.recap-header h1').text()).toContain('Rétrospective')
  })

  it('starts with celebration slide', async () => {
    mockAnnualRecapStore.isLoading = false
    mockAnnualRecapStore.error = null

    const wrapper = mount(AnnualRecapWrapper)
    
    // Manually show the component
    wrapper.vm.isVisible = true
    await wrapper.vm.$nextTick()

    const celebrationSlide = wrapper.findComponent({ name: 'CelebrationSlide' })
    expect(celebrationSlide.exists()).toBe(true)
  })

  it('navigates through slides automatically', async () => {
    mockAnnualRecapStore.isLoading = false
    mockAnnualRecapStore.error = null

    const wrapper = mount(AnnualRecapWrapper)
    
    // Manually show and start autoplay
    wrapper.vm.isVisible = true
    await wrapper.vm.$nextTick()
    await wrapper.vm.startAutoPlay()

    // Vérifier que c'est la première slide (currentSlide = 0)
    expect(wrapper.vm.currentSlide).toBe(0)

    // Avancer le temps de 16 secondes (15s + 1s de marge)
    vi.advanceTimersByTime(16000)
    await wrapper.vm.$nextTick()

    // Vérifier que c'est passé à la slide suivante
    expect(wrapper.vm.currentSlide).toBe(1)
  })

  it('displays progress bar during auto-play', async () => {
    mockAnnualRecapStore.isLoading = false
    mockAnnualRecapStore.error = null

    const wrapper = mount(AnnualRecapWrapper)
    
    // Manually show the component
    wrapper.vm.isVisible = true
    await wrapper.vm.$nextTick()

    // Démarrer l'auto-play
    await wrapper.vm.startAutoPlay()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.progress-container').exists()).toBe(true)
    expect(wrapper.find('.progress-bar').exists()).toBe(true)
  })

  it('shows time remaining in progress bar', async () => {
    mockAnnualRecapStore.isLoading = false
    mockAnnualRecapStore.error = null

    const wrapper = mount(AnnualRecapWrapper)
    
    // Manually show the component
    wrapper.vm.isVisible = true
    await wrapper.vm.$nextTick()

    // Démarrer l'auto-play
    await wrapper.vm.startAutoPlay()
    await wrapper.vm.$nextTick()

    const progressText = wrapper.find('.progress-text')
    expect(progressText.exists()).toBe(true)
    expect(progressText.text()).toMatch(/\d+:\d+/) // Format with digits
  })

  it('handles navigation through slides', async () => {
    mockAnnualRecapStore.isLoading = false
    mockAnnualRecapStore.error = null

    const wrapper = mount(AnnualRecapWrapper)

    // Manually show the component
    wrapper.vm.isVisible = true
    await wrapper.vm.$nextTick()

    // Navigate to different slide
    wrapper.vm.currentSlide = 2
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.currentSlide).toBe(2)
  })

  it('le bouton Réessayer relance le chargement', async () => {
    mockAnnualRecapStore.isLoading = false
    mockAnnualRecapStore.error = 'Erreur de chargement'
    mockAnnualRecapStore.fetchPastYearData.mockClear()

    const wrapper = mount(AnnualRecapWrapper)
    wrapper.vm.isVisible = true
    await wrapper.vm.$nextTick()

    await wrapper.find('.retry-btn').trigger('click')

    expect(mockAnnualRecapStore.fetchPastYearData).toHaveBeenCalled()
    mockAnnualRecapStore.error = null
  })

  describe('affichage automatique du 1er janvier', () => {
    it("s'affiche le 1er janvier dans la fenêtre 0-2 min et se marque comme vu", () => {
      const year = new Date().getFullYear()
      vi.setSystemTime(new Date(year, 0, 1, 10, 1))
      mockAnnualRecapStore.fetchPastYearData.mockClear()

      const wrapper = mount(AnnualRecapWrapper)

      expect(wrapper.vm.isVisible).toBe(true)
      expect(mockAnnualRecapStore.fetchPastYearData).toHaveBeenCalled()
      expect(localStorage.getItem(`annualRecapSeen_${year}_10`)).toBe('true')
    })

    it("ne s'affiche pas deux fois dans la même heure", () => {
      const year = new Date().getFullYear()
      vi.setSystemTime(new Date(year, 0, 1, 10, 1))
      localStorage.setItem(`annualRecapSeen_${year}_10`, 'true')

      const wrapper = mount(AnnualRecapWrapper)

      expect(wrapper.vm.isVisible).toBe(false)
    })

    it("ne s'affiche pas hors de la fenêtre de 2 minutes", () => {
      const year = new Date().getFullYear()
      vi.setSystemTime(new Date(year, 0, 1, 10, 15))

      const wrapper = mount(AnnualRecapWrapper)

      expect(wrapper.vm.isVisible).toBe(false)
    })

    it("ne s'affiche pas un jour ordinaire", () => {
      const year = new Date().getFullYear()
      vi.setSystemTime(new Date(year, 6, 8, 10, 1))

      const wrapper = mount(AnnualRecapWrapper)

      expect(wrapper.vm.isVisible).toBe(false)
    })
  })

  describe('commandes window (console)', () => {
    it('showAnnualRecap affiche le récap et lance le diaporama', async () => {
      const wrapper = mount(AnnualRecapWrapper)

      ;(window as any).showAnnualRecap()
      await wrapper.vm.$nextTick()

      expect(wrapper.vm.isVisible).toBe(true)
      expect(wrapper.find('.progress-container').exists()).toBe(true)
    })

    it('nextSlide avance manuellement', async () => {
      const wrapper = mount(AnnualRecapWrapper)
      ;(window as any).showAnnualRecap()
      await wrapper.vm.$nextTick()

      ;(window as any).nextSlide()
      await wrapper.vm.$nextTick()

      expect(wrapper.vm.currentSlide).toBe(1)
    })

    it('stopAutoPlay puis startAutoPlay pilotent le diaporama', async () => {
      const wrapper = mount(AnnualRecapWrapper)
      ;(window as any).showAnnualRecap()
      await wrapper.vm.$nextTick()

      ;(window as any).stopAutoPlay()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.progress-container').exists()).toBe(false)

      ;(window as any).startAutoPlay()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.progress-container').exists()).toBe(true)
    })

    it('closeRecap émet close', async () => {
      const wrapper = mount(AnnualRecapWrapper)

      ;(window as any).closeRecap()

      expect(wrapper.emitted('close')).toBeTruthy()
    })

    it('recapStatus loggue l’état sans erreur', () => {
      mount(AnnualRecapWrapper)
      expect(() => (window as any).recapStatus()).not.toThrow()
    })

    it('nextSlide sur la dernière slide programme la fermeture', async () => {
      const wrapper = mount(AnnualRecapWrapper)
      ;(window as any).showAnnualRecap()
      await wrapper.vm.$nextTick()

      for (let i = 0; i < 5; i++) {
        ;(window as any).nextSlide()
      }
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.currentSlide).toBe(4)

      ;(window as any).stopAutoPlay()
      vi.advanceTimersByTime(4000) // le setTimeout de 3 s ferme le récap
      await wrapper.vm.$nextTick()

      expect(wrapper.vm.isVisible).toBe(false)
    })

    it('startAutoPlay relancé remplace le diaporama en cours', async () => {
      const wrapper = mount(AnnualRecapWrapper)
      ;(window as any).showAnnualRecap()
      await wrapper.vm.$nextTick()

      // Deuxième démarrage sans arrêt préalable : ne doit pas doubler
      await wrapper.vm.startAutoPlay()
      await wrapper.vm.$nextTick()

      expect(wrapper.find('.progress-container').exists()).toBe(true)
    })
  })

  it('se ferme tout seul après la dernière slide', async () => {
    const year = new Date().getFullYear()
    const wrapper = mount(AnnualRecapWrapper)
    ;(window as any).showAnnualRecap()
    await wrapper.vm.$nextTick()

    // La première diapositive dure 15 s, les quatre suivantes 60 s chacune : 255 s au total
    vi.advanceTimersByTime(254_000)
    expect(wrapper.vm.isVisible).toBe(true)
    expect(wrapper.vm.currentSlide).toBe(4)
    vi.advanceTimersByTime(2_000)
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.isVisible).toBe(false)
    expect(localStorage.getItem(`annualRecapSeen_${year}`)).toBe('true')
  })

  it('garde chaque diapositive 60 s (et non 15 s) après la première', async () => {
    const wrapper = mount(AnnualRecapWrapper)
    ;(window as any).showAnnualRecap()
    await wrapper.vm.$nextTick()

    vi.advanceTimersByTime(15_500)
    expect(wrapper.vm.currentSlide).toBe(1)
    vi.advanceTimersByTime(30_000)
    expect(wrapper.vm.currentSlide).toBe(1)
    vi.advanceTimersByTime(30_000)
    expect(wrapper.vm.currentSlide).toBe(2)
  })

  describe('kiosque qui reste allumé', () => {
    it("s'affiche à minuit sans rechargement de la page (contrôle toutes les 30 s)", async () => {
      const year = new Date().getFullYear()
      // La page est ouverte depuis la veille
      vi.setSystemTime(new Date(year, 11, 31, 23, 50))
      const wrapper = mount(AnnualRecapWrapper)
      expect(wrapper.vm.isVisible).toBe(false)

      vi.setSystemTime(new Date(year + 1, 0, 1, 0, 0, 5))
      vi.advanceTimersByTime(30_000)
      await wrapper.vm.$nextTick()

      expect(wrapper.vm.isVisible).toBe(true)
      // La page a été ouverte l'année d'avant : le titre raconte bien l'année qui vient de se terminer
      expect(wrapper.find('h1').text()).toContain(`Rétrospective ${year}`)
    })

    it('un récap en cours n’est pas masqué quand la fenêtre de 2 minutes se termine', async () => {
      const year = new Date().getFullYear()
      vi.setSystemTime(new Date(year, 0, 1, 10, 0, 10))
      const wrapper = mount(AnnualRecapWrapper)
      expect(wrapper.vm.isVisible).toBe(true)

      vi.setSystemTime(new Date(year, 0, 1, 10, 3, 0))
      vi.advanceTimersByTime(60_000)
      await wrapper.vm.$nextTick()

      expect(wrapper.vm.isVisible).toBe(true)
    })

    it('le contrôle s’arrête quand le composant est retiré', () => {
      // On ne compte que les minuteurs de ce composant, pas ceux laissés par un test précédent
      vi.clearAllTimers()
      const wrapper = mount(AnnualRecapWrapper)
      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
    })

    it('?recap dans l’adresse lance la répétition générale à n’importe quel jour', () => {
      const original = window.location
      Object.defineProperty(window, 'location', { value: { ...original, search: '?recap' }, writable: true })
      try {
        const wrapper = mount(AnnualRecapWrapper)
        expect(wrapper.vm.isVisible).toBe(true)
      } finally {
        Object.defineProperty(window, 'location', { value: original, writable: true })
      }
    })
  })

  describe('année et données manquantes', () => {
    const copie = { ...mockAnnualRecapStore }
    afterEach(() => Object.assign(mockAnnualRecapStore, copie))

    it('raconte l’année qui vient de se terminer, pas l’année en cours', async () => {
      vi.setSystemTime(new Date(2027, 0, 1, 0, 0, 10))
      const wrapper = mount(AnnualRecapWrapper)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('.recap-header h1').text()).toBe('Rétrospective 2026')
    })

    it('saute les diapositives sans données', async () => {
      Object.assign(mockAnnualRecapStore, { totalEvents: 0, weatherStats: null })
      const wrapper = mount(AnnualRecapWrapper)
      ;(window as any).showAnnualRecap()
      await wrapper.vm.$nextTick()

      // célébration, tâches, utilisateurs : trois diapositives seulement
      vi.advanceTimersByTime(15_500 + 60_000 + 60_000)
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.currentSlide).toBe(2)
      vi.advanceTimersByTime(60_500)
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isVisible).toBe(false)
    })

    it('sans aucune donnée : un message clair, jamais de valeurs inventées', async () => {
      Object.assign(mockAnnualRecapStore, {
        totalEvents: 0,
        totalTasksCreated: 0,
        weatherStats: null,
        topUsersByTasks: [],
      })
      const wrapper = mount(AnnualRecapWrapper)
      ;(window as any).showAnnualRecap()
      await wrapper.vm.$nextTick()

      expect(wrapper.find('.sans-donnees').text()).toContain('ne sont pas disponibles')
      expect(wrapper.findComponent({ name: 'WeatherSlide' }).exists()).toBe(false)
    })
  })

  describe('suit les modules du tableau de bord', () => {
    const placement = (module: string) => ({ id: module, module, x: 1, y: 1 })
    async function ouvrirAvec(modules: string[]) {
      const { useDashboardStore } = await import('../../stores/dashboardStore')
      useDashboardStore().configuration = { nom: 'Test', placements: modules.map(placement) }
      const wrapper = mount(AnnualRecapWrapper)
      ;(window as any).showAnnualRecap()
      await wrapper.vm.$nextTick()
      return wrapper
    }
    const affichees = async (wrapper: ReturnType<typeof mount>, nombre: number) => {
      const noms: string[] = []
      for (let i = 0; i < nombre; i++) {
        ;(wrapper.vm as any).currentSlide = i
        await wrapper.vm.$nextTick()
        for (const nom of ['EventsSlide', 'TasksSlide', 'UserStatsSlide', 'WeatherSlide']) {
          if (wrapper.findComponent({ name: nom }).exists()) noms.push(nom)
        }
      }
      return noms
    }

    it('un module absent du tableau de bord n’a pas de diapositive', async () => {
      const wrapper = await ouvrirAvec(['calendrier', 'taches'])
      expect(await affichees(wrapper, 6)).toEqual(['EventsSlide', 'TasksSlide', 'UserStatsSlide'])
      wrapper.unmount()
    })

    it('un module peut fournir plusieurs diapositives (tâches puis utilisateurs)', async () => {
      const wrapper = await ouvrirAvec(['taches'])
      expect(await affichees(wrapper, 6)).toEqual(['TasksSlide', 'UserStatsSlide'])
      wrapper.unmount()
    })

    it('un module placé plusieurs fois ne donne ses diapositives qu’une fois', async () => {
      const wrapper = await ouvrirAvec(['meteo', 'meteo', 'calendrier'])
      expect(await affichees(wrapper, 6)).toEqual(['EventsSlide', 'WeatherSlide'])
      wrapper.unmount()
    })

    it('photos, QR code et compte à rebours n’ont pas de récap : seul le message « pas disponible » reste', async () => {
      const wrapper = await ouvrirAvec(['photos', 'qr', 'rebours'])
      expect(wrapper.find('.sans-donnees').exists()).toBe(true)
      expect(await affichees(wrapper, 4)).toEqual([])
      wrapper.unmount()
    })

    it('à l’ouverture, le récap relit les modules en place (page ouverte depuis des jours)', async () => {
      const { useDashboardStore } = await import('../../stores/dashboardStore')
      const dashboard = useDashboardStore()
      dashboard.configuration = { nom: 'Au démarrage', placements: [placement('calendrier')] }
      const wrapper = mount(AnnualRecapWrapper)
      // La disposition change pendant que la page reste ouverte, puis le récap s'ouvre
      dashboard.configuration = { nom: 'Relue', placements: [placement('meteo')] }
      ;(window as any).showAnnualRecap()
      await wrapper.vm.$nextTick()
      expect(await affichees(wrapper, 4)).toEqual(['WeatherSlide'])
      wrapper.unmount()
    })

    it('un changement de disposition en cours de récap ne change pas les diapositives', async () => {
      const wrapper = await ouvrirAvec(['calendrier', 'taches', 'meteo'])
      const { useDashboardStore } = await import('../../stores/dashboardStore')
      useDashboardStore().configuration = { nom: 'Autre', placements: [placement('photos')] }
      await wrapper.vm.$nextTick()
      expect(await affichees(wrapper, 6)).toEqual(['EventsSlide', 'TasksSlide', 'UserStatsSlide', 'WeatherSlide'])
      wrapper.unmount()
    })
  })

  it('réagit aux changements de fullscreen sans erreur', () => {
    mount(AnnualRecapWrapper)

    expect(() => {
      document.dispatchEvent(new Event('fullscreenchange'))
      window.dispatchEvent(new Event('resize'))
    }).not.toThrow()
  })

  it('affiche la slide météo avec les statistiques du store', async () => {
    const wrapper = mount(AnnualRecapWrapper)
    ;(window as any).showAnnualRecap()
    await wrapper.vm.$nextTick()

    // Ouverture, événements, tâches, utilisateurs, puis météo (ordre de modules/recaps.ts)
    wrapper.vm.currentSlide = 4
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('climat agréable')
    wrapper.unmount()
  })

  it('détecte le plein écran quand un élément est en plein écran', () => {
    const wrapper = mount(AnnualRecapWrapper)
    Object.defineProperty(document, 'fullscreenElement', { value: document.body, configurable: true })
    document.dispatchEvent(new Event('fullscreenchange'))
    Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })
    wrapper.unmount()
    expect(() => document.dispatchEvent(new Event('fullscreenchange'))).not.toThrow()
  })
})
