"""Serveur web local : la page (assemblee depuis web/) et l'API JSON."""
import json
import os
import re
import time
from http.server import BaseHTTPRequestHandler

from urllib.parse import parse_qs, urlparse

from . import ofl
from .config import REMOTE_DIR, WEB_DIR


INCLUDE = re.compile(r"^<!-- include ([\w./-]+) -->\n", re.M)


def read_web(name):
    """Contenu d'un fichier de web/ ; refuse d'en sortir (pas de « .. »)."""
    root = os.path.realpath(WEB_DIR)
    path = os.path.realpath(os.path.join(root, name))
    if os.path.commonpath([root, path]) != root:
        raise ValueError("fichier hors de web/ : " + name)
    with open(path, encoding="utf-8") as f:
        return f.read()


def expand_includes(text, depth=0):
    """`<!-- include partials/x.html -->` (seul sur sa ligne) est remplace par le contenu du fichier, y compris dans les inclus."""
    if depth > 5:
        raise ValueError("inclusions trop imbriquees")
    return INCLUDE.sub(lambda m: expand_includes(read_web(m.group(1)), depth + 1), text)


def build_page():
    """La page assemblee depuis web/ : les inclusions (partials/), les feuilles de style et les scripts sont recopies
    dans index.html. Une seule page autonome : la telecommande telephone la recoit d'un bloc par le canal P2P,
    sans chemin relatif a resoudre (donc pas de modules ES, pas d'etape de compilation)."""
    page = expand_includes(read_web("index.html"))
    page = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: "<style>\n" + read_web(m.group(1)) + "</style>", page)
    page = re.sub(r'<script src="([^"]+)"></script>', lambda m: "<script>\n" + read_web(m.group(1)) + "</script>", page)
    return page.encode("utf-8")


class Handler(BaseHTTPRequestHandler):
    engine = None   # le moteur, donne au demarrage (damogran.py)

    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _events(self):
        """Etat pousse en direct (Server-Sent Events) : envoye des qu'il change, 20 fois par seconde au plus.
        Les onglets Damogran l'ecoutent au lieu d'interroger chaque seconde ; ils relaient aux telephones."""
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        last, quiet = None, 0.0
        try:
            while True:
                body, sig = self.engine.snapshot_json(with_sig=True)
                if sig != last or quiet >= 1.0:   # un changement, ou au moins une fois par seconde (compteur de paquets)
                    self.wfile.write(b"data: " + body + b"\n\n")
                    self.wfile.flush()
                    last, quiet = sig, 0.0
                time.sleep(0.05)
                quiet += 0.05
        except (OSError, ValueError):   # onglet ferme
            return

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/api/ofl":   # bibliotheque de modeles (reglages > modeles), embarquee : voir app/ofl.py
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            try:
                if "key" in q:
                    res = ofl.fixture(q["key"])
                elif "suggest" in q:   # modeles de la bibliotheque qui ont ces canaux
                    res = ofl.suggest(q["suggest"])
                elif "categories" in q:
                    res = {"categories": ofl.categories()}
                else:
                    res = ofl.search(q.get("q", ""), q.get("channels"), q.get("category"))
                self._send(200, res)
            except ofl.OflError as e:
                self._send(500, {"error": str(e)})
            return
        if url.path == "/remote/mini.html":   # client autonome de la telecommande (voir remote.js : lien data:)
            with open(os.path.join(REMOTE_DIR, "mini.html"), "rb") as f:
                self._send(200, f.read(), "text/html; charset=utf-8")
            return
        if self.path in ("/", "/index.html"):
            self._send(200, build_page(), "text/html; charset=utf-8")
        elif self.path == "/api/state":
            self._send(200, self.engine.snapshot_json())
        elif self.path == "/api/events":
            self._events()
        else:
            self._send(404, {"error": "not found"})

    ROUTES = {"/api/state": "patch_state", "/api/config": "set_config", "/api/input": "set_input",
              "/api/layout": "set_layout", "/api/midi": "midi_input", "/api/scene": "scene_action",
              "/api/discover": "start_discovery", "/api/test": "test_channels"}

    def do_POST(self):
        try:
            action = self.ROUTES.get(self.path)
            if not action:
                return self._send(404, {"error": "not found"})
            n = int(self.headers.get("Content-Length") or 0)
            getattr(self.engine, action)(json.loads(self.rfile.read(n) or b"{}"))
            self._send(200, {"ok": True})
        except Exception as e:  # renvoie l'erreur a l'interface plutot que de planter
            self._send(400, {"error": str(e)})
