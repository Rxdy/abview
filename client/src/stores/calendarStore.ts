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
    /** Heure du dernier chargement réussi des événements Google : l'âge des données affichées en cas de panne. */
    derniereReussite: null as Date | null,
  }),
  getters: {
    /** Google (ou le serveur) ne répond plus mais des événements sont encore à l'écran : on les garde et on le signale. */
    horsLigne: (state) => Boolean(state.error) && (state.calendarEvents.length > 0 || state.horaires.length > 0),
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
