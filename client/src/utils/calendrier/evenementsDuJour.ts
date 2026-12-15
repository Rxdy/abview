import { plageDates } from './plageDates'
import { getAllSpecialEvents } from '../holidays';
import { categorieEvenement, imageEvenement, titreAffiche, ETIQUETTES } from '../categories';

/** « AAAA-MM-JJ » d'une date, en heure locale. */
export const formatDateLocale = (d: Date): string =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/**
 * Date d'un champ d'événement : objet Google `{ dateTime }`, date-heure ISO, ou « AAAA-MM-JJ » (journée entière : minuit local).
 * Rend null pour une valeur absente ou une date-seule illisible.
 */
export function dateDepuis(valeur: any): Date | null {
  if (!valeur) return null;
  if (typeof valeur === 'object' && valeur.dateTime) return new Date(valeur.dateTime);
  if (typeof valeur === 'string' && !valeur.includes('T')) {
    const [annee, mois, jour] = valeur.split('-').map((p) => (p ? Number(p) : NaN));
    if (Number.isNaN(annee) || Number.isNaN(mois) || Number.isNaN(jour)) return null;
    return new Date(annee!, mois! - 1, jour, 0, 0, 0, 0);
  }
  return new Date(valeur);
}

/** Même lecture, sans cas particulier pour la date seule (utilisée pour les heures affichées). */
function dateSimple(valeur: any): Date | null {
  if (!valeur) return null;
  if (typeof valeur === 'object' && valeur.dateTime) return new Date(valeur.dateTime);
  return new Date(valeur);
}

/** Cet événement est-il à afficher ce jour-là ? (`maintenant` : un événement du jour déjà terminé disparaît.) */
export function evenementConcerneLeJour(event: any, date: Date, maintenant: Date = new Date()): boolean {
  const debutDuJour = new Date(date);
  debutDuJour.setHours(0, 0, 0, 0);
  const finDuJour = new Date(date);
  finDuJour.setHours(23, 59, 59, 999);
  const dateStr = formatDateLocale(date);

  // Événement avec date-heure (agenda, ou planning avec horaires comme « 21:00-05:00 »)
  if (event.start && typeof event.start === 'string' && event.start.includes('T')) {
    const debut = dateDepuis(event.start);
    let fin = event.end ? dateDepuis(event.end) : null;
    if (!debut || Number.isNaN(debut.getTime())) return false;
    if (!fin || Number.isNaN(fin.getTime())) fin = new Date(debut);

    // Un poste de planning (21:00-05:00) ne s'affiche que le jour de son début
    if (event.date && event.isPlanning) return event.date === dateStr;

    // Postes de nuit venus de l'agenda (ex. 22:45-07:00) : moins de 24 h et fin le lendemain. Comme les plannings, ils ne
    // s'affichent que le jour de leur début.
    const finLeLendemain = fin.toDateString() !== debut.toDateString();
    if (finLeLendemain && fin.getTime() - debut.getTime() < 24 * 60 * 60 * 1000) {
      return debut >= debutDuJour && debut < finDuJour;
    }

    // Les autres événements s'étalent de leur début à leur fin : présents si la période recoupe ce jour
    return debut < finDuJour && fin > debutDuJour;
  }

  // Événement d'agenda sans heure (peut couvrir plusieurs jours)
  if (event.start && !event.date) {
    const debut = dateDepuis(event.start);
    let fin = event.end ? dateDepuis(event.end) : null;
    if (!debut || Number.isNaN(debut.getTime())) return false;
    if (!fin || Number.isNaN(fin.getTime())) fin = new Date(debut);

    // Journée entière sans fin (ou fin = début) : un seul jour
    if (typeof event.start === 'string' && !event.start.includes('T') && (!event.end || fin.getTime() === debut.getTime())) {
      fin = new Date(debut);
      fin.setDate(fin.getDate() + 1);
    }
    return debut < finDuJour && fin > debutDuJour;
  }

  // Événement de planning (champ `date` seul)
  if (event.date && (!event.start || !event.start.includes('T'))) {
    if (event.date !== dateStr) return false;

    // Un événement du jour dont l'heure de fin est passée n'est plus affiché (seulement aujourd'hui, pas les jours à venir)
    if (event.endTime && event.date === formatDateLocale(maintenant)) {
      const [heureFin, minuteFin] = event.endTime.split(':').map(Number);
      const minutesActuelles = maintenant.getHours() * 60 + maintenant.getMinutes();
      if (minutesActuelles > heureFin * 60 + minuteFin) return false;
    }
    return true;
  }

  // Sans date : événement quotidien, affiché tous les jours
  return true;
}

const estAnniversaire = (titre: string): boolean => {
  const t = titre.toLowerCase();
  return t.includes('anniversaire') || t.includes('birthday');
};

/**
 * Âge atteint le jour affiché, si l'année de naissance est écrite dans le titre ou la description
 * de l'événement Google (« né en 1986 », « naissance : 1986 », « (1986) »). Sans année lisible,
 * ou si l'âge serait invraisemblable, rend null : la carte reste comme avant, sans âge inventé.
 * L'année de début d'un événement récurrent n'est pas utilisée : Google renvoie chaque occurrence
 * séparément (singleEvents), donc `start` est la date de l'occurrence, pas celle de la naissance.
 */
export function ageAnniversaire(event: any, dateStr: string): number | null {
  const texte = `${event.title || event.summary || ''} ${event.description || ''}`;
  const trouve = texte.match(/n[ée]e?\s+en\s+(\d{4})/i)
    || texte.match(/naissance\s*[:\-]?\s*(?:(?:le\s+)?\d{1,2}[\/\-.]\d{1,2}[\/\-.])?(\d{4})/i)
    || texte.match(/\((\d{4})\)/);
  if (!trouve) return null;
  const anneeNaissance = Number(trouve[1]);
  const anneeFete = Number(dateStr.slice(0, 4));
  const age = anneeFete - anneeNaissance;
  return age > 0 && age <= 130 ? age : null;
}

/** Titre, type et heures tels qu'affichés ce jour-là (un événement multi-jours n'affiche ses heures que le jour de son début). */
export function transformerPourLeJour(event: any, dateStr: string): any {
  let title = event.title || event.summary || 'Événement';

  const debut = event.start ? dateSimple(event.start) : null;
  const fin = event.end ? dateSimple(event.end) : null;
  const plusieursJoursAvecHeures =
    debut && fin && debut.getTime() < fin.getTime() && !!event.startTime && !!event.endTime && formatDateLocale(debut) !== formatDateLocale(fin);
  const jourDuDebut = debut ? formatDateLocale(debut) : null;
  const pasLeJourDuDebut = plusieursJoursAvecHeures && jourDuDebut && jourDuDebut !== dateStr;
  const startTime = pasLeJourDuDebut ? '' : event.startTime || '';
  const endTime = pasLeJourDuDebut ? '' : event.endTime || '';

  // Anniversaire : on ne garde que le prénom (« Anniversaire de Julie » → « Julie »)
  const brut = event.title || event.summary || '';
  if (estAnniversaire(brut)) {
    const prenom = brut.match(/(?:anniversaire de|birthday of)\s+(.+)/i) || brut.match(/anniversaire\s+(.+)/i) || brut.match(/(.+)'s birthday/i);
    // Le prénom seul, sans l'année de naissance éventuelle (« Luis (1986) » → « Luis »)
    if (prenom) title = prenom[1].replace(/\s*\(\d{4}\)\s*$/, '').trim();
  }

  // Type : anniversaire d'après le titre, sinon celui de l'événement
  const type = estAnniversaire(event.summary || event.title || '') ? 'birthday' : event.type || 'default';

  return { ...event, title, startTime, endTime, dateRange: event.dateRange || plageDates(event), type, location: event.location, ageAnniversaire: type === 'birthday' ? ageAnniversaire(event, dateStr) : null };
};

/** Événements sans heure d'abord, puis par heure de début. */
export function trierParHeure(events: any[]): any[] {
  return events.sort((a, b) => {
    const aHeure = !!a.startTime;
    const bHeure = !!b.startTime;
    if (!aHeure && bHeure) return -1;
    if (aHeure && !bHeure) return 1;
    if (aHeure && bHeure) {
      const aT = a.startTime.split(':').map(Number);
      const bT = b.startTime.split(':').map(Number);
      return aT[0] * 60 + aT[1] - (bT[0] * 60 + bT[1]);
    }
    return 0;
  });
}

/**
 * Fêtes et jours fériés de ce jour. L'année est celle du jour affiché (et non l'année en cours) : sur les huit jours d'une semaine
 * qui enjambe le 31 décembre, le 1er janvier de l'année suivante est bien affiché.
 */
export function fetesDuJour(date: Date): any[] {
  const dateStr = formatDateLocale(date);
  return getAllSpecialEvents(date.getFullYear())
    .filter((fete) => formatDateLocale(new Date(fete.date)) === dateStr)
    .map((fete) => ({
      id: `holiday-${fete.name.toLowerCase().replace(/\s+/g, '-')}`,
      title: fete.name,
      summary: fete.name,
      type: fete.category,
      startTime: '',
      endTime: '',
      dateRange: '',
      start: fete.date,
      end: fete.date,
      // Date du jour de la fête en heure locale (toISOString la décalait d'un jour en France, minuit local étant la veille en UTC)
      date: formatDateLocale(fete.date),
    }));
}

/** Cartes d'un jour : événements du jour (transformés, triés) puis fêtes, chacun avec sa catégorie, son étiquette et son image. */
export function composerJournee(
  events: any[],
  date: Date,
  options: { categories: any; estSombre: boolean; maintenant?: Date },
): any[] {
  const dateStr = formatDateLocale(date);
  const duJour = events.filter((event) => evenementConcerneLeJour(event, date, options.maintenant));
  const tries = trierParHeure(duJour.map((event) => transformerPourLeJour(event, dateStr)));

  return [...tries, ...fetesDuJour(date)].map((event) => {
    const categorie = categorieEvenement(
      { type: event.type, titre: event.summary || event.title, categorie: event.categorie, couleur: event.couleur },
      options.categories,
    );
    const title = titreAffiche(event.title, categorie, options.categories);
    return {
      ...event,
      title,
      categorie,
      // Pas d'étiquette qui répète le titre (« Poubelle » / POUBELLE)
      etiquette: ETIQUETTES[categorie].toLowerCase() === String(title || '').trim().toLowerCase() ? '' : ETIQUETTES[categorie],
      image: imageEvenement(event.type, options.estSombre),
    };
  });
}
