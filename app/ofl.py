"""Open Fixture Library (open-fixture-library.org) : recherche d'un modele de projecteur et de ses modes.
Appels faits par le PC de regie (pas par le navigateur) ; ne part que le mot cherche. Echoue proprement sans Internet."""
import json
import re
import urllib.request

SEARCH_URL = "https://open-fixture-library.org/api/v1/get-search-results"
# Les profils sont lus a un commit precis du depot (pas « master ») : le resultat ne change pas sans qu'on le decide.
# Pour mettre a jour : prendre le dernier commit de https://github.com/OpenLightingProject/open-fixture-library et le coller ici.
OFL_COMMIT = "d4cc0dd6dc58eddb5edcca2186292b421dc8bf92"
FIXTURE_URL = "https://raw.githubusercontent.com/OpenLightingProject/open-fixture-library/" + OFL_COMMIT + "/fixtures/%s.json"
KEY_RE = re.compile(r"^[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*$")
COLORS = {"Red": "R", "Green": "G", "Blue": "B", "Lime": "L", "White": "W", "Warm White": "W", "Cold White": "W", "Amber": "A", "UV": "U"}


class OflError(Exception):
    pass


def _get(req):
    req.add_header("User-Agent", "Damogran")
    try:
        with urllib.request.urlopen(req, timeout=8) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as e:   # pas d'Internet, serveur absent, reponse illisible
        raise OflError("Open Fixture Library injoignable (%s)" % (getattr(e, "reason", None) or e.__class__.__name__))


def search(query):
    query = str(query or "").strip()[:60]
    if not query:
        return []
    body = json.dumps({"searchQuery": query, "manufacturersQuery": [], "categoriesQuery": []}).encode("utf-8")
    req = urllib.request.Request(SEARCH_URL, data=body, headers={"Content-Type": "application/json"})
    return [{"key": r["key"], "name": r["name"]} for r in _get(req)[:30] if KEY_RE.match(str(r.get("key", "")))]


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


def fixture(key):
    key = str(key or "")
    if not KEY_RE.match(key):
        raise OflError("modèle inconnu")
    d = _get(urllib.request.Request(FIXTURE_URL % key))
    avail = d.get("availableChannels") or {}
    modes = []
    for m in d.get("modes") or []:
        toks = [channel_token(avail.get(c)) if isinstance(c, str) else "0" for c in (m.get("channels") or [])]
        if toks:
            modes.append({"name": str(m.get("name") or "Mode"), "layout": ",".join(toks)})
    return {"key": key, "name": str(d.get("name") or key), "modes": modes}
