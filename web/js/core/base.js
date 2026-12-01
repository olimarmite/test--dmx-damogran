// Constantes, etat partage et petits utilitaires.
const PRESETS = [
  ["Rouge", 255, 0, 0], ["Orange", 255, 110, 0], ["Jaune", 255, 220, 0], ["Vert", 0, 255, 0], ["Turquoise", 0, 255, 200],
  ["Bleu", 0, 60, 255], ["Violet", 140, 0, 255], ["Magenta", 255, 0, 190],
];
const QUICK_WHITES = [[2700, "Chaud"], [4000, "Neutre"], [6500, "Froid"]];
const KMIN = 2700, KMAX = 6500;
const PREVIEW_LAYOUT = ["R", "G", "B", "L"];   // pour dessiner les blancs des boutons et de la bande
const FX = [["chase", "Chase"], ["party", "C'est la fête"], ["applause", "Applaudissements"]];
const FADES = [[0, "aucune"], [2, "2 s"], [5, "5 s"], [10, "10 s"]];

let config = null, state = null, input = null, selected = new Set(), localIps = [], discovery = null;
let pending = {}, sendTimer = null, lastEdit = 0, lastPackets = -1, lastScene = null;
