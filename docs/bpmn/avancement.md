# Avancement des schémas BPMN

> Généré par le skill `bpmn` (`generer.mjs`). Ne pas modifier à la main : changer le fichier de processus puis régénérer.

Au 2026-12-07 : 17 processus, 96 étapes. **98 % du périmètre est fait**, 2 % partiel.

## Étapes

| Couverture | Étapes | Part |
|---|---|---|
| Fait | 94 | 98 % |
| Partiel | 2 | 2 % |
| Non implémenté | 0 | 0 % |
| Hors périmètre | 0 | 0 % |
| **Total** | **96** | |

## Schémas par section

| Section | Schémas | Part |
|---|---|---|
| Terminé | 16 | 94 % |
| Partiel | 1 | 6 % |
| Non implémenté | 0 | 0 % |

## Par processus

| Processus | Section | Étapes | Fait | Partiel | Non implémenté | Avancement |
|---|---|---|---|---|---|---|
| [Afficher l’agenda sur 8 jours](termine/agenda.svg) | Terminé | 11 | 11 | 0 | 0 | 100 % |
| [Afficher les fêtes et jours fériés](termine/fetes.svg) | Terminé | 5 | 5 | 0 | 0 | 100 % |
| [Fêter les anniversaires](termine/anniversaires.svg) | Terminé | 4 | 4 | 0 | 0 | 100 % |
| [Afficher les tâches](termine/taches.svg) | Terminé | 6 | 6 | 0 | 0 | 100 % |
| [Afficher la météo](termine/meteo.svg) | Terminé | 8 | 8 | 0 | 0 | 100 % |
| [Basculer entre thème clair et sombre](termine/theme.svg) | Terminé | 4 | 4 | 0 | 0 | 100 % |
| [Récap de fin d’année](termine/recap-annuel.svg) | Terminé | 8 | 8 | 0 | 0 | 100 % |
| [Rappeler un événement proche](partiel/notifications.svg) | Partiel | 5 | 3 | 2 | 0 | 60 % |
| [Changer la disposition de l’écran](termine/configuration.svg) | Terminé | 6 | 6 | 0 | 0 | 100 % |
| [Passer en mode veille avec photos](termine/veille.svg) | Terminé | 7 | 7 | 0 | 0 | 100 % |
| [Publier une modification sur le Pi](termine/deploiement.svg) | Terminé | 6 | 6 | 0 | 0 | 100 % |
| [Afficher la date, l’heure et l’actualisation](termine/date-heure.svg) | Terminé | 3 | 3 | 0 | 0 | 100 % |
| [Composer l’écran dans l’éditeur](termine/editeur.svg) | Terminé | 5 | 5 | 0 | 0 | 100 % |
| [Afficher un QR code](termine/qr.svg) | Terminé | 5 | 5 | 0 | 0 | 100 % |
| [Afficher un compte à rebours](termine/rebours.svg) | Terminé | 5 | 5 | 0 | 0 | 100 % |
| [Protéger les actions d’administration](termine/administration.svg) | Terminé | 5 | 5 | 0 | 0 | 100 % |
| [Se recharger sur une nouvelle version](termine/rechargement.svg) | Terminé | 3 | 3 | 0 | 0 | 100 % |

## Reste à faire

- **Rappeler un événement proche** : Déclencher le contrôle des événements proches (partiel) : DashboardView.vue : contrôle à chaque changement d’agenda et chaque minute ; coupé par RAPPELS_VISUELS_ACTIFS = false (config/rappels.ts) en attendant le buzzer
- **Rappeler un événement proche** : Afficher la fenêtre de rappel (partiel) : NotificationModal.vue : fenêtre épurée aux couleurs de la refonte, sans libellé « Rappel » ; invisible tant que les rappels sont coupés
