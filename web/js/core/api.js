// Echanges avec le serveur (ou, sur la telecommande, avec le PC par le canal P2P).
// sur la telecommande, chaque appel passe par le canal P2P ouvert par la page qui nous heberge
const REMOTE = (() => { try { return (window.parent !== window && window.parent.damoRemote) || null; } catch (e) { return null; } })();
async function api(path, body) {
  const r = await (REMOTE ? REMOTE.fetch : fetch)(path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
}
// Envoi des reglages (faders, couleurs...) : tout de suite si rien n'est en route, sinon on garde la derniere valeur
// et elle part des que la reponse revient. Un seul envoi a la fois : les valeurs arrivent dans l'ordre
// (sinon, par le telephone, une vieille valeur pouvait arriver apres la nouvelle et faire sauter le fader).
function mergeInto(dst, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (k === "fixtures") {
      dst.fixtures = dst.fixtures || {};
      for (const [id, vals] of Object.entries(v)) dst.fixtures[id] = Object.assign(dst.fixtures[id] || {}, vals);
    } else dst[k] = v;
  }
}
function queue(patch) {
  lastEdit = Date.now();
  mergeInto(pending, patch);
  if (!sendTimer) flush();
}
async function flush() {
  if (!Object.keys(pending).length) { sendTimer = null; return; }
  const body = pending; pending = {};
  sendTimer = true;   // un envoi en route
  // un envoi rate est abandonne, jamais rejoue plus tard : apres une coupure, une vieille valeur ne doit pas arriver
  // sur scene ; l'ecran se recale ensuite sur les vraies valeurs du serveur (direct ou interrogation)
  try { await api("/api/state", body); }
  catch (e) { setStatus("err", "Erreur : " + e.message); }
  sendTimer = null;
  if (Object.keys(pending).length) flush();
}
let pollTimer = null, fxPhase = 0, lastLive = 0;
// un etat recu du serveur (interrogation, flux en direct, ou relais du PC sur la telecommande)
function applySnap(snap) {
  const cfgChanged = JSON.stringify([snap.config.fixtures, snap.config.grid]) !== JSON.stringify(config && [config.fixtures, config.grid]);
  if (!state || Date.now() - lastEdit > 1500) state = snap.state;   // pendant un reglage, on garde ce qu'on est en train de faire
  for (const k of ["scenes", "active_scene", "fade", "effect"]) state[k] = snap.state[k];   // toujours a jour, meme pendant une edition
  if (state.active_scene) lastScene = state.active_scene;
  if (snap.state.effect) fxPhase = snap.effect_phase;
  config = snap.config; input = snap.input;
  localIps = snap.local_ips; discovery = snap.discovery;
  if (cfgChanged) { buildCards(); buildPlan(); buildSelRaw(); }
  if (view === "reglages" && !settingsLoaded) loadSettings();   // page ouverte directement sur les reglages
  render();
  if (snap.error) setStatus("err", snap.error);
  else setStatus(snap.packets !== lastPackets ? "ok" : "err", `Art-Net vers ${config.target_ip}`);
  lastPackets = snap.packets;
  rcSync();
  return snap;
}
// en direct : le serveur pousse l'etat des qu'il change (voir /api/events) ; sur le PC, on le relaie aux telephones
function live() {
  if (REMOTE || !window.EventSource) return;
  const es = new EventSource("/api/events");
  es.onmessage = e => {
    lastLive = Date.now();
    try { applySnap(JSON.parse(e.data)); } catch (x) { return; }
    if (typeof rcPush === "function") rcPush(e.data);
  };
}
// sur la telecommande : le PC relaie le flux en direct (voir remote/index.html)
if (REMOTE) window.damoPush = raw => { lastLive = Date.now(); try { applySnap(JSON.parse(raw)); } catch (e) { } };
// poll() interroge toujours (les actions qui relisent la config juste apres en ont besoin) ;
// la boucle periodique, elle, ne le fait que si le direct est coupe (filet de securite toutes les 2 s sinon)
async function poll() {
  clearTimeout(pollTimer);
  let fast = false;
  try {
    const snap = applySnap(await api("/api/state"));
    fast = snap.fading || (view === "reglages" && pane === "console");
  } catch (e) { setStatus("err", REMOTE ? "La régie ne répond pas (connexion perdue ?)" : "Damogran ne répond pas : la fenêtre noire est-elle ouverte ?"); }
  pollTimer = setTimeout(pollTick, fast ? 150 : 1000);   // plus rapide pendant un fondu ou en reglage console
}
function pollTick() {
  if (Date.now() - lastLive < 3000) { pollTimer = setTimeout(pollTick, 2000); return; }
  poll();
}
function setStatus(kind, txt) { $("dot").className = "dot " + kind; $("statusText").textContent = txt; }
