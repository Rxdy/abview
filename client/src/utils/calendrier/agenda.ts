/** Événements de l'agenda Google : mise en forme pour l'écran (heures, titres, postes et poubelles de planning-relay). */
export function transformCalendarEvents(calendarEvents: any[]): any[] {
  return calendarEvents.map(event => {
    const hasTime = event.start?.includes('T') || false;
    const startTime = hasTime ? new Date(event.start).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : null;
    const endTime = hasTime && event.end ? new Date(event.end).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : null;
    
    let eventType = 'default';
    let title = event.summary || 'Événement';
    let shift: string | undefined;
    if (event.summary?.toLowerCase().includes('anniversaire') || event.summary?.toLowerCase().includes('birthday')) {
      eventType = 'birthday';
    }

    // Poste publié par planning-relay (« Charlène — Matin (modifié) ») : le prénom en titre,
    // le poste dans la pastille de la carte
    const poste = event.categorie === 'travail' ? /^(.+?) — (.+?)( \((?:modifié|supprimé)\))?$/.exec(title) : null;
    if (poste) {
      title = poste[1]! + (poste[3] || '');
      shift = poste[2];
    }

    // Poubelle publiée par planning-relay (« Poubelle — Jaune ») : même badge Jaune / Noire qu'avant
    const bac = event.categorie === 'poubelle' ? /\b(jaune|noire)\b/i.exec(title)?.[1]?.toLowerCase() : undefined;
    if (bac) {
      eventType = bac;
      title = 'Poubelle';
    }
    
    return {
      ...event,
      title,
      shift,
      startTime,
      endTime,
      type: eventType,
    };
  });
}

/**
 * Réunit le planning et l'agenda en une liste datée : un événement d'agenda qui double un événement de planning (même titre, même jour,
 * même heure) est écarté ; les événements déjà terminés disparaissent ; le tout est trié par début.
 */
export function fusionnerEvenements(planningEvents: any[], calendarEvents: any[], maintenant: Date = new Date()): any[] {
  // Clés des événements de planning, pour écarter les doublons venus de l'agenda
  const planningEventKeys = new Set<string>();
  planningEvents.forEach((event) => {
    const date = event.date || event.start;
    const time = event.startTime || '';
    planningEventKeys.add(`${event.title}_${date}_${time}`.toLowerCase());
  });

  const filteredCalendarEvents = calendarEvents.filter((event) => {
    const date = event.start || event.date;
    const time = event.startTime || '';
    const key = `${event.title || event.summary}_${date}_${time}`.toLowerCase();
    return !planningEventKeys.has(key);
  });

  const all = [...planningEvents, ...filteredCalendarEvents];

  return all
    .filter((event) => {
      const eventStartStr = event.start || event.date;
      if (!eventStartStr) return false;

      const eventStart = new Date(eventStartStr);
      if (Number.isNaN(eventStart.getTime())) return false;

      let eventEnd = event.end ? new Date(event.end) : new Date(eventStart);
      if (Number.isNaN(eventEnd.getTime())) {
        eventEnd = new Date(eventStart);
      }

      const isAllDay = typeof event.start === 'string' && !event.start.includes('T');
      if (isAllDay && (!event.end || eventEnd.getTime() === eventStart.getTime())) {
        eventEnd = new Date(eventStart);
        eventEnd.setDate(eventEnd.getDate() + 1);
      }

      // Comparaison à l'instant présent, pas seulement à la date : un événement disparaît après son heure de fin, le jour même
      return eventEnd.getTime() > maintenant.getTime();
    })
    .sort((a, b) => new Date(a.start || a.date).getTime() - new Date(b.start || b.date).getTime());
}
