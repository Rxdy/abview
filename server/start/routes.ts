import router from '@adonisjs/core/services/router'
const WeatherController = () => import('#controllers/weather')
import GoogleDataController from '#controllers/google_data'
import LogsController from '#controllers/logs'
import ConfigurationsController from '#controllers/configurations'
import PhotosController from '#controllers/photos'
import VeilleController from '#controllers/veille'
import AnnoncesController from '#controllers/annonces'

const googleDataController = new GoogleDataController()
const logsController = new LogsController()
const configurationsController = new ConfigurationsController()
const photosController = new PhotosController()
const veilleController = new VeilleController()
const annoncesController = new AnnoncesController()

// État global pour le timer de progression
let progressCycleStart = Date.now()
const PROGRESS_CYCLE_DURATION = 5 * 60 * 1000 // 5 minutes pour les appels aux APIs externes

// Last refresh global pour tous les services (mis à jour quand un service fait un vrai refresh)
let globalLastRefresh = new Date().toISOString()

// Fonction pour mettre à jour le lastRefresh global
const updateGlobalLastRefresh = () => {
  globalLastRefresh = new Date().toISOString()
  console.log('Global lastRefresh updated:', globalLastRefresh)
}

// Vérifier et reset le cycle si nécessaire (appelé à chaque requête)
const checkAndResetCycle = () => {
  const now = Date.now()
  const elapsed = now - progressCycleStart

  // Si le cycle est terminé, recommencer un nouveau cycle
  if (elapsed >= PROGRESS_CYCLE_DURATION) {
    progressCycleStart = now - (elapsed % PROGRESS_CYCLE_DURATION)
    console.log('Cycle de progression reset côté serveur')
  }

  return progressCycleStart
}

router.get('/', async () => {
  return { hello: 'world' }
})

router.get('/weather', [WeatherController, 'getWeather'])
router.get('/calendar', googleDataController.getCalendarEvents.bind(googleDataController))
router.get(
  '/calendar/past-year',
  googleDataController.getPastYearCalendarEvents.bind(googleDataController)
)
router.get('/stats/past-year', googleDataController.getPastYearStats.bind(googleDataController))
router.get(
  '/stats/weather/past-year',
  googleDataController.getPastYearWeatherStats.bind(googleDataController)
)
router.get('/tasks', googleDataController.getTasks.bind(googleDataController))
router.get('/recap', googleDataController.getRecapData.bind(googleDataController))

// Configurations de l'écran : lecture libre (le kiosque), écriture avec jeton
router.get('/configuration', configurationsController.active.bind(configurationsController))
router.put('/configuration/active', configurationsController.activer.bind(configurationsController))
router.get('/configurations', configurationsController.liste.bind(configurationsController))
router.get('/configurations/:id', configurationsController.obtenir.bind(configurationsController))
router.put(
  '/configurations/:id',
  configurationsController.enregistrer.bind(configurationsController)
)
router.delete(
  '/configurations/:id',
  configurationsController.supprimer.bind(configurationsController)
)

// Mode veille : lecture libre (l'écran), écriture avec jeton (commande, puis capteur de présence)
router.get('/veille', veilleController.etat.bind(veilleController))
router.put('/veille', veilleController.regler.bind(veilleController))

// Annonces vocales : un service externe dépose (jeton ABVIEW_ANNONCES_TOKEN), le lecteur du Pi relève et marque lue (jeton d'administration)
router.post('/annonces', annoncesController.ajouter.bind(annoncesController))
router.get('/annonces', annoncesController.enAttente.bind(annoncesController))
router.post('/annonces/:id/lue', annoncesController.lue.bind(annoncesController))
router.post('/annonces/:id/dite', annoncesController.dite.bind(annoncesController))
// Lecture libre pour l'écran : seulement ce qui est en train d'être dit, texte et priorité
router.get('/annonces/affichage', annoncesController.affichage.bind(annoncesController))

// Photos (module Photos) : tirage au hasard dans abflow, et fichiers relayés
router.get('/photos/aleatoires', photosController.aleatoires.bind(photosController))
router.get('/photos/fichier/:nom', photosController.fichier.bind(photosController))

// Routes pour les logs
router.get('/logs', logsController.getLogs.bind(logsController))
router.get('/logs/:category', logsController.getLogs.bind(logsController))
router.post('/logs', logsController.createLog.bind(logsController))
router.get('/logs-files', logsController.getLogFiles.bind(logsController))

// Route de debug pour voir globalLastRefresh
router.get('/debug/last-refresh', async ({ response }) => {
  return response.json({ globalLastRefresh })
})

router.get('/progress/sync', async ({ response }) => {
  try {
    checkAndResetCycle() // Vérifier et reset si nécessaire
    const now = Date.now()
    const elapsed = now - progressCycleStart

    const data = {
      serverTime: now,
      startTime: progressCycleStart,
      totalTime: PROGRESS_CYCLE_DURATION,
      elapsed: elapsed,
      progress: Math.min((elapsed / PROGRESS_CYCLE_DURATION) * 100, 100),
    }

    console.log('Progress sync response:', data)
    return response.json(data)
  } catch (error) {
    console.error('Erreur dans /progress/sync:', error)

    return response.status(500).json({ error: 'Internal server error' })
  }
})

// Exports pour les contrôleurs
export { globalLastRefresh, updateGlobalLastRefresh }
