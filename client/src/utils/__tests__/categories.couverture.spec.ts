import { describe, it, expect } from 'vitest'
import { categorieEvenement, imageEvenement, titreAffiche } from '../categories'

describe('categories (valeurs absentes)', () => {
  it('un événement sans type ni titre tombe sur « autre »', () => {
    expect(categorieEvenement({})).toBe('autre')
    expect(categorieEvenement({ type: undefined, titre: undefined })).toBe('autre')
  })

  it('un type reconnu, même en majuscules, donne sa catégorie sans regarder le titre', () => {
    expect(categorieEvenement({ type: 'BIRTHDAY', titre: 'Dentiste' })).toBe(categorieEvenement({ type: 'birthday' }))
  })

  it('des règles sans mots-clés de rendez-vous : les mots par défaut servent encore', () => {
    const avecRegles = { motsCles: { sport: ['yoga'] } }
    expect(titreAffiche('Rendez-vous dentiste', 'rdv', avecRegles)).toBe('Dentiste')
    expect(categorieEvenement({ titre: 'Cours de yoga' }, avecRegles)).toBe('sport')
  })

  it('des règles dont la liste de rendez-vous est vide : le titre est laissé tel quel', () => {
    expect(titreAffiche('Rendez-vous dentiste', 'rdv', { motsCles: { rdv: [] } })).toBe('Rendez-vous dentiste')
  })

  it('une liste de rendez-vous explicitement absente est traitée comme vide', () => {
    expect(titreAffiche('Rendez-vous dentiste', 'rdv', { motsCles: { rdv: undefined } })).toBe('Rendez-vous dentiste')
  })

  it('imageEvenement sans type : pas d’image', () => {
    expect(imageEvenement(undefined, false)).toBeNull()
    expect(imageEvenement(undefined, true)).toBeNull()
  })
})
