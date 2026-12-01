// Petits utilitaires sans rapport avec la page.
const plural = (n, one, many) => n + " " + (n > 1 ? many : one);
const clamp01 = v => Math.max(0, Math.min(1, v));
const newId = prefix => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
