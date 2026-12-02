// Telecommande telephone (P2P).
/*
   Le PC de regie (cette page, ouverte en local) s'inscrit sur le relais PeerJS et attend les telephones.
   Le telephone ouvre la page statique (remote/index.html), s'y connecte en WebRTC, envoie la cle du QR code,
   recoit cette interface et la fait tourner : chaque appel /api passe ensuite par le canal de donnees.
   Le relais ne sert qu'a la mise en relation ; la lumiere passe en direct (ou par un TURN si le reseau bloque). */
const CDN = {
  peer: ["https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js", "sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu"],
  qr: ["https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js", "sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k"],
};
const scripts = {};
function loadScript([src, integrity]) {
  return scripts[src] = scripts[src] || new Promise((ok, ko) => {
    const s = el("script", { src, integrity, crossorigin: "anonymous" });
    s.onload = ok; s.onerror = () => { delete scripts[src]; s.remove(); ko(new Error("pas d'Internet")); };
    document.head.append(s);
  });
}
const RC_API = new Set(["/api/state", "/api/config", "/api/input", "/api/layout", "/api/midi", "/api/scene", "/api/discover", "/api/test"]);   // le telephone ne touche pas a la bibliotheque de modeles ; /api/test : Outils > Tester (s'arrete seul 3 s apres la derniere valeur)
const rcHost = !REMOTE && ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
const rc = { id: "", peer: null, conns: new Set(), status: "", err: false, retry: null, qrUrl: null };
const rcCfg = () => (config && config.remote) || {};
const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
const rcSet = (txt, err = false) => { rc.status = txt; rc.err = err; renderPhone(); };
// ICE : avec un serveur TURN configure, on le donne en plus des serveurs par defaut de PeerJS (config remplace tout)
const rcTurn = () => { const t = rcCfg().turn; return t && t.urls && t.urls.length ? t : null; };
// plusieurs serveurs STUN (si l'un est bloque), le relais TURN gratuit de PeerJS, et le TURN configure
const peerOptions = turn => Object.assign({}, window.DAMO_PEER, { config: { iceServers: [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  { urls: "stun:stun.cloudflare.com:3478" },
  { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"], username: "peerjs", credential: "peerjsp" },
  ...(turn ? [{ urls: turn.urls, username: turn.user, credential: turn.pass }] : [])] } });
const turnArg = t => t ? "&t=" + btoa(JSON.stringify({ u: t.urls, n: t.user, c: t.pass })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "";
function rcSync() {
  const r = rcCfg(), want = rcHost && r.on && r.id && r.key ? r.id : "", sig = JSON.stringify(r.turn || {});
  if (want !== rc.id || (want && sig !== rc.sig)) { rcStop(); rc.sig = sig; if (want) rcStart(want); }
  renderPhone();
}
function rcStop() {
  clearTimeout(rc.retry);
  for (const c of rc.conns) try { c.close(); } catch (e) { }
  rc.conns.clear();
  if (rc.peer) try { rc.peer.destroy(); } catch (e) { }
  rc.peer = null; rc.id = ""; rc.status = ""; rc.err = false; rc.cand = null; rc.ice = "";
}
function rcRetry() {
  const id = rc.id; clearTimeout(rc.retry);
  rc.retry = setTimeout(() => { if (rc.id === id) { rcStop(); rcStart(id); } }, 15000);
}
async function rcStart(id) {
  rc.id = id; rcSet("Connexion au relais…");
  try { await loadScript(CDN.peer); }
  catch (e) { if (rc.id === id) { rcSet("Ce PC n'a pas Internet : la télécommande ne peut pas démarrer. Nouvel essai dans 15 s.", true); rcRetry(); } return; }
  if (rc.id !== id) return;
  const peer = rc.peer = new Peer(id, peerOptions(rcTurn()));
  peer.on("open", () => { if (rc.peer === peer) rcSet(rcCfg().mode === "data" ? "Prête : ouvre le lien sur le téléphone." : "Prête : scanne le code avec le téléphone."); });
  peer.on("connection", c => rcAccept(c));
  peer.on("disconnected", () => {
    if (rc.peer !== peer || peer.destroyed) return;
    rcSet("Relais perdu, reconnexion…", true);
    setTimeout(() => { if (rc.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 3000);
  });
  peer.on("error", e => {
    if (rc.peer !== peer || e.type === "peer-unavailable") return;
    rcSet(e.type === "unavailable-id" ? "Déjà active dans un autre onglet (ou sur un autre PC). Nouvel essai dans 15 s." : `Relais injoignable (${e.type}). Nouvel essai dans 15 s.`, true);
    rcRetry();
  });
}
// candidats ICE gardes cote PC (type + famille d'adresse) : montre si le PC a une IPv6 publique
const candFamily = c => { const a = c.address || String(c.candidate || "").split(" ")[4] || ""; return a.includes(":") ? "v6" : /\.local$/.test(a) ? "mdns" : "v4"; };
const candLine = cand => ["host", "srflx", "relay"].map(t => { const o = cand[t] || {}, k = ["v4", "v6", "mdns"].filter(f => o[f]); return t + " " + (k.length ? k.map(f => f + ":" + o[f]).join(" ") : "0"); }).join(" · ");
async function iceStats(pc) {
  try {
    const st = await pc.getStats(), pairs = {}; let remote = 0, sent = 0, recv = 0;
    st.forEach(r => {
      if (r.type === "remote-candidate") remote++;
      if (r.type === "candidate-pair") { pairs[r.state] = (pairs[r.state] || 0) + 1; sent += r.requestsSent || 0; recv += r.responsesReceived || 0; }
    });
    return `collecte ${pc.iceGatheringState} · reçus de l'autre côté ${remote} · paires ${Object.keys(pairs).map(k => k + " " + pairs[k]).join(" ") || "aucune"} · tests envoyés ${sent} / réponses ${recv}`;
  } catch (e) { return ""; }
}
function rcWatchIce(c) {
  const pc = c.peerConnection; if (!pc) return setTimeout(() => rcWatchIce(c), 200);
  rc.cand = {};
  const poll = setInterval(async () => { if (!rc.conns.has(c) && c.peerConnection !== pc || pc.connectionState === "closed") return clearInterval(poll); rc.ice = await iceStats(pc); renderPhone(); }, 1000);
  pc.addEventListener("icecandidate", e => { if (!e.candidate || !e.candidate.type) return; const t = e.candidate.type, f = candFamily(e.candidate); (rc.cand[t] = rc.cand[t] || {})[f] = (rc.cand[t][f] || 0) + 1; renderPhone(); });
}
// etat en direct relaye aux telephones : au plus 10 fois par seconde, toujours le plus recent
let rcPushRaw = null, rcPushTimer = null;
function rcPush(raw) {
  if (!rc.conns.size) return;
  rcPushRaw = raw;
  if (rcPushTimer) return;
  const send = () => {
    rcPushTimer = null;
    if (!rcPushRaw) return;
    for (const c of rc.conns) if (c.push && c.open) try { c.send({ t: "push", body: rcPushRaw }); } catch (e) { }
    rcPushRaw = null;
    rcPushTimer = setTimeout(() => { rcPushTimer = null; if (rcPushRaw) rcPush(rcPushRaw); }, 100);
  };
  send();
}
function rcAccept(c) {
  let ok = false;
  rcWatchIce(c);
  // on laisse 45 s a la liaison reseau (lente en 5G) ; une fois le canal ouvert, 10 s pour donner la cle
  let kick = setTimeout(() => { if (!ok) c.close(); }, 45000);
  c.on("open", () => { clearTimeout(kick); kick = setTimeout(() => { if (!ok) c.close(); }, 10000); });
  const drop = () => { rc.conns.delete(c); renderPhone(); };
  c.on("close", drop); c.on("error", drop);
  c.on("data", async m => {
    if (!m || typeof m !== "object") return;
    if (!ok) {
      if (m.t !== "hello" || !rcCfg().key || m.k !== rcCfg().key) { c.send({ t: "denied" }); setTimeout(() => c.close(), 500); return; }
      ok = true; clearTimeout(kick); rc.conns.add(c); renderPhone();
      c.push = !!m.push;   // la page hebergee sait recevoir l'etat en direct ; le lien autonome interroge
      // le telephone fait tourner cette meme interface ; si le serveur Damogran du PC est arrete, on le dit au lieu de se taire
      let html = "";
      try { const r = await fetch("/"); if (r.ok) html = await r.text(); } catch (e) { }
      c.send(html ? { t: "welcome", html } : { t: "down" });
      return;
    }
    if (m.t !== "req") return;
    let res;
    try {
      if (!RC_API.has(m.url)) throw new Error("adresse refusée");
      const r = await fetch(m.url, m.body == null ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: String(m.body) });
      res = { t: "res", id: m.id, status: r.status, body: await r.text() };
    } catch (e) { res = { t: "res", id: m.id, status: 502, body: JSON.stringify({ error: e.message }) }; }
    if (c.open) c.send(res);
  });
}
// enregistrements a la file : chacun part de la config deja a jour (sinon « adresse » puis « Activer » se marchent dessus)
let rcQueue = Promise.resolve();
function rcSave(patch) {
  return rcQueue = rcQueue.then(async () => {
    const r = Object.assign({ on: false, id: "", key: "", page: "", mode: "hosted" }, rcCfg(), patch);
    try { await api("/api/config", Object.assign({}, config, { remote: r })); await poll(); }
    catch (e) { rcSet("Erreur : " + e.message, true); }
  });
}
// page telecommande publiee par GitHub Pages (.github/workflows/pages.yml) : adresse proposee par defaut
const DEFAULT_PAGE = "https://olimarmite.github.io/test--dmx-damogran/";
const rcPageUrl = () => $("rcPage").value.trim();
const rcTurnSave = () => rcSave({ turn: { urls: $("rcTurnUrls").value, user: $("rcTurnUser").value.trim(), pass: $("rcTurnPass").value.trim() } });
for (const id of ["rcTurnUrls", "rcTurnUser", "rcTurnPass"]) $(id).onchange = rcTurnSave;
$("rcPage").onchange = () => { if (rcPageUrl() !== (rcCfg().page || "")) rcSave({ page: rcPageUrl() }); };
let miniHtml = null;   // client autonome : le meme fichier que la page hebergee, en version courte
const dataLink = (id, key) => miniHtml ? "data:text/html;charset=utf-8," + encodeURI(miniHtml.replace(/\n/g, "")).replace(/#/g, "%23") + "#p=" + id + "&k=" + key : "";
fetch("/remote/mini.html").then(r => r.ok ? r.text() : "").then(t => { miniHtml = t; if (config) renderPhone(); }).catch(() => { });
for (const b of $("rcMode").querySelectorAll("button")) b.onclick = () => { if (rcCfg().mode !== b.dataset.mode) rcSave({ mode: b.dataset.mode }); };
$("rcCopy").onclick = async () => { const u = rcUrl(); try { await navigator.clipboard.writeText(u); $("rcCopy").textContent = "Lien copié"; } catch (e) { $("rcCopy").textContent = "Copie impossible"; } setTimeout(() => { $("rcCopy").textContent = "Copier le lien"; }, 1800); };
const rcUrl = () => { const r = rcCfg(); return r.on && r.id ? (r.mode === "data" ? dataLink(r.id, r.key) : (r.page || DEFAULT_PAGE).replace(/[?#].*$/, "") + "?p=" + r.id + "&k=" + r.key + turnArg(rcTurn())) : ""; };
$("rcToggle").onclick = () => {
  const r = rcCfg();
  if (r.on) return rcSave({ on: false });
  if (r.mode !== "data" && !/^https?:\/\/\S+$/.test(rcPageUrl())) { $("rcPage").focus(); return rcSet("Indique d'abord l'adresse de la page télécommande (voir le README).", true); }
  rcSave({ on: true, page: rcPageUrl() || r.page || DEFAULT_PAGE, id: r.id || "damogran-" + rnd(20), key: r.key || rnd(24) });
};
$("rcNew").onclick = () => {
  if (confirm("Les téléphones connectés seront déconnectés et l'ancien code ne marchera plus. Continuer ?"))
    rcSave({ id: "damogran-" + rnd(20), key: rnd(24) });
};
function renderPhone() {
  const r = rcCfg(), n = rc.conns.size;
  $("rcOnPhone").hidden = !REMOTE; $("rcNotHere").hidden = !!REMOTE || rcHost; $("rcBox").hidden = !rcHost;
  $("rcChip").hidden = !n;
  $("rcChipText").textContent = n > 1 ? `${n} téléphones` : "Téléphone";
  if (!rcHost) return;
  if (document.activeElement !== $("rcPage")) $("rcPage").value = r.page || DEFAULT_PAGE;
  const t = r.turn || {};
  if (!$("rcTurnBox").contains(document.activeElement)) { $("rcTurnUrls").value = (t.urls || []).join("\n"); $("rcTurnUser").value = t.user || ""; $("rcTurnPass").value = t.pass || ""; }
  if (t.urls && t.urls.length && !rc.turnShown) { rc.turnShown = true; $("rcTurnBox").open = true; }
  $("rcToggle").textContent = r.on ? "Désactiver" : "Activer";
  $("rcNew").hidden = !r.on;
  const url = rcUrl(), data = r.mode === "data";
  for (const bt of $("rcMode").querySelectorAll("button")) bt.setAttribute("aria-pressed", String((bt.dataset.mode === "data") === data));
  $("rcPageRow").hidden = data;
  $("rcStatus").textContent = !r.on ? (rc.err ? rc.status : "Désactivée.") : rc.status + (n ? ` · ${n} téléphone${n > 1 ? "s" : ""} connecté${n > 1 ? "s" : ""}` : "");
  $("rcCand").textContent = rc.cand ? "Candidats de ce PC : " + candLine(rc.cand) + (rc.ice ? " · " + rc.ice : "") : "";
  $("rcStatus").style.color = rc.err ? "var(--red)" : "var(--ink)";
  // Un lien data: ne s'ouvre pas depuis un QR code (l'appareil photo de l'iPhone repond « aucune donnee utilisable ») :
  // le QR code n'existe qu'avec une page hebergee. En mode autonome : copier le lien.
  const fits = !data && url.length <= 2900;   // limite d'un QR code (niveau L, version 40)
  $("rcLinkRow").hidden = !url; $("rcQr").hidden = !url || !fits; $("rcLong").hidden = !url || fits;
  $("rcLong").textContent = data ? "Pas de QR code en mode autonome : l'appareil photo d'un téléphone n'ouvre pas ce type de lien. Copie le lien, envoie-le au téléphone (message, AirDrop…) puis colle-le dans la barre d'adresse du navigateur." : "Lien trop long pour un QR code : copie-le et envoie-le au téléphone.";
  $("rcLinkTxt").textContent = url.length > 70 ? url.slice(0, 60) + "…" : url;
  if (url !== rc.qrUrl) {
    rc.qrUrl = url; $("rcQr").innerHTML = "";
    if (url && fits) loadScript(CDN.qr).then(() => {
      if (rc.qrUrl !== url) return;
      const q = qrcode(0, data ? "L" : "M"); q.addData(url); q.make();
      $("rcQr").innerHTML = q.createSvgTag({ cellSize: data ? 3 : 6, margin: 2, alt: "QR code de la télécommande" });
    }).catch(() => { rc.qrUrl = null; });
  }
}
