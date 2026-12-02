import copy
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.config import clean_remote, default_model_name, layout_key, normalize_config, parse_layout


def legacy():
    return {"grid": {"cols": 12, "rows": 7}, "fixtures": [
        {"id": "f1", "name": "a", "universe": 0, "address": 1, "layout": "D,R,G,B,L,0", "x": 3, "y": 2},
        {"id": "f2", "name": "b", "universe": 0, "address": 7, "layout": "d, r,g,b,l,0"},
        {"id": "f3", "name": "c", "universe": 1, "address": 1, "layout": "R,G,B,255"}]}


class ParseLayout(unittest.TestCase):
    def test_tokens(self):
        self.assertEqual(parse_layout("D,R,G,B,255"), ["D", "R", "G", "B", 255])
        self.assertEqual(parse_layout("d; r g -"), ["D", "R", "G", 0])

    def test_fixed_values_clamped(self):
        self.assertEqual(parse_layout("999"), [255])

    def test_default_model_name(self):
        self.assertEqual(default_model_name("D"), "1 canal : D")
        self.assertEqual(default_model_name("D,R,G,B,L,0"), "6 canaux : D R G B L –")


class Normalize(unittest.TestCase):
    def test_one_model_per_layout(self):
        cfg = normalize_config(legacy())
        self.assertEqual(len(cfg["models"]), 2)   # « D,R,G,B,L,0 » et « d, r,g,b,l,0 » sont le meme modele
        self.assertEqual(cfg["fixtures"][0]["model"], cfg["fixtures"][1]["model"])

    def test_layout_copied_from_model_and_fixed_values_kept(self):
        cfg = normalize_config(legacy())
        self.assertEqual(cfg["fixtures"][2]["layout"], "R,G,B,255")
        self.assertEqual(cfg["fixtures"][1]["layout"], cfg["models"][0]["layout"])

    def test_grid_cell_becomes_free_position(self):
        pos = normalize_config(legacy())["fixtures"][0]["pos"]
        self.assertAlmostEqual(pos[0], 3.5 / 12, places=3)
        self.assertAlmostEqual(pos[1], 2.5 / 7, places=3)

    def test_idempotent(self):
        once = normalize_config(legacy())
        self.assertEqual(normalize_config(copy.deepcopy(once)), once)

    def test_groups_collected_from_fixtures(self):
        cfg = legacy()
        cfg["fixtures"][0]["groups"] = ["Faces", "Faces", ""]
        out = normalize_config(cfg)
        self.assertEqual(out["fixtures"][0]["groups"], ["Faces"])
        self.assertEqual(out["groups"], ["Faces"])

    def test_layout_key(self):
        self.assertEqual(layout_key("D, R,G"), layout_key("d,r,g"))


class ModelSource(unittest.TestCase):
    def test_library_source_kept_and_cleaned(self):
        from app.config import clean_model
        self.assertEqual(clean_model({"id": "m1", "layout": "D", "source": {"ofl": "etc/colorsource-spot", "mode": "Direct"}})["source"],
                         {"ofl": "etc/colorsource-spot", "mode": "Direct"})
        self.assertNotIn("source", clean_model({"id": "m1", "layout": "D", "source": {"ofl": "../x"}}))


class Remote(unittest.TestCase):
    def test_mode_and_cleaning(self):
        r = clean_remote({"on": 1, "id": "abc def", "key": "k<>", "page": "javascript:x", "mode": "data"})
        self.assertEqual((r["id"], r["key"], r["page"], r["mode"]), ("abcdef", "k", "", "data"))
        self.assertEqual(clean_remote({"mode": "autre"})["mode"], "hosted")

    def test_turn(self):
        t = clean_remote({"turn": {"urls": "turn:a.example.com:3478 turns:a.example.com:443?transport=tcp http://x javascript:1", "user": "u", "pass": "p\n"}})["turn"]
        self.assertEqual(t, {"urls": ["turn:a.example.com:3478", "turns:a.example.com:443?transport=tcp"], "user": "u", "pass": "p"})
        self.assertEqual(clean_remote({"turn": {"urls": "turn:a:1", "user": "u"}})["turn"], {})   # mot de passe manquant
        self.assertEqual(clean_remote({})["turn"], {})


if __name__ == "__main__":
    unittest.main()
