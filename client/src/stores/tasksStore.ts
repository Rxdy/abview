import { defineStore } from 'pinia';
import { tasksService } from '../services/tasksService';

export const useTasksStore = defineStore('tasks', {
  state: () => ({
    tasks: [] as any[],
    loading: false,
    error: null as string | null,
    lastHash: '' as string,
    lastRefresh: null as Date | null,
    /** Heure du dernier chargement réussi : sert à dire depuis quand les tâches affichées sont périmées. */
    derniereReussite: null as Date | null,
    /** Message du dernier cochage refusé (réseau coupé) ; effacé au prochain cochage réussi. */
    erreurCochage: null as string | null,
  }),
  getters: {
    /** Le serveur ne répond plus mais des tâches sont encore à l'écran : on les garde et on le signale. */
    horsLigne: (state) => Boolean(state.error) && state.tasks.length > 0,
    tasksData: (state) => {
      // Return processed tasks data for annual recap (placeholder - would need actual implementation)
      return {};
    },
  },
  actions: {
    async fetchTasks(isRefresh = false) {
      if (!isRefresh) this.loading = true;
      // L'erreur n'est pas effacée avant la réponse : l'indicateur « hors ligne » ne clignote pas
      // à chaque nouvelle tentative, il disparaît seulement au retour du réseau.
      try {
        const result = await tasksService.getTasks();
        const newHash = JSON.stringify(result.tasks);
        if (newHash !== this.lastHash) {
          this.tasks = result.tasks;
          this.lastHash = newHash;
          console.log('Tasks updated');
        } else {
          console.log('Tasks unchanged');
        }
        // Toujours mettre à jour lastRefresh avec le datetime du serveur (APIs Google)
        if (result.lastRefresh) {
          this.lastRefresh = new Date(result.lastRefresh);
        }
        this.error = null;
        this.derniereReussite = new Date();
      } catch (error) {
        this.error = (error as Error).message;
      } finally {
        this.loading = false;
      }
    },

    async updateTask(taskId: string, status: string) {
      try {
        await tasksService.updateTask(taskId, status);
        this.erreurCochage = null;
        // Forcer un refresh immédiat après la mise à jour
        await this.fetchTasks(true);
      } catch (error) {
        console.error('Error updating task:', error);
        // Refusé, pas mis en attente : une écriture différée risquerait d'écraser une modification faite
        // entre-temps dans Google Tasks. La tâche reste telle quelle à l'écran.
        this.erreurCochage = 'Tâche non mise à jour : pas de connexion au serveur.';
        throw error;
      }
    },

    startPolling() {
      // Poll every minute instead of 5 minutes
      setInterval(() => {
        this.fetchTasks(true);
      }, 60 * 1000);
    },
  },
});