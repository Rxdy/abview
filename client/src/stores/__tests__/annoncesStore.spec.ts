import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAnnoncesStore } from '../annoncesStore'
import { useNotificationsStore } from '../notificationsStore'
import { useDashboardStore } from '../dashboardStore'
import { apiService } from '../../services/apiService'

vi.mock('../../services/apiService', () => ({ apiService: { get: vi.fn() } }))

const annonce = (id: string, texte = 'Rappel : Rendez vous PAP, à 18 heures, dans 30 minutes.') => ({
  id,
  texte,
  priorite: 'normale' as const,
  diteLe: new Date().toISOString(),
})

describe('annoncesStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(apiService.get).mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('une annonce dite réveille la veille puis ouvre la modale, une seule fois', async () => {
    const dashboard = useDashboardStore()
    dashboard.veille = true
    const notifications = useNotificationsStore()
    vi.mocked(apiService.get).mockResolvedValue({ annonces: [annonce('a1')] })

    await useAnnoncesStore().charger()
    expect(apiService.get).toHaveBeenCalledWith('/annonces/affichage')
    expect(dashboard.veille).toBe(false)
    expect(notifications.isModalVisible).toBe(true)
    expect(notifications.currentNotification?.type).toBe('annonce')
    expect(notifications.currentNotification?.event.title).toContain('Rendez vous PAP')

    // relecture suivante : même annonce, pas de seconde modale
    notifications.closeNotification()
    await useAnnoncesStore().charger()
    expect(notifications.isModalVisible).toBe(false)
  })

  it("la modale se ferme dès que la voix est finie (l'annonce n'est plus rendue), sans attendre la durée de secours", async () => {
    const notifications = useNotificationsStore()
    vi.mocked(apiService.get).mockResolvedValue({ annonces: [annonce('a1')] })
    await useAnnoncesStore().charger()
    expect(notifications.isModalVisible).toBe(true)

    vi.mocked(apiService.get).mockResolvedValue({ annonces: [] })
    await useAnnoncesStore().charger()
    expect(notifications.isModalVisible).toBe(false)
    expect(notifications.currentNotification).toBeNull()
  })

  it("la fin d'une annonce ne ferme pas la modale d'un rappel d'agenda", async () => {
    const notifications = useNotificationsStore()
    vi.mocked(apiService.get).mockResolvedValue({ annonces: [annonce('a1')] })
    await useAnnoncesStore().charger()
    notifications.closeNotification()
    notifications.showNotification({ id: 'ev1', title: 'RDV' }, '30min')
    vi.mocked(apiService.get).mockResolvedValue({ annonces: [] })
    await useAnnoncesStore().charger()
    expect(notifications.isModalVisible).toBe(true)
    expect(notifications.currentNotification?.event.id).toBe('ev1')
  })

  it('une panne du serveur ne change rien', async () => {
    vi.mocked(apiService.get).mockRejectedValue(new Error('HTTP error! status: 500'))
    await useAnnoncesStore().charger()
    expect(useNotificationsStore().isModalVisible).toBe(false)
  })

  it("oublie les annonces que le serveur ne rend plus (la mémoire ne grossit pas)", async () => {
    const store = useAnnoncesStore()
    vi.mocked(apiService.get).mockResolvedValueOnce({ annonces: [annonce('a1')] })
    await store.charger()
    expect(store.vues.has('a1')).toBe(true)
    vi.mocked(apiService.get).mockResolvedValueOnce({ annonces: [] })
    await store.charger()
    expect(store.vues.size).toBe(0)
  })

  it('suivre relit toutes les 3 secondes et peut être arrêté', async () => {
    vi.useFakeTimers()
    vi.mocked(apiService.get).mockResolvedValue({ annonces: [] })
    const arreter = useAnnoncesStore().suivre()
    expect(apiService.get).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(6000)
    expect(apiService.get).toHaveBeenCalledTimes(3)
    arreter()
    await vi.advanceTimersByTimeAsync(6000)
    expect(apiService.get).toHaveBeenCalledTimes(3)
  })
})

describe('notificationsStore.afficherAnnonce', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("passe devant un rappel d'agenda, qui revient ensuite", () => {
    const n = useNotificationsStore()
    n.showNotification({ id: 'e1', title: 'Dentiste' }, '30min')
    n.afficherAnnonce({ id: 'a1', texte: 'Bonjour' })
    expect(n.currentNotification?.type).toBe('annonce')
    n.closeNotification()
    expect(n.currentNotification?.event.title).toBe('Dentiste')
  })

  it('une nouvelle annonce remplace la précédente (déjà dite), sans prendre de retard', () => {
    const n = useNotificationsStore()
    n.afficherAnnonce({ id: 'a1', texte: 'Première' })
    n.afficherAnnonce({ id: 'a2', texte: 'Seconde' })
    expect(n.currentNotification?.event.title).toBe('Seconde')
    n.closeNotification()
    expect(n.isModalVisible).toBe(false)
  })

  it("la modale d'annonce dure assez pour la voix", () => {
    const n = useNotificationsStore()
    n.afficherAnnonce({ id: 'a1', texte: 'Bonjour' })
    expect(n.currentNotification?.event.dureeS).toBeGreaterThanOrEqual(30)
  })
})
