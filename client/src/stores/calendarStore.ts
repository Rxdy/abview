import { defineStore } from 'pinia';
import { calendarService } from '../services/calendarService';

export const useCalendarStore = defineStore('calendar', {
  state: () => ({
    horaires: [] as any[],
    calendarEvents: [] as any[],
    loading: false,
    error: null as string | null,
    lastHash: '' as string,
    lastRefresh: null as Date | null,
    /** Heure du dernier chargement réussi des événements Google : l'âge des données affichées en cas de panne. */
    derniereReussite: null as Date | null,
  }),
  getters: {
    /** Google (ou le serveur) ne répond plus mais des événements sont encore à l'écran : on les garde et on le signale. */
    horsLigne: (state) => Boolean(state.error) && (state.calendarEvents.length > 0 || state.horaires.length > 0),
    allEvents: (state) => {
      // Transform raw horaires data into individual events for each day
      const planningEvents = transformHorairesToEvents(state.horaires);
      const calendarEvents = transformCalendarEvents(state.calendarEvents);
      
      // Create a set of planning event keys to avoid duplicates
      const planningEventKeys = new Set<string>();
      planningEvents.forEach(event => {
        const date = event.date || event.start;
        const time = event.startTime || '';
        const key = `${event.title}_${date}_${time}`.toLowerCase();
        planningEventKeys.add(key);
      });
      
      // Filter out calendar events that duplicate planning events
      const filteredCalendarEvents = calendarEvents.filter(event => {
        const date = event.start || event.date;
        const time = event.startTime || '';
        const key = `${event.title || event.summary}_${date}_${time}`.toLowerCase();
        return !planningEventKeys.has(key);
      });
      
      // Combine and sort by date/time
      const all = [...planningEvents, ...filteredCalendarEvents];
      const now = new Date(); // Get current time including hours/minutes/seconds
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      return all.filter(event => {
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

        // Use current time for comparison, not just today's date
        // This ensures events disappear after their end time on the same day
        return eventEnd.getTime() > now.getTime();
      }).sort((a, b) => new Date(a.start || a.date).getTime() - new Date(b.start || b.date).getTime());
    },
    pastYearEvents: (state) => {
      // Return events from the past year (placeholder - would need actual implementation)
      return [] as any[];
    },
    pastYearStats: (state) => {
      // Return stats for the past year (placeholder - would need actual implementation)
      return {};
    },
  },
  actions: {
    async fetchHoraires() {
      try {
        const data = await calendarService.getHoraires();
        this.horaires = data.horaires;
        // Ne pas mettre à jour lastRefresh pour horaires (pas lié aux APIs externes)
      } catch (error) {
        // On garde les derniers horaires connus : une panne ne doit pas vider l'écran
        console.error('Failed to fetch horaires:', error);
        throw error;
      }
    },
    async fetchCalendarEvents() {
      try {
        const data = await calendarService.getCalendarEvents();
        this.calendarEvents = data.events;
        // Mettre à jour lastRefresh seulement avec le datetime du serveur (APIs Google)
        if (data.lastRefresh) {
          this.lastRefresh = new Date(data.lastRefresh);
        }
        this.derniereReussite = new Date();
      } catch (error) {
        // On garde les derniers événements connus : une panne de Google ne doit pas vider l'écran
        console.error('Failed to fetch calendar events:', error);
        throw error;
      }
    },
    async fetchAll(isRefresh = false) {
      if (!isRefresh) this.loading = true;
      try {
        // Les deux sources sont indépendantes : l'une qui tombe ne doit pas masquer l'autre
        const resultats = await Promise.allSettled([this.fetchHoraires(), this.fetchCalendarEvents()]);
        const echec = resultats.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        // L'erreur n'est effacée qu'au retour des deux sources : pas de clignotement entre deux tentatives
        this.error = echec ? ((echec.reason as Error)?.message ?? String(echec.reason)) : null;
        const newData = { horaires: this.horaires, calendarEvents: this.calendarEvents };
        const newHash = JSON.stringify(newData);
        if (newHash !== this.lastHash) {
          this.lastHash = newHash;
          console.log('Calendar updated');
        } else {
          console.log('Calendar unchanged');
        }
      } catch (error) {
        console.error('Error in fetchAll:', error);
        this.error = (error as Error).message;
      } finally {
        this.loading = false;
      }
    },
    startPolling() {
      // Poll every minute instead of 5 minutes
      setInterval(() => {
        this.fetchAll(true);
      }, 60 * 1000);
    },
  },
});

// Helper functions to transform raw API data into events
function transformHorairesToEvents(horaires: any[]): any[] {
  const events: any[] = [];
  const today = new Date();
  
  // Generate events for the next 8 days
  for (let i = 0; i < 8; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    const dateStr = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    const dayOfWeek = date.getDay();
    const dayName = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][dayOfWeek] as string;
    const weekNumber = getWeekNumber(date);
    
    // Skip Sundays - no work on Sundays
    // if (dayOfWeek === 0) continue;
    
    // Calculate children location
    let childrenLocation = "";
    horaires.forEach((person) => {
      if (person?.type === "garde_alternee" && person?.name === "Lyam & Noah") {
        const isOddWeek = weekNumber % 2 === 1;
        const month = date.getMonth() + 1;
        const day = date.getDate();
        const override = (person.overrides || []).find((o: any) => {
          const start = new Date(date.getFullYear(), o.month_start - 1, o.day_start);
          const end = new Date(date.getFullYear(), o.month_end - 1, o.day_end);
          return date >= start && date <= end;
        });
        if (override) childrenLocation = override.location;
        else childrenLocation = isOddWeek ? person.weeks?.odd : person.weeks?.even;
      }
    });

    horaires.forEach((person) => {
      if (!person) return;
      const isLinkedToGarde = person.linkedTo === "Lyam & Noah";
      const isRugbyEvent = person.name?.includes("Rugby");
      const isWithYou = childrenLocation === "Chez Papa";
      if ((isLinkedToGarde || isRugbyEvent) && !isWithYou) return;

      // Skip work events on Sundays, but allow garde_alternee
      // if (dayOfWeek === 0 && person.type !== "garde_alternee") return;

      // Garde alternée
      if (person.type === "garde_alternee" && person.name === "Lyam & Noah") {
        if (childrenLocation === "Chez Papa") {
          events.push({
            id: `garde-${dateStr}`,
            title: "Lyam & Noah",
            date: dateStr,
            startTime: null,
            endTime: null,
            location: "Chez Papa",
            isPlanning: true,
            categorie: person.categorie || null,
            isAllDay: true,
            noNotification: true,
            type: "garde-alternee",
          });
        }
      }

      // Fixed schedule
      if (person.type === "fixed") {
        const hours = person.schedule?.[dayName];
        hours?.forEach((hour: string) => {
          const [start, end] = hour.split("-");
          let eventTitle = person.name;
          let eventType = isRugbyEvent ? "rugby" : "work";

          // Force Luis and Caroline to be work type (blue)
          if (person.name === "Luis" || person.name === "Caroline") {
            eventType = "work";
          }

          if (person.name === "Echange enfants" && childrenLocation !== "Chez Papa") {
            return;
          }

          if (person.name === "Echange enfants") {
            eventType = "garde-alternee";
          }

          // Special handling for Poubelle
          if (person.name === "Poubelle" && person.rotationType === "alternate" && person.alternating) {
            const weekMod2 = weekNumber % 2;
            const alternatingEntry = person.alternating.find((a: any) => a.weekMod2 === weekMod2);
            const poubelleType = alternatingEntry ? alternatingEntry.type : "Inconnue";
            eventTitle = "Poubelle";
            eventType = poubelleType.toLowerCase();
          }

          // Calculate end date (handle shifts that cross midnight like 21:00-05:00)
          if (!start || !end) return;
          const startParts = start.split(':').map(Number);
          const endParts = end.split(':').map(Number);
          if (startParts.length < 2 || endParts.length < 2) return;
          const startHour = startParts[0]!;
          const endHour = endParts[0]!;
          let endDateStr = dateStr;
          if (endHour < startHour) {
            // Shift crosses midnight, so end time is next day
            const endDate = new Date(date);
            endDate.setDate(endDate.getDate() + 1);
            endDateStr = endDate.getFullYear() + '-' + String(endDate.getMonth() + 1).padStart(2, '0') + '-' + String(endDate.getDate()).padStart(2, '0');
          }

          events.push({
            id: `planning-${person.name}-${dateStr}-${hour}`,
            title: eventTitle,
            date: dateStr,
            start: `${dateStr}T${start}:00`,
            end: `${endDateStr}T${end}:00`,
            time: start,
            startTime: start,
            endTime: end,
            location: person.location || "",
            isPlanning: true,
            categorie: person.categorie || null,
            type: eventType,
          });
        });
      }

      // Shift schedule (Luis, Caroline)
      if (person.type === "shift") {
        // Calculate which week in the cycle
        const cycleLength = person.cycleLength || person.rotation?.length || 1;
        let weekInCycle: number;

        if (person.cycleAnchor) {
          // Anchor-based calculation: anchor defines a reference week/year at a known cycle position
          const anchor = person.cycleAnchor;
          const anchorAbsWeek = anchor.year * 52 + anchor.week;
          const currentAbsWeek = date.getFullYear() * 52 + weekNumber;
          const weeksDiff = currentAbsWeek - anchorAbsWeek;
          weekInCycle = ((anchor.position + weeksDiff) % cycleLength + cycleLength) % cycleLength;
        } else {
          // Legacy offset-based calculation
          const offset = person.offset || 0;
          weekInCycle = (weekNumber + offset) % cycleLength;
        }
        
        // Check for week overrides
        let currentShift = null;
        const weekKey = `${date.getFullYear()}-${weekNumber}`;
        if (person.weekOverrides && person.weekOverrides[weekKey]) {
          currentShift = person.weekOverrides[weekKey];
        } else if (person.rotation && person.rotation[weekInCycle]) {
          currentShift = person.rotation[weekInCycle];
        }
        
        if (currentShift) {
          // Check for day-specific exceptions
          const dayExceptions = (currentShift.exceptions as any)?.[dayName] || currentShift.hours;
          
          dayExceptions?.forEach((hour: string) => {
            const [start, end] = hour.split("-");
            let eventTitle = person.name;
            let eventType = "work"; // Force blue for Luis and Caroline
            
            // Calculate end date (handle shifts that cross midnight like 21:00-05:00)
            if (!start || !end) return;
            const startParts = start.split(':').map(Number);
            const endParts = end.split(':').map(Number);
            if (startParts.length < 2 || endParts.length < 2) return;
            const startHour = startParts[0]!;
            const endHour = endParts[0]!;
            let endDateStr = dateStr;
            if (endHour < startHour) {
              // Shift crosses midnight, so end time is next day
              const endDate = new Date(date);
              endDate.setDate(endDate.getDate() + 1);
              endDateStr = endDate.getFullYear() + '-' + String(endDate.getMonth() + 1).padStart(2, '0') + '-' + String(endDate.getDate()).padStart(2, '0');
            }
            
            events.push({
              id: `shift-${person.name}-${dateStr}-${hour}`,
              title: eventTitle,
              date: dateStr,
              start: `${dateStr}T${start}:00`,
              end: `${endDateStr}T${end}:00`,
              time: start,
              startTime: start,
              endTime: end,
              location: person.location || "",
              isPlanning: true,
              categorie: person.categorie || null,
              type: eventType,
            });
          });
        }
      }

      // All-day events
      if (person.type === "allday") {
        const shouldShow = person.days?.includes(dayName);
        if (shouldShow) {
          let eventTitle = person.name;
          let eventType = person.colorType || "work";

          if (person.rotationType === "alternate" && person.alternating) {
            const weekMod2 = weekNumber % 2;
            const alternatingEntry = person.alternating.find((a: any) => a.weekMod2 === weekMod2);
            if (alternatingEntry) {
              eventTitle = person.name;
              eventType = alternatingEntry.type.toLowerCase();
            }
          }

          events.push({
            id: `allday-${person.name}-${dateStr}`,
            title: eventTitle,
            date: dateStr,
            startTime: null,
            endTime: null,
            location: person.location || "",
            isPlanning: true,
            categorie: person.categorie || null,
            isAllDay: true,
            type: eventType,
            description: person.description || "",
          });
        }
      }
    });
  }

  return events;
}

function transformCalendarEvents(calendarEvents: any[]): any[] {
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

function getWeekNumber(date: Date): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}