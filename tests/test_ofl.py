import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app import ofl


class ChannelToken(unittest.TestCase):
    def test_intensity_and_colors(self):
        self.assertEqual(ofl.channel_token({"capability": {"type": "Intensity"}}), "D")
        self.assertEqual(ofl.channel_token({"capability": {"type": "ColorIntensity", "color": "Red"}}), "R")
        self.assertEqual(ofl.channel_token({"capability": {"type": "ColorIntensity", "color": "Lime"}}), "L")
        self.assertEqual(ofl.channel_token({"capability": {"type": "ColorIntensity", "color": "Warm White"}}), "W")

    def test_unknown_is_empty(self):
        self.assertEqual(ofl.channel_token({"capability": {"type": "ShutterStrobe"}}), "0")
        self.assertEqual(ofl.channel_token({"capabilities": [{"type": "NoFunction"}, {"type": "ShutterStrobe"}]}), "0")
        self.assertEqual(ofl.channel_token(None), "0")


class Keys(unittest.TestCase):
    def test_key_must_look_like_maker_slash_fixture(self):
        for bad in ("../x", "etc", "etc/../x", "ETC/spot", "http://x/y", ""):
            with self.assertRaises(ofl.OflError):
                ofl.fixture(bad)

    def test_index_matches_pinned_commit(self):
        self.assertRegex(ofl.OFL_COMMIT, r"^[0-9a-f]{40}$")
        self.assertEqual(ofl._load()["commit"], ofl.OFL_COMMIT)   # sinon : relancer tools/build_ofl_index.py


class Search(unittest.TestCase):
    def names(self, *a, **k):
        return [r["maker"] + " " + r["name"] for r in ofl.search(*a, **k)["results"]]

    def test_fold(self):
        self.assertEqual(ofl.fold("Éclairage LED-PAR"), "eclairage led par")

    def test_maker_and_model(self):
        self.assertEqual(self.names("etc colorsource")[:2], ["ETC ColorSource PAR", "ETC ColorSource Spot"])

    def test_accents_case_typos_and_glued_words(self):
        for q in ("ETC COLORSOURCE", "colour source", "color souce", "colorsorce"):
            self.assertIn("ETC ColorSource Spot", self.names(q), q)

    def test_french_category_and_filters(self):
        self.assertGreater(ofl.search("lyre")["total"], 10)
        r = ofl.search("par", channels=6)["results"]
        self.assertTrue(r and all(6 in x["counts"] for x in r))
        self.assertTrue(all("Lyre" in x["categories"] for x in ofl.search("", category="Moving Head")["results"]))

    def test_empty_query_returns_nothing(self):
        self.assertEqual(ofl.search("  ")["total"], 0)


class TemplateChannels(unittest.TestCase):
    """Gradateurs, barres et matrices : canaux definis par modele (« Dimmer $pixelKey ») et blocs de matrice."""
    def test_index_expands_templates(self):
        self.assertEqual([m["layout"] for m in ofl.fixture("eurolite/edx-4")["modes"]], ["D", "D,D,D,D"])
        self.assertEqual(ofl.fixture("eurolite/edx-4")["modes"][1]["channels"], ["Dimmer 1", "Dimmer 2", "Dimmer 3", "Dimmer 4"])

    def test_builder(self):
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))
        import build_ofl_index as b
        d = {"matrix": {"pixelCount": [3, 1, 1]}, "templateChannels": {"Red $pixelKey": {"capability": {"type": "ColorIntensity", "color": "Red"}},
                                                                     "Blue $pixelKey": {"capability": {"type": "ColorIntensity", "color": "Blue"}}}}
        chans = b.expand_mode(d, [{"insert": "matrixChannels", "repeatFor": "eachPixelABC", "channelOrder": "perPixel", "templateChannels": ["Red $pixelKey", "Blue $pixelKey"]}])
        self.assertEqual(chans, ["Red 1", "Blue 1", "Red 2", "Blue 2", "Red 3", "Blue 3"])
        self.assertEqual([ofl.channel_token(b.channel_def(d, c)) for c in chans], ["R", "B"] * 3)
        self.assertEqual(b.expand_mode(d, [{"insert": "matrixChannels", "repeatFor": ["1", "2"], "channelOrder": "perChannel", "templateChannels": ["Red $pixelKey", "Blue $pixelKey"]}]),
                         ["Red 1", "Red 2", "Blue 1", "Blue 2"])
        self.assertEqual(b.pixel_keys({"pixelCount": [2, 2, 1]}), ["(1, 1)", "(2, 1)", "(1, 2)", "(2, 2)"])


class Suggest(unittest.TestCase):
    def test_exact_first(self):
        r = ofl.suggest("D,R,G,B,L,0")
        self.assertGreaterEqual(r["exact"], 2)
        top = [(x["name"], x["mode"], x["match"]) for x in r["results"][:2]]
        self.assertIn(("ColorSource Spot", "Direct", "exact"), top)
        self.assertTrue(all(x["match"] == "near" for x in r["results"][r["exact"]:]))

    def test_exact_is_identical_and_near_differs_by_one_channel(self):
        want = "D,R,G,B,L,0".split(",")
        for x in ofl.suggest("D,R,G,B,L,0", limit=50)["results"]:
            lay = [m for m in ofl.fixture(x["key"])["modes"] if m["name"] == x["mode"]][0]["layout"].split(",")
            self.assertEqual(sum(a != b for a, b in zip(lay, want)), 0 if x["match"] == "exact" else 1, x)

    def test_nothing_to_suggest(self):
        self.assertEqual(ofl.suggest("0,0")["results"], [])

    def test_rdm(self):
        self.assertEqual(ofl.by_rdm(25972, 517)["key"], "etc/colorsource-spot")
        self.assertIsNone(ofl.by_rdm(1, 1))

    def test_fixture_channel_names(self):
        m = [x for x in ofl.fixture("etc/colorsource-spot")["modes"] if x["name"] == "Direct"][0]
        self.assertEqual(m["channels"], ["Intensity", "Red", "Green", "Blue", "Lime", "Strobe"])


if __name__ == "__main__":
    unittest.main()
