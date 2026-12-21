# Retour arrière et versions

Une image cassée peut arriver en production toute seule (Watchtower suit `:latest`). Le retour arrière remet en production une
version déjà publiée, sans rien reconstruire.

## Publier une version (à chaque fusion dans `main`)

Une version est la seule chose qui protège une image du nettoyage hebdomadaire (14 jours) et qui permet d'y revenir.
Après chaque fusion `dev` → `main` :

1. mettre la section `## [vX.Y.Z]` en tête de `CHANGELOG.md` (dans la PR, avant la fusion) ;
2. sur `main` à jour : `make release V=X.Y.Z` (tag `vX.Y.Z`) ;
3. la CI pose le tag de version sur les images et crée la release GitHub avec le manifeste.

Versions existantes : `gh release list`. `v3.8.1` est le point de retour d'avant le lot sécurité (21/12/2026).

## Revenir à une version

1. GitHub → Actions → **Retour arrière** → *Run workflow*, version `vX.Y.Z`, **essai coché** : le workflow vérifie que la version existe et que
   toutes ses images sont encore là, sans rien changer.
2. Relancer avec l'essai **décoché** : `prod` et `latest` sont reposés sur les images de la version ; Watchtower met le Pi à jour sous 5 minutes.
3. Vérifier : `make check-remote`, l'écran du kiosque.

En ligne de commande : `gh workflow run "Retour arrière" -f version=v3.8.1 -f essai=false`.

## Limites à connaître

- **Le retour tient jusqu'à la prochaine fusion dans `main`**, qui repose `prod` et `latest` sur son propre contenu. Après un retour arrière,
  corriger dans `dev` avant de fusionner, ou ne pas fusionner.
- **Les données ne reviennent pas en arrière.** `./donnees` (configurations, archives du récap) a pu être écrit par la version plus récente ; rien ne
  garantit qu'une ancienne version relise un format plus récent. En cas de doute : sauvegarder `./donnees` avant (R-03 : pas encore de sauvegarde automatique).
- **Un seul lancement en attente à la fois.** Retour arrière et promotions partagent un groupe : GitHub ne garde qu'une exécution en attente, une
  nouvelle annule celle qui attendait (une promotion en attente peut être annulée par le retour, ou l'inverse). Après un lancement, suivre
  `gh run list --workflow="Retour arrière"` jusqu'à « success », et relancer une promotion annulée.
- **Après un retour, la tête de `main` n'est plus ce qui tourne.** Ne pas lancer `make release` avant d'avoir corrigé et refusionné : la version
  serait posée sur le contenu de `main`, pas sur ce qui est en production.
- **Le workflow n'existe sur GitHub qu'une fois dans `main`** (GitHub n'exécute que ceux de la branche par défaut) : il n'est donc utilisable
  qu'après la prochaine promotion.
- **Exécuté le 21/12/2026** : essai sur `v3.8.1`, puis retour réel sur `v3.9.0` (la version alors en production : aucun changement d'image, tout le chemin
  exercé). Pas encore fait : un retour vers une version plus ancienne que la production, qui changerait ce qui tourne sur le Pi. À faire à la première
  occasion réelle, ou en essai seulement avant.
