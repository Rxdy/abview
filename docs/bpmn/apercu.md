# Aperçu des schémas BPMN

> Généré par le skill `bpmn`. Dans VS Code : aperçu Markdown (Ctrl+Shift+V). Statut et avancement : [avancement.md](avancement.md).

## Terminé (11)

### Afficher l’agenda sur 8 jours

Toutes les minutes, l’écran récupère les événements des 8 prochains jours, les classe par catégorie et les affiche en colonnes.

![Afficher l’agenda sur 8 jours](termine/agenda.svg)

[Fichier BPMN](termine/agenda.bpmn)

### Afficher les fêtes et jours fériés

Tout est calculé côté écran : Pâques, Pentecôte, Carême, Ramadan et les fériés, puis injectés dans la colonne du bon jour avec leur image.

![Afficher les fêtes et jours fériés](termine/fetes.svg)

[Fichier BPMN](termine/fetes.bpmn)

### Fêter les anniversaires

Un événement dont le titre contient « anniversaire » devient une carte festive, et un effet plein écran se lance le jour même.

![Fêter les anniversaires](termine/anniversaires.svg)

[Fichier BPMN](termine/anniversaires.bpmn)

### Afficher et cocher les tâches

Les listes Google Tasks sont lues toutes les minutes ; une tâche cochée à l’écran est mise à jour chez Google et comptée dans les statistiques.

![Afficher et cocher les tâches](termine/taches.svg)

[Fichier BPMN](termine/taches.bpmn)

### Afficher la météo

Le serveur interroge Visual Crossing pour une ville fixe, garde un cache et archive le jour ; l’écran affiche météo courante et prévisions.

![Afficher la météo](termine/meteo.svg)

[Fichier BPMN](termine/meteo.bpmn)

### Basculer entre thème clair et sombre

Le thème devrait suivre le lever et le coucher du soleil ; aujourd’hui il ne change qu’à chaque mise à jour de la météo.

![Basculer entre thème clair et sombre](termine/theme.svg)

[Fichier BPMN](termine/theme.bpmn)

### Rappeler un événement proche

La logique de rappel (1 h et 30 min avant) et la modale existent et sont testées, mais le contrôle n’est jamais déclenché dans l’application.

![Rappeler un événement proche](termine/notifications.svg)

[Fichier BPMN](termine/notifications.bpmn)

### Changer la disposition de l’écran

L’éditeur compose une grille de modules ; l’enregistrement exige un jeton, l’écran relit la configuration active chaque minute.

![Changer la disposition de l’écran](termine/configuration.svg)

[Fichier BPMN](termine/configuration.bpmn)

### Passer en mode veille avec photos

Une commande ou le capteur de présence met l’écran en veille : un mur de photos remplace le tableau de bord.

![Passer en mode veille avec photos](termine/veille.svg)

[Fichier BPMN](termine/veille.bpmn)

### Publier une modification sur le Pi

Une fusion dans dev construit les images modifiées une seule fois, les promeut sans reconstruire, puis Watchtower met le Pi à jour.

![Publier une modification sur le Pi](termine/deploiement.svg)

[Fichier BPMN](termine/deploiement.bpmn)

### Afficher la date, l’heure et l’actualisation

L’écran affiche date et heure en français ; une barre suit le cycle de 5 minutes du serveur et la dernière mise à jour.

![Afficher la date, l’heure et l’actualisation](termine/date-heure.svg)

[Fichier BPMN](termine/date-heure.bpmn)

## Non implémenté (1)

### Récap de fin d’année

Archivage quotidien des tâches et de la météo, puis affichage des cinq diapositives le 1er janvier à l’heure pile.

![Récap de fin d’année](non-implemente/recap-annuel.svg)

[Fichier BPMN](non-implemente/recap-annuel.bpmn)
