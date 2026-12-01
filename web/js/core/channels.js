// Les canaux d'un projecteur : une seule table. La lettre (tok) est celle de la description d'un modele (« D,R,G,B,L,0 »),
// key la valeur de l'etat reglable a la main, color le repere des faders, optional : le canal n'existe que si le modele le contient.
const CHANNEL_TYPES = [
  { tok: "D", name: "Dimmer" },
  { tok: "R", name: "Rouge", key: "r", color: "#ff3b30", short: "R" },
  { tok: "G", name: "Vert", key: "g", color: "#34d058", short: "V" },
  { tok: "B", name: "Bleu", key: "b", color: "#3b6bff", short: "B" },
  { tok: "L", name: "Lime", key: "l", color: "#c6dd3c", short: "L", optional: true },
  { tok: "W", name: "Blanc", key: "w", color: "#e8e2d6", short: "W", optional: true },
  { tok: "A", name: "Ambre", key: "a", color: "#ffa31a", short: "A", optional: true },
  { tok: "U", name: "UV", key: "u", color: "#9b6bff", short: "UV", optional: true },
  { tok: "0", name: "Vide" },
];
const CH_TYPES = CHANNEL_TYPES.map(c => [c.tok, c.name]);   // liste de choix : [lettre, nom]
// canaux reglables a la main : [cle d'etat, nom, couleur, lettre a avoir dans le modele (aucune = toujours)]
const CHANNELS = CHANNEL_TYPES.filter(c => c.key).map(c => [c.key, c.name, c.color, c.optional ? c.tok : undefined]);
const SHORT = Object.fromEntries(CHANNEL_TYPES.filter(c => c.key).map(c => [c.key, c.short]));
const chName = t => (CHANNEL_TYPES.find(c => c.tok === t) || { name: /^\d+$/.test(t) ? "Fixe " + t : t }).name;
const chInit = t => t === "0" ? "–" : t;
const chList = layout => String(layout || "").toUpperCase().split(/[,; ]+/).filter(Boolean).map(t => t === "-" ? "0" : t);
const chCode = layout => chList(layout).map(chInit).join(" ");
const chKey = layout => chList(layout).join(",");
const layoutOf = fx => chList(fx.layout);
