import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useTasksStore } from './tasksStore';
import { useWeatherStore } from './weatherStore';
import { useCalendarStore } from './calendarStore';
import { rechargerSiNouvelleVersion } from '../utils/nouvelleVersion';

/**
 * Horloge unique de l'actualisation de l'écran.
 *
 * Un cycle dure une minute : la barre se remplit, puis les trois sources
 * (tâches, météo, calendrier) sont rechargées ensemble. À la fin du rechargement,
 * « dernière à » prend l'heure de fin et un nouveau cycle commence.
 * Aucun autre minuteur ne recharge les données ni ne remet la barre à zéro.
 * Après chaque rechargement, la page se recharge elle-même si une nouvelle version
 * de l'app a été déployée.
 */
/**
 * Durée d'un cycle d'actualisation. Avec le cache serveur (30 s agenda, 60 s tâches), un ajout fait dans
 * Google apparaît à l'écran en 1 minute au plus (avant : jusqu'à 6 minutes).
 */
export const DUREE_CYCLE_MS = 30 * 1000;
/** Plafond de l'attente entre deux tentatives quand le serveur ne répond pas. */
export const DUREE_CYCLE_MAX_MS = 5 * 60 * 1000;

/**
 * Durée du cycle après `echecs` échecs de suite : 30 s au premier échec (comme avant), puis 1 min, 2 min, 4 min,
 * plafonnée à 5 min. Un rechargement réussi remet 30 s. Évite de marteler un serveur qui est tombé.
 */
export function dureeCycleApresEchecs(echecs: number): number {
  return Math.min(DUREE_CYCLE_MS * 2 ** Math.max(0, echecs - 1), DUREE_CYCLE_MAX_MS);
}

export const useProgressStore = defineStore('progress', () => {
  // Échecs de rechargement consécutifs : allongent le cycle (voir dureeCycleApresEchecs)
  const echecsConsecutifs = ref(0);
  const dureeCycle = computed(() => dureeCycleApresEchecs(echecsConsecutifs.value));
  const progress = ref(0);
  const startTime = ref(Date.now());
  const currentTime = ref(Date.now());
  // Heure de fin du dernier rechargement réussi (null : pas encore eu lieu)
  const derniereActualisation = ref<Date | null>(null);
  // Le dernier rechargement a échoué sur au moins une source
  const enEchec = ref(false);
  const enCours = ref(false);
  let interval: ReturnType<typeof setInterval> | null = null;

  const timeRemaining = computed(() => {
    const elapsed = currentTime.value - startTime.value;
    return Math.max(0, dureeCycle.value - elapsed);
  });

  const nouveauCycle = () => {
    startTime.value = Date.now();
    currentTime.value = startTime.value;
    progress.value = 0;
  };

  const actualiser = async () => {
    if (enCours.value) return;
    enCours.value = true;
    progress.value = 100;

    const tasksStore = useTasksStore();
    const weatherStore = useWeatherStore();
    const calendarStore = useCalendarStore();

    try {
      await Promise.all([
        tasksStore.fetchTasks(true),
        weatherStore.fetchWeather(true),
        calendarStore.fetchAll(true),
      ]);
      // Les stores gardent leur erreur au lieu de la lever
      enEchec.value = Boolean(tasksStore.error || weatherStore.error || calendarStore.error);
    } catch (error) {
      console.warn('Erreur lors du rafraîchissement:', error);
      enEchec.value = true;
    } finally {
      if (!enEchec.value) derniereActualisation.value = new Date();
      echecsConsecutifs.value = enEchec.value ? echecsConsecutifs.value + 1 : 0;
      enCours.value = false;
      nouveauCycle();
    }
    // Une nouvelle version en ligne : la page se recharge (le kiosque ne le ferait jamais seul)
    await rechargerSiNouvelleVersion();
  };

  const tic = () => {
    currentTime.value = Date.now();
    if (enCours.value) return; // la barre reste pleine pendant le rechargement
    const elapsed = currentTime.value - startTime.value;
    progress.value = Math.min((elapsed / dureeCycle.value) * 100, 100);
    if (elapsed >= dureeCycle.value) void actualiser();
  };

  const startProgress = async () => {
    if (interval) return; // déjà démarré
    nouveauCycle();
    interval = setInterval(tic, 100);
    // Premier rechargement tout de suite : « dernière à » est connue dès l'ouverture
    await actualiser();
  };

  const stopProgress = () => {
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
  };

  const resetProgress = () => {
    nouveauCycle();
  };

  return {
    progress,
    timeRemaining,
    derniereActualisation,
    enEchec,
    echecsConsecutifs,
    dureeCycle,
    enCours,
    startProgress,
    stopProgress,
    resetProgress,
    actualiser,
  };
});
