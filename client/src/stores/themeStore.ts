import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

export const useThemeStore = defineStore('theme', () => {
  const isDark = ref(false); // Start in light theme
  const sunTimes = ref({ sunrise: '07:00', sunset: '17:30' }); // Default for winter

  const toggleTheme = () => {
    isDark.value = !isDark.value;
  };

  const setTheme = (dark: boolean) => {
    isDark.value = dark;
  };

  const updateSunTimes = (times: { sunrise: string; sunset: string }) => {
    sunTimes.value = times;
  };

  const updateThemeBasedOnTime = () => {
    const now = new Date();
    const currentTimeInMinutes = now.getHours() * 60 + now.getMinutes();

    const sunriseParts = sunTimes.value.sunrise.split(':').map(Number);
    const sunsetParts = sunTimes.value.sunset.split(':').map(Number);
    
    // Number.isFinite (et pas ||) : 0 est une valeur valide pour heures/minutes
    const sunriseHour = Number.isFinite(sunriseParts[0]) ? sunriseParts[0]! : 7;
    const sunriseMinute = Number.isFinite(sunriseParts[1]) ? sunriseParts[1]! : 0;
    const sunsetHour = Number.isFinite(sunsetParts[0]) ? sunsetParts[0]! : 17;
    const sunsetMinute = Number.isFinite(sunsetParts[1]) ? sunsetParts[1]! : 30;
    
    const sunriseTimeInMinutes = sunriseHour * 60 + sunriseMinute;
    const sunsetTimeInMinutes = sunsetHour * 60 + sunsetMinute;

    // If current time is between sunrise and sunset, it's day time
    const isDayTime = currentTimeInMinutes >= sunriseTimeInMinutes && currentTimeInMinutes < sunsetTimeInMinutes;
    const newIsDark = !isDayTime;
    
    isDark.value = newIsDark;
  };

  /** Heures du soleil d'après la météo (« HH:MM:SS » ou « HH:MM ») : le thème suit le lever et le coucher réels, module météo affiché ou non. */
  const appliquerHeuresDuSoleil = (current?: { sunrise?: string; sunset?: string } | null) => {
    if (!current?.sunrise || !current?.sunset) return;
    const hhmm = (heure: string) => heure.split(':').slice(0, 2).join(':');
    updateSunTimes({ sunrise: hhmm(current.sunrise), sunset: hhmm(current.sunset) });
    updateThemeBasedOnTime();
  };

  // Le thème est recalculé chaque minute : il bascule à l'heure du lever et du coucher, sans attendre une mise à jour de la météo
  let minuteur: ReturnType<typeof setInterval> | null = null;
  const startAutoThemeUpdate = () => {
    updateThemeBasedOnTime();
    if (minuteur) clearInterval(minuteur);
    minuteur = setInterval(updateThemeBasedOnTime, 60 * 1000);
  };
  const stopAutoThemeUpdate = () => {
    if (minuteur) clearInterval(minuteur);
    minuteur = null;
  };

  // Manual test function
  const testThemeSwitch = () => {

    updateThemeBasedOnTime();
  };

  return {
    isDark,
    sunTimes,
    toggleTheme,
    setTheme,
    updateSunTimes,
    updateThemeBasedOnTime,
    appliquerHeuresDuSoleil,
    startAutoThemeUpdate,
    stopAutoThemeUpdate,
    testThemeSwitch,
  };
});