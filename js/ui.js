/* ================= UI-BAUSTEINE: der Look aller Menüs (Resonance) =================
   Ruhig und minimal: ein gesperrter Titel mittig, darunter eine kurze Liste. Links die Bezeichnung,
   rechts der Wert (Zahl, Regler ◂ ▬▬ ▸ oder Auswahl ◂ AN ▸). Die gewählte Zeile ist ein weisser Balken,
   aus dem die Bezeichnung ausgestanzt ist. Unten mittig die Tasten, oben rechts die Version.
   Hier ändern, dann ändern sich alle Menüs. */
import { FULL_W, H, LEFT, RIGHT, W, box, cutout, g, measure, text, textMid, textOn } from "./stage.js";
import { buttons } from "./state.js";
import { uiClick } from "./klick.js";
import { TOUCH } from "./keys.js";

/* Farben: kommen aus css/style.css (:root, --ink usw.), damit HTML- und gezeichnete Menüs gleich aussehen */
const css = (name, fallback) => (getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback);
export const UI = {
  ink: "#f2f5fb",                        // Text: weiss
  muted: "rgba(226,234,250,.55)",        // Hinweise, Werte
  line: "rgba(200,218,255,.32)",         // dünne Linien
  strong: "rgba(225,235,255,.8)",
  accent: "#ffffff",                     // Auswahl: reines Weiss
  dark: "#0c1530",                       // Schrift und Regler auf dem weissen Auswahl-Balken
  fill: "rgba(70,100,160,.18)",          // (Ergebnis) transparente blaue Fläche
  fillOn: "rgba(90,125,190,.32)",
  dim: "rgba(6,10,20,.78)"
};
for (const k of ["ink", "muted", "line", "strong", "accent", "dark"]) UI[k] = css("--" + k, UI[k]);
/* Grössen in Spiel-Einheiten (320 x 180) */
export const MENU = TOUCH ? { size: 1.05, rowH: 18, pad: 4, boxH: 14, title: 1.35, track: 0.14 }   // Handy: grosse Zeilen zum Antippen
                         : { size: 0.7, rowH: 11, pad: 2.4, boxH: 8.4, title: 1.15, track: 0.16 };
export const pointer = { x: -1, y: -1, moved: false };   // Mausposition in Bildkoordinaten (input.js)
const inside = (x, y, w, h) => pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h;
const LABEL = { track: MENU.track };

/* Hintergrund der Untermenüs: dunkles Nachtblau, in der Mitte etwas heller (alpha: wie viel vom Spiel noch durchscheint) */
let shadeCache = null;
export function backdrop(alpha = 1) {
  if (!shadeCache) {
    shadeCache = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.62);
    shadeCache.addColorStop(0, "rgb(18,32,64)"); shadeCache.addColorStop(0.6, "rgb(12,22,46)"); shadeCache.addColorStop(1, "rgb(5,9,20)");
  }
  g.globalAlpha = alpha; g.fillStyle = shadeCache; g.fillRect(LEFT(), 0, FULL_W(), H); g.globalAlpha = 1;
}
export function frame(x, y, w, h, color = UI.line) {     // dünner Rahmen
  g.strokeStyle = color; g.lineWidth = 0.6; g.strokeRect(x + 0.3, y + 0.3, w - 0.6, h - 0.6);
}
export function mark(x, y, color = UI.accent) {          // Erkennungszeichen: kleiner schräger Strich
  g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x + 3, y); g.lineTo(x + 5, y); g.lineTo(x + 2, y + 4); g.closePath();
  g.fillStyle = color; g.fill();
}
export function diamond(x, y, size, color) {             // kleine Raute (Rekord, Synchronisator)
  g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = color; g.fillRect(-size / 2, -size / 2, size, size); g.restore();
}
/* Weisser Kasten, die Schrift ist ausgestanzt (man sieht den Hintergrund durch). Gibt die Breite zurück.
   opt: w = feste Breite, h, pad, r = Rundung, align = "left" | "center" */
export function solidLabel(label, x, y, size = MENU.size, opt = {}) {
  const pad = opt.pad ?? MENU.pad, h = opt.h ?? MENU.boxH;
  const w = opt.w ?? Math.max(opt.minW || 0, measure(label, size, opt) + pad * 2);
  cutout(x, y, w, h, c => {
    c.fillStyle = "#fff"; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, opt.r || 0) : c.rect(x, y, w, h); c.fill();
    c.globalCompositeOperation = "destination-out";
    if (opt.align === "left") textOn(c, label, x + pad, y + h / 2, size, "left", opt);
    else textOn(c, label, x + w / 2, y + h / 2, size, "center", opt);
    c.globalCompositeOperation = "source-over";
  });
  return w;
}
/* Titel eines Menüs: gross, gesperrt, mittig */
export function title(label, y, x = W / 2) { text(label, x, y, MENU.title, "center", undefined, UI.ink, { track: 0.24 }); }
export function caption(label, y, x = W / 2, align = "center") { text(label, x, y, 0.6, align, undefined, UI.muted, LABEL); }
/* Taste als weisse Kappe mit ausgestanzter Beschriftung. Tastatur = abgerundetes Rechteck, Controller = rund */
const CAP = { h: 5.2, size: 0.28 };                      // Tasten-Kappe: Höhe und Schriftgrösse
export const hints = { controller: false };              // true = Controller: runde Knöpfe; Tastatur: abgerundete Rechtecke
export const capWidth = label => Math.max(CAP.h, measure(padLabel(label), CAP.size, { bold: true }) + 2.8);
/* Controller: Tastenhinweise heissen nach seinen Knöpfen (A bestätigen, B zurück, Y nochmal, X Menü; eigene Songs: Y löscht) */
const PAD_KEYS = { ENTER: "A", ESC: "B", R: "Y", M: "X", ENTF: "Y" };
export const padLabel = label => hints.controller ? PAD_KEYS[label] ?? label : label;
export function keyCap(label, x, y, align = "left") {
  const w = capWidth(label), bx = align === "right" ? x - w : x;
  solidLabel(padLabel(label), bx, y, CAP.size, { bold: true, pad: 1.4, h: CAP.h, w, r: hints.controller ? CAP.h / 2 : 1.1 });   // Controller: runde Knöpfe
  return w;
}
export const keyHint = (label, x, y, align = "right") => keyCap(label, x, y - 1.2, align);   // alter Name, gleiche Kappe
/* Fusszeile: Tasten mit Bedeutung, mittig unten. hints = [["ESC", "ZURÜCK", action], ["ENTER", "AUSWÄHLEN", action]] */
export function footer(hints, y = 164) {
  if (TOUCH) return touchFooter(hints, y);
  const gap = 10, size = 0.5, parts = hints.map(([key, label]) => {
    const kw = capWidth(key);
    return { kw, w: kw + 3 + measure(label, size, LABEL) };
  });
  let x = W / 2 - (parts.reduce((s, p) => s + p.w, 0) + gap * (hints.length - 1)) / 2;
  hints.forEach(([key, label, action], i) => {
    keyCap(key, x, y); textMid(label, x + parts[i].kw + 3, y + CAP.h / 2, size, "left", undefined, UI.ink, LABEL);
    if (action) buttons.push({ x: x - 2, y: y - 2, w: parts[i].w + 4, h: CAP.h + 4, action });
    x += parts[i].w + gap;
  });
}
/* Handy: statt Tastenhinweisen echte Knöpfe zum Antippen (nur Hinweise mit Aktion) */
function touchFooter(hints, y) {
  const list = hints.filter(h => h[2]), size = 0.8, h = 17, pad = 10, gap = 8;
  const widths = list.map(([, label]) => measure(label, size, LABEL) + pad * 2);
  let x = W / 2 - (widths.reduce((s, w) => s + w, 0) + gap * (list.length - 1)) / 2;
  const top = y - 7;
  list.forEach(([, label, action], i) => {
    const w = widths[i];
    g.fillStyle = "rgba(255,255,255,.08)"; g.beginPath(); g.roundRect ? g.roundRect(x, top, w, h, 2) : g.rect(x, top, w, h); g.fill();
    g.strokeStyle = UI.strong; g.lineWidth = 0.6; g.stroke();
    textMid(label, x + w / 2, top + h / 2, size, "center", undefined, UI.ink, LABEL);
    buttons.push({ x: x - 2, y: top - 3, w: w + 4, h: h + 6, action });
    x += w + gap;
  });
}
export const version = label => text(label, RIGHT() - 4, 3, 0.4, "right", undefined, "rgba(226,234,250,.5)");

/* ---------- Steuerungen rechts in einer Zeile ----------
   xr = rechter Rand, cy = Mitte der Zeile, col = Farbe (weiss, auf dem Auswahl-Balken dunkel) */
const BAR = 46, ARROW = 5;                               // Länge des Reglers, Platz für einen Pfeil
export function arrow(xc, cy, dir, col) {
  const k = TOUCH ? 1.9 : 1;                              // Handy: grössere Pfeile
  g.beginPath(); g.moveTo(xc + dir * 0.9 * k, cy); g.lineTo(xc - dir * 0.7 * k, cy - 1.3 * k); g.lineTo(xc - dir * 0.7 * k, cy + 1.3 * k); g.closePath(); g.fillStyle = col; g.fill();
}
function sliderRow(item, xr, cy, col, on) {              // 80 %  ◂ ▬▬▬▬▬▬▭▭ ▸
  const s = item.slider, v = Math.max(0, Math.min(100, s.value)), x1 = xr - ARROW, x0 = x1 - BAR;
  arrow(xr - 1, cy, 1, col); arrow(x0 - ARROW + 1, cy, -1, col);
  if (on) { g.strokeStyle = col; g.lineWidth = 0.5; g.strokeRect(x0 + 0.25, cy - 1.25, BAR - 0.5, 2.5); }
  else { g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(x0, cy - 1.1, BAR, 2.2); }
  g.fillStyle = col; g.fillRect(x0, cy - 1.1, BAR * v / 100, 2.2);
  textMid(s.label ?? v + " %", x0 - ARROW - 4, cy, MENU.size, "right", undefined, col, { ...LABEL, flat: on });
  const hit = TOUCH ? 14 : ARROW + 1, hh = TOUCH ? MENU.rowH : 8;              // Handy: grössere Tippflächen für die Pfeile
  buttons.push({ x: x0 - hit, y: cy - hh / 2, w: hit, h: hh, action: () => s.set(v - 10) },
               { x: x0, y: cy - 4, w: BAR, h: 8, action: () => s.set(Math.ceil((pointer.x - x0) / BAR * 10) * 10) },
               { x: x1, y: cy - hh / 2, w: hit, h: hh, action: () => s.set(v + 10) });
}
function choiceRow(item, xr, cy, col, on) {              // ◂     AN     ▸
  const c = item.choice, x0 = xr - ARROW - BAR;
  arrow(xr - 1, cy, 1, col); arrow(x0 - ARROW + 1, cy, -1, col);
  textMid(c.text, x0 + BAR / 2, cy, MENU.size, "center", BAR - 2, col, { ...LABEL, flat: on });
  const hit = TOUCH ? 16 : ARROW + 6, hh = TOUCH ? MENU.rowH : 8;
  buttons.push({ x: x0 - ARROW - 1, y: cy - hh / 2, w: hit, h: hh, action: () => c.step(-1) }, { x: xr - hit + 1, y: cy - hh / 2, w: hit, h: hh, action: () => c.step(1) });
}
const full = item => !!(item.slider || item.choice || item.value);   // Zeilen mit Wert: Auswahl über die ganze Breite

/* ---------- Menüliste: ein Eintrag ist ausgewählt (Pfeiltasten / Maus), Enter löst ihn aus ----------
   item: { label, action?, value?, slider?: { value, set(v), label? }, choice?: { text, step(dir) }, disabled?, preselect? }
   opt: { w = Breite der Zeilen, rowH, size } */
const chosen = {};                                       // Liste -> ausgewählter Eintrag
let active = null;                                       // die Liste, die gerade auf dem Bildschirm ist
export function menuList(id, items, x, y, opt = {}) {
  const w = opt.w || 120, rowH = opt.rowH || MENU.rowH, size = opt.size || MENU.size;
  if (chosen[id] === undefined || chosen[id] >= items.length) chosen[id] = Math.max(0, items.findIndex(i => i.preselect));
  items.forEach((item, i) => {
    const iy = y + i * rowH, cy = iy + MENU.boxH / 2, xr = x + w - MENU.pad;
    if (pointer.moved && !item.disabled && inside(x, iy, w, rowH) && chosen[id] !== i) { chosen[id] = i; uiClick("move"); }
    const on = chosen[id] === i, col = on ? UI.dark : item.disabled ? UI.muted : UI.ink;
    if (on) solidLabel(item.label, x, iy, size, { ...LABEL, align: "left", w: full(item) ? w : undefined });
    else textMid(item.label, x + MENU.pad, cy, size, "left", w - 4, col, LABEL);
    if (item.slider) sliderRow(item, xr, cy, col, on);
    else if (item.choice) choiceRow(item, xr, cy, col, on);
    else if (item.value) textMid(item.value, xr, cy, size * 0.9, "right", w * 0.55, on ? UI.dark : UI.muted, { ...LABEL, flat: on });
    if (!item.disabled) buttons.push({ x, y: iy, w, h: rowH, action: () => { chosen[id] = i; item.action && item.action(); } });
  });
  active = { id, items };
}
/* Ganze Seite: Titel und Liste, zusammen senkrecht mittig. Gibt die Unterkante zurück. */
export function page(id, label, items, opt = {}) {
  const plain = !items.some(full);                     // nur Bezeichnungen (Übersicht, Pause): schmale, mittige Spalte
  const w = plain ? Math.max(...items.map(i => measure(i.label, opt.size || MENU.size, LABEL))) + MENU.pad * 2 + 6
          : TOUCH ? Math.max(opt.w || 180, 240) : opt.w || 180,   // Handy: breiter, damit Regler und lange Wörter Platz haben
    rowH = opt.rowH || MENU.rowH, total = 18 + items.length * rowH, y = (opt.mid ?? 84) - total / 2;
  title(label, y);
  menuList(id, items, (W - w) / 2, y + 18, { ...opt, w });
  return y + total;
}
export function listKey(code) {                          // Pfeiltasten und Enter für die aktive Liste; true = verarbeitet
  if (!active) return false;
  const n = active.items.length, cur = chosen[active.id] || 0, item = active.items[cur];
  if (code === "ArrowDown" || code === "ArrowUp") {
    let next = cur;
    do next = (next + (code === "ArrowDown" ? 1 : -1) + n) % n; while (active.items[next].disabled && next !== cur);
    if (next !== cur) uiClick("move");
    chosen[active.id] = next; return true;
  }
  if ((code === "ArrowLeft" || code === "ArrowRight") && item) {
    const dir = code === "ArrowLeft" ? -1 : 1;
    if (item.slider) { uiClick("move"); item.slider.set(item.slider.value + dir * 10); return true; }
    if (item.choice) { uiClick("move"); item.choice.step(dir); return true; }
  }
  if (code === "Enter" || code === "NumpadEnter") {
    if (item && !item.disabled) { uiClick("select"); if (item.action) item.action(); else if (item.choice) item.choice.step(1); }
    return true;
  }
  return false;
}
export const clearList = () => { active = null; };      // jedes Bild neu: nur die gezeichnete Liste reagiert
export const select = (id, i) => { chosen[id] = i; };
export const chosenIn = id => chosen[id] || 0;
