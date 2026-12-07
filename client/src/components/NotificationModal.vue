<template>
  <div class="notification-modal" v-if="isVisible && event" :key="numeroAffichage">
    <div class="modal-content">
      <h2>{{ languageStore.t('reminder', 'notifications') }} : {{ event.title }}</h2>
      <p v-if="type === '1h'">{{ languageStore.t('eventReminder1h', 'notifications') }}</p>
      <p v-else-if="type === '30min'">{{ languageStore.t('eventReminder30min', 'notifications') }}</p>
      <p>
        Heure : {{ event.startTime
        }}<span v-if="event.endTime"> - {{ event.endTime }}</span>
      </p>
      <p v-if="description" class="description">{{ description }}</p>
      <p v-if="event.location">Lieu : {{ event.location }}</p>
      <div class="progress-bar">
        <div class="progress-fill"></div>
        <span class="countdown-text">{{ secondsLeft }}s</span>
      </div>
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
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background-color: var(--color-surface);
  color: var(--color-text);
  padding: clamp(15px, 3vh, 30px);
  border-radius: 8px;
  text-align: center;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
  animation: fadeIn 0.3s;
  width: 80%;
  max-width: 600px;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.modal-content h2 {
  margin-bottom: 10px;
  font-size: clamp(1.2rem, 3vh, 2rem);
}

.modal-content p {
  margin-bottom: 10px;
  font-size: clamp(1rem, 2.5vh, 1.5rem);
}

.close-button {
  background-color: var(--color-accent);
  color: var(--color-text);
  border: none;
  padding: 10px 20px;
  border-radius: 5px;
  cursor: pointer;
  margin-bottom: 10px;
}

.close-button:hover {
  opacity: 0.8;
}

.progress-bar {
  width: 100%;
  height: clamp(8px, 1.5vh, 15px);
  background-color: var(--color-gray);
  border-radius: 5px;
  overflow: hidden;
  margin-top: 10px;
  position: relative;
}

.progress-fill {
  height: 100%;
  background-color: var(--color-accent);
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
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 0.8rem;
  font-weight: bold;
  color: var(--color-text);
}
.description {
  white-space: pre-line;
}
</style>