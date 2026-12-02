import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '../App.vue'
import { useWeatherStore } from '../stores/weatherStore'
import { useDashboardStore } from '../stores/dashboardStore'

const stubs = {
  RouterView: { template: '<div />' },
  Header: { template: '<header />' },
  Footer: { template: '<footer />' },
  AnnualRecapWrapper: { template: '<div />' },
  BirthdayEffect: { template: '<div />' },
  VeilleView: { template: '<div />' },
}

type Ecouteur = (e: KeyboardEvent) => void
const FONCTIONS = ['showAnnualRecap', 'nextSlide', 'prevSlide', 'goToSlide', 'recapStatus', 'stopBirthdayEffect'] as const

describe('App : raccourcis de débogage (mode développement seulement)', () => {
  let ecouteurs: Ecouteur[]
  let ajout: ReturnType<typeof vi.spyOn>

  /** Monte l'application en notant les écouteurs de clavier qu'elle pose : elle ne les retire jamais. */
  const monter = () => {
    vi.spyOn(useWeatherStore(), 'fetchWeather').mockResolvedValue(undefined as never)
    vi.spyOn(useDashboardStore(), 'suivreVeille').mockReturnValue(() => {})
    ajout = vi.spyOn(document, 'addEventListener')
    mount(App, { global: { stubs } })
    ecouteurs = ajout.mock.calls.filter(([type]) => type === 'keydown').map(([, f]) => f as Ecouteur)
    ajout.mockRestore()
  }
  /** Appuie sur une touche : tous les écouteurs la reçoivent, comme dans le navigateur. */
  const appuyer = (key: string, mods: Partial<KeyboardEventInit> = {}) => {
    const e = { key, ctrlKey: false, altKey: false, shiftKey: false, ...mods, preventDefault: vi.fn() }
    ecouteurs.forEach((f) => f(e as unknown as KeyboardEvent))
    return e
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(console, 'log').mockImplementation(() => {})
    for (const nom of FONCTIONS) delete (window as any)[nom]
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    for (const nom of FONCTIONS) delete (window as any)[nom]
  })

  it('en développement : cinq groupes de raccourcis sont posés', () => {
    monter()
    expect(ecouteurs).toHaveLength(5)
  })

  it('en production : aucun raccourci n’est posé', () => {
    vi.stubEnv('DEV', false)
    monter()
    expect(ecouteurs).toHaveLength(0)
  })

  it('Ctrl+L : journalise, sans rien d’autre', () => {
    monter()
    const e = appuyer('l', { ctrlKey: true })
    expect(e.preventDefault).toHaveBeenCalled()
    expect(console.log).toHaveBeenCalled()
  })

  it('une touche sans raccourci ne fait rien', () => {
    monter()
    for (const e of [appuyer('a'), appuyer('l'), appuyer('r', { ctrlKey: true }), appuyer('ArrowRight')]) {
      expect(e.preventDefault).not.toHaveBeenCalled()
    }
  })

  describe('contrôle du récap annuel', () => {
    it('Ctrl+Alt+R affiche le récap quand il est disponible', () => {
      monter()
      ;(window as any).showAnnualRecap = vi.fn()
      appuyer('r', { ctrlKey: true, altKey: true })
      expect((window as any).showAnnualRecap).toHaveBeenCalledTimes(1)
    })

    it('Alt+flèches changent de slide', () => {
      monter()
      ;(window as any).nextSlide = vi.fn()
      ;(window as any).prevSlide = vi.fn()
      appuyer('ArrowRight', { altKey: true })
      appuyer('ArrowLeft', { altKey: true })
      expect((window as any).nextSlide).toHaveBeenCalledTimes(1)
      expect((window as any).prevSlide).toHaveBeenCalledTimes(1)
    })

    it('Alt+1 à Alt+5 vont directement à la slide (numérotée depuis 0)', () => {
      monter()
      ;(window as any).goToSlide = vi.fn()
      appuyer('1', { altKey: true })
      appuyer('5', { altKey: true })
      expect((window as any).goToSlide).toHaveBeenNthCalledWith(1, 0)
      expect((window as any).goToSlide).toHaveBeenNthCalledWith(2, 4)
    })

    it('Alt+6 et les chiffres sans Alt ne font rien', () => {
      monter()
      ;(window as any).goToSlide = vi.fn()
      appuyer('6', { altKey: true })
      appuyer('3')
      expect((window as any).goToSlide).not.toHaveBeenCalled()
    })

    it('Alt+S affiche l’état du récap', () => {
      monter()
      ;(window as any).recapStatus = vi.fn()
      appuyer('s', { altKey: true })
      expect((window as any).recapStatus).toHaveBeenCalledTimes(1)
    })

    it('récap pas encore monté (fonctions absentes) : les raccourcis sont sans effet et sans erreur', () => {
      monter()
      const touches: [string, Partial<KeyboardEventInit>][] = [
        ['r', { ctrlKey: true, altKey: true }],
        ['ArrowRight', { altKey: true }],
        ['ArrowLeft', { altKey: true }],
        ['2', { altKey: true }],
        ['s', { altKey: true }],
      ]
      for (const [key, mods] of touches) expect(() => appuyer(key, mods)).not.toThrow()
    })
  })

  describe('effet d’anniversaire', () => {
    it('Ctrl+Alt+B déclenche l’effet en mode test, pour une personne fictive', () => {
      monter()
      const recu = vi.fn()
      document.addEventListener('birthday-detected', recu)
      appuyer('b', { ctrlKey: true, altKey: true })
      document.removeEventListener('birthday-detected', recu)

      expect(recu).toHaveBeenCalledTimes(1)
      expect((recu.mock.calls[0]![0] as CustomEvent).detail).toEqual({ person: 'Test Person', testMode: true })
    })

    it('Ctrl+Maj+B arrête l’effet quand il tourne, et sans erreur sinon', () => {
      monter()
      expect(() => appuyer('b', { ctrlKey: true, shiftKey: true })).not.toThrow()
      ;(window as any).stopBirthdayEffect = vi.fn()
      appuyer('b', { ctrlKey: true, shiftKey: true })
      expect((window as any).stopBirthdayEffect).toHaveBeenCalledTimes(1)
    })
  })
})
