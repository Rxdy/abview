import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import TasksModule from '../TasksModule.vue'

// Store mocké réactif pour que computed/watch du composant réagissent
const mockTasksStore = reactive({
  loading: false,
  error: null as string | null,
  tasks: [] as any[],
  horsLigne: false,
  derniereReussite: null as Date | null,
  startPolling: vi.fn(),
  fetchTasks: vi.fn(async () => {}),
})

vi.mock('../../stores/tasksStore', () => ({
  useTasksStore: () => mockTasksStore,
}))

function task(id: number, list: string, color = 'red') {
  return { id, title: `T${id}`, status: 'needsAction', level: 0, taskListTitle: list, listColor: color }
}

function sizeContainer(wrapper: ReturnType<typeof mount>, scrollWidth: number, clientWidth: number) {
  const el = wrapper.find('.tasks-container').element as HTMLElement
  Object.defineProperty(el, 'scrollWidth', { value: scrollWidth, configurable: true })
  Object.defineProperty(el, 'clientWidth', { value: clientWidth, configurable: true })
  return el
}

describe('TasksModule', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockTasksStore.loading = false
    mockTasksStore.error = null
    mockTasksStore.tasks = []
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows loading state when loading', () => {
    mockTasksStore.loading = true

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })

    expect(wrapper.text()).toContain('Chargement...')
    expect(wrapper.find('.loading-spinner').exists()).toBe(true)
  })

  it('shows error display when error', () => {
    mockTasksStore.error = 'Network error'

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })

    expect(wrapper.findComponent({ name: 'ErrorDisplay' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'ErrorDisplay' }).props('type')).toBe('network')
  })

  it('erreur réseau avec des tâches déjà affichées : garde la liste et montre le badge « hors ligne »', () => {
    mockTasksStore.loading = false
    mockTasksStore.error = 'Failed to fetch'
    mockTasksStore.tasks = [task(1, 'Rudy'), task(2, 'Rudy')]
    mockTasksStore.horsLigne = true
    mockTasksStore.derniereReussite = new Date('2026-12-01T10:05:00')

    const wrapper = mount(TasksModule, { global: { stubs: { ErrorDisplay: true } } })

    expect(wrapper.findComponent({ name: 'ErrorDisplay' }).exists()).toBe(false)
    expect(wrapper.text()).toContain('Hors ligne')
    expect(wrapper.text()).toContain('10:05')
    expect(wrapper.findAllComponents({ name: 'TaskList' }).length).toBeGreaterThan(0)

    mockTasksStore.horsLigne = false
    mockTasksStore.error = null
    mockTasksStore.derniereReussite = null
  })

  it('retour du réseau : le badge disparaît sans recharger', async () => {
    mockTasksStore.loading = false
    mockTasksStore.error = 'down'
    mockTasksStore.tasks = [task(1, 'Rudy')]
    mockTasksStore.horsLigne = true
    const wrapper = mount(TasksModule, { global: { stubs: { ErrorDisplay: true } } })
    expect(wrapper.text()).toContain('Hors ligne')

    mockTasksStore.error = null
    mockTasksStore.horsLigne = false
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).not.toContain('Hors ligne')
  })

  it('shows no data error when no tasks', () => {
    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })

    expect(wrapper.findComponent({ name: 'ErrorDisplay' }).exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'ErrorDisplay' }).props('type')).toBe('no-data')
  })

  it('affiche les listes, sans minuteur propre (la barre pilote le rechargement)', () => {
    mockTasksStore.tasks = [task(1, 'List 1'), task(2, 'List 1'), task(3, 'List 2', 'blue')]

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })

    expect(wrapper.findAllComponents({ name: 'TaskList' })).toHaveLength(2)
    expect(mockTasksStore.startPolling).not.toHaveBeenCalled()
  })

  it('centre la liste la plus fournie', () => {
    mockTasksStore.tasks = [
      task(1, 'Grosse'), task(2, 'Grosse'), task(3, 'Grosse'),
      task(4, 'Moyenne'), task(5, 'Moyenne'),
      task(6, 'Petite'),
    ]

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })

    const titles = wrapper
      .findAllComponents({ name: 'TaskList' })
      .map((c) => c.props('listTitle'))
    expect(titles).toHaveLength(3)
    expect(titles[1]).toBe('Grosse') // la plus grosse au centre
    expect(titles).toEqual(expect.arrayContaining(['Petite', 'Moyenne', 'Grosse']))
  })

  it('applique une couleur par défaut si listColor est absent', () => {
    mockTasksStore.tasks = [{ ...task(1, 'Sans couleur'), listColor: undefined }]

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })

    expect(wrapper.findComponent({ name: 'TaskList' }).props('listColor')).toBe('#ccc')
  })

  it('cycle complet : timer gauche → scroll droite → timer droit → retour', async () => {
    vi.useFakeTimers()
    mockTasksStore.tasks = [task(1, 'A'), task(2, 'B', 'blue')]

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })
    await flushPromises()
    const el = sizeContainer(wrapper, 216, 100) // amplitude 116 px

    await vi.advanceTimersByTimeAsync(1000) // déclenchement post-mount
    expect(wrapper.find('.progress-bar').exists()).toBe(true)
    expect(wrapper.find('.progress-bar').classes()).toContain('progress-left')

    await vi.advanceTimersByTimeAsync(10000) // fin du timer gauche
    // Défilement vers la droite : 116 px à 2 px / 25 ms
    await vi.advanceTimersByTimeAsync(58 * 25 + 25)
    expect(el.scrollLeft).toBe(116)

    expect(wrapper.find('.progress-bar').exists()).toBe(true)
    expect(wrapper.find('.progress-bar').classes()).toContain('progress-right')

    await vi.advanceTimersByTimeAsync(10000) // fin du timer droit
    await vi.advanceTimersByTimeAsync(58 * 25 + 25) // retour à gauche
    expect(el.scrollLeft).toBe(0)

    wrapper.unmount() // couvre stopHorizontalScroll
  })

  it('sans dépassement significatif, alterne les timers sans défiler', async () => {
    vi.useFakeTimers()
    mockTasksStore.tasks = [task(1, 'A')]

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })
    await flushPromises()
    const el = sizeContainer(wrapper, 110, 100) // dépassement 10 px < 16

    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.find('.progress-bar').classes()).toContain('progress-left')

    await vi.advanceTimersByTimeAsync(10000)
    expect(el.scrollLeft).toBe(0)
    expect(wrapper.find('.progress-bar').classes()).toContain('progress-right')

    wrapper.unmount()
  })

  it('sans dépassement, le minuteur droit relance le minuteur gauche', async () => {
    vi.useFakeTimers()
    mockTasksStore.tasks = [task(1, 'A')]

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })
    await flushPromises()
    sizeContainer(wrapper, 110, 100)

    await vi.advanceTimersByTimeAsync(1000 + 10000 + 10000)
    expect(wrapper.find('.progress-bar').classes()).toContain('progress-left')

    wrapper.unmount()
  })

  it('un minuteur encore en cours au démontage ne fait rien quand il se termine', async () => {
    vi.useFakeTimers()
    mockTasksStore.tasks = [task(1, 'A')]

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })
    await flushPromises()
    sizeContainer(wrapper, 110, 100)
    await vi.advanceTimersByTimeAsync(1000) // minuteur gauche démarré

    wrapper.unmount()
    await expect(vi.advanceTimersByTimeAsync(11000)).resolves.not.toThrow()
  })

  it('le démontage en plein défilement nettoie l’intervalle de scroll', async () => {
    vi.useFakeTimers()
    mockTasksStore.tasks = [task(1, 'A'), task(2, 'B', 'blue')]

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })
    await flushPromises()
    const el = sizeContainer(wrapper, 216, 100)

    await vi.advanceTimersByTimeAsync(1000) // timer gauche démarré
    await vi.advanceTimersByTimeAsync(10000) // fin du timer → scroll en cours
    await vi.advanceTimersByTimeAsync(200) // quelques pas de scroll
    expect(el.scrollLeft).toBeGreaterThan(0)

    wrapper.unmount()
    const frozen = el.scrollLeft
    await vi.advanceTimersByTimeAsync(1000)
    expect(el.scrollLeft).toBe(frozen) // plus aucun défilement après démontage
  })

  it('redémarre le cycle quand le nombre de listes change', async () => {
    vi.useFakeTimers()
    mockTasksStore.tasks = [task(1, 'A')]

    const wrapper = mount(TasksModule, { stubs: ['TaskList'] })
    await flushPromises()
    sizeContainer(wrapper, 216, 100)

    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.find('.progress-bar').exists()).toBe(true)

    // Nouvelle liste → le watch stoppe puis relance après 500 ms
    mockTasksStore.tasks = [task(1, 'A'), task(2, 'B', 'blue')]
    await flushPromises()
    expect(wrapper.find('.progress-bar').exists()).toBe(false)

    await vi.advanceTimersByTimeAsync(500)
    expect(wrapper.find('.progress-bar').exists()).toBe(true)

    wrapper.unmount()
  })

  describe('listes choisies par la configuration', () => {
    const titres = (w: ReturnType<typeof mount>) => w.findAllComponents({ name: 'TaskList' }).map((l) => l.props('listTitle')).sort()

    beforeEach(() => {
      mockTasksStore.tasks = [task(1, 'Julie'), task(2, 'Action'), task(3, 'Courses')]
    })

    it('sans réglage, affiche toutes les listes', () => {
      expect(titres(mount(TasksModule, { global: { stubs: { TaskList: true } } }))).toEqual(['Action', 'Courses', 'Julie'])
    })

    it('n’affiche que les listes demandées', () => {
      const w = mount(TasksModule, { props: { listes: ['Julie', 'Courses'] }, global: { stubs: { TaskList: true } } })
      expect(titres(w)).toEqual(['Courses', 'Julie'])
    })

    it('une liste vide de réglage équivaut à « toutes »', () => {
      expect(titres(mount(TasksModule, { props: { listes: [] }, global: { stubs: { TaskList: true } } }))).toHaveLength(3)
    })

    it('dit « aucune donnée » quand aucune des listes demandées n’existe', () => {
      const w = mount(TasksModule, { props: { listes: ['Inconnue'] }, global: { stubs: { TaskList: true, ErrorDisplay: true } } })
      expect(titres(w)).toEqual([])
      expect(w.findComponent({ name: 'ErrorDisplay' }).props('type')).toBe('no-data')
    })
  })

  describe('largeur des cartes selon la zone', () => {
    const avecObservateur = async (clientWidth: number) => {
      vi.stubGlobal('innerWidth', 1280) // 1 unité = 1 px
      let rappel: () => void = () => {}
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(cb: () => void) {
            rappel = cb
          }
          observe() {}
          disconnect() {}
        }
      )
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => clientWidth })
      mockTasksStore.tasks = [task(1, 'Julie'), task(2, 'Action')]
      const w = mount(TasksModule, { global: { stubs: { TaskList: true } } })
      rappel()
      await w.vm.$nextTick()
      return w
    }
    const carte = (w: ReturnType<typeof mount>) => w.find('.tasks-container').attributes('style')

    it('garde la carte normale dans une zone large', async () => {
      expect(carte(await avecObservateur(829))).toContain('276')
    })

    it('adapte la carte à une zone moyenne : deux cartes se partagent la largeur', async () => {
      const style = carte(await avecObservateur(409))!
      expect(style).toContain('199.5')
      expect(style).not.toContain('276')
    })

    it('dans une zone étroite, la carte remplit toute la zone (fondu)', async () => {
      expect(carte(await avecObservateur(302))).toContain('--carte-l: 100%')
    })

    afterEach(() => {
      vi.unstubAllGlobals()
      delete (HTMLElement.prototype as any).clientWidth
    })
  })

  describe('affichage en fondu : une liste à la fois', () => {
    const affichees = (w: ReturnType<typeof mount>) => w.findAllComponents({ name: 'TaskList' }).map((l) => l.props('listTitle'))
    const monter = (props: Record<string, unknown> = {}) =>
      mount(TasksModule, { props: { affichage: 'fondu', ...props }, global: { stubs: { TaskList: true } } })

    beforeEach(() => {
      vi.useFakeTimers()
      mockTasksStore.tasks = [task(1, 'Julie'), task(2, 'Julie'), task(3, 'Action'), task(4, 'Courses')]
    })

    it('n’affiche qu’une liste : celle qui a le plus de tâches d’abord', async () => {
      const w = monter()
      await w.vm.$nextTick()
      expect(affichees(w)).toHaveLength(1)
      expect(affichees(w)).toEqual(['Julie'])
    })

    it('passe à la liste suivante après la durée choisie, puis revient au début', async () => {
      const w = monter({ duree: 30 })
      const premiere = affichees(w)[0]
      await vi.advanceTimersByTimeAsync(30_000)
      const deuxieme = affichees(w)[0]
      expect(deuxieme).not.toBe(premiere)
      await vi.advanceTimersByTimeAsync(60_000) // trois listes : on a fait le tour
      expect(affichees(w)[0]).toBe(premiere)
    })

    it('attend une minute par défaut', async () => {
      const w = monter()
      const premiere = affichees(w)[0]
      await vi.advanceTimersByTimeAsync(59_000)
      expect(affichees(w)[0]).toBe(premiere)
      await vi.advanceTimersByTimeAsync(2_000)
      expect(affichees(w)[0]).not.toBe(premiere)
    })

    it('respecte le choix des listes : seules celles-ci tournent', async () => {
      const w = monter({ listes: ['Action', 'Courses'], duree: 10 })
      const vues = new Set([affichees(w)[0]])
      await vi.advanceTimersByTimeAsync(10_000)
      vues.add(affichees(w)[0])
      expect([...vues].sort()).toEqual(['Action', 'Courses'])
    })

    it('la carte remplit la zone (une seule liste visible)', () => {
      expect(monter().find('.tasks-container').attributes('style')).toContain('--carte-l: 100%')
    })

    it('arrête sa minuterie quand le module disparaît', async () => {
      const w = monter({ duree: 10 })
      const avant = affichees(w)[0]
      w.unmount()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(avant).toBeDefined() // pas d'erreur, plus de minuterie en cours
      expect(vi.getTimerCount()).toBe(0)
    })

    it('sans « fondu », toutes les listes restent côte à côte', () => {
      const w = mount(TasksModule, { global: { stubs: { TaskList: true } } })
      expect(affichees(w)).toHaveLength(3)
    })
  })

  describe('fondu automatique quand la zone n’a la place que pour une liste', () => {
    const affichees = (w: ReturnType<typeof mount>) => w.findAllComponents({ name: 'TaskList' }).map((l) => l.props('listTitle'))
    const monterAvecZone = async (largeur: number, props: Record<string, unknown> = {}) => {
      vi.stubGlobal('innerWidth', 1280) // 1 unité = 1 px
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(cb: () => void) {
            cb()
          }
          observe() {}
          disconnect() {}
        }
      )
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => largeur })
      mockTasksStore.tasks = [task(1, 'Julie'), task(2, 'Action'), task(3, 'Courses')]
      const w = mount(TasksModule, { props, global: { stubs: { TaskList: true } } })
      await w.vm.$nextTick()
      return w
    }

    afterEach(() => {
      vi.unstubAllGlobals()
      delete (HTMLElement.prototype as any).clientWidth
    })

    it('zone étroite (une seule liste tient) : une liste à la fois, en fondu', async () => {
      expect(affichees(await monterAvecZone(302))).toHaveLength(1)
      expect(affichees(await monterAvecZone(250))).toHaveLength(1)
    })

    it('zone moyenne ou large (au moins deux listes tiennent) : toutes les listes côte à côte', async () => {
      expect(affichees(await monterAvecZone(409))).toHaveLength(3)
      expect(affichees(await monterAvecZone(829))).toHaveLength(3)
    })

    it('« defilement » force le défilement même dans une zone étroite', async () => {
      expect(affichees(await monterAvecZone(302, { affichage: 'defilement' }))).toHaveLength(3)
    })

    it('avant la première mesure, rien n’est en fondu (pas de clignotement au démarrage)', async () => {
      const w = mount(TasksModule, { global: { stubs: { TaskList: true } } })
      expect(w.find('.tasks-container').classes()).not.toContain('tasks-fondu')
    })
  })
})
