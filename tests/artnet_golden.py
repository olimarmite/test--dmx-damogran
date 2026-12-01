"""La lumiere envoyee ne doit pas changer d'une version a l'autre : on rejoue des actions fixes avec une config fixe
et on compare les paquets ArtDmx (sans le numero de sequence) a un fichier de reference (golden/artnet.json).

    python3 tests/artnet_golden.py                      compare la version du depot a la reference
    python3 tests/artnet_golden.py --generate DOSSIER   ecrit la reference a partir d'un dossier (ex. une ancienne version)
"""
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GOLDEN = os.path.join(ROOT, "tests", "golden", "artnet.json")
CAP_PORT, WEB_PORT = 16454, 18390
CONFIG = {"target_ip": "127.0.0.1", "bind_ip": "", "port": CAP_PORT, "fps": 30, "fixtures": [
    {"id": "f1", "name": "A", "universe": 0, "address": 1, "layout": "D,R,G,B,L,0"},
    {"id": "f2", "name": "B", "universe": 0, "address": 7, "layout": "D,R,G,B,L,0"},
    {"id": "f3", "name": "C", "universe": 1, "address": 1, "layout": "D,R,G,B"},
    {"id": "f4", "name": "D", "universe": 1, "address": 10, "layout": "R,G,B,255"},   # sans dimmer, valeur fixe 255
    {"id": "f5", "name": "E", "universe": 0, "address": 20, "layout": "D,R,G,B,W,A,U"},
]}
STEPS = [
    ("rouge", {"fixtures": {"f1": {"dim": 255, "r": 255, "g": 0, "b": 0, "h": 0, "s": 255}, "f3": {"dim": 200, "r": 10, "g": 20, "b": 30}}}),
    ("blanc chaud", {"fixtures": {"f2": {"dim": 180, "r": 255, "g": 120, "b": 40, "l": 90, "k": 2700}, "f5": {"dim": 255, "w": 200, "a": 50, "u": 10}}}),
    ("master 128", {"master": 128}),
    ("blackout", {"blackout": True}),
    ("retour", {"blackout": False, "master": 255}),
    ("sans dimmer", {"fixtures": {"f4": {"dim": 100, "r": 200, "g": 100, "b": 50}}}),
]


def run(src):
    work = tempfile.mkdtemp(prefix="dmx_golden_")
    dst = os.path.join(work, "app")
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns(".git", "tests", "config.json", "state.json", "__pycache__"))
    with open(os.path.join(dst, "config.json"), "w") as f:
        json.dump(CONFIG, f)
    cap = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    cap.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    cap.bind(("127.0.0.1", CAP_PORT))
    cap.settimeout(0.05)
    proc = subprocess.Popen([sys.executable, "damogran.py", "--no-browser", "--port", str(WEB_PORT)], cwd=dst,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = "http://127.0.0.1:%d" % WEB_PORT
    for _ in range(60):
        try:
            urllib.request.urlopen(base + "/api/state", timeout=1)
            break
        except OSError:
            time.sleep(0.1)
    out = {}
    try:
        for name, body in STEPS:
            req = urllib.request.Request(base + "/api/state", json.dumps(body).encode(), {"Content-Type": "application/json"})
            urllib.request.urlopen(req, timeout=3).read()
            time.sleep(0.4)
            last, t0 = {}, time.time()
            while time.time() - t0 < 0.4:
                try:
                    d, _ = cap.recvfrom(2048)
                except socket.timeout:
                    continue
                if d[:8] == b"Art-Net\x00" and d[8:10] == b"\x00\x50":
                    last[d[14] | (d[15] << 8)] = (bytes(d[:12]) + bytes(d[13:])).hex()   # sans l'octet de sequence
            out[name] = {str(u): v for u, v in sorted(last.items())}
    finally:
        proc.terminate()
        proc.wait()
        cap.close()
        shutil.rmtree(work, ignore_errors=True)
    return out


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--generate":
        frames = run(os.path.abspath(sys.argv[2]))
        os.makedirs(os.path.dirname(GOLDEN), exist_ok=True)
        with open(GOLDEN, "w") as f:
            json.dump(frames, f, indent=1, sort_keys=True)
        print("reference ecrite :", GOLDEN, "(%d etapes)" % len(frames))
        sys.exit(0)
    with open(GOLDEN) as f:
        gold = json.load(f)
    now = run(ROOT)
    ok = True
    for name in gold:
        same = bool(now.get(name)) and now.get(name) == gold[name]
        ok &= same
        print("%-14s %s" % (name, "identique" if same else "DIFFERENT"))
    print("RESULTAT :", "OK" if ok else "ECHEC")
    sys.exit(0 if ok else 1)
