import { describe, it, expect } from 'vitest'
import { CONFIGURATION_PAR_DEFAUT, type Configuration } from '../configuration'
import { ajouter, ajouterEnPoussant, deplacerEnPoussant, obstacle, rectangleDe } from '../edition'

const standard = (): Configuration => structuredClone(CONFIGURATION_PAR_DEFAUT)
const vide = (): Configuration => ({ nom: 'Vide', placements: [] })

describe('edition (cas limites)', () => {
  it('ajouter : module inconnu ou grille pleine, rien n’est ajouté', () => {
    expect(ajouter(vide(), 'inconnu')).toBeNull()
    expect(ajouter(standard(), 'photos')).toBeNull() // la grille standard est pleine
    expect(obstacle(standard(), 'photos')).toBe('place')
  })

  it('ajouter : pose le module à la première place libre', () => {
    const config = ajouter(vide(), 'meteo')!
    expect(config.placements).toEqual([{ id: 'meteo', module: 'meteo', x: 1, y: 1 }])
  })

  it('deplacerEnPoussant : un identifiant inconnu ne déplace rien', () => {
    expect(deplacerEnPoussant(standard(), 'fantome', 3, 3)).toBeNull()
  })

  it('deplacerEnPoussant : un module dont le type n’existe plus ne peut pas être poussé', () => {
    const config: Configuration = { nom: 'Ancien', placements: [{ id: 'x', module: 'disparu', x: 1, y: 1 }] }
    expect(deplacerEnPoussant(config, 'x', 2, 2)).toBeNull()
  })

  it('ajouterEnPoussant : module inconnu, rien n’est ajouté', () => {
    expect(ajouterEnPoussant(vide(), 'inconnu', 1, 1)).toBeNull()
  })

  it('rectangleDe : le rectangle d’un placement, ou rien s’il n’existe pas', () => {
    expect(rectangleDe(standard(), 'meteo')).toEqual({ x: 1, y: 6, largeur: 4, hauteur: 3 })
    expect(rectangleDe(standard(), 'fantome')).toBeUndefined()
  })
})
