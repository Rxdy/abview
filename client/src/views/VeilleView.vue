<template>
  <div class="veille">
    <PhotosModule :variante="disposition" />
  </div>
</template>

<script setup lang="ts">
import PhotosModule from '../components/PhotosModule.vue'
import { VEILLE } from '../modules/dispositionsPhotos'

/**
 * Mode veille : toute la page devient un mur de sept grands cadres photo (quatre paysages, trois portraits). Le capteur
 * de présence (scripts/capteur-presence) ou une commande (make veille-on) le déclenchent ; la page /apercu-veille le montre.
 */
const disposition = VEILLE[0]
</script>

<style scoped>
.veille {
  position: fixed;
  inset: 0;
  z-index: 100;
  cursor: none;
  background: var(--c-bg);
}
.veille > * {
  border-radius: 0;
}
</style>
