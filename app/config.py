"""Fichiers de reglages (config.json) et d'etat (state.json), valeurs par defaut, petits utilitaires."""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_PATH = os.path.join(ROOT, "config.json")
STATE_PATH = os.path.join(ROOT, "state.json")
WEB_DIR = os.path.join(ROOT, "web")
REMOTE_DIR = os.path.join(ROOT, "remote")

DEFAULT_CONFIG = {
    "target_ip": "2.255.255.255",
    "bind_ip": "",
    "port": 6454,
    "fps": 30,
    "fixtures": [
        {"id": "f%d" % (i + 1), "name": "Spot %d" % (i + 1), "universe": 0,
         "address": 1 + i * 4, "layout": "D,R,G,B"}
        for i in range(6)
    ],
}


def default_input(fixtures):
    """Correspondance proposee pour la Mini Connect : faders 1-8 = spots, 9 = blanc, 10 = master."""
    m = {str(i + 1): "dim:" + fx["id"] for i, fx in enumerate(fixtures[:8])}
    m["9"], m["10"] = "white:all", "master"
    return {"enabled": True, "universe": 1, "map": m}


def load_json(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    os.replace(tmp, path)


def clean_remote(r):
    """Telecommande telephone : identifiant du PC sur le relais PeerJS, cle du QR code, adresse de la page."""
    if not isinstance(r, dict):
        return None
    tok = lambda v: re.sub(r"[^A-Za-z0-9_-]", "", str(v or ""))[:64]
    page = str(r.get("page") or "").strip()[:300]
    if not re.match(r"^https?://[^\s\"'<>]+$", page):
        page = ""
    # mode "hosted" : page statique hebergee ; mode "data" : client autonome dans l'adresse (data:text/html,...)
    return {"on": bool(r.get("on")), "id": tok(r.get("id")), "key": tok(r.get("key")), "page": page,
            "mode": "data" if r.get("mode") == "data" else "hosted", "turn": clean_turn(r.get("turn"))}


TURN_URL = re.compile(r"^turns?:[A-Za-z0-9.\-\[\]:]+(\?transport=(tcp|udp))?$")


def clean_turn(t):
    """Serveur TURN (relais WebRTC, utile en 5G) : adresses turn:/turns:, utilisateur, mot de passe. {} si incomplet."""
    if not isinstance(t, dict):
        return {}
    raw = t.get("urls") or []
    if isinstance(raw, str):
        raw = re.split(r"[\s,;]+", raw)
    urls = [u for u in (str(x).strip() for x in raw) if TURN_URL.match(u)][:4]
    user = re.sub(r"[\x00-\x1f\x7f]", "", str(t.get("user") or "")).strip()[:200]
    cred = re.sub(r"[\x00-\x1f\x7f]", "", str(t.get("pass") or "")).strip()[:200]
    return {"urls": urls, "user": user, "pass": cred} if urls and user and cred else {}


def parse_layout(layout):
    """'D,R,G,B,255' -> ['D','R','G','B',255]. Un nombre = valeur fixe, '-' = 0."""
    out = []
    for tok in str(layout).replace(";", ",").replace(" ", ",").split(","):
        tok = tok.strip().upper()
        if not tok:
            continue
        if tok == "-":
            out.append(0)
        elif tok.isdigit():
            out.append(max(0, min(255, int(tok))))
        else:
            out.append(tok)
    return out


def layout_key(layout):
    """Forme comparable d'une description de canaux ('D, R,G' et 'd,r,g' sont le meme modele)."""
    return ",".join(str(t) for t in parse_layout(layout))


def default_model_name(layout):
    toks = parse_layout(layout)
    return "%d %s : %s" % (len(toks), "canal" if len(toks) == 1 else "canaux", " ".join("–" if t == 0 else str(t) for t in toks))


OFL_KEY = re.compile(r"^[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*$")


def clean_model(m, i=0):
    layout = str(m.get("layout") or "D,R,G,B").strip()[:200] or "D,R,G,B"
    out = {"id": re.sub(r"[^A-Za-z0-9_-]", "", str(m.get("id") or "m%d" % (i + 1)))[:40] or "m%d" % (i + 1),
           "name": str(m.get("name") or default_model_name(layout))[:80], "layout": layout}
    src = m.get("source")   # modele venu de la bibliotheque (Open Fixture Library) : cle et mode d'origine
    if isinstance(src, dict) and OFL_KEY.match(str(src.get("ofl") or "")):
        out["source"] = {"ofl": src["ofl"], "mode": str(src.get("mode") or "")[:60]}
    return out


def normalize_config(cfg):
    """Modeles, groupes et positions : sans effet sur la lumiere, et sans danger si on le rejoue.
    - chaque projecteur pointe vers un modele (les anciens fichiers : un modele par description de canaux) ;
    - le champ `layout` du projecteur est toujours recopie de son modele, le moteur ne lit que lui ;
    - `pos` = place sur le plan, en fraction de la scene (0 a 1)."""
    models, seen = [], set()
    for i, m in enumerate(cfg.get("models") or []):
        if not isinstance(m, dict):
            continue
        m = clean_model(m, i)
        while m["id"] in seen:
            m["id"] += "x"
        seen.add(m["id"])
        models.append(m)
    by_id = {m["id"]: m for m in models}
    by_layout = {}
    for m in models:
        by_layout.setdefault(layout_key(m["layout"]), m)
    grid = cfg.get("grid") or {"cols": 12, "rows": 7}
    cols, rows = max(1, int(grid.get("cols", 12))), max(1, int(grid.get("rows", 7)))
    groups = [g for g in (cfg.get("groups") or []) if isinstance(g, str) and g.strip()]
    for fx in cfg.get("fixtures") or []:
        m = by_id.get(fx.get("model"))
        if m is None:
            layout = str(fx.get("layout") or "D,R,G,B")
            m = by_layout.get(layout_key(layout))
            if m is None:
                m = clean_model({"id": "m%d" % (len(models) + 1), "layout": layout}, len(models))
                while m["id"] in by_id:
                    m["id"] += "x"
                models.append(m)
                by_id[m["id"]] = m
                by_layout[layout_key(layout)] = m
        fx["model"], fx["layout"] = m["id"], m["layout"]
        fg = []
        for g in fx.get("groups") or []:
            if isinstance(g, str) and g.strip() and g not in fg:
                fg.append(g[:30])
        fx["groups"] = fg
        for g in fg:
            if g not in groups:
                groups.append(g)
        pos = fx.get("pos")
        if isinstance(pos, (list, tuple)) and len(pos) == 2 and all(isinstance(v, (int, float)) for v in pos):
            fx["pos"] = [round(max(0.0, min(1.0, float(pos[0]))), 4), round(max(0.0, min(1.0, float(pos[1]))), 4)]
        elif isinstance(fx.get("x"), int) and isinstance(fx.get("y"), int):
            fx["pos"] = [round((fx["x"] + 0.5) / cols, 4), round((fx["y"] + 0.5) / rows, 4)]
        else:
            fx.pop("pos", None)
    cfg["models"], cfg["groups"] = models, groups
    return cfg
