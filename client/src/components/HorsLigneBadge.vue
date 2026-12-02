<template>
  <div class="hors-ligne" role="status" :title="titre">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" />
    </svg>
    <span>Hors ligne<template v-if="heure"> · données de {{ heure }}</template></span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

/**
 * Indicateur discret affiché quand le serveur ne répond plus mais que l'écran garde ses dernières données.
 * `depuis` : heure du dernier chargement réussi (absente : on ne la montre pas).
 */
const props = defineProps<{ depuis?: Date | null }>();

const heure = computed(() =>
  props.depuis ? props.depuis.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''
);
const titre = computed(() =>
  heure.value
    ? `Le serveur ne répond pas : les données affichées datent de ${heure.value}. Nouvelle tentative automatique.`
    : 'Le serveur ne répond pas. Nouvelle tentative automatique.'
);
</script>

<style scoped>
.hors-ligne {
  position: absolute;
  top: calc(4 * var(--px));
  right: calc(6 * var(--px));
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: calc(5 * var(--px));
  padding: calc(2 * var(--px)) calc(8 * var(--px));
  border-radius: 999px;
  font-size: calc(11 * var(--px));
  line-height: 1.2;
  color: var(--c-muted);
  background: var(--c-line);
  opacity: 0.9;
  pointer-events: none;
}

.hors-ligne svg {
  width: calc(12 * var(--px));
  height: calc(12 * var(--px));
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
