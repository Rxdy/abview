// Date locale d'une valeur « 2026-07-06 » (jour entier) ou « 2026-07-06T10:00:00 » (horodatée)
const jourLocal = (valeur: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(valeur);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0));
};

/**
 * « lun. 6 → mer. 8 » pour un événement qui s'étale sur plusieurs jours, sinon ''.
 * Jour entier : la fin envoyée par Google est exclusive (un événement du lundi au mercredi finit « jeudi »).
 * Les postes de nuit (moins de 24 h, fin le lendemain) et les plannings n'ont pas de plage : ils s'affichent le jour de leur début.
 */
export const plageDates = (event: any): string => {
  if (event.isPlanning || typeof event.start !== 'string' || typeof event.end !== 'string') return '';
  const debut = jourLocal(event.start);
  const fin = jourLocal(event.end);
  if (!debut || !fin || fin.getTime() <= debut.getTime()) return '';
  const jourEntier = !event.start.includes('T');
  if (!jourEntier && fin.getTime() - debut.getTime() < 24 * 60 * 60 * 1000) return '';
  const premier = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate());
  const dernier = new Date(fin.getFullYear(), fin.getMonth(), fin.getDate());
  // Fin exclusive (jour entier) ou à minuit pile : le dernier jour affiché est la veille
  if (jourEntier || (fin.getHours() === 0 && fin.getMinutes() === 0)) dernier.setDate(dernier.getDate() - 1);
  if (dernier.getTime() <= premier.getTime()) return '';
  const fmt = (d: Date) => d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
  return `${fmt(premier)} → ${fmt(dernier)}`;
};
