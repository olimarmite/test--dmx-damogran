import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app import web


class BuildPage(unittest.TestCase):
    def setUp(self):
        self.page = web.build_page().decode("utf-8")

    def test_everything_is_inlined(self):
        self.assertNotIn("<!-- include", self.page)
        self.assertNotRegex(self.page, r'<link rel="stylesheet"')
        self.assertNotRegex(self.page, r'<script src=')

    def test_ids_are_unique(self):
        html = re.sub(r"<script>.*?</script>|<style>.*?</style>", "", self.page, flags=re.S)
        ids = re.findall(r'\bid="([^"]+)"', html)
        dup = sorted({i for i in ids if ids.count(i) > 1})
        self.assertEqual(dup, [])

    def test_script_ids_exist_in_markup(self):
        """Chaque $("xxx") ecrit dans un script de web/js/ cible un id present dans la page (ou cree par le script)."""
        html = re.sub(r"<script>.*?</script>", "", self.page, flags=re.S)
        present = set(re.findall(r'\bid="([^"]+)"', html))
        missing = set()
        for root, _, files in os.walk(os.path.join(web.WEB_DIR, "js")):
            for fn in files:
                with open(os.path.join(root, fn), encoding="utf-8") as f:
                    src = f.read()
                for i in re.findall(r'\$\("([A-Za-z0-9_-]+)"\)', src):
                    if i not in present:
                        missing.add(fn + ":" + i)
        self.assertEqual(sorted(missing), [])


class Includes(unittest.TestCase):
    def test_nested_includes(self):
        self.assertIn('data-pane="keys"', web.expand_includes("<!-- include partials/settings.html -->\n"))

    def test_cannot_leave_web_dir(self):
        for bad in ("../app/config.py", "partials/../../app/web.py", "/etc/passwd"):
            with self.assertRaises((ValueError, OSError)):
                web.read_web(bad)

    def test_loop_is_refused(self):
        with self.assertRaises(ValueError):
            web.expand_includes("<!-- include partials/header.html -->\n", depth=6)


if __name__ == "__main__":
    unittest.main()
