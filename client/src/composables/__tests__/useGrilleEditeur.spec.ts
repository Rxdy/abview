import { describe, it, expect, afterEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { infobulle, useGrilleEditeur, valeurChamp } from '../useGrilleEditeur'
import { CONFIGURATION_PAR_DEFAUT } from '../../modules/configuration'
import type { Reglage } from '../../modules/registre'

let monte: VueWrapper | null = null
/** Le composable ne s'utilise que dans un composant (il pose un écouteur clavier au montage). */
function monter() {
  let editeur!: ReturnType<typeof useGrilleEditeur>
  monte = mount(
    defineComponent({
      setup() {
        editeur = useGrilleEditeur()
        return () => h('div')
      },
    }),
    { attachTo: document.body }
  )
  return editeur
}
const champ = (valeur: string) => ({ target: { value: valeur } }) as unknown as Event
const reglage = (type: Reglage['type'], extra: Partial<Reglage> = {}): Reglage => ({ cle: 'x', libelle: 'X', type, ...extra })
const touche = (key: string, extra: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra })
  document.body.dispatchEvent(e)
  return e
}

describe('useGrilleEditeur', () => {
  afterEach(() => {
    monte?.unmount()
    monte = null
  })

  describe('valeurChamp', () => {
    it('affiche une liste de textes séparée par des virgules, et une valeur absente comme vide', () => {
      expect(valeurChamp('liste-texte', ['Rudy', 'Léa'])).toBe('Rudy, Léa')
      expect(valeurChamp('texte', undefined)).toBe('')
      expect(valeurChamp('nombre', null)).toBe('')
      expect(valeurChamp('nombre', 30)).toBe(30)
      expect(valeurChamp('texte', 'abc')).toBe('abc')
    })
  })

  describe('infobulle', () => {
    it('dit l’action possible, ou pourquoi l’icône est grisée', () => {
      const config = structuredClone(CONFIGURATION_PAR_DEFAUT)
      expect(infobulle(config, 'agenda')).toBeDefined()
      expect(infobulle(config, 'calendrier')).toMatch(/déjà placé sur l’écran/)
      expect(infobulle(config, 'photos')).toMatch(/plus de place/) // la grille standard est pleine
      config.placements = []
      expect(infobulle(config, 'photos')).toMatch(/cliquez pour ajouter/)
    })

    it('un module qui peut être placé plusieurs fois le dit', () => {
      const config = structuredClone(CONFIGURATION_PAR_DEFAUT)
      config.placements = [
        { id: 'p1', module: 'photos', x: 1, y: 1 },
        { id: 'p2', module: 'photos', x: 5, y: 1 },
        { id: 'p3', module: 'photos', x: 9, y: 1 },
      ]
      expect(infobulle(config, 'photos')).toMatch(/déjà placé 3 fois/)
    })
  })

  it('part de la disposition standard, sans sélection ni message', () => {
    const e = monter()
    expect(e.brouillon.placements.map((p) => p.id)).toEqual(['calendrier', 'meteo', 'taches'])
    expect(e.selection.value).toBeNull()
    expect(e.message.value).toBe('')
    expect(e.erreurs.value).toEqual([])
    expect(e.peutEnregistrer.value).toBe(true)
    expect(e.modulesAffiches.value).toHaveLength(3)
  })

  it('un nom vide empêche d’enregistrer', () => {
    const e = monter()
    e.brouillon.nom = '   '
    expect(e.peutEnregistrer.value).toBe(false)
  })

  it('ignore un module dont le type est inconnu dans l’affichage de la grille', () => {
    const e = monter()
    e.brouillon.placements = [...e.brouillon.placements, { id: 'x', module: 'inconnu', x: 1, y: 1 }]
    expect(e.modulesAffiches.value.map((m) => m.id)).not.toContain('x')
  })

  describe('ajouter et retirer', () => {
    it('cliquerPalette pose le module à la première place libre et le sélectionne', () => {
      const e = monter()
      e.selection.value = 'meteo'
      e.retirerModule()
      expect(e.selection.value).toBeNull()
      e.cliquerPalette('meteo')

      expect(e.brouillon.placements.map((p) => p.module)).toContain('meteo')
      expect(e.selection.value).toBe(e.brouillon.placements.at(-1)!.id)
    })

    it('grille pleine : l’ajout ne change rien et ne dit rien', () => {
      const e = monter()
      const avant = JSON.stringify(e.brouillon.placements)
      e.cliquerPalette('photos')

      expect(JSON.stringify(e.brouillon.placements)).toBe(avant)
      expect(e.message.value).toBe('')
    })

    it('retirerModule sans sélection ne fait rien', () => {
      const e = monter()
      e.retirerModule()
      expect(e.brouillon.placements).toHaveLength(3)
    })
  })

  describe('déplacer', () => {
    it('bouger sans sélection ne fait rien', () => {
      const e = monter()
      e.bouger(1, 0)
      expect(e.brouillon.placements.find((p) => p.id === 'meteo')!.x).toBe(1)
    })

    it('bouger pousse la sélection d’une case', () => {
      const e = monter()
      e.brouillon.placements = e.brouillon.placements.filter((p) => p.id !== 'taches')
      e.selection.value = 'meteo'
      e.bouger(1, 0)
      expect(e.brouillon.placements.find((p) => p.id === 'meteo')!.x).toBe(2)
    })

    it('au bord de la grille, rien ne bouge', () => {
      const e = monter()
      e.selection.value = 'calendrier'
      e.bouger(-1, 0)
      expect(e.brouillon.placements.find((p) => p.id === 'calendrier')!.x).toBe(1)
    })
  })

  describe('régler un module', () => {
    const avecTaches = () => {
      const e = monter()
      e.selection.value = 'taches'
      return e
    }
    const reglagesDe = (e: ReturnType<typeof monter>) => e.brouillon.placements.find((p) => p.id === 'taches')!.reglages

    it('sans module sélectionné, ne fait rien', () => {
      const e = monter()
      e.regler(reglage('texte'), champ('abc'))
      e.changerTaille(champ('moyen'))
      expect(e.brouillon.placements.every((p) => !p.reglages)).toBe(true)
    })

    it('liste de textes : découpe aux virgules et retire les vides', () => {
      const e = avecTaches()
      e.regler(reglage('liste-texte'), champ(' Rudy , ,Léa '))
      expect(reglagesDe(e)).toEqual({ x: ['Rudy', 'Léa'] })
    })

    it('nombre : convertit, et un champ vidé retire le réglage', () => {
      const e = avecTaches()
      e.regler(reglage('nombre'), champ('45'))
      expect(reglagesDe(e)).toEqual({ x: 45 })
      e.regler(reglage('nombre'), champ(''))
      expect(reglagesDe(e)?.x).toBeUndefined()
    })

    it('texte : garde la valeur telle quelle', () => {
      const e = avecTaches()
      e.regler(reglage('texte'), champ('abc'))
      expect(reglagesDe(e)).toEqual({ x: 'abc' })
    })

    it('choix : la première option est la valeur par défaut et n’est pas gardée', () => {
      const e = avecTaches()
      const choix = reglage('choix', { options: [{ valeur: 'a', libelle: 'A' }, { valeur: 'b', libelle: 'B' }] })
      e.regler(choix, champ('b'))
      expect(reglagesDe(e)).toEqual({ x: 'b' })
      e.regler(choix, champ('a'))
      expect(reglagesDe(e)?.x).toBeUndefined()
    })

    it('changerTaille passe à une autre variante', () => {
      const e = avecTaches()
      e.changerTaille(champ('moyen'))
      expect(e.brouillon.placements.find((p) => p.id === 'taches')!.variante).toBe('moyen')
      expect(e.premiereVariante.value).toBe('large')
      expect(e.reglagesVisibles.value.map((r) => r.cle)).toEqual(['listes'])
    })
  })

  describe('clavier', () => {
    it('Échap désélectionne', () => {
      const e = monter()
      e.selection.value = 'meteo'
      touche('Escape')
      expect(e.selection.value).toBeNull()
    })

    it('Suppr retire le module sélectionné', () => {
      const e = monter()
      e.selection.value = 'meteo'
      const evenement = touche('Delete')
      expect(evenement.defaultPrevented).toBe(true)
      expect(e.brouillon.placements.map((p) => p.id)).not.toContain('meteo')
    })

    it('une autre touche ne fait rien', () => {
      const e = monter()
      e.selection.value = 'meteo'
      touche('a')
      expect(e.selection.value).toBe('meteo')
    })

    it('ne réagit plus une fois le composant démonté', () => {
      const e = monter()
      e.selection.value = 'meteo'
      const retirer = vi.spyOn(window, 'removeEventListener')
      monte!.unmount()
      monte = null

      expect(retirer).toHaveBeenCalledWith('keydown', expect.any(Function))
      touche('Delete')
      expect(e.brouillon.placements.map((p) => p.id)).toContain('meteo')
    })
  })
})
