import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { REGISTRE, type Reglage } from '../modules/registre'
import { CONFIGURATION_PAR_DEFAUT, rectangle, valider, type Configuration } from '../modules/configuration'
import {
  ajouter,
  changerVariante,
  definirReglage,
  deplacerEnPoussant,
  obstacle,
  retirer,
  type Deplacement,
} from '../modules/edition'
import { styleRect, useGlisserDeposer } from './useGlisserDeposer'

/** Ce qu'un champ affiche pour la valeur gardée dans la configuration. */
export function valeurChamp(type: string, valeur: unknown): string | number {
  if (valeur === undefined || valeur === null) return ''
  return type === 'liste-texte' && Array.isArray(valeur) ? valeur.join(', ') : (valeur as string | number)
}

/** Ce que dit l'infobulle d'une icône : l'action possible, ou pourquoi l'icône est grisée. */
export function infobulle(config: Configuration, module: string): string {
  const def = REGISTRE[module]
  const raison = obstacle(config, module)
  if (raison === 'max') return `${def?.titre} : déjà placé${def?.max && def.max > 1 ? ` ${def.max} fois` : ''} sur l’écran`
  if (raison === 'place') return `${def?.titre} : plus de place sur la grille`
  return `${def?.titre} — cliquez pour ajouter, ou glissez sur la grille`
}

const DIRECTIONS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/**
 * La disposition en cours d'édition (le « brouillon ») et tout ce qu'on peut y faire : ajouter, déplacer, retirer,
 * régler un module, au pointeur comme au clavier. Ne parle jamais au serveur.
 */
export function useGrilleEditeur() {
  const brouillon = reactive<Configuration>(structuredClone(CONFIGURATION_PAR_DEFAUT))
  const selection = ref<string | null>(null)
  const message = ref('')
  const grilleEl = ref<HTMLElement | null>(null)

  const erreurs = computed(() => valider(brouillon))
  const placement = computed(() => brouillon.placements.find((p) => p.id === selection.value))
  const premiereVariante = computed(() => (placement.value ? REGISTRE[placement.value.module]?.variantes[0]?.id : ''))
  const reglagesVisibles = computed(() => REGISTRE[placement.value?.module ?? '']?.reglages ?? [])
  const modulesDisponibles = computed(() => Object.values(REGISTRE))
  const peutEnregistrer = computed(() => !erreurs.value.length && brouillon.nom.trim().length > 0)

  const remplacer = (config: Configuration) => {
    brouillon.nom = config.nom
    brouillon.placements = config.placements
  }

  // Une modification impossible (pas de place, bord de la grille…) ne change rien et ne dit rien : la grille montre
  // que le module n'a pas bougé.
  function appliquer(suivante: Configuration | null, selectionner = false) {
    if (!suivante) return false
    message.value = ''
    remplacer(suivante)
    if (selectionner) selection.value = suivante.placements[suivante.placements.length - 1]!.id
    return true
  }

  /** Applique un déplacement qui a pu pousser d'autres modules ; s'il est impossible, rien ne change. */
  function appliquerPousse(resultat: { config: Configuration; deplaces: Deplacement[] } | null, selectionner = false) {
    if (!resultat) return false
    const avant = new Set(brouillon.placements.map((p) => p.id)) // pour retrouver le module qui vient d'être ajouté
    remplacer(resultat.config)
    message.value = ''
    if (selectionner) selection.value = resultat.config.placements.find((p) => !avant.has(p.id))?.id ?? selection.value
    return true
  }

  const dnd = useGlisserDeposer({ brouillon, selection, grilleEl, appliquerPousse })

  const modulesAffiches = computed(() =>
    brouillon.placements.flatMap((p) => {
      const r = rectangle(p)
      if (!r) return []
      return [
        {
          id: p.id,
          titre: REGISTRE[p.module]?.titre ?? p.module,
          icone: REGISTRE[p.module]?.icone ?? '',
          x: r.x,
          y: r.y,
          largeur: r.largeur,
          hauteur: r.hauteur,
          style: {
            ...styleRect(r.x, r.y, r.largeur, r.hauteur),
            ...(dnd.glisse.value?.id === p.id
              ? { transform: `translate(${dnd.glisse.value.dx}px, ${dnd.glisse.value.dy}px)`, zIndex: 5 }
              : {}),
          },
        },
      ]
    })
  )

  function retirerModule() {
    if (!selection.value) return
    remplacer(retirer(brouillon, selection.value))
    selection.value = null
  }

  function bouger(dx: number, dy: number) {
    const p = placement.value
    if (p) appliquerPousse(deplacerEnPoussant(brouillon, p.id, p.x + dx, p.y + dy))
  }

  function regler(r: Reglage, e: Event) {
    const p = placement.value
    if (!p) return
    const brut = (e.target as HTMLInputElement | HTMLSelectElement).value
    let valeur: unknown = brut
    if (r.type === 'texte') valeur = brut.trim()
    else if (r.type === 'liste-texte') valeur = brut.split(',').map((n) => n.trim()).filter(Boolean)
    else if (r.type === 'nombre') valeur = brut === '' ? undefined : Number(brut)
    else if (r.type === 'choix' && brut === r.options?.[0]?.valeur) valeur = undefined // la valeur par défaut n'est pas gardée
    remplacer(definirReglage(brouillon, p.id, r.cle, valeur))
  }

  function changerTaille(e: Event) {
    const p = placement.value
    if (p) appliquer(changerVariante(brouillon, p.id, (e.target as HTMLSelectElement).value))
  }

  /** Un clic (ou la touche Entrée) sur l'icône pose le module à la première place libre. */
  function cliquerPalette(module: string) {
    if (dnd.clicApresGlisse()) return
    appliquer(ajouter(brouillon, module), true)
  }

  /**
   * Raccourcis clavier quand un module est sélectionné : les flèches le déplacent d'une case (il pousse les autres
   * si besoin), Suppr ou Retour arrière le retire, Échap le désélectionne. Ignorés pendant la saisie dans un champ.
   */
  function touche(e: KeyboardEvent) {
    const cible = e.target as HTMLElement | null
    if (cible && ['INPUT', 'SELECT', 'TEXTAREA'].includes(cible.tagName)) return
    if (e.ctrlKey || e.metaKey || e.altKey || !selection.value) return
    const direction = DIRECTIONS[e.key]
    if (direction) {
      e.preventDefault() // sans cela, la page défile
      bouger(direction[0], direction[1])
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      retirerModule()
    } else if (e.key === 'Escape') {
      selection.value = null
    }
  }

  onMounted(() => window.addEventListener('keydown', touche))
  onUnmounted(() => window.removeEventListener('keydown', touche))

  return {
    brouillon,
    selection,
    message,
    grilleEl,
    erreurs,
    placement,
    premiereVariante,
    reglagesVisibles,
    modulesDisponibles,
    peutEnregistrer,
    modulesAffiches,
    glisse: dnd.glisse,
    cible: dnd.cible,
    debutGlisse: dnd.debutGlisse,
    debutGlissePalette: dnd.debutGlissePalette,
    remplacer,
    appliquer,
    retirerModule,
    bouger,
    regler,
    changerTaille,
    cliquerPalette,
  }
}
