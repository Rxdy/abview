# Aperçu des schémas BPMN

> Généré par le skill `bpmn`. Dans VS Code : aperçu Markdown (Ctrl+Shift+V). Statut et avancement : [avancement.md](avancement.md).

## Terminé (16)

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

### Afficher les tâches

Les listes Google Tasks sont lues toutes les minutes ; les tâches terminées côté Google sont comptées dans les statistiques.

![Afficher les tâches](termine/taches.svg)

[Fichier BPMN](termine/taches.bpmn)

### Afficher la météo

Le serveur interroge Visual Crossing pour une ville fixe, garde un cache et archive le jour ; l’écran affiche météo courante et prévisions.

![Afficher la météo](termine/meteo.svg)

[Fichier BPMN](termine/meteo.bpmn)

### Basculer entre thème clair et sombre

Le thème est clair le jour et sombre la nuit, d’après le lever et le coucher du soleil donnés par la météo ; il est recalculé au démarrage puis chaque minute.

![Basculer entre thème clair et sombre](termine/theme.svg)

[Fichier BPMN](termine/theme.bpmn)

### Récap de fin d’année

Archivage quotidien des tâches et de la météo, puis le 1er janvier à l’heure pile, affichage des diapositives des seuls modules présents sur le tableau de bord.

![Récap de fin d’année](termine/recap-annuel.svg)

[Fichier BPMN](termine/recap-annuel.bpmn)

### Changer la disposition de l’écran

L’éditeur compose une grille de modules ; l’enregistrement exige le jeton d’administration (voir « Protéger les actions d’administration »), l’écran relit la configuration active chaque minute.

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

### Composer l’écran dans l’éditeur

On place les modules sur une grille 12×8 par glisser-déposer ; ils se poussent entre eux, et l’enregistrement reste bloqué tant que la disposition est invalide.

![Composer l’écran dans l’éditeur](termine/editeur.svg)

[Fichier BPMN](termine/editeur.bpmn)

### Afficher un QR code

Le module encode un texte réglé dans l’éditeur (adresse, Wi-Fi) en QR code sombre sur fond clair, dans les deux thèmes.

![Afficher un QR code](termine/qr.svg)

[Fichier BPMN](termine/qr.bpmn)

### Afficher un compte à rebours

Le module compte les jours jusqu’à une date réglée dans l’éditeur et se met à jour chaque minute.

![Afficher un compte à rebours](termine/rebours.svg)

[Fichier BPMN](termine/rebours.bpmn)

### Protéger les actions d’administration

Écrire (configurations, veille, journaux) et lire les journaux ou les statistiques de l’année passée demandent le jeton ABVIEW_ADMIN_TOKEN. L’éditeur le saisit une fois par session de navigation.

![Protéger les actions d’administration](termine/administration.svg)

[Fichier BPMN](termine/administration.bpmn)

### Se recharger sur une nouvelle version

À la fin de chaque cycle, l’écran compare son fichier de code à celui du serveur et se recharge seul si une version plus récente est en ligne, au plus une fois toutes les 5 minutes.

![Se recharger sur une nouvelle version](termine/rechargement.svg)

[Fichier BPMN](termine/rechargement.bpmn)

## Partiel (1)

### Rappeler un événement proche

Toutes les minutes, l’écran repère les événements qui commencent dans 1 h ou 30 min et affiche une fenêtre de rappel de 20 s. Les rappels à l’écran sont coupés en attendant le rappel sonore.

![Rappeler un événement proche](partiel/notifications.svg)

[Fichier BPMN](partiel/notifications.bpmn)
