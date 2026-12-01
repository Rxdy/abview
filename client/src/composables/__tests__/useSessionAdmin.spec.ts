import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ref } from 'vue'
import { CLE_JETON, useSessionAdmin } from '../useSessionAdmin'

describe('useSessionAdmin', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('reprend le jeton gardé par l’onglet', () => {
    sessionStorage.setItem(CLE_JETON, 'secret')
    const { jeton } = useSessionAdmin(ref(''))
    expect(jeton.value).toBe('secret')
  })

  it('garde le jeton saisi pour la session de navigation', () => {
    const { jeton, garderJeton } = useSessionAdmin(ref(''))
    jeton.value = 'nouveau'
    garderJeton()
    expect(sessionStorage.getItem(CLE_JETON)).toBe('nouveau')
  })

  it('exigerJeton : sans jeton, ouvre le réglage et dit quoi faire', () => {
    const message = ref('')
    const { reglageJeton, exigerJeton } = useSessionAdmin(message)

    expect(exigerJeton()).toBe(false)
    expect(reglageJeton.value).toBe(true)
    expect(message.value).toMatch(/jeton d’administration/)
  })

  it('exigerJeton : avec un jeton, laisse passer sans rien afficher', () => {
    const message = ref('')
    const { jeton, reglageJeton, exigerJeton } = useSessionAdmin(message)
    jeton.value = 'secret'

    expect(exigerJeton()).toBe(true)
    expect(reglageJeton.value).toBe(false)
    expect(message.value).toBe('')
  })

  it('navigation privée (stockage refusé) : pas d’erreur, le jeton reste en mémoire', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refusé')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refusé')
    })

    const { jeton, garderJeton } = useSessionAdmin(ref(''))
    expect(jeton.value).toBe('')
    jeton.value = 'en-memoire'
    expect(() => garderJeton()).not.toThrow()
    expect(jeton.value).toBe('en-memoire')
  })
})
