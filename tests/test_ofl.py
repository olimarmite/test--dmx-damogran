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

    def test_pinned_commit(self):
        self.assertRegex(ofl.OFL_COMMIT, r"^[0-9a-f]{40}$")
        self.assertIn(ofl.OFL_COMMIT, ofl.FIXTURE_URL)


if __name__ == "__main__":
    unittest.main()
