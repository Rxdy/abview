/** Texte AAAA-MM-JJ → [année, mois, jour], ou null si ce n'est pas une vraie date. */
function lireDate(texte: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte)
  if (!m) return null
  const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(a, mo - 1, j)
  return d.getFullYear() === a && d.getMonth() === mo - 1 && d.getDate() === j ? [a, mo, j] : null
}

/**
 * Nombre de jours entiers entre aujourd'hui et la date visée (AAAA-MM-JJ), en heure locale : 0 le jour même,
 * négatif une fois la date passée, null si la date est absente ou invalide. On compare des jours civils (midi UTC)
 * pour que le changement d'heure ne décale jamais le résultat.
 */
export function joursRestants(cible: string | undefined, maintenant: Date): number | null {
  const c = lireDate(cible ?? '')
  if (!c) return null
  const debutCible = Date.UTC(c[0], c[1] - 1, c[2], 12)
  const debutAujourdhui = Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate(), 12)
  return Math.round((debutCible - debutAujourdhui) / 86_400_000)
}

/** Millisecondes jusqu'au prochain minuit local (le kiosque ne se recharge jamais : le module se met à jour seul). */
export function msAvantMinuit(maintenant: Date): number {
  const minuit = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 1)
  return minuit.getTime() - maintenant.getTime()
}

/** « 25 décembre 2026 », ou la chaîne telle quelle si la date est invalide. */
export function dateEnClair(cible: string | undefined): string {
  const c = lireDate(cible ?? '')
  if (!c) return cible ?? ''
  return new Date(c[0], c[1] - 1, c[2]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}
