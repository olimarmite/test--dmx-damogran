// Petits outils de page : acces par id, creation d'elements, preferences de ce navigateur.
const CHECK = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M2.5 7.5l3 3 6-7"/></svg>';
const $ = id => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const narrow = matchMedia("(max-width: 760px)");   // telephone
function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith("on")) e[k] = v; else if (k === "html") e.innerHTML = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids) if (k != null && k !== false) e.append(k);
  return e;
}
const pref = (k, d) => { try { const v = localStorage.getItem("damogran." + k); return v === null ? d : v === "1"; } catch (e) { return d; } };
const setPref = (k, v) => { try { localStorage.setItem("damogran." + k, v ? "1" : "0"); } catch (e) { } };
