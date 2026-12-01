# Travaux en attente — AbView

*État de `dev` au 01/12/2026. Ce fichier ne garde que ce qui reste à faire ; le détail, issue par issue, est dans le plan de suivi #132 et dans les issues citées. L'historique de ce qui est livré est dans `CHANGELOG.md`.*

## Livré (anciennement « en attente »)
- **Récap annuel (v2.4)** : slides, store, endpoint `/recap` avec `listPastYearEvents()`, archivage automatique des tâches, de la météo et des événements au changement d'année.
- **Images des fêtes (v2.5)** : les 12 images (jour et nuit) existent et sont branchées ; un test exige une image par fête.

## Reste à faire

### Récap annuel — avant le 1er janvier 2027 (#109, #110)
- **Repli si une source est vide** : aucun message n'est prévu aujourd'hui quand les événements, les tâches ou la météo manquent pour une slide.
- **Essai en conditions réelles** : le récap ne s'est jamais affiché un 1er janvier. L'essayer avec une date forcée et des données d'une vraie année.

### Fêtes (#114, #103)
Pentecôte (dimanche au lieu du lundi), dates du Ramadan approximatives, fêtes absentes (Mardi gras, Saint-Valentin, fête des mères). Voir `AUDIT_EVENTS_SPECIAUX.md`.

### Autres processus (#115, #117)
- **Veille par capteur de présence** (#115) : en service sur le Pi (radar LD2410C en USB, service `abview-veille`), script et unité versionnés dans `scripts/capteur-presence` (`specs/capteur-presence.md`). Reste une idée : envoyer `valideSecondes` pour que la veille expire si le service s'arrête.
- **Horaires** (#117) : fait. Le planning est publié dans l’agenda par `planning-relay` (autre dépôt) ; la route `/horaires`, `horaires.json` et le code de transformation sont retirés. La garde alternée et « Echange enfants » ne sont plus affichés (échange abandonné ; garde alternée à publier par `planning-relay` si on la veut).
