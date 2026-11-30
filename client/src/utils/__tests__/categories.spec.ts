import { describe, it, expect } from 'vitest'
import { categorieEvenement, imageEvenement, titreAffiche, ETIQUETTES } from '../categories'

describe('categorieEvenement', () => {
  it('suit la catégorie déclarée par la source (JSON des horaires, propriété privée Google)', () => {
    expect(categorieEvenement({ type: 'default', titre: 'Charlène — Matin', categorie: 'travail' })).toBe('travail')
    expect(categorieEvenement({ type: 'work', titre: 'Luis', categorie: 'sport' })).toBe('sport')
  })

  it('ignore une catégorie déclarée inconnue', () => {
    expect(categorieEvenement({ type: 'work', titre: 'Luis', categorie: 'n-importe-quoi' })).toBe('travail')
  })

  it('classe par la couleur Google quand config.json l\'associe à une catégorie', () => {
    const regles = { couleurs: { '3': 'garde' } }
    expect(categorieEvenement({ type: 'default', titre: 'Lyam et Noah', couleur: '3' }, regles)).toBe('garde')
    expect(categorieEvenement({ type: 'default', titre: 'Lyam et Noah', couleur: '7' }, regles)).toBe('autre')
  })

  it('la catégorie déclarée passe avant la couleur', () => {
    expect(categorieEvenement({ categorie: 'travail', couleur: '3' }, { couleurs: { '3': 'garde' } })).toBe('travail')
  })

  it.each([
    ['birthday', 'anniversaire'],
    ['bastille', 'national'],
    ['armistice', 'national'],
    ['christmas', 'religieux'],
    ['catholic', 'religieux'],
    ['pentecote', 'religieux'],
    ['halloween', 'autre'],
    ['jaune', 'poubelle'],
    ['noire', 'poubelle'],
    ['garde-alternee', 'garde'],
    ['rugby', 'sport'],
    ['work', 'travail'],
  ])('type %s → %s', (type, attendu) => {
    expect(categorieEvenement({ type })).toBe(attendu)
  })

  it('ne devine plus rien d\'un prénom ou d\'un titre de poste', () => {
    expect(categorieEvenement({ type: 'default', titre: 'Charlène — Matin' })).toBe('autre')
    expect(categorieEvenement({ type: 'default', titre: 'Lyam et Noah' })).toBe('autre')
  })

  it('classe Santé et Rendez-vous par mots-clés, sans accents ni majuscules', () => {
    expect(categorieEvenement({ type: 'default', titre: 'Dentiste Luis' })).toBe('sante')
    expect(categorieEvenement({ type: 'default', titre: 'Séance KINÉ' })).toBe('sante')
    expect(categorieEvenement({ type: 'default', titre: 'Rendez vous véhicule Renault Rudy' })).toBe('rdv')
    expect(categorieEvenement({ type: 'default', titre: 'RDV banque' })).toBe('rdv')
  })

  it('prend les mots-clés de config.json', () => {
    const regles = { motsCles: { sante: ['neuropsy'], sport: ['piscine'] } }
    expect(categorieEvenement({ type: 'default', titre: 'Lyam NeuroPsy' }, regles)).toBe('sante')
    expect(categorieEvenement({ type: 'default', titre: 'Piscine' }, regles)).toBe('sport')
  })

  it('ne confond pas un mot-clé au milieu d\'un mot', () => {
    expect(categorieEvenement({ type: 'default', titre: 'Opsys réunion' })).toBe('autre')
  })

  it('a une étiquette pour chaque catégorie sauf « autre »', () => {
    expect(ETIQUETTES.rdv).toBe('Rendez-vous')
    expect(ETIQUETTES.autre).toBe('')
    expect(ETIQUETTES.national).toBe('') // fêtes : pas d'étiquette au-dessus du titre
    expect(ETIQUETTES.religieux).toBe('')
  })
})

describe('titreAffiche', () => {
  it.each([
    ['Rendez vous véhicule Renault Rudy', 'Véhicule Renault Rudy'],
    ['Rendez-vous : banque', 'Banque'],
    ['RDV coiffeur', 'Coiffeur'],
    ['Garage rdv contrôle technique', 'Garage contrôle technique'],
  ])('rendez-vous « %s » → « %s »', (titre, attendu) => {
    expect(titreAffiche(titre, 'rdv')).toBe(attendu)
  })

  it('garde le titre tel quel hors rendez-vous, ou s\'il ne reste rien', () => {
    expect(titreAffiche('Dentiste Luis', 'sante')).toBe('Dentiste Luis')
    expect(titreAffiche('RDV', 'rdv')).toBe('RDV')
    expect(titreAffiche('Garage Renault', 'rdv')).toBe('Garage Renault') // reconnu par la couleur
  })
})

describe('imageEvenement', () => {
  it('donne une image jour et une image nuit pour les anniversaires', () => {
    expect(imageEvenement('birthday', false)).toBeTruthy()
    expect(imageEvenement('birthday', true)).not.toBe(imageEvenement('birthday', false))
  })

  it.each(['newyear', 'christmas', 'easter', 'labor', 'pentecote', 'halloween', 'bastille', 'victory', 'armistice', 'ramadan', 'lent', 'catholic'])(
    '%s a une image jour et une image nuit, différentes', (type) => {
      expect(imageEvenement(type, false)).toBeTruthy()
      expect(imageEvenement(type, true)).toBeTruthy()
      expect(imageEvenement(type, true)).not.toBe(imageEvenement(type, false))
    })

  it('Noël a sa propre image, plus celle du Nouvel An', () => {
    expect(imageEvenement('christmas', false)).not.toBe(imageEvenement('newyear', false))
  })

  it('le 8 mai et le 11 novembre partagent l\'image de commémoration', () => {
    expect(imageEvenement('victory', false)).toBe(imageEvenement('armistice', false))
  })

  it('sans image (événement ordinaire) → null', () => {
    expect(imageEvenement('default', false)).toBeNull()
  })
})
