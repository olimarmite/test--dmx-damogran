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
        avail = d.get("availableChannels") or {}
        names, modes, seen = [], [], set()
        for m in d.get("modes") or []:
            chans = m.get("channels") or []
            toks = [channel_token(avail.get(c)) if isinstance(c, str) else "0" for c in chans]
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
