/* ================= GEMEINSAMER ZUSTAND ================= */
/* Wird von mehreren Dateien gelesen. Ändern nur über die set-Funktionen. */
export let frameNo = 0;                                  // zählt die gezeichneten Bilder (main.js)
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
