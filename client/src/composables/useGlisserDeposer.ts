import { ref, type Ref } from 'vue'
import { GRILLE } from '../modules/grille'
import { REGISTRE, variante } from '../modules/registre'
import { ajouterEnPoussant, deplacerEnPoussant, type Deplacement } from '../modules/edition'
import type { Configuration } from '../modules/configuration'

/** Place CSS d'une case (n de 1 à colonnes × lignes). Chaque case est posée explicitement : sinon la grille décale les cases libres autour des modules. */
export const styleCase = (n: number) => ({
  gridColumn: String(((n - 1) % GRILLE.colonnes) + 1),
  gridRow: String(Math.floor((n - 1) / GRILLE.colonnes) + 1),
})

export const styleRect = (x: number, y: number, largeur: number, hauteur: number) => ({
  gridColumn: `${x} / span ${largeur}`,
  gridRow: `${y} / span ${hauteur}`,
})

interface Contexte {
  brouillon: Configuration
  selection: Ref<string | null>
  grilleEl: Ref<HTMLElement | null>
  /** Applique un déplacement ou un ajout (qui a pu pousser d'autres modules) ; rien ne change s'il est impossible. */
  appliquerPousse: (resultat: { config: Configuration; deplaces: Deplacement[] } | null, selectionner?: boolean) => boolean
}

/** Glisser-déposer sur la grille : déplacer un module posé, ou en poser un depuis la palette. */
export function useGlisserDeposer({ brouillon, selection, grilleEl, appliquerPousse }: Contexte) {
  const glisse = ref<{ id: string; dx: number; dy: number } | null>(null)
  const cible = ref<{ valide: boolean; style: Record<string, string> } | null>(null)

  /** Taille d'une case et origine de la grille à l'écran (le cadre a une marge de 6 px). */
  function mesureGrille() {
    const grille = grilleEl.value
    if (!grille) return null
    const zone = grille.getBoundingClientRect()
    const marge = 6
    return {
      zone,
      gauche: zone.left + marge,
      haut: zone.top + marge,
      caseL: (zone.width - 2 * marge) / GRILLE.colonnes,
      caseH: (zone.height - 2 * marge) / GRILLE.lignes,
    }
  }

  // Un module déjà posé : il suit le pointeur et se pose sur la case la plus proche au relâchement.
  function debutGlisse(e: PointerEvent, m: { id: string; x: number; y: number }) {
    const mesure = mesureGrille()
    if (!mesure) return
    const departX = e.clientX
    const departY = e.clientY
    selection.value = m.id
    glisse.value = { id: m.id, dx: 0, dy: 0 }

    const bouge = (ev: PointerEvent) => {
      glisse.value = { id: m.id, dx: ev.clientX - departX, dy: ev.clientY - departY }
    }
    const fin = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', bouge)
      window.removeEventListener('pointerup', fin)
      glisse.value = null
      const cx = Math.round((ev.clientX - departX) / mesure.caseL)
      const cy = Math.round((ev.clientY - departY) / mesure.caseH)
      if (cx || cy) appliquerPousse(deplacerEnPoussant(brouillon, m.id, m.x + cx, m.y + cy))
    }
    window.addEventListener('pointermove', bouge)
    window.addEventListener('pointerup', fin)
  }

  // Depuis la palette : un fantôme montre où le module se poserait (vert : possible, rouge : impossible).
  let aGlisse = false

  function debutGlissePalette(e: PointerEvent, module: string) {
    const v = variante(REGISTRE, module)
    if (!v) return
    const departX = e.clientX
    const departY = e.clientY
    aGlisse = false

    const visee = (ev: PointerEvent) => {
      const mesure = mesureGrille()
      if (!mesure) return null
      const colonne = Math.floor((ev.clientX - mesure.gauche) / mesure.caseL) + 1
      const ligne = Math.floor((ev.clientY - mesure.haut) / mesure.caseH) + 1
      if (colonne < 1 || ligne < 1 || colonne > GRILLE.colonnes || ligne > GRILLE.lignes) return null
      // le pointeur tient le centre du module
      const x = colonne - Math.floor(v.largeur / 2)
      const y = ligne - Math.floor(v.hauteur / 2)
      return { x, y }
    }
    const bouge = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - departX, ev.clientY - departY) > 6) aGlisse = true
      const p = visee(ev)
      cible.value = p
        ? { valide: ajouterEnPoussant(brouillon, module, p.x, p.y) !== null, style: styleRect(Math.max(1, p.x), Math.max(1, p.y), v.largeur, v.hauteur) }
        : null
    }
    const fin = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', bouge)
      window.removeEventListener('pointerup', fin)
      cible.value = null
      if (!aGlisse) return // un simple clic : géré par cliquerPalette
      const p = visee(ev)
      if (p) appliquerPousse(ajouterEnPoussant(brouillon, module, p.x, p.y), true)
    }
    window.addEventListener('pointermove', bouge)
    window.addEventListener('pointerup', fin)
  }

  /** Vrai (une seule fois) si le clic qui arrive est la fin d'un glissé : il ne doit pas aussi poser le module. */
  function clicApresGlisse(): boolean {
    if (!aGlisse) return false
    aGlisse = false
    return true
  }

  return { glisse, cible, debutGlisse, debutGlissePalette, clicApresGlisse }
}
