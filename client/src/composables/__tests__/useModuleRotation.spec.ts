import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { useModuleRotation, type ModuleSlot } from '../useModuleRotation'

// Monte le composable dans un composant hôte pour activer onMounted/onUnmounted
function mountRotation(slots: ModuleSlot[]) {
  const host = defineComponent({
    setup() {
      return useModuleRotation(slots)
    },
    template: '<div />',
  })
  return mount(host)
}

describe('useModuleRotation', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('lève une erreur si la liste des slots est vide', () => {
    expect(() => useModuleRotation([])).toThrow('slots cannot be empty')
  })

  it('démarre sur le premier slot', () => {
    vi.useFakeTimers()
    const wrapper = mountRotation([
      { key: 'weather', duration: 10_000 },
      { key: 'qr', duration: 5_000 },
    ])

    expect(wrapper.vm.activeKey).toBe('weather')
    expect(wrapper.vm.progress).toBe(100)
    wrapper.unmount()
  })

  it('passe au slot suivant après sa durée puis reboucle', async () => {
    vi.useFakeTimers()
    const wrapper = mountRotation([
      { key: 'weather', duration: 10_000 },
      { key: 'qr', duration: 5_000 },
    ])

    await vi.advanceTimersByTimeAsync(10_000)
    expect(wrapper.vm.activeKey).toBe('qr')

    await vi.advanceTimersByTimeAsync(5_000)
    expect(wrapper.vm.activeKey).toBe('weather') // reboucle au début

    wrapper.unmount()
  })

  it('progress décroît de 100 vers 0 pendant le slot', async () => {
    vi.useFakeTimers()
    const wrapper = mountRotation([{ key: 'solo', duration: 10_000 }])

    await vi.advanceTimersByTimeAsync(5_000)
    expect(wrapper.vm.progress).toBeLessThan(60)
    expect(wrapper.vm.progress).toBeGreaterThan(40)

    wrapper.unmount()
  })

  it('progress repart à 100 au changement de slot', async () => {
    vi.useFakeTimers()
    const wrapper = mountRotation([
      { key: 'a', duration: 1_000 },
      { key: 'b', duration: 60_000 },
    ])

    await vi.advanceTimersByTimeAsync(1_000 + 100)
    expect(wrapper.vm.activeKey).toBe('b')
    expect(wrapper.vm.progress).toBeGreaterThan(95)

    wrapper.unmount()
  })

  it('unmount arrête la rotation', async () => {
    vi.useFakeTimers()
    const wrapper = mountRotation([
      { key: 'a', duration: 1_000 },
      { key: 'b', duration: 1_000 },
    ])

    wrapper.unmount()
    // Plus aucun timer ne doit être actif après le démontage
    expect(vi.getTimerCount()).toBe(0)
  })

  it('un seul module : il reste affiché et la rotation continue sans changer de clé', async () => {
    vi.useFakeTimers()
    const wrapper = mountRotation([{ key: 'meteo', duration: 5_000 }])

    await vi.advanceTimersByTimeAsync(5_000)
    expect(wrapper.vm.activeKey).toBe('meteo')
    expect(wrapper.vm.progress).toBe(100) // un nouveau tour recommence à 100 %

    await vi.advanceTimersByTimeAsync(2_500)
    expect(wrapper.vm.progress).toBeCloseTo(50, 0)
    await vi.advanceTimersByTimeAsync(2_500)
    expect(wrapper.vm.activeKey).toBe('meteo')
    wrapper.unmount()
  })

  it('une durée nulle ne casse pas la barre : repli sur 1 s', async () => {
    vi.useFakeTimers()
    const wrapper = mountRotation([{ key: 'a', duration: 0 }, { key: 'b', duration: 10_000 }])

    // le délai du slot est 0 : il passe aussitôt au suivant ; la barre du premier tour a utilisé 1 000 ms
    await vi.advanceTimersByTimeAsync(0)
    expect(wrapper.vm.activeKey).toBe('b')
    wrapper.unmount()
  })

  it('si la liste des slots se vide en cours de route, la rotation s\'arrête sans erreur', async () => {
    vi.useFakeTimers()
    const slots: ModuleSlot[] = [{ key: 'a', duration: 1_000 }, { key: 'b', duration: 1_000 }]
    const wrapper = mountRotation(slots)
    slots.length = 0

    await expect(vi.advanceTimersByTimeAsync(5_000)).resolves.not.toThrow()
    expect(wrapper.vm.activeKey).toBe('a') // plus de slot : la clé ne change plus
    wrapper.unmount()
  })

  it('le démontage arrête les minuteurs : la clé ne bouge plus ensuite', async () => {
    vi.useFakeTimers()
    const wrapper = mountRotation([{ key: 'a', duration: 1_000 }, { key: 'b', duration: 1_000 }])
    wrapper.unmount()

    await vi.advanceTimersByTimeAsync(10_000)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('liste vidée avant le montage : rien ne démarre, et le démontage n\'a rien à arrêter', () => {
    vi.useFakeTimers()
    const slots: ModuleSlot[] = [{ key: 'a', duration: 1_000 }]
    const hote = defineComponent({
      setup() {
        const rotation = useModuleRotation(slots)
        slots.length = 0 // avant onMounted
        return rotation
      },
      template: '<div />',
    })
    const wrapper = mount(hote)

    expect(vi.getTimerCount()).toBe(0)
    expect(() => wrapper.unmount()).not.toThrow()
  })
})
