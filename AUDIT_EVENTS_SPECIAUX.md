# Audit des événements spéciaux (jours fériés et fêtes)

*État de `dev` au 01/12/2026. Fichiers : `client/src/utils/holidays.ts` (dates), `client/src/utils/categories.ts` (image par catégorie), `scripts/cartes/generer.mjs` (génération des images).*

## Ce qui existe

### Calculs de dates (`holidays.ts`)
- `calculateEasterDate(year)` : Pâques, algorithme de Gauss.
- `calculateRamadanDates(year)` et `calculateRamadanStart(year)` : Ramadan, **approximation lunaire** (voir « Écarts connus »).
- `calculateLentStart(year)` : début du Carême.
- `getFrenchHolidays(year)` : **toutes** les fêtes de l'année, fériés comme fêtes religieuses (début du Carême, début et fin du Ramadan) et Halloween.
- `getAllSpecialEvents(year)` : simple alias de `getFrenchHolidays`.
- `isHoliday(date)` : la fête d'un jour donné (jour et mois, sans l'année), sinon `null`.

### Fêtes couvertes et leur image
| Fête | Catégorie | Image (`assets/card/{light,dark}/`) |
|---|---|---|
| Jour de l'An | `newyear` | `newyear.webp` |
| Pâques, lundi de Pâques | `easter` | `paques.webp` |
| Fête du Travail | `labor` | `labor.webp` |
| Victoire 1945, Armistice 1918 | `victory`, `armistice` | `memorial.webp` (commune) |
| Fête Nationale | `bastille` | `bastille.webp` |
| Ascension, Assomption, Toussaint | `catholic` | `catholique.webp` |
| Pentecôte | `pentecote` | `pentecote.webp` |
| Halloween | `halloween` | `halloween.webp` |
| Noël | `christmas` | `christmas.webp` |
| Début du Carême | `lent` | `careme.webp` |
| Début et fin du Ramadan | `ramadan` | `ramadan.webp` |
| Anniversaires | `birthday` | `anniversaire.webp` |

Les 12 images existent en version jour et nuit et sont branchées. Le test « toutes les catégories de `getFrenchHolidays` ont une image jour et nuit » (`holidays.spec.ts`) échoue si une fête n'en a pas.

### Tests
`holidays.spec.ts` (36 tests) couvre les calculs de dates et le lien avec les images ; `categories.spec.ts` couvre le choix de l'image.

## Écarts connus (suivis dans des issues)
- **Pentecôte** (#103) : le code calcule Pâques + 49 jours, soit le **dimanche** de Pentecôte, alors que le jour férié est le **lundi** (Pâques + 50). Le commentaire dit l'inverse du calcul.
- **Ramadan** (#114) : dates par approximation lunaire, un à deux jours d'écart possibles. Piste : le calendrier `islamic-umalqura` de `Intl.DateTimeFormat`.
- **Fêtes absentes** (#114) : Mardi gras, Saint-Valentin, fête des mères.

## Recommandations
1. Traiter #114 et #103 ensemble (même fichier).
2. Pas de cache à ajouter : les calculs sont instantanés.
