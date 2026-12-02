/**
 * Registre des modules : ce que chaque module sait afficher, et sous quelles tailles (ses variantes).
 * Ajouter un module = un composant (voir composants.ts) + une entrée ici. Le registre ne contient que
 * des données, pour que la validation d'une configuration reste légère.
 */

export interface Variante {
  id: string
  /** Taille en cases. */
  largeur: number
  hauteur: number
}

/** Un réglage propre à un module : l'éditeur en fait un champ, la configuration en garde la valeur. */
export interface Reglage {
  cle: string
  libelle: string
  /**
   * liste-texte : des noms séparés par des virgules, gardés sous forme de liste ; texte ; nombre ; date (AAAA-MM-JJ) ;
   * choix : une valeur parmi `options`.
   */
  type: 'liste-texte' | 'texte' | 'nombre' | 'date' | 'choix'
  aide?: string
  /** texte : longueur maximale (posée en maxlength dans l'éditeur). */
  longueurMax?: number
  /** nombre : bornes. */
  min?: number
  max?: number
  /** choix : valeurs proposées ; la première est celle par défaut. */
  options?: { valeur: string; libelle: string }[]
}

export interface DefinitionModule {
  id: string
  titre: string
  /** Tracé de l'icône (SVG 24 × 24, traits), affichée dans la palette de l'éditeur. */
  icone: string
  /** Tailles que le module sait afficher ; la première est celle par défaut. */
  variantes: Variante[]
  /** Le module est posé sur une carte (fond, coins arrondis, ombre) ; sinon il dessine ses propres cartes. */
  carte?: boolean
  /** Nombre maximal de fois où le module peut figurer dans une même configuration (illimité si absent). */
  max?: number
  /** Si le module est posé plusieurs fois, chaque exemplaire doit avoir des réglages différents (sinon ils afficheraient la même chose). */
  distincts?: boolean
  reglages?: Reglage[]
  /** Classe d'animation d'entrée (voir base.css), pour échelonner l'apparition des modules. */
  animation?: string
}

export type Registre = Record<string, DefinitionModule>

export const REGISTRE: Registre = {
  calendrier: {
    id: 'calendrier',
    titre: 'Agenda',
    max: 1,
    icone: 'M7 2.5v3M17 2.5v3M3.5 9h17M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V6A1.5 1.5 0 0 1 5 4.5zM8 13h2M14 13h2M8 17h2M14 17h2',
    variantes: [
      { id: 'large', largeur: 12, hauteur: 5 },
      { id: 'moyen', largeur: 12, hauteur: 3 },
      { id: 'etroit', largeur: 6, hauteur: 5 },
      { id: 'trois', largeur: 5, hauteur: 5 },
      { id: 'mini', largeur: 4, hauteur: 3 },
      { id: 'jour', largeur: 2, hauteur: 5 },
    ],
    animation: 'fade-in-1',
  },
  meteo: {
    id: 'meteo',
    titre: 'Météo',
    max: 1,
    icone: 'M12 3v1.5M5.6 5.6l1 1M18.4 5.6l-1 1M3 12h1.5M19.5 12H21M7 18a3.5 3.5 0 0 1 .3-7 5 5 0 0 1 9.6 1.2A3 3 0 0 1 17 18z',
    variantes: [
      { id: 'standard', largeur: 4, hauteur: 3 },
      { id: 'compact', largeur: 3, hauteur: 2 },
      { id: 'large', largeur: 6, hauteur: 3 },
    ],
    carte: true,
  },
  photos: {
    id: 'photos',
    titre: 'Photos',
    icone: 'M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 17V7A1.5 1.5 0 0 1 4 5.5zM8.5 11a1.6 1.6 0 1 0 0-.01zM21 16l-5.2-5.2a1 1 0 0 0-1.4 0L7 18',
    // En mode permanent : une seule photo, en paysage ou en portrait. Les murs de plusieurs cadres sont ceux du
    // mode veille (voir modules/dispositionsPhotos.ts), pas des tailles de ce module.
    variantes: [
      { id: 'un', largeur: 4, hauteur: 3 },
      { id: 'portrait', largeur: 3, hauteur: 5 },
    ],
    max: 3,
  },
  taches: {
    id: 'taches',
    titre: 'Tâches',
    icone: 'M10 6h10M10 12h10M10 18h10M3.5 6l1.3 1.3L7 5M3.5 12l1.3 1.3L7 11M3.5 18l1.3 1.3L7 17',
    variantes: [
      { id: 'large', largeur: 8, hauteur: 3 },
      { id: 'moyen', largeur: 4, hauteur: 3 },
      { id: 'etroit', largeur: 3, hauteur: 5 },
    ],
    max: 3,
    distincts: true,
    reglages: [
      {
        cle: 'listes',
        libelle: 'Listes affichées',
        type: 'liste-texte',
        aide: 'Noms séparés par des virgules ; vide = toutes les listes',
      },
    ],
    animation: 'fade-in-3',
  },
  qr: {
    id: 'qr',
    titre: 'QR code',
    icone: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z',
    variantes: [
      { id: 'moyen', largeur: 3, hauteur: 3 },
      { id: 'petit', largeur: 2, hauteur: 2 },
      { id: 'large', largeur: 3, hauteur: 2 },
    ],
    carte: true,
    max: 3,
    distincts: true,
    reglages: [
      {
        cle: 'texte',
        libelle: 'Texte à encoder',
        type: 'texte',
        longueurMax: 200,
        aide: 'Une adresse, ou le Wi-Fi : WIFI:T:WPA;S:nom;P:mot-de-passe;;',
      },
    ],
    animation: 'fade-in-3',
  },
  rebours: {
    id: 'rebours',
    titre: 'Compte à rebours',
    icone: 'M12 7v5l3 2M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9.5 2h5',
    variantes: [
      { id: 'petit', largeur: 2, hauteur: 2 },
      { id: 'moyen', largeur: 3, hauteur: 2 },
    ],
    carte: true,
    max: 3,
    distincts: true,
    reglages: [
      { cle: 'titre', libelle: 'Titre', type: 'texte', longueurMax: 60, aide: 'Par exemple « Vacances de Noël »' },
      { cle: 'date', libelle: 'Date', type: 'date' },
    ],
    animation: 'fade-in-3',
  },
}

export function variante(registre: Registre, module: string, id?: string): Variante | undefined {
  const def = registre[module]
  if (!def) return undefined
  return id === undefined ? def.variantes[0] : def.variantes.find((v) => v.id === id)
}
