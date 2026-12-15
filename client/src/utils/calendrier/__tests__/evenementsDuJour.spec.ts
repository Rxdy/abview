import { describe, it, expect } from 'vitest'
import {
  composerJournee,
  dateDepuis,
  evenementConcerneLeJour,
  fetesDuJour,
  formatDateLocale,
  transformerPourLeJour,
  trierParHeure,
} from '../evenementsDuJour'

const jour = (a: number, m: number, j: number, h = 0, min = 0) => new Date(a, m - 1, j, h, min)
const iso = (d: Date) => d.toISOString()

describe('formatDateLocale / dateDepuis', () => {
  it('formate en AAAA-MM-JJ, heure locale', () => {
    expect(formatDateLocale(jour(2026, 3, 5, 23, 59))).toBe('2026-03-05')
  })

  it('lit un objet Google, une date-heure ISO et une date seule (minuit local)', () => {
    expect(dateDepuis({ dateTime: '2026-06-01T10:00:00Z' })?.toISOString()).toBe('2026-06-01T10:00:00.000Z')
    expect(dateDepuis('2026-06-01T10:00:00Z')?.toISOString()).toBe('2026-06-01T10:00:00.000Z')
    expect(dateDepuis('2026-06-01')?.getTime()).toBe(jour(2026, 6, 1).getTime())
  })

  it('rend null pour une valeur absente ou une date seule illisible', () => {
    expect(dateDepuis(null)).toBeNull()
    expect(dateDepuis('')).toBeNull()
    expect(dateDepuis('abc-de-fg')).toBeNull()
  })
})

describe('evenementConcerneLeJour', () => {
  const maintenant = jour(2026, 6, 10, 12)

  it('un événement avec heure est présent le jour même, pas un autre', () => {
    const event = { start: iso(jour(2026, 6, 10, 14)), end: iso(jour(2026, 6, 10, 15)) }
    expect(evenementConcerneLeJour(event, jour(2026, 6, 10), maintenant)).toBe(true)
    expect(evenementConcerneLeJour(event, jour(2026, 6, 11), maintenant)).toBe(false)
  })

  it('un événement sur plusieurs jours est présent chaque jour de la période', () => {
    const event = { start: iso(jour(2026, 6, 8, 18)), end: iso(jour(2026, 6, 11, 10)) }
    for (const j of [8, 9, 10, 11]) expect(evenementConcerneLeJour(event, jour(2026, 6, j), maintenant)).toBe(true)
    expect(evenementConcerneLeJour(event, jour(2026, 6, 12), maintenant)).toBe(false)
  })

  it('un poste de nuit de l’agenda (22:45-07:00) ne s’affiche que le jour de son début', () => {
    const poste = { start: iso(jour(2026, 6, 10, 22, 45)), end: iso(jour(2026, 6, 11, 7)) }
    expect(evenementConcerneLeJour(poste, jour(2026, 6, 10), maintenant)).toBe(true)
    expect(evenementConcerneLeJour(poste, jour(2026, 6, 11), maintenant)).toBe(false)
  })

  it('un poste de planning avec horaires ne s’affiche que le jour de sa date', () => {
    const poste = { isPlanning: true, date: '2026-06-10', start: iso(jour(2026, 6, 10, 21)), end: iso(jour(2026, 6, 11, 5)) }
    expect(evenementConcerneLeJour(poste, jour(2026, 6, 10), maintenant)).toBe(true)
    expect(evenementConcerneLeJour(poste, jour(2026, 6, 11), maintenant)).toBe(false)
  })

  it('une journée entière sans fin ne dure qu’un jour', () => {
    const event = { start: '2026-12-25' }
    expect(evenementConcerneLeJour(event, jour(2026, 12, 25), maintenant)).toBe(true)
    expect(evenementConcerneLeJour(event, jour(2026, 12, 26), maintenant)).toBe(false)
  })

  it('une journée entière à date illisible est écartée', () => {
    expect(evenementConcerneLeJour({ start: 'xx-yy-zz' }, jour(2026, 6, 10), maintenant)).toBe(false)
  })

  it('un événement de planning du jour disparaît après son heure de fin, mais pas un jour à venir', () => {
    const event = { date: '2026-06-10', endTime: '11:00' }
    expect(evenementConcerneLeJour(event, jour(2026, 6, 10), jour(2026, 6, 10, 10, 30))).toBe(true)
    expect(evenementConcerneLeJour(event, jour(2026, 6, 10), jour(2026, 6, 10, 11, 1))).toBe(false)
    const demain = { date: '2026-06-11', endTime: '09:00' }
    expect(evenementConcerneLeJour(demain, jour(2026, 6, 11), jour(2026, 6, 10, 23))).toBe(true)
  })

  it('un événement sans date est quotidien', () => {
    expect(evenementConcerneLeJour({ title: 'Rituel' }, jour(2026, 6, 10), maintenant)).toBe(true)
  })
})

describe('transformerPourLeJour', () => {
  it('ne garde que le prénom d’un anniversaire et le type birthday', () => {
    const e = transformerPourLeJour({ summary: 'Anniversaire de Julie', type: 'x' }, '2026-06-10')
    expect(e.title).toBe('Julie')
    expect(e.type).toBe('birthday')
    expect(transformerPourLeJour({ summary: "Paul's birthday" }, '2026-06-10').title).toBe('Paul')
  })

  it('âge atteint lu dans la description, calculé pour le jour affiché', () => {
    const e = transformerPourLeJour({ summary: 'Anniversaire de Luis', description: 'Né en 1986' }, '2026-12-20')
    expect(e.title).toBe('Luis')
    expect(e.ageAnniversaire).toBe(40)
    // Même événement récurrent l'année suivante : l'âge suit la date donnée
    expect(transformerPourLeJour({ summary: 'Anniversaire de Luis', description: 'Né en 1986' }, '2027-12-20').ageAnniversaire).toBe(41)
  })

  it('âge atteint lu dans le titre, année entre parenthèses retirée du prénom', () => {
    const e = transformerPourLeJour({ summary: 'Anniversaire de Fanny (1990)' }, '2026-12-22')
    expect(e.title).toBe('Fanny')
    expect(e.ageAnniversaire).toBe(36)
  })

  it('sans année de naissance, aucun âge affiché', () => {
    expect(transformerPourLeJour({ summary: 'Anniversaire de Julie' }, '2026-06-10').ageAnniversaire).toBeNull()
    expect(transformerPourLeJour({ summary: 'Anniversaire de Julie', description: 'Penser au cadeau' }, '2026-06-10').ageAnniversaire).toBeNull()
  })

  it('titre par défaut et type par défaut', () => {
    const e = transformerPourLeJour({}, '2026-06-10')
    expect(e.title).toBe('Événement')
    expect(e.type).toBe('default')
  })

  it('un événement multi-jours n’affiche ses heures que le jour de son début', () => {
    const event = { start: '2026-06-10T22:00:00', end: '2026-06-12T08:00:00', startTime: '22:00', endTime: '08:00' }
    expect(transformerPourLeJour(event, '2026-06-10')).toMatchObject({ startTime: '22:00', endTime: '08:00' })
    expect(transformerPourLeJour(event, '2026-06-11')).toMatchObject({ startTime: '', endTime: '' })
  })
})

describe('trierParHeure', () => {
  it('place les événements sans heure d’abord, puis trie par heure', () => {
    const tries = trierParHeure([{ id: 'c', startTime: '14:30' }, { id: 'a' }, { id: 'b', startTime: '09:05' }])
    expect(tries.map((e) => e.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('fetesDuJour', () => {
  it('donne les fêtes du jour avec un identifiant et une catégorie', () => {
    const fetes = fetesDuJour(jour(2026, 5, 1))
    expect(fetes.map((f) => f.type)).toContain('labor')
    expect(fetes[0].id).toMatch(/^holiday-/)
  })

  it('le 1er janvier de l’année suivante est affiché sur une semaine qui enjambe le 31 décembre', () => {
    // Régression : les fêtes étaient calculées avec l'année en cours, et non celle du jour affiché
    const premierJanvier = fetesDuJour(jour(2027, 1, 1))
    expect(premierJanvier.map((f) => f.type)).toContain('newyear')
    expect(premierJanvier[0].date).toBe('2027-01-01')
  })

  it('aucune fête un jour ordinaire', () => {
    expect(fetesDuJour(jour(2026, 6, 10))).toEqual([])
  })
})

describe('composerJournee', () => {
  it('compose les cartes : événements triés puis fêtes, avec catégorie, étiquette et image', () => {
    const events = [
      { id: 'b', summary: 'Médecin', start: iso(jour(2026, 5, 1, 15)), end: iso(jour(2026, 5, 1, 16)), startTime: '15:00', endTime: '16:00' },
      { id: 'a', summary: 'Poubelle', type: 'jaune', date: '2026-05-01' },
    ]
    const cartes = composerJournee(events, jour(2026, 5, 1), { categories: {}, estSombre: false, maintenant: jour(2026, 5, 1, 8) })

    expect(cartes.map((c) => c.id)).toEqual(['a', 'b', 'holiday-fête-du-travail'])
    expect(cartes[2]).toMatchObject({ categorie: expect.any(String), image: expect.any(String) })
    // pas d'étiquette qui répète le titre
    expect(cartes[0].etiquette).toBe('')
  })

  it('une journée sans rien donne une liste vide', () => {
    expect(composerJournee([], jour(2026, 6, 10), { categories: {}, estSombre: true })).toEqual([])
  })
})
