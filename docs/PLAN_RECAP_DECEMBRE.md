# Plan : récap annuel et issues ouvertes (8 → 31 décembre 2026)

Échéance dure : 1er janvier 2027 à l'heure pile. Gel du code vers le 20 décembre.
Ordre : ce qui sécurise le 31/1er d'abord, puis le visuel, puis le reste.
Chaque lot = une branche depuis `dev`, une PR vers `dev`, tests via `test-court`, relecture `relecteur` avant fusion.

## Contraintes
- Pas de `Co-Authored-By` dans les commits ; rebase, pas de merge.
- Aucune promotion vers `main`, aucun accès SSH au Pi, aucune écriture sur l'écran du Pi sans accord de Rudy.
- GitHub injoignable au 8/12 : commits et branches en local, push et PR dès que le réseau revient.

## Lot 0 : PR #189 (consolidation du récap)
- Vérifier la CI, fusionner dans `dev` (rebase), puis repartir de `dev` à jour.
- Promotion dev → staging → main : préparée, **confirmée par Rudy** avant.

## Lot 1 : fiabilité du 31 décembre (#190, #191, #192, #193) — corrigé après avis d'Opus
Ordre : #190, #192, #191, puis #193 (le prochain changement d'heure est le 28/03/2027, donc après le Lot 2).
1. **#190 archivage** (perte de données possible) : `archiveTaskStats` archive le 31/12 puis passe l'année à 2027 ; une tâche terminée ensuite ce soir-là fait écrire un `yearly-stats-2027.json` vide, et le rattrapage du 1/1 écrase `yearly-stats-2026.json` sans condition. Même schéma côté météo (`weather_stats.ts`). Correction :
   - n'archiver que des années révolues (année des stats < année courante) ;
   - ne jamais écraser une archive existante ;
   - archivage à la demande dans `getPastYearStats` / `getPastYearWeatherStats` (comme `listPastYearEvents`), pour que le récap de 00:00 trouve l'archive ;
   - vérification périodique conservée en filet de sécurité, plus un `setTimeout` réglé sur minuit ;
   - réécrire le test « startArchivingCheck programme une vérification quotidienne » ; ajouter les scénarios « 31/12 puis tâche terminée le soir », « serveur arrêté le 31 et relancé le 2 », « archive déjà présente ».
2. **#192 `allEvents`** : ne réaffecter `calendarEvents` que si le contenu change, MAIS garder une référence « maintenant » qui avance chaque minute, sinon les événements terminés restent à l'écran (`fusionnerEvenements` utilise `new Date()` par défaut). Le hash est calculé après l'affectation : le calculer avant.
3. **#191 horloge sans réseau** : le serveur est sur le même Pi, comparer à l'heure serveur ne sert à rien, et `fake-hwclock` restaure une date plausible. Piste : l'en-tête `Date` d'une réponse Google/météo. Ne rien masquer sans l'accord de Rudy ; au minimum, signaler discrètement l'écart. Question posée à Rudy en fin de lot.
4. **#193 heure d'hiver** : test de `DateTimeModule` (TZ Europe/Paris déjà fixée par vitest), après le Lot 2.
5. **Fuseau** : vérifier le fuseau réellement appliqué en production (`server/.env.example` met UTC, les compose Europe/Paris) ; `recordWeatherDay` date en UTC (`toISOString`) : la météo de 00h30 le 1/1 serait notée au 31/12. Corriger avec le fuseau local.

## Lot 2 : visuel jour/nuit du récap (étape b)
- Remplacer les couleurs codées en dur de `AnnualRecapWrapper.css` et `annual-recap/*` (TasksSlide, WeatherSlide, EventsSlide, UserStatsSlide, CelebrationSlide) par les jetons `--c-*` de `client/src/assets/base.css`.
- Ajouter les jetons manquants (accents sémantiques : succès, alerte, danger, météo) dans `base.css` en version jour et nuit, plutôt que des teintes locales.
- Garder les couleurs qui sont des données (catégories d'agenda, icônes météo) ; ne migrer que le chrome visuel.
- Captures de chaque diapo en jour et en nuit (Playwright si présent, sinon rendu manuel `/?recap`), jointes à la PR.
- Mise à jour du changelog.

## Lot 3 : petits correctifs d'outillage
- **#194** `scripts/check-remote.sh` : `docker compose ps` échoue faute d'`APP_KEY` ; lancer via `doppler run --` ou `--env-file`, sans jamais lire ni afficher de secret.
- **#178** rappel sonore : seulement la préparation logicielle si possible ; la partie matériel reste en attente.

## Lot 4 : à faire avec Rudy (non autonome)
- **#195 répétition générale sur le Pi** avec `/?recap` : demande une validation Tailscale et prend la main sur l'écran. Je prépare une check-list (diapos attendues, météo 2026 possiblement incomplète, volume `RECAP_DIR`, archives présentes) ; l'exécution attend l'accord de Rudy.
- `git stash` « fix/cache-index-kiosque » : l'examiner et dire s'il y a quelque chose à garder.
- #23 (autres formats d'écran) et refonte graphique : hors périmètre avant le 1er janvier.

## Vérification
- `test-court` sur client et serveur à chaque lot ; seuils de couverture inchangés.
- Relecture `relecteur` (Opus) de chaque PR.
- Fin : tableau de bord de l'état des issues, mise à jour de la mémoire du projet.

## Check-list de la répétition sur le Pi (#195, à faire avec Rudy)
1. `ssh rp-meliodas` (validation Tailscale), `scripts/check-remote.sh` : conteneurs et healthchecks verts, version de l'image à jour (avec les correctifs #190/#192 et le thème du récap).
2. Fuseau : `date` sur le Pi et dans les conteneurs (`docker exec ... date`) : Europe/Paris partout ; Chromium suit le fuseau du Pi.
3. Archives : dans le volume `RECAP_DIR`, présence de `yearly-stats.json` et `weather-yearly-stats.json` ; année affichée = 2026 ; `yearly-stats-2025.json` et `weather-yearly-stats-2025.json` présents ou non (la diapo météo 2026 peut être incomplète : archives effacées avant le 1er décembre).
4. Ouvrir `/?recap` sur l'écran (prend la main sur le kiosque, à faire à un moment convenu) : une diapo par module présent (calendrier, tâches + utilisateurs, météo), aucune pour QR / compte à rebours / photos ; jour et nuit ; retour au tableau de bord à la fin.
5. Test à date simulée si possible : avancer l'horloge au 31/12 23:59 sur un serveur de staging, vérifier l'ouverture à 00:00:00 du 1er janvier et que `yearly-stats-2026.json` contient toutes les tâches de l'année.
6. Heure sans réseau (#191) : décider avec Rudy s'il faut signaler une heure douteuse à l'écran.
