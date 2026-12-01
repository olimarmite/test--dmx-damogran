// Reglages : navigation, reseau, testeur de canal, clavier.
// Projecteurs : fixtures.js · Modeles : models.js · Console : console.js · Telephone : remote.js
const PANES = ["fixtures", "models", "console", "network", "phone", "keys"];
function showPane(p) {
  pane = PANES.includes(p) ? p : "fixtures";
  if (pane !== "models" && typeof stopModelTest === "function") stopModelTest();
  for (const b of $("subnav").querySelectorAll("button")) b.setAttribute("aria-current", String(b.dataset.pane === pane));
  for (const d of document.querySelectorAll(".pane")) d.hidden = d.dataset.pane !== pane;
  if (pane === "console") { stripsKey = ""; renderConsole(); }
  if (pane === "fixtures" && config) renderFixtures();
  if (pane === "models" && config) renderModels();
  history.replaceState(null, "", "#reglages/" + pane);
}
for (const b of $("subnav").querySelectorAll("button")) b.onclick = () => showPane(b.dataset.pane);
let settingsLoaded = false;
function loadSettings() {
  if (!config) return;
  settingsLoaded = true;
  resetDraft();
  $("cfgTarget").value = config.target_ip; $("cfgPort").value = config.port; $("cfgFps").value = config.fps;
  const s = $("cfgBind"); s.innerHTML = ""; s.append(el("option", { value: "" }, "Automatique"));
  for (const ip of new Set([...localIps, config.bind_ip].filter(Boolean))) s.append(el("option", { value: ip }, ip));
  s.value = config.bind_ip || "";
  const inp = config.input || {};
  $("inEnabled").checked = !!inp.enabled; $("inUniverse").value = inp.universe ?? 1;
  $("keysOn").checked = pref("keys", true);
  stripsKey = "";
  showPane(pane);
}
function netValues() { return { target_ip: $("cfgTarget").value.trim() || config.target_ip, bind_ip: $("cfgBind").value, port: +$("cfgPort").value || 6454, fps: +$("cfgFps").value || 30 }; }
async function saveConfig(fixtures) {
  try { await api("/api/config", Object.assign(netValues(), { fixtures })); await poll(); loadSettings(); }
  catch (e) { alert("Enregistrement impossible : " + e.message); }
}
$("saveNet").onclick = () => saveConfig(config.fixtures);
$("keysOn").onchange = e => { setPref("keys", e.target.checked); render(); };

// testeur de canal
const sendRaw = () => { $("rawOut").textContent = $("rawVal").value;
  queue({ raw: { universe: +$("rawUni").value || 0, address: Math.max(1, Math.min(512, +$("rawAddr").value || 1)), value: +$("rawVal").value } }); };
["rawUni", "rawAddr", "rawVal"].forEach(id => $(id).oninput = sendRaw);
$("rawStop").onclick = () => { $("rawVal").value = 0; $("rawOut").textContent = "0"; queue({ raw: null }); };
