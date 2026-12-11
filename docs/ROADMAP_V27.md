# Feuille de route d'AbView

*État au 01/12/2026. Le fichier garde son ancien nom (`ROADMAP_V27.md`) pour ne pas casser les liens. L'historique complet est dans `CHANGELOG.md` ; le suivi détaillé des tâches restantes est dans l'issue #132 (« plan »).*

## Livré

| Version | Contenu |
|---|---|
| v2.4 | Récap annuel : 5 slides, endpoint `/recap`, archivage automatique au changement d'année |
| v2.5 | Images de fond des fêtes (12 catégories, jour et nuit) |
| v3.2 | Refonte graphique complète (jour et nuit), police Nunito |
| v3.3 à v3.5 | Kiosque qui se recharge seul à chaque déploiement, actualisation en 30 s, une seule horloge d'actualisation ; postes de travail, poubelle, périscolaire et cantine publiés par `planning-relay` dans l'agenda |
| **v3.6** | **Grille et modules** : l'écran est une grille de 12 × 8 cases remplie de modules (agenda, météo, tâches, photos) avec leurs variantes de taille |
| | **Configurations** : plusieurs dispositions nommées enregistrées sur le serveur ; l'écran lit la configuration active chaque minute (écriture avec `ABVIEW_ADMIN_TOKEN`) |
| | **Éditeur** (`/editeur`) : glisser-déposer, clavier, aperçu (`/apercu`), enregistrement et activation |
| | **Photos** : module alimenté par abflow, tirage au hasard selon l'orientation de l'emplacement |
| | **Mode veille** : mur de photos, activé par `make veille-on` / `veille-off` (`GET/PUT /veille`) |
| **v3.7** | Veille : galerie de sept grands cadres ; toutes les photos changent ensemble toutes les 30 s, jamais deux fois la même à l'écran |
| **v3.7.1** | Photos réduites à 1600 px par le serveur et gardées sur disque (les originaux saturaient le Raspberry Pi) |
| **v3.8** | 0 faille connue (165 alertes Dependabot corrigées, AdonisJS 7), Node 26, dépendances à jour, publication par version |

## À faire

Le suivi vit dans les issues GitHub (https://github.com/Rxdy/abview/issues). Annonces vocales de speak : livrées (lecteur, rappels d'agenda, vocaux) ; les points restants sont dans #209 et les essais sur appareils réels dans https://github.com/Rxdy/speak/issues.

Le plan de suivi #132 regroupe les issues en lots. Les processus (schémas dans `docs/bpmn`, jalon « Tous les processus terminés ») :

| Sujet | Issue | Échéance ou remarque |
|---|---|---|
| Récap annuel : repli si données manquantes, essai réel | #109 | **avant le 1er janvier 2027** |
| Rappels d'événements proches | #110 | avec le récap |
| Fêtes : Pentecôte, Ramadan, Mardi gras, Saint-Valentin, fête des mères | #103, #114 | même fichier (`holidays.ts`) |
| Veille déclenchée par un capteur de présence | #115 | fait : radar LD2410C en USB, service `abview-veille` sur le Pi, script versionné dans `scripts/capteur-presence` |
| Horaires : source automatique à la place de `horaires.json` | #117 | faite : le planning vient de `planning-relay` (agenda Google), la route `/horaires` est retirée |

Et le travail de fond : sécurité, découpage des gros fichiers (règle des 500 lignes), couverture de test et seuils en CI, mise à jour des documents.

## Ce qui n'est plus d'actualité
Les estimations de temps et le plan de déploiement « v2.7 » de l'ancienne version de ce fichier : le correctif `/recap`, l'archivage des données annuelles et les images des fêtes sont faits.
