# Registre des risques et preuves

Chaque ligne : un risque, ce qui le supprime ou le limite, et la commande qui le prouve. Un risque sans preuve reste « non couvert ».
Les états : **prouvé** (preuve automatique, rejouable), **partiel** (limité mais pas supprimé), **non couvert**.
Ne jamais décrire ici une méthode d'exploitation : le dépôt est public.

Limite connue de l'écriture atomique : un fichier temporaire suivi d'un `fsync` puis d'un renommage protège d'une erreur ou d'un arrêt du processus.
Une coupure de courant sur la carte SD du Pi n'est pas garantie couverte par le système de fichiers : voir R-03 (sauvegarde).

| Id | Risque | Gravité | État | Preuve (commande de rejeu) |
|----|--------|---------|------|----------------------------|
| R-01 | Fichier de données (stats, météo, configurations, annonces, veille, archive du calendrier) tronqué par une erreur ou un arrêt en cours d'écriture | haute | prouvé : le helper est testé, et un contrôle interdit toute écriture directe dans `server/app` | `cd server && node ace test --files tests/unit/services/fichier_atomique.spec.ts` puis `node --test scripts/ecritures-atomiques.test.mjs` |
| R-02 | Archive annuelle perdue à la mise à jour de l'image (`RECAP_DIR` hors volume) | haute | prouvé : le code est testé (`recap_dir.spec.ts`) et un contrôle lit le compose résolu | `node --test scripts/compose-prod.test.mjs` |
| R-03 | Perte de `./donnees` (configurations, archives du récap) | haute | non couvert : aucune destination hors du Pi n'est disponible, une copie sur la même carte SD ne protégerait pas | en attente d'une destination (disque externe, autre machine) |
| R-04 | Dépendance vulnérable, secret publié ou faille de code livrés sans alerte | haute | partiel : `securite.yml` (npm audit, gitleaks (commits de la PR, et tout l'historique chaque jour), CodeQL) tourne sur chaque PR et chaque jour, et les actions sont épinglées par SHA ; à rendre obligatoire dans la protection de branche | `node --test scripts/actions-epinglees.test.mjs` ; résultats : onglet Actions, workflow « Sécurité » |
| R-05 | Image cassée déployée seule par Watchtower | haute | partiel : healthcheck et redémarrage de chaque service contrôlés (`scripts/compose-prod.test.mjs`), images aussi étiquetées par SHA et par version | à faire : procédure de retour arrière écrite, puis scriptée |
| R-06 | Lecture sans authentification des agendas et tâches par quiconque atteint le port 8082 | haute | choix assumé (réseau privé) | à documenter : où le port est joignable |
| R-07 | Saturation par absence de limitation de débit | haute | prouvé pour l'API et les photos : nginx limite chaque adresse (API 10 requêtes/s, rafale 40 ; photos 30/s, rafale 100) et répond 429, les fichiers de l'écran ne sont pas limités. Mesuré sur l'image : 120 requêtes simultanées à l'API → 41 acceptées, 79 refusées, reprise après une pause. Reste : l'adresse vue par nginx sur le Pi n'est pas vérifiée (si Docker la masque, la limite devient globale) ; pas de limite sur les connexions ouvertes | `node --test scripts/nginx-limitation.test.mjs` (valeurs, héritage, `nginx -t`) |
| R-08 | Jeton d'administration transmis en clair (HTTP seul) | moyenne | partiel (réseau privé) | à faire |
| R-09 | Conteneurs non durcis (privilèges, capacités, écriture partout) | moyenne | prouvé pour le compose : les trois services sans élévation de privilèges et sans capacité par défaut, serveur et nginx en lecture seule (le lecteur écrit dans son dossier personnel, donc non). Reste hors preuve : nginx et le script d'entrée gardent CHOWN, SETUID, SETGID (nginx aussi NET_BIND_SERVICE, le serveur DAC_READ_SEARCH), liste fermée par le contrôle pour démarrer en root puis passer à un utilisateur ordinaire | `node --test scripts/compose-prod.test.mjs` |
| R-10 | Erreurs de types dans l'image de production (`--ignore-ts-errors` du build) | moyenne | à vérifier | `cd server && npx tsc --noEmit` est déjà en CI |

Le contrôle du compose vérifie aussi que le port du backend reste lié à 127.0.0.1 et qu'aucun secret n'est écrit en clair dans `docker-compose.prod.yml`, `APP_KEY` comprise (R-06, R-08 en partie). En CI, l'absence de Docker fait échouer le contrôle au lieu de l'ignorer.
