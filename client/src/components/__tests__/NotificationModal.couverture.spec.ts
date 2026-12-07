import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import NotificationModal from '../NotificationModal.vue'
import { useNotificationsStore } from '../../stores/notificationsStore'
import { defineComponent, h } from 'vue'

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

  it('une modale affichée longtemps après le chargement se ferme quand même au bout de 20 s', async () => {
    const wrapper = mount(NotificationModal, {
      props: { event: { title: 'Poste', startTime: '21:00' }, type: '1h', isVisible: false },
    })
    // La page est ouverte depuis bien plus de 20 s quand le rappel arrive
    vi.advanceTimersByTime(60_000)
    await wrapper.setProps({ isVisible: true })
    expect(wrapper.text()).toContain('20s')

    vi.advanceTimersByTime(19_000)
    expect(wrapper.emitted('close')).toBeUndefined()
    vi.advanceTimersByTime(1_000)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('un second rappel repart de 20 s', async () => {
    const wrapper = mount(NotificationModal, {
      props: { event: { title: 'A', startTime: '21:00' }, type: '1h', isVisible: true },
    })
    vi.advanceTimersByTime(20_000)
    expect(wrapper.emitted('close')).toHaveLength(1)
    await wrapper.setProps({ isVisible: false })
    await wrapper.setProps({ isVisible: true })
    expect(wrapper.text()).toContain('20s')
    vi.advanceTimersByTime(20_000)
    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  it('deux rappels arrivés ensemble : le second prend la suite de la file et se ferme aussi', async () => {
    const Branche = defineComponent({
      setup() {
        const store = useNotificationsStore()
        return () =>
          h(NotificationModal, {
            event: store.currentNotification?.event,
            type: store.currentNotification?.type || '',
            isVisible: store.isModalVisible,
            onClose: store.closeNotification,
          })
      },
    })
    const wrapper = mount(Branche)
    const store = useNotificationsStore()
    store.showNotification({ id: 'a', title: 'A', startTime: '21:00' }, '1h')
    store.showNotification({ id: 'b', title: 'B', startTime: '22:00' }, '1h')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('A')

    await vi.advanceTimersByTimeAsync(20_000)
    expect(wrapper.text()).toContain('B')
    expect(wrapper.text()).toContain('20s')

    await vi.advanceTimersByTimeAsync(20_000)
    expect(store.isModalVisible).toBe(false)
    expect(wrapper.find('.notification-modal').exists()).toBe(false)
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
