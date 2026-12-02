// Reglages > Modeles : les canaux d'un modele de projecteur (partages par tous les projecteurs qui l'utilisent).
// Les cartes se glissent pour changer l'ordre ; un clic sur une carte change son type ; « + Canal » en ajoute.
// Le brouillon (`draft`, voir fixtures.js) est enregistre d'un coup.
let modelSel = null, modelNew = false;
const mUi = { drag: null, chg: null, add: false, focus: null };   // editeur de canaux de la page Modeles
const mtest = { fix: null, tv: [], active: false };
let mtTimer = null;
const modelUses = id => draft.fixtures.filter(f => f.model === id);
const autoName = list => `${list.length} ${list.length === 1 ? "canal" : "canaux"} : ${list.map(chInit).join(" ")}`;
const setModelLayout = (m, list) => {
  if (/^\d+ canau?x? : /.test(m.name)) m.name = autoName(list);   // un nom donne automatiquement suit les canaux
  if (m.source && list.join(",") !== m.layout) delete m.source;   // canaux changes : ce n'est plus le modele de la bibliotheque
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
    rows.append(el("button", { class: "md-row", type: "button", "aria-pressed": String(x.id === modelSel), onclick: () => { stopModelTest(); modelSel = x.id; mUi.chg = null; mUi.add = false; mtest.fix = null; renderModels(); } },
      el("span", { class: "nm" }, x.name), el("span", { class: "meta" }, el("b", { class: "code" }, chCode(x.layout)), x.source ? el("span", { class: "lib-tag" }, "Bibliothèque") : null, el("span", { class: "hint" }, n ? plural(n, "projecteur", "projecteurs") : "inutilisé"))));
  }
  left.append(rows);
  if (!m) { right.append(el("p", { class: "why" }, "Aucun modèle. Crée-en un avec « + Nouveau modèle ».")); return; }

  // ---- editeur ----
  const card = el("div", { class: "md-card" });
  const name = el("input", { type: "text", maxlength: 80, "aria-label": "Nom du modèle", class: "big" }); name.value = m.name;
  name.onchange = () => { m.name = name.value.trim().slice(0, 80) || m.name; renderModels(); };
  card.append(el("label", { class: "lbl" }, "Nom du modèle", name));

  card.append(channelEditor(mUi, list, a => setModelLayout(m, a), renderModels));

  const n = modelUses(m.id).length;
  card.append(el("div", { class: "md-foot" },
    el("span", { class: "grow" }, n ? `${plural(n, "projecteur", "projecteurs")} · une modification les touche tous` : "Aucun projecteur"),
    el("button", { class: "btn", type: "button", onclick: () => { const c = { id: newId("m"), name: m.name + " (copie)", layout: m.layout }; draft.models.push(c); modelSel = c.id; renderModels(); } }, "Dupliquer"),
    el("button", { class: "btn danger", type: "button", "aria-disabled": String(n > 0), style: n ? "opacity:.4" : null, onclick: () => { if (n) return; draft.models.splice(draft.models.indexOf(m), 1); modelSel = null; renderModels(); } }, "Supprimer")));
  if (n) card.append(el("span", { class: "hint right" }, "Encore utilisé : suppression impossible."));
  right.append(card, libraryPanel(m));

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
// Editeur de canaux, le meme partout (page Modeles et « Partir de zero ») : une carte par canal, dans l'ordre du projecteur.
// Glisser une carte = la deplacer ; clic = changer son type ; × = la retirer ; « + Canal » = en ajouter un (liste avec aide).
// ui garde l'etat d'un editeur entre deux rendus : { drag, chg, add, focus }
function channelEditor(ui, list, setList, rerender) {
  const root = el("div", { class: "ch-editor" });
  const bar = el("div", { class: "md-bar" }, el("span", { class: "lab" }, "Canaux"),
    el("span", { class: "hint" }, list.length ? "glisse une carte pour la déplacer, clique pour changer son type" : ""), el("span", { class: "spacer" }));
  const addWrap = el("div", { class: "relwrap" });
  addWrap.append(el("button", { class: "btn", type: "button", "aria-expanded": String(ui.add), onclick: () => { ui.add = !ui.add; ui.chg = null; rerender(); } }, "+ Canal"));
  if (ui.add) addWrap.append(typeMenu(null, t => { setList([...list, t]); ui.add = false; rerender(); }, () => { ui.add = false; rerender(); }, `Ajouter le canal ${list.length + 1}`));
  bar.append(addWrap); root.append(bar);

  const strip = el("div", { class: "md-strip" }), wrap = el("div", { class: "relwrap" });
  list.forEach((t, i) => {
    const fixed = /^\d+$/.test(t) && t !== "0";
    const c = el("div", { class: "md-chan" + (t === "0" ? " empty" : "") + (ui.drag && ui.drag.i === i ? " lift" : "") + (ui.chg === i ? " on" : ""), "data-i": i, title: CH_HELP[t] || "", style: chColor(t) ? `--c:${chColor(t)}` : null },
      el("button", { type: "button", class: "init", "aria-label": `Canal ${i + 1} : ${chName(t)}${CH_HELP[t] ? " (" + CH_HELP[t] + ")" : ""}. Flèches pour déplacer, Entrée pour changer` }, fixed ? t : chInit(t)),
      el("span", { class: "nm" }, chName(t)), el("span", { class: "no" }, "canal " + (i + 1)),
      el("button", { type: "button", class: "x", "data-x": "1", "aria-label": "Retirer le canal " + (i + 1) + " (" + chName(t) + ")", onclick: () => { setList(list.filter((_, j) => j !== i)); rerender(); } }, "×"));
    c.querySelector(".init").onkeydown = e => {
      const to = e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowRight" ? i + 1 : null;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); setList(list.filter((_, j) => j !== i)); rerender(); return; }
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ui.chg = i; ui.add = false; rerender(); return; }
      if (to === null || to < 0 || to >= list.length) return;
      e.preventDefault(); const a = list.slice(); a.splice(to, 0, a.splice(i, 1)[0]); setList(a); ui.focus = to; rerender();
    };
    strip.append(c);
  });
  if (!list.length) strip.append(el("span", { class: "hint ch-empty" }, "Aucun canal : ajoute le canal 1 avec « + Canal »."));
  // glisser : la carte sous le pointeur donne la nouvelle place ; un clic sans glisser change le type
  strip.addEventListener("pointerdown", e => {
    if (e.target.closest("[data-x]")) return;
    const c = e.target.closest(".md-chan"); if (!c) return;
    strip.setPointerCapture(e.pointerId);
    ui.drag = { i: +c.dataset.i, moved: false };
    c.classList.add("lift");
  });
  strip.addEventListener("pointermove", e => {
    if (!ui.drag) return;
    const r = strip.getBoundingClientRect(), x = e.clientX - r.left + strip.scrollLeft - CARD.pad;
    const idx = Math.max(0, Math.min(list.length - 1, Math.floor(x / (CARD.w + CARD.gap))));
    if (idx === ui.drag.i) return;
    const a = list.slice(); a.splice(idx, 0, a.splice(ui.drag.i, 1)[0]); list.splice(0, list.length, ...a); setList(a);
    const card = strip.children[ui.drag.i]; strip.removeChild(card); strip.insertBefore(card, strip.children[idx] || null);   // seule la carte bouge : le geste continue
    [...strip.children].forEach((c, k) => { c.dataset.i = k; c.querySelector(".no").textContent = "canal " + (k + 1); });
    ui.drag = { i: idx, moved: true };
  });
  const dend = () => { if (!ui.drag) return; const was = ui.drag; ui.drag = null; ui.chg = was.moved ? null : (ui.chg === was.i ? null : was.i); ui.add = false; rerender(); };
  strip.addEventListener("pointerup", dend); strip.addEventListener("pointercancel", dend);
  wrap.append(strip);
  if (ui.chg !== null && ui.chg < list.length) {
    const k = ui.chg;
    const pop = typeMenu(list[k], t => { const a = list.slice(); a[k] = t; setList(a); ui.chg = null; rerender(); }, () => { ui.chg = null; rerender(); }, `Changer le canal ${k + 1}`);
    const pe = pop.querySelector(".pop"); pe.style.left = (CARD.pad + k * (CARD.w + CARD.gap)) + "px"; wrap.append(pop);
    // pas la place en dessous (bas d'une fenetre) : le menu s'ouvre au-dessus des cartes
    setTimeout(() => { const box = pe.closest("dialog") || document.documentElement, lim = box.getBoundingClientRect().bottom;
      if (pe.getBoundingClientRect().bottom > Math.min(lim, innerHeight) - 8) { pe.style.top = "auto"; pe.style.bottom = "calc(100% + 6px)"; } }, 0);
  }
  root.append(wrap);
  if (ui.focus !== null) { const f = ui.focus; ui.focus = null; setTimeout(() => { const b = strip.querySelectorAll(".md-chan .init")[f]; if (b) b.focus(); }, 0); }
  return root;
}

// liste de types de canal avec recherche (nouveau canal, ou changement de type d'un canal)
function typeMenu(current, onPick, onClose, title) {
  const box = el("div", { class: "typemenu" }, el("div", { class: "backdrop", onclick: onClose }));
  const pop = el("div", { class: "pop", role: "dialog", "aria-label": title || "Ajouter un canal" });
  const q = el("input", { type: "search", placeholder: "Chercher…", "aria-label": "Chercher un type de canal" }), listEl = el("div", { class: "opts2" });
  const fill = () => {
    listEl.innerHTML = ""; const v = q.value.trim().toLowerCase();
    const types = CH_TYPES.filter(([k, n]) => !v || n.toLowerCase().includes(v) || k.toLowerCase() === v || (CH_HELP[k] || "").toLowerCase().includes(v));
    for (const [k, n] of types) listEl.append(el("button", { type: "button", onclick: () => onPick(k) }, el("i", { class: k === "0" ? "empty" : "" }, chInit(k)),
      el("span", { class: "grow" }, n, el("small", { class: "hint", style: "display:block" }, CH_HELP[k] || "")), current === k ? el("b", { class: "attn" }, "✓") : null));
    if (!types.length) listEl.append(el("span", { class: "hint" }, "Aucun canal."));
  };
  q.oninput = fill; fill();
  pop.append(title ? el("span", { class: "hint" }, title) : null, q, listEl); box.append(pop);
  setTimeout(() => q.focus(), 0);
  box.onkeydown = e => { if (e.key === "Escape") onClose(); };
  return box;
}

// ---- bibliotheque (Open Fixture Library, embarquee : voir app/ofl.py) ----
const libCache = new Map();   // url -> reponse (la bibliotheque ne change pas pendant la session)
function libGet(url) {
  if (!libCache.has(url)) libCache.set(url, api(url).catch(e => { libCache.delete(url); throw e; }));
  return libCache.get(url);
}
const libLabel = f => f.maker + " " + f.name;
// « 1 · 4 canaux », ou « 3 à 20 canaux » quand il y a beaucoup de modes
const libCounts = f => !f.counts.length ? "" : (f.counts.length > 3 ? `${f.counts[0]} à ${f.counts[f.counts.length - 1]}` : f.counts.join(" · ")) + (f.counts.length === 1 && f.counts[0] === 1 ? " canal" : " canaux");
const pilotable = mo => chList(mo.layout).some(t => t !== "0");
// mode propose d'office : celui du nombre de canaux filtre, sinon le premier qu'on sait piloter
const bestMode = (fix, want) => { const ok = i => pilotable(fix.modes[i]); const byCh = fix.modes.findIndex((x, i) => want && chList(x.layout).length === want && ok(i));
  return byCh >= 0 ? byCh : Math.max(0, fix.modes.findIndex((x, i) => ok(i))); };
// canaux d'un mode de la bibliotheque : la lettre Damogran et le nom d'origine (les canaux non pilotes restent visibles)
function libChannels(mode) {
  const box = el("div", { class: "lib-chans" });
  chList(mode.layout).forEach((t, i) => box.append(el("span", { class: "lib-ch" + (t === "0" ? " off" : ""), title: t === "0" ? "Pas piloté par Damogran" : chName(t) },
    el("b", {}, t === "0" ? "–" : chInit(t)), el("small", {}, (mode.channels || [])[i] || chName(t)))));
  return box;
}
// panneau de l'editeur : d'ou vient le modele, ou ce que la bibliotheque propose pour ces canaux
function libraryPanel(m) {
  const box = el("div", { class: "md-lib" }, el("b", { class: "lab" }, "Bibliothèque"));
  if (m.source) {
    box.append(el("span", { class: "hint" }, "Chargement…"));
    libGet("/api/ofl?key=" + encodeURIComponent(m.source.ofl)).then(f => {
      const mode = f.modes.find(x => x.name === m.source.mode) || f.modes.find(x => x.layout === m.layout);
      box.lastChild.remove();
      box.append(el("div", { class: "row" }, el("span", { class: "grow" }, el("b", {}, libLabel(f)), el("small", { class: "hint" }, " · mode « " + (mode ? mode.name : m.source.mode) + " »")),
        el("button", { class: "btn sm", type: "button", title: "Le modèle reste, il n'est plus lié à la bibliothèque", onclick: () => { delete m.source; renderModels(); } }, "Détacher")));
      if (mode) box.append(libChannels(mode));
    }).catch(e => { box.lastChild.textContent = "Bibliothèque illisible : " + e.message; });
    return box;
  }
  box.append(el("span", { class: "hint" }, "Recherche des modèles qui ont ces canaux…"));
  libGet("/api/ofl?suggest=" + encodeURIComponent(m.layout)).then(r => {
    box.lastChild.remove();
    if (!r.results.length) { box.append(el("span", { class: "hint" }, "Aucun modèle de la bibliothèque n'a ces canaux. Le tien reste utilisable tel quel.")); return; }
    box.append(el("span", { class: "hint" }, r.exact
      ? `${plural(r.exact, "modèle a", "modèles ont")} exactement ces canaux${r.exact > 8 ? " : des canaux très courants, la liste n'est qu'un exemple" : ""}. « Lier » affiche le nom de chaque canal, sans rien changer d'autre.`
      : `Aucun modèle identique, ${plural(r.near, "modèle diffère", "modèles diffèrent")} d'un seul canal.`));
    const list = el("div", { class: "lib-sug" });
    for (const f of r.results) {
      const exact = f.match === "exact";
      list.append(el("div", { class: "lib-row" },
        el("span", { class: "grow" }, el("b", {}, libLabel(f)), el("small", {}, "mode « " + f.mode + " » · " + (exact ? "canaux identiques" : "un canal diffère"))),
        el("button", { class: "btn sm" + (exact ? "" : " text"), type: "button", onclick: async () => {
          const full = await libGet("/api/ofl?key=" + encodeURIComponent(f.key)), mode = full.modes.find(x => x.name === f.mode);
          if (!mode) return;
          if (!exact && !confirm(`Remplacer les canaux de « ${m.name} » par ceux de ${libLabel(f)} (${chList(mode.layout).map(chInit).join(" ")}) ?`)) return;
          // un nom choisi par l'utilisateur reste (un Spot jr n'est pas un ColorSource Spot, meme a canaux identiques)
          const autoNamed = /^\d+ canau?x? : |^Nouveau modèle$/.test(m.name);
          setModelLayout(m, chList(mode.layout)); m.source = { ofl: f.key, mode: mode.name };
          if (autoNamed) m.name = (libLabel(f) + (full.modes.length > 1 ? " · " + mode.name : "")).slice(0, 80);
          renderModels();
        } }, exact ? "Lier" : "Prendre ses canaux")));
    }
    box.append(list);
  }).catch(e => { box.lastChild.textContent = "Bibliothèque illisible : " + e.message; });
  return box;
}

// nouveau modele : bibliotheque, partir de zero, ou copier un modele
// opts.onCreate(m) : appele avec le modele cree (ex. depuis « Ajouter des projecteurs », qui reste ouvert dessous)
function newModelDialog(opts = {}) {
  const st = { tab: "ofl", q: "", ch: "", cat: "", res: null, err: "", fix: null, mode: 0, zName: "", zList: [], zUi: { drag: null, chg: null, add: false, focus: null }, copy: (draft.models[0] || {}).id, cats: null };
  let qt = null, seq = 0;
  const search = async d => {
    const my = ++seq;
    if (!st.q.trim() && !st.ch && !st.cat) { st.res = null; st.err = ""; d.redraw(); return; }
    try {
      const r = await libGet(`/api/ofl?q=${encodeURIComponent(st.q.trim())}&channels=${st.ch}&category=${encodeURIComponent(st.cat)}`);
      if (my !== seq) return;   // une frappe plus recente a deja relance la recherche
      st.res = r; st.err = "";
    } catch (e) { st.res = null; st.err = e.message || "recherche impossible"; }
    if (d.dlg.isConnected) d.redraw();
  };
  const pickFix = async (d, f) => {
    st.err = "";
    try {
      st.fix = await libGet("/api/ofl?key=" + encodeURIComponent(f.key));
      st.mode = bestMode(st.fix, +st.ch);
    } catch (e) { st.err = e.message || "modèle illisible"; }
    if (d.dlg.isConnected) d.redraw();
  };
  const dlg = openDlg("add lib", (box, d) => {
    box.append(dlgHead("Nouveau modèle", "", d));
    box.append(tabsBar("Point de départ", [["ofl", "Bibliothèque"], ["zero", "Partir de zéro"], ["copy", "Copier un modèle"]], st.tab, k => { st.tab = k; d.redraw(); }));
    let nb = [], nname = "", nsource = null;
    if (st.tab === "ofl") {
      const q = el("input", { type: "search", placeholder: "Marque ou modèle : ETC, SlimPAR, EDX…", "aria-label": "Chercher un modèle", autocomplete: "off", autofocus: "" }); q.value = st.q;
      q.oninput = () => { st.q = q.value; st.sel = 0; st.qFocus = true; clearTimeout(qt); qt = setTimeout(() => search(d), 120); };
      // clavier : fleches pour parcourir les resultats, Entree pour ouvrir le modele surligne
      q.onkeydown = e => {
        const list = (st.res && st.res.results) || [];
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!list.length) return; st.sel = Math.max(0, Math.min(list.length - 1, (st.sel || 0) + (e.key === "ArrowDown" ? 1 : -1))); d.redraw(); }
        else if (e.key === "Enter" && list[st.sel || 0]) { e.preventDefault(); pickFix(d, list[st.sel || 0]); }
      };
      // le redessin retire l'ancienne saisie (ce n'est pas un vrai depart du focus) : seul un clic ailleurs compte
      q.onfocus = () => { st.qFocus = true; }; q.onblur = e => { if (e.relatedTarget) st.qFocus = false; };
      const ch = el("select", { "aria-label": "Nombre de canaux" }, el("option", { value: "" }, "Canaux : tous"));
      for (let n = 1; n <= 24; n++) ch.append(el("option", { value: String(n) }, n + (n === 1 ? " canal" : " canaux")));
      ch.value = st.ch; ch.onchange = () => { st.ch = ch.value; search(d); if (st.fix) { st.mode = bestMode(st.fix, +st.ch); } };
      const cat = el("select", { "aria-label": "Type de projecteur" }, el("option", { value: "" }, "Type : tous"));
      for (const c of st.cats || []) cat.append(el("option", { value: c.id }, c.name));
      cat.value = st.cat; cat.onchange = () => { st.cat = cat.value; search(d); };
      box.append(el("div", { class: "lib-search" }, q, ch, cat));

      // gauche : resultats (ou, sans recherche, des points de depart)
      const left = el("div", { class: "lib-col" }), res = el("div", { class: "lib-results", role: "listbox", "aria-label": "Modèles trouvés" });
      if (st.res) {
        left.append(el("span", { class: "hint" }, !st.res.total ? "Aucun modèle. Essaie un autre mot, retire un filtre, ou pars de zéro."
          : st.res.total > st.res.results.length ? `${st.res.total} modèles : les ${st.res.results.length} premiers. Précise la recherche.` : plural(st.res.total, "modèle", "modèles")));
        st.res.results.forEach((f, i) => res.append(el("button", { type: "button", role: "option", class: "lib-item" + (i === (st.sel || 0) ? " hi" : ""), "aria-selected": String(!!st.fix && st.fix.key === f.key), onclick: () => { st.sel = i; pickFix(d, f); } },
          el("span", { class: "nm" }, f.name), el("span", { class: "mk" }, [f.maker, ...f.categories].join(" · ")), el("span", { class: "ct" }, libCounts(f)))));
      } else {
        left.append(el("span", { class: "hint" }, "646 projecteurs, sur ce PC : pas besoin d'Internet. Tape une marque ou un modèle, ou pars d'un type :"));
        const starts = el("div", { class: "lib-starts" });
        for (const c of (st.cats || []).slice(0, 8)) starts.append(el("button", { class: "chipbtn", type: "button", onclick: () => { st.cat = c.id; search(d); } }, `${c.name} · ${c.count}`));
        left.append(starts);
      }
      if (st.res) left.append(res);

      // droite : le modele choisi, chaque mode avec ses canaux (on voit tout avant de choisir)
      const right = el("div", { class: "lib-col lib-detail" });
      if (st.err) right.append(el("span", { class: "warn" }, st.err));
      else if (st.fix) {
        right.append(el("div", { class: "lib-title" }, el("b", {}, st.fix.name), el("span", { class: "hint" }, [st.fix.maker, ...st.fix.categories].join(" · "))),
          el("span", { class: "hint" }, st.fix.modes.length > 1 ? "Choisis le mode réglé sur le projecteur (son nombre de canaux) :" : "Un seul mode :"));
        const modes = el("div", { class: "lib-modes", role: "radiogroup", "aria-label": "Mode" });
        st.fix.modes.forEach((mo, i) => {
          const ok = pilotable(mo), n = chList(mo.layout).length;
          modes.append(el("button", { type: "button", role: "radio", class: "lib-mode" + (ok ? "" : " none"), "aria-checked": String(st.mode === i), onclick: () => { st.mode = i; d.redraw(); } },
            el("span", { class: "mh" }, el("b", {}, mo.name), el("span", { class: "hint" }, ok ? plural(n, "canal", "canaux") : "rien de pilotable")),
            n <= 24 ? libChannels(mo) : el("span", { class: "code" }, chCode(mo.layout).slice(0, 60) + "…")));
        });
        right.append(modes);
        const mo = st.fix.modes[st.mode];
        if (mo && pilotable(mo)) {
          const lay = chList(mo.layout);
          if (lay.length > 1 && lay.every(t => t === "D"))   // bloc gradateur : chaque voie est un projecteur a part
            right.append(el("p", { class: "note" }, `Gradateur ${lay.length} voies : chaque voie allume une lampe différente. Choisis plutôt le mode 1 canal (s'il existe) ou crée un modèle « 1 canal : D », puis ajoute un projecteur par voie.`));
          nb = lay; nname = libLabel(st.fix) + (st.fix.modes.length > 1 ? " · " + mo.name : ""); nsource = { ofl: st.fix.key, mode: mo.name };
        }
      } else right.append(el("div", { class: "empty-note" }, "Choisis un modèle à gauche : ses modes et leurs canaux s'affichent ici."));
      box.append(el("div", { class: "two lib-two" }, left, right));
      // la fenetre se redessine a chaque resultat : la saisie garde le focus et le curseur
      if (!st.focused || st.qFocus) { st.focused = true; q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      const hi = res.querySelector(".hi"); if (hi) hi.scrollIntoView({ block: "nearest" });
    } else if (st.tab === "zero") {
      // a la main : les canaux dans l'ordre du projecteur (canal 1, 2...), chacun nomme en clair
      const nm = el("input", { type: "text", placeholder: "Ex. PAR LED de la salle", "aria-label": "Nom du modèle" }); nm.value = st.zName; nm.oninput = () => { st.zName = nm.value; };
      box.append(el("label", { class: "lbl" }, "Nom du modèle", nm));
      const presets = el("div", { class: "zpresets" }, el("span", { class: "hint" }, "Départs courants :"));
      for (const [label, lay] of [["Gradateur (1)", "D"], ["RVB (3)", "R,G,B"], ["Dimmer + RVB (4)", "D,R,G,B"], ["RVB + Blanc (4)", "R,G,B,W"], ["Dimmer + RVB + strobe (5)", "D,R,G,B,0"], ["RVB + Blanc + Ambre + UV (6)", "R,G,B,W,A,U"]])
        presets.append(el("button", { class: "chipbtn", type: "button", onclick: () => { st.zList = chList(lay); d.redraw(); } }, label));
      box.append(presets);
      box.append(el("span", { class: "hint" }, "Les canaux dans l'ordre de la notice du projecteur (canal 1, puis 2…). Tu pourras les modifier ensuite dans Modèles."));
      box.append(el("div", { class: "md-card flat" }, channelEditor(st.zUi, st.zList, a => { st.zList = a; }, () => d.redraw())));
      nb = st.zList; nname = st.zName.trim() || "Nouveau modèle";
    } else {
      const pick = el("div", { class: "pick" });
      for (const x of draft.models) pick.append(el("button", { type: "button", "aria-pressed": String(st.copy === x.id), onclick: () => { st.copy = x.id; d.redraw(); } }, el("span", { class: "grow" }, x.name), el("span", { class: "code" }, chCode(x.layout))));
      box.append(el("span", { class: "hint" }, "La copie est indépendante de l'original."), pick);
      const src = draft.models.find(x => x.id === st.copy); if (src) { nb = chList(src.layout); nname = "Copie de " + src.name; nsource = src.source || null; }
    }
    const okc = nb.some(t => t !== "0");
    const why = st.tab === "ofl" ? (st.fix ? "Ce mode n'a aucun canal que Damogran sait piloter : choisis-en un autre." : "Choisis un modèle et son mode.")
      : st.tab === "zero" ? "Ajoute au moins un canal que Damogran pilote (pas seulement « Vide »)." : "Choisis le modèle à copier.";
    box.append(el("div", { class: "row lib-foot" }, el("span", { class: "grow hint" }, okc ? `Créera « ${nname} » : ${nb.map(chInit).join(" ")}` : why),
      el("button", { class: "btn", type: "button", onclick: () => d.close() }, "Annuler"),
      el("button", { class: "btn primary", type: "button", "aria-disabled": String(!okc), style: okc ? null : "opacity:.4", onclick: () => {
        if (!okc) return;
        const m = { id: newId("m"), name: nname.slice(0, 80), layout: nb.join(",") }; if (nsource) m.source = Object.assign({}, nsource);
        draft.models.push(m); d.close();
        if (opts.onCreate) opts.onCreate(m); else { modelSel = m.id; showPane("models"); renderModels(); }
      } }, opts.onCreate ? "Créer et choisir" : "Créer")));
    d.onclose = () => clearTimeout(qt);
  });
  // les types arrivent apres le premier affichage : on redessine pour montrer les raccourcis
  libGet("/api/ofl?categories=1").then(r => { st.cats = r.categories; if (dlg.dlg.isConnected) dlg.redraw(); }).catch(() => { });
}
