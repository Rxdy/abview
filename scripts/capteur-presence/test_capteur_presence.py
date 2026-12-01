"""Tests du capteur de présence : `python3 -m unittest discover -s scripts/capteur-presence`."""
import json
import threading
import unittest
import urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer
from types import SimpleNamespace

import capteur_presence as cp


class EnvoiSimule:
    def __init__(self, reussit=True):
        self.appels = []
        self.reussit = reussit

    def __call__(self, actif):
        self.appels.append(actif)
        return self.reussit


def veilleur(envoi, t0=0.0):
    return cp.Veilleur(envoi, temporisation=600, renouvellement=30, maintenant=t0)


class TestVeilleur(unittest.TestCase):
    def test_pas_de_veille_avant_la_temporisation(self):
        envoi = EnvoiSimule()
        v = veilleur(envoi)
        v.pas(False, 599)
        self.assertEqual(envoi.appels, [])

    def test_veille_apres_dix_minutes_sans_mouvement(self):
        envoi = EnvoiSimule()
        v = veilleur(envoi)
        v.pas(False, 600)
        self.assertEqual(envoi.appels, [True])
        self.assertTrue(v.en_veille)

    def test_un_mouvement_repousse_la_temporisation(self):
        envoi = EnvoiSimule()
        v = veilleur(envoi)
        v.pas(True, 500)
        v.pas(False, 1000)  # 500 s depuis le mouvement
        self.assertEqual(envoi.appels, [])
        v.pas(False, 1100)
        self.assertEqual(envoi.appels, [True])

    def test_un_mouvement_pendant_la_veille_rallume_tout_de_suite(self):
        envoi = EnvoiSimule()
        v = veilleur(envoi)
        v.pas(False, 600)
        v.pas(True, 610)
        self.assertEqual(envoi.appels, [True, False])
        self.assertFalse(v.en_veille)

    def test_la_veille_est_renouvelee_toutes_les_trente_secondes(self):
        envoi = EnvoiSimule()
        v = veilleur(envoi)
        v.pas(False, 600)
        v.pas(False, 620)
        self.assertEqual(envoi.appels, [True])
        v.pas(False, 630)
        self.assertEqual(envoi.appels, [True, True])

    def test_capteur_illisible_rallume_l_ecran_et_ne_demande_pas_la_veille(self):
        envoi = EnvoiSimule()
        v = veilleur(envoi)
        v.pas(False, 600)
        v.pas(None, 605)
        self.assertEqual(envoi.appels, [True, False])
        v.pas(None, 5000)  # panne qui dure : rien de plus
        self.assertEqual(envoi.appels, [True, False])

    def test_capteur_illisible_des_le_depart_ne_fait_rien(self):
        envoi = EnvoiSimule()
        veilleur(envoi).pas(None, 100)
        self.assertEqual(envoi.appels, [])

    def test_serveur_injoignable_la_veille_n_est_pas_comptee_et_on_reessaie(self):
        envoi = EnvoiSimule(reussit=False)
        v = veilleur(envoi)
        v.pas(False, 600)
        self.assertFalse(v.en_veille)
        v.pas(False, 601)
        self.assertEqual(envoi.appels, [True, True])

    def test_sortie_perdue_est_redemandee_jusqu_a_confirmation(self):
        envoi = EnvoiSimule()
        v = veilleur(envoi)
        v.pas(False, 600)
        envoi.reussit = False
        v.pas(True, 610)  # la sortie échoue
        self.assertTrue(v.sortie_a_confirmer)
        envoi.reussit = True
        v.pas(False, 611)  # redemandée même sans mouvement
        self.assertEqual(envoi.appels, [True, False, False])
        self.assertFalse(v.sortie_a_confirmer)
        v.pas(False, 612)
        self.assertEqual(len(envoi.appels), 3)

    def test_sortie_perdue_puis_capteur_illisible_reessaie_aussi(self):
        envoi = EnvoiSimule()
        v = veilleur(envoi)
        v.pas(False, 600)
        envoi.reussit = False
        v.pas(True, 610)
        envoi.reussit = True
        v.pas(None, 611)
        self.assertEqual(envoi.appels, [True, False, False])


def lecture(sorties):
    """Exécuteur simulé : rend les sorties successives (code, texte), ou lève si c'est une exception."""
    restant = list(sorties)

    def executer(commande, **_):
        suivant = restant.pop(0)
        if isinstance(suivant, Exception):
            raise suivant
        code, texte = suivant
        return SimpleNamespace(returncode=code, stdout=texte)

    return executer


class TestLireGpio(unittest.TestCase):
    def test_libgpiod_2_actif_et_inactif(self):
        self.assertTrue(cp.lire_gpio("gpiochip0", 17, lecture([(0, '"17"=active\n')])))
        self.assertFalse(cp.lire_gpio("gpiochip0", 17, lecture([(0, '"17"=inactive\n')])))

    def test_libgpiod_1_apres_l_echec_de_la_syntaxe_2(self):
        self.assertTrue(cp.lire_gpio("gpiochip0", 17, lecture([(1, ""), (0, "1\n")])))
        self.assertFalse(cp.lire_gpio("gpiochip0", 17, lecture([(1, ""), (0, "0\n")])))

    def test_valeur_numerique_au_format_egal(self):
        self.assertTrue(cp.lire_gpio("gpiochip0", 17, lecture([(0, "17=1")])))
        self.assertFalse(cp.lire_gpio("gpiochip0", 17, lecture([(0, "17=0")])))

    def test_commande_absente_ou_en_echec_donne_none(self):
        self.assertIsNone(cp.lire_gpio("gpiochip0", 17, lecture([FileNotFoundError()])))
        self.assertIsNone(cp.lire_gpio("gpiochip0", 17, lecture([(1, ""), (1, "")])))
        self.assertIsNone(cp.lire_gpio("gpiochip0", 17, lecture([(0, "n'importe quoi"), (0, "autre")])))


class _Serveur(BaseHTTPRequestHandler):
    recu = []
    statut = 200

    def do_PUT(self):
        longueur = int(self.headers["Content-Length"])
        _Serveur.recu.append((self.path, self.headers["Authorization"], json.loads(self.rfile.read(longueur))))
        self.send_response(_Serveur.statut)
        self.end_headers()

    def log_message(self, *_):
        pass


class TestEnvoi(unittest.TestCase):
    def setUp(self):
        _Serveur.recu = []
        _Serveur.statut = 200
        self.serveur = HTTPServer(("127.0.0.1", 0), _Serveur)
        threading.Thread(target=self.serveur.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.serveur.server_port}"

    def tearDown(self):
        self.serveur.shutdown()
        self.serveur.server_close()

    def test_la_veille_porte_le_jeton_et_la_validite(self):
        self.assertTrue(cp.envoyer_veille(self.url + "/", "secret", True, 90))
        self.assertEqual(_Serveur.recu, [("/veille", "Bearer secret", {"actif": True, "valideSecondes": 90})])

    def test_la_sortie_n_a_pas_de_validite(self):
        self.assertTrue(cp.envoyer_veille(self.url, "secret", False, 90))
        self.assertEqual(_Serveur.recu[0][2], {"actif": False})

    def test_refus_du_serveur_ou_serveur_absent_donne_faux(self):
        _Serveur.statut = 401
        self.assertFalse(cp.envoyer_veille(self.url, "mauvais", True, 90))
        self.assertFalse(cp.envoyer_veille("http://127.0.0.1:1", "x", True, 90))


if __name__ == "__main__":
    unittest.main()
