# Lecteur d'annonces vocales

Statut : **à valider** (mis à jour le 2026-12-10 : signal « dite », modale et veille, rappels d'agenda) (règle du dépôt : spec validée avant mise en production). Le besoin complet, les critères et les décisions du client sont dans le cahier des charges du service speak (`/home/rxdy/dev/speak/cahier-des-charges.md`, v8.1, validé le 10/12/2026) : F4, F4 bis, F5, F12, F15, F16, N2, N6.

## Rôle

Le lecteur est le seul consommateur de la file d'annonces (`GET /annonces`, `POST /annonces/:id/lue`, jeton d'administration). Il lit chaque annonce à voix haute (Piper, voix française) sur la carte USB, puis prévient le service **speak** que son message a été joué.

## Fonctionnement

1. Toutes les 3 s : `GET /annonces` (ordre d'AbView : priorité haute, puis ancienneté).
2. Pour chaque annonce : `POST /annonces/:id/dite` (l'écran réveille la veille et montre la modale), attente de `DELAI_AFFICHAGE_S` (4 s par défaut, l'écran relit toutes les 3 s), puis synthèse Piper (texte sur l'entrée standard, WAV temporaire) puis `aplay -D <carte USB>`.
3. Si la `cle` commence par `speak:` : `POST` signé sur le webhook de speak. Une nouvelle tentative a un nouvel identifiant. Les annonces sans clé ou d'un autre producteur ne déclenchent aucun webhook.
4. Vocal (clé `speak:`) : avant de parler, `GET {SPEAK_AUDIO_URL}/audio/<clé>` signé (HMAC `audio.horodatage.id.chemin`, même secret que le webhook). Après le préfixe « Message de <prénom>. » dit par Piper, le vocal est décodé par ffmpeg (WebM/Opus, MP4, OGG…), **coupé à 30 s**, puis joué par `aplay`, le tout en mémoire (aucun fichier). Un 404 (déjà joué, expiré, speak redémarré) : rien n'est dit, pas de webhook (speak garde « expiré »), l'annonce est marquée lue. Une autre erreur (speak injoignable) : rien n'est dit, l'annonce reste non lue et est retentée.
5. `POST /annonces/:id/lue`, une fois speak prévenu ou le « joué » abandonné. Un 404 (annonce expirée pendant la lecture) compte comme terminé.

Un échec de synthèse ou de lecture laisse l'annonce non lue : elle est retentée au tour suivant. Une panne entre la lecture et « lue » la fait relire au redémarrage (choix du client : une double lecture rare plutôt qu'un « joué » perdu).

## Écran : modale et veille

Ordre voulu : annonce déclenchée, veille retirée, modale affichée, puis voix.
- Le lecteur prévient AbView juste avant de parler (`POST /annonces/:id/dite`, jeton d'administration). Un échec de ce signal n'empêche jamais la voix.
- L'écran relit `GET /annonces/affichage` toutes les 3 s (lecture libre, comme `/veille`). Le serveur ne rend que les annonces dont la voix a commencé depuis moins d'une minute, avec `id`, `texte`, `priorite`, `diteLe` : jamais la clé, ni les annonces non dites ou anciennes. **Le texte d'une annonce est donc lisible sans jeton, pendant une minute, par tout appareil qui joint le port 8082 du Pi.** Décision de Rudy à confirmer avant la mise en production.
- Pour chaque annonce nouvelle, le client coupe la veille (`reveiller`) et ouvre la modale (30 s, le temps de la voix). Une annonce passe devant un rappel d'agenda affiché, qui revient après.
- La modale et le suivi vivent dans `DashboardView` (aperçu de l'éditeur exclu).

## Rappels d'agenda

Le serveur dépose lui-même les rappels dans la file (`app/services/rappels_agenda.ts` : l'agenda est relu toutes les 30 s, les seuils sont évalués chaque seconde ; seulement si `ABVIEW_ANNONCES_TOKEN` est réglé) : une seule source pour la voix et la modale.
- Événements horodatés, sauf postes de travail (`travail`), périscolaire et journées entières : « Rappel : {titre}, à {heure}, dans 60 minutes » quand la voix tombe à 60 minutes pile (le dépôt part 8 s plus tôt : relève du lecteur 3 s + attente 4 s avant la voix), puis « … dans 30 minutes » à 30 minutes pile. En retard (redémarrage, événement ajouté tard), le délai réel est dit : « dans 7 minutes ».
- Poubelle : aucune règle propre. L'événement « Poubelle — {couleur} » de planning-relay est placé à 20 h, donc annoncé à 19 h puis 19 h 30 par la règle commune.
- Aucun rappel de 22 h à 8 h (heure de Paris). Clé `rappel:{id}:{début}:{type}` : pas de doublon, un événement déplacé est rappelé à sa nouvelle heure.
- Les rappels visuels de l'écran (`RAPPELS_VISUELS_ACTIFS`, coupés en attendant le buzzer) restent coupés : la modale vient désormais des annonces.

## Procédure si speak est injoignable

Le lecteur ne s'arrête jamais pour speak : l'annonce est dite une seule fois, puis le « joué » est retenté à chaque tour avec un délai croissant (2 s, 4 s… 30 s au plus), **sans bloquer les autres annonces**, lues dans l'ordre normal.
- Panne réseau, réponse coupée, 5xx, 408 ou 429 : nouvelle tentative jusqu'à 60 s après l'expiration de l'annonce. Passé ce délai (AbView ne la rend plus), le « joué » est abandonné (`webhook_abandonne` dans le journal) et l'annonce est marquée lue.
- Autre 4xx (signature invalide, corps refusé) : abandon immédiat, réessayer ne changerait rien. Cause probable : `SPEAK_WEBHOOK_SECRET` différent des deux côtés.
- L'annonce reste non lue côté AbView tant que le « joué » est en attente. Si le lecteur redémarre à ce moment, elle est relue (choix du client : une double lecture plutôt qu'un « joué » perdu).
- À vérifier : `docker logs abview-lecteur-1` (événements `webhook_injoignable`, `webhook_refuse`, `webhook_abandonne`), puis l'état de `speak` et l'égalité des secrets.

## Webhook

`POST http://speak:3001/webhook/joue`, corps `{"cle":"speak:…"}`, en-têtes `x-speak-horodatage` (secondes), `x-speak-id` (unique), `x-speak-signature` = HMAC-SHA256 hex de `horodatage.id.corps` avec `SPEAK_WEBHOOK_SECRET`. speak refuse un horodatage de plus de 5 minutes et un identifiant déjà vu. Le port 3001 n'est publié ni sur l'hôte ni par Traefik.

## Déploiement

- Service `lecteur` de `docker-compose.prod.yml`, image `ghcr.io/rxdy/abview/lecteur` (construite par la CI, arm64), `restart: unless-stopped`.
- Non privilégié : `/dev/snd` + `group_add: "29"`. La voix (`voix.onnx` et son `.json`) est montée en lecture seule depuis le Pi.
- Carte USB visée par son nom (`AUDIO_PERIPHERIQUE`), jamais HDMI.
- Petit « ding-dong » avant chaque annonce, généré par le lecteur (`CARILLON=0` pour le couper).
- Variables : `ABVIEW_ADMIN_TOKEN`, `SPEAK_WEBHOOK_SECRET`, `SPEAK_AUDIO_URL` (défaut `http://speak:3001`) (le lecteur refuse de démarrer sans elles).

## Non vérifié (à contrôler sur le Pi, test F13)

- le nom exact de la carte USB (`aplay -L`) et la présence de `voix.onnx.json` à côté de la voix ;
- la compatibilité de la voix du Pi avec `piper-tts` 1.9.0 ;
- la charge du processeur pendant une synthèse ;
- le groupe `audio` = 29 sur l'hôte ;
- le décodage ffmpeg d'un vrai vocal de téléphone (WebM/Opus Android, MP4/AAC iPhone) et la lecture sur la carte USB.

## Tests

`python3 -m unittest discover -s scripts/lecteur-annonces` : ordre lecture, webhook, « lue » ; reprise après panne ; annonces sans clé ; 404 sur « lue » ; signature identique à celle de speak ; aucun texte dans les journaux.
