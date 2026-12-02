<template>
  <div class="rebours" :class="variante">
    <p v-if="titre" class="rebours-titre">{{ titre }}</p>
    <template v-if="jours === null">
      <p class="rebours-vide">Choisissez une date dans l'éditeur.</p>
    </template>
    <p v-else-if="jours === 0" class="rebours-jour">C'est aujourd'hui !</p>
    <p v-else-if="jours < 0" class="rebours-fini">Terminé</p>
    <template v-else>
      <p class="rebours-nombre">{{ jours }}</p>
      <p class="rebours-unite">{{ jours === 1 ? 'jour' : 'jours' }}</p>
    </template>
    <p v-if="variante === 'moyen' && jours !== null" class="rebours-date">{{ enClair }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { dateEnClair, joursRestants } from '../utils/joursRestants'
import './CompteAReboursModule.css'

/**
 * Jours restants jusqu'à une date. Le jour même : « C'est aujourd'hui ! » ; une fois passée : « Terminé ».
 * Le compte se remet à jour chaque minute (le kiosque n'est jamais rechargé).
 */
const props = defineProps<{ variante?: string; titre?: string; date?: string }>()

const maintenant = ref(new Date())
const jours = computed(() => joursRestants(props.date, maintenant.value))
const enClair = computed(() => dateEnClair(props.date))

// Relue chaque minute plutôt qu'à minuit calculé : le Pi peut redémarrer avec une mauvaise heure, recalée ensuite
let minuteur: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  minuteur = setInterval(() => {
    maintenant.value = new Date()
  }, 60_000)
})
onUnmounted(() => clearInterval(minuteur))
</script>
