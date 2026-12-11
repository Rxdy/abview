import { defineStore } from 'pinia';
import { useCalendarStore } from './calendarStore';
import { useDashboardStore } from './dashboardStore';

interface Notification {
  event: any;
  type: '1h' | '30min' | 'annonce';
  shown: boolean;
}

const UNE_HEURE = 60 * 60 * 1000;
const UNE_DEMI_HEURE = 30 * 60 * 1000;
/** Durée de secours de la modale d'une annonce : elle se ferme normalement dès que la voix est finie (annonce marquée lue). */
const DUREE_ANNONCE_S = 30;

/** Début d'un événement tel que l'écran le connaît (agenda : `start`, planning : `date`). */
const debutDe = (event: any): string => event.start || event.date || '';

/** Un événement « journée entière » (date seule, sans heure) n'a pas d'heure de rappel. */
const sansHeure = (debut: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(debut);

export const useNotificationsStore = defineStore('notifications', {
  state: () => ({
    notifications: [] as Notification[],
    currentNotification: null as Notification | null,
    isModalVisible: false,
    /** Rappels arrivés pendant qu'un autre était affiché : montrés l'un après l'autre. */
    enAttente: [] as Notification[],
  }),
  actions: {
    /**
     * Repère les événements qui commencent dans l'heure et programme leurs rappels (1 h puis 30 min avant).
     * À appeler régulièrement (le tableau de bord le fait chaque minute et à chaque changement d'agenda) : un rappel déjà
     * programmé pour un événement à la même heure n'est jamais programmé deux fois ; un événement déplacé est rappelé à sa nouvelle heure.
     */
    checkUpcomingEvents() {
      const calendarStore = useCalendarStore();
      const now = new Date();
      const oneHourFromNow = new Date(now.getTime() + UNE_HEURE);

      // Les rappels d'événements passés depuis plus d'une heure ne servent plus : la liste ne grossit pas indéfiniment
      this.notifications = this.notifications.filter(
        (n) => new Date(debutDe(n.event)).getTime() > now.getTime() - UNE_HEURE
      );

      // Get events from calendar store
      const events = calendarStore.allEvents.filter(event => {
        const debut = debutDe(event);
        if (!debut || sansHeure(debut)) return false;
        const eventTime = new Date(debut);
        return eventTime > now && eventTime <= oneHourFromNow;
      });

      const dejaProgramme = (event: any, type: '1h' | '30min') =>
        this.notifications.some(
          (n) => n.event.id === event.id && n.type === type && debutDe(n.event) === debutDe(event)
        );

      events.forEach(event => {
        const eventTime = new Date(debutDe(event));
        const timeToEvent = eventTime.getTime() - now.getTime();

        // Schedule 1h reminder
        if (timeToEvent <= UNE_HEURE && timeToEvent > UNE_DEMI_HEURE) {
          if (!dejaProgramme(event, '1h')) {
            this.notifications.push({ event, type: '1h', shown: false });
            setTimeout(() => this.showNotification(event, '1h'), Math.max(0, timeToEvent - UNE_HEURE));
          }
        }

        // Schedule 30min reminder
        if (timeToEvent <= UNE_DEMI_HEURE) {
          if (!dejaProgramme(event, '30min')) {
            this.notifications.push({ event, type: '30min', shown: false });
            setTimeout(() => this.showNotification(event, '30min'), Math.max(0, timeToEvent - UNE_DEMI_HEURE));
          }
        }
      });
    },
    showNotification(event: any, type: '1h' | '30min') {
      const notification: Notification = { event, type, shown: true };
      // Un rappel qui sonne réveille l'écran, comme une personne détectée devant
      useDashboardStore().reveiller();
      // Une modale est déjà ouverte : on garde ce rappel pour après sa fermeture au lieu de l'écraser
      if (this.isModalVisible) {
        this.enAttente.push(notification);
        return;
      }
      this.currentNotification = notification;
      this.isModalVisible = true;
    },
    /**
     * Une annonce vocale est en train d'être dite : l'écran se réveille et la modale passe devant un rappel d'agenda
     * (celui-ci revient après). Le texte est celui que la voix lit ; la modale reste le temps de la voix.
     */
    afficherAnnonce(annonce: { id: string; texte: string }) {
      useDashboardStore().reveiller();
      const notification: Notification = {
        event: { id: `annonce:${annonce.id}`, title: annonce.texte, startTime: '', dureeS: DUREE_ANNONCE_S },
        type: 'annonce',
        shown: true,
      };
      if (this.isModalVisible && this.currentNotification) {
        // Une annonce déjà affichée a fini d'être dite (le lecteur les dit l'une après l'autre) : la nouvelle la remplace,
        // sinon l'écran montrerait le texte d'avant pendant la voix suivante. Un rappel d'agenda, lui, reprend après.
        if (this.currentNotification.type !== 'annonce') this.enAttente.unshift(this.currentNotification);
      }
      this.currentNotification = notification;
      this.isModalVisible = true;
    },
    /** La voix d'une annonce est finie : sa modale se ferme (ou elle quitte la file si elle n'était pas encore affichée). */
    fermerAnnonce(id: string) {
      const identifiant = `annonce:${id}`;
      this.enAttente = this.enAttente.filter((n) => n.event?.id !== identifiant);
      if (this.isModalVisible && this.currentNotification?.event?.id === identifiant) this.closeNotification();
    },
    closeNotification() {
      useDashboardStore().reveiller();
      this.isModalVisible = false;
      this.currentNotification = null;
      const suivante = this.enAttente.shift();
      if (suivante) {
        this.currentNotification = suivante;
        this.isModalVisible = true;
      }
    },
  },
});
