/* ================= TASTENBELEGUNG (bleibt im Browser gespeichert) =================
   Im Spiel heissen die fünf Spuren immer D, F, J, K und X (Zerstören).
   Hier steht, welche Taste oder Maustaste zu welcher Spur gehört. */
export const LANES = [["D", "DOPPELTURM AUSSEN LINKS"], ["F", "LINKS"], ["J", "RECHTS"], ["K", "DOPPELTURM AUSSEN RECHTS"], ["X", "ZERSTÖREN"]];
/* Farbe jeder Spur: block = [Grundfarbe, hell, dunkel] für die Klötze, ui = leuchtende Farbe für Anzeigen und Angriffe */
export const LANE_COLORS = {
  D: { block: ["#3f8a4a", "#7cc887", "#1f4a27"], ui: "#7fe08f" },   // grün
  F: { block: ["#35699f", "#6ea3d6", "#1e3d60"], ui: "#6fb6ff" },   // blau
  J: { block: ["#b06f2c", "#e0a35c", "#6a4016"], ui: "#ffb25e" },   // orange
  K: { block: ["#a0427e", "#dc82bb", "#571f44"], ui: "#ff8fd0" },   // pink
  X: { block: ["#a93b3b", "#e07676", "#5e1c1c"], ui: "#ff7777" }    // rot
};
export const laneColor = lane => (LANE_COLORS[lane] || LANE_COLORS.F).ui;
const STORE = "stapeldemo.tasten";
const DEFAULTS = {
  D: { code: "KeyD", name: "D" }, F: { code: "KeyF", name: "F" }, J: { code: "KeyJ", name: "J" },
  K: { code: "KeyK", name: "K" }, X: { code: "Space", name: "LEER" }
};
const RESERVED = /^(Escape|KeyP|KeyM|Enter|NumpadEnter|CapsLock|ContextMenu|F\d+|(Control|Alt|Meta|OS).*)$/;   // Pause, Menü, Browser
const NAMES = { Space: "LEER", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
                ShiftLeft: "SHIFT L", ShiftRight: "SHIFT R", Tab: "TAB", Backspace: "LÖSCH",
                Mouse0: "MAUS L", Mouse1: "MAUS M", Mouse2: "MAUS R", Mouse3: "MAUS 4", Mouse4: "MAUS 5" };
const copy = binds => Object.fromEntries(Object.entries(binds).map(([lane, b]) => [lane, { ...b }]));
function stored() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    const list = LANES.map(([lane]) => saved[lane]);
    if (list.every(b => b && typeof b.code === "string" && typeof b.name === "string") && new Set(list.map(b => b.code)).size === list.length) return saved;
  } catch (e) {}
  return copy(DEFAULTS);
}
let binds = stored();
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(binds)); } catch (e) {} };

/* Handy: Tippen statt Tasten (js/touch.js). Am PC testen mit index.html?touch */
export const TOUCH = (typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches) || new URLSearchParams(location.search).has("touch");
const TOUCH_NAMES = { D: "←←", F: "←", J: "→", K: "→→", X: "MITTE" };   // so heissen die Zonen auf dem Handy
/* Controller: sobald er benutzt wird, heissen die Spuren nach seinen Knöpfen (js/gamepad.js) */
export const PAD = { on: false };
const PAD_NAMES = { D: "LT", F: "LB", J: "RB", K: "RT", X: "A" };
export const keyName = lane => PAD.on ? PAD_NAMES[lane] : TOUCH ? TOUCH_NAMES[lane] : binds[lane].name;   // so steht die Taste im Spiel
export const longName = lane => PAD.on ? keyName(lane) : TOUCH ? (lane === "X" ? "DIE MITTE" : keyName(lane)) : keyName(lane) === "LEER" ? "LEERTASTE" : keyName(lane);
export const laneOf = code => Object.keys(binds).find(lane => binds[lane].code === code);
function nameFor(e) {                                    // e.key kennt das Tastaturlayout (z. B. Z und Y auf der Schweizer Tastatur)
  if (NAMES[e.code]) return NAMES[e.code];
  const char = e.key.length === 1 ? e.key.toUpperCase() : null;
  return char && e.code.startsWith("Numpad") ? "NUM " + char : char;
}
export const mouseKey = e => ({ code: "Mouse" + e.button, key: "" });   // Maustaste wie eine Taste behandeln
/* Gibt null zurück, wenn die Taste nicht erlaubt ist. Ist sie schon vergeben, tauschen die zwei Spuren. */
export function bind(lane, e) {
  const name = nameFor(e);
  if (!name || RESERVED.test(e.code)) return null;
  const other = laneOf(e.code);
  if (other && other !== lane) binds[other] = binds[lane];
  binds[lane] = { code: e.code, name }; keep();
  return { swapped: other && other !== lane ? other : null };
}
export function resetKeys() { binds = copy(DEFAULTS); keep(); }
