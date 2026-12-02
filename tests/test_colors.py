import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app import colors


class WhiteWithoutRgb(unittest.TestCase):
    """Un projecteur sans rouge, vert et bleu ensemble (ex. D,L,W,G,R,U) : le blanc n'est jamais noir."""
    def test_never_black(self):
        for chans in ("lwgr", "w", "rgl", "wa", "rg"):
            for k in (2700, 4000, 6500):
                mix = colors.white_mix(chans, k, 0.0)
                self.assertTrue(mix and max(mix.values()) == 1.0, (chans, k, mix))
                self.assertTrue(set(mix) <= set(chans), (chans, mix))

    def test_cool_white_without_blue_uses_white_led(self):
        self.assertGreaterEqual(colors.white_mix("lwgr", 6500, 0.0).get("w", 0), 0.99)

    def test_rgb_fixtures_unchanged(self):   # chemin habituel (rouge, vert, bleu + une LED) : le meme qu'avant
        mix = colors.white_mix("rgbl", 3200, 0.0)
        self.assertEqual(set(mix), {"r", "g", "b", "l"})


if __name__ == "__main__":
    unittest.main()
