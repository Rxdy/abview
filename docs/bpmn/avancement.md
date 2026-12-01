# Avancement des schémas BPMN

> Généré par le skill `bpmn` (`generer.mjs`). Ne pas modifier à la main : changer le fichier de processus puis régénérer.

Au 2026-12-01 : 13 processus, 77 étapes. **82 % du périmètre est fait**, 9 % partiel.

## Étapes

| Couverture | Étapes | Part |
|---|---|---|
| Fait | 63 | 82 % |
| Partiel | 7 | 9 % |
| Non implémenté | 7 | 9 % |
| Hors périmètre | 0 | 0 % |
| **Total** | **77** | |

## Schémas par section

| Section | Schémas | Part |
|---|---|---|
| Terminé | 4 | 31 % |
| Partiel | 2 | 15 % |
| Non implémenté | 7 | 54 % |

## Par processus

| Processus | Section | Étapes | Fait | Partiel | Non implémenté | Avancement |
|---|---|---|---|---|---|---|
| [Afficher l’agenda sur 8 jours](partiel/agenda.svg) | Partiel | 11 | 9 | 2 | 0 | 82 % |
| [Afficher les fêtes et jours fériés](non-implemente/fetes.svg) | Non implémenté | 5 | 3 | 1 | 1 | 60 % |
| [Fêter les anniversaires](termine/anniversaires.svg) | Terminé | 4 | 4 | 0 | 0 | 100 % |
| [Afficher et cocher les tâches](non-implemente/taches.svg) | Non implémenté | 8 | 7 | 0 | 1 | 88 % |
| [Afficher la météo](non-implemente/meteo.svg) | Non implémenté | 8 | 6 | 1 | 1 | 75 % |
| [Basculer entre thème clair et sombre](non-implemente/theme.svg) | Non implémenté | 4 | 3 | 0 | 1 | 75 % |
| [Récap de fin d’année](non-implemente/recap-annuel.svg) | Non implémenté | 7 | 4 | 2 | 1 | 57 % |
| [Rappeler un événement proche](non-implemente/notifications.svg) | Non implémenté | 4 | 3 | 0 | 1 | 75 % |
| [Afficher le planning de travail et de garde](partiel/horaires.svg) | Partiel | 4 | 3 | 1 | 0 | 75 % |
| [Changer la disposition de l’écran](termine/configuration.svg) | Terminé | 6 | 6 | 0 | 0 | 100 % |
| [Passer en mode veille avec photos](non-implemente/veille.svg) | Non implémenté | 7 | 6 | 0 | 1 | 86 % |
| [Publier une modification sur le Pi](termine/deploiement.svg) | Terminé | 6 | 6 | 0 | 0 | 100 % |
| [Afficher la date, l’heure et l’actualisation](termine/date-heure.svg) | Terminé | 3 | 3 | 0 | 0 | 100 % |

## Reste à faire

- **Afficher l’agenda sur 8 jours** : Garder les dernières données en cache (partiel) : Gestion d’erreur côté écran non vérifiée
- **Afficher l’agenda sur 8 jours** : Étaler un événement sur plusieurs jours (partiel) : Bug ouvert : l’affichage multi-jours est à vérifier (TODO.md)
- **Afficher les fêtes et jours fériés** : Calculer les dates du Ramadan (partiel) : Approximation lunaire : un à deux jours d’écart possibles
- **Afficher les fêtes et jours fériés** : Ajouter Mardi gras, Saint-Valentin, fête des mères (non implémenté) : Absents de holidays.ts
- **Afficher et cocher les tâches** : Gérer l’erreur réseau et le mode hors ligne (non implémenté) : TODO.md : améliorer la gestion des erreurs réseau
- **Afficher la météo** : Choisir la ville à interroger (non implémenté) : Ville codée en dur (Saint-Just-Saint-Rambert), non configurable
- **Afficher la météo** : Renvoyer une réponse vide (partiel) : weather.ts:111-114 : pas de repli sur la dernière donnée
- **Basculer entre thème clair et sombre** : Basculer à l’heure exacte, sans attendre la météo (non implémenté) : Minuteur désactivé (main.ts:50) ; sans module météo, aucune bascule
- **Récap de fin d’année** : Lister les événements des 12 derniers mois (partiel) : calendar.ts:84-92 : mois glissants, pas d’archive
- **Récap de fin d’année** : Renvoyer l’année en cours à la place (partiel) : stats.ts:395 : comportement de test resté en production
- **Récap de fin d’année** : Afficher un repli pour la source vide (non implémenté) : PENDING_WORK.md, tâche 7
- **Rappeler un événement proche** : Déclencher le contrôle des événements proches (non implémenté) : checkUpcomingEvents n’est appelé nulle part, sauf par les tests
- **Afficher le planning de travail et de garde** : Mettre à jour horaires.json à la main (partiel) : Pas de synchronisation automatique ; planning-relay est un outil externe
- **Passer en mode veille avec photos** : Appeler la route /veille (non implémenté) : Prévu par veille.ts:6-7, jamais construit
