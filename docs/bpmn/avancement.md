# Avancement des schémas BPMN

> Généré par le skill `bpmn` (`generer.mjs`). Ne pas modifier à la main : changer le fichier de processus puis régénérer.

Au 2026-12-01 : 12 processus, 73 étapes. **96 % du périmètre est fait**, 3 % partiel.

## Étapes

| Couverture | Étapes | Part |
|---|---|---|
| Fait | 70 | 96 % |
| Partiel | 2 | 3 % |
| Non implémenté | 1 | 1 % |
| Hors périmètre | 0 | 0 % |
| **Total** | **73** | |

## Schémas par section

| Section | Schémas | Part |
|---|---|---|
| Terminé | 11 | 92 % |
| Partiel | 0 | 0 % |
| Non implémenté | 1 | 8 % |

## Par processus

| Processus | Section | Étapes | Fait | Partiel | Non implémenté | Avancement |
|---|---|---|---|---|---|---|
| [Afficher l’agenda sur 8 jours](termine/agenda.svg) | Terminé | 11 | 11 | 0 | 0 | 100 % |
| [Afficher les fêtes et jours fériés](termine/fetes.svg) | Terminé | 5 | 5 | 0 | 0 | 100 % |
| [Fêter les anniversaires](termine/anniversaires.svg) | Terminé | 4 | 4 | 0 | 0 | 100 % |
| [Afficher et cocher les tâches](termine/taches.svg) | Terminé | 8 | 8 | 0 | 0 | 100 % |
| [Afficher la météo](termine/meteo.svg) | Terminé | 8 | 8 | 0 | 0 | 100 % |
| [Basculer entre thème clair et sombre](termine/theme.svg) | Terminé | 4 | 4 | 0 | 0 | 100 % |
| [Récap de fin d’année](non-implemente/recap-annuel.svg) | Non implémenté | 7 | 4 | 2 | 1 | 57 % |
| [Rappeler un événement proche](termine/notifications.svg) | Terminé | 4 | 4 | 0 | 0 | 100 % |
| [Changer la disposition de l’écran](termine/configuration.svg) | Terminé | 6 | 6 | 0 | 0 | 100 % |
| [Passer en mode veille avec photos](termine/veille.svg) | Terminé | 7 | 7 | 0 | 0 | 100 % |
| [Publier une modification sur le Pi](termine/deploiement.svg) | Terminé | 6 | 6 | 0 | 0 | 100 % |
| [Afficher la date, l’heure et l’actualisation](termine/date-heure.svg) | Terminé | 3 | 3 | 0 | 0 | 100 % |

## Reste à faire

- **Récap de fin d’année** : Lister les événements des 12 derniers mois (partiel) : calendar.ts:84-92 : mois glissants, pas d’archive
- **Récap de fin d’année** : Renvoyer l’année en cours à la place (partiel) : stats.ts:395 : comportement de test resté en production
- **Récap de fin d’année** : Afficher un repli pour la source vide (non implémenté) : PENDING_WORK.md, tâche 7
