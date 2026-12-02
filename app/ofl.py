"""Open Fixture Library (open-fixture-library.org) : bibliotheque de modeles de projecteurs, embarquee.

L'index data/ofl-index.json.gz est construit une fois par tools/build_ofl_index.py a partir du depot OFL au commit
OFL_COMMIT : tout marche sans Internet et le resultat ne change pas sans qu'on le decide.
Donnees : Open Fixture Library, (c) Florian & Felix Edelmann et contributeurs, licence MIT.

- search(q, channels, category) : recherche tolerante (accents, majuscules, debut de mot, fabricant, categorie) ;
- suggest(layout) : modeles de la bibliotheque dont un mode a ces canaux (exact, puis a un canal pres) ;
- fixture(key) : un modele et ses modes ; by_rdm(fabricant, modele) : identifiants RDM -> modele."""
import gzip
import json
import os
import re
import threading
import unicodedata

# Pour mettre a jour : dernier commit de https://github.com/OpenLightingProject/open-fixture-library,
# puis python3 -I tools/build_ofl_index.py ARCHIVE (voir l'en-tete de l'outil).
OFL_COMMIT = "8fcc786789b4ad179eb9b11c5c38fcae2b650765"
INDEX_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "ofl-index.json.gz")
KEY_RE = re.compile(r"^[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*$")
COLORS = {"Red": "R", "Green": "G", "Blue": "B", "Lime": "L", "White": "W", "Warm White": "W", "Cold White": "W", "Amber": "A", "UV": "U"}
CATEGORIES_FR = {"Color Changer": "Changeur de couleur", "Moving Head": "Lyre", "Dimmer": "Gradateur", "Strobe": "Stroboscope",
                 "Pixel Bar": "Barre de pixels", "Effect": "Effet", "Blinder": "Blinder", "Laser": "Laser", "Scanner": "Scanner",
                 "Smoke": "Fumée", "Hazer": "Brouillard", "Fan": "Ventilateur", "Matrix": "Matrice", "Flower": "Flower",
                 "Barrel Scanner": "Scanner tonneau", "Stand": "Pied", "Other": "Autre"}


class OflError(Exception):
    pass


def channel_token(chan):
    """Role d'un canal OFL -> lettre Damogran. Tout ce qu'on ne sait pas piloter (strobe, zoom...) = 0."""
    if not isinstance(chan, dict):
        return "0"
    caps = chan.get("capabilities") or [chan.get("capability") or {}]
    kinds = {c.get("type") for c in caps if isinstance(c, dict)}
    if kinds == {"Intensity"}:
        return "D"
    colors = {COLORS.get(c.get("color")) for c in caps if isinstance(c, dict) and c.get("type") == "ColorIntensity"}
    colors.discard(None)
    if len(colors) == 1 and len(kinds) == 1:
        return colors.pop()
    return "0"


def fold(text):
    """'Éclairage LED-PAR' -> 'eclairage led par' : sans accents, minuscules, mots separes par un espace."""
    t = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode("ascii").lower()
    return " ".join(re.findall(r"[a-z0-9]+", t))


_index, _lock = None, threading.Lock()


def _load():
    global _index
    with _lock:
        if _index is None:
            try:
                with gzip.open(INDEX_PATH, "rt", encoding="utf-8") as f:
                    data = json.load(f)
            except (OSError, ValueError) as e:
                raise OflError("bibliothèque illisible (%s)" % e.__class__.__name__)
            fx = [f for f in data.get("fixtures") or [] if KEY_RE.match(str(f.get("k", "")))]
            for f in fx:   # texte de recherche, prepare une fois ; « ColorSource » donne aussi « color » et « source »
                text = " ".join([f["n"], f["m"], f["k"].replace("/", " ")] + f.get("c", []) + [CATEGORIES_FR.get(c, "") for c in f.get("c", [])])
                f["_words"] = sorted(set(fold(text + " " + re.sub(r"(?<=[a-z])(?=[A-Z])", " ", text)).split()))
                f["_name"] = fold(f["n"])
            _index = {"commit": data.get("commit"), "fixtures": fx, "by_key": {f["k"]: f for f in fx}}
        return _index


def preload():
    """Charge l'index tout de suite (au demarrage) ; une bibliotheque absente ou illisible n'empeche rien d'autre."""
    try:
        _load()
    except OflError:
        pass


def _summary(f, channels=None):
    modes = [{"name": m[0], "layout": m[1], "count": len(m[1].split(","))} for m in f["md"]]
    return {"key": f["k"], "name": f["n"], "maker": f["m"], "categories": [CATEGORIES_FR.get(c, c) for c in f.get("c", [])],
            "counts": sorted({m["count"] for m in modes}), "modes": len(modes)}


def categories():
    fx = _load()["fixtures"]
    seen = {}
    for f in fx:
        for c in f.get("c", []):
            seen[c] = seen.get(c, 0) + 1
    return [{"id": c, "name": CATEGORIES_FR.get(c, c), "count": n} for c, n in sorted(seen.items(), key=lambda x: -x[1])]


def _near(a, b):
    """Vrai si a et b different d'au plus une lettre (ajoutee, retiree ou changee) : une faute de frappe."""
    if abs(len(a) - len(b)) > 1:
        return False
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    return a[i + 1:] == b[i + 1:] or a[i + 1:] == b[i:] or a[i:] == b[i + 1:]


def search(query, channels=None, category=None, limit=40):
    """Chaque mot cherche doit commencer un mot du modele (nom, fabricant, categorie) ; le nom compte plus que le reste."""
    words = fold(str(query or "")[:60]).split()
    try:
        channels = int(channels) if channels not in (None, "") else None
    except (TypeError, ValueError):
        channels = None
    out = []
    for f in _load()["fixtures"]:
        if category and category not in f.get("c", []):
            continue
        if channels and not any(len(m[1].split(",")) == channels for m in f["md"]):
            continue
        score = 0
        for w in words:
            best = 0
            for h in f["_words"]:
                if h == w:
                    best = 3
                    break
                if h.startswith(w):
                    best = max(best, 2)
                elif len(w) >= 3 and w in h:
                    best = max(best, 1)
                elif len(w) >= 4 and (_near(w, h[:len(w)]) or _near(w, h)):   # une faute de frappe tolérée
                    best = max(best, 1)
            if not best:
                break
            score += best + (1 if w in f["_name"] else 0)
        else:
            out.append((-score, len(f["n"]), f["m"].lower(), f["n"].lower(), f))
    if not words and not channels and not category:
        return {"total": 0, "results": []}
    out.sort(key=lambda x: x[:4])
    return {"total": len(out), "results": [_summary(x[-1]) for x in out[:limit]]}


def _toks(layout):
    return [t.strip().upper() or "0" for t in str(layout or "").split(",")]


def suggest(layout, limit=8):
    """Modeles dont un mode a exactement ces canaux, puis ceux a un canal pres (meme nombre de canaux).
    Un canal vide (0) ne correspond qu'a un canal vide : une erreur d'adresse serait pire qu'une absence de suggestion."""
    want = _toks(layout)
    if not any(t != "0" for t in want):
        return {"exact": 0, "near": 0, "results": []}
    exact, near = [], []
    for f in _load()["fixtures"]:
        best = None
        for name, sig, _ in f["md"]:
            have = _toks(sig)
            if len(have) != len(want):
                continue
            diff = sum(1 for a, b in zip(have, want) if a != b)
            if diff == 0:
                best = (0, name)
                break
            if diff == 1 and best is None:
                best = (1, name)
        if best:
            (exact if best[0] == 0 else near).append((f, best[1]))
    key = lambda x: (x[0]["m"].lower(), x[0]["n"].lower())
    rows = [dict(_summary(f), mode=m, match="exact") for f, m in sorted(exact, key=key)] + \
           [dict(_summary(f), mode=m, match="near") for f, m in sorted(near, key=key)]
    return {"exact": len(exact), "near": len(near), "results": rows[:limit]}


def fixture(key):
    key = str(key or "")
    if not KEY_RE.match(key):
        raise OflError("modèle inconnu")
    f = _load()["by_key"].get(key)
    if not f:
        raise OflError("modèle inconnu")
    names = f.get("ch", [])
    modes = [{"name": m[0], "layout": m[1], "channels": [names[i] if i < len(names) else "?" for i in m[2]]} for m in f["md"]]
    return dict(_summary(f), modes=modes)


def by_rdm(maker_id, model_id):
    """Identifiants RDM (fabricant ESTA, modele) -> modele de la bibliotheque, ou None."""
    for f in _load()["fixtures"]:
        if f.get("r") and f["r"][0] == maker_id and f["r"][1] == model_id:
            return {"key": f["k"], "name": f["n"], "maker": f["m"]}
    return None
