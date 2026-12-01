import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useTasksStore } from '../tasksStore'
import { useProgressStore } from '../progressStore'
import { tasksService } from '../../services/tasksService'

vi.mock('../../services/tasksService', () => ({
  tasksService: {
    getTasks: vi.fn(),
    updateTask: vi.fn(),
  },
}))

const mockGetTasks = vi.mocked(tasksService.getTasks)
const mockUpdateTask = vi.mocked(tasksService.updateTask)

const fakeTasks = [
  { id: 't1', title: 'Appeler', status: 'needsAction', taskListTitle: 'Rudy', listColor: '#1e293b' },
]

describe('tasksStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGetTasks.mockReset()
    mockUpdateTask.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('initializes with empty tasks', () => {
    const store = useTasksStore()
    expect(store.tasks).toEqual([])
    expect(store.loading).toBe(false)
    expect(store.error).toBeNull()
  })

  it('fetchTasks met à jour les tâches et lastRefresh', async () => {
    const lastRefresh = new Date('2026-07-08T10:00:00Z')
    mockGetTasks.mockResolvedValue({ tasks: fakeTasks, lastRefresh })

    const store = useTasksStore()
    await store.fetchTasks()

    expect(store.tasks).toEqual(fakeTasks)
    expect(store.lastRefresh).toEqual(lastRefresh)
    expect(store.loading).toBe(false)
  })

  it('fetchTasks ne touche pas à la barre (seule la barre pilote son cycle)', async () => {
    mockGetTasks.mockResolvedValue({ tasks: fakeTasks, lastRefresh: null })

    const store = useTasksStore()
    const progressStore = useProgressStore()
    const resetSpy = vi.spyOn(progressStore, 'resetProgress')

    await store.fetchTasks()
    await store.fetchTasks()

    expect(resetSpy).not.toHaveBeenCalled()
  })

  it('fetchTasks stocke le message en cas d’erreur', async () => {
    mockGetTasks.mockRejectedValue(new Error('boom'))

    const store = useTasksStore()
    await store.fetchTasks()

    expect(store.error).toBe('boom')
    expect(store.loading).toBe(false)
  })

  it('erreur réseau : les dernières tâches restent affichées, signalées « hors ligne »', async () => {
    mockGetTasks.mockResolvedValueOnce({ tasks: fakeTasks, lastRefresh: null })
    const store = useTasksStore()
    await store.fetchTasks()
    const reussite = store.derniereReussite
    expect(reussite).toBeInstanceOf(Date)
    expect(store.horsLigne).toBe(false)

    mockGetTasks.mockRejectedValueOnce(new Error('Failed to fetch'))
    await store.fetchTasks(true)

    expect(store.tasks).toEqual(fakeTasks)
    expect(store.error).toBe('Failed to fetch')
    expect(store.horsLigne).toBe(true)
    expect(store.derniereReussite).toEqual(reussite)
  })

  it('erreur réseau sans aucune tâche déjà chargée : pas « hors ligne », l’erreur seule s’affiche', async () => {
    mockGetTasks.mockRejectedValue(new Error('down'))
    const store = useTasksStore()
    await store.fetchTasks()

    expect(store.horsLigne).toBe(false)
    expect(store.error).toBe('down')
  })

  it('l’erreur reste en place pendant une nouvelle tentative (pas de clignotement)', async () => {
    mockGetTasks.mockResolvedValueOnce({ tasks: fakeTasks, lastRefresh: null })
    const store = useTasksStore()
    await store.fetchTasks()
    mockGetTasks.mockRejectedValueOnce(new Error('down'))
    await store.fetchTasks(true)

    let horsLigneEnCours: boolean | null = null
    mockGetTasks.mockImplementationOnce(async () => {
      horsLigneEnCours = store.horsLigne
      throw new Error('down')
    })
    await store.fetchTasks(true)

    expect(horsLigneEnCours).toBe(true)
  })

  it('retour du réseau : l’indicateur disparaît sans rechargement de la page', async () => {
    mockGetTasks.mockResolvedValueOnce({ tasks: fakeTasks, lastRefresh: null })
    const store = useTasksStore()
    await store.fetchTasks()
    mockGetTasks.mockRejectedValueOnce(new Error('down'))
    await store.fetchTasks(true)
    expect(store.horsLigne).toBe(true)

    const nouvelles = [...fakeTasks, { id: 't2', title: 'Payer', status: 'needsAction', taskListTitle: 'Rudy', listColor: '#1e293b' }]
    mockGetTasks.mockResolvedValueOnce({ tasks: nouvelles, lastRefresh: null })
    await store.fetchTasks(true)

    expect(store.error).toBeNull()
    expect(store.horsLigne).toBe(false)
    expect(store.tasks).toEqual(nouvelles)
  })

  it('cochage hors ligne : refusé avec un message visible, la tâche reste inchangée', async () => {
    mockGetTasks.mockResolvedValue({ tasks: fakeTasks, lastRefresh: null })
    const store = useTasksStore()
    await store.fetchTasks()
    mockUpdateTask.mockRejectedValue(new Error('Failed to fetch'))

    await expect(store.updateTask('t1', 'completed')).rejects.toThrow('Failed to fetch')

    expect(store.erreurCochage).toMatch(/non mise à jour/i)
    expect(store.tasks).toEqual(fakeTasks)
    expect(mockGetTasks).toHaveBeenCalledTimes(1) // pas de rechargement après un refus
  })

  it('un cochage réussi efface le message de refus précédent', async () => {
    const store = useTasksStore()
    mockUpdateTask.mockRejectedValueOnce(new Error('down'))
    await expect(store.updateTask('t1', 'completed')).rejects.toThrow()
    expect(store.erreurCochage).not.toBeNull()

    mockUpdateTask.mockResolvedValue({})
    mockGetTasks.mockResolvedValue({ tasks: fakeTasks, lastRefresh: null })
    await store.updateTask('t1', 'completed')

    expect(store.erreurCochage).toBeNull()
  })

  it('fetchTasks(isRefresh) ne passe pas loading à true', async () => {
    let loadingDuringFetch: boolean | null = null
    const store = useTasksStore()
    mockGetTasks.mockImplementation(async () => {
      loadingDuringFetch = store.loading
      return { tasks: fakeTasks, lastRefresh: null }
    })

    await store.fetchTasks(true)

    expect(loadingDuringFetch).toBe(false)
  })

  it('tasksData retourne un objet (placeholder)', () => {
    const store = useTasksStore()
    expect(store.tasksData).toEqual({})
  })

  it('updateTask appelle le service puis force un refresh', async () => {
    mockUpdateTask.mockResolvedValue({})
    mockGetTasks.mockResolvedValue({ tasks: fakeTasks, lastRefresh: null })

    const store = useTasksStore()
    await store.updateTask('t1', 'completed')

    expect(mockUpdateTask).toHaveBeenCalledWith('t1', 'completed')
    expect(mockGetTasks).toHaveBeenCalledTimes(1)
  })

  it('updateTask propage l’erreur du service', async () => {
    mockUpdateTask.mockRejectedValue(new Error('patch failed'))

    const store = useTasksStore()
    await expect(store.updateTask('t1', 'completed')).rejects.toThrow('patch failed')
    expect(mockGetTasks).not.toHaveBeenCalled()
  })

  it('startPolling relance fetchTasks chaque minute', async () => {
    vi.useFakeTimers()
    mockGetTasks.mockResolvedValue({ tasks: fakeTasks, lastRefresh: null })

    const store = useTasksStore()
    store.startPolling()

    await vi.advanceTimersByTimeAsync(60 * 1000)
    expect(mockGetTasks).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(60 * 1000)
    expect(mockGetTasks).toHaveBeenCalledTimes(2)
  })
})
