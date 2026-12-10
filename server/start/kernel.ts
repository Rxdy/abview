import router from '@adonisjs/core/services/router'
import server from '@adonisjs/core/services/server'
import WeatherService from '#services/weather'
import StatsService from '#services/stats'
import GoogleCalendarService from '#services/calendar'
import RappelsAgenda from '#services/rappels_agenda'

/**
 * Error handler
 */
server.errorHandler(() => import('#exceptions/handler'))

/**
 * Global server middleware
 */
server.use([
  () => import('#middleware/container_bindings_middleware'),
  () => import('#middleware/force_json_response_middleware'),
  () => import('@adonisjs/cors/cors_middleware'),
])

/**
 * Router middleware
 */
router.use([() => import('@adonisjs/core/bodyparser_middleware')])

/**
 * Named middleware
 */
export const middleware = router.named({})

/**
 * Start weather service auto-refresh
 */
WeatherService.startRefresh()

/**
 * Start stats archiving check
 */
StatsService.startArchivingCheck()

/**
 * Start events archiving check (agenda de l'année qui se termine, pour le récap annuel)
 */
GoogleCalendarService.startArchivingCheck()

/**
 * Rappels d'agenda : déposés dans la file d'annonces (voix du lecteur + modale de l'écran).
 * Seulement avec un jeton de dépôt réglé, comme le reste des annonces.
 */
if (process.env.ABVIEW_ANNONCES_TOKEN) {
  RappelsAgenda.demarrer()
}
