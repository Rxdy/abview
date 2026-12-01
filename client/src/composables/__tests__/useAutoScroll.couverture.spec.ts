import { describe, it, expect, afterEach, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useAutoScroll } from '../useAutoScroll'

describe('useAutoScroll (hors navigateur)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('equalizeEventHeights : sans document, ne fait rien et ne plante pas', async () => {
    const { equalizeEventHeights } = useAutoScroll(ref([]))
    equalizeEventHeights()
    vi.stubGlobal('document', undefined)

    await expect(nextTick()).resolves.toBeUndefined()
  })

  it('equalizeEventHeights : retire la hauteur imposée à chaque colonne d’événements', async () => {
    document.body.innerHTML = '<div class="events" style="height: 80px"></div><div class="events" style="height: 10px"></div>'
    useAutoScroll(ref([])).equalizeEventHeights()
    await nextTick()

    document.querySelectorAll<HTMLElement>('.events').forEach((e) => expect(e.style.height).toBe(''))
  })
})
