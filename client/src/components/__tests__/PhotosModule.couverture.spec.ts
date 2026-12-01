import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PhotosModule from '../PhotosModule.vue'
import { photosService } from '../../services/photosService'
import { DUREE_CHANGEMENT } from '../../modules/dispositionsPhotos'
import type { Orientation, PhotoAffichee } from '../../utils/photosDemo'

let n = 0
const photo = (o: Orientation): PhotoAffichee => ({ id: `p${n++}`, url: `data:image/svg+xml;utf8,${o}${n}`, orientation: o })

describe('PhotosModule (cas limites)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    n = 0
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('un emplacement sans photo (service qui n’en a pas assez) ne bloque pas le renouvellement : seules les photos présentes sont exclues', async () => {
    const demandes: string[][] = []
    vi.spyOn(photosService, 'aleatoires').mockImplementation(async (orientations, exclure = []) => {
      demandes.push(exclure)
      return orientations.map((o, i) => (i === 0 ? photo(o) : undefined)) as PhotoAffichee[]
    })
    const w = mount(PhotosModule, { props: { variante: 'trois' }, global: { stubs: { transition: false } } })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(DUREE_CHANGEMENT + 1)
    await flushPromises()

    expect(demandes[0]).toEqual([]) // premier tirage : rien à exclure
    expect(demandes[1]).toEqual(['p0']) // le second exclut seulement la photo qui était à l'écran
    w.unmount()
  })

  it('démonté avant la fin du premier tirage : rien n’est posé ni replanifié', async () => {
    let finir!: (p: PhotoAffichee[]) => void
    const aleatoires = vi.spyOn(photosService, 'aleatoires').mockReturnValue(new Promise((r) => (finir = r)))
    const w = mount(PhotosModule, { props: { variante: 'un' }, global: { stubs: { transition: false } } })
    w.unmount()
    finir([photo('paysage')])
    await flushPromises()
    await vi.advanceTimersByTimeAsync(DUREE_CHANGEMENT * 2)

    expect(aleatoires).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
