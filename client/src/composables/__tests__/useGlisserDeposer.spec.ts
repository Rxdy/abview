import { describe, it, expect, beforeEach, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { styleCase, styleRect, useGlisserDeposer } from '../useGlisserDeposer'
import { CONFIGURATION_PAR_DEFAUT, type Configuration } from '../../modules/configuration'

// Grille de 12 × 8 cases de 100 px, avec la marge de 6 px du cadre : origine (6, 6)
const grille = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1212, height: 812 }) } as unknown as HTMLElement

const pointeur = (type: 'pointermove' | 'pointerup', x: number, y: number) =>
  window.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y }))
const depart = (x: number, y: number) => ({ clientX: x, clientY: y }) as PointerEvent

describe('useGlisserDeposer', () => {
  let brouillon: Configuration
  let selection = ref<string | null>(null)
  let appliquerPousse: ReturnType<typeof vi.fn>

  const monter = (el: HTMLElement | null = grille) => {
    brouillon = reactive(structuredClone(CONFIGURATION_PAR_DEFAUT))
    selection = ref<string | null>(null)
    appliquerPousse = vi.fn(() => true)
    return useGlisserDeposer({ brouillon, selection, grilleEl: ref(el), appliquerPousse })
  }

  beforeEach(() => vi.clearAllMocks())

  it('styleCase et styleRect posent explicitement chaque case et chaque module', () => {
    expect(styleCase(1)).toEqual({ gridColumn: '1', gridRow: '1' })
    expect(styleCase(13)).toEqual({ gridColumn: '1', gridRow: '2' })
    expect(styleCase(96)).toEqual({ gridColumn: '12', gridRow: '8' })
    expect(styleRect(3, 6, 4, 3)).toEqual({ gridColumn: '3 / span 4', gridRow: '6 / span 3' })
  })

  describe('module déjà posé', () => {
    it('suit le pointeur, puis se pose sur la case la plus proche au relâchement', () => {
      const dnd = monter()
      brouillon.placements = brouillon.placements.filter((p) => p.id !== 'taches') // de la place à droite de la météo
      dnd.debutGlisse(depart(50, 650), { id: 'meteo', x: 1, y: 6 })

      expect(selection.value).toBe('meteo')
      expect(dnd.glisse.value).toEqual({ id: 'meteo', dx: 0, dy: 0 })

      pointeur('pointermove', 250, 650)
      expect(dnd.glisse.value).toEqual({ id: 'meteo', dx: 200, dy: 0 })

      pointeur('pointerup', 250, 650)
      expect(dnd.glisse.value).toBeNull()
      expect(appliquerPousse).toHaveBeenCalledTimes(1)
      const placement = appliquerPousse.mock.calls[0]![0].config.placements.find((p: { id: string }) => p.id === 'meteo')
      expect(placement.x).toBe(3)
    })

    it('un déplacement impossible (aucune place) est refusé par l’éditeur : le module revient', () => {
      const dnd = monter() // grille pleine : le module en poussant un autre ne trouverait pas de place
      appliquerPousse.mockReturnValue(false)
      dnd.debutGlisse(depart(50, 650), { id: 'meteo', x: 1, y: 6 })
      pointeur('pointerup', 250, 650)

      expect(dnd.glisse.value).toBeNull()
      expect(brouillon.placements.find((p) => p.id === 'meteo')!.x).toBe(1)
    })

    it('un déplacement de moins d’une demi-case ne change rien', () => {
      const dnd = monter()
      dnd.debutGlisse(depart(50, 650), { id: 'meteo', x: 1, y: 6 })
      pointeur('pointerup', 80, 660)

      expect(appliquerPousse).not.toHaveBeenCalled()
      expect(dnd.glisse.value).toBeNull()
    })

    it('arrête d’écouter le pointeur après le relâchement', () => {
      const dnd = monter()
      dnd.debutGlisse(depart(50, 650), { id: 'meteo', x: 1, y: 6 })
      pointeur('pointerup', 50, 650)
      pointeur('pointermove', 400, 400)

      expect(dnd.glisse.value).toBeNull()
    })

    it('grille pas encore affichée : rien ne démarre', () => {
      const dnd = monter(null)
      dnd.debutGlisse(depart(50, 650), { id: 'meteo', x: 1, y: 6 })

      expect(dnd.glisse.value).toBeNull()
      expect(selection.value).toBeNull()
    })
  })

  describe('depuis la palette', () => {
    it('montre un fantôme vert sur une place libre, et pose le module au relâchement (sélectionné)', () => {
      const dnd = monter()
      brouillon.placements = brouillon.placements.filter((p) => p.id !== 'taches') // libère le bas à droite
      dnd.debutGlissePalette(depart(0, 0), 'photos') // 4 × 3

      pointeur('pointermove', 750, 750) // colonne 8, ligne 8 → le pointeur tient le centre : x 6, y 7
      expect(dnd.cible.value?.valide).toBe(false) // y 7 + 3 lignes dépasse la grille
      pointeur('pointermove', 750, 650) // colonne 8, ligne 7 → x 6, y 6
      expect(dnd.cible.value).toEqual({ valide: true, style: styleRect(6, 6, 4, 3) })

      pointeur('pointerup', 750, 650)
      expect(dnd.cible.value).toBeNull()
      expect(appliquerPousse).toHaveBeenCalledTimes(1)
      expect(appliquerPousse.mock.calls[0]![1]).toBe(true)
    })

    it('grille pleine : le fantôme est rouge', () => {
      const dnd = monter() // calendrier + météo + tâches occupent tout
      dnd.debutGlissePalette(depart(0, 0), 'photos')
      pointeur('pointermove', 750, 650)

      expect(dnd.cible.value?.valide).toBe(false)
    })

    it('hors de la grille : pas de fantôme, rien n’est posé', () => {
      const dnd = monter()
      dnd.debutGlissePalette(depart(0, 0), 'photos')
      pointeur('pointermove', -50, -50)
      expect(dnd.cible.value).toBeNull()

      pointeur('pointerup', -50, -50)
      expect(appliquerPousse).not.toHaveBeenCalled()
    })

    it('un simple clic ne pose rien ici : cliquerPalette s’en charge', () => {
      const dnd = monter()
      dnd.debutGlissePalette(depart(10, 10), 'photos')
      pointeur('pointermove', 12, 12) // moins de 6 px
      pointeur('pointerup', 12, 12)

      expect(appliquerPousse).not.toHaveBeenCalled()
      expect(dnd.clicApresGlisse()).toBe(false)
    })

    it('après un vrai glissé, le clic qui suit est ignoré une seule fois', () => {
      const dnd = monter()
      dnd.debutGlissePalette(depart(0, 0), 'photos')
      pointeur('pointermove', 300, 300)
      pointeur('pointerup', 300, 300)

      expect(dnd.clicApresGlisse()).toBe(true)
      expect(dnd.clicApresGlisse()).toBe(false)
    })

    it('module inconnu : rien ne démarre', () => {
      const dnd = monter()
      dnd.debutGlissePalette(depart(0, 0), 'inconnu')
      pointeur('pointermove', 300, 300)

      expect(dnd.cible.value).toBeNull()
    })
  })
})
