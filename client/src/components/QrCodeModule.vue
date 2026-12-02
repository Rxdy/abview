<template>
  <div class="qr" :class="variante">
    <svg v-if="matrice" class="qr-code" :viewBox="boite" shape-rendering="crispEdges" role="img" :aria-label="libelle">
      <rect class="qr-fond" :x="-MARGE" :y="-MARGE" :width="taille + 2 * MARGE" :height="taille + 2 * MARGE" />
      <path class="qr-points" :d="trace" />
    </svg>
    <p v-else class="qr-vide">QR code : choisissez le texte à encoder (200 caractères au plus) dans l'éditeur.</p>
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

/** Libellé lu par les lecteurs d'écran : jamais le texte brut (un Wi-Fi contient son mot de passe). */
const libelle = computed(() => {
  const t = (props.texte ?? '').trim()
  const wifi = /^WIFI:.*?S:((?:\\;|[^;])*);/i.exec(t)
  if (wifi) return `QR code du Wi-Fi ${wifi[1]}`
  return t.length > 60 ? `QR code : ${t.slice(0, 57)}…` : `QR code : ${t}`
})
const matrice = computed(() => matriceQr(props.texte))
const taille = computed(() => matrice.value!.length)
const trace = computed(() => traceQr(matrice.value!))
const boite = computed(() => `${-MARGE} ${-MARGE} ${taille.value + 2 * MARGE} ${taille.value + 2 * MARGE}`)
</script>
