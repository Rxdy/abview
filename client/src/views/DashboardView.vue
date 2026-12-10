<template>
  <div class="dashboard" :style="{ '--colonnes': GRILLE.colonnes, '--lignes': GRILLE.lignes }">
    <div
      v-for="e in emplacements"
      :key="e.id"
      class="emplacement"
      :class="{ carte: e.carte }"
      :data-module="e.module"
      :style="e.style"
    >
      <!-- La météo passe par la rotation (voir useModuleRotation) : un seul créneau pour l'instant, donc toujours affichée -->
      <Transition v-if="e.module === 'meteo'" name="module-fade" mode="out-in">
        <component :is="e.composant" :key="e.id" v-bind="e.props" :progress="progress" />
      </Transition>
      <component :is="e.composant" v-else :key="e.id" :class="e.animation" v-bind="e.props" />
    </div>
    <NotificationModal
      :event="notificationsStore.currentNotification?.event"
      :type="notificationsStore.currentNotification?.type || ''"
      :isVisible="notificationsStore.isModalVisible"
      @close="notificationsStore.closeNotification"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue';
import NotificationModal from '../components/NotificationModal.vue';
import { RAPPELS_VISUELS_ACTIFS } from '../config/rappels';
import { useNotificationsStore } from '../stores/notificationsStore';
import { useAnnoncesStore } from '../stores/annoncesStore';
import { useDashboardStore } from '../stores/dashboardStore';
import { useCalendarStore } from '../stores/calendarStore';
import { useModuleRotation } from '../composables/useModuleRotation';
import { GRILLE } from '../modules/grille';
import { REGISTRE } from '../modules/registre';
import { rectangle } from '../modules/configuration';
import { COMPOSANTS } from '../modules/composants';

/** Aperçu d'une disposition : on n'adopte pas celle du serveur. */
const props = defineProps<{ figee?: boolean }>();

const notificationsStore = useNotificationsStore();
const dashboardStore = useDashboardStore();
const calendarStore = useCalendarStore();

// Rappels d'événements (1 h et 30 min avant) : le contrôle est relancé à chaque changement d'agenda et chaque minute,
// car un événement entre dans la fenêtre d'une heure avec le seul passage du temps. Pas de rappel dans l'aperçu de l'éditeur.
let minuteurRappels: ReturnType<typeof setInterval> | undefined;
watch(
  () => calendarStore.allEvents,
  () => {
    if (RAPPELS_VISUELS_ACTIFS && !props.figee) notificationsStore.checkUpcomingEvents();
  }
);
onMounted(() => {
  if (!RAPPELS_VISUELS_ACTIFS || props.figee) return;
  notificationsStore.checkUpcomingEvents();
  minuteurRappels = setInterval(() => notificationsStore.checkUpcomingEvents(), 60_000);
});
onUnmounted(() => clearInterval(minuteurRappels));

// La configuration active du serveur est relue chaque minute : un changement dans l'éditeur arrive à l'écran sans rechargement.
let arreterSuivi: (() => void) | undefined;
// Les annonces vocales (rappels d'agenda compris) : la modale s'affiche et la veille se coupe quand la voix commence.
// Dans DashboardView, car c'est ici que la modale est rendue et peut se fermer.
let arreterAnnonces: (() => void) | undefined;
onMounted(() => {
  if (!props.figee) {
    arreterSuivi = dashboardStore.suivreConfiguration();
    arreterAnnonces = useAnnoncesStore().suivre();
  }
});
onUnmounted(() => {
  arreterSuivi?.();
  arreterAnnonces?.();
});

const { progress } = useModuleRotation([
  { key: 'weather', duration: 25_000 },
]);

// Chaque placement de la configuration devient un emplacement de la grille (case de départ + taille de la variante).
const emplacements = computed(() =>
  dashboardStore.configuration.placements.flatMap((p) => {
    const r = rectangle(p);
    const composant = COMPOSANTS[p.module];
    if (!r || !composant) return [];
    const def = REGISTRE[p.module]!; // rectangle() n'existe que pour un module du registre
    return [
      {
        id: p.id,
        module: p.module,
        composant,
        carte: def.carte,
        animation: def.animation,
        // Chaque module du registre a plusieurs tailles : il reçoit la variante choisie, sinon la première.
        props: {
          variante: p.variante ?? def.variantes[0]!.id,
          ...p.reglages,
        },
        style: { gridColumn: `${r.x} / span ${r.largeur}`, gridRow: `${r.y} / span ${r.hauteur}` },
      },
    ];
  })
);
</script>

<style scoped>
/* Grille de cases (voir modules/grille.ts) : chaque module occupe le rectangle de sa configuration. */
.dashboard {
  display: grid;
  grid-template-columns: repeat(var(--colonnes), minmax(0, 1fr));
  grid-template-rows: repeat(var(--lignes), minmax(0, 1fr));
  height: 100%;
  gap: var(--page-gap);
}

.emplacement {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

/* Module posé sur une carte (la météo) ; les autres dessinent leurs propres cartes. */
.emplacement.carte {
  background: var(--c-surface);
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-card);
}

.emplacement > * {
  height: 100%;
  width: 100%;
}

/* Module rotation transition */
.module-fade-enter-active,
.module-fade-leave-active {
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.module-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.module-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>