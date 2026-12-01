import { describe, it, expect } from 'vitest'
import { fusionnerEvenements, transformCalendarEvents } from '../agenda'

const maintenant = new Date(2026, 5, 10, 12, 0)
const iso = (h: number, jour = 10) => new Date(2026, 5, jour, h).toISOString()

describe('fusionnerEvenements', () => {
  it('écarte l’événement d’agenda qui double un événement de planning (même titre, même jour, même heure)', () => {
    const planning = [{ title: 'Luis', date: '2026-06-10', start: iso(14), end: iso(18), startTime: '14:00' }]
    const agenda = [
      { title: 'Luis', start: '2026-06-10', startTime: '14:00' },
      { title: 'Dentiste', start: iso(15), end: iso(16), startTime: '15:00' },
    ]
    const tous = fusionnerEvenements(planning, agenda, maintenant)
    expect(tous.map((e) => e.title)).toEqual(['Luis', 'Dentiste'])
  })

  it('retire les événements terminés et ceux sans date, et trie par début', () => {
    const agenda = [
      { title: 'Soir', start: iso(20), end: iso(21) },
      { title: 'Terminé', start: iso(9), end: iso(10) },
      { title: 'Sans date' },
      { title: 'Date folle', start: 'pas une date' },
      { title: 'Après-midi', start: iso(15), end: iso(16) },
    ]
    expect(fusionnerEvenements([], agenda, maintenant).map((e) => e.title)).toEqual(['Après-midi', 'Soir'])
  })

  it('une journée entière sans fin dure toute la journée : elle reste jusqu’au soir', () => {
    const soir = new Date(2026, 5, 10, 23, 30)
    expect(fusionnerEvenements([], [{ title: 'Férié', start: '2026-06-10' }], soir)).toHaveLength(1)
    expect(fusionnerEvenements([], [{ title: 'Férié', start: '2026-06-10' }], new Date(2026, 5, 11, 12, 0))).toHaveLength(0)
  })
})

describe('transformCalendarEvents', () => {
  it('extrait les heures, le type anniversaire et le titre par défaut', () => {
    const [e, anniv, sansTitre] = transformCalendarEvents([
      { summary: 'Réunion', start: '2026-06-10T09:30:00', end: '2026-06-10T10:45:00' },
      { summary: 'Anniversaire de Léa', start: '2026-06-11' },
      { start: '2026-06-12' },
    ])
    expect(e.startTime).toMatch(/^09[:h]30$/)
    expect(e.endTime).toMatch(/^10[:h]45$/)
    expect(anniv.type).toBe('birthday')
    expect(anniv.startTime).toBeNull()
    expect(sansTitre.title).toBe('Événement')
  })

  it('poste de planning-relay : prénom en titre, poste dans la pastille', () => {
    const [e] = transformCalendarEvents([{ summary: 'Charlène — Matin (modifié)', categorie: 'travail', start: '2026-06-10T08:00:00' }])
    expect(e.title).toBe('Charlène (modifié)')
    expect(e.shift).toBe('Matin')
  })

  it('poubelle publiée par planning-relay : type jaune ou noire et titre Poubelle', () => {
    const [e] = transformCalendarEvents([{ summary: 'Poubelle — Jaune', categorie: 'poubelle', start: '2026-06-10' }])
    expect(e.type).toBe('jaune')
    expect(e.title).toBe('Poubelle')
  })
})
