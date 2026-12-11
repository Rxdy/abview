#!/usr/bin/env python3
"""Lecteur d'annonces vocales : relève les annonces d'AbView, les lit avec Piper sur la carte USB,
prévient speak (webhook « joué »), puis les marque lues.

Ordre (F12) : lire -> webhook (jusqu'au succès ou à l'expiration) -> « lue ».
Une panne entre la lecture et « lue » fait relire l'annonce au redémarrage : une double lecture rare
est préférée à un « joué » perdu.

Le texte des annonces n'est jamais journalisé. Bibliothèque standard seulement ; Piper et aplay sont
appelés comme commandes. Réglages par variables d'environnement (voir docker-compose.prod.yml).
"""
import hashlib
import hmac
import json
import math
import os
import subprocess
import sys
import tempfile
import struct
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import wave
from datetime import datetime

PREFIXE_SPEAK = "speak:"
# Au-delà de l'expiration de l'annonce, on cesse de relancer le webhook : AbView ne la rendra plus de toute façon.
MARGE_EXPIRATION_S = 60
ATTENTE_MAX_S = 30
ESSAIS_MAX = 3
DUREE_VOCAL_MAX_S = 30  # un vocal est coupé à 30 s, quelle que soit sa durée réelle
TAILLE_VOCAL_MAX = 5 * 1024 * 1024  # garde-fou mémoire (speak limite à environ 1 Mo)
VIVANT = "/tmp/vivant"


class VocalIndisponible(OSError):
    """speak ne rend pas le vocal (injoignable, 5xx) : l'annonce reste non lue, sans être comptée en échec de lecture."""


def journal(**champs):
    """Une ligne JSON. Jamais de texte d'annonce."""
    print(json.dumps({"t": datetime.now().astimezone().isoformat(timespec="seconds"), **champs}), flush=True)


class Config:
    def __init__(self, env=None):
        env = os.environ if env is None else env
        self.url = env.get("ABVIEW_URL", "http://backend:3333").rstrip("/")
        self.jeton_admin = env.get("ABVIEW_ADMIN_TOKEN", "")
        self.webhook_url = env.get("SPEAK_WEBHOOK_URL", "http://speak:3001/webhook/joue")
        self.webhook_secret = env.get("SPEAK_WEBHOOK_SECRET", "")
        # Point d'accès interne de speak qui rend le vocal d'une clé (F19) : réseau Docker seulement
        self.speak_url = env.get("SPEAK_AUDIO_URL", "http://speak:3001").rstrip("/")
        self.voix = env.get("PIPER_VOIX", "/voix/voix.onnx")
        self.peripherique = env.get("AUDIO_PERIPHERIQUE", "plughw:CARD=Audio,DEV=0")
        self.carillon = env.get("CARILLON", "1") != "0"  # petit son avant la voix ; CARILLON=0 pour le couper
        self.intervalle = float(env.get("INTERVALLE_S", "3"))
        # Temps laissé à l'écran (qui relit toutes les 3 s) pour réveiller et afficher la modale avant la voix
        self.delai_affichage = float(env.get("DELAI_AFFICHAGE_S", "4"))

    def manquants(self):
        return [n for n, v in (("ABVIEW_ADMIN_TOKEN", self.jeton_admin), ("SPEAK_WEBHOOK_SECRET", self.webhook_secret)) if not v]


def signer(secret, horodatage, identifiant, corps):
    """HMAC-SHA256 hex de « horodatage.identifiant.corps » : même calcul que speak (src/webhook.ts)."""
    message = f"{horodatage}.{identifiant}.{corps}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def http(methode, url, entetes=None, corps=None, delai=10):
    """Renvoie (statut, objet JSON ou None). Une erreur réseau lève OSError."""
    requete = urllib.request.Request(url, method=methode, headers=entetes or {}, data=corps)
    try:
        with urllib.request.urlopen(requete, timeout=delai) as r:
            brut = r.read()
            statut = r.status
    except urllib.error.HTTPError as e:
        brut = e.read()
        statut = e.code
    try:
        return statut, json.loads(brut) if brut else None
    except ValueError:
        return statut, None


def signer_audio(secret, horodatage, identifiant, chemin):
    """HMAC-SHA256 hex de « audio.horodatage.identifiant.chemin » : même calcul que speak (signerAudio dans webhook.ts)."""
    message = f"audio.{horodatage}.{identifiant}.{chemin}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def http_octets(url, entetes=None, delai=15):
    """GET binaire, lu en mémoire (jamais sur disque). Renvoie (statut, octets). Une erreur réseau lève OSError."""
    requete = urllib.request.Request(url, method="GET", headers=entetes or {})
    try:
        with urllib.request.urlopen(requete, timeout=delai) as r:
            brut = r.read(TAILLE_VOCAL_MAX + 1)
            statut = r.status
    except urllib.error.HTTPError as e:
        return e.code, b""
    if len(brut) > TAILLE_VOCAL_MAX:
        raise OSError("vocal trop volumineux")
    return statut, brut


def ecrire_carillon(chemin, cadence=22050):
    """Petit « ding-dong » (deux notes qui s'éteignent doucement), pour avertir avant la voix. WAV mono 16 bits."""
    notes = ((784.0, 0.28), (587.3, 0.55))  # sol5 puis ré5
    echantillons = []
    for frequence, duree in notes:
        n = int(cadence * duree)
        for i in range(n):
            t = i / cadence
            attaque = min(1.0, i / (cadence * 0.01))
            extinction = math.exp(-4.5 * t / duree)
            echantillons.append(0.55 * attaque * extinction * (math.sin(2 * math.pi * frequence * t) + 0.25 * math.sin(4 * math.pi * frequence * t)) / 1.25)
    echantillons += [0.0] * int(cadence * 0.25)  # courte pause avant la voix
    with wave.open(chemin, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(cadence)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1.0, min(1.0, e)) * 32767)) for e in echantillons))


def jouer_piper(config, texte, attente=None):
    """Synthèse Piper (texte sur l'entrée standard), carillon, puis lecture sur la carte USB, jamais sur HDMI.
    `attente` (délai d'affichage de la modale) s'exécute PENDANT la synthèse : la voix ne démarre qu'une fois les deux finis,
    donc la modale n'attend pas la synthèse en plus de son délai."""
    with tempfile.TemporaryDirectory() as dossier:
        wav = os.path.join(dossier, "annonce.wav")
        synthese = subprocess.Popen(["piper", "-m", config.voix, "-f", wav], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            if attente is not None:
                attente()
            synthese.communicate(texte.encode("utf-8"), timeout=120)
        except BaseException:
            synthese.kill()
            synthese.wait()
            raise
        if synthese.returncode != 0:
            raise subprocess.CalledProcessError(synthese.returncode, "piper")
        if config.carillon:
            # Le carillon ne doit jamais empêcher de dire l'annonce : s'il échoue, on lit la voix quand même.
            try:
                son = os.path.join(dossier, "carillon.wav")
                ecrire_carillon(son)
                subprocess.run(["aplay", "-q", "-D", config.peripherique, son], check=True, timeout=30)
            except Exception as e:  # noqa: BLE001
                journal(evenement="carillon_en_echec", erreur=type(e).__name__)
        subprocess.run(["aplay", "-q", "-D", config.peripherique, wav], check=True, timeout=300)


# Un vocal de téléphone sort 15 à 20 dB sous la voix de synthèse (Piper, environ -13 LUFS). On le comprime, on le ramène
# à -12 LUFS, puis on le pousse de 5 dB derrière un limiteur : il passe au-dessus des annonces (environ -10 LUFS) sans saturer
# (crête à -0,1 dBFS sur banc de mesure). Le volume de l'enceinte reste commun à tout ce que le lecteur dit.
FILTRE_VOLUME = (
    "acompressor=threshold=0.05:ratio=4:attack=5:release=120:makeup=4,"
    "loudnorm=I=-12:TP=-1.5:LRA=7,volume=5dB,"
    "alimiter=limit=0.89:level=disabled:attack=1:release=40"
)


def jouer_vocal(config, octets):
    """Décode le vocal (WebM/Opus, MP4, OGG…) avec ffmpeg, coupé à 30 s, puis le joue sur la carte USB.
    Tout reste en mémoire : ni fichier temporaire, ni écriture disque (cahier des charges speak, N7)."""
    # memfd : un fichier anonyme en mémoire, que ffmpeg peut parcourir (un MP4 dont l'index est en fin de fichier
    # ne se lit pas depuis un tube) ; jamais écrit sur disque.
    fd = os.memfd_create("vocal")
    try:
        with open(fd, "wb", closefd=False) as f:
            f.write(octets)
        wav = subprocess.run(
            ["ffmpeg", "-nostdin", "-v", "error", "-i", f"/proc/self/fd/{fd}", "-t", str(DUREE_VOCAL_MAX_S), "-vn", "-af", FILTRE_VOLUME, "-ar", "48000", "-f", "wav", "pipe:1"],
            check=True, timeout=60, capture_output=True, pass_fds=(fd,),
        ).stdout
    finally:
        os.close(fd)
    subprocess.run(["aplay", "-q", "-D", config.peripherique, "-"], input=wav, check=True, timeout=DUREE_VOCAL_MAX_S + 30)


class Lecteur:
    def __init__(self, config, http_=http, jouer=jouer_piper, attendre=time.sleep, maintenant=time.time, audio=http_octets, vocal=jouer_vocal):
        self.config = config
        self.http = http_
        self.jouer = jouer
        self.audio = audio
        self.vocal = vocal
        self.attendre = attendre
        self.maintenant = maintenant
        self.joues = {}  # id -> instant du prochain essai de « lue » (déjà lue à voix haute et notifiée)
        self.echecs = {}  # id -> tours où sa lecture a échoué alors que d'autres passaient
        self.echecs_lue = {}  # id -> échecs de « lue »
        self.webhooks = {}  # id -> « joué » à remettre à speak : cle, limite, essais, instant du prochain essai
        self.lectures = 0  # annonces réellement dites pendant le tour en cours

    def _admin(self):
        return {"authorization": f"Bearer {self.config.jeton_admin}"}

    def annonces(self):
        statut, donnees = self.http("GET", f"{self.config.url}/annonces", self._admin())
        if statut != 200 or not isinstance(donnees, dict):
            raise OSError(f"GET /annonces : statut {statut}")
        return donnees.get("annonces", [])

    def signaler_dite(self, identifiant):
        """Prévient AbView que la voix va commencer : l'écran réveille la veille et affiche la modale. N'empêche jamais la lecture."""
        try:
            statut, _ = self.http("POST", f"{self.config.url}/annonces/{identifiant}/dite", self._admin())
        except Exception as e:  # noqa: BLE001
            journal(evenement="dite_en_echec", id=identifiant, erreur=type(e).__name__)
            return False
        if statut != 200:
            journal(evenement="dite_refusee", id=identifiant, statut=statut)
            return False
        return True

    def prevenir_speak(self, cle):
        """Une tentative de webhook « joué » (nouvel identifiant à chaque fois). Renvoie « ok », « definitif » ou « echec »."""
        corps = json.dumps({"cle": cle}, separators=(",", ":"))
        horodatage = int(self.maintenant())
        identifiant = uuid.uuid4().hex
        entetes = {
            "content-type": "application/json",
            "x-speak-horodatage": str(horodatage),
            "x-speak-id": identifiant,
            "x-speak-signature": signer(self.config.webhook_secret, horodatage, identifiant, corps),
        }
        try:
            statut, _ = self.http("POST", self.config.webhook_url, entetes, corps.encode("utf-8"))
        except Exception as e:  # noqa: BLE001 : réseau coupé, réponse tronquée (HTTPException)…
            journal(evenement="webhook_injoignable", erreur=type(e).__name__)
            return "echec"
        if 200 <= statut < 300:
            return "ok"
        journal(evenement="webhook_refuse", statut=statut)
        # Refus définitif (signature, corps) : réessayer ne changerait rien
        return "definitif" if 400 <= statut < 500 and statut not in (408, 429) else "echec"

    def _webhook_en_attente(self, identifiant):
        """Retente le « joué » d'une annonce déjà dite, sans bloquer les autres. True quand il n'y a plus rien à attendre."""
        attente = self.webhooks[identifiant]
        if self.maintenant() < attente["prochain"]:
            return False
        resultat = self.prevenir_speak(attente["cle"])
        if resultat == "echec" and self.maintenant() < attente["limite"]:
            attente["essais"] += 1
            attente["prochain"] = self.maintenant() + min(2 ** attente["essais"], ATTENTE_MAX_S)
            return False
        if resultat != "ok":
            journal(evenement="webhook_abandonne", id=identifiant)
        del self.webhooks[identifiant]
        return True

    def recuperer_vocal(self, cle):
        """Le vocal de la clé, ou None s'il n'existe plus (404 : déjà joué, expiré, speak redémarré). Autre échec : exception."""
        chemin = "/audio/" + urllib.parse.quote(cle, safe="")  # signé tel qu'envoyé
        horodatage = int(self.maintenant())
        identifiant = uuid.uuid4().hex
        entetes = {
            "x-speak-horodatage": str(horodatage),
            "x-speak-id": identifiant,
            "x-speak-signature": signer_audio(self.config.webhook_secret, horodatage, identifiant, chemin),
        }
        try:
            statut, octets = self.audio(self.config.speak_url + chemin, entetes)
        except VocalIndisponible:
            raise
        except OSError as e:
            raise VocalIndisponible(type(e).__name__) from e
        if statut == 200 and octets:
            return octets
        if statut == 404:
            return None
        raise VocalIndisponible(f"GET /audio : statut {statut}")

    def marquer_lue(self, identifiant):
        """200 ou 404 (annonce déjà expirée) : terminé."""
        statut, _ = self.http("POST", f"{self.config.url}/annonces/{identifiant}/lue", self._admin())
        return statut in (200, 404)

    def expiree(self, annonce):
        try:
            return datetime.fromisoformat(annonce["expireLe"]).timestamp() <= self.maintenant()
        except (KeyError, ValueError, TypeError):
            return False

    def traiter(self, annonce):
        """Lit, prévient speak, marque lue. Une annonce déjà lue et notifiée ne voit plus que son « lue » retenté."""
        identifiant = annonce["id"]
        if identifiant in self.joues:
            if self.maintenant() < self.joues[identifiant]:
                return False
        else:
            if self.expiree(annonce):
                # Expirée pendant l'attente (file longue, webhook en panne) : ne pas la dire après coup,
                # surtout pas pendant le silence nocturne calculé par speak (F14).
                journal(evenement="expiree_sans_lecture", id=identifiant)
            else:
                cle = annonce.get("cle")
                de_speak = isinstance(cle, str) and cle.startswith(PREFIXE_SPEAK)
                # Le vocal est récupéré avant de parler : s'il manque (404), on ne dit pas « Message de X » dans le vide,
                # et sans « joué » : speak le garde « expiré ». Une panne de speak laisse l'annonce non lue, sans rien dire.
                vocal = self.recuperer_vocal(cle) if de_speak else None
                if de_speak and vocal is None:
                    journal(evenement="vocal_introuvable", id=identifiant)
                    de_speak = False  # ni voix, ni webhook : l'annonce est seulement marquée lue plus bas
                    muette = True
                else:
                    muette = False
                if not muette:
                    # Ordre voulu : l'écran se réveille et montre la modale, puis la voix
                    # La synthèse se fait pendant le délai d'affichage, pas après.
                    attente = (lambda: self.attendre(self.config.delai_affichage)) if self.signaler_dite(identifiant) else None
                    self.jouer(self.config, annonce["texte"], attente)
                    if vocal is not None:
                        # Un vocal illisible ne doit pas répéter le préfixe à chaque tour : « joué » est tout de même envoyé.
                        try:
                            self.vocal(self.config, vocal)
                        except Exception as e:  # noqa: BLE001
                            journal(evenement="vocal_illisible", id=identifiant, erreur=type(e).__name__)
                    self.lectures += 1
                if de_speak:
                    try:
                        expire = datetime.fromisoformat(annonce["expireLe"]).timestamp()
                    except (KeyError, ValueError, TypeError):
                        expire = self.maintenant()
                    self.webhooks[identifiant] = {"cle": cle, "limite": expire + MARGE_EXPIRATION_S, "essais": 0, "prochain": 0}
                # Annonce sans clé ou d'un autre producteur : aucun webhook, elle ne bloque pas la file.
            self.joues[identifiant] = 0
        # « lue » seulement une fois speak prévenu (ou abandonné) : une panne ici fait relire l'annonce plutôt que perdre le « joué ».
        if identifiant in self.webhooks and not self._webhook_en_attente(identifiant):
            return False
        if self.marquer_lue(identifiant):
            self.joues.pop(identifiant, None)
            self.echecs_lue.pop(identifiant, None)
            journal(evenement="lue", id=identifiant)
            return True
        n = self.echecs_lue.get(identifiant, 0) + 1
        self.echecs_lue[identifiant] = n
        self.joues[identifiant] = self.maintenant() + min(2 ** n, ATTENTE_MAX_S)
        journal(evenement="lue_refusee", id=identifiant)
        return False

    def tour(self):
        """Un passage sur la liste d'AbView, dans son ordre. Une annonce en échec ne bloque pas les suivantes."""
        annonces = self.annonces()
        presentes = {a["id"] for a in annonces}
        for memoire in (self.joues, self.echecs, self.echecs_lue, self.webhooks):
            for ancien in [i for i in memoire if i not in presentes]:
                del memoire[ancien]
        self.lectures = 0
        en_echec = []
        for annonce in annonces:
            try:
                self.traiter(annonce)
            except Exception as e:  # noqa: BLE001 : texte illisible, synthèse en échec, réseau coupé…
                journal(evenement="annonce_en_echec", id=annonce.get("id"), erreur=type(e).__name__)
                if not isinstance(e, VocalIndisponible):  # panne de speak : retentée jusqu'à l'expiration, jamais abandonnée
                    en_echec.append(annonce.get("id"))
        # Si aucune annonce n'a pu être dite dans ce tour, la cause est probablement générale (carte son absente) :
        # on n'abandonne personne. Sinon, une annonce qui échoue ESSAIS_MAX fois est écartée pour ne plus rejouer en boucle.
        if self.lectures:
            for identifiant in en_echec:
                self.echecs[identifiant] = self.echecs.get(identifiant, 0) + 1
                if self.echecs[identifiant] >= ESSAIS_MAX:
                    journal(evenement="annonce_abandonnee", id=identifiant)
                    try:
                        self.marquer_lue(identifiant)
                    except Exception:  # noqa: BLE001
                        pass

    def boucle(self):
        while True:
            try:
                self.tour()
            except Exception as e:  # noqa: BLE001 : le lecteur ne doit jamais s'arrêter sur une annonce
                journal(evenement="tour_en_echec", erreur=type(e).__name__)
            try:
                open(VIVANT, "w").close()
            except OSError:
                pass
            self.attendre(self.config.intervalle)


def main():
    config = Config()
    absents = config.manquants()
    if absents:
        journal(evenement="configuration_incomplete", manquants=absents)
        sys.exit(2)
    journal(evenement="demarre")
    Lecteur(config).boucle()


if __name__ == "__main__":
    main()
