<template>
  <div class="notification-modal" v-if="isVisible && event" :key="numeroAffichage">
    <div class="modal-content" role="alert">
      <span class="etiquette">{{ languageStore.t('reminder', 'notifications') }}</span>
      <h2>{{ event.title }}</h2>
      <p v-if="type === '1h'" class="delai">{{ languageStore.t('eventReminder1h', 'notifications') }}</p>
      <p v-else-if="type === '30min'" class="delai">{{ languageStore.t('eventReminder30min', 'notifications') }}</p>
      <p class="heure num">
        {{ event.startTime }}<span v-if="event.endTime"> - {{ event.endTime }}</span>
      </p>
      <p v-if="event.location" class="lieu">{{ event.location }}</p>
      <p v-if="description" class="description">{{ description }}</p>
      <div class="progress-bar">
        <div class="progress-fill"></div>
      </div>
      <span class="countdown-text num">{{ secondsLeft }}s</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue';
import { useLanguageStore } from '../stores/languageStore';
import { texteDescription } from '../utils/texte';

interface Event {
  title: string;
  startTime: string;
  endTime?: string;
  description?: string;
  location?: string;
}

const props = defineProps<{
  event?: Event | null;
  type: string;
  isVisible: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

// La description vient de Google Agenda : toujours affichée comme du texte (jamais comme du HTML)
const description = computed(() => texteDescription(props.event?.description));
const DUREE_AFFICHAGE_S = 20;
const secondsLeft = ref(DUREE_AFFICHAGE_S);
// Change à chaque rappel affiché : recrée la barre de progression (l'animation CSS repart de zéro)
const numeroAffichage = ref(0);
let interval: ReturnType<typeof setInterval> | null = null;
const languageStore = useLanguageStore();

// Le composant reste monté en permanence (seul son contenu est masqué) : le compte à rebours doit donc repartir
// à chaque affichage d'un rappel, et non au chargement de la page, sinon une modale affichée plus tard ne se ferme jamais.
function arreter() {
  if (interval) clearInterval(interval);
  interval = null;
}

// On surveille aussi l'événement : quand un rappel de la file d'attente prend la suite, la modale reste visible
// (le store la ferme et la rouvre dans le même cycle) et seul l'événement change.
watch(
  [() => props.isVisible, () => props.event],
  ([visible]) => {
    arreter();
    if (!visible) return;
    numeroAffichage.value++;
    secondsLeft.value = DUREE_AFFICHAGE_S;
    interval = setInterval(() => {
      secondsLeft.value--;
      if (secondsLeft.value <= 0) {
        arreter();
        emit('close');
      }
    }, 1000);
  },
  { immediate: true }
);

onUnmounted(arreter);
</script>

<style scoped>
.notification-modal {
  position: fixed;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  width: calc(560 * var(--px));
  max-width: 90%;
  padding: calc(28 * var(--px)) calc(32 * var(--px)) calc(20 * var(--px));
  background-color: var(--c-surface);
  color: var(--c-text);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-card);
  box-shadow: 0 calc(12 * var(--px)) calc(40 * var(--px)) rgba(0, 0, 0, 0.35);
  text-align: center;
  animation: apparition 0.3s ease-out;
}

@keyframes apparition {
  from {
    opacity: 0;
    transform: scale(0.94);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.etiquette {
  padding: var(--space-1) var(--space-4);
  border-radius: var(--radius-pill);
  background-color: var(--c-accent);
  color: var(--c-on-accent);
  font-size: var(--fs-sm);
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

h2 {
  font-size: var(--fs-xxl);
  font-weight: 800;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

p {
  margin: 0;
}

.delai {
  color: var(--c-muted);
  font-size: var(--fs-lg);
}

.heure {
  font-size: var(--fs-xl);
  font-weight: 800;
  color: var(--c-accent-text);
}

.lieu {
  color: var(--c-muted);
  font-size: var(--fs-lg);
}

.description {
  max-height: calc(110 * var(--px));
  overflow: hidden;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-item);
  background-color: var(--c-chip);
  font-size: var(--fs-md);
  white-space: pre-line;
}

.progress-bar {
  width: 100%;
  height: calc(6 * var(--px));
  margin-top: var(--space-3);
  border-radius: var(--radius-pill);
  background-color: var(--c-chip);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background-color: var(--c-accent);
  animation: consume 20s linear forwards;
}

@keyframes consume {
  from {
    width: 100%;
  }
  to {
    width: 0%;
  }
}

.countdown-text {
  color: var(--c-muted);
  font-size: var(--fs-sm);
  font-weight: 700;
}
</style>
