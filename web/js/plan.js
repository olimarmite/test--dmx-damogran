// Plan de scene : les spots places comme dans la salle. Leur place se regle dans Reglages > Projecteurs.
function planPos(fx, i, n) {
  // `pos` : fraction de la scene (0 a 1). Un spot jamais place est range sur une ligne devant la scene.
  if (Array.isArray(fx.pos)) return fx.pos;
  return [(i + 0.5) / Math.max(n, 1), 0.88];
}
function buildPlan() {
  const g = $("grid");
  for (const s of g.querySelectorAll(".spot")) s.remove();
  config.fixtures.forEach((fx, i) => {
    const b = el("button", { class: "spot", type: "button", "data-id": fx.id, "aria-pressed": "false" },
      el("span", { class: "disc" }, el("span", { class: "n" }, String(i + 1)), el("span", { class: "ck", html: CHECK })), el("span", { class: "lb" }, fx.name));
    b.onclick = () => toggleSel(fx.id);
    g.append(b);
  });
  for (const id of [...selected]) if (!fxById(id)) selected.delete(id);
}
function renderPlan() {
  const n = config.fixtures.length;
  config.fixtures.forEach((fx, i) => {
    const b = $("grid").querySelector(`.spot[data-id="${fx.id}"]`); if (!b) return;
    const [x, y] = planPos(fx, i, n), st = shown(fx, i), k = level(st), on = selected.has(fx.id);
    b.style.left = (x * 100) + "%"; b.style.top = (y * 100) + "%";
    const disc = b.querySelector(".disc");
    disc.classList.toggle("off", k <= 0.004);
    disc.style.background = k > 0.004 ? swatchBg(st, k) : "";
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", `${fx.name} : ${k > 0.004 ? colorName(st) + ", " + Math.round(k * 100) + " %" : "éteint"}. ${on ? "Coché" : "Pas coché"}`);
  });
}
