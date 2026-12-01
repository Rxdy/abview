import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useCalendarStore } from '../calendarStore'

// Mardi 1er décembre 2026, 6 h : semaine ISO 49 (impaire). Le planning couvre les 8 jours qui suivent.
const MAINTENANT = new Date('2026-12-01T06:00:00')

describe('calendarStore : règles de planning (cas limites)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
    vi.setSystemTime(MAINTENANT)
  })
  afterEach(() => vi.useRealTimers())

  const evenements = (horaires: any[]) => {
    const store = useCalendarStore()
    store.horaires = horaires
    return store.allEvents
  }

  it('un planning sans nom ni type reconnu (entrée vide) est ignoré, les autres comptent', () => {
    const tous = evenements([null, undefined, { type: 'allday', name: 'Sortie', days: ['wednesday'] }])
    expect(tous.map((e) => e.title)).toEqual(['Sortie'])
  })

  it('garde alternée sans exceptions de vacances : suit les semaines paires et impaires', () => {
    const tous = evenements([
      { type: 'garde_alternee', name: 'Lyam & Noah', weeks: { odd: 'Chez Papa', even: 'Chez Maman' } },
    ])
    const jours = tous.filter((e) => e.type === 'garde-alternee').map((e) => e.date)
    expect(jours).toContain('2026-12-02') // semaine 49, impaire : chez Papa
    expect(jours).not.toContain('2026-12-07') // semaine 50, paire : chez Maman
  })

  it('une poubelle dont la semaine n’est pas dans la rotation est « inconnue », sans planter', () => {
    const tous = evenements([
      {
        type: 'fixed',
        name: 'Poubelle',
        schedule: { tuesday: ['18:00-19:00'] },
        rotationType: 'alternate',
        alternating: [{ weekMod2: 5, type: 'Jaune' }], // jamais 5 : aucune semaine ne correspond
      },
    ])
    expect(tous.length).toBeGreaterThan(0)
    for (const e of tous) expect(e).toMatchObject({ title: 'Poubelle', type: 'inconnue' })
  })

  it('un événement « journée entière » ne s’affiche que les jours demandés', () => {
    const tous = evenements([{ type: 'allday', name: 'Marché', days: ['saturday'] }])
    expect(tous.map((e) => e.date)).toEqual(['2026-12-05'])
  })

  it('journée entière en rotation sans semaine correspondante : garde sa couleur de base', () => {
    const tous = evenements([
      {
        type: 'allday',
        name: 'Bac',
        days: ['wednesday'],
        colorType: 'sport',
        rotationType: 'alternate',
        alternating: [{ weekMod2: 5, type: 'Jaune' }],
      },
    ])
    expect(tous[0]).toMatchObject({ title: 'Bac', type: 'sport' })
  })

  it('une journée entière d’agenda identique à celle du planning n’est affichée qu’une fois', () => {
    const store = useCalendarStore()
    store.horaires = [{ type: 'allday', name: 'Marché', days: ['saturday'] }]
    store.calendarEvents = [
      { id: 'g1', summary: 'Marché', start: '2026-12-05', end: '2026-12-06' },
      { id: 'g2', summary: 'Autre', start: '2026-12-05', end: '2026-12-06' },
    ]

    const titres = store.allEvents.map((e) => e.title)
    expect(titres.filter((t) => t === 'Marché')).toHaveLength(1)
    expect(titres).toContain('Autre')
  })
})
