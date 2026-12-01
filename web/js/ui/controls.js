// Controles reutilisables
// Onglets : items = [[cle, libelle], ...] ; onPick(cle) est appele au clic
function tabsBar(label, items, current, onPick) {
  const bar = el("div", { class: "tabs", role: "group", "aria-label": label });
  for (const [k, text] of items) bar.append(el("button", { type: "button", "aria-pressed": String(current === k), onclick: () => onPick(k) }, text));
  return bar;
}
