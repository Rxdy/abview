import http.client
import json
import os
import subprocess
import tempfile
import unittest
import wave
from datetime import datetime, timedelta, timezone

import lecteur
from lecteur import Config, Lecteur, signer

CONFIG = Config({"ABVIEW_ADMIN_TOKEN": "admin", "SPEAK_WEBHOOK_SECRET": "secret-de-test"})


def annonce(id_="a1", cle="speak:cle-1", texte="Message de Marie. Bonjour", valide_s=600, maintenant=1_000_000.0):
    expire = datetime.fromtimestamp(maintenant + valide_s, tz=timezone.utc).isoformat()
    return {"id": id_, "texte": texte, "cle": cle, "expireLe": expire, "lueLe": None, "priorite": "normale"}


class Monde:
    """Faux AbView, faux speak, fausse horloge et faux haut-parleur : enregistre l'ordre des événements."""

    def __init__(self, annonces, webhook=None, lue=200):
        self.evenements = []
        self.chrono = []  # ordre dite / attente / jouer, à part des évenements pour ne pas changer les autres tests
        self.dite = 200
        self.audio_statut = 200
        self.vocal_echec = False
        self.sons = []  # récupération et lecture du vocal, à part des évenements
        self.non_lues = list(annonces)
        self.webhook = webhook if webhook is not None else [200]
        self.lue = lue
        self.t = 1_000_000.0
        self.lu_a_voix_haute = []

    def vocal(self, config, octets):
        self.sons.append("vocal")
        self.chrono.append("vocal")
        if self.vocal_echec:
            raise subprocess.CalledProcessError(1, "ffmpeg")
        self.vocal_joue = octets

    def audio(self, url, entetes=None, delai=15):
        self.sons.append("audio")
        self.dernier_audio = (url, entetes)
        if self.audio_statut == "reseau":
            raise OSError("injoignable")
        return self.audio_statut, (b"OCTETS" if self.audio_statut == 200 else b"")

    def jouer(self, config, texte, attente=None):
        if attente is not None:
            attente()  # le vrai lecteur synthétise pendant ce délai
        self.lu_a_voix_haute.append(texte)
        self.evenements.append("jouer")
        self.chrono.append("jouer")

    def attendre(self, s):
        self.t += s
        self.chrono.append(("attente", s))

    def maintenant(self):
        return self.t

    def http(self, methode, url, entetes=None, corps=None, delai=10):
        if methode == "GET":
            return 200, {"annonces": list(self.non_lues)}
        if url == CONFIG.webhook_url:
            self.evenements.append("webhook")
            self.dernier_webhook = (entetes, corps)
            statut = self.webhook.pop(0) if len(self.webhook) > 1 else self.webhook[0]
            if statut == "reseau":
                raise OSError("injoignable")
            if statut == "tronque":
                raise http.client.IncompleteRead(b"")
            return statut, {}
        if url.endswith("/dite"):
            self.chrono.append("dite")
            if self.dite == "reseau":
                raise OSError("injoignable")
            return self.dite, {}
        if url.endswith("/lue"):
            self.evenements.append("lue")
            if self.lue in (200, 404):
                ident = url.split("/")[-2]
                self.non_lues = [a for a in self.non_lues if a["id"] != ident]
            return self.lue, {}
        raise AssertionError(url)

    def lecteur(self):
        return Lecteur(CONFIG, http_=self.http, jouer=self.jouer, attendre=self.attendre, maintenant=self.maintenant, audio=self.audio, vocal=self.vocal)


def tours(m, lecteur, n, pas=3.0):
    """n passages du lecteur, l'horloge avançant de `pas` secondes entre deux."""
    for _ in range(n):
        lecteur.tour()
        m.attendre(pas)


class TestOrdre(unittest.TestCase):
    def test_lire_puis_webhook_puis_lue(self):
        m = Monde([annonce()])
        m.lecteur().tour()
        self.assertEqual(m.evenements, ["jouer", "webhook", "lue"])
        self.assertEqual(m.sons, ["audio", "vocal"])
        self.assertEqual(m.non_lues, [])

    def test_webhook_retente_jusqu_au_succes_avant_lue(self):
        m = Monde([annonce()], webhook=[500, "reseau", 200])
        tours(m, m.lecteur(), 12)
        self.assertEqual(m.evenements, ["jouer", "webhook", "webhook", "webhook", "lue"])

    def test_chaque_tentative_a_un_identifiant_et_une_signature_valides(self):
        m = Monde([annonce()], webhook=[500, 200])
        ids = []
        orig = m.http

        def espion(methode, url, entetes=None, corps=None, delai=10):
            if url == CONFIG.webhook_url:
                ids.append(entetes["x-speak-id"])
                attendu = signer(CONFIG.webhook_secret, entetes["x-speak-horodatage"], entetes["x-speak-id"], corps.decode())
                assert entetes["x-speak-signature"] == attendu
            return orig(methode, url, entetes, corps, delai)

        m.http = espion
        tours(m, m.lecteur(), 6)
        self.assertEqual(len(ids), 2)
        self.assertEqual(len(set(ids)), 2)

    def test_webhook_abandonne_a_l_expiration_mais_l_annonce_est_marquee_lue(self):
        m = Monde([annonce(valide_s=10)], webhook=[503])
        tours(m, m.lecteur(), 40)
        self.assertIn("lue", m.evenements)
        self.assertGreater(m.evenements.count("webhook"), 1)
        self.assertEqual(m.lu_a_voix_haute.__len__(), 1)  # jamais relue pendant l'attente
        self.assertGreaterEqual(m.t, 1_000_000.0 + 10 + lecteur.MARGE_EXPIRATION_S)

    def test_speak_injoignable_ne_bloque_pas_les_autres_annonces(self):
        m = Monde([annonce("a1"), annonce("a2", cle=None, texte="Information. Poubelle jaune.")], webhook=[503])
        m.lecteur().tour()  # un seul tour : a2 est lue et marquée lue malgré le webhook de a1 en attente
        self.assertEqual(m.lu_a_voix_haute, ["Message de Marie. Bonjour", "Information. Poubelle jaune."])
        self.assertEqual([a["id"] for a in m.non_lues], ["a1"])

    def test_panne_apres_la_lecture_avant_lue_l_annonce_est_relue(self):
        m = Monde([annonce()])
        premier = m.lecteur()
        orig = m.http

        def panne(methode, url, *a, **k):
            if url == CONFIG.webhook_url:
                raise KeyboardInterrupt  # le conteneur s'arrête ici
            return orig(methode, url, *a, **k)

        premier.http = panne
        with self.assertRaises(KeyboardInterrupt):
            premier.tour()
        self.assertEqual(len(m.non_lues), 1)  # jamais marquée lue
        m.lecteur().tour()  # redémarrage : nouvelle instance, réseau rétabli
        self.assertEqual(m.lu_a_voix_haute.count("Message de Marie. Bonjour"), 2)
        self.assertEqual(m.non_lues, [])
        self.assertIn("webhook", m.evenements)  # « joué » finit par être signalé


class TestRobustesse(unittest.TestCase):
    def test_refus_definitif_du_webhook_ne_gele_pas_la_file(self):
        m = Monde([annonce("a1"), annonce("a2", cle="speak:cle-2")], webhook=[401])
        tours(m, m.lecteur(), 10)
        # un seul essai par annonce (pas de nouvelle tentative sur un 401), les deux sont lues et marquées lues
        self.assertEqual(m.evenements.count("webhook"), 2)
        self.assertEqual(m.lu_a_voix_haute.__len__(), 2)
        self.assertEqual(m.non_lues, [])

    def test_reponse_tronquee_du_webhook_ne_fait_pas_relire(self):
        m = Monde([annonce()], webhook=["tronque", 200])
        tours(m, m.lecteur(), 6)
        self.assertEqual(m.lu_a_voix_haute.__len__(), 1)
        self.assertEqual(m.non_lues, [])

    def test_une_annonce_qui_attend_son_lue_ne_masque_pas_une_panne_de_son(self):
        # A est déjà dite et attend sa nouvelle tentative de « lue » ; B ne peut pas être dite (carte son absente)
        m = Monde([annonce("a1", cle=None), annonce("b1", cle=None)])
        lecteur = m.lecteur()
        lecteur.joues["a1"] = m.t + 3600
        def jouer_en_panne(config, texte, attente=None):
            raise subprocess.CalledProcessError(1, "aplay")
        lecteur.jouer = jouer_en_panne
        for _ in range(5):
            lecteur.tour()
        self.assertEqual([a["id"] for a in m.non_lues], ["a1", "b1"])  # B n'est jamais marquée lue sans avoir été dite

    def test_annonce_sans_cle_ou_etrangere_ne_declenche_pas_le_webhook(self):
        m = Monde([annonce("a1", cle=None), annonce("a2", cle="autre:xyz")])
        m.lecteur().tour()
        self.assertNotIn("webhook", m.evenements)
        self.assertEqual(m.evenements, ["jouer", "lue", "jouer", "lue"])
        self.assertEqual(m.non_lues, [])

    def test_404_sur_lue_compte_comme_termine(self):
        m = Monde([annonce()], lue=404)
        self.assertTrue(m.lecteur().traiter(annonce()))

    def test_echec_de_lue_laisse_l_annonce_non_lue(self):
        m = Monde([annonce()], lue=500)
        self.assertFalse(m.lecteur().traiter(annonce()))
        self.assertEqual(len(m.non_lues), 1)

    def test_annonce_en_echec_ne_bloque_pas_les_suivantes(self):
        m = Monde([annonce("a1", cle=None, texte="PIEGE"), annonce("a2", cle=None, texte="suite")])

        def casse_sur_piege(config, texte, attente=None):
            if texte == "PIEGE":
                raise UnicodeEncodeError("utf-8", "a", 0, 1, "demi-paire")
            m.lu_a_voix_haute.append(texte)

        lect = m.lecteur()
        lect.jouer = casse_sur_piege
        lect.tour()
        self.assertEqual(m.lu_a_voix_haute, ["suite"])
        self.assertEqual([a["id"] for a in m.non_lues], ["a1"])

    def test_annonce_qui_echoue_est_ecartee_apres_trois_tours_si_les_autres_passent(self):
        m = Monde([annonce("a1", cle=None, texte="PIEGE")])
        lect = m.lecteur()

        def casse(config, texte, attente=None):
            if texte == "PIEGE":
                raise subprocess.CalledProcessError(1, "piper")

        lect.jouer = casse
        for i in range(lecteur.ESSAIS_MAX):
            m.non_lues = [a for a in m.non_lues if a["id"] == "a1"] + [annonce(f"ok{i}", cle=None, texte="ok")]
            lect.tour()
        self.assertEqual([a["id"] for a in m.non_lues if a["id"] == "a1"], [])

    def test_si_tout_echoue_rien_n_est_abandonne(self):
        m = Monde([annonce("a1", cle=None), annonce("a2", cle=None)])
        lect = m.lecteur()

        def carte_absente(config, texte, attente=None):
            raise OSError("carte son absente")

        lect.jouer = carte_absente
        for _ in range(lecteur.ESSAIS_MAX + 2):
            lect.tour()
        self.assertEqual(len(m.non_lues), 2)

    def test_annonce_expiree_pendant_l_attente_n_est_pas_lue(self):
        m = Monde([annonce("a1", cle=None, valide_s=5)])
        m.t += 6
        m.lecteur().tour()
        self.assertEqual(m.lu_a_voix_haute, [])
        self.assertEqual(m.evenements, ["lue"])

    def test_lue_en_echec_ne_fait_pas_relire_a_chaque_tour(self):
        m = Monde([annonce()], lue=500)
        lect = m.lecteur()
        for _ in range(3):
            lect.tour()
        self.assertEqual(m.evenements.count("jouer"), 1)
        self.assertEqual(m.evenements.count("webhook"), 1)
        m.t += lecteur.ATTENTE_MAX_S + 1
        lect.tour()  # le délai est passé : seul « lue » est retenté
        self.assertEqual(m.evenements.count("jouer"), 1)
        self.assertEqual(m.evenements.count("lue"), 2)
        m.lue = 200
        m.t += lecteur.ATTENTE_MAX_S + 1
        lect.tour()
        self.assertEqual(m.non_lues, [])

    def test_ordre_d_abview_respecte(self):
        m = Monde([annonce("a1", cle=None, texte="premier"), annonce("a2", cle=None, texte="second")])
        m.lecteur().tour()
        self.assertEqual(m.lu_a_voix_haute, ["premier", "second"])

    def test_le_texte_n_est_jamais_journalise(self):
        import contextlib
        import io

        m = Monde([annonce(texte="PHRASE-SECRETE-RECONNAISSABLE")])
        sortie = io.StringIO()
        with contextlib.redirect_stdout(sortie):
            m.lecteur().tour()
        self.assertNotIn("PHRASE-SECRETE", sortie.getvalue())
        self.assertIn("lue", sortie.getvalue())


class TestSignature(unittest.TestCase):
    def test_meme_calcul_que_speak(self):
        # Valeur produite par src/webhook.ts (signer) de speak, pour les mêmes entrées.
        attendu = "7820d401ee10239d66464dbfb70c12da30486a45d0de2886b6f4049a7935d273"
        self.assertEqual(signer("secret-de-test", 1765360000, "abc123", '{"cle":"speak:é-1"}'), attendu)


class TestCarillon(unittest.TestCase):
    def test_le_carillon_est_un_wav_court_et_audible(self):
        with tempfile.TemporaryDirectory() as dossier:
            chemin = os.path.join(dossier, "c.wav")
            lecteur.ecrire_carillon(chemin)
            with wave.open(chemin) as w:
                self.assertEqual((w.getnchannels(), w.getsampwidth()), (1, 2))
                duree = w.getnframes() / w.getframerate()
                crete = max(abs(int.from_bytes(b[i:i + 2], "little", signed=True)) for b in [w.readframes(w.getnframes())] for i in range(0, len(b), 2))
            self.assertTrue(0.5 < duree < 2.0)
            self.assertTrue(5000 < crete < 32767)

    def test_carillon_actif_par_defaut_et_coupable(self):
        self.assertTrue(Config({}).carillon)
        self.assertFalse(Config({"CARILLON": "0"}).carillon)


class TestConfig(unittest.TestCase):
    def test_secrets_requis(self):
        self.assertEqual(Config({}).manquants(), ["ABVIEW_ADMIN_TOKEN", "SPEAK_WEBHOOK_SECRET"])
        self.assertEqual(CONFIG.manquants(), [])

    def test_carte_usb_par_defaut_pas_hdmi(self):
        self.assertEqual(Config({}).peripherique, "plughw:CARD=Audio,DEV=0")


class TestAffichageAvantLaVoix(unittest.TestCase):
    def lecteur(self, monde):
        return Lecteur(CONFIG, http_=monde.http, jouer=monde.jouer, attendre=monde.attendre, maintenant=monde.maintenant)

    def test_dite_puis_attente_puis_voix(self):
        monde = Monde([annonce(cle=None)])
        self.lecteur(monde).traiter(annonce(cle=None))
        self.assertEqual(monde.chrono[:3], ["dite", ("attente", CONFIG.delai_affichage), "jouer"])

    def test_la_voix_part_meme_si_dite_echoue(self):
        for etat in (500, "reseau"):
            monde = Monde([annonce(cle=None)])
            monde.dite = etat
            self.lecteur(monde).traiter(annonce(cle=None))
            self.assertEqual(monde.lu_a_voix_haute, ["Message de Marie. Bonjour"])
            self.assertNotIn(("attente", CONFIG.delai_affichage), monde.chrono)  # pas d'attente inutile

    def test_delai_reglable(self):
        self.assertEqual(Config({"DELAI_AFFICHAGE_S": "6"}).delai_affichage, 6.0)
        self.assertEqual(CONFIG.delai_affichage, 4.0)




class TestSynthesePendantLAttente(unittest.TestCase):
    def test_la_synthese_demarre_avant_le_delai_et_la_voix_apres_les_deux(self):
        ordre = []

        class FauxPiper:
            returncode = 0

            def communicate(self, entree, timeout=None):
                ordre.append("synthese-finie")
                return b"", b""

        vrai_popen, vrai_run = subprocess.Popen, subprocess.run
        subprocess.Popen = lambda cmd, **kw: (ordre.append("synthese-lancee"), FauxPiper())[1]
        subprocess.run = lambda cmd, **kw: ordre.append("aplay")
        try:
            lecteur.jouer_piper(CONFIG, "Message de Marie.", attente=lambda: ordre.append("delai"))
        finally:
            subprocess.Popen, subprocess.run = vrai_popen, vrai_run
        self.assertEqual(ordre[:3], ["synthese-lancee", "delai", "synthese-finie"])
        self.assertEqual(ordre[-1], "aplay")  # la voix ne part qu'après le délai et la synthèse


class TestVolumeVocal(unittest.TestCase):
    def test_le_vocal_est_normalise_au_niveau_de_la_voix_de_synthese(self):
        appels = []

        def faux_run(commande, **kw):
            appels.append(commande)
            return subprocess.CompletedProcess(commande, 0, stdout=b"RIFF")

        vrai = subprocess.run
        subprocess.run = faux_run
        try:
            lecteur.jouer_vocal(CONFIG, b"octets")
        finally:
            subprocess.run = vrai
        ffmpeg = next(c for c in appels if c[0] == "ffmpeg")
        self.assertEqual(ffmpeg[ffmpeg.index("-af") + 1], lecteur.FILTRE_VOLUME)
        for filtre in ("acompressor", "loudnorm", "alimiter"):  # le limiteur est ce qui évite la saturation
            self.assertIn(filtre, lecteur.FILTRE_VOLUME)
        self.assertEqual(ffmpeg[ffmpeg.index("-ar") + 1], "48000")  # loudnorm travaille en 192 kHz : on revient à un taux que la carte accepte
        self.assertIn("-nostdin", ffmpeg)


class TestVocal(unittest.TestCase):
    def test_vocal_signe_demande_puis_joue_apres_le_prefixe(self):
        m = Monde([annonce(cle="speak:abc")])
        m.lecteur().tour()
        url, entetes = m.dernier_audio
        self.assertEqual(url, "http://speak:3001/audio/speak%3Aabc")
        attendu = lecteur.signer_audio("secret-de-test", entetes["x-speak-horodatage"], entetes["x-speak-id"], "/audio/speak%3Aabc")
        self.assertEqual(entetes["x-speak-signature"], attendu)
        self.assertEqual(m.vocal_joue, b"OCTETS")
        self.assertEqual([c for c in m.chrono if c in ("jouer", "vocal")], ["jouer", "vocal"])

    def test_vocal_illisible_n_est_pas_rejoue_en_boucle(self):
        m = Monde([annonce()])
        m.vocal_echec = True
        m.lecteur().tour()
        self.assertEqual(m.lu_a_voix_haute.__len__(), 1)
        self.assertEqual(m.evenements, ["jouer", "webhook", "lue"])
        self.assertEqual(m.non_lues, [])

    def test_panne_de_speak_n_abandonne_jamais_l_annonce(self):
        m = Monde([annonce(id_="a1"), annonce(id_="b1", cle="agenda:1")])
        m.audio_statut = "reseau"
        lec = m.lecteur()
        tours(m, lec, 6)
        self.assertEqual([a["id"] for a in m.non_lues], ["a1"])

    def test_vocal_introuvable_marque_lue_sans_voix_ni_webhook(self):
        m = Monde([annonce()])
        m.audio_statut = 404
        m.lecteur().tour()
        self.assertEqual(m.evenements, ["lue"])
        self.assertEqual(m.sons, ["audio"])

    def test_speak_en_panne_laisse_l_annonce_non_lue_et_silencieuse(self):
        m = Monde([annonce()])
        m.audio_statut = "reseau"
        m.lecteur().tour()
        self.assertEqual(m.evenements, [])
        self.assertEqual(m.sons, ["audio"])
        self.assertEqual(len(m.non_lues), 1)

    def test_annonce_sans_cle_speak_ne_demande_pas_de_vocal(self):
        m = Monde([annonce(cle="agenda:1")])
        m.lecteur().tour()
        self.assertEqual(m.evenements, ["jouer", "lue"])


class TestSignatureAudio(unittest.TestCase):
    def test_signature_identique_a_celle_de_speak(self):
        # Valeur calculée avec createHmac de Node sur « audio.1000000.id-fixe./audio/speak%3Aabc » (signerAudio de speak)
        self.assertEqual(
            lecteur.signer_audio("secret-de-test", 1000000, "id-fixe", "/audio/speak%3Aabc"),
            "2cba9b08ecc3e43653a1a701c72133eaa02b4826cc17df99c8b48c05ab431594",
        )

    def test_signer_audio_distinct_du_webhook(self):
        self.assertNotEqual(lecteur.signer_audio("s", 1, "i", "/audio/x"), lecteur.signer("s", 1, "i", "/audio/x"))


if __name__ == "__main__":
    unittest.main()
