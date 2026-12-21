<template>
  <div class="calendar">
    <!-- Loading State -->
    <div v-if="calendarStore.loading" class="loading">
      <div class="loading-spinner"></div>
      <div class="loading-text">Chargement...</div>
    </div>

    <!-- Error State : seulement s'il n'y a rien à montrer ; sinon on garde les derniers événements avec un badge -->
    <ErrorDisplay
      v-else-if="calendarStore.error && !calendarStore.horsLigne"
      type="network"
    />

    <HorsLigneBadge v-if="calendarStore.horsLigne" :depuis="calendarStore.derniereReussite" />

    <!-- Calendar Content -->
    <div class="calendar-grid" :style="{ '--jours': nombreDeJours }">
      <div v-for="(day, index) in weekDays" :key="day.date.toISOString()"
           :class="['day-column', { today: index === 0 }]" :ref="el => setDayColumnRef(index, el)">
        <div class="day-header">
          <span class="day-name">{{ index === 0 ? 'Aujourd’hui' : day.name }}</span>
          <span class="day-num num">{{ day.date.getDate() }}</span>
        </div>
        <div class="events" :data-day="day.date.toDateString()" :data-index="index">
          <div v-for="event in getEventsForDay(day.date)" :key="event.id || event.summary"
               :class="['event', `cat-${event.categorie}`, event.type, { 'avec-image': event.image, 'sans-poste': !event.shift, [`bac-${couleurBac(event)}`]: !!couleurBac(event) }]"
               :style="event.image ? { '--image': `url(${event.image})` } : undefined">
            <!-- Étiquette à gauche, poste (Matin, Soir, Nuit…) dans le coin droit -->
            <div v-if="event.etiquette || event.shift" class="event-top">
              <div class="event-tag">{{ event.etiquette }}</div>
              <div class="event-shift" v-if="event.shift">{{ event.shift }}</div>
            </div>
            <div class="event-header">
              <div class="event-title">{{ event.title }}</div>
            </div>
            <!-- Âge sans répéter le prénom, déjà en titre de la carte -->
            <div v-if="event.type === 'birthday' && event.ageAnniversaire" class="event-age">fête ses {{ event.ageAnniversaire }} ans</div>
            <div class="event-time num" v-if="event.startTime && event.type !== 'birthday'">{{ event.startTime }}<span v-if="event.endTime"> – {{ event.endTime }}</span></div>
            <div class="event-date-range" v-if="event.dateRange && event.type !== 'birthday'">{{ event.dateRange }}</div>
            <div v-if="event.location && event.type !== 'sport'" class="event-location">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"></path><circle cx="12" cy="10" r="3"></circle></svg>
              {{ event.location.split(',')[0] }}
            </div>
          </div>
          <div v-if="getEventsForDay(day.date).length === 0" class="day-empty">Journée libre</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, watch, onUnmounted } from 'vue';
import { useCalendarStore } from '../stores/calendarStore';
import { useThemeStore } from '../stores/themeStore';
import { useDashboardStore } from '../stores/dashboardStore';
import ErrorDisplay from './ErrorDisplay.vue';
import HorsLigneBadge from './HorsLigneBadge.vue';
import { useAutoScroll } from '../composables/useAutoScroll';
import { composerJournee } from '../utils/calendrier/evenementsDuJour';

const calendarStore = useCalendarStore();
const themeStore = useThemeStore();
const dashboardStore = useDashboardStore();
const dayColumns = ref<(HTMLElement | null)[]>([]);
const currentDate = ref(new Date());
let dateUpdateTimer: number | null = null;

const setDayColumnRef = (index: number, el: any) => {
  dayColumns.value[index] = el;
};

const { initAutoScroll, equalizeEventHeights } = useAutoScroll(dayColumns);

// Function to schedule next date update at midnight
const scheduleDateUpdate = () => {
  if (dateUpdateTimer) {
    clearTimeout(dateUpdateTimer);
  }
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0); // Next midnight
  const timeUntilMidnight = midnight.getTime() - now.getTime();
  
  dateUpdateTimer = window.setTimeout(() => {
    currentDate.value = new Date();
    // console.log('Date updated to:', currentDate.value.toDateString());
    scheduleDateUpdate(); // Schedule next update
  }, timeUntilMidnight);
};

onMounted(() => {
  calendarStore.fetchAll();
  // Le rechargement périodique est piloté par la barre d'actualisation (progressStore)
  scheduleDateUpdate(); // Start the date update timer
  
  // Initialize auto-scroll after data is loaded
  setTimeout(() => {
    equalizeEventHeights();
    initAutoScroll();
  }, 500);
});

onUnmounted(() => {
  if (dateUpdateTimer) {
    clearTimeout(dateUpdateTimer);
  }
});

// Re-initialize auto-scroll when events change
watch(() => calendarStore.allEvents, (newEvents) => {
  // // console.log('Events changed, new count:', newEvents.length);
  setTimeout(() => {
    // // console.log('Re-initializing auto-scroll after events change');
    equalizeEventHeights();
    initAutoScroll();
  }, 300);
}, { deep: true });

/**
 * variante : taille donnée par la configuration. Plus la zone est étroite, moins il y a de jours (chacun garde
 * une largeur lisible) : large et moyen 8 jours, étroit 4, trois 3, mini 2, jour 1 (aujourd'hui seulement).
 */
const props = defineProps<{ variante?: 'large' | 'moyen' | 'etroit' | 'trois' | 'mini' | 'jour' }>();
const JOURS = { large: 8, moyen: 8, etroit: 4, trois: 3, mini: 2, jour: 1 } as const;
const nombreDeJours = computed(() => JOURS[props.variante ?? 'large']);

const weekDays = computed(() => {
  const days = [];
  const today = currentDate.value;
  for (let i = 0; i < nombreDeJours.value; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    days.push({
      date,
      name: date.toLocaleDateString('fr-FR', { weekday: 'short' }),
    });
  }
  return days;
});

// Cartes d'un jour : voir utils/calendrier/evenementsDuJour.ts (fonctions pures, testées une par une)
const getEventsForDay = (date: Date) =>
  composerJournee(calendarStore.allEvents, date, { categories: dashboardStore.categories, estSombre: themeStore.isDark });

// Couleur du bac à sortir : elle colore le fond de la carte « Poubelle »
const couleurBac = (event: { type?: string }) =>
  event.type === 'jaune' ? 'jaune' : event.type === 'noire' ? 'noire' : '';

// Function to check for birthdays today and trigger global effect
const checkForTodaysBirthdays = () => {
  console.log('🎂 CHECKING FOR TODAY\'S BIRTHDAYS...');
  const today = new Date();
  const todayStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  console.log('🎂 Today\'s date string:', todayStr);
  
  // Get all events for today
  const todaysEvents = getEventsForDay(today);
  console.log('🎂 Total events for today:', todaysEvents.length);
  
  // Find birthday events that are today
  const todaysBirthdays = todaysEvents.filter(event => 
    event.type === 'birthday'
  );
  console.log('🎂 Birthday events found:', todaysBirthdays.length, todaysBirthdays);
  
  if (todaysBirthdays.length > 0) {
    // Il y a des anniversaires aujourd'hui
    todaysBirthdays.forEach(birthday => {
      console.log('🎉 REAL BIRTHDAY détecté aujourd\'hui:', birthday.title);
      
      // Vérifier si l'effet est déjà actif pour cette personne aujourd'hui
      const currentEffectActive = (window as any).currentBirthdayPerson === birthday.title && 
                                 (window as any).currentBirthdayDate === todayStr;
      
      if (!currentEffectActive) {
        console.log('🎂 Triggering birthday effect for:', birthday.title);
        // Dispatch custom event to trigger global birthday effect
        const birthdayEvent = new CustomEvent('birthday-detected', {
          detail: { person: birthday.title, testMode: false }
        });
        document.dispatchEvent(birthdayEvent);
      } else {
        console.log('🎂 Birthday effect already active for:', birthday.title, 'today');
      }
    });
  } else {
    // Plus d'anniversaires aujourd'hui, arrêter l'effet
    console.log('🎂 No birthdays found for today, stopping effect');
    if ((window as any).stopBirthdayEffect) {
      (window as any).stopBirthdayEffect();
    }
  }
};

// Check for birthdays when component mounts and when events change
onMounted(() => {
  // Wait for events to be loaded
  const waitForEvents = () => {
    if (!calendarStore.loading && calendarStore.allEvents.length > 0) {
      checkForTodaysBirthdays();
    } else {
      setTimeout(waitForEvents, 500);
    }
  };
  waitForEvents();
});

// Watch for events changes to re-check birthdays
watch(() => calendarStore.allEvents, () => {
  // Wait a bit for the update to settle
  setTimeout(() => {
    if (!calendarStore.loading) {
      checkForTodaysBirthdays();
    }
  }, 500);
}, { deep: true });

// Watch for date changes to re-check birthdays (important for day transitions)
watch(() => currentDate.value, () => {
  setTimeout(checkForTodaysBirthdays, 500);
});

// Vérification périodique toutes les heures pour arrêter l'effet si nécessaire
const minuteurAnniversaires = setInterval(() => {
  if (!calendarStore.loading) {
    checkForTodaysBirthdays();
  }
}, 60 * 60 * 1000); // Toutes les heures
onUnmounted(() => clearInterval(minuteurAnniversaires));
</script>

<style scoped>
.calendar {
  display: flex;
  flex-direction: column;
  color: var(--c-text);
  height: 100%;
  overflow: hidden;
  position: relative;
}

/* 8 jours, chacun dans sa carte ; aujourd'hui en bleu léger, sans ombre. */
.calendar-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(var(--jours, 8), minmax(0, 1fr));
  gap: var(--space-2);
}

.day-column {
  display: flex;
  flex-direction: column;
  gap: calc(6 * var(--px));
  min-height: 0;
  height: 100%;
  padding: calc(6 * var(--px));
  border-radius: var(--radius-card);
  background: var(--c-surface);
  box-shadow: var(--shadow-card);
}

/* Aujourd'hui : même fond que les autres jours (les cartes Travail, bleues, doivent
   ressortir), signalé par un contour d'accent en plus de l'en-tête bleu */
.day-column.today {
  background: var(--c-surface);
  box-shadow: inset 0 0 0 calc(3 * var(--px)) var(--c-accent);
}

.day-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: calc(6 * var(--px));
  padding: calc(4 * var(--px)) 0;
  border-radius: var(--radius-item);
  background: var(--c-chip);
  color: var(--c-text);
}

.today .day-header {
  background: var(--c-accent);
  color: var(--c-on-accent);
}

.day-name {
  font-size: calc(13 * var(--px));
  font-weight: 700;
  text-transform: capitalize;
}

.day-num {
  font-size: calc(16 * var(--px));
  font-weight: 800;
}

.events {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: calc(5 * var(--px));
  overflow-y: auto;
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.events::-webkit-scrollbar {
  display: none;
}

.day-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: calc(13 * var(--px));
  color: var(--c-muted);
}

/* Carte d'événement : pastel de sa catégorie, étiquette en couleur. */
.event {
  --cat-bg: var(--cat-autre-bg);
  --cat-fg: var(--cat-autre-fg);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: calc(1 * var(--px));
  padding: calc(5 * var(--px)) calc(8 * var(--px));
  border-radius: calc(10 * var(--px));
  background: var(--cat-bg);
  word-wrap: break-word;
}

.cat-travail { --cat-bg: var(--cat-travail-bg); --cat-fg: var(--cat-travail-fg); }
.cat-garde { --cat-bg: var(--cat-garde-bg); --cat-fg: var(--cat-garde-fg); }
.cat-sport { --cat-bg: var(--cat-sport-bg); --cat-fg: var(--cat-sport-fg); }
.cat-sante { --cat-bg: var(--cat-sante-bg); --cat-fg: var(--cat-sante-fg); }
.cat-rdv { --cat-bg: var(--cat-rdv-bg); --cat-fg: var(--cat-rdv-fg); }
.cat-poubelle { --cat-bg: var(--cat-poubelle-bg); --cat-fg: var(--cat-poubelle-fg); }
.cat-periscolaire { --cat-bg: var(--cat-periscolaire-bg); --cat-fg: var(--cat-periscolaire-fg); }
.cat-cantine { --cat-bg: var(--cat-cantine-bg); --cat-fg: var(--cat-cantine-fg); }
.cat-anniversaire { --cat-bg: var(--cat-anniversaire-bg); --cat-fg: var(--cat-anniversaire-fg); }
.cat-national { --cat-bg: var(--cat-national-bg); --cat-fg: var(--cat-national-fg); }
.cat-religieux { --cat-bg: var(--cat-religieux-bg); --cat-fg: var(--cat-religieux-fg); }

/* Anniversaires et fêtes : image de fond sous un voile, titre centré. */
.event.avec-image {
  background:
    linear-gradient(var(--voile), var(--voile)),
    var(--image) center / cover no-repeat,
    var(--cat-bg);
  text-align: center;
}

.cat-anniversaire .event-title,
.cat-national .event-title,
.cat-religieux .event-title {
  text-align: center;
}

.event-tag {
  font-size: calc(9.5 * var(--px));
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--cat-fg);
}

.event-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
}

.event-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
}

.event-title {
  flex: 1;
  font-size: calc(12.5 * var(--px));
  font-weight: 700;
  line-height: 1.2;
  word-break: break-word;
}

.event-age {
  font-size: calc(12 * var(--px));
  font-weight: 800;
  text-align: center;
  color: var(--cat-fg);
}

.event-time,
.event-date-range {
  font-size: calc(11 * var(--px));
  font-weight: 600;
  color: var(--c-muted);
}

.event-shift {
  font-size: var(--fs-xs);
  font-weight: 800;
  padding: calc(1 * var(--px)) calc(9 * var(--px));
  border-radius: var(--radius-pill);
  background: var(--c-surface);
  color: var(--cat-fg);
  white-space: nowrap;
}

.event-location {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  font-size: calc(11 * var(--px));
  color: var(--c-muted);
}

.event-location svg {
  width: calc(12 * var(--px));
  height: calc(12 * var(--px));
  flex-shrink: 0;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Poubelle : le fond est la couleur du bac, avec un liseré (visible du bac noir en mode sombre) */
.event.bac-jaune,
.event.bac-noire {
  border: 2px solid transparent;
}
.event.bac-jaune { background: var(--bac-jaune-bg); color: var(--bac-jaune-fg); border-color: var(--bac-jaune-bord); }
.event.bac-noire { background: var(--bac-noire-bg); color: var(--bac-noire-fg); border-color: var(--bac-noire-bord); }
.event.bac-jaune .event-title,
.event.bac-noire .event-title { color: inherit; }

/* Carte de travail : même structure que les autres cartes, sur trois niveaux (étiquette « Travail » avec le
   poste à droite, nom, horaire). Aucune mise en page à part : tout le monde se lit de la même façon. */

.loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  min-height: 200px;
}

.loading-spinner {
  width: 2rem;
  height: 2rem;
  border: 3px solid rgba(255, 255, 255, 0.3);
  border-top: 3px solid #007bff;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin-bottom: 1rem;
}

.loading-text {
  font-size: 0.9rem;
  color: var(--c-muted);
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
</style>