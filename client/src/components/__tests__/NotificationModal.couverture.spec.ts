import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import NotificationModal from '../NotificationModal.vue'

const evenement = { title: 'Dentiste', startTime: '10:00' }

describe('NotificationModal (cas limites)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  const monter = (props: Record<string, unknown> = {}) =>
    mount(NotificationModal, { props: { event: evenement, type: '1h', isVisible: true, ...props } })

  it('un rappel d’un autre type que 1 h ou 30 min n’affiche pas de phrase de délai', () => {
    const w = monter({ type: 'autre' })
    expect(w.text()).toContain('Dentiste')
    expect(w.findAll('p')).toHaveLength(1) // seulement la ligne « Heure »
  })

  it('ferme la fenêtre au bout de 20 s, puis le compte à rebours s’arrête', async () => {
    const w = monter()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(w.emitted('close')).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('le démontage avant la fin arrête le compte à rebours sans rien fermer', () => {
    const w = monter()
    w.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(w.emitted('close')).toBeUndefined()
  })

  it('sans événement ou masquée, ne montre rien', () => {
    expect(monter({ event: null }).find('.notification-modal').exists()).toBe(false)
    expect(monter({ isVisible: false }).find('.notification-modal').exists()).toBe(false)
  })
})
