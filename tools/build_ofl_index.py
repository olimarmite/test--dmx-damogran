"""Construit data/ofl-index.json.gz : la bibliotheque Open Fixture Library, reduite a ce dont Damogran a besoin.

Usage (outil de developpement, pas besoin pour lancer Damogran) :
    python3 -I tools/build_ofl_index.py ARCHIVE.tar.gz
ARCHIVE = l'archive du depot au commit OFL_COMMIT de app/ofl.py :
    https://codeload.github.com/OpenLightingProject/open-fixture-library/tar.gz/<OFL_COMMIT>
L'archive n'est que lue (jamais extraite ni executee) : seuls les fichiers fixtures/*.json sont parses.

Donnees : Open Fixture Library, (c) Florian & Felix Edelmann et contributeurs, licence MIT
(https://github.com/OpenLightingProject/open-fixture-library).
"""
import gzip
import json
import os
import sys
import tarfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from app.ofl import KEY_RE, OFL_COMMIT, channel_token  # noqa: E402


def pixel_keys(matrix):
    """Cles des pixels d'une matrice OFL : `pixelKeys` (grille 3D) ou `pixelCount` [x, y, z]."""
    if not isinstance(matrix, dict):
        return []
    if matrix.get("pixelKeys"):
        return [k for plane in matrix["pixelKeys"] for row in plane for k in row if k]
    x, y, z = (list(matrix.get("pixelCount") or [1, 1, 1]) + [1, 1, 1])[:3]
    if y == 1 and z == 1:
        return [str(i + 1) for i in range(x)]
    if z == 1:
        return ["(%d, %d)" % (i + 1, j + 1) for j in range(y) for i in range(x)]
    return ["(%d, %d, %d)" % (i + 1, j + 1, k + 1) for k in range(z) for j in range(y) for i in range(x)]


def expand_mode(d, chans):
    """Canaux d'un mode, blocs de matrice (`insert: matrixChannels`) developpes en noms simples."""
    keys = pixel_keys(d.get("matrix"))
    out = []
    for c in chans:
        if isinstance(c, str) or c is None:
            out.append(c)
        elif isinstance(c, dict) and c.get("insert") == "matrixChannels":
            rep = c.get("repeatFor")
            rep = keys if isinstance(rep, str) else [str(k) for k in (rep or [])]   # "eachPixelABC"... : tous les pixels
            tpl = [str(t) for t in c.get("templateChannels") or []]
            if c.get("channelOrder") == "perChannel":
                out += [t.replace("$pixelKey", k) for t in tpl for k in rep]
            else:
                out += [t.replace("$pixelKey", k) for k in rep for t in tpl]
        else:
            out.append(None)
    return out


def channel_def(d, name):
    """Definition d'un canal : dans `availableChannels`, sinon issue d'un modele de canal (« Dimmer $pixelKey »)."""
    avail = d.get("availableChannels") or {}
    if not isinstance(name, str):
        return None
    if name in avail:
        return avail[name]
    for tname, tdef in (d.get("templateChannels") or {}).items():
        if "$pixelKey" in tname:
            a, b = tname.split("$pixelKey", 1)
            if name.startswith(a) and name.endswith(b) and len(name) > len(a) + len(b):
                return tdef
    return None


def build(archive):
    makers, fixtures = {}, {}
    with tarfile.open(archive, "r|gz") as tar:
        for member in tar:
            if not member.isfile() or not member.name.endswith(".json"):
                continue
            parts = member.name.split("/")
            if len(parts) < 3 or parts[1] != "fixtures":
                continue
            rel = "/".join(parts[2:])[:-5]   # "maker/fixture" ou "manufacturers"
            data = json.loads(tar.extractfile(member).read().decode("utf-8"))
            if rel == "manufacturers":
                makers = {k: v for k, v in data.items() if isinstance(v, dict)}
            elif KEY_RE.match(rel) and "redirectTo" not in data:
                fixtures[rel] = data
    out = []
    for key in sorted(fixtures):
        d = fixtures[key]
        names, modes, seen = [], [], set()
        for m in d.get("modes") or []:
            chans = expand_mode(d, m.get("channels") or [])
            toks = [channel_token(channel_def(d, c)) for c in chans]
            if not toks:
                continue
            idx = []
            for c in chans:
                n = c if isinstance(c, str) else "?"
                if n not in names:
                    names.append(n)
                idx.append(names.index(n))
            sig = ",".join(toks)
            mode_name = str(m.get("name") or "Mode")[:60]
            if (mode_name, sig) in seen:
                continue
            seen.add((mode_name, sig))
            modes.append([mode_name, sig, idx])
        if not modes:
            continue
        maker = key.split("/")[0]
        rdm = d.get("rdm") or {}
        out.append({"k": key, "n": str(d.get("name") or key)[:80], "m": str((makers.get(maker) or {}).get("name") or maker)[:60],
                    "c": [str(c) for c in (d.get("categories") or [])][:4], "ch": [n[:40] for n in names], "md": modes,
                    "r": [(makers.get(maker) or {}).get("rdmId"), rdm.get("modelId")] if rdm.get("modelId") is not None else None})
    return {"commit": OFL_COMMIT, "license": "Open Fixture Library, MIT", "fixtures": out}


if __name__ == "__main__":
    idx = build(sys.argv[1])
    dst = os.path.join(ROOT, "data", "ofl-index.json.gz")
    raw = json.dumps(idx, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with gzip.GzipFile(dst, "wb", mtime=0) as f:   # mtime=0 : le meme commit donne le meme fichier
        f.write(raw)
    print("%d projecteurs, %d Ko (%d Ko non compresse) -> %s" % (len(idx["fixtures"]), os.path.getsize(dst) // 1024, len(raw) // 1024, dst))
