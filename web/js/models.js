// Reglages > Modeles : les canaux d'un modele de projecteur (partages par tous les projecteurs qui l'utilisent).
// Les cartes se glissent pour changer l'ordre ; un clic sur une carte change son type ; « + Canal » en ajoute.
// Le brouillon (`draft`, voir fixtures.js) est enregistre d'un coup.
let modelSel = null, modelNew = false, mDrag = null, mChg = null, mAdd = false;
const mtest = { fix: null, tv: [], active: false };
let mtTimer = null;
const modelUses = id => draft.fixtures.filter(f => f.model === id);
const autoName = list => `${list.length} ${list.length === 1 ? "canal" : "canaux"} : ${list.map(chInit).join(" ")}`;
const setModelLayout = (m, list) => {
  if (/^\d+ canau?x? : /.test(m.name)) m.name = autoName(list);   // un nom donne automatiquement suit les canaux
  m.layout = list.join(","); for (const f of draft.fixtures) if (f.model === m.id) f.layout = m.layout;
};
const CARD = { w: 84, gap: 10, pad: 12 };

function stopModelTest() {
  clearInterval(mtTimer); mtTimer = null;
  if (mtest.active) { mtest.active = false; mtest.tv = []; api("/api/test", { ids: [] }).catch(() => { }); }
}
function sendModelTest(ids) {
  const any = mtest.tv.some(v => v > 0);
  if (!any) { if (mtest.active) { mtest.active = false; api("/api/test", { ids: [] }).catch(() => { }); } return; }
  mtest.active = true;
  api("/api/test", { ids, values: mtest.tv }).catch(() => { });
  if (!mtTimer) mtTimer = setInterval(() => mtest.active && api("/api/test", { ids, values: mtest.tv }).catch(() => { }), 800);
}

function renderModels() {
  const root = $("mdPane");
  if (!root || !config) return;
  if (!draft) resetDraft();
  if (!draft.models.find(m => m.id === modelSel)) modelSel = (draft.models[0] || {}).id;
  const m = draft.models.find(x => x.id === modelSel);
  const list = m ? chList(m.layout) : [];
  root.innerHTML = "";
  root.append(el("div", { class: "fx-head" }, el("h3", {}, "Modèles"), el("span", { class: "spacer" }),
    draftDirty() ? el("span", { class: "hint attn" }, "Modifications non enregistrées") : null,
    el("button", { class: "btn primary", type: "button", disabled: !draftDirty(), onclick: saveDraft }, "Enregistrer")));
  const grid = el("div", { class: "md-grid" }), left = el("div", { class: "md-left" }), right = el("div", { class: "md-right" });
  grid.append(left, right); root.append(grid);

  // ---- liste ----
  left.append(el("button", { class: "btn primary", type: "button", onclick: () => newModelDialog() }, "+ Nouveau modèle"));
  const rows = el("div", { class: "md-rows" });
  for (const x of draft.models) {
    const n = modelUses(x.id).length;
    rows.append(el("button", { class: "md-row", type: "button", "aria-pressed": String(x.id === modelSel), onclick: () => { stopModelTest(); modelSel = x.id; mChg = null; mAdd = false; mtest.fix = null; renderModels(); } },
      el("span", { class: "nm" }, x.name), el("span", { class: "meta" }, el("b", { class: "code" }, chCode(x.layout)), el("span", { class: "hint" }, n ? plural(n, "projecteur", "projecteurs") : "inutilisé"))));
  }
  left.append(rows);
  if (!m) { right.append(el("p", { class: "why" }, "Aucun modèle. Crée-en un avec « + Nouveau modèle ».")); return; }

  // ---- editeur ----
  const card = el("div", { class: "md-card" });
  const name = el("input", { type: "text", maxlength: 80, "aria-label": "Nom du modèle", class: "big" }); name.value = m.name;
  name.onchange = () => { m.name = name.value.trim().slice(0, 80) || m.name; renderModels(); };
  card.append(el("label", { class: "lbl" }, "Nom du modèle", name));

  const bar = el("div", { class: "md-bar" }, el("span", { class: "lab" }, "Canaux"), el("span", { class: "spacer" }));
  const addWrap = el("div", { class: "relwrap" });
  addWrap.append(el("button", { class: "btn", type: "button", "aria-expanded": String(mAdd), onclick: () => { mAdd = !mAdd; mChg = null; renderModels(); } }, "+ Canal"));
  if (mAdd) addWrap.append(typeMenu(null, t => { setModelLayout(m, [...list, t]); mAdd = false; renderModels(); }, () => { mAdd = false; renderModels(); }));
  bar.append(addWrap); card.append(bar);

  const strip = el("div", { class: "md-strip" }), wrap = el("div", { class: "relwrap" });
  list.forEach((t, i) => {
    const fixed = /^\d+$/.test(t) && t !== "0";
    const c = el("div", { class: "md-chan" + (t === "0" ? " empty" : "") + (mDrag && mDrag.i === i ? " lift" : "") + (mChg === i ? " on" : ""), "data-i": i },
      el("button", { type: "button", class: "init", "aria-label": `${chName(t)}, canal ${i + 1}. Flèches pour déplacer` }, fixed ? t : chInit(t)),
      el("span", { class: "nm" }, chName(t)), el("span", { class: "no" }, "canal " + (i + 1)),
      el("button", { type: "button", class: "x", "data-x": "1", "aria-label": "Retirer " + chName(t), onclick: () => { setModelLayout(m, list.filter((_, j) => j !== i)); renderModels(); } }, "×"));
    c.querySelector(".init").onkeydown = e => {
      const to = e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowRight" ? i + 1 : null;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); setModelLayout(m, list.filter((_, j) => j !== i)); renderModels(); return; }
      if (to === null || to < 0 || to >= list.length) return;
      e.preventDefault(); const a = list.slice(); a.splice(to, 0, a.splice(i, 1)[0]); setModelLayout(m, a); renderModels();
      setTimeout(() => { const b = $("mdPane").querySelectorAll(".md-chan .init")[to]; if (b) b.focus(); }, 0);
    };
    strip.append(c);
  });
  // glisser : la carte sous le pointeur donne la nouvelle place ; un clic sans glisser change le type
  strip.addEventListener("pointerdown", e => {
    if (e.target.closest("[data-x]")) return;
    const c = e.target.closest(".md-chan"); if (!c) return;
    strip.setPointerCapture(e.pointerId);
    mDrag = { i: +c.dataset.i, moved: false };
    c.classList.add("lift");
  });
  strip.addEventListener("pointermove", e => {
    if (!mDrag) return;
    const r = strip.getBoundingClientRect(), x = e.clientX - r.left + strip.scrollLeft - CARD.pad;
    const idx = Math.max(0, Math.min(list.length - 1, Math.floor(x / (CARD.w + CARD.gap))));
    if (idx === mDrag.i) return;
    const a = list.slice(); a.splice(idx, 0, a.splice(mDrag.i, 1)[0]); list.splice(0, list.length, ...a); setModelLayout(m, a);
    const card = strip.children[mDrag.i]; strip.removeChild(card); strip.insertBefore(card, strip.children[idx] || null);   // seule la carte bouge : le geste continue
    [...strip.children].forEach((c, k) => { c.dataset.i = k; });
    mDrag = { i: idx, moved: true };
  });
  const dend = () => { if (!mDrag) return; const was = mDrag; mDrag = null; mChg = was.moved ? null : (mChg === was.i ? null : was.i); mAdd = false; renderModels(); };
  strip.addEventListener("pointerup", dend); strip.addEventListener("pointercancel", dend);
  wrap.append(strip);
  if (mChg !== null && mChg < list.length) {
    const pop = typeMenu(list[mChg], t => { const a = list.slice(); a[mChg] = t; setModelLayout(m, a); mChg = null; renderModels(); }, () => { mChg = null; renderModels(); }, `Changer le canal ${mChg + 1}`);
    pop.querySelector(".pop").style.left = (CARD.pad + mChg * (CARD.w + CARD.gap)) + "px"; wrap.append(pop);
  }
  card.append(wrap);

  const n = modelUses(m.id).length;
  card.append(el("div", { class: "md-foot" },
    el("span", { class: "grow" }, n ? `${plural(n, "projecteur", "projecteurs")} · une modification les touche tous` : "Aucun projecteur"),
    el("button", { class: "btn", type: "button", onclick: () => { const c = { id: newId("m"), name: m.name + " (copie)", layout: m.layout }; draft.models.push(c); modelSel = c.id; renderModels(); } }, "Dupliquer"),
    el("button", { class: "btn danger", type: "button", "aria-disabled": String(n > 0), style: n ? "opacity:.4" : null, onclick: () => { if (n) return; draft.models.splice(draft.models.indexOf(m), 1); modelSel = null; renderModels(); } }, "Supprimer")));
  if (n) card.append(el("span", { class: "hint right" }, "Encore utilisé : suppression impossible."));
  right.append(card);

  // ---- test ----
  const users = modelUses(m.id), tbox = el("div", { class: "md-test" });
  if (!users.length) tbox.append(el("span", { class: "hint" }, "Rien à tester : aucun projecteur n'a ce modèle."));
  else {
    if (!users.some(f => f.id === mtest.fix)) mtest.fix = users[0].id;
    if (mtest.tv.length !== list.length) mtest.tv = list.map((_, i) => mtest.tv[i] || 0);
    const sel = el("select", { "aria-label": "Projecteur à tester" }); for (const f of users) sel.append(el("option", { value: f.id }, f.name));
    sel.value = mtest.fix; sel.onchange = () => { stopModelTest(); mtest.fix = sel.value; renderModels(); };
    tbox.append(el("div", { class: "row" }, el("b", {}, "Tester sur"), sel, el("button", { class: "btn", type: "button", onclick: () => { mtest.tv = list.map(() => 0); sendModelTest([mtest.fix]); renderModels(); } }, "Tout à zéro")));
    const g = el("div", { class: "md-tg" });
    list.forEach((t, i) => {
      const out = el("span", { class: "num" }, String(mtest.tv[i] || 0)), r = el("input", { type: "range", min: 0, max: 255, value: mtest.tv[i] || 0, "aria-label": chName(t) });
      r.oninput = () => { mtest.tv[i] = +r.value; out.textContent = r.value; sendModelTest([mtest.fix]); };
      g.append(el("label", { class: "trow" }, el("b", {}, chInit(t)), r, out));
    });
    tbox.append(g, el("span", { class: "hint attn" }, "Test en direct sur le vrai projecteur, rien n'est enregistré."));
  }
  right.append(tbox);
  if (modelNew) { modelNew = false; newModelDialog(); }
}
// liste de types de canal avec recherche (nouveau canal, ou changement de type d'un canal)
function typeMenu(current, onPick, onClose, title) {
  const box = el("div", { class: "typemenu" }, el("div", { class: "backdrop", onclick: onClose }));
  const pop = el("div", { class: "pop", role: "dialog", "aria-label": title || "Ajouter un canal" });
  const q = el("input", { type: "search", placeholder: "Chercher…", "aria-label": "Chercher un type de canal" }), listEl = el("div", { class: "opts2" });
  const fill = () => {
    listEl.innerHTML = ""; const v = q.value.trim().toLowerCase();
    const types = CH_TYPES.filter(([k, n]) => !v || n.toLowerCase().includes(v) || k.toLowerCase() === v);
    for (const [k, n] of types) listEl.append(el("button", { type: "button", onclick: () => onPick(k) }, el("i", { class: k === "0" ? "empty" : "" }, chInit(k)), el("span", { class: "grow" }, n), current === k ? el("b", { class: "attn" }, "✓") : null));
    if (!types.length) listEl.append(el("span", { class: "hint" }, "Aucun canal."));
  };
  q.oninput = fill; fill();
  pop.append(title ? el("span", { class: "hint" }, title) : null, q, listEl); box.append(pop);
  setTimeout(() => q.focus(), 0);
  box.onkeydown = e => { if (e.key === "Escape") onClose(); };
  return box;
}

// nouveau modele : Open Fixture Library, partir de zero, ou copier un modele
function newModelDialog() {
  const st = { tab: "ofl", q: "", results: null, err: "", busy: false, fix: null, modes: null, mode: 0, zName: "", zList: [], copy: (draft.models[0] || {}).id };
  let qt = null;
  const search = async d => {
    if (!st.q.trim()) { st.results = null; st.err = ""; d.redraw(); return; }
    st.busy = true; st.err = ""; d.redraw();
    try { const r = await api("/api/ofl?q=" + encodeURIComponent(st.q.trim())); st.results = r.results; }
    catch (e) { st.results = null; st.err = e.message || "recherche impossible"; }
    st.busy = false; if (d.dlg.isConnected) d.redraw();
  };
  const pickFix = async (d, f) => {
    st.fix = f; st.modes = null; st.mode = 0; st.busy = true; st.err = ""; d.redraw();
    try { st.modes = (await api("/api/ofl?key=" + encodeURIComponent(f.key))).modes; } catch (e) { st.err = e.message || "modèle illisible"; }
    st.busy = false; if (d.dlg.isConnected) d.redraw();
  };
  openDlg("add", (box, d) => {
    box.append(dlgHead("Nouveau modèle", "", d));
    const tabs = el("div", { class: "tabs", role: "group", "aria-label": "Point de départ" });
    for (const [k, label] of [["ofl", "Open Fixture Library"], ["zero", "Partir de zéro"], ["copy", "Copier un modèle"]]) tabs.append(el("button", { type: "button", "aria-pressed": String(st.tab === k), onclick: () => { st.tab = k; d.redraw(); } }, label));
    box.append(tabs);
    let nb = [], nname = "";
    if (st.tab === "ofl") {
      const q = el("input", { type: "search", placeholder: "Chercher : ETC, SlimPAR, PAR 64…", "aria-label": "Chercher un modèle" }); q.value = st.q;
      q.oninput = () => { st.q = q.value; clearTimeout(qt); qt = setTimeout(() => search(d), 350); };
      q.onkeydown = e => { if (e.key === "Enter") { clearTimeout(qt); search(d); } };
      const left = el("div", { class: "grow" }, q), res = el("div", { class: "pick" });
      for (const f of st.results || []) res.append(el("button", { type: "button", "aria-pressed": String(st.fix && st.fix.key === f.key), onclick: () => pickFix(d, f) }, el("span", { class: "grow" }, el("b", {}, f.name), el("small", {}, f.key))));
      if (st.results && !st.results.length) res.append(el("span", { class: "hint" }, "Aucun modèle. Essaie un autre mot, ou pars de zéro."));
      left.append(res);
      const right = el("div", { class: "grow pick" });
      if (st.err) right.append(el("span", { class: "warn" }, st.err));
      else if (st.busy) right.append(el("span", { class: "hint" }, "Recherche…"));
      else if (st.modes) {
        right.append(el("b", {}, "Mode de " + st.fix.name));
        st.modes.forEach((mo, i) => right.append(el("button", { type: "button", "aria-pressed": String(st.mode === i), onclick: () => { st.mode = i; d.redraw(); } }, el("span", { class: "grow" }, mo.name), el("span", { class: "code" }, chCode(mo.layout)))));
        const mo = st.modes[st.mode]; if (mo) { nb = chList(mo.layout); nname = st.fix.name + " · " + mo.name; }
      } else right.append(el("div", { class: "empty-note" }, "Choisis un modèle à gauche, puis son mode (nombre de canaux)."));
      box.append(el("div", { class: "two" }, left, right));
    } else if (st.tab === "zero") {
      const nm = el("input", { type: "text", placeholder: "Mon projecteur", "aria-label": "Nom du modèle" }); nm.value = st.zName; nm.oninput = () => { st.zName = nm.value; };
      const cur = el("div", { class: "zlist" });
      st.zList.forEach((t, i) => cur.append(el("button", { type: "button", "aria-label": "Retirer " + chName(t), onclick: () => { st.zList.splice(i, 1); d.redraw(); } }, chInit(t))));
      if (!st.zList.length) cur.append(el("span", { class: "hint" }, "Ajoute un canal."));
      const opts = el("div", { class: "opts" });
      for (const [k, n] of CH_TYPES) opts.append(el("button", { class: "btn sm", type: "button", "aria-label": "Ajouter " + n, onclick: () => { st.zList.push(k); d.redraw(); } }, "+ " + chInit(k)));
      box.append(el("label", { class: "lbl" }, "Nom du modèle", nm), cur, opts);
      nb = st.zList; nname = st.zName.trim() || "Nouveau modèle";
    } else {
      const pick = el("div", { class: "pick" });
      for (const x of draft.models) pick.append(el("button", { type: "button", "aria-pressed": String(st.copy === x.id), onclick: () => { st.copy = x.id; d.redraw(); } }, el("span", { class: "grow" }, x.name), el("span", { class: "code" }, chCode(x.layout))));
      box.append(el("span", { class: "hint" }, "La copie est indépendante de l'original."), pick);
      const src = draft.models.find(x => x.id === st.copy); if (src) { nb = chList(src.layout); nname = "Copie de " + src.name; }
    }
    const okc = nb.some(t => t !== "0");
    box.append(el("div", { class: "row" }, el("span", { class: "grow hint" }, okc ? `Modèle « ${nname} » : ${nb.map(chInit).join(" ")}` : "Il faut au moins un vrai canal (pas seulement « Vide »)."),
      el("button", { class: "btn", type: "button", onclick: () => d.close() }, "Annuler"),
      el("button", { class: "btn primary", type: "button", "aria-disabled": String(!okc), style: okc ? null : "opacity:.4", onclick: () => {
        if (!okc) return;
        const m = { id: newId("m"), name: nname.slice(0, 80), layout: nb.join(",") }; draft.models.push(m); modelSel = m.id; d.close(); showPane("models"); renderModels();
      } }, "Créer")));
    d.onclose = () => clearTimeout(qt);
  });
}
