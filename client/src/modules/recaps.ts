/**
 * Le récap annuel suit le tableau de bord : chaque module présent donne ses diapositives (zéro, une ou plusieurs),
 * un module absent n'en donne pas. Un module qui a beaucoup à raconter peut en fournir plusieurs plutôt qu'une surchargée.
 * Les modules sans récap (photos, QR code, compte à rebours) n'ont pas d'entrée ici.
 * Une diapositive sans données n'est jamais produite : pas de valeurs inventées à l'écran.
 */
import type { Component } from 'vue'
import { EventsSlide, TasksSlide, WeatherSlide, UserStatsSlide } from '../components/annual-recap'
import type { useAnnualRecapStore } from '../stores/annualRecapStore'

export interface Diapo {
  /** Identifiant de la diapositive (stable, sert d'étape courante). */
  id: string
  composant: Component
  props: Record<string, unknown>
}

export interface ContexteRecap {
  store: ReturnType<typeof useAnnualRecapStore>
  anneePassee: number
  pleinEcran: boolean
}

type FabriqueRecap = (contexte: ContexteRecap) => Diapo[]

/** L'ordre de cette table est l'ordre du récap. */
export const RECAPS: Record<string, FabriqueRecap> = {
  calendrier: ({ store }) =>
    store.totalEvents > 0
      ? [{ id: 'events', composant: EventsSlide, props: { totalEvents: store.totalEvents, eventsByMonth: store.eventsByMonth } }]
      : [],

  taches: ({ store }) => [
    ...(store.totalTasksCreated > 0
      ? [{
          id: 'tasks',
          composant: TasksSlide,
          props: {
            totalTasksCreated: store.totalTasksCreated,
            totalTasksCompleted: store.totalTasksCompleted,
            tasksByList: store.tasksByList,
          },
        }]
      : []),
    ...(store.topUsersByTasks.length > 0
      ? [{ id: 'users', composant: UserStatsSlide, props: { topUsersByTasks: store.topUsersByTasks } }]
      : []),
  ],

  meteo: ({ store, anneePassee, pleinEcran }) =>
    store.weatherStats
      ? [{
          id: 'weather',
          composant: WeatherSlide,
          props: {
            pastYear: anneePassee,
            averageTemp: store.averageTemp,
            sunnyDays: store.sunnyDays,
            rainyDays: store.rainyDays,
            weatherDescription: store.weatherDescription,
            weatherStats: store.weatherStats,
            isFullscreen: pleinEcran,
          },
        }]
      : [],
}

/** Les diapositives des modules présents, dans l'ordre de RECAPS ; un module présent plusieurs fois compte une fois. */
export function diaposDesModules(modules: readonly string[], contexte: ContexteRecap): Diapo[] {
  return Object.entries(RECAPS)
    .filter(([module]) => modules.includes(module))
    .flatMap(([, fabrique]) => fabrique(contexte))
}
