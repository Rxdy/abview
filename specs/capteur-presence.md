# Capteur de présence : veille de l'écran

Statut : écrit et testé en simulation. **Pas encore validé sur le Raspberry Pi** (aucun capteur branché au moment de l'écriture) : voir « À valider sur le Pi ».

## Décision

| Question | Choix | Pourquoi |
|---|---|---|
| Capteur | Détecteur de mouvement infrarouge passif (PIR) **HC-SR501** | Quelques euros, sortie numérique 3,3 V directement lisible par une broche du Pi, aucune bibliothèque de bus, portée réglable (3 à 7 m) |
| Branchement | VCC → 5 V (broche 2), GND → masse (broche 6), OUT → **GPIO 17** (broche 11) | Le HC-SR501 s'alimente en 5 V mais sa sortie est à 3,3 V : pas de pont diviseur |
| Lecture | Commande `gpioget` (paquet `gpiod`), libgpiod 2 puis 1 | Aucune dépendance Python ; la commande fait déjà l'interface avec le noyau (le pilote `sysfs` est retiré) |
| Programme | `scripts/capteur-presence/capteur_presence.py`, Python standard, service systemd sur le Pi (hors conteneur) | Le conteneur d'AbView n'a pas accès aux broches ; le script n'a que du HTTP à faire |
| Appel | `PUT /veille` avec le jeton d'administration | La route existait déjà (`make veille-on`) |

Un autre capteur (radar 24 GHz type LD2410, par exemple, qui détecte aussi une personne immobile) se branche de la même façon tant qu'il donne une sortie numérique : seule la broche change (`CAPTEUR_GPIO`).

## Fonctionnement

1. Le script lit la broche toutes les secondes (`SONDAGE_S`).
2. **Mouvement** : si l'écran est en veille, il revient aussitôt au tableau de bord.
3. **Aucun mouvement pendant 10 minutes** (`TEMPORISATION_S`, 600 par défaut) : veille (mur de photos). La temporisation repart de zéro au démarrage du service.
4. Pendant la veille, la demande est **renouvelée toutes les 30 s** (`RENOUVELLEMENT_S`) avec une validité de 90 s (`VALIDITE_S`).

Réglages du HC-SR501 : tourner la molette « durée » au minimum (le délai est géré par le script) ; cavalier en mode « répétition ».

## Pannes : l'écran reste allumé

- **Capteur illisible** (fil débranché, `gpioget` absent ou en erreur) : le script rallume l'écran et ne demande plus la veille tant que la lecture échoue.
- **Service arrêté, Pi éteint, réseau coupé** : plus de renouvellement, donc le serveur met fin à la veille tout seul au bout de 90 s (`expireLe` dans `GET /veille`). À l'arrêt propre, le script rallume l'écran lui-même.
- **Serveur injoignable au moment du réveil** : la demande de sortie est répétée à chaque tour jusqu'à confirmation ; la veille aura de toute façon expiré.
- Limite : un capteur resté bloqué à l'état haut (défaut du PIR) garde l'écran allumé, ce qui est le bon sens ; resté bas, il met l'écran en veille après 10 minutes et le laisse ainsi. Un mouvement devant l'écran le rallume dès que le capteur redevient lisible.

## L'état survit au redémarrage du serveur

L'état de la veille est écrit dans `veille.json` du volume des données (`DONNEES_DIR`). Après un redémarrage du serveur, l'écran reste en veille si elle était en cours et si sa validité n'est pas dépassée.

## Installation sur le Pi

```bash
sudo apt install gpiod
sudo useradd --system --groups gpio abview          # ou un utilisateur existant du groupe gpio
sudo mkdir -p /opt/abview/scripts /etc/abview
sudo cp -r scripts/capteur-presence /opt/abview/scripts/
sudo tee /etc/abview/capteur-presence.env >/dev/null <<'EOF'
ABVIEW_URL=http://127.0.0.1:3333
ABVIEW_ADMIN_TOKEN=<jeton d'administration du serveur>
EOF
sudo chmod 600 /etc/abview/capteur-presence.env
sudo cp scripts/capteur-presence/capteur-presence.service /etc/systemd/system/
sudo systemctl enable --now capteur-presence
journalctl -u capteur-presence -f
```

`ABVIEW_URL` : l'adresse de l'API (le port 3333 est publié sur 127.0.0.1 par le compose de production). Le fichier d'environnement doit appartenir à root seul : il contient le jeton.

## Tests

`python3 -m unittest discover -s scripts/capteur-presence` (machine d'états, lecture de la broche, appel HTTP) ; côté serveur, `server/tests/functional/veille.spec.ts` (persistance, expiration, validation de `valideSecondes`).

## À valider sur le Pi

- La commande `gpioget` rend bien `"17"=active` / `inactive` (libgpiod 2) ou `1` / `0` (libgpiod 1) : le script gère les deux, mais seul un essai sur le Pi le confirme.
- La portée et l'angle du HC-SR501 depuis l'emplacement de l'écran, et le réglage de la sensibilité.
- Le délai réel entre un mouvement et le retour du tableau de bord (sondage 1 s + lecture de l'état par l'écran toutes les 3 s).
