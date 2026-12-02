// Mode telephone : regie au pouce, sans conflit de defilement.
// - en bas, toujours : Blackout et Lumiere generale, puis les onglets (Ambiances, Spots, Plan, Outils) ;
// - les spots sont des lignes : un toucher coche (aucun fader dans la liste qui defile) ;
// - les spots coches se reglent dans un tiroir fixe en bas, qui ne defile pas : Couleur, Blanc ou Faders ;
// - Outils : seulement le reperage et le test des canaux (le reste des reglages se fait sur le PC).
// Telephone = ecran etroit ET (doigt OU telecommande) : une fenetre etroite sur le PC garde tous les reglages.
const coarse = matchMedia("(pointer: coarse)");
const isPhone = () => narrow.matches && (!!REMOTE || coarse.matches);
let sheetTab = pref("sheet.tab", "color");
function applyPhoneMode() {
  const on = isPhone();
  document.body.classList.toggle("phone", on);
  if (on) for (const d of document.querySelectorAll("details.sec")) { d.dataset.phone = "1"; d.open = true; }   // le tiroir montre un onglet a la fois
}
// onglets du tiroir : une seule section visible, pour que tout tienne sans defiler
const sheetTabs = el("div", { class: "sheet-tabs", role: "tablist", "aria-label": "Réglage des spots cochés" });
for (const [k, label] of [["color", "Couleur"], ["white", "Blanc"], ["fad", "Faders"]]) {
  sheetTabs.append(el("button", { type: "button", role: "tab", "data-tab": k, onclick: () => { sheetTab = k; setPref("sheet.tab", k); renderSheet(); } }, label));
}
document.querySelector("#tools .lumrow").after(sheetTabs);
const sheetClose = el("button", { class: "btn text sheet-close", type: "button", "aria-label": "Tout décocher", onclick: () => { selected.clear(); render(); } }, "Fermer");
document.querySelector("#tools .thead").append(sheetClose);
function renderSheet() {
  $("tools").dataset.tab = sheetTab;
  for (const b of sheetTabs.querySelectorAll("button")) b.setAttribute("aria-selected", String(b.dataset.tab === sheetTab));
  document.body.classList.toggle("has-sel", selected.size > 0 && (view === "spots" || view === "plan"));
}

// ---- Outils (Reglages sur le telephone) : reperer un spot, tester ses canaux ----
function renderPhoneTools() {
  const box = $("ptPane"); if (!box || !config) return;
  if (!draft) resetDraft();   // le test des canaux lit les modeles du brouillon
  box.innerHTML = "";
  box.append(el("h2", {}, "Outils"),
    el("p", { class: "hint" }, "Repérer un spot ou tester ses canaux. Les autres réglages se font sur le PC."),
    el("div", { class: "row" },
      el("button", { class: "btn", type: "button", onclick: () => queue({ identify: allIds(), identify_for: 4 }) }, "Tout faire clignoter"),
      el("button", { class: "btn", type: "button", onclick: () => queue({ identify_stop: true }) }, "Arrêter")));
  const list = el("div", { class: "pt-list" });
  for (const fx of config.fixtures) {
    list.append(el("div", { class: "pt-row" },
      el("span", { class: "grow" }, el("b", {}, fx.name), el("small", {}, [`Adresse ${fx.address}`, ...(fx.groups || [])].join(" · "))),
      el("button", { class: "btn", type: "button", "aria-label": "Faire clignoter " + fx.name, onclick: () => queue({ identify: [fx.id], identify_for: 4 }) }, "Repérer"),
      el("button", { class: "btn", type: "button", "aria-label": "Tester les canaux de " + fx.name, onclick: () => { resetDraft(); testDialog([fx.id]); } }, "Tester")));
  }
  if (!config.fixtures.length) list.append(el("p", { class: "hint" }, "Aucun projecteur : ils s'ajoutent sur le PC."));
  box.append(list);
}
// Lumiere generale, sur telephone : le doigt ne fait jamais sauter la valeur (un geste rate ferait baisser tout le
// plateau d'un coup). Seul un glissement horizontal la deplace, de la distance parcourue ; un glissement vertical est ignore.
{
  const m = $("master"); let g = null;
  m.addEventListener("touchstart", e => {
    if (!isPhone()) return;
    e.preventDefault();
    const t = e.touches[0]; g = { x: t.clientX, y: t.clientY, v: +m.value, w: m.getBoundingClientRect().width - 28, mode: null };
  }, { passive: false });
  m.addEventListener("touchmove", e => {
    if (!g) return;
    e.preventDefault();
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.mode) g.mode = Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) ? "drag" : Math.abs(dy) > 8 ? "ignore" : null;
    if (g.mode !== "drag") return;
    const v = Math.max(0, Math.min(255, Math.round(g.v + (dx - Math.sign(dx) * 8) / g.w * 255)));
    if (v !== +m.value) { m.value = v; m.dispatchEvent(new Event("input")); }
  }, { passive: false });
  m.addEventListener("touchend", () => { g = null; }); m.addEventListener("touchcancel", () => { g = null; });
}
narrow.addEventListener("change", applyPhoneMode); coarse.addEventListener("change", applyPhoneMode);
applyPhoneMode();
