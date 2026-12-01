<template>
  <div class="weather" :class="`weather--${variante ?? 'standard'}`">
    <!-- Loading State -->
    <div v-if="weatherStore.loading" class="skeleton">
      <div class="skeleton-current">
        <div class="skeleton-icon"></div>
        <div class="skeleton-temp"></div>
        <div class="skeleton-time"></div>
        <div class="skeleton-sun">
          <div class="skeleton-sun-item"></div>
          <div class="skeleton-sun-item"></div>
        </div>
      </div>
      <div class="skeleton-details">
        <div class="skeleton-line"></div>
        <div class="skeleton-line"></div>
        <div class="skeleton-line"></div>
        <div class="skeleton-line"></div>
      </div>
      <div class="skeleton-forecast">
        <div v-for="i in 5" :key="i" class="skeleton-forecast-day">
          <div class="skeleton-forecast-icon"></div>
          <div class="skeleton-forecast-text"></div>
          <div class="skeleton-forecast-text"></div>
          <div class="skeleton-forecast-text"></div>
        </div>
      </div>
    </div>

    <!-- Error States -->
    <ErrorDisplay
      v-else-if="weatherStore.error"
      type="network"
    />

    <!-- No Data State -->
    <ErrorDisplay
      v-else-if="!weatherStore.weather"
      type="no-data"
    />

    <!-- Weather Content -->
    <div v-else class="weather-content">
      <!-- Météo actuelle : température à gauche, détails en grille 2 colonnes à droite -->
      <div class="current-weather">
        <div class="current-quick">
          <div class="current-main">
            <div class="weather-icon-wrapper" :class="getWeatherIconClass(weatherStore.weather.current?.conditions)">
              <component :is="getWeatherIcon(weatherStore.weather.current?.conditions)" class="weather-icon" />
            </div>
            <div class="temp num">{{ Math.round(weatherStore.weather.current?.temperature || 0) }}°</div>
          </div>
          <div class="condition">{{ translateCondition(weatherStore.weather.current?.conditions) }}</div>
          <div class="time">{{ languageStore.t('updated') }} {{ weatherStore.weather.current?.datetime || 'N/A' }}</div>
        </div>
        <div v-if="variante !== 'compact'" class="details">
          <div>{{ languageStore.t('feelsLike') }} <b class="num">{{ Math.round(weatherStore.weather.current?.feelsLike || 0) }}°</b></div>
          <div>{{ languageStore.t('humidity') }} <b class="num">{{ Math.round(weatherStore.weather.current?.humidity || 0) }} %</b></div>
          <div>{{ languageStore.t('wind') }} <b class="num">{{ Math.round(weatherStore.weather.current?.windSpeed || 0) }} km/h {{ getWindDirection(weatherStore.weather.current?.windDirection || 0) }}</b></div>
          <div>{{ languageStore.t('clouds') }} <b class="num">{{ Math.round(weatherStore.weather.current?.cloudCover || 0) }} %</b></div>
          <div class="sun-item"><SunriseIcon class="sun-icon" /> <b class="num">{{ (weatherStore.weather.current?.sunrise || '').substring(0, 5) }}</b></div>
          <div class="sun-item"><MoonIcon class="sun-icon" /> <b class="num">{{ (weatherStore.weather.current?.sunset || '').substring(0, 5) }}</b></div>
          <div class="uv">
            {{ languageStore.t('uvIndex') }}
            <span class="uv-circle num" :style="{ backgroundColor: getUvColor(Math.round(weatherStore.weather.current?.uvIndex || 0)) }">
              {{ Math.round(weatherStore.weather.current?.uvIndex || 0) }}
            </span>
            <b>{{ getUvLabel(Math.round(weatherStore.weather.current?.uvIndex || 0)) }}</b>
          </div>
        </div>
      </div>

      <!-- Prévisions 4 jours, en ligne -->
      <div v-if="variante !== 'compact'" class="forecast" :style="{ '--jours': forecastDays.length || 4 }">
        <div v-for="(day, index) in forecastDays" :key="index" class="forecast-day">
          <div class="day-name">{{ day.day }}</div>
          <component :is="getWeatherIcon(day.description)" class="forecast-icon" />
          <div class="day-temp num">{{ Math.round(day.tempMax) }}° <span>{{ Math.round(day.tempMin) }}°</span></div>
          <div class="day-condition">{{ translateCondition(day.description) }}</div>
        </div>
      </div>
    </div>
    <div class="module-progress-bar">
      <div class="module-progress-fill" :style="{ width: ($props.progress ?? 100) + '%' }"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useWeatherStore } from '../stores/weatherStore';
import { useLanguageStore } from '../stores/languageStore';
import { useThemeStore } from '../stores/themeStore';
import ErrorDisplay from './ErrorDisplay.vue';
import ClearDayIcon from './icons/ClearDayIcon.vue';
import CloudyIcon from './icons/CloudyIcon.vue';
import PartlyCloudyDayIcon from './icons/PartlyCloudyDayIcon.vue';
import RainIcon from './icons/RainIcon.vue';
import HeavyRain from './icons/HeavyRain.vue';
import SnowIcon from './icons/SnowIcon.vue';
import HailIcon from './icons/HailIcon.vue';
import ThunderIcon from './icons/ThunderIcon.vue';
import WindIcon from './icons/WindIcon.vue';
import SunriseIcon from './icons/SunriseIcon.vue';
import SunsetIcon from './icons/SunsetIcon.vue';
import MoonIcon from './icons/MoonIcon.vue';

const weatherStore = useWeatherStore();
const languageStore = useLanguageStore();
const themeStore = useThemeStore();

/**
 * progress : avancement de la rotation (barre du bas).
 * variante : taille donnée par la configuration. « compact » : température et conditions seulement ;
 * « standard » : avec les détails et 4 jours de prévisions ; « large » : 6 jours de prévisions.
 */
const props = defineProps<{ progress?: number; variante?: 'compact' | 'standard' | 'large' }>();

const emit = defineEmits(['sun-times']);

onMounted(async () => {
  await languageStore.loadLanguage();
  weatherStore.fetchWeather();
  // Le rechargement périodique est piloté par la barre d'actualisation (progressStore)
});

// Watch for weather data changes to emit sun times
watch(() => weatherStore.weather?.current, (current) => {
  if (current?.sunrise && current?.sunset) {
    const formatSunTime = (timeStr: string) => {
      if (!timeStr) return '07:00'; // Default sunrise
      const parts = timeStr.split(':');
      return `${parts[0]}:${parts[1]}`;
    };
    
    const sunTimes = {
      sunrise: formatSunTime(current.sunrise) || '07:00',
      sunset: formatSunTime(current.sunset) || '17:30'
    };
    
    // console.log('WeatherModule: Emitting sun times to theme store:', sunTimes);
    themeStore.updateSunTimes(sunTimes);
    
    // Update theme immediately when we get real sun times
    themeStore.updateThemeBasedOnTime();
  }
}, { immediate: true });

const forecastDays = computed(() => {
  if (!weatherStore.weather?.forecast) return [];

  return weatherStore.weather.forecast.slice(1, 1 + (props.variante === 'large' ? 6 : 4)).map((day: any, index: number) => ({
    day: index === 0 ? languageStore.t('tomorrow') : new Date(day.date).toLocaleDateString(languageStore.language === 'fr' ? 'fr-FR' : 'en-US', { weekday: 'short' }),
    tempMin: day.tempMin,
    tempMax: day.tempMax,
    description: day.description,
    icon: day.icon,
  }));
});

const getUvColor = (uvIndex: number) => {
  if (uvIndex <= 2) return '#2e8a3e';
  if (uvIndex <= 5) return '#b8860b';
  if (uvIndex <= 7) return '#d9640b';
  if (uvIndex <= 10) return '#c62828';
  return '#7b1fa2';
};

const getUvLabel = (uvIndex: number) => {
  if (uvIndex <= 2) return 'Faible';
  if (uvIndex <= 5) return 'Modéré';
  if (uvIndex <= 7) return 'Élevé';
  if (uvIndex <= 10) return 'Très élevé';
  return 'Extrême';
};

const getTempColor = (temp: number) => {
  if (temp <= -10) return '#0033cc'; // Très froid
  if (temp <= 0) return '#3366ff'; // Froid
  if (temp <= 10) return '#33b3ff'; // Frais
  if (temp <= 20) return '#ffcc33'; // Doux / léger
  if (temp <= 30) return '#ff8c00'; // Chaud
  if (temp <= 40) return '#ff3300'; // Très chaud
  return '#cc0000'; // Canicule
};

const getWindDirection = (degrees: number) => {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round(degrees / 22.5) % 16;
  return directions[index];
};

const translateCondition = (condition: string) => {
  if (!condition) return '';

  // Split by comma first, then by common separators
  const commaParts = condition.split(',').map(p => p.trim());
  const allParts: string[] = [];

  commaParts.forEach(part => {
    const subParts = part.split(/\s+(with|and)\s+/i).filter(p => p && !/^(with|and)$/i.test(p));
    allParts.push(...subParts);
  });

  const translatedParts = allParts.map(part => {
    const cond = part.toLowerCase();
    if (cond.includes('clear')) return 'Clair';
    if (cond.includes('partly cloudy')) return 'Partiellement nuageux';
    if (cond.includes('cloudy') || cond.includes('overcast')) return 'Nuageux';
    if (cond.includes('heavy rain') || cond.includes('strong rain')) return 'Forte pluie';
    if (cond.includes('light rain')) return 'Pluie légère';
    if (cond.includes('rain')) return 'Pluie';
    if (cond.includes('snow')) return 'Neige';
    if (cond.includes('hail')) return 'Grêle';
    if (cond.includes('thunder') || cond.includes('storm')) return 'Orage';
    if (cond.includes('wind')) return 'Vent';
    if (cond.includes('fog')) return 'Brouillard';
    if (cond.includes('mist')) return 'Brume';
    // Default
    return part;
  });

  return translatedParts.join(', ');
};

const getWeatherIcon = (conditions: string) => {
  if (!conditions) return ClearDayIcon;

  // Take the first condition from comma-separated list
  const firstCondition = conditions.split(',')[0]?.trim().toLowerCase() || '';

  if (firstCondition.includes('clear')) return ClearDayIcon;

  if (firstCondition.includes('clear')) return ClearDayIcon;
  if (firstCondition.includes('partly cloudy')) return PartlyCloudyDayIcon;
  if (firstCondition.includes('cloudy') || firstCondition.includes('overcast')) return CloudyIcon;
  if (firstCondition.includes('heavy rain') || firstCondition.includes('strong rain')) return HeavyRain;
  if (firstCondition.includes('light rain')) return RainIcon;
  if (firstCondition.includes('rain')) return RainIcon;
  if (firstCondition.includes('snow')) return SnowIcon;
  if (firstCondition.includes('hail')) return HailIcon;
  if (firstCondition.includes('thunder') || firstCondition.includes('storm')) return ThunderIcon;
  if (firstCondition.includes('wind')) return WindIcon;
  if (firstCondition.includes('fog')) return CloudyIcon;
  if (firstCondition.includes('mist')) return CloudyIcon;

  // Default
  return ClearDayIcon;
};

const getWeatherIconClass = (conditions: string) => {
  if (!conditions) return '';

  const cond = conditions.toLowerCase();

  if (cond.includes('clear')) return 'rotate-slow';
  if (cond.includes('wind')) return 'oscillate';
  if (cond.includes('rain')) return 'pulse-rain';
  if (cond.includes('snow')) return 'float-snow';
  if (cond.includes('thunder')) return 'flash-thunder';
  if (cond.includes('cloudy') || cond.includes('overcast')) return 'float-cloud';

  return '';
};
</script>

<style scoped src="./WeatherModule.css"></style>