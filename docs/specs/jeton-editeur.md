# Jeton d'administration dans l'éditeur

L'éditeur (`/editeur`) envoie le jeton d'administration (`ABVIEW_ADMIN_TOKEN`) pour enregistrer une disposition ou régler la veille. Le jeton est demandé à l'ouverture et gardé dans `sessionStorage` (clé `abview-jeton-admin`) :

- il reste dans l'onglet qui l'a saisi et disparaît à sa fermeture ; il n'est jamais écrit sur le disque ni envoyé ailleurs que dans l'en-tête `Authorization` ;
- l'éditeur ne s'ouvre pas sur le navigateur du kiosque : le jeton n'y est jamais saisi ;
- aucune donnée venant d'un service externe (Google Agenda, Tâches, météo) n'est interprétée comme du HTML par l'application : les descriptions d'événements s'affichent comme du texte (`utils/texte.ts`).

Si l'application devait un jour afficher du HTML venu d'ailleurs, passer le jeton en mémoire seulement (redemandé au rechargement).
