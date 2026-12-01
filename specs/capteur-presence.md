# Capteur de présence : veille de l'écran

Statut : **en service sur le Pi** depuis le 13/11/2026 (service `abview-veille`). Le script et l'unité systemd sont versionnés ici depuis le 01/12/2026, tels qu'ils tournent : le dépôt suit le Pi, pas l'inverse.

## Matériel

| Élément | Choix |
|---|---|
| Capteur | Radar à ondes millimétriques 24 GHz **HLK-LD2410C** (détecteur de présence humaine) : il voit aussi une personne **immobile** (assise, lisant), ce qu'un détecteur infrarouge (PIR) ne fait pas |
| Branchement | **USB**, par un adaptateur série CP2102 (Silicon Labs). Aucune broche GPIO. Il apparaît en `/dev/ttyUSB0` ; le nom stable est `/dev/serial/by-id/usb-Silicon_Labs_CP2102_USB_to_UART_Bridge_Controller_0001-if00-port0` |
| Liaison | 256000 bauds (réglage d'usine du LD2410C), lue avec `pyserial` (paquet Debian `python3-serial`) |

## Fonctionnement

Le script `scripts/capteur-presence/ld2410_veille.py` lit les trames du radar (une dizaine par seconde : état de la cible, distances en cm) et appelle `PUT /veille` avec le jeton d'administration.

1. **Quelqu'un à moins de `SEUIL_CM` (120 cm par défaut) de l'écran**, en mouvement ou immobile : l'écran est (ou reste) sur le tableau de bord.
2. **Personne à moins de ce seuil pendant `DELAI_S` (30 s par défaut)** : veille, c'est-à-dire le mur de photos.
3. Le script envoie l'état au changement, puis le vérifie toutes les 60 s auprès du serveur (`GET /veille`) et le renvoie s'il diffère (serveur redémarré, veille lancée à la main avec `make veille-on`).

Une personne plus loin que le seuil (dans la pièce, mais pas devant l'écran) ne maintient donc pas l'écran allumé : c'est voulu.

## Pannes

- **Radar muet ou adaptateur débranché** : `pyserial` lève une erreur, le service s'arrête et systemd le relance au bout de 5 s (`Restart=always`). L'état de veille reste celui demandé en dernier.
- **Serveur injoignable** : l'échec est journalisé, l'envoi est retenté au tour suivant.
- **Limite connue** : le script n'envoie pas `valideSecondes`. Si le service s'arrête alors que la veille est active, l'écran reste en veille jusqu'à ce que le service revienne (ou qu'on lance `make veille-off`). Le serveur sait expirer une veille qui n'est pas renouvelée (voir plus bas) ; le script pourrait s'en servir.

## Côté serveur

L'état de la veille est écrit dans `veille.json` du volume des données (`DONNEES_DIR`) : après un redémarrage du serveur, l'écran reste en veille si elle était en cours. Une veille demandée avec `valideSecondes` expire seule si elle n'est pas renouvelée.

## Installation sur le Pi

```bash
sudo apt install python3-serial
mkdir -p ~/abview-veille && cp scripts/capteur-presence/ld2410_veille.py ~/abview-veille/
sudo tee /etc/abview-veille.env >/dev/null <<'ENV'
ABVIEW_URL=http://localhost:3333
ABVIEW_ADMIN_TOKEN=<jeton d'administration du serveur>
SEUIL_CM=120
DELAI_S=30
ENV
sudo chmod 600 /etc/abview-veille.env
sudo cp scripts/capteur-presence/abview-veille.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now abview-veille
journalctl -u abview-veille -f
```

Le service tourne sous l'utilisateur `rudya`, membre du groupe `dialout` (accès au port série). Le fichier d'environnement contient le jeton : lisible par root seul.

**Un seul lecteur à la fois sur le port.** Ne pas ouvrir `/dev/ttyUSB0` pendant que le service tourne (sonde, `cat`, application de réglage du radar) : les deux processus se volent les trames et `pyserial` fait planter le service (« multiple access on port »). Arrêter le service d'abord (`sudo systemctl stop abview-veille`), puis le relancer.

## Réglages du radar

La portée maximale, la sensibilité et le délai d'absence du LD2410C se règlent par la liaison série (application HLKRadarTool de Hi-Link, sur le même adaptateur USB, service arrêté). Le seuil de distance de la veille (`SEUIL_CM`) est celui du script, pas celui du radar.

## Tests

`python3 -m unittest discover -s scripts/capteur-presence` : analyse des trames (état, distances, trames coupées, octets perdus) et appels au serveur. `pyserial` est remplacé par un module vide : aucun port n'est ouvert. Côté serveur : `server/tests/functional/veille.spec.ts` (persistance, expiration).
