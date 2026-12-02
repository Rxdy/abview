import { defineStore } from 'pinia';
import { calendarService } from '../services/calendarService';
import { fusionnerEvenements, transformCalendarEvents } from '../utils/calendrier/agenda';

export const useCalendarStore = defineStore('calendar', {
  state: () => ({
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
    horsLigne: (state) => Boolean(state.error) && (state.calendarEvents.length > 0),
    // Agenda sans les événements terminés, par ordre de début (le planning y est publié par planning-relay)
    allEvents: (state) => fusionnerEvenements(transformCalendarEvents(state.calendarEvents)),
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
        // L'erreur n'est effacée qu'au retour de la source : pas de clignotement entre deux tentatives
        const [resultat] = await Promise.allSettled([this.fetchCalendarEvents()]);
        this.error = resultat.status === 'rejected' ? ((resultat.reason as Error)?.message ?? String(resultat.reason)) : null;
        const newData = { calendarEvents: this.calendarEvents };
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
