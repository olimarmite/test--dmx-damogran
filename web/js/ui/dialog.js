// Fenetres modales communes (projecteurs, modeles, groupes)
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
