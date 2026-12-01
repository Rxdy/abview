<template>
  <div v-if="isVisible" class="annual-recap-wrapper">
    <div class="recap-content">
      <div class="recap-header">
        <h1>Rétrospective {{ pastYear }}</h1>
      </div>

      <div class="recap-body">
        <div v-if="isLoading" class="loading">
          <div class="spinner"></div>
          <p>Chargement de vos souvenirs...</p>
        </div>

        <div v-else-if="error" class="error">
          <p>{{ error }}</p>
          <button @click="retry" class="retry-btn">Réessayer</button>
        </div>

        <div v-else class="recap-slides">
          <!-- Slide 1: Célébration Nouvelle Année -->
          <CelebrationSlide
            v-if="slideActive === 'celebration'"
            :current-year="currentYear"
            :past-year="pastYear"
          />

          <p v-if="slideActive === 'celebration' && sansDonnees" class="sans-donnees">
            Les statistiques de {{ pastYear }} ne sont pas disponibles.
          </p>

          <!-- Slide 1: Events -->
          <EventsSlide
            v-if="slideActive === 'events'"
            :total-events="totalEvents"
            :events-by-month="eventsByMonth"
          />

          <!-- Slide 2: Tasks -->
          <TasksSlide
            v-if="slideActive === 'tasks'"
            :total-tasks-created="totalTasksCreated"
            :total-tasks-completed="totalTasksCompleted"
            :tasks-by-list="tasksByList"
          />

          <!-- Slide 3: Weather Stats -->
          <WeatherSlide
            v-if="slideActive === 'weather'"
            :past-year="pastYear"
            :average-temp="averageTemp"
            :sunny-days="sunnyDays"
            :rainy-days="rainyDays"
            :weather-description="weatherDescription"
            :weather-stats="weatherStats"
            :is-fullscreen="isFullscreen"
          />

          <!-- Slide 4: User Stats -->
          <UserStatsSlide
            v-if="slideActive === 'users'"
            :top-users-by-tasks="topUsersByTasks"
          />
        </div>

        <!-- Barre de progression du timer -->
        <div v-if="isAutoPlaying" class="progress-container">
          <div class="progress-bar" :style="{ width: progressPercent + '%' }"></div>
          <span class="progress-text">{{ timeRemaining }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useAnnualRecapStore } from '@/stores/annualRecapStore'
import {
  CelebrationSlide,
  EventsSlide,
  TasksSlide,
  WeatherSlide,
  UserStatsSlide
} from './annual-recap'

const emit = defineEmits<{
  close: []
}>()

const store = useAnnualRecapStore()
const currentSlide = ref(0)
const currentYear = new Date().getFullYear()
const pastYear = currentYear - 1 // le récap du 1er janvier raconte l'année qui vient de se terminer
const autoPlayInterval = ref<ReturnType<typeof setTimeout> | null>(null)

const isVisible = ref(false)
const isLoading = computed(() => store.isLoading)
const error = computed(() => store.error)
const totalEvents = computed(() => store.totalEvents)
const totalTasksCreated = computed(() => store.totalTasksCreated)
const totalTasksCompleted = computed(() => store.totalTasksCompleted)
const eventsByMonth = computed(() => store.eventsByMonth)
const tasksByList = computed(() => store.tasksByList)

// Weather stats
const averageTemp = computed(() => store.averageTemp)
const rainyDays = computed(() => store.rainyDays)
const sunnyDays = computed(() => store.sunnyDays)
const weatherDescription = computed(() => store.weatherDescription)
const weatherStats = computed(() => store.weatherStats)

const isAutoPlaying = computed(() => autoPlayInterval.value !== null)
const topUsersByTasks = computed(() => store.topUsersByTasks)

// Une diapositive sans données est sautée : jamais de valeurs inventées à l'écran.
const slides = computed(() => [
  'celebration',
  ...(totalEvents.value > 0 ? ['events'] : []),
  ...(totalTasksCreated.value > 0 ? ['tasks'] : []),
  ...(weatherStats.value ? ['weather'] : []),
  ...(topUsersByTasks.value.length > 0 ? ['users'] : []),
])
const derniereSlide = computed(() => slides.value.length - 1)
const slideActive = computed(() => slides.value[currentSlide.value])
const sansDonnees = computed(() => !isLoading.value && !error.value && slides.value.length === 1)

// Calculer le temps restant en format mm:ss
const timeRemaining = computed(() => {
  const remainingMs = (slideDuration.value * 1000) - (progressPercent.value / 100 * slideDuration.value * 1000)
  const minutes = Math.floor(remainingMs / 60000)
  const seconds = Math.floor((remainingMs % 60000) / 1000)
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
})

// Détection du mode présentation (fullscreen)
const isFullscreen = ref(false)

// Expose for testing
defineExpose({
  isVisible,
  currentSlide,
  startAutoPlay
})

const updateFullscreenStatus = () => {
  isFullscreen.value = document.fullscreenElement !== null || 
                      window.innerHeight === screen.height || 
                      window.innerWidth === screen.width
}

// Écouteurs pour les changements de fullscreen
onMounted(() => {
  updateFullscreenStatus()
  
  document.addEventListener('fullscreenchange', updateFullscreenStatus)
  document.addEventListener('webkitfullscreenchange', updateFullscreenStatus)
  document.addEventListener('mozfullscreenchange', updateFullscreenStatus)
  document.addEventListener('MSFullscreenChange', updateFullscreenStatus)
  
  window.addEventListener('resize', updateFullscreenStatus)
})

onUnmounted(() => {
  document.removeEventListener('fullscreenchange', updateFullscreenStatus)
  document.removeEventListener('webkitfullscreenchange', updateFullscreenStatus)
  document.removeEventListener('mozfullscreenchange', updateFullscreenStatus)
  document.removeEventListener('MSFullscreenChange', updateFullscreenStatus)
  
  window.removeEventListener('resize', updateFullscreenStatus)
})

// Barre de progression du timer
const progressPercent = ref(0)
const slideDuration = ref(60) // Durée par défaut : 60 secondes
const progressInterval = ref<ReturnType<typeof window.setInterval> | null>(null)

// La première diapositive reste 15 s, les suivantes 60 s
const dureeSlide = (index: number) => (index === 0 ? 15 : 60)

function arreterProgression() {
  if (progressInterval.value) {
    clearInterval(progressInterval.value)
    progressInterval.value = null
  }
}

/** Passage manuel à la diapositive suivante (la dernière programme la fermeture). */
function nextSlide() {
  progressPercent.value = 0
  arreterProgression()

  if (currentSlide.value < derniereSlide.value) {
    currentSlide.value++
    slideDuration.value = dureeSlide(currentSlide.value)
    startProgress()
  } else {
    // Après la dernière slide, attendre 3 secondes puis fermer
    setTimeout(() => {
      hideRecap()
    }, 3000)
  }
}

function startProgress() {
  progressPercent.value = 0
  const startTime = Date.now()

  progressInterval.value = setInterval(() => {
    const elapsed = (Date.now() - startTime) / 1000
    progressPercent.value = Math.min((elapsed / slideDuration.value) * 100, 100)
  }, 100) // Mise à jour toutes les 100ms pour une progression fluide
}

/** Affiche la diapositive courante pendant sa durée, puis passe à la suivante ; après la dernière, le récap se ferme. */
function planifier() {
  if (autoPlayInterval.value) clearTimeout(autoPlayInterval.value)
  arreterProgression()
  slideDuration.value = dureeSlide(currentSlide.value)
  startProgress()
  autoPlayInterval.value = setTimeout(avancer, slideDuration.value * 1000)
}

function avancer() {
  // Données en cours de chargement : on attend, sinon le récap se fermerait avant d'avoir ses diapositives
  if (isLoading.value) {
    autoPlayInterval.value = setTimeout(avancer, 1000)
    return
  }
  if (currentSlide.value < derniereSlide.value) {
    currentSlide.value++
    planifier()
  } else {
    hideRecap()
  }
}

function startAutoPlay() {
  planifier()
}

function stopAutoPlay() {
  if (autoPlayInterval.value) {
    clearTimeout(autoPlayInterval.value)
    autoPlayInterval.value = null
  }
}

function hideRecap() {
  stopAutoPlay()
  arreterProgression()
  progressPercent.value = 0
  isVisible.value = false
  // Mark as seen for this year
  localStorage.setItem(`annualRecapSeen_${currentYear}`, 'true')
}

function retry() {
  store.fetchPastYearData()
}

function afficher() {
  currentSlide.value = 0
  isVisible.value = true
  store.fetchPastYearData()
  startAutoPlay()
}

/**
 * Le kiosque garde la même page ouverte pendant des jours : le contrôle se répète donc toutes les 30 s (il n'avait lieu qu'au chargement
 * de la page). Le 1er janvier, le récap s'affiche à l'heure pile (fenêtre de 2 minutes, une fois par heure) ; un récap en cours va
 * jusqu'au bout.
 */
function checkIfShouldShow() {
  if (isVisible.value) return

  const now = new Date()
  const currentYear = now.getFullYear()

  // Vérifier si c'est le 1er janvier
  const isJan1 = now.getMonth() === 0 && now.getDate() === 1
  if (!isJan1) return

  // Fenêtre de 2 minutes à chaque heure pile
  const minutes = now.getMinutes()
  const isInWindow = minutes >= 0 && minutes < 2

  // Vérifier si déjà vu cette heure
  const currentHour = now.getHours()
  const alreadySeen = localStorage.getItem(`annualRecapSeen_${currentYear}_${currentHour}`)

  if (isInWindow && !alreadySeen) {
    // Marquer comme vu pour cette heure
    localStorage.setItem(`annualRecapSeen_${currentYear}_${currentHour}`, 'true')
    afficher()
  }
}

// Commandes de développement : absentes de la version de production
if (import.meta.env.DEV) {
  ;(window as any).showAnnualRecap = () => {
    console.log('🎉 Annual Recap triggered manually')
    afficher()
  }

  ;(window as any).nextSlide = () => {
    stopAutoPlay()
    nextSlide()
    startAutoPlay()
    console.log(`📄 Slide ${currentSlide.value + 1}/${slides.value.length}`)
  }

  ;(window as any).stopAutoPlay = () => {
    stopAutoPlay()
    console.log('⏸️ Autoplay arrêté')
  }

  ;(window as any).startAutoPlay = () => {
    startAutoPlay()
    console.log('▶️ Autoplay démarré')
  }

  ;(window as any).closeRecap = () => {
    stopAutoPlay()
    emit('close')
    console.log('❌ Récapitulatif annuel fermé manuellement')
  }

  ;(window as any).recapStatus = () => {
    console.log('📊 État du recap annuel:')
    console.log(`- Visible: ${isVisible.value}`)
    console.log(`- Slide actuelle: ${currentSlide.value + 1}/${slides.value.length}`)
    console.log(`- Loading: ${isLoading.value}`)
    console.log(`- Error: ${error.value || 'Aucune'}`)
    console.log(`- Événements: ${totalEvents.value}`)
    console.log(`- Tâches créées: ${totalTasksCreated.value}`)
    console.log(`- Tâches terminées: ${totalTasksCompleted.value}`)
    console.log(`- Température moyenne: ${averageTemp.value}°C`)
    console.log(`- Jours de pluie: ${rainyDays.value}`)
    console.log(`- Jours ensoleillés: ${sunnyDays.value}`)
  }
}

let verification: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  // Répétition générale sur le kiosque, sans attendre le 1er janvier : ouvrir l'écran avec ?recap dans l'adresse
  if (new URLSearchParams(window.location.search).has('recap')) afficher()
  else checkIfShouldShow()
  verification = setInterval(checkIfShouldShow, 30_000)
})

onUnmounted(() => {
  if (verification) clearInterval(verification)
  stopAutoPlay()
  arreterProgression()
})
</script>

<style scoped>
.annual-recap-wrapper {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: #000;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
  animation: fadeIn 0.8s ease-out;
}

.recap-content {
  background: linear-gradient(135deg, #0a0a0a 0%, #1a1a1a 50%, #2a2a2a 100%);
  border-radius: 0;
  max-width: 100vw;
  width: 100vw;
  max-height: 100vh;
  height: 100vh;
  overflow: hidden;
  box-shadow: none;
  animation: fadeIn 1s ease-out;
  border: none;
  display: flex;
  flex-direction: column;
}

.recap-header {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 20px 24px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  height: 5%;
  flex-shrink: 0;
}

.recap-header h1 {
  margin: 0;
  color: #fff;
  font-size: 1.5rem;
  text-align: center;
}

.recap-slides {
  width: 100%;
  height: 100%;
}

.recap-body {
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  width: 100%;
  height: 95%;
  box-sizing: border-box;
  padding: 0;
}

.slide {
  width: 100%;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: center;
  text-align: center;
  box-sizing: border-box;
  min-height: fit-content;
}

.loading, .error {
  text-align: center;
  padding: 40px;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 4px solid #f3f3f3;
  border-top: 4px solid #3498db;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 16px;
}

.error p {
  color: #e74c3c;
  margin-bottom: 16px;
}

.retry-btn {
  background: #3498db;
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.retry-btn:hover {
  background: #2980b9;
}

.progress-container {
  position: fixed;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 24px;
  background: var(--color-surface);
  z-index: 10001;
  display: flex;
  align-items: center;
}

.progress-bar {
  height: 100%;
  background: var(--color-accent);
  transition: width 0.1s linear;
  transform-origin: left;
}

.progress-text {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  font-size: 0.8rem;
  font-weight: bold;
  color: var(--color-text);
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.sans-donnees {
  margin: 1.5rem 0 0;
  text-align: center;
  color: rgba(255, 255, 255, 0.7);
  font-size: 1.2rem;
}
</style>