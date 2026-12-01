"""Tests du script du capteur : `python3 -m unittest discover -s scripts/capteur-presence`.

Le script importe `serial` (pyserial, paquet python3-serial du Pi) : on le remplace par un module vide, les tests
n'ouvrent aucun port."""
import sys
import types
import unittest
from unittest import mock

sys.modules.setdefault("serial", types.ModuleType("serial"))

import ld2410_veille as v


def trame(etat: int, d_mob=0, d_stat=0, d_det=0, type_=0x02) -> bytes:
    """Trame de données du LD2410C : entête, longueur 13, type, AA, état, distances (cm), 55 00, fin."""
    donnees = bytes([type_, 0xAA, etat]) + d_mob.to_bytes(2, "little") + b"\x00" + d_stat.to_bytes(2, "little") + b"\x00" + d_det.to_bytes(2, "little") + b"\x55\x00"
    return v.ENTETE + len(donnees).to_bytes(2, "little") + donnees + v.FIN


class Port:
    """Port série simulé : rend les blocs un par un, puis du silence (b"")."""

    def __init__(self, *blocs: bytes):
        self.blocs = list(blocs)

    def read(self, _n):
        return self.blocs.pop(0) if self.blocs else b""


def lues(*blocs: bytes, n: int):
    generateur = v.lire_trames(Port(*blocs))
    return [next(generateur) for _ in range(n)]


class TestLireTrames(unittest.TestCase):
    def test_personne(self):
        self.assertEqual(lues(trame(0), n=1), [(0, None)])

    def test_mouvement_et_immobile_donnent_la_distance_detectee(self):
        self.assertEqual(lues(trame(1, d_mob=80, d_det=75), n=1), [(1, 75)])
        self.assertEqual(lues(trame(2, d_stat=150, d_det=140), n=1), [(2, 140)])

    def test_sans_distance_detectee_on_prend_la_mobile_puis_l_immobile(self):
        self.assertEqual(lues(trame(1, d_mob=80), n=1), [(1, 80)])
        self.assertEqual(lues(trame(2, d_stat=150), n=1), [(2, 150)])

    def test_mode_ingenieur_aussi(self):
        self.assertEqual(lues(trame(1, d_det=60, type_=0x01), n=1), [(1, 60)])

    def test_silence_rend_none_pour_laisser_tourner_la_boucle(self):
        self.assertEqual(lues(n=2), [None, None])

    def test_trame_coupee_entre_deux_lectures(self):
        entiere = trame(1, d_det=90)
        sortie = [x for x in lues(entiere[:8], entiere[8:], n=3) if x is not None]
        self.assertEqual(sortie, [(1, 90)])

    def test_octets_perdus_avant_la_trame(self):
        self.assertEqual([x for x in lues(b"\x00\x13" + trame(1, d_det=50), n=2) if x is not None], [(1, 50)])

    def test_plusieurs_trames_dans_un_bloc(self):
        self.assertEqual(lues(trame(1, d_det=50) + trame(0), n=2), [(1, 50), (0, None)])

    def test_reponse_de_commande_ignoree(self):
        reponse = v.ENTETE + (4).to_bytes(2, "little") + b"\xff\x01\x00\x00" + v.FIN  # pas de AA
        self.assertEqual([x for x in lues(reponse, n=2) if x is not None], [])


class TestEnvoi(unittest.TestCase):
    def test_regler_rend_vrai_si_le_serveur_repond(self):
        with mock.patch.object(v, "api", return_value={}) as api:
            self.assertTrue(v.regler(True))
        api.assert_called_once_with("PUT", {"actif": True})

    def test_regler_rend_faux_si_le_serveur_est_injoignable(self):
        with mock.patch.object(v, "api", side_effect=OSError("down")):
            self.assertFalse(v.regler(False))

    def test_desynchronise_compare_a_l_etat_du_serveur(self):
        with mock.patch.object(v, "api", return_value={"actif": True}):
            self.assertFalse(v._desynchronise(True))
            self.assertTrue(v._desynchronise(False))

    def test_desynchronise_serveur_injoignable_ne_force_rien(self):
        with mock.patch.object(v, "api", side_effect=OSError("down")):
            self.assertFalse(v._desynchronise(True))


if __name__ == "__main__":
    unittest.main()
