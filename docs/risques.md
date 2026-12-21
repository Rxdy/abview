# Registre des risques et preuves

Chaque ligne : un risque, ce qui le supprime ou le limite, et la commande qui le prouve. Un risque sans preuve reste « non couvert ».
Les états : **prouvé** (preuve automatique, rejouable), **partiel** (limité mais pas supprimé), **non couvert**.
Ne jamais décrire ici une méthode d'exploitation : le dépôt est public.

Limite connue de l'écriture atomique : un fichier temporaire suivi d'un `fsync` puis d'un renommage protège d'une erreur ou d'un arrêt du processus.
Une coupure de courant sur la carte SD du Pi n'est pas garantie couverte par le système de fichiers : voir R-03 (sauvegarde).

| Id | Risque | Gravité | État | Preuve (commande de rejeu) |
|----|--------|---------|------|----------------------------|
| R-01 | Fichier de données (stats, météo, configurations, annonces, veille, archive du calendrier) tronqué par une erreur ou un arrêt en cours d'écriture | haute | prouvé : le helper est testé, et un contrôle interdit toute écriture directe dans `server/app` | `cd server && node ace test --files tests/unit/services/fichier_atomique.spec.ts` puis `node --test scripts/ecritures-atomiques.test.mjs` |
| R-02 | Archive annuelle perdue à la mise à jour de l'image (`RECAP_DIR` hors volume) | haute | partiel : le code est testé (`recap_dir.spec.ts`), la valeur du compose ne l'est pas | à faire : contrôle du compose de production en CI |
| R-03 | Perte de `./donnees` (configurations, archives du récap) | haute | non couvert | à faire : sauvegarde et restauration testée |
| R-04 | Dépendance vulnérable ou secret publié, déployé sans alerte | haute | non couvert (Dependabot seul) | à faire : `npm audit`, gitleaks, CodeQL dans un workflow dédié |
| R-05 | Image cassée déployée seule par Watchtower | haute | partiel : healthchecks dans le compose, images aussi étiquetées par SHA et par version | à faire : procédure de retour arrière écrite, puis scriptée |
| R-06 | Lecture sans authentification des agendas et tâches par quiconque atteint le port 8082 | haute | choix assumé (réseau privé) | à documenter : où le port est joignable |
| R-07 | Saturation par absence de limitation de débit | haute | non couvert | à faire |
| R-08 | Jeton d'administration transmis en clair (HTTP seul) | moyenne | partiel (réseau privé) | à faire |
| R-09 | Conteneurs non durcis : ni `no-new-privileges`, ni `cap_drop`, ni système de fichiers en lecture seule ; nginx tourne en root | moyenne | partiel : seul le serveur tourne sous `node`, après un `chown` des volumes | à faire |
| R-10 | Erreurs de types dans l'image de production (`--ignore-ts-errors` du build) | moyenne | à vérifier | `cd server && npx tsc --noEmit` est déjà en CI |
