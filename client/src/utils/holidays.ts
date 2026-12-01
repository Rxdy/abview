/**
 * Utilitaires pour calculer les dates des fêtes religieuses et jours fériés
 */

export interface HolidayEvent {
  name: string
  date: Date
  type: 'religious' | 'national' | 'seasonal'
  category: string
}

/**
 * Calcule la date de Pâques pour une année donnée
 * Utilise l'algorithme de Gauss pour le calcul précis
 */
export function calculateEasterDate(year: number): Date {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1

  return new Date(year, month - 1, day)
}

/** Un Ramadan : premier et dernier jour du neuvième mois du calendrier hégirien. */
export interface Ramadan {
  start: Date
  end: Date
}

const MOIS_RAMADAN = 9
const hegire = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', day: 'numeric' })
const ramadansParAnnee = new Map<number, Ramadan[]>()

/** Mois du calendrier hégirien (1 à 12) d'un jour grégorien, d'après le calendrier Umm al-Qura de `Intl`. */
function moisHegirien(date: Date): number {
  return Number(hegire.formatToParts(date).find(p => p.type === 'month')!.value)
}

/**
 * Les Ramadans qui touchent une année grégorienne, du plus tôt au plus tard. Le calendrier hégirien est plus court que
 * le nôtre de 11 jours : un Ramadan peut commencer en décembre et finir en janvier, et une année en compte parfois deux (2030).
 * Calcul par le calendrier Umm al-Qura de `Intl` (sans bibliothèque) ; la France se règle sur l'observation de la lune,
 * qui peut décaler les dates d'un jour.
 */
export function calculateRamadans(year: number): Ramadan[] {
  const connus = ramadansParAnnee.get(year)
  if (connus) return connus

  const ramadans: Ramadan[] = []
  let debut: Date | null = null
  // du 1er décembre précédent au 31 janvier suivant : de quoi attraper un Ramadan à cheval sur deux années
  const jour = new Date(year - 1, 11, 1)
  const limite = new Date(year + 1, 1, 1)
  for (; jour < limite; jour.setDate(jour.getDate() + 1)) {
    const enRamadan = moisHegirien(jour) === MOIS_RAMADAN
    if (enRamadan && !debut) debut = new Date(jour)
    if (!enRamadan && debut) {
      const fin = new Date(jour)
      fin.setDate(fin.getDate() - 1)
      ramadans.push({ start: debut, end: fin })
      debut = null
    }
  }

  const delAnnee = ramadans.filter(r => r.start.getFullYear() === year || r.end.getFullYear() === year)
  ramadansParAnnee.set(year, delAnnee)
  return delAnnee
}

/**
 * Premier Ramadan commençant dans l'année grégorienne : début et fin.
 */
export function calculateRamadanDates(year: number): Ramadan {
  return calculateRamadans(year).find(r => r.start.getFullYear() === year)!
}

/**
 * Calcule le début du Ramadan pour une année donnée (rétrocompatibilité)
 */
export function calculateRamadanStart(year: number): Date {
  return calculateRamadanDates(year).start;
}

/**
 * Calcule le Carême (40 jours avant Pâques)
 */
export function calculateLentStart(year: number): Date {
  const easter = calculateEasterDate(year)
  const lentStart = new Date(easter)
  lentStart.setDate(easter.getDate() - 46) // 46 jours avant Pâques (40 jours + 6 dimanches)
  return lentStart
}

/**
 * Génère tous les jours fériés français pour une année
 */
export function getFrenchHolidays(year: number): HolidayEvent[] {
  const holidays: HolidayEvent[] = []

  // Jours fériés fixes
  holidays.push(
    { name: 'Jour de l\'An', date: new Date(year, 0, 1), type: 'national', category: 'newyear' },
    { name: 'Fête du Travail', date: new Date(year, 4, 1), type: 'national', category: 'labor' },
    { name: 'Victoire 1945', date: new Date(year, 4, 8), type: 'national', category: 'victory' },
    { name: 'Fête Nationale', date: new Date(year, 6, 14), type: 'national', category: 'bastille' },
    { name: 'Assomption', date: new Date(year, 7, 15), type: 'religious', category: 'catholic' },
    { name: 'Toussaint', date: new Date(year, 10, 1), type: 'religious', category: 'catholic' },
    { name: 'Armistice 1918', date: new Date(year, 10, 11), type: 'national', category: 'armistice' },
    { name: 'Noël', date: new Date(year, 11, 25), type: 'religious', category: 'christmas' },
    { name: 'Halloween', date: new Date(year, 9, 31), type: 'seasonal', category: 'halloween' }
  )

  // Pâques et jours associés
  const easter = calculateEasterDate(year)
  holidays.push(
    { name: 'Pâques', date: easter, type: 'religious', category: 'easter' }
  )

  // Lundi de Pâques (le lendemain)
  const easterMonday = new Date(easter)
  easterMonday.setDate(easter.getDate() + 1)
  holidays.push(
    { name: 'Lundi de Pâques', date: easterMonday, type: 'religious', category: 'easter' }
  )

  // Ascension (39 jours après Pâques)
  const ascension = new Date(easter)
  ascension.setDate(easter.getDate() + 39)
  holidays.push(
    { name: 'Ascension', date: ascension, type: 'religious', category: 'catholic' }
  )

  // Pentecôte (dimanche, 49 jours après Pâques) et son lundi férié (50 jours après)
  const pentecost = new Date(easter)
  pentecost.setDate(easter.getDate() + 49)
  const pentecostMonday = new Date(easter)
  pentecostMonday.setDate(easter.getDate() + 50)
  holidays.push(
    { name: 'Pentecôte', date: pentecost, type: 'religious', category: 'pentecote' },
    { name: 'Lundi de Pentecôte', date: pentecostMonday, type: 'religious', category: 'pentecote' }
  )

  // Mardi gras (47 jours avant Pâques, veille du mercredi des Cendres)
  const mardiGras = new Date(easter)
  mardiGras.setDate(easter.getDate() - 47)
  holidays.push({ name: 'Mardi gras', date: mardiGras, type: 'seasonal', category: 'mardigras' })

  // Saint-Valentin
  holidays.push({ name: 'Saint-Valentin', date: new Date(year, 1, 14), type: 'seasonal', category: 'valentin' })

  // Fête des mères : dernier dimanche de mai, repoussée au premier dimanche de juin si elle tombe le jour de la Pentecôte
  const fetesDesMeres = new Date(year, 4, 31)
  fetesDesMeres.setDate(31 - fetesDesMeres.getDay())
  if (fetesDesMeres.getTime() === pentecost.getTime()) fetesDesMeres.setDate(fetesDesMeres.getDate() + 7)
  holidays.push({ name: 'Fête des mères', date: fetesDesMeres, type: 'seasonal', category: 'fetemeres' })

  // Ramadan : un par an le plus souvent, deux certaines années, ou à cheval sur deux années
  for (const ramadan of calculateRamadans(year)) {
    if (ramadan.start.getFullYear() === year) {
      holidays.push({ name: 'Début du Ramadan', date: ramadan.start, type: 'religious', category: 'ramadan' })
    }
    if (ramadan.end.getFullYear() === year) {
      holidays.push({ name: 'Fin du Ramadan', date: ramadan.end, type: 'religious', category: 'ramadan' })
    }
  }

  // Carême (40 jours avant Pâques)
  const lentStart = calculateLentStart(year)
  holidays.push({
    name: 'Début du Carême',
    date: lentStart,
    type: 'religious',
    category: 'lent'
  })

  return holidays
}

/**
 * Vérifie si une date est un jour férié
 */
export function isHoliday(date: Date, year: number = date.getFullYear()): HolidayEvent | null {
  const holidays = getFrenchHolidays(year)
  return holidays.find(holiday =>
    holiday.date.getDate() === date.getDate() &&
    holiday.date.getMonth() === date.getMonth()
  ) || null
}

/**
 * Obtient tous les événements spéciaux pour une année
 */
export function getAllSpecialEvents(year: number): HolidayEvent[] {
  return getFrenchHolidays(year)
}