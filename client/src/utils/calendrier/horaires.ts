/**
 * Planning de travail et de garde : transforme les horaires bruts du serveur (/horaires) en événements pour les huit prochains jours.
 * Les règles par personne (alternance des semaines, jours travaillés, garde alternée) viennent des données.
 */
export function transformHorairesToEvents(horaires: any[]): any[] {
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

function getWeekNumber(date: Date): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}
