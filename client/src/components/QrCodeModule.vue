<template>
  <div class="qr" :class="variante">
    <svg v-if="matrice" class="qr-code" :viewBox="boite" shape-rendering="crispEdges" role="img" :aria-label="`QR code : ${texte}`">
      <rect class="qr-fond" :x="-MARGE" :y="-MARGE" :width="taille + 2 * MARGE" :height="taille + 2 * MARGE" />
      <path class="qr-points" :d="trace" />
    </svg>
    <p v-else class="qr-vide">QR code : choisissez le texte à encoder (300 caractères au plus) dans l'éditeur.</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { matriceQr, traceQr } from '../utils/matriceQr'
import './QrCodeModule.css'

/**
 * QR code du texte réglé (adresse, Wi-Fi `WIFI:T:WPA;S:nom;P:mot-de-passe;;`…). Points sombres sur fond clair dans les
 * deux thèmes (les applis de lecture n'aiment pas les codes inversés) ; les couleurs viennent du thème.
 */
const props = defineProps<{ variante?: string; texte?: string }>()

/** Zone de silence autour du code, en points (la norme en demande 4). */
const MARGE = 4

const matrice = computed(() => matriceQr(props.texte))
const taille = computed(() => matrice.value!.length)
const trace = computed(() => traceQr(matrice.value!))
const boite = computed(() => `${-MARGE} ${-MARGE} ${taille.value + 2 * MARGE} ${taille.value + 2 * MARGE}`)
</script>
