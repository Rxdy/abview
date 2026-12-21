import { describe, it, expect } from 'vitest'
import { diaposDesModules, type ContexteRecap } from '../recaps'

/** Un store minimal : seules les propriétés lues par recaps.ts comptent. */
const contexte = (store: Record<string, unknown>): ContexteRecap => ({
  store: {
    totalEvents: 0,
    eventsByMonth: [],
    totalTasksCreated: 0,
    totalTasksCompleted: 0,
    tasksByList: [],
    topUsersByTasks: [],
    weatherStats: null,
    averageTemp: 0,
    sunnyDays: 0,
    rainyDays: 0,
    weatherDescription: '',
    ...store,
  } as never,
  anneePassee: 2026,
  pleinEcran: false,
})

const ids = (modules: string[], store: Record<string, unknown>) => diaposDesModules(modules, contexte(store)).map((d) => d.id)

describe('diaposDesModules', () => {
  it('ne produit aucune diapositive pour un module sans données', () => {
    expect(ids(['calendrier', 'taches', 'meteo'], {})).toEqual([])
  })

  it('suit l’ordre du récap, pas celui du tableau de bord', () => {
    const donnees = { totalEvents: 3, totalTasksCreated: 5, weatherStats: { days: [] } }
    expect(ids(['meteo', 'taches', 'calendrier'], donnees)).toEqual(['events', 'tasks', 'weather'])
  })

  it('un module absent du tableau de bord ne donne pas de diapositive, même avec des données', () => {
    expect(ids(['calendrier'], { totalEvents: 3, totalTasksCreated: 5 })).toEqual(['events'])
  })

  it('le module tâches donne deux diapositives quand il y a aussi des contributeurs', () => {
    expect(ids(['taches'], { totalTasksCreated: 5, topUsersByTasks: [{ user: 'Rudy' }] })).toEqual(['tasks', 'users'])
  })

  it('les modules sans récap (photos, QR code, compte à rebours) n’en donnent pas', () => {
    expect(ids(['photos', 'qr', 'compte-a-rebours'], { totalEvents: 3 })).toEqual([])
  })

  it('un module présent plusieurs fois compte une seule fois', () => {
    expect(ids(['calendrier', 'calendrier'], { totalEvents: 3 })).toEqual(['events'])
  })
})
