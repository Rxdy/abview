#!/usr/bin/env python3
"""Capteur de présence d'AbView : met l'écran en veille quand plus personne ne bouge, le rallume au retour.

Tourne sur le Raspberry Pi de l'écran (voir specs/capteur-presence.md). Lit la sortie OUT d'un radar de présence LD2410C sur une
broche GPIO et appelle PUT /veille d'AbView avec le jeton d'administration.

- Présence (mouvement ou personne immobile) : l'écran revient tout de suite au tableau de bord.
- Aucune présence pendant TEMPORISATION_S (10 minutes par défaut) : veille.
- Pendant la veille, la demande est renouvelée toutes les RENOUVELLEMENT_S avec une validité de VALIDITE_S : si ce
  service ou le Pi s'arrête, le serveur met fin à la veille tout seul et l'écran se rallume.
- Capteur illisible : mode dégradé, l'écran reste allumé.

Bibliothèque standard seulement ; la lecture de la broche passe par la commande `gpioget` (paquet gpiod).
"""
import json
import os
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
from typing import Callable, Optional


class Veilleur:
    """Décide quand entrer en veille ou en sortir. Ne fait aucune entrée-sortie : tout passe par `envoyer`."""

    def __init__(
        self,
        envoyer: Callable[[bool], bool],
        temporisation: float,
        renouvellement: float,
        maintenant: float,
    ):
        self.envoyer = envoyer  # envoyer(actif) -> True si le serveur a bien reçu la demande
        self.temporisation = temporisation
        self.renouvellement = renouvellement
        self.dernier_mouvement = maintenant  # au démarrage l'écran est allumé : la temporisation repart de zéro
        self.en_veille = False
        self.dernier_envoi = 0.0
        self.sortie_a_confirmer = False

    def pas(self, presence: Optional[bool], maintenant: float) -> None:
        """Un tour de boucle. `presence` : True (mouvement), False (rien) ou None (capteur illisible)."""
        if presence is None:
            # Mode dégradé : on ne sait plus rien, l'écran doit rester allumé
            if self.en_veille or self.sortie_a_confirmer:
                self.sortir(maintenant)
            return
        if presence:
            self.dernier_mouvement = maintenant
            if self.en_veille or self.sortie_a_confirmer:
                self.sortir(maintenant)
            return
        if self.sortie_a_confirmer:
            self.sortir(maintenant)  # le serveur n'avait pas reçu la sortie : on la redemande
            return
        if not self.en_veille and maintenant - self.dernier_mouvement >= self.temporisation:
            self.entrer(maintenant)
        elif self.en_veille and maintenant - self.dernier_envoi >= self.renouvellement:
            self.entrer(maintenant)  # renouvelle la validité de la veille

    def entrer(self, maintenant: float) -> None:
        if self.envoyer(True):
            self.en_veille = True
            self.dernier_envoi = maintenant

    def sortir(self, maintenant: float) -> None:
        if self.envoyer(False):
            self.en_veille = False
            self.sortie_a_confirmer = False
            self.dernier_envoi = maintenant
        else:
            # Serveur injoignable : la veille expirera d'elle-même ; on réessaie au prochain tour
            self.en_veille = False
            self.sortie_a_confirmer = True


def lire_gpio(chip: str, ligne: int, executer=subprocess.run) -> Optional[bool]:
    """État de la broche : True (haut), False (bas), None si la lecture échoue. Gère libgpiod 2 puis 1."""
    for commande in (["gpioget", "--chip", chip, str(ligne)], ["gpioget", chip, str(ligne)]):
        try:
            r = executer(commande, capture_output=True, text=True, timeout=5)
        except (OSError, subprocess.SubprocessError):
            return None
        if r.returncode == 0:
            sortie = r.stdout.strip().lower()
            if sortie.endswith("inactive") or sortie.endswith("=0") or sortie == "0":
                return False
            if sortie.endswith("active") or sortie.endswith("=1") or sortie == "1":
                return True
    return None


def envoyer_veille(url: str, jeton: str, actif: bool, validite: int, ouvrir=urllib.request.urlopen) -> bool:
    """PUT /veille ; True si le serveur répond 200."""
    corps = {"actif": actif}
    if actif:
        corps["valideSecondes"] = validite
    requete = urllib.request.Request(
        url.rstrip("/") + "/veille",
        data=json.dumps(corps).encode(),
        method="PUT",
        headers={"Authorization": f"Bearer {jeton}", "Content-Type": "application/json"},
    )
    try:
        with ouvrir(requete, timeout=5) as reponse:
            return reponse.status == 200
    except urllib.error.HTTPError as erreur:
        erreur.close()  # 401, 503… : le serveur a répondu, mais refusé
        return False
    except (urllib.error.URLError, OSError):
        return False


def main() -> int:
    jeton = os.environ.get("ABVIEW_ADMIN_TOKEN", "")
    if not jeton:
        print("ABVIEW_ADMIN_TOKEN manquant", file=sys.stderr)
        return 2
    url = os.environ.get("ABVIEW_URL", "http://127.0.0.1:3333")
    chip = os.environ.get("CAPTEUR_CHIP", "gpiochip0")
    ligne = int(os.environ.get("CAPTEUR_GPIO", "17"))
    temporisation = float(os.environ.get("TEMPORISATION_S", "600"))
    renouvellement = float(os.environ.get("RENOUVELLEMENT_S", "30"))
    validite = int(os.environ.get("VALIDITE_S", "90"))
    sondage = float(os.environ.get("SONDAGE_S", "1"))

    veilleur = Veilleur(
        lambda actif: envoyer_veille(url, jeton, actif, validite),
        temporisation,
        renouvellement,
        time.monotonic(),
    )
    arret = {"demande": False}
    signal.signal(signal.SIGTERM, lambda *_: arret.update(demande=True))
    signal.signal(signal.SIGINT, lambda *_: arret.update(demande=True))
    print(f"Capteur de présence : {chip} ligne {ligne}, veille après {temporisation:.0f} s sans mouvement", flush=True)
    while not arret["demande"]:
        veilleur.pas(lire_gpio(chip, ligne), time.monotonic())
        time.sleep(sondage)
    # À l'arrêt, l'écran se rallume (mieux vaut un écran allumé qu'un écran qui ne se réveille plus)
    envoyer_veille(url, jeton, False, validite)
    return 0


if __name__ == "__main__":
    sys.exit(main())
