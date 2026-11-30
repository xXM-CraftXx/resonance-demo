/* ================= ERGEBNIS: Auswertung nach dem Level, Schritt für Schritt =================
   Stil wie die Menüs (js/ui.js): weisser Text, wenig Kästchen, Farbe nur mit Bedeutung
   (Verteilungsbalken der Wertungen, Farbe des Rangs, Gold für einen neuen Rekord).
   Aufbau: oben der Levelname, links eine ruhige Werte-Liste (Punkte, Höhe, Kombo, Timing, Treffer),
   rechts der Rang, der zum Schluss als Stempel aufschlägt (mit Impact Frame), darunter Genauigkeit und Abzeichen.
   Enter, Leertaste oder Klick überspringt. Rekorde pro Level bleiben im Browser gespeichert. */
import { AC, boomSound, noise, tone } from "./audio.js";
import { restart, toMenu } from "./game.js";
import { counts, height, holdFloors, isHalf, percent, signedMs, stats } from "./helpers.js";
import { impactFrameAt } from "./impact.js";
import { FULL_W, H, LEFT, W, box, g, measure, text, textMid, world } from "./stage.js";
import { slotCenter } from "./world.js";
import { buttons, clamp, effects, endedAt, run } from "./state.js";
import { UI, backdrop, caption, diamond, footer, title } from "./ui.js";
import { TOUCH } from "./keys.js";

const END = 3.1;                                         // ab hier sind die Knöpfe da (gezählt nach der Kamerafahrt)
const FLY = 2.6;                                         // Kamerafahrt am Turm hinauf, bevor die Auswertung erscheint
const TREELINE = 0.7;                                    // Baumgrenze = 70 % der möglichen Turmhöhe

/* ---------- Rekorde: pro Level die besten Punkte ---------- */
const KEY = id => "stapeldemo.rekord." + id;
export function loadRecord(id) { try { return JSON.parse(localStorage.getItem(KEY(id))); } catch (e) { return null; } }
function saveRecord(id, r) { try { localStorage.setItem(KEY(id), JSON.stringify(r)); } catch (e) {} }
/* Boss-Kern: Belohnung, wenn der Boss besiegt wurde; bleibt gespeichert */
const CORE = id => "stapeldemo.kern." + id;
export function hasCore(id) { try { return localStorage.getItem(CORE(id)) === "1"; } catch (e) { return false; } }

let R = null;                                            // Auswertung des aktuellen Durchgangs
function setup() {
  const c = stats(), id = run.level.id, old = id === undefined ? null : loadRecord(id);
  const possible = run.notes.reduce((sum, n) => n.qte || n.k === "X" ? sum : sum + (n.dur ? holdFloors(n) : isHalf(n) ? 0.5 : 1), 0);
  const record = id !== undefined && !run.dead && run.score > 0 && (!old || run.score > old.score);
  if (record) saveRecord(id, { score: run.score, rank: c.rank, acc: c.acc, height: height() });
  const timed = run.notes.filter(n => n.err !== undefined);
  const core = id !== undefined && run.won === true, newCore = core && !hasCore(id);
  if (newCore) { try { localStorage.setItem(CORE(id), "1"); } catch (e) {} }
  R = { fly: !run.dead && height() >= 1, run, c, old, record, core, newCore, best: bestCombo(), h: height(), possible: Math.max(1, possible), fired: new Set(), skip: false, seed: Math.random() * 100,
        avg: timed.length ? Math.round(timed.reduce((sum, n) => sum + n.err, 0) / timed.length * 1000) : null };
}
const raw = () => (performance.now() - endedAt) / 1000;
const now = () => R.skip ? END + 1 : raw() - (R.fly ? FLY : 0);
const inOut = p => p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
/* Kamerafahrt: 0 bis 1 während der Fahrt, null wenn es keine gibt (für js/camera.js) */
export function flyProgress() {
  if (!R || R.run !== run || !R.fly) return null;
  return R.skip ? 1 : inOut(clamp(raw() / FLY, 0, 1));
}
function drawFly(p) {                                    // Höhe zählt mit, die Baumgrenze erscheint als Linie in der Welt
  const count = Math.round(R.h * p), tf = R.possible * TREELINE;
  const [, ly] = world.project(0, slotCenter(tf) - 0.5, 0, W, H);
  if (ly > 14 && ly < H - 14) {
    const over = count >= tf;
    g.globalAlpha = over ? 0.9 : 0.55; g.fillStyle = over ? "#ffffff" : UI.line;
    for (let x = 6; x < W - 6; x += 5) g.fillRect(x, Math.round(ly), 3, 0.6);
    text("BAUMGRENZE", 8, ly - 6, 0.42, "left", undefined, over ? "#ffffff" : UI.muted, { track: 0.2 }); g.globalAlpha = 1;
  }
  if (count >= tf && !R.fired.has("treeline-pass")) { R.fired.add("treeline-pass"); effects.flash = { v: 0.5, c: "#ffffff" }; tone(AC.currentTime, "triangle", 1046, 0.2, 0.08); tone(AC.currentTime + 0.06, "triangle", 1568, 0.25, 0.08); }
  if (count !== R.lastCount && count % 2 === 0) { R.lastCount = count; tick(500 + Math.min(900, count * 14), 0.025); }
  text("HÖHE", W - 22, 72, 0.5, "right", undefined, UI.muted, { track: 0.2 });
  textMid(String(count), W - 22, 90, 2.2, "right", undefined, UI.ink, { bold: true, track: 0.04 });
  caption(TOUCH ? "TIPPEN = ÜBERSPRINGEN" : "ENTER = ÜBERSPRINGEN", 166);
}
/* Höhenleiste rechts: Boden unten, mögliche Höhe oben, Baumgrenze, Rekord und die eigene Höhe */
function drawGauge(t) {
  const x = 304, y0 = 150, y1 = 50, top = Math.max(R.possible, R.h, R.old && R.old.height || 0), yOf = v => y0 - (y0 - y1) * v / top;
  const a = clamp((t - 0.9) / 0.3, 0, 1); if (a <= 0) return;
  g.globalAlpha = a;
  box(x - 0.3, y1, 0.6, y0 - y1, "rgba(200,218,255,.18)");
  const count = R.h * clamp((t - 1.15) / 1.0, 0, 1), cy = yOf(count);
  box(x - 0.7, cy, 1.4, y0 - cy, UI.ink);                                       // so hoch ist der Turm
  const label = (y, s, col) => text(s, x - 6, y - 2.6, 0.38, "right", undefined, col, { track: 0.18 });
  const ty = yOf(R.possible * TREELINE);
  for (let k = -5; k <= 5; k += 2) box(x + k - 0.5, ty - 0.3, 1, 0.6, UI.strong);
  label(ty, "BAUMGRENZE", count >= R.possible * TREELINE ? UI.ink : UI.muted);
  if (R.old && R.old.height) { const ry = yOf(R.old.height); diamond(x, ry, 2.4, GOLD); label(ry, "REKORD " + R.old.height, GOLD); }
  box(x - 3, cy - 0.3, 6, 0.6, UI.ink);
  if (Math.abs(cy - ty) > 6 && (!R.old || Math.abs(cy - yOf(R.old.height || -99)) > 6)) label(cy, String(Math.round(count)), UI.ink);
  text("MAX", x, y1 - 7, 0.36, "center", undefined, UI.muted, { track: 0.18 });
  g.globalAlpha = 1;
}
export const resultsDone = () => !R || R.run !== run || now() >= END;
export function skipResults() { if (R) R.skip = true; }
function once(name, at, fn) {                            // Ton oder Effekt genau einmal, beim Überspringen still
  if (now() < at || R.fired.has(name)) return;
  R.fired.add(name); if (!R.skip) fn();
}
const tick = (f, vol = 0.05) => tone(AC.currentTime, "square", f, 0.035, vol);

/* Farben: Wertungen und Ränge, auf das Blau der Menüs abgestimmt */
const GRADE = { perfect: "#8fdcff", good: "#c3cfff", ok: "#ffd27a", miss: "#ff8a96" };
export const RANK = { "S+": "#ffd36b", S: "#8fdcff", A: "#c3cfff", B: "#f2f5fb", C: "#9aa3b5", D: "#9aa3b5" };
export const GOLD = "#ffd36b", CORE_COLOR = "#c9a0ff";
const RANK_POS = { x: 232, y: 76, at: 2.46 };            // wo der Rang steht und wann er aufschlägt (auch für den Impact Frame)

export function drawResults() {
  if (!R || R.run !== run) setup();
  if (R.fly && !R.skip && raw() < FLY) return drawFly(inOut(clamp(raw() / FLY, 0, 1)));
  const t = now(), c = R.c, dead = run.dead;
  const ease = (from, dur) => { const p = clamp((t - from) / dur, 0, 1); return 1 - (1 - p) ** 3; };
  if (drawRankImpact(t, c, dead)) return;               // kurzer Impact Frame nur mit dem Rang

  /* 1. Abdunkeln, Titel und Zustand */
  backdrop(0.98 * ease(0, 0.3));
  g.globalAlpha = ease(0.1, 0.3);
  title(run.level.name || "LEVEL", 22);
  caption(dead ? "TURM EINGESTÜRZT" : "GESCHAFFT", 36);
  g.globalAlpha = 1;
  once("band", 0.05, () => noise(AC.currentTime, 0.25, 0.1, 2500));

  /* 2. Werte als ruhige Liste links: Bezeichnung links, Wert rechts */
  const LX = 42, LW = 128, RH = 11, Y0 = 52, mid = y => y + 4.2;
  const over = R.h / R.possible >= TREELINE;
  const timing = R.avg === null ? "–" : Math.abs(R.avg) < 5 ? "GENAU" : signedMs(R.avg);
  const rows = [
    ["PUNKTE", t >= 1.15 ? String(Math.round(run.score * ease(1.15, 0.9))) : "0", UI.ink],
    ["HÖHE", (over ? "ÜBER DER BAUMGRENZE  " : "") + Math.round(R.h * ease(1.15, 1.0)), UI.ink],
    ["BESTE KOMBO", String(R.best), UI.ink],
    ["TIMING", timing, UI.ink]
  ];
  rows.forEach(([label, value, col], i) => {
    const y = Y0 + i * RH, a = ease(0.5 + i * 0.12, 0.3);
    if (a <= 0) return;
    g.globalAlpha = a;
    textMid(label, LX + (1 - a) * 6, mid(y), 0.7, "left", undefined, UI.muted, { track: 0.16 });
    textMid(value, LX + LW, mid(y), label === "PUNKTE" ? 0.95 : 0.7, "right", undefined, col, { track: 0.12 });
    box(LX, y + RH - 1.6, LW, 0.3, "rgba(200,218,255,.14)");
    g.globalAlpha = 1;
    once("row" + i, 0.5 + i * 0.12, () => tick(600 + i * 90));
  });
  for (let k = 0; k < 15; k++) once("score" + k, 1.15 + k * 0.06, () => tick(700 + k * 45, 0.04));
  if (over) once("treeline", 1.9, () => { tone(AC.currentTime, "triangle", 1046, 0.2, 0.1); tone(AC.currentTime + 0.07, "triangle", 1568, 0.25, 0.1); });

  /* 3. Treffer: Zahlen in ihren Farben und eine feine Verteilungslinie */
  const ty = Y0 + rows.length * RH + 3, ta = ease(1.0, 0.3);
  if (ta > 0) {
    g.globalAlpha = ta;
    const parts = [["PERFEKT", c.perfect, GRADE.perfect], ["GUT", c.good, GRADE.good], ["KNAPP", c.ok, GRADE.ok], ["VERPASST", c.miss, GRADE.miss]];
    parts.forEach(([label, value, col], i) => {
      const x = LX + i * LW / 4;
      text(label, x, ty, 0.42, "left", undefined, UI.muted, { track: 0.16 });
      text(String(value), x, ty + 4.5, 0.8, "left", undefined, col);
    });
    let bx = LX; const total = Math.max(1, c.total), grow = ease(1.0, 0.6);
    for (const [, value, col] of parts) { if (!value) continue; const w = value / total * LW * grow; box(bx, ty + 13, Math.max(0, w - 0.6), 1, col); bx += w; }
    g.globalAlpha = 1;
  }

  /* 4. Rang rechts: frei stehend, fett, in der Farbe des Rangs, darunter Genauigkeit und Abzeichen */
  const rx = RANK_POS.x, ry = RANK_POS.y, col = dead ? GRADE.miss : RANK[c.rank] || UI.ink;
  if (t >= 2.2) caption(dead ? "ERGEBNIS" : "RANG", 52, rx);
  const st = clamp((t - 2.3) / 0.16, 0, 1);
  if (st > 0) {
    g.globalAlpha = st;
    const label = dead ? "K.O." : c.rank, size = rankSize(label, dead);
    g.save(); g.translate(rx, ry); g.scale(1 + (1 - st) * 2.2, 1 + (1 - st) * 2.2);
    textMid(label, 0, 0, size, "center", undefined, col, { bold: true, track: 0.02 });
    g.restore(); g.globalAlpha = 1;
  }
  once("stamp", RANK_POS.at, () => {
    effects.shake = 1.2; effects.flash = { v: 0.6, c: col }; boomSound(0.5); noise(AC.currentTime, 0.3, 0.15, 1500);
    if (c.rank === "S+" && !dead) [1046, 1318, 1568, 2093].forEach((f, i) => tone(AC.currentTime + 0.12 + i * 0.06, "triangle", f, 0.2, 0.1));
  });
  if (t >= 2.6) {
    g.globalAlpha = ease(2.6, 0.2);
    textMid(percent(c.acc), rx, ry + 21, 0.85, "center", undefined, UI.ink);
    const tags = [];
    if (R.record || R.old) tags.push([R.record ? "NEUER REKORD" : "REKORD " + R.old.score, R.record ? GOLD : UI.muted]);
    if (c.total && !c.miss) tags.push([c.perfect === c.total ? "ALLES PERFEKT" : "KEINE FEHLER", UI.muted]);
    if (!dead && run.won !== null) tags.push([run.won ? "BOSS BESIEGT" : "BOSS ENTKOMMEN", UI.muted]);
    if (R.core) tags.push([R.newCore ? "BOSS-KERN ERHALTEN" : "BOSS-KERN", CORE_COLOR]);
    tags.forEach(([s, color], i) => {
      textMid(s, rx, ry + 32 + i * 7, 0.48, "center", undefined, color, { track: 0.16 });
      if (i === 0 && R.record) diamond(rx - measure(s, 0.48, { track: 0.16 }) / 2 - 4, ry + 32, 2.2, GOLD);
    });
    g.globalAlpha = 1;
  }
  if (R.record) once("record", 2.75, () => [880, 1109, 1318].forEach((f, i) => tone(AC.currentTime + i * 0.07, "triangle", f, 0.18, 0.12)));

  drawGauge(t);

  /* 5. Unten: Tasten */
  if (t >= END) footer([["R", "NOCHMAL", restart], ["M", "MENÜ", toMenu]]);
  else caption(TOUCH ? "TIPPEN = ÜBERSPRINGEN" : "ENTER = ÜBERSPRINGEN", 166);
}
const rankSize = (label, dead) => dead ? 2.6 : label.length > 1 ? 3.6 : 4.4;
function bestCombo() {                                   // Tutorial: nur «Jetzt du!» zählt, wie beim Rang
  if (!run.level.tutorial) return run.best;
  let best = 0, now = 0;
  for (const n of [...run.notes].sort((a, b) => a.t - b.t)) {
    if (!n.grade || !counts(n.t)) continue;
    now = n.grade === "perfect" ? now + 1 : 0; best = Math.max(best, now);
  }
  return best;
}

/* ---------- Impact Frame für den Rang ----------
   Wie die Impact Frames im Spiel (zwei Farben, Speedlines, Zackenstern), aber gezeichnet statt aus der 3D-Welt:
   Für einen Moment zeigt der Bildschirm nur den Rang. Bilder, Dauer, Farben und an/aus kommen aus js/impact.js (Art «rang»). */
function drawRankImpact(t, c, dead) {
  const f = R.skip ? null : impactFrameAt("rang", t - RANK_POS.at);   // Timing, Farben und an/aus aus impact.js
  if (!f) return false;
  const bg = f.dark, ink = f.light, RX = RANK_POS.x, RY = RANK_POS.y;
  const rnd = k => { const x = Math.sin(k * 91.345 + R.seed * 47.13 + f.i * 13.7) * 43758.5453; return x - Math.floor(x); };
  box(LEFT(), 0, FULL_W(), H, bg);
  /* Speedlines: schmale Keile, die auf den Rang zulaufen (ein Pfad, einmal füllen) */
  g.fillStyle = ink; g.beginPath();
  for (let i = 0; i < 90; i++) {
    if (rnd(i) < 0.45) continue;
    const a = i / 90 * Math.PI * 2, wide = 0.006 + rnd(i + 200) * 0.012, from = 50 + rnd(i + 400) * 40;
    g.moveTo(RX + Math.cos(a) * from, RY + Math.sin(a) * from);
    g.lineTo(RX + Math.cos(a - wide) * 420, RY + Math.sin(a - wide) * 420);
    g.lineTo(RX + Math.cos(a + wide) * 420, RY + Math.sin(a + wide) * 420);
    g.closePath();
  }
  g.fill();
  /* Zackenstern hinter dem Rang */
  g.beginPath();
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2, r = i % 2 ? 30 : 42 + rnd(i + 600) * 16;
    g[i ? "lineTo" : "moveTo"](RX + Math.cos(a) * r, RY + Math.sin(a) * r);
  }
  g.closePath(); g.fillStyle = ink; g.fill(); g.strokeStyle = bg; g.lineWidth = 1.2; g.stroke();
  /* der Rang als Aussparung im Stern */
  const label = dead ? "K.O." : c.rank;
  textMid(label, RX, RY, rankSize(label, dead), "center", undefined, bg, { bold: true, track: 0.02, flat: true });
  return true;
}
