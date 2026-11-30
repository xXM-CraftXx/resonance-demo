/* ================= GEMEINSAMER ZUSTAND ================= */
/* Wird von mehreren Dateien gelesen. Ändern nur über die set-Funktionen. */
/* Live-Vorschau im Map-Editor (editor.html → iframe index.html?editorPreview=1): nur das Spiel, gesteuert von der Timeline.
   Kein Hauptmenü, kein Pausenmenü, keine Ergebnisse, keine Eingaben. */
export const EDITOR_PREVIEW = window.parent !== window && new URLSearchParams(location.search).has("editorPreview");
/* Dev-Modus: Werkzeuge, die noch nicht für Spieler gedacht sind (z. B. «MAP EDITOR» im Hauptmenü).
   An: lokal (localhost, 127.0.0.1, Five Server) oder einmal mit ?dev in der URL – das merkt sich der Browser. Aus: ?dev=0 */
export const DEV = (() => {
  const param = new URLSearchParams(location.search).get("dev");
  try {
    if (param === "0") localStorage.removeItem("resonance.dev");
    else if (param !== null) localStorage.setItem("resonance.dev", "1");
    if (param !== "0" && localStorage.getItem("resonance.dev") === "1") return true;
  } catch { /* privat-Modus: nur die URL zählt */ }
  if (param === "0") return false;
  return param !== null || ["localhost", "127.0.0.1", "[::1]", ""].includes(location.hostname);
})();
export let frameNo = 0;                              // zählt die gezeichneten Bilder (main.js)
export const nextFrame = () => { frameNo++; };
export let state = "menu", run = null, message = "", endedAt = 0;
export const setState = v => { state = v; };
export let view = null;                                 // offene Zusatz-Ansicht: "settings", "calibrate" oder "keys"
export const setView = v => { view = v; };
export const setRun = v => { run = v; };
export const setMessage = v => { message = v; };
export const setEndedAt = v => { endedAt = v; };
export const buttons = [];                              // Klickflächen des aktuellen Bildes
export const effects = { popup: null, shake: 0, flash: { v: 0, c: "#fff" }, kick: 0, marks: [], coins: [], spores: [], banner: null, bump: 0, rings: [] };
export const held = { D: false, F: false, J: false, K: false, X: false };
export const react = { L: 0, R: 0, X: 0 };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ease = (cur, goal, dt, speed) => cur + (goal - cur) * (1 - Math.exp(-dt * speed));
