# Audit du Wrap de Fin d'Année

*État de `dev` au 01/12/2026.*

## ✅ Récupération des Stats par Module

### Modules Intégrés dans `fetchPastYearData()`
- ✅ **Événements**: `recapData.events` → `pastYearEvents`
  - Stockage des événements de l'année passée
  - Comptage par mois via `eventsByMonth`
- ✅ **Tâches**: `recapData.tasks` → `pastYearStats`
  - Stats par liste (créées, complétées, taux de réussite)
  - Stats par utilisateur (top contributeurs)
- ✅ **Météo**: `recapData.weather`
  - Température moyenne, jours pluvieux/ensoleillés
  - Description générale du climat
  - Stats détaillées par jour

### Slides Implémentées
- ✅ **CelebrationSlide**: Nouvelle Année avec personnalisation
- ✅ **EventsSlide**: Événements par mois avec navigation
- ✅ **TasksSlide**: Statistiques de tâches (créées/complétées par liste)
- ✅ **WeatherSlide**: Stats météo annuelles avec graphiques
- ✅ **UserStatsSlide**: Top utilisateurs par nombre de tâches

## ⏰ Système d'Affichage le 1er Janvier

### Logique de Déclenchement (`AnnualRecapWrapper.vue`)
- ✅ **Date**: Uniquement le 1er janvier
- ✅ **Fréquence**: à l'heure pile, pendant les 2 premières minutes de chaque heure (minutes 0 et 1), une seule fois par heure
- ✅ **Anti-répétition**: localStorage par heure (`annualRecapSeen_${year}_${hour}`)
- ✅ **Mode fullscreen**: Détection automatique pour adaptation

### API et Données
- **Endpoint**: `/recap` (via `calendarService.getRecapData()`)
- **Format**: JSON avec events, tasks, weather
- **Erreur**: un écran d'erreur s'affiche si l'API échoue ; **pas de repli** si une des trois sources est vide (voir TODO)

## 📊 Calculs de Statistiques

### Métriques Calculées
- `totalEvents`: Nombre total d'événements
- `totalTasksCreated`: Somme des tâches créées
- `totalTasksCompleted`: Somme des tâches complétées
- `eventsByMonth`: Regroupement par mois
- `tasksByList`: Stats par liste avec taux de completion
- `topUsersByTasks`: Classement des utilisateurs

### Computed Properties
- ✅ Taux de completion par liste
- ✅ Tri automatique par nombre de tâches
- ✅ Gestion des cas où données = 0

## 🔍 État du Système

- **Fonctionnalité**: ⚠️ Complète, mais jamais vue en conditions réelles un 1er janvier
- **Données**: ✅ Archivage automatique au changement d'année
- **Affichage**: ✅ Logique temporelle correcte
- **Tests**: ✅ annualRecapStore.spec.ts couvre les calculs
- **Performance**: ✅ Calculs lazy (computed properties)

## 📋 TODO - Améliorations Wrap Annuel

- [ ] Vérifier que l'API /recap retourne bien toutes les données requises (events, tasks, weather)
- [ ] Ajouter fallback si données manquantes pour certains modules
- [ ] Tester l'affichage en conditions réelles (date forcée avec de vraies données), puis le 1er janvier 2027
- [ ] Ajouter logs de debug pour diagnostiquer les données manquantes
- [x] Implémenter système de sauvegarde automatique des données toute l'année
- [ ] Ajouter vérification d'intégrité des données avant affichage

## 🎯 Recommandations

1. **Priorité haute** (avant le 1er janvier 2027, issue #109): tester l'API /recap et ajouter des replis
2. **Priorité moyenne**: Vérifier l'intégrité des données archivées
3. **Priorité basse**: Ajouter métriques supplémentaires (comparaisons N-1, graphiques avancés)