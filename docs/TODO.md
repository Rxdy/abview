# TODO.md - Suivi des tâches

Ce fichier ne garde que ce qui reste à faire. L'historique de ce qui est livré est dans `CHANGELOG.md` ; le détail du travail en cours est dans `docs/PENDING_WORK.md`.

*Dernière mise à jour : 7 décembre 2026.*

## Avant le 1er janvier 2027 (récap annuel)

- [ ] Répétition générale sur le Pi : ouvrir `http://<le Pi>/?recap` avec les archives de l'année précédente, vérifier l'enchaînement des diapositives, le titre de l'année et la fermeture
- [ ] Le 31 décembre, vérifier que les archives de 2026 se créent (`/app/donnees/recap/` : `events-2026.json`, `yearly-stats-2026.json`, `weather-yearly-stats-2026.json`)
- [ ] Le 1er janvier, lire les journaux du serveur : une alerte « Recap : pas de … » indique quelle source est vide

## À faire

- [ ] Visuel jour/nuit du récap
- [ ] Rappels à l'écran : les réactiver (`RAPPELS_VISUELS_ACTIFS` dans `client/src/config/rappels.ts`) quand le rappel sonore existe
- [ ] Fusionner `sharp` dans `main` (capteur de présence)
- [ ] Synchronisation horaire en conditions réelles : un Pi sans réseau qui démarre avec une heure fausse l'affiche telle quelle (vérifier `timesyncd` ou `chrony` sur le Pi)
- [ ] Archivage du 31 décembre : le contrôle part d'une heure qui dérive (toutes les 24 h depuis le démarrage du serveur) ; ce qui change après cette heure manque au récap

## Idées

- [ ] Calendrier : `allEvents` renvoie un nouveau tableau à chaque lecture, ce qui relance deux observateurs profonds à chaque minute ; mesurer avant de toucher
- [ ] Vérifier la compatibilité des navigateurs (le kiosque n'utilise que Chromium)
- [ ] Notifications push (seulement si le rappel sonore ne suffit pas)

## Fait récemment

- [x] Récap annuel : suit les modules du tableau de bord, relit l'année à chaque ouverture, valide les données reçues, journalise la source vide
- [x] Journaux de débogage retirés (météo, tâches, récap) ; plus de titres de tâches dans les journaux du serveur
- [x] Schémas BPMN à jour (`docs/bpmn/`)
- [x] Gestion des erreurs réseau, cache météo, archivage de fin d'année, fêtes et jours fériés (voir `CHANGELOG.md`)
