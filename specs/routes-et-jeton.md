# Routes du serveur : publiques et protégées par jeton

Le kiosque et l'éditeur parlent au serveur par la même adresse (nginx relaie) ; le jeton d'administration (`ABVIEW_ADMIN_TOKEN`, en-tête `Authorization: Bearer …`) protège ce que l'écran n'a pas besoin d'appeler.

| Route | Accès | Pourquoi |
|---|---|---|
| `GET /calendar`, `/tasks`, `/horaires`, `/weather`, `/recap` | publique | le kiosque les lit |
| `GET /photos/aleatoires`, `/photos/fichier/:nom` | publique | module Photos |
| `GET /configuration`, `/configurations`, `/configurations/:id`, `GET /veille` | publique | le kiosque lit sa disposition et l'état de veille |
| `GET /progress/sync`, `/debug/last-refresh`, `/` | publique | cycle d'actualisation |
| `PATCH /tasks/:id` | publique, statut validé (`needsAction` ou `completed`) | l'écran coche les tâches ; il ne peut pas détenir de jeton |
| `PUT/DELETE /configurations/*`, `PUT /configuration/active`, `PUT /veille` | jeton | modifient l'écran |
| `GET/POST /logs*`, `GET /logs-files` | jeton | journaux de l'application |
| `GET /stats/past-year`, `/stats/weather/past-year`, `/calendar/past-year` | jeton | pas appelées par l'écran |

Sans `ABVIEW_ADMIN_TOKEN` côté serveur, les routes protégées répondent 503 (rien n'est ouvert par défaut).

CORS : aucune origine étrangère n'est autorisée par défaut ; `CORS_ORIGINS` (liste séparée par des virgules) en ajoute, et hors production le serveur de développement de Vite est accepté. Pas de cookies ni d'identifiants.
