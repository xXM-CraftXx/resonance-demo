/* ================= BÜHNE: Canvas, Grösse, Vollbild, Schrift ================= */
import { CFG } from "./config.js";
import { createWorld } from "./world.js";

export const W = 320, H = 180;
export const stage = document.getElementById("stage"), cv = document.getElementById("game");
export const g = cv.getContext("2d");
export const world = createWorld(document.getElementById("world"), document.getElementById("fx"), CFG.fxRender);
/* Breite Bildschirme (Handy, breite Fenster): die Höhe bleibt 180, links und rechts kommt Rand dazu (MARGIN, in Spiel-Einheiten).
   Alles bis 320 breit bleibt, wie es ist; Hintergründe und die Welt füllen den Rand, Anzeigen am Rand rücken nach aussen. */
export const MAX_W = 400;                                // breiter wird das Bild nie (sonst fällt der Aufbau auseinander)
export let MARGIN = 0, SCALE = 1;                        // SCALE = Pixel pro Spiel-Einheit
export const LEFT = () => -MARGIN, RIGHT = () => W + MARGIN, FULL_W = () => W + 2 * MARGIN;
export function resize() {
  const dpr = window.devicePixelRatio || 1;
  let s = Math.min(innerWidth / W, innerHeight / H), fw = W;
  if (innerWidth / innerHeight > W / H) { s = innerHeight / H; fw = Math.min(MAX_W, innerWidth / s); }
  MARGIN = (fw - W) / 2;
  const w = Math.floor(fw * s), h = Math.floor(H * s);
  stage.style.width = w + "px"; stage.style.height = h + "px";
  stage.style.setProperty("--u", h / H + "px");          // eine Spiel-Einheit in Pixeln (für die HTML-Menüs)
  stage.style.setProperty("--m", String(MARGIN));        // Rand links (Spiel-Einheiten) bei breiten Bildschirmen
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); SCALE = cv.height / H;
  const k = Math.min(1, CFG.maxHeight / cv.height);
  world.setMargin(MARGIN / W);
  world.resize(Math.round(cv.width * k), Math.round(cv.height * k));
}
export const baseTransform = () => g.setTransform(SCALE, 0, 0, SCALE, MARGIN * SCALE, 0);   // Spiel-Einheiten -> Pixel
addEventListener("resize", resize); resize();
export function fullscreen() {
  if (!document.fullscreenElement && document.documentElement.requestFullscreen)
    document.documentElement.requestFullscreen({ navigationUI: "hide" })
      .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape").catch(() => {}))   // Handy: quer festhalten
      .catch(() => {});
}
/* Vollbild möglich? (iPhone-Safari kann es nicht; als App vom Home-Bildschirm ist man schon im Vollbild) */
export const canFullscreen = () => !!document.documentElement.requestFullscreen;
export const asApp = () => matchMedia("(display-mode: fullscreen)").matches || matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export function toggleFullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else fullscreen(); }
/* Schrift für alles im Spiel (css/style.css lädt sie). Hier wechseln, dann ändert sie sich überall. */
export const FONT = '"Exo 2", sans-serif';
export const TITLE_FONT = "Jura, sans-serif";            // nur für den grossen Titel
export const font = (px, weight = 700, family = FONT) => weight + " " + px + "px " + family;   // 700 = normal, 900 = fett
/* Text: immer in GROSSBUCHSTABEN (ausser asWritten). Gleicher Text, gleiche Grösse: nur einmal vermessen */
const runCache = new Map();
export const TRACK = 0.1;                                // Sperrung: Abstand zwischen den Buchstaben (Anteil der Schriftgrösse)
function run(str, size, opt) {
  const track = opt.track ?? (opt.asWritten ? 0 : TRACK);
  const key = size + "|" + (opt.bold ? 1 : 0) + (opt.asWritten ? 1 : 0) + (opt.title ? 1 : 0) + track + "|" + str;
  const hit = runCache.get(key);
  if (hit) return hit;
  if (runCache.size > 800) runCache.clear();
  const s = opt.asWritten ? str : str.toUpperCase(), f = opt.title ? font(size, 700, TITLE_FONT) : font(size, opt.bold ? 900 : 700);
  const ls = size * track; g.font = f; g.letterSpacing = ls + "px"; const m = g.measureText(s); g.letterSpacing = "0px"; const cap = g.measureText("H").actualBoundingBoxAscent;   // cap = Höhe der Grossbuchstaben
  /* mid = so weit liegt die Grundlinie unter der Mitte. Wörter: Mitte der Grossbuchstaben (Umlaute, Unterlängen zählen nicht).
     Reine Zeichen wie - + < >: Mitte des Zeichens selbst, sonst sitzt «-» zu tief */
  const symbol = !/[\p{L}\p{N}]/u.test(s), mid = symbol ? (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 : cap / 2;
  const out = { s, font: f, w: m.width - (s.length ? ls : 0), cap, mid, ls: ls + "px" };   // ohne Abstand nach dem letzten Buchstaben
  runCache.set(key, out); return out;
}
/* opt: { track: 0.2 } = eigene Sperrung,
        { bold: true } = Black-Schnitt, { title: true } = Titelschrift Jura, { asWritten: true } = Gross/Klein wie geschrieben (Sprechblase),
        { glow: true } = weiches Leuchten statt dunklem Rand */
export function text(str, x, y, sc = 1, align = "center", max, color = "#fff", opt = {}) {   // max: längere Texte werden schmaler
  const size = sc === 1 ? 8 : 7.5 * sc, p = run(String(str), size, opt);
  const k = max && p.w > max ? max / p.w : 1;
  const x0 = align === "center" ? x - p.w * k / 2 : align === "right" ? x - p.w * k : x;
  g.save();
  g.translate(x0, y + 5 * sc); g.scale(k, 1);
  g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = color; g.font = p.font; g.letterSpacing = p.ls;
  if (opt.glow) { g.shadowColor = "rgba(190,220,255,.75)"; g.shadowBlur = 14; }
  else if (!opt.flat) { g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = 3; }   // dunkler Rand für Lesbarkeit, kein Leuchten
  g.fillText(p.s, 0, 0);
  g.restore();
}
/* Text senkrecht mittig: die Grossbuchstaben stehen genau in der Mitte um cy (für Kästen, Zeilen, Tasten) */
export const capHeight = (sc = 1, opt = {}) => run("H", sc === 1 ? 8 : 7.5 * sc, opt).cap;
export function textMid(str, x, cy, sc = 1, align = "center", max, color = "#fff", opt = {}) {
  text(str, x, cy + run(String(str), sc === 1 ? 8 : 7.5 * sc, opt).mid - 5 * sc, sc, align, max, color, opt);
}
export function measure(str, sc = 1, opt = {}) {         // Breite eines Textes, genau wie text() ihn zeichnet
  return run(String(str), sc === 1 ? 8 : 7.5 * sc, opt).w;
}
/* Ausgestanzt: draw() zeichnet in ein Zwischenbild; was mit «destination-out» gezeichnet wird, ist danach durchsichtig.
   So wird z. B. der Text in einem weissen Kasten zum Loch, durch das man den Hintergrund sieht. */
const holeCanvas = document.createElement("canvas"), hole = holeCanvas.getContext("2d");
export function cutout(x, y, w, h, draw) {
  if (holeCanvas.width !== cv.width || holeCanvas.height !== cv.height) { holeCanvas.width = cv.width; holeCanvas.height = cv.height; }
  const sx = SCALE, sy = SCALE, ox = MARGIN * SCALE;
  const px = Math.max(0, Math.floor(x * sx + ox) - 2), py = Math.max(0, Math.floor(y * sy) - 2), pw = Math.ceil(w * sx) + 4, ph = Math.ceil(h * sy) + 4;
  hole.setTransform(1, 0, 0, 1, 0, 0); hole.clearRect(px, py, pw, ph);
  hole.setTransform(sx, 0, 0, sy, ox, 0);
  draw(hole);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(holeCanvas, px, py, pw, ph, px, py, pw, ph); g.restore();
}
/* Text mit beliebigem Zeichenkontext (für cutout), senkrecht mittig um cy wie textMid */
export function textOn(c, str, x, cy, sc = 1, align = "left", opt = {}) {
  const p = run(String(str), sc === 1 ? 8 : 7.5 * sc, opt);
  const x0 = align === "center" ? x - p.w / 2 : align === "right" ? x - p.w : x;
  c.font = p.font; c.letterSpacing = p.ls; c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillText(p.s, x0, cy + p.mid); c.letterSpacing = "0px";
}
export function box(x, y, w, h, fill, line) {
  g.fillStyle = fill; g.fillRect(x, y, w, h);
  if (line) { g.strokeStyle = line; g.lineWidth = 0.8; g.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8); }
}
