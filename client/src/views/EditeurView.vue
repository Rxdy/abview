<template>
  <div class="editeur">
    <header class="barre">
      <h1>Disposition de l’écran</h1>

      <div class="choix">
        <select :value="idEdite ?? ''" aria-label="Configuration" @change="choisir">
          <option value="">{{ idEdite === null ? 'Nouvelle (pas encore enregistrée)' : 'Nouvelle configuration' }}</option>
          <option v-for="c in liste" :key="c.id" :value="c.id">{{ c.nom }}{{ c.id === actif ? ' — active' : '' }}</option>
        </select>
        <input v-model="brouillon.nom" type="text" maxlength="80" aria-label="Nom de la configuration" />
        <button type="button" :disabled="!idEdite" @click="dupliquer">Dupliquer</button>
        <button type="button" :disabled="!idEdite || idEdite === actif" class="danger" @click="supprimer">Supprimer</button>
      </div>

      <div class="envoi">
        <button type="button" :disabled="!!erreurs.length" @click="apercu">Voir le rendu</button>
        <button type="button" :disabled="!peutEnregistrer" @click="enregistrer">Enregistrer</button>
        <button type="button" class="principal" :disabled="!peutEnregistrer" @click="enregistrerEtActiver">
          Enregistrer et activer
        </button>
        <button type="button" class="icone-bouton" aria-label="Réglage du jeton" title="Jeton d’administration" @click="reglageJeton = !reglageJeton">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 7a4 4 0 1 1-3.5 5.9L4 20.5V23h2.5v-2H9v-2.5h2L12.6 17A4 4 0 0 1 15 7z" /></svg>
        </button>
      </div>
    </header>

    <div v-if="reglageJeton" class="jeton">
      <label>
        Jeton d’administration (demandé pour enregistrer, activer ou supprimer)
        <input v-model="jeton" type="password" autocomplete="off" aria-label="Jeton d’administration" @change="garderJeton" />
      </label>
    </div>

    <p v-if="erreurs.length" class="erreurs" role="alert">
      <span v-for="e in erreurs" :key="e">{{ e }}</span>
    </p>
    <p v-if="message" class="message" role="status">{{ message }}</p>

    <div class="plan">
      <div class="zone">
        <div ref="grilleEl" class="grille" :style="{ '--colonnes': GRILLE.colonnes, '--lignes': GRILLE.lignes }">
          <div v-for="n in GRILLE.colonnes * GRILLE.lignes" :key="n" class="case" :style="styleCase(n)" aria-hidden="true" />
          <div
            v-for="m in modulesAffiches"
            :key="m.id"
            class="module"
            :class="{ selectionne: m.id === selection, glisse: glisse?.id === m.id }"
            :style="m.style"
            role="button"
            tabindex="0"
            :aria-label="`${m.titre}, colonne ${m.x}, ligne ${m.y}`"
            @pointerdown="debutGlisse($event, m)"
            @click="selection = m.id"
            @keydown.enter="selection = m.id"
          >
            <svg viewBox="0 0 24 24" class="pictogramme" aria-hidden="true"><path :d="m.icone" /></svg>
            <strong>{{ m.titre }}</strong>
            <span>{{ m.largeur }} × {{ m.hauteur }}</span>
          </div>
          <div v-if="cible" class="fantome" :class="cible.valide ? 'ok' : 'non'" :style="cible.style" aria-hidden="true" />
        </div>

        <div v-if="placement" class="reglage" role="group" aria-label="Réglages du module">
          <strong>{{ REGISTRE[placement.module]?.titre }}</strong>
          <label>
            Taille
            <select :value="placement.variante ?? premiereVariante" aria-label="Taille du module" @change="changerTaille">
              <option v-for="v in REGISTRE[placement.module]?.variantes" :key="v.id" :value="v.id">
                {{ v.id }} ({{ v.largeur }} × {{ v.hauteur }})
              </option>
            </select>
          </label>
          <label v-for="r in reglagesVisibles" :key="r.cle" class="champ">
            {{ r.libelle }}
            <select
              v-if="r.type === 'choix'"
              :value="(placement.reglages?.[r.cle] as string | undefined) ?? r.options?.[0]?.valeur"
              :aria-label="r.libelle"
              @change="regler(r, $event)"
            >
              <option v-for="o in r.options" :key="o.valeur" :value="o.valeur">{{ o.libelle }}</option>
            </select>
            <input
              v-else
              :type="r.type === 'nombre' ? 'number' : r.type === 'date' ? 'date' : 'text'"
              :min="r.min"
              :max="r.max"
              :maxlength="r.longueurMax"
              :value="valeurChamp(r.type, placement.reglages?.[r.cle])"
              :placeholder="r.aide"
              :aria-label="r.libelle"
              @change="regler(r, $event)"
            />
          </label>
          <span class="fleches" role="group" aria-label="Déplacer">
            <button type="button" aria-label="Monter" @click="bouger(0, -1)">↑</button>
            <button type="button" aria-label="Aller à gauche" @click="bouger(-1, 0)">←</button>
            <button type="button" aria-label="Descendre" @click="bouger(0, 1)">↓</button>
            <button type="button" aria-label="Aller à droite" @click="bouger(1, 0)">→</button>
          </span>
          <button type="button" class="danger" title="Raccourci : Suppr" @click="retirerModule">Retirer</button>
        </div>
        <p v-else class="calme">
          Cliquez sur un module pour le régler, ou glissez-le pour le déplacer. Une fois sélectionné : flèches pour le
          déplacer, Suppr pour le retirer.
        </p>
      </div>

      <aside class="palette" aria-label="Modules disponibles">
        <button
          v-for="def in modulesDisponibles"
          :key="def.id"
          type="button"
          class="outil"
          :aria-label="`Ajouter : ${def.titre}`"
          :title="infobulle(brouillon, def.id)"
          :disabled="!!obstacle(brouillon, def.id)"
          @pointerdown="debutGlissePalette($event, def.id)"
          @click="cliquerPalette(def.id)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="def.icone" /></svg>
        </button>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { CLE_APERCU } from '../modules/apercu'
import { GRILLE } from '../modules/grille'
import { REGISTRE } from '../modules/registre'
import { CONFIGURATION_PAR_DEFAUT } from '../modules/configuration'
import { identifiantDepuisNom, obstacle } from '../modules/edition'
import { configurationsService, messageErreur, type ResumeConfiguration } from '../services/configurationsService'
import { infobulle, useGrilleEditeur, valeurChamp } from '../composables/useGrilleEditeur'
import { styleCase } from '../composables/useGlisserDeposer'
import { useSessionAdmin } from '../composables/useSessionAdmin'

// La disposition en cours d'édition et ses manipulations (pointeur, clavier) : composables/useGrilleEditeur.ts
const {
  brouillon, selection, message, grilleEl, erreurs, placement, premiereVariante, reglagesVisibles, modulesDisponibles,
  peutEnregistrer, modulesAffiches, glisse, cible, debutGlisse, debutGlissePalette, remplacer, retirerModule, bouger,
  regler, changerTaille, cliquerPalette,
} = useGrilleEditeur()
const { jeton, reglageJeton, garderJeton, exigerJeton } = useSessionAdmin(message)

const liste = ref<ResumeConfiguration[]>([])
const actif = ref<string | null>(null)
const idEdite = ref<string | null>(null) // null : configuration pas encore enregistrée

async function charger() {
  try {
    const r = await configurationsService.liste()
    liste.value = r.configurations
    actif.value = r.actif
  } catch (e) {
    message.value = messageErreur(e)
  }
}

async function ouvrir(id: string) {
  try {
    remplacer(await configurationsService.obtenir(id))
    idEdite.value = id
    selection.value = null
    message.value = ''
  } catch (e) {
    message.value = messageErreur(e)
  }
}

function nouvelle() {
  remplacer(structuredClone(CONFIGURATION_PAR_DEFAUT))
  brouillon.nom = 'Nouvelle configuration'
  idEdite.value = null
  selection.value = null
  message.value = ''
}

function choisir(e: Event) {
  const id = (e.target as HTMLSelectElement).value
  if (id) void ouvrir(id)
  else nouvelle()
}

function dupliquer() {
  brouillon.nom = `${brouillon.nom} (copie)`
  idEdite.value = null // une copie : enregistrée sous son nouveau nom
  message.value = 'Copie prête : changez le nom si vous voulez, puis enregistrez.'
}

async function enregistrer(): Promise<string | null> {
  if (!exigerJeton()) return null
  const id = idEdite.value ?? identifiantDepuisNom(brouillon.nom)
  try {
    await configurationsService.enregistrer(id, { nom: brouillon.nom.trim(), placements: brouillon.placements }, jeton.value)
    garderJeton()
    idEdite.value = id
    message.value = 'Enregistrée.'
    await charger()
    return id
  } catch (e) {
    message.value = messageErreur(e)
    return null
  }
}

/** Enregistre la disposition (même nouvelle : son identifiant vient alors du nom), puis la rend active. */
async function enregistrerEtActiver() {
  const id = await enregistrer()
  if (!id) return
  try {
    await configurationsService.activer(id, jeton.value)
    message.value = 'Activée : l’écran la prend dans la minute.'
    await charger()
  } catch (e) {
    message.value = messageErreur(e)
  }
}

async function supprimer() {
  if (!idEdite.value || !exigerJeton()) return
  try {
    await configurationsService.supprimer(idEdite.value, jeton.value)
    nouvelle() // efface le message : « Supprimée. » s'écrit après
    message.value = 'Supprimée.'
    await charger()
  } catch (e) {
    message.value = messageErreur(e)
  }
}

/** Ouvre le vrai rendu de cette disposition (même enregistrée ou non) dans un autre onglet. */
function apercu() {
  try {
    localStorage.setItem(CLE_APERCU, JSON.stringify({ nom: brouillon.nom, placements: brouillon.placements }))
  } catch {
    message.value = 'Impossible de préparer l’aperçu (stockage du navigateur indisponible).'
    return
  }
  window.open('/apercu', '_blank')
}

onMounted(() => void charger())
</script>

<style scoped src="./EditeurView.css"></style>
