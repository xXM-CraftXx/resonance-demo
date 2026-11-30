/* ================= GEMEINSAMER ZUSTAND ================= */
/* Wird von mehreren Dateien gelesen. Ändern nur über die set-Funktionen. */
/* Live-Vorschau im Map-Editor (editor.html → iframe index.html?editorPreview=1): nur das Spiel, gesteuert von der Timeline.
   Kein Hauptmenü, kein Pausenmenü, keine Ergebnisse, keine Eingaben. */
export const EDITOR_PREVIEW = window.parent !== window && new URLSearchParams(location.search).has("editorPreview");
/* Dev-Modus: Werkzeuge, die noch nicht für Spieler gedacht sind («EIGENE SONGS», «MAP EDITOR» im Hauptmenü).
   Nur an, wenn die Adresse ?dev enthält (z. B. index.html?dev) – auch lokal nicht automatisch. */
export const DEV = new URLSearchParams(location.search).has("dev");
try { localStorage.removeItem("resonance.dev"); } catch { /* alter gemerkter Dev-Modus (bis 0.9.0) wird nicht mehr benutzt */ }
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
