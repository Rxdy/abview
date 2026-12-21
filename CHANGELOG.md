# Changelog — AbView

Toutes les modifications notables de ce projet sont documentées dans ce fichier.

Format basé sur [Keep a Changelog](https://keepachangelog.com/fr/1.0.0/).
Versionnage selon [Semantic Versioning](https://semver.org/lang/fr/).

---

## [Unreleased]

---

## [v3.9.0] — 2026-12-21

### Sécurité
- **Retour arrière** : le workflow « Retour arrière » remet en production une version publiée (`vX.Y.Z`) sans rien reconstruire, avec un mode essai ; procédure et limites dans `docs/retour-arriere.md`
- **Preuves rejouables** : `make preuves` rejoue toutes les preuves du registre des risques (un test sauté est rapporté comme non rejoué), `make preuve ID=R-07` en rejoue une seule
- **Jeton d'écriture strict** : seul `Authorization: Bearer <jeton>` est accepté, un jeton nu est refusé ; un test parcourt toutes les routes d'écriture et vérifie qu'aucune ne répond sans jeton
- **Build du serveur sans `--ignore-ts-errors`** : une erreur de type fait échouer la construction de l'image
- **Limitation de débit** : nginx limite l'API (10 requêtes/s par adresse, rafale de 40) et les photos (30/s, rafale de 100) et répond 429 au-delà ; l'écran lui-même n'est pas limité
- **Conteneurs durcis** : aucun service ne peut s'élever en privilèges ni garder de capacité par défaut ; le serveur et nginx ont un système de fichiers en lecture seule (écriture dans les volumes et `/tmp` seulement). Le contrôle du compose le vérifie

### Ajouté
- **Rappel et veille** : un rappel qui sonne coupe la veille de l'écran, comme si le capteur détectait quelqu'un (30 s, le délai du capteur), au lieu de rester caché derrière le mur de photos
- **Annonces à l'écran et rappels d'agenda vocaux** : quand le lecteur va parler, il prévient AbView (`POST /annonces/:id/dite`) ; l'écran coupe la veille et affiche la modale (30 s) avant la voix, devant un rappel d'agenda éventuel. `GET /annonces/affichage` (lecture libre) ne rend que les annonces dites depuis moins d'une minute. Le serveur dépose lui-même les rappels d'agenda (à 60 et 30 minutes pile, le serveur évaluant les seuils chaque seconde et disant le délai réel en cas de retard, hors postes de travail et périscolaire ; la poubelle suit la même règle, son événement étant placé à 20 h ; silence de 22 h à 8 h)
- **Lecteur d'annonces vocales** (`scripts/lecteur-annonces/`, conteneur Python, service `lecteur` du compose de production) : il relève les annonces (`GET /annonces`), les lit avec Piper sur la carte son USB (conteneur non privilégié), prévient le service speak par un webhook signé (HMAC, nouvel identifiant à chaque tentative) pour les annonces dont la clé commence par `speak:`, puis les marque lues. Une panne après la lecture fait relire l'annonce plutôt que de perdre le « joué ». Un petit son précède chaque annonce. Si speak est injoignable, le « joué » est retenté sans bloquer la file. Voir `docs/specs/lecteur-annonces.md`
- **Annonces vocales (webhook)** : un service externe dépose un texte (`POST /annonces`, 300 caractères au plus, priorité normale ou haute, valable 10 s à 24 h, 600 s par défaut) avec son propre jeton `ABVIEW_ANNONCES_TOKEN`, qui ne donne aucun autre droit. Le lecteur du Pi relève les annonces à dire (`GET /annonces`) et les marque lues (`POST /annonces/:id/lue`) avec le jeton d'administration. Une clé facultative évite les doublons quand l'émetteur réessaie ; au-delà de 50 annonces en attente, le dépôt est refusé (429). La file survit au redémarrage. nginx relaie la nouvelle route. Le lecteur sur le Pi (Piper) reste à écrire
- **Module QR code** : un texte (adresse, Wi-Fi) devient un QR code, points sombres sur fond clair dans les deux thèmes, plusieurs exemplaires possibles (trois au plus)
- **Module compte à rebours** : les jours restants jusqu'à une date, « C'est aujourd'hui ! » le jour même, « Terminé » ensuite, mis à jour chaque minuit

### Corrigé
- **Récap annuel** : le titre et les données prennent l'année du jour de l'ouverture, plus celle du chargement de la page (un kiosque allumé en décembre affichait « Rétrospective 2025 » le 1er janvier). Les nombres absurdes reçus (NaN, négatifs) deviennent 0 au lieu de s'afficher, et le serveur journalise la source vide (tâches, météo ou événements)
- **Journaux** : plus de journal par tâche ni de réponse météo complète (les titres des tâches n'ont rien à faire dans les journaux du serveur), plus de journaux de débogage côté écran
- **Statistiques de fin d'année** : le 31 décembre, rien n'est plus archivé en avance (une tâche terminée le soir était perdue et l'archive de l'année pouvait être écrasée le 1er janvier). Les statistiques de l'année écoulée sont archivées dès le passage à la nouvelle année, à minuit pile ou à la première lecture du récap, sans jamais écraser une archive existante ; la météo du 1er janvier est datée du jour local (et non de la veille en UTC) (#190)
- **Agenda** : le tableau des événements n'est plus remplacé à chaque relève quand rien n'a changé, et les événements terminés sortent toujours de l'écran à la minute suivante (#192)
- **Récap annuel** : suit le thème jour/nuit (fonds, textes et teintes des cinq diapos issus des jetons de couleur, teintes plus sombres le jour pour rester lisibles)
- **Calendrier** : le minuteur d'une heure des anniversaires s'arrête quand le module disparaît
- **Rappels** : la fenêtre de rappel ne reste plus affichée indéfiniment sur l'écran. Le compte à rebours de 20 s repart à chaque rappel, y compris quand un rappel de la file d'attente prend la suite. Les rappels à l'écran sont coupés (`RAPPELS_VISUELS_ACTIFS` dans `client/src/config/rappels.ts`) en attendant le rappel sonore (#178)
- **Éditeur** : deux exemplaires d'un module aux mêmes réglages saisis dans un ordre différent sont maintenant reconnus comme identiques

### Sécurité
- **cross-spawn 7.1.2** (client) et **minimatch 11.0.10** (client et serveur) : failles corrigées

### Modifié
- **Plus de Doppler** : les secrets viennent d'un fichier `.env` à côté du compose (`.env.example` liste toutes les variables). `make run`, `make prod` et `make get-token` ne passent plus par Doppler ; `make get-token` écrit `GOOGLE_REFRESH_TOKEN` dans `.env`. `GOOGLE_ACCESS_TOKEN`, que le serveur ne lisait pas, et `server/scripts/refresh_token.ts` sont retirés
- **Racine du dépôt rangée** : documents sous `docs/` (dont `specs/` et `TODO`), fichiers Docker sous `docker/`, scripts sous `scripts/` ; le `package.json` de la racine est retiré
- **Fenêtre de rappel** : refaite avec les jetons de la refonte (titre en grand, heure en accent, lieu, description, barre de progression fine), sans libellé « Rappel », et le voile derrière est léger pour garder l'écran lisible, jour et nuit
- **Récap annuel** : il suit le tableau de bord. Chaque module présent donne ses diapositives (agenda : événements ; tâches : tâches puis utilisateurs ; météo : climat), un module absent n'en donne pas, et une même diapositive n'apparaît qu'une fois même si le module est placé plusieurs fois. La liste est figée à l'ouverture du récap. Photos, QR code et compte à rebours n'ont pas de récap
- **Dépendances** : googleapis 191, plus les montées mineures du client, du serveur et des actions GitHub

### Retiré
- **Route de mise à jour des tâches** : inutilisée par l'écran, retirée du serveur et du client

---

## [v3.8.0] — 2026-11-16

### Sécurité
- **0 faille connue** : les 165 alertes Dependabot sont corrigées (dont 5 critiques). Le serveur passe à **AdonisJS 7** (core 7.6, auth 10, lucid 22, cors 3, vine 4), seule version où les failles de `@adonisjs/http-server` et `@adonisjs/bodyparser` sont corrigées

### Modifié
- **Node 26** pour l'image et la CI (AdonisJS 7 demande Node 24 ou plus)
- **Dépendances à jour** : googleapis 190, vite 7.3, vitest 5, jsdom 31, vue 3.5
- **Publication par version** : les images sont construites **une seule fois**, à la fusion dans `dev` (seuls les services dont les sources ont changé), puis promues par étiquettes sans être reconstruites : `staging` (fusion dans `staging`), `prod` et `latest` (fusion dans `main`). Une version (`scripts/release.sh X.Y.Z`) pose le tag `vX.Y.Z` sur `main` ; la CI crée alors la Release GitHub, sans rien reconstruire

---

## [v3.7.1] — 2026-11-08

### Corrigé
- **Photos** : les photos sont réduites à 1600 pixels sur leur grand côté par le serveur (une seule fois, puis gardées dans `donnees/cache-photos`). Les originaux de téléphone (jusqu'à 5712 × 4284 et 12 Mo) saturaient le Raspberry Pi, qui en décode sept à la fois : charge de 30 et redémarrages en boucle avec le mur de sept cadres

---

## [v3.7.0] — 2026-11-08

### Modifié
- **Mode veille** : le mur de cinq cadres est remplacé par une galerie de sept grands cadres (quatre paysages, trois portraits ; styles doré, noir, noyer et arche), qui couvre tout l'écran, avec deux appliques de tableau en laiton
- **Photos** : tous les cadres changent de photo en même temps, toutes les 30 secondes (avant : chacun à son rythme), avec un seul tirage pour tout le mur : jamais deux fois la même photo à l'écran quand la bibliothèque est assez fournie

### Corrigé
- **Photos** : les adresses de photos en `.jpg` répondaient 404 derrière nginx (prises pour des fichiers statiques), les cadres restaient vides en production

---

## [v3.6.0] — 2026-11-08

### Ajouté
- **Grille et modules** : l'écran est une grille de 12×8 cases remplie par des modules (agenda, météo, tâches, photos), chacun avec ses variantes de taille et de contenu
- **Configurations** : plusieurs dispositions nommées, enregistrées sur le serveur ; l'écran lit la configuration active chaque minute (lecture libre, écriture avec `ABVIEW_ADMIN_TOKEN`)
- **Éditeur** (`/editeur`) : glisser-déposer, flèches et suppression au clavier, aperçu du rendu (`/apercu`), enregistrement et activation d'une configuration
- **Photos** : module alimenté par abflow (`ABFLOW_URL`, `ABFLOW_API_KEY`), photos tirées au hasard dans toute la bibliothèque selon l'orientation de l'emplacement ; une seule photo en mode permanent
- **Mode veille** : mur de cinq cadres (quatre portraits, un paysage, formes arche et ovale), activé par `make veille-on` / `make veille-off`, état servi par `GET/PUT /veille`

### Modifié
- Les tâches s'affichent en fondu automatique ; les cartes s'adaptent au contenu disponible

### À savoir
- Nouvelles variables : `ABFLOW_URL`, `ABFLOW_API_KEY`, `ABVIEW_ADMIN_TOKEN` ; nouveau volume `./donnees` (configurations)
- Écran 16:9 uniquement

---

## [v3.5.2] — 2026-11-07

### Corrigé
- **Tâches** : les listes sans tâche ne s'affichent plus (retour sur le changement de la v3.4.0) ; une liste apparaît avec sa première tâche, à la vitesse d'actualisation rapide

---

## [v3.5.1] — 2026-11-07

### Corrigé
- **Calendrier** : la couleur de la catégorie Cantine, trop proche de celle du Travail, passe de l'indigo au brun sable

---

## [v3.5.0] — 2026-11-07

### Ajouté
- **Agenda** : catégorie Cantine (indigo) pour la cantine des enfants, publiée par planning-relay d'après le portail de l'école

### Modifié
- **Calendrier** : les cartes de travail affichent de nouveau l'étiquette « Travail » et ont la même structure que les autres cartes (Garde, Périscolaire…) : trois niveaux, étiquette avec le poste à droite, nom, horaire

---

## [v3.4.0] — 2026-11-07

### Ajouté
- **Tâches** : une liste qu'on vient de créer s'affiche tout de suite, avant sa première tâche (avant, elle restait invisible tant qu'elle était vide)
- **Agenda** : catégorie Périscolaire (lime) pour les inscriptions des enfants publiées par planning-relay ; test : chaque catégorie doit avoir ses couleurs CSS

### Modifié
- **Actualisation plus rapide** : un événement ajouté dans Google Agenda ou une tâche ajoutée dans Google Tasks apparaît à l'écran en 1 minute au plus (avant : jusqu'à 6 minutes). Cycle de la page de 60 à 30 s, cache serveur de l'agenda de 5 min à 30 s, celui des tâches de 5 min à 60 s ; les listes de tâches sont lues en parallèle ; des requêtes simultanées partagent un seul appel à Google
- **Version** : le numéro affiché dans le pied de page et l'étiquette de l'image Docker viennent du titre le plus récent de ce fichier ; `client/package.json` doit rester aligné (un test le vérifie)

---

## [v3.3.0] — 2026-11-07

### Ajouté
- **Kiosque** : la page se recharge toute seule quand une nouvelle version est déployée (vérifiée après chaque actualisation, jamais plus d'un rechargement toutes les 5 minutes)
- **Calendrier** : la poubelle prend la couleur du bac (jaune ou noir), avec un liseré clair en mode sombre ; contraste testé dans les deux thèmes
- **Calendrier** : poste (Matin, Soir, Nuit) en pastille dans le coin droit de la carte
- **Agenda** : les postes de travail et la poubelle sont publiés par planning-relay dans Google Agenda ; couleur Paon (7) → catégorie Travail ; horaires fixes de Léa ; couleur Mandarine (6) → Rendez-vous

### Modifié
- **Calendrier** : cartes de travail compactes (plus d'étiquette « Travail », nom et poste sur une ligne, horaire dessous ; une seule ligne sans poste)
- **Calendrier** : colonne du jour contrastée avec les cartes Travail
- **Pied de page** : une seule horloge d'actualisation ; « dernière à » affiche l'heure de fin du dernier rechargement réussi de l'écran, et « échec, dernière réussie à » quand une source est en panne
- **Images Docker** : en plus de `latest` et du SHA, chaque image est publiée avec le numéro de version de l'app (`:3.3.0`)

### Corrigé
- **Tâches** : une liste sans couleur attitrée ne prend plus une couleur réservée (le rose de Julie était donné à « Action »)
- **Actualisation** : chaque module rechargeait ses données sur son propre minuteur et remettait la barre à zéro ; seule la barre pilote maintenant le cycle

---

## [v3.2.0] — 2026-10-10

### Modifié
- **Interface** : refonte graphique complète sur le modèle « D · Mélange » (jour et nuit), voir `docs/specs/refonte-graphique.md`
- **En-tête** : plus bas, logo AbView, pilule date/heure centrée, nom du foyer à droite
- **Agenda** : jours en cartes, aujourd'hui en bleu, événements en cartes pastel par catégorie (travail, garde, sport, santé, poubelle, anniversaire, fêtes) ; images des anniversaires et fêtes conservées sous un voile
- **Météo** : carte unique, détails sur 2 colonnes, prévisions 4 jours en ligne
- **Tâches** : cartes à en-tête plein couleur (nom centré, compteur), cases de la couleur de la liste, échéances en pastilles ; défilement inchangé
- **Pied de page** : barre d'actualisation fine, version lue dans `package.json`
- **Police** : Nunito, servie en local

### Corrigé
- **Pied de page** : la version affichée (figée à v2.6.1) suit maintenant `package.json`
- **Météo** : nuages des icônes invisibles sur fond clair

---

## [v2.6.2] — 2026-05-05

### Corrigé
- **Calendrier** : Événements à heure fixe (Caroline, Luis, Rudy) disparaissent maintenant à l'heure de fin exacte, pas à minuit du jour suivant
- **Calendrier** : Support des shifts qui traversent minuit (ex: Luis 21h00-05h00) - affichés correctement les deux jours
- **Calendrier** : Filtre temporel stricte (>) utilisé à la place de (>=) pour éviter d'afficher les événements passés
- **Calendrier** : Ajout du filtrage même-jour basé sur l'heure actuelle pour plus de robustesse
- **Calendrier** : Défilement automatique fluide avec pauses naturelles en haut/bas et pas de saut brusque

### Ajouté
- **Interface** : Scroll vertical pour les colonnes calendrier quand trop d'événements (comme avec les tâches)
- **Tests** : 30 tests de couverture robuste pour les événements passés, shifts minuit-travers, et auto-scroll
- **Robustesse** : Appels à `equalizeEventHeights()` et `initAutoScroll()` dès le chargement + sur changement d'événements

### Modifié
- Délai de scroll augmenté de 30ms à 50ms pour animation plus douce
- Durée des pauses de scroll réduite de 2s à 1.5s pour meilleure fluidité

---

## [v2.6.1] — 2026-04-27

### Corrigé
- **Annual Recap** : AnnualRecapWrapper utilise maintenant annualRecapStore correctement
- **Annual Recap** : EventsSlide corrigé (champs événements + intervalle 15s par mois)
- **Annual Recap** : WeatherSlide utilise tempMax pour calculer jour le plus froid/chaleureux
- **Archivage automatique** : Correction critique - archivage maintenant déclenché au changement d'année (pas seulement 31 décembre)
- **Archivage météo** : Archivage automatique des stats météo au changement d'année

### Modifié
- Mise à jour PENDING_WORK.md et AUDIT_WRAP_ANNUEL.md pour refléter l'état actuel

### Ajouté
- Nouveau logo AbView dans le header et favicon
- 7 intervalles de couleur (gradient bleu→rouge) pour les températures météo

### Corrigé
- Centrage des titres d'événements spéciaux (jours fériés / anniversaires) sur les cartes calendrier
- Cycle de planning de Caroline basé sur ancre de date (anchor-based shift cycle)
- Suppression des doublons d'événements Google Calendar
- Évitement des doublons entre planning local et Google Calendar
- Correction des cycles de travail de Luis et Caroline
- Fix session Chromium périmée au lancement `make prod`

---

## [v2.5.0] — 2026-01-30

### Ajouté
- Fonds visuels thématiques pour les jours fériés dans le CalendarModule (Noël, Pâques, Ramadan, etc.)
- Filtrage amélioré des événements calendrier

### Modifié
- Mise à jour des audits de sécurité (packages)

---

## [v2.4.0] — 2026-01-21

### Ajouté
- **Système de Bilan Annuel (Annual Recap)** — récapitulatif de fin d'année automatisé
  - Slide UserStats : classement des utilisateurs par productivité
  - Slide Tasks : bilan des tâches accomplies
  - Slide Weather : statistiques météo annuelles
  - Slide Events : événements marquants de l'année
  - Slide Celebration : écran de clôture festif
- Archivage automatique des données déclenché le 31 décembre
- Navigation entre 5 slides dans le bilan annuel
- Couverture de tests portée à 95%+ (vues, stores, composables, icônes)

### Modifié
- `getRecapData` utilise désormais les données archivées de l'année précédente

---

## [v2.3.0] — 2026-01-01

### Ajouté
- **Système d'anniversaire complet avec effets visuels**
  - Détection automatique des anniversaires dans Google Calendar
  - 200 confettis + 25 ballons animés
  - Répétition automatique toutes les 10 minutes le jour J
  - Raccourcis clavier : `Ctrl+Alt+B` (test), `Ctrl+Shift+B` (arrêt)
- 5ème jour de prévision météo + affichage du jour de la semaine
- Curseur souris masqué en mode production (écran kiosque)

### Corrigé
- Boucle infinie de l'effet anniversaire (validation de date + anti-re-déclenchement)
- Effet confetti absent en production
- Désactivation complète des Vue Devtools en production
- Affichage des heures pour les événements ponctuels, couleurs distinctes (bleu planning, vert calendrier)
- Hiérarchie des tâches : organisation parent-enfant, cases à cocher masquées pour les parents
- Synchronisation des tâches et mise à jour de la barre de progression
- Défilement automatique des listes de tâches après chargement
- URLs API corrigées (développement et production)
- Dépendances circulaires résolues + mise en cache implémentée

### Infrastructure
- Nettoyage Docker : suppression du service client v1

---

## [v1.3.0] — 2025-12-15

### Ajouté
- **Barre de progression** pour le suivi visuel des tâches

### Corrigé
- Augmentation du maxResults Google Tasks : 10 → 100
- Correction de la date courante dans le module météo
- Corrections diverses du module tâches

---

## [v1.2.0] — 2025-12-10

### Ajouté
- **Gestionnaire d'application** : kill Chromium + écran de chargement au démarrage
- Gestion des logs d'erreur améliorée

### Corrigé
- Heure des notifications et gestion de la mise en veille de l'écran
- Installation de `jq` dans les scripts de déploiement
- Processus `pkill` pour nettoyage propre

---

## [v1.1.0] — 2025-12-08

### Ajouté
- **Système de logs** : enregistrement des événements applicatifs
- **Interface de contrôle et visualisation des logs**

### Corrigé
- Curseur souris (kiosque)
- Thème clair/méteo synchro avec l'heure

---

## [v1.0.0] — 2025-12-07

### Ajouté
- **Contrôle de l'écran** : mise en veille et réveil selon horaires configurés
- Notifications sonores
- Défilement horizontal des listes de tâches longues

### Corrigé
- Module calendrier (planning Caroline, calcul des tailles)
- Module tâches (couleurs, défilement)
- Vérification du thème clair/sombre
- Module météo
- Curseur + horaires de veille
- Amélioration responsive générale, taille de texte, cartes événements

---

## [v0.2.0] — 2025-11-21

### Ajouté
- Améliorations de l'interface responsive
- Test de notifications
- Calcul dynamique de la taille des modules

### Corrigé
- Icônes du calendrier
- Intervalle de rafraîchissement des données

---

## [v0.1.0] — 2025-09-11

### Ajouté
- **Initialisation du projet AbView**
- Application Vue 3 + TypeScript (frontend)
- Backend AdonisJS avec intégration Google Calendar & Google Tasks
- Module calendrier (événements Google Calendar)
- Module tâches (Google Tasks)
- Module météo
- Infrastructure Docker + Docker Compose
- Makefile pour déploiement et gestion
- Arrêt gracieux (graceful shutdown)
