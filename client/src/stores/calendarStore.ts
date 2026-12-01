import { defineStore } from 'pinia';
import { calendarService } from '../services/calendarService';
import { transformHorairesToEvents } from '../utils/calendrier/horaires';
import { fusionnerEvenements, transformCalendarEvents } from '../utils/calendrier/agenda';

export const useCalendarStore = defineStore('calendar', {
  state: () => ({
    horaires: [] as any[],
    calendarEvents: [] as any[],
    loading: false,
    error: null as string | null,
    lastHash: '' as string,
    lastRefresh: null as Date | null,
  }),
  getters: {
    // Planning de travail et agenda réunis, sans doublons, sans les événements terminés, par ordre de début
    allEvents: (state) =>
      fusionnerEvenements(transformHorairesToEvents(state.horaires), transformCalendarEvents(state.calendarEvents)),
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
        console.error('Failed to fetch horaires:', error);
        this.horaires = [];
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
      } catch (error) {
        console.error('Failed to fetch calendar events:', error);
        this.calendarEvents = [];
      }
    },
    async fetchAll(isRefresh = false) {
      if (!isRefresh) this.loading = true;
      this.error = null;
      try {
        await Promise.all([this.fetchHoraires(), this.fetchCalendarEvents()]);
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
