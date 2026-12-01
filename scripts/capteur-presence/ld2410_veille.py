#!/usr/bin/env python3
"""Capteur de présence LD2410C -> mode veille d'AbView.

Quelqu'un près de l'écran (<= SEUIL_CM)  -> tableau de bord (veille off)
Personne près pendant DELAI_S secondes   -> mur de photos (veille on)

Réglages par variables d'environnement (voir /etc/abview-veille.env).
"""
import json
import os
import sys
import time
import urllib.request

import serial

PORT = os.environ.get("LD2410_PORT", "/dev/ttyUSB0")
BAUDS = 256000
URL = os.environ.get("ABVIEW_URL", "http://localhost:3333").rstrip("/")
TOKEN = os.environ.get("ABVIEW_ADMIN_TOKEN", "")
SEUIL_CM = int(os.environ.get("SEUIL_CM", "120"))
DELAI_S = int(os.environ.get("DELAI_S", "30"))

ENTETE = b"\xf4\xf3\xf2\xf1"
FIN = b"\xf8\xf7\xf6\xf5"


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def lire_trames(ser):
    """Rend (etat, distance_cm) pour chaque trame de données du capteur."""
    tampon = b""
    while True:
        bloc = ser.read(64)
        if not bloc:
            yield None  # silence : laisse la boucle principale tourner
            continue
        tampon += bloc
        while True:
            i = tampon.find(ENTETE)
            if i < 0:
                tampon = tampon[-3:]
                break
            if len(tampon) < i + 6:
                tampon = tampon[i:]
                break
            n = int.from_bytes(tampon[i + 4 : i + 6], "little")
            fin = i + 6 + n + 4
            if len(tampon) < fin:
                tampon = tampon[i:]
                break
            donnees = tampon[i + 6 : i + 6 + n]
            tampon = tampon[fin:]
            # mode normal : 02 AA état dMob(2) eMob dStat(2) eStat dDet(2) 55 00
            if len(donnees) >= 13 and donnees[0] in (1, 2) and donnees[1] == 0xAA:
                etat = donnees[2]
                d_mob = int.from_bytes(donnees[3:5], "little")
                d_stat = int.from_bytes(donnees[6:8], "little")
                d_det = int.from_bytes(donnees[9:11], "little")
                if etat == 0:
                    yield (0, None)
                else:
                    yield (etat, d_det or d_mob or d_stat)


def api(methode, corps=None):
    req = urllib.request.Request(URL + "/veille", method=methode)
    if corps is not None:
        req.add_header("Content-Type", "application/json")
        req.add_header("Authorization", "Bearer " + TOKEN)
        req.data = json.dumps(corps).encode()
    with urllib.request.urlopen(req, timeout=5) as r:
        return json.load(r)


def regler(actif):
    try:
        api("PUT", {"actif": actif})
        log("veille", "ON" if actif else "OFF")
        return True
    except Exception as e:  # le serveur peut redémarrer : on réessaiera
        log("PUT /veille a échoué :", e)
        return False


def main():
    if not TOKEN:
        sys.exit("ABVIEW_ADMIN_TOKEN manquant")
    log(f"seuil {SEUIL_CM} cm, délai {DELAI_S} s, port {PORT}")
    ser = serial.Serial(PORT, BAUDS, timeout=0.5)
    derniere_presence = time.time()
    voulu = None  # état demandé (True = veille)
    dernier_envoi = 0.0
    for trame in lire_trames(ser):
        now = time.time()
        if trame is not None:
            etat, dist = trame
            if etat != 0 and dist is not None and dist <= SEUIL_CM:
                derniere_presence = now
        cible = (now - derniere_presence) >= DELAI_S
        # envoi au changement, puis resynchronisation toutes les 60 s
        if cible != voulu or now - dernier_envoi > 60:
            if cible != voulu or _desynchronise(cible):
                if regler(cible):
                    voulu = cible
            dernier_envoi = now


def _desynchronise(cible):
    try:
        return bool(api("GET").get("actif")) != cible
    except Exception:
        return False


if __name__ == "__main__":
    main()
