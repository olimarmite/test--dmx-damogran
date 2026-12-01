// Reglages > Projecteurs : liste, plan (glisser, grille, guides), fiche, groupes, adresses, test, identification.
// On travaille sur un brouillon (`draft`) : rien ne part vers le moteur avant « Enregistrer ».
const CH_TYPES = [["D", "Dimmer"], ["R", "Rouge"], ["G", "Vert"], ["B", "Bleu"], ["L", "Lime"], ["W", "Blanc"], ["A", "Ambre"], ["U", "UV"], ["0", "Vide"]];
const chName = t => (CH_TYPES.find(c => c[0] === t) || [t, /^\d+$/.test(t) ? "Fixe " + t : t])[1];
const chInit = t => t === "0" ? "–" : t;
const chList = layout => String(layout || "").toUpperCase().split(/[,; ]+/).filter(Boolean).map(t => t === "-" ? "0" : t);
const chCode = layout => chList(layout).map(chInit).join(" ");
const chKey = layout => chList(layout).join(",");

let draft = null;
function resetDraft() { draft = JSON.parse(JSON.stringify({ fixtures: config.fixtures, models: config.models || [], groups: config.groups || [] })); }
const savedSnapshot = () => JSON.stringify({ fixtures: config.fixtures, models: config.models || [], groups: config.groups || [] });
const draftDirty = () => !!draft && JSON.stringify(draft) !== savedSnapshot();
const modelOf = f => draft.models.find(m => m.id === f.model) || { id: "", name: "", layout: f.layout || "D,R,G,B" };
const lenOf = f => chList(modelOf(f).layout).length || 1;
const endOf = f => f.address + lenOf(f) - 1;
const fxD = id => draft.fixtures.find(f => f.id === id);
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const plural = (n, a, b) => n + " " + (n > 1 ? b : a);

// ---- etat de l'ecran ----
let fSel = [], fFilter = null, fIdent = false;
const GRID = { w: 640, h: 360, step: 40 };   // la scene est dessinee en 640 x 360 : grille de 40

function clashes() {   // pour chaque projecteur : ceux qui partagent ses canaux (meme univers)
  const out = {};
  const fx = draft.fixtures;
  for (let i = 0; i < fx.length; i++) for (let j = i + 1; j < fx.length; j++) {
    const a = fx[i], b = fx[j];
    if (a.universe === b.universe && a.address <= endOf(b) && b.address <= endOf(a)) { (out[a.id] = out[a.id] || []).push(b); (out[b.id] = out[b.id] || []).push(a); }
  }
  for (const f of fx) if (endOf(f) > 512) (out[f.id] = out[f.id] || []).push({ name: "le canal 512", address: 512, _limit: true });
  return out;
}
const clashText = (f, c) => (c[f.id] || []).map(o => o._limit ? "dépasse le canal 512" : `chevauche ${o.name} (${o.address}–${endOf(o)})`).join(", ");

function defaultPos(i, n) { return [(i + 0.5) / Math.max(n, 1), 0.88]; }
const posOf = (f, i) => Array.isArray(f.pos) ? f.pos : defaultPos(i, draft.fixtures.length);

function renderFixtures() {
  const root = $("fxPane");
  if (!root || !config) return;
  if (!draft) resetDraft();
  const keepScroll = root.querySelector(".fx-list-rows") ? root.querySelector(".fx-list-rows").scrollTop : 0;
  fSel = fSel.filter(id => fxD(id));
  const c = clashes(), bad = draft.fixtures.filter(f => c[f.id]);
  const rows = draft.fixtures.filter(f => !fFilter || (f.groups || []).includes(fFilter));
  const sel = fSel.map(fxD);
  root.innerHTML = "";

  // en-tete
  root.append(el("div", { class: "fx-head" },
    el("h3", {}, "Projecteurs"), el("span", { class: "hint" }, `${draft.fixtures.length} projecteurs · ${draft.groups.length} groupes`), el("span", { class: "spacer" }),
    draftDirty() ? el("span", { class: "hint attn" }, "Modifications non enregistrées") : null,
    el("button", { class: "btn primary", type: "button", onclick: () => addDialog() }, "+ Ajouter")));
  if (bad.length) root.append(el("div", { class: "alert", role: "alert" }, el("span", { "aria-hidden": "true" }, "⚠"),
    el("span", { class: "grow" }, `${plural(bad.length, "projecteur a", "projecteurs ont")} des canaux qui se chevauchent : ${bad.map(f => f.name).join(", ")}.`),
    el("button", { class: "btn amber", type: "button", onclick: () => { fSel = bad.map(f => f.id); assignDialog(); } }, "Corriger")));

  const grid = el("div", { class: "fx-grid" }), list = el("div", { class: "fx-list" }), right = el("div", { class: "fx-right" });
  grid.append(list, right); root.append(grid);

  // ---- liste ----
  const chips = el("div", { class: "fx-chips" });
  for (const [label, val] of [["Tous", null], ...draft.groups.map(g => [g, g])])
    chips.append(el("button", { class: "chipbtn", type: "button", "aria-pressed": String(fFilter === val), onclick: () => { fFilter = val; renderFixtures(); } }, label));
  const allSel = rows.length && rows.every(f => fSel.includes(f.id));
  chips.append(el("span", { class: "spacer" }), el("button", { class: "btn text", type: "button", onclick: () => { fSel = allSel ? fSel.filter(id => !rows.some(f => f.id === id)) : [...new Set([...fSel, ...rows.map(f => f.id)])]; fIdent = false; renderFixtures(); } }, allSel ? "Tout décocher" : "Tout cocher"));
  const body = el("div", { class: "fx-list-rows" });
  body.append(el("div", { class: "fx-row th" }, el("span"), el("span", {}, "Nom"), el("span", {}, "Univ."), el("span", {}, "Adresse")));
  for (const f of rows) {
    const on = fSel.includes(f.id), isBad = !!c[f.id];
    body.append(el("div", { class: "fx-row" + (on && fSel.length === 1 ? " cur" : on ? " on" : "") },
      el("button", { class: "ck", type: "button", role: "checkbox", "aria-checked": String(on), "aria-label": "Cocher " + f.name, onclick: () => { fSel = on ? fSel.filter(id => id !== f.id) : [...fSel, f.id]; fIdent = false; renderFixtures(); } }, el("i", { html: on ? CHECK : "" })),
      el("button", { class: "main", type: "button", onclick: () => { fSel = [f.id]; fIdent = false; renderFixtures(); } },
        el("span", { class: "nm" }, f.name), el("span", { class: "u" }, String(f.universe)), el("span", { class: "ad" + (isBad ? " attn" : "") }, (isBad ? "⚠ " : "") + f.address + "–" + endOf(f)),
        el("span", { class: "sub" + (isBad ? " attn" : "") }, isBad ? clashText(f, c) : (f.groups || []).join(", ") || "Sans groupe"))));
  }
  list.append(chips, body);

  // ---- plan ----
  right.append(stageBox(c), ficheBox(sel, c));
  const nb = root.querySelector(".fx-list-rows"); if (nb) nb.scrollTop = keepScroll;
}

// ---- plan : glisser, grille de 40, guides d'alignement ----
function stageBox(c) {
  const dots = [], stg = el("div", { class: "fx-stage" }), tip = el("span", { class: "tip", hidden: true });
  const guides = el("div", { class: "guides" });
  stg.append(guides);
  draft.fixtures.forEach((f, i) => {
    const on = fSel.includes(f.id), dim = fFilter && !(f.groups || []).includes(fFilter);
    const d = el("button", { class: "fxdot" + (on ? " on" : "") + (c[f.id] ? " bad" : "") + (on && fIdent ? " blink" : ""), type: "button", "data-id": f.id, "aria-pressed": String(on), style: dim ? "opacity:.3" : null,
      "aria-label": `${f.name}. Glisse pour déplacer, flèches du clavier, Maj + clic pour en choisir plusieurs` },
      el("i", {}, String(i + 1)), el("span", {}, f.name));
    const [x, y] = posOf(f, i); d.style.left = x * 100 + "%"; d.style.top = y * 100 + "%";
    d.onkeydown = e => {
      const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); fSel = on ? fSel.filter(id => id !== f.id) : [...fSel, f.id]; renderFixtures(); return; }
      if (!v) return;
      e.preventDefault();
      const [px, py] = posOf(f, i);
      f.pos = [clamp01(px + v[0] * GRID.step / GRID.w), clamp01(py + v[1] * GRID.step / GRID.h)];
      fSel = [f.id]; renderFixtures();
    };
    dots.push(d); stg.append(d);
  });
  stg.append(tip);
  let drag = null;
  stg.addEventListener("pointerdown", e => {
    const el0 = e.target.closest(".fxdot"); if (!el0) return;
    const f = fxD(el0.dataset.id), r = stg.getBoundingClientRect(), i = draft.fixtures.indexOf(f), [x, y] = posOf(f, i);
    const multi = e.shiftKey || e.ctrlKey || e.metaKey;
    if (multi) { fSel = fSel.includes(f.id) ? fSel : [...fSel, f.id]; } else if (!fSel.includes(f.id)) { fSel = [f.id]; }
    fIdent = false;
    stg.setPointerCapture(e.pointerId);
    drag = { f, id: f.id, start: Object.fromEntries(draft.fixtures.map((g, k) => [g.id, posOf(g, k).slice()])), dx: x - (e.clientX - r.left) / r.width, dy: y - (e.clientY - r.top) / r.height, moved: false };
  });
  stg.addEventListener("pointermove", e => {
    if (!drag) return;
    const r = stg.getBoundingClientRect(), sx = GRID.step / GRID.w, sy = GRID.step / GRID.h;
    let x = (e.clientX - r.left) / r.width + drag.dx, y = (e.clientY - r.top) / r.height + drag.dy;
    drag.moved = true;
    let nx = clamp01(Math.round(x / sx) * sx), ny = clamp01(Math.round(y / sy) * sy);
    // guides : s'aligner sur l'axe d'un autre spot (non deplace) ou sur le centre de la scene
    const movers = new Set(fSel), others = draft.fixtures.filter(g => !movers.has(g.id));
    const xs = [0.5, ...others.map((g, k) => posOf(g, draft.fixtures.indexOf(g))[0])], ys = [0.5, ...others.map(g => posOf(g, draft.fixtures.indexOf(g))[1])];
    const cx = xs.filter(v => Math.abs(v - x) <= 6 / GRID.w).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
    const cy = ys.filter(v => Math.abs(v - y) <= 6 / GRID.h).sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
    guides.innerHTML = "";
    if (cx !== undefined) { nx = cx; guides.append(el("i", { class: "gv", style: `left:${cx * 100}%` })); }
    if (cy !== undefined) { ny = cy; guides.append(el("i", { class: "gh", style: `top:${cy * 100}%` })); }
    const [ox, oy] = drag.start[drag.id], ddx = nx - ox, ddy = ny - oy;
    for (const id of fSel) {   // toute la selection suit le spot attrape
      const [sx0, sy0] = drag.start[id], g = fxD(id), np = [clamp01(sx0 + ddx), clamp01(sy0 + ddy)];
      g.pos = np;
      const d = stg.querySelector(`.fxdot[data-id="${id}"]`); d.style.left = np[0] * 100 + "%"; d.style.top = np[1] * 100 + "%";
    }
    tip.hidden = !(cx !== undefined || cy !== undefined);
    tip.style.left = nx * 100 + "%"; tip.style.top = ny * 100 + "%"; tip.textContent = `x ${Math.round(nx * GRID.w)} · y ${Math.round(ny * GRID.h)}`;
  });
  const end = () => { if (!drag) return; const moved = drag.moved; drag = null; renderFixtures(); };
  stg.addEventListener("pointerup", end); stg.addEventListener("pointercancel", end);
  return el("div", { class: "fx-plan" }, el("span", { class: "edge", style: "text-align:center" }, "LOINTAIN"), stg,
    el("div", { class: "row", style: "justify-content:space-between" }, el("span", { class: "edge" }, "PUBLIC"), el("span", { class: "hint" }, "Glisse un spot pour le placer · Maj + clic pour en choisir plusieurs")));
}
const clamp01 = v => Math.max(0, Math.min(1, v));

// ---- fiche ----
function ficheBox(sel, c) {
  const box = el("aside", { class: "fx-fiche", "aria-label": "Fiche" });
  const one = sel.length === 1 ? sel[0] : null;
  const patchSel = fn => { for (const f of sel) fn(f); renderFixtures(); };
  if (!sel.length) { box.append(el("p", { class: "why" }, "Coche un ou plusieurs projecteurs, dans la liste ou sur le plan.")); return box; }
  const field = (label, input) => el("label", { class: "lbl" }, label, input);
  const num = (v, min, max, on) => { const i = el("input", { type: "number", min, max }); i.value = v; i.onchange = () => on(Math.max(min, Math.min(max, +i.value || min))); return i; };
  if (one) {
    const nameI = el("input", { type: "text", class: "big" }); nameI.value = one.name; nameI.onchange = () => { one.name = nameI.value.trim().slice(0, 40) || one.name; renderFixtures(); };
    box.append(el("div", { class: "f3" }, field("Nom", nameI), field("Univers", num(one.universe, 0, 32767, v => { one.universe = v; renderFixtures(); })), field("Adresse", num(one.address, 1, 512, v => { one.address = v; renderFixtures(); }))));
    if (c[one.id]) box.append(el("span", { class: "warn", role: "alert" }, "⚠ " + clashText(one, c)));
  } else {
    const us = [...new Set(sel.map(f => f.universe))];
    const uI = num(us.length === 1 ? us[0] : "", 0, 32767, v => patchSel(f => { f.universe = v; }));
    if (us.length > 1) uI.placeholder = "–";
    const start = Math.min(...sel.map(f => f.address));
    const aI = num(start, 1, 512, v => { let a = v; for (const f of sel.slice().sort((x, y) => draft.fixtures.indexOf(x) - draft.fixtures.indexOf(y))) { f.address = a; a += lenOf(f); } renderFixtures(); });
    if (sel.some(f => c[f.id])) aI.classList.add("attn");
    box.append(el("div", { class: "fmulti" }, el("div", { class: "grow" }, el("b", {}, sel.length + " projecteurs choisis"), el("div", { class: "hint ell" }, sel.map(f => f.name).join(" · "))), field("Univers", uI), field("1re adresse", aI)));
  }
  // groupes : « ✓ » tous, « – » une partie
  const gr = el("div", { class: "fx-groups" }, el("span", { class: "eyebrow" }, "Groupes"));
  for (const g of draft.groups) {
    const n = sel.filter(f => (f.groups || []).includes(g)).length, all = n === sel.length;
    const b = el("button", { class: "chipbtn", type: "button", "aria-pressed": String(all && n > 0), onclick: () => patchSel(f => { f.groups = f.groups || []; if (all) f.groups = f.groups.filter(x => x !== g); else if (!f.groups.includes(g)) f.groups.push(g); }) }, (all ? "✓ " : n ? "– " : "") + g);
    if (n && !all) b.dataset.part = "1";
    gr.append(b);
  }
  gr.append(el("button", { class: "chipbtn dashed", type: "button", onclick: async () => { const name = await askText("Nouveau groupe", "Nom du groupe"); if (!name) return; if (!draft.groups.includes(name)) draft.groups.push(name); patchSel(f => { f.groups = f.groups || []; if (!f.groups.includes(name)) f.groups.push(name); }); } }, "+ Groupe"));
  gr.append(el("button", { class: "btn text sm", type: "button", onclick: () => groupsDialog() }, "Gérer"));
  box.append(gr);
  // modele
  const ms = [...new Set(sel.map(f => f.model))];
  const select = el("select", { "aria-label": "Changer de modèle" });
  if (ms.length > 1) select.append(el("option", { value: "mixed" }, "Plusieurs modèles"));
  for (const m of draft.models) select.append(el("option", { value: m.id }, m.name));
  select.value = ms.length === 1 ? ms[0] : "mixed";
  select.onchange = () => { if (select.value === "mixed") return; const m = draft.models.find(x => x.id === select.value); patchSel(f => { f.model = m.id; f.layout = m.layout; }); };
  const m0 = modelOf(sel[0]);
  box.append(el("div", { class: "fx-model" },
    el("span", { class: "eyebrow" }, "Modèle"), select,
    el("button", { class: "btn", type: "button", onclick: () => openModel(ms.length === 1 ? ms[0] : m0.id) }, "Modifier"),
    one ? el("span", { class: "code" }, chCode(m0.layout)) : null));
  box.append(el("div", { class: "fx-actions" },
    el("button", { class: "btn", type: "button", onclick: () => testDialog(sel.map(f => f.id)) }, "Tester"),
    el("button", { class: "btn" + (fIdent ? " amber" : ""), type: "button", "aria-pressed": String(fIdent), onclick: () => { fIdent = !fIdent; if (fIdent) queue({ identify: sel.map(f => f.id), identify_for: 45 }); else queue({ identify_stop: true }); renderFixtures(); } }, fIdent ? "Arrêter" : "Identifier"),
    el("button", { class: "btn", type: "button", onclick: () => assignDialog() }, sel.length > 1 ? "Réassigner les adresses" : "Réassigner"),
    el("span", { class: "spacer" }),
    el("button", { class: "btn text danger", type: "button", onclick: () => { for (const f of sel) draft.fixtures.splice(draft.fixtures.indexOf(f), 1); fSel = []; fIdent = false; renderFixtures(); } }, "Retirer"),
    el("button", { class: "btn primary", type: "button", disabled: !draftDirty(), onclick: saveDraft }, "Enregistrer")));
  return box;
}
async function saveDraft() {
  try {
    const used = new Set(draft.fixtures.flatMap(f => f.groups || []));
    draft.groups = draft.groups.filter(g => used.has(g));
    await api("/api/config", Object.assign(netValues(), { fixtures: draft.fixtures, models: draft.models, groups: draft.groups }));
    await poll(); resetDraft(); renderFixtures(); if (typeof renderModels === "function") renderModels();
  } catch (e) { alert("Enregistrement impossible : " + e.message); }
}

// ---- fenetres ----
function openDlg(cls, build) {
  const d = el("dialog", { class: "wide " + cls }), inner = el("div", { class: "dlg" });
  d.append(inner); document.body.append(d);
  const api2 = { dlg: d, redraw: () => { inner.innerHTML = ""; build(inner, api2); }, close: () => d.close() };
  d.addEventListener("close", () => { if (api2.onclose) api2.onclose(); d.remove(); });
  api2.redraw(); d.showModal(); return api2;
}
const dlgHead = (title, sub, d) => el("div", { class: "dlg-head" }, el("div", { class: "grow" }, el("h3", {}, title), sub ? el("span", { class: "hint" }, sub) : null), el("button", { class: "btn text", type: "button", "aria-label": "Fermer", onclick: () => d.close() }, "×"));
function askText(title, label) {
  return new Promise(res => {
    let val = "", done = false;
    openDlg("small", (box, d) => {
      const i = el("input", { type: "text", maxlength: 30, "aria-label": label, placeholder: label });
      i.value = val; i.oninput = () => { val = i.value; };
      i.onkeydown = e => { if (e.key === "Enter") { done = true; d.close(); } };
      box.append(dlgHead(title, "", d), i, el("div", { class: "row" }, el("span", { class: "spacer" }), el("button", { class: "btn", type: "button", onclick: () => d.close() }, "Annuler"), el("button", { class: "btn primary", type: "button", onclick: () => { done = true; d.close(); } }, "Créer")));
      setTimeout(() => i.focus(), 0);
      d.onclose = () => res(done ? val.trim().slice(0, 30) : "");
    });
  });
}

// test des canaux : les valeurs partent vers les vrais projecteurs ; fermer arrete tout
function testDialog(ids) {
  const fx = ids.map(fxD).filter(Boolean); if (!fx.length) return;
  const layout = modelOf(fx[0]).layout, chans = chList(layout), tv = chans.map(() => 0);
  const send = () => api("/api/test", { ids, values: tv }).catch(() => { });
  let timer = null;
  openDlg("test", (box, d) => {
    box.append(dlgHead("Tester " + (fx.length > 1 ? fx.length + " projecteurs" : fx[0].name), fx.length > 1 ? "Canaux de " + fx[0].name : `Univers ${fx[0].universe} · canaux ${fx[0].address}–${endOf(fx[0])}`, d),
      el("div", { class: "note attn" }, "Test en cours : les valeurs partent sur les vrais projecteurs. Rien n'est enregistré, et fermer arrête le test."));
    chans.forEach((t, i) => {
      const out = el("span", { class: "num" }, String(tv[i])), r = el("input", { type: "range", min: 0, max: 255, value: tv[i], "aria-label": chName(t) });
      r.oninput = () => { tv[i] = +r.value; out.textContent = r.value; send(); };
      box.append(el("label", { class: "trow" }, el("span", { class: "lab" }, el("b", {}, chInit(t)), " " + chName(t)), r, out));
    });
    box.append(el("div", { class: "row" }, el("button", { class: "btn", type: "button", onclick: () => { tv.fill(0); d.redraw(); send(); } }, "Tout à zéro"), el("span", { class: "spacer" }), el("button", { class: "btn primary", type: "button", onclick: () => d.close() }, "Arrêter et fermer")));
    d.onclose = () => { clearInterval(timer); api("/api/test", { ids: [] }).catch(() => { }); };
  });
  timer = setInterval(send, 800); send();
}

// reassigner : seulement les projecteurs choisis, les autres ne bougent pas
function assignDialog() {
  const ids = fSel.slice(), fx = ids.map(fxD).filter(Boolean); if (!fx.length) return;
  const st = { order: "list", u: fx[0].universe, start: Math.min(...fx.map(f => f.address)) };
  openDlg("assign", (box, d) => {
    const ordered = fx.slice();
    if (st.order === "name") ordered.sort((a, b) => a.name.localeCompare(b.name));
    else if (st.order === "x") ordered.sort((a, b) => posOf(a, draft.fixtures.indexOf(a))[0] - posOf(b, draft.fixtures.indexOf(b))[0]);
    else ordered.sort((a, b) => draft.fixtures.indexOf(a) - draft.fixtures.indexOf(b));
    let cur = st.start; const plan = ordered.map(f => { const a = cur; cur += lenOf(f); return { f, a }; });
    const others = draft.fixtures.filter(f => !ids.includes(f.id));
    const hits = plan.filter(p => others.some(o => o.universe === st.u && p.a <= endOf(o) && o.address <= p.a + lenOf(p.f) - 1));
    const tooHigh = cur - 1 > 512;
    const free = () => { const total = ordered.reduce((n, f) => n + lenOf(f), 0); for (let s = 1; s + total - 1 <= 512; s++) if (!others.some(o => o.universe === st.u && s <= endOf(o) && o.address <= s + total - 1)) return s; return st.start; };
    const sel = el("select", { "aria-label": "Ordre" }, el("option", { value: "list" }, "Comme dans la liste"), el("option", { value: "name" }, "Par nom"), el("option", { value: "x" }, "De gauche à droite sur le plan"));
    sel.value = st.order; sel.onchange = () => { st.order = sel.value; d.redraw(); };
    const u = el("input", { type: "number", min: 0, "aria-label": "Univers" }); u.value = st.u; u.onchange = () => { st.u = Math.max(0, +u.value || 0); d.redraw(); };
    const s = el("input", { type: "number", min: 1, max: 512, "aria-label": "Première adresse" }); s.value = st.start; s.onchange = () => { st.start = Math.max(1, Math.min(512, +s.value || 1)); d.redraw(); };
    box.append(dlgHead("Réassigner les adresses", `Seulement les ${fx.length} projecteurs choisis. Les autres ne bougent pas.`, d),
      el("div", { class: "f3 assign" }, el("label", { class: "lbl" }, "Ordre", sel), el("label", { class: "lbl" }, "Univers", u), el("label", { class: "lbl" }, "Première adresse", s)),
      el("div", { class: "row" }, el("button", { class: "btn", type: "button", onclick: () => { st.start = free(); d.redraw(); } }, "Prendre la prochaine adresse libre"),
        el("span", { class: tooHigh || hits.length ? "warn" : "ok" }, tooHigh ? "Dépasse le canal 512." : hits.length ? `⚠ Chevauche ${hits.length} projecteur(s) non choisi(s).` : "Aucun conflit avec les autres projecteurs.")));
    const t = el("div", { class: "beforeafter" }, el("div", { class: "th" }, el("span", {}, "Projecteur"), el("span", {}, "Avant"), el("span", {}, "Après")));
    for (const p of plan) t.append(el("div", {}, el("span", {}, p.f.name), el("span", { class: "muted" }, `${p.f.universe} · ${p.f.address}–${endOf(p.f)}`), el("span", { class: hits.includes(p) ? "attn" : "" }, `${st.u} · ${p.a}–${p.a + lenOf(p.f) - 1}`)));
    box.append(t, el("div", { class: "row" }, el("span", { class: "spacer" }), el("button", { class: "btn", type: "button", onclick: () => d.close() }, "Annuler"),
      el("button", { class: "btn primary", type: "button", onclick: () => { if (tooHigh) return; for (const p of plan) { p.f.address = p.a; p.f.universe = st.u; } d.close(); renderFixtures(); } }, "Appliquer")));
  });
}

// ajouter : un modele du show, ou les projecteurs trouves sur le reseau (RDM)
function addDialog() {
  const st = { tab: "mine", model: (draft.models[0] || {}).id, qty: 1, start: nextFree(), net: null, busy: false };
  let timer = null;
  openDlg("add", (box, d) => {
    const tabs = el("div", { class: "tabs", role: "group", "aria-label": "Quel modèle ?" });
    for (const [k, label] of [["mine", "Un modèle du show"], ["net", "Sur le réseau"]]) tabs.append(el("button", { type: "button", "aria-pressed": String(st.tab === k), onclick: () => { st.tab = k; d.redraw(); } }, label));
    box.append(dlgHead("Ajouter des projecteurs", "", d), tabs);
    const ft = el("div", { class: "row end" });
    if (st.tab === "mine") {
      const list = el("div", { class: "pick" });
      for (const m of draft.models) list.append(el("button", { type: "button", "aria-pressed": String(st.model === m.id), onclick: () => { st.model = m.id; d.redraw(); } },
        el("span", { class: "grow" }, el("b", {}, m.name), el("small", {}, plural(draft.fixtures.filter(f => f.model === m.id).length, "projecteur", "projecteurs"))), el("span", { class: "code" }, chCode(m.layout))));
      box.append(el("span", { class: "hint" }, "Les canaux sont déjà réglés. Pas de modèle pour ce projecteur ? ", el("a", { href: "#", onclick: e => { e.preventDefault(); d.close(); openModel(null, true); } }, "Nouveau modèle…")), list);
      const m = draft.models.find(x => x.id === st.model), n = m ? chList(m.layout).length : 1;
      const q = el("input", { type: "number", min: 1, max: 16, "aria-label": "Quantité" }); q.value = st.qty; q.onchange = () => { st.qty = Math.max(1, Math.min(16, +q.value || 1)); d.redraw(); };
      const s = el("input", { type: "number", min: 1, max: 512, "aria-label": "Première adresse" }); s.value = st.start; s.onchange = () => { st.start = Math.max(1, Math.min(512, +s.value || 1)); d.redraw(); };
      ft.append(el("label", { class: "lbl sm" }, "Quantité", q), el("label", { class: "lbl md" }, "Première adresse", s), el("span", { class: "grow hint" }, `Canaux ${st.start} à ${st.start + st.qty * n - 1}`));
      ft.append(el("button", { class: "btn", type: "button", onclick: () => d.close() }, "Annuler"), el("button", { class: "btn primary", type: "button", disabled: !m, onclick: () => {
        const base = draft.fixtures.length; const added = [];
        for (let i = 0; i < st.qty; i++) { const f = { id: newId("f"), name: "Projecteur " + (base + i + 1), universe: 0, address: st.start + i * n, layout: m.layout, model: m.id, groups: [], pos: [clamp01(0.06 + 0.12 * ((base + i) % 8)), 0.9] }; draft.fixtures.push(f); added.push(f.id); }
        fSel = added; d.close(); renderFixtures();
      } }, st.qty > 1 ? "Ajouter " + st.qty : "Ajouter"));
    } else {
      const dsc = discovery || { devices: [], nodes: [] };
      const devs = (dsc.devices || []).filter(x => x.address && x.footprint);
      const run = el("button", { class: "btn", type: "button", disabled: !!dsc.running, onclick: async () => { try { await api("/api/discover", {}); await poll(); } catch (e) { alert("Recherche impossible : " + e.message); } d.redraw(); } }, dsc.running ? "Recherche en cours…" : devs.length ? "Chercher à nouveau" : "Chercher");
      box.append(el("div", { class: "row" }, run, el("span", { class: "hint" }, dsc.running ? (dsc.phase || "") : dsc.error ? dsc.error : `${plural((dsc.nodes || []).length, "node Art-Net", "nodes Art-Net")} · ${plural(devs.length, "projecteur trouvé", "projecteurs trouvés")}`)));
      st.net = st.net || new Set();
      if (dsc.running) timer = setTimeout(() => { if (d.dlg.isConnected) d.redraw(); }, 1000);
      const list = el("div", { class: "pick" });
      devs.forEach(x => {
        const key = x.universe + "/" + x.address, patched = draft.fixtures.some(f => f.universe === x.universe && f.address === x.address), on = st.net.has(key);
        list.append(el("button", { type: "button", role: "checkbox", "aria-checked": String(on), disabled: patched, onclick: () => { on ? st.net.delete(key) : st.net.add(key); d.redraw(); } },
          el("span", { class: "tick" + (on ? " on" : "") }, on ? "✓" : ""), el("span", { class: "grow" }, el("b", {}, [x.label, x.model].filter(Boolean).join(" · ") || x.uid), el("small", {}, `Univers ${x.universe} · adresse ${x.address} · ${x.personality_name || x.footprint + " canaux"}${patched ? " · déjà dans la liste" : ""}`)),
          el("span", { class: "code" }, chCode(x.layout || ""))));
      });
      box.append(list);
      ft.append(el("span", { class: "grow hint" }, "Les canaux d'un projecteur qui ne les décrit pas sont devinés : à vérifier dans Modèles."), el("button", { class: "btn", type: "button", onclick: () => d.close() }, "Annuler"),
        el("button", { class: "btn primary", type: "button", disabled: !st.net.size, onclick: () => {
          const added = [];
          for (const x of devs) {
            if (!st.net.has(x.universe + "/" + x.address)) continue;
            const lay = x.layout || Array(x.footprint).fill("0").join(",");
            let m = draft.models.find(k => chKey(k.layout) === chKey(lay));
            if (!m) { m = { id: newId("m"), name: [x.manufacturer, x.model].filter(Boolean).join(" ") || "Modèle " + x.footprint + " canaux", layout: lay }; draft.models.push(m); }
            const f = { id: newId("f"), name: x.label || x.model || "Projecteur " + x.address, universe: x.universe, address: x.address, layout: m.layout, model: m.id, groups: [], pos: [clamp01(0.06 + 0.12 * ((draft.fixtures.length) % 8)), 0.9] };
            draft.fixtures.push(f); added.push(f.id);
          }
          fSel = added; d.close(); renderFixtures();
        } }, "Ajouter " + st.net.size));
    }
    box.append(ft);
    d.onclose = () => clearTimeout(timer);
  });
}
function nextFree() {
  const used = draft.fixtures.filter(f => f.universe === 0).map(endOf);
  return Math.min(512, (used.length ? Math.max(...used) : 0) + 1);
}
// de « Modifier » (fiche) et « Nouveau modele » (ajout) vers la page Modeles
function openModel(id, create) { if (id) window.modelSel = id; window.modelNew = !!create; showPane("models"); }

// groupes : renommer, supprimer (les projecteurs gardent leurs autres groupes)
function groupsDialog() {
  openDlg("small", (box, d) => {
    box.append(dlgHead("Groupes", "", d));
    if (!draft.groups.length) box.append(el("span", { class: "hint" }, "Aucun groupe."));
    for (const g of draft.groups.slice()) {
      const n = draft.fixtures.filter(f => (f.groups || []).includes(g)).length;
      const name = el("input", { type: "text", maxlength: 30, "aria-label": "Nom du groupe " + g }); name.value = g;
      name.onchange = () => {
        const v = name.value.trim().slice(0, 30);
        if (!v || v === g || draft.groups.includes(v)) { name.value = g; return; }
        draft.groups[draft.groups.indexOf(g)] = v;
        for (const f of draft.fixtures) f.groups = (f.groups || []).map(x => x === g ? v : x);
        if (fFilter === g) fFilter = v;
        d.redraw(); renderFixtures();
      };
      box.append(el("div", { class: "row" }, name, el("span", { class: "hint" }, plural(n, "projecteur", "projecteurs")),
        el("button", { class: "btn text danger", type: "button", "aria-label": "Supprimer le groupe " + g, onclick: () => {
          draft.groups.splice(draft.groups.indexOf(g), 1);
          for (const f of draft.fixtures) f.groups = (f.groups || []).filter(x => x !== g);
          if (fFilter === g) fFilter = null;
          d.redraw(); renderFixtures();
        } }, "Supprimer")));
    }
    box.append(el("div", { class: "row" }, el("span", { class: "spacer" }), el("button", { class: "btn primary", type: "button", onclick: () => d.close() }, "Terminé")));
  });
}
