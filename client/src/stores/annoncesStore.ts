import { defineStore } from 'pinia';
import { apiService } from '../services/apiService';
import { useNotificationsStore } from './notificationsStore';

interface AnnonceAffichee {
  id: string;
  texte: string;
  priorite: 'normale' | 'haute';
  diteLe: string;
}

/**
 * Annonces vocales à l'écran. Le lecteur du Pi prévient le serveur quand la voix va commencer ; l'écran, qui relit
 * `/annonces/affichage` toutes les 3 s, réveille alors la veille et montre la modale (voir notificationsStore.afficherAnnonce).
 * Le serveur ne rend que ce qui est en train d'être dit (moins d'une minute), sans clé ni historique.
 */
export const useAnnoncesStore = defineStore('annonces', {
  state: () => ({
    /** Annonces déjà montrées, pour ne pas rouvrir la modale à chaque relecture. */
    vues: new Set<string>(),
  }),
  actions: {
    async charger() {
      let annonces: AnnonceAffichee[];
      try {
        const reponse = await apiService.get('/annonces/affichage');
        annonces = Array.isArray(reponse?.annonces) ? reponse.annonces : [];
      } catch {
        return; // serveur injoignable : on réessaie au prochain tour
      }
      const notifications = useNotificationsStore();
      const presentes = new Set(annonces.map((a) => a.id));
      for (const annonce of annonces) {
        if (this.vues.has(annonce.id)) continue;
        this.vues.add(annonce.id);
        notifications.afficherAnnonce(annonce);
      }
      // Une annonce qui n'est plus rendue par le serveur n'a plus à être retenue : la mémoire ne grossit pas
      for (const id of [...this.vues]) {
        if (presentes.has(id)) continue;
        this.vues.delete(id);
        // La voix est finie (le serveur ne la rend plus) : la modale se ferme au lieu d'attendre la fin de sa durée de secours
        notifications.fermerAnnonce(id);
      }
    },

    /** Relit les annonces toutes les 3 s ; rend la fonction qui arrête la relecture. */
    suivre(intervalleMs = 3000) {
      void this.charger();
      const minuteur = setInterval(() => void this.charger(), intervalleMs);
      return () => clearInterval(minuteur);
    },
  },
});
