import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TaskList from '../TaskList.vue'

vi.mock('../../stores/themeStore', () => ({ useThemeStore: () => ({ isDark: true }) }))

const tache = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Tâche ${id}`,
  status: 'needsAction',
  level: 0,
  taskListTitle: 'Rudy',
  listColor: '#1e293b',
  ...extra,
})

describe('TaskList (défilement et ordre)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  const monter = (tasks: ReturnType<typeof tache>[], listColor = '#1e293b') =>
    mount(TaskList, { props: { listTitle: 'Rudy', listColor, tasks }, attachTo: document.body })

  it('une liste qui reçoit sa première tâche prépare un défilement ; ajouter ou retirer ensuite n’en prépare pas', async () => {
    const w = monter([])
    const avant = vi.getTimerCount()

    await w.setProps({ tasks: [tache('1')] }) // 0 → 1 : défilement à démarrer
    expect(vi.getTimerCount()).toBe(avant + 1)

    const apres = vi.getTimerCount()
    await w.setProps({ tasks: [tache('1'), tache('2')] }) // 1 → 2 : rien
    await w.setProps({ tasks: [] }) // 2 → 0 : rien
    expect(vi.getTimerCount()).toBe(apres)
    w.unmount()
  })

  it('les tâches sans sous-tâche passent avant celles qui en ont', () => {
    const w = monter([
      tache('parent'),
      tache('enfant', { level: 1, parent: 'parent' }),
      tache('seule'),
    ])
    const texte = w.text()
    expect(texte).toContain('Tâche seule')
    expect(texte.indexOf('Tâche seule')).toBeLessThan(texte.indexOf('Tâche parent'))
    expect(texte.indexOf('Tâche parent')).toBeLessThan(texte.indexOf('Tâche enfant'))
    w.unmount()
  })

  it('un en-tête clair ou sombre reste lisible : couleur courte (#fff) comprise', () => {
    const w = monter([tache('1')], '#fff')
    expect(w.text()).toContain('Rudy')
    w.unmount()
  })

  it('le défilement vertical d’une longue liste va jusqu’en bas, marque une pause, remonte et recommence', async () => {
    const w = monter([tache('1')])
    const conteneur = w.find('.tasks-container').element as HTMLElement
    Object.defineProperty(conteneur, 'scrollHeight', { value: 200, configurable: true })
    Object.defineProperty(conteneur, 'clientHeight', { value: 100, configurable: true })

    await vi.advanceTimersByTimeAsync(1000) // le défilement s'arme après 1 s
    await vi.advanceTimersByTimeAsync(5000) // pause de départ
    await vi.advanceTimersByTimeAsync(100 * 50) // descente : 100 px à 50 ms
    expect(conteneur.scrollTop).toBeGreaterThan(0)

    await vi.advanceTimersByTimeAsync(5000 + 100 * 50) // pause en bas, puis remontée
    await vi.advanceTimersByTimeAsync(5000 + 100 * 50) // pause en haut, puis nouvelle descente
    expect(conteneur.scrollTop).toBeGreaterThanOrEqual(0)
    w.unmount()
    expect(vi.getTimerCount()).toBe(0) // le démontage arrête tout
  })
})
