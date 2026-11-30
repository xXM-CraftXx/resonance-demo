/* ================= ANZEIGEN IM SPIEL: Zielringe, Genauigkeit, Events ================= */
import { CFG } from "./config.js";
import { restart, resume, toMenu } from "./game.js";
import { activeEvent, blockApproach, setButtonPoint, bossState, eventNotes, floors, halfSide, halfSlot, handled, height, holdFloors, inDual, isBoss, isHalf, keyOf, landY, missLimit, openSlot, unlocked, percent, slotY, stats, topY, towerOf, towerX } from "./helpers.js";
import { LANE_COLORS, keyName, laneColor } from "./keys.js";
import { rushLength, rushOpen } from "./rush.js";
import { FULL_W, H, LEFT, RIGHT, W, box, capHeight, g, measure, text, textMid, world } from "./stage.js";
import { drawTouch } from "./touch.js";
import { showPage } from "./menuhtml.js";
import { openSettings } from "./settingsview.js";
import { drawTutor } from "./tutor.js";
import { backdrop, footer, page, version } from "./ui.js";
import { drawResults } from "./results.js";
import { EDITOR_PREVIEW, buttons, clamp, effects, endedAt, held, run, state, view } from "./state.js";
import { BH, BW } from "./world.js";

export function drawMeter(y) {                                /* Genauigkeit: schräge Segmente, links früh, rechts spät */
  const side = 15, step = 4, wide = 1.8, slope = 0.4;           // 15 Segmente pro Seite plus Mitte
  const part = e => Math.round(clamp(e / CFG.window, -1, 1) * side);
  const segment = (i, h, w = wide) => {                         // slope hält alle im gleichen Winkel, egal wie hoch
    const x = W / 2 + i * step, lean = h * slope;
    g.beginPath();
    [[-w / 2 + lean, -h], [w / 2 + lean, -h], [w / 2 - lean, h], [-w / 2 - lean, h]]
      .forEach(([dx, dy], k) => g[k ? "lineTo" : "moveTo"](x + dx, y + dy));
    g.closePath();
  };
  const shine = {};                                             // Segment -> Helligkeit der älteren Treffer
  for (const h of run.errs) shine[part(h.e)] = Math.max(shine[part(h.e)] || 0, clamp(h.life / 3, 0, 1) * 0.5);
  const latest = run.errs.length ? part(run.errs[run.errs.length - 1].e) : null;
  g.save(); g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 4;
  for (let i = -side; i <= side; i++) {
    const hit = i === latest;
    segment(i, hit ? 3.6 : 2);                                  // letzter Treffer: weiss und höher
    g.fillStyle = hit ? "#fff" : "rgba(255,255,255," + (0.22 + (shine[i] || 0)) + ")"; g.fill();
  }
  segment(0, 4.2, wide + 2); g.strokeStyle = "#fff"; g.lineWidth = 0.6; g.stroke();   // Mitte = perfekt
  g.restore();
}
/* ================= ZIELRINGE =================
   Der Ring schrumpft mit gleichem Tempo, deckt sich GENAU auf dem Schlag mit dem Ziel
   und läuft danach nach innen weiter. Er bleibt nie stehen. */
export const ringScale = (left, approach = CFG.approach) => Math.max(0.35, 1 + left / approach * 2.2);
export const ringAlpha = (left, approach = CFG.approach) => left >= 0 ? Math.min(1, (approach - left) / 0.35) : Math.max(0, 1 + left / CFG.window);
export function slotShape(x, y, w) {
  const pts = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => world.project(x + a * w / 2, y + b * BH / 2, 0, W, H));
  const cx = pts.reduce((s, p) => s + p[0], 0) / 4, cy = pts.reduce((s, p) => s + p[1], 0) / 4;
  const path = k => { g.beginPath(); pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](cx + (p[0] - cx) * k, cy + (p[1] - cy) * k)); g.closePath(); };
  return { cx, cy, path };
}
/* Zielrahmen einer Note auf dem Bild (auch für die Tasten-Hinweise im Tutorial) */
export function noteShape(n) {
  const i = towerOf(n), x = towerX(i);
  return isHalf(n) ? slotShape(x + (halfSide(n) === "L" ? -BW / 4 : BW / 4), slotY(i, halfSlot(n)), BW / 2) : slotShape(x, landY(n), BW);
}
export function drawSlotGuide(t) {
  const dual = run.stacks.length > 1;
  run.stacks.forEach((stack, i) => {
    const pending = run.notes.filter(n => !n.done && !n.qte && towerOf(n) === i), first = pending[0];
    const x = towerX(i), y = topY(i);
    g.setLineDash([3, 2]); g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 0.9;
    if (dual) for (const [side, dir] of [["L", -1], ["R", 1]]) {   // zwei Spalten pro Turm
      slotShape(x + dir * BW / 4, slotY(i, openSlot(i, side)), BW / 2).path(0.92); g.stroke();
    } else if (!run.holds.some(h => stack.includes(h.block))) { slotShape(x, y, BW).path(1); g.stroke(); }
    g.setLineDash([]);
    if (!first || first.t - t > blockApproach(first.t)) return;
    for (const n of pending.filter(n => n.t - first.t < 0.02)) {
      const left = n.t - t, half = isHalf(n), approach = blockApproach(n.t);
      const shape = noteShape(n);
      if (Math.abs(left) < 0.06) { g.fillStyle = "rgba(255,255,255,.4)"; shape.path(1); g.fill(); }
      const color = laneColor(keyOf(n));                         // Ring und Tastenname in der Farbe der Taste
      g.globalAlpha = ringAlpha(left, approach); g.strokeStyle = color; g.lineWidth = 1.5; shape.path(ringScale(left, approach)); g.stroke();
      if (half || dual) text(keyName(keyOf(n)), shape.cx, shape.cy - 18, 1.3, "center", undefined, color);
      g.globalAlpha = 1;
    }
  });
}
/* Etagen, die vor diesem Halte-Klotz noch auf demselben Turm landen */
const floorsBefore = n => run.notes.reduce((sum, m) =>
  !m.done && !m.qte && !m.split && m.k !== "X" && m.t < n.t - 0.001 && towerOf(m) === towerOf(n) ? sum + (m.dur ? holdFloors(m) : 1) : sum, 0);
export function drawHoldGuide(t) {                              // Halte-Klotz: Führungslinie bis zur Bremslinie
  for (const n of run.notes) {
    if (!n.dur || n.qte) continue;
    const hold = run.holds.find(h => h.note === n);
    const approach = blockApproach(n.t);
    if (!hold && (n.done || n.t - t > approach)) continue;
    const i = towerOf(n), stack = run.stacks[i], x = towerX(i);
    const base = (hold ? floors(stack.slice(0, stack.indexOf(hold.block))) : floors(stack) + floorsBefore(n)) * BH;
    const top = base + holdFloors(n) * BH, now = base + (hold ? hold.block.size : 1) * BH;
    const area = (w, from, to) => {
      g.beginPath();
      [[-w, from], [w, from], [w, to], [-w, to]].forEach(([dx, y], k) => g[k ? "lineTo" : "moveTo"](...world.project(x + dx, y, 0, W, H)));
      g.closePath();
    };
    const reached = hold && t >= n.t + n.dur - CFG.window;
    g.globalAlpha = hold ? 1 : clamp((approach - (n.t - t)) / 0.35, 0, 1);
    g.strokeStyle = "#fff"; g.lineWidth = 0.6;
    if (now < top) {                                            // Führungslinie: hier wächst der Klotz entlang
      area(BW * 0.055, now, top);
      g.fillStyle = "rgba(201,160,255,.55)"; g.fill(); g.stroke();
    }
    area(BW / 2 + 0.55, top - 0.11, top + 0.11);                // Bremslinie
    g.fillStyle = reached ? "#fff" : "#c9a0ff"; g.fill(); g.stroke();
    g.globalAlpha = 1;
  }
}
export function drawTowerKeys(t) {                              // Doppelturm: Taste unter jeder Spalte
  const d = run.duals.find(d => d.begun && !d.ended);
  const intro = run.level.tutorial && d && t - d.start < run.spb * 6;   // grosse Einführung nur im Tutorial, sonst gleich die kleinen Tasten
  for (let i = 0; i < 2; i++) {
    const [px] = world.project(towerX(i), topY(i), 0, W, H);
    (i ? ["J", "K"] : ["D", "F"]).forEach((key, j) => {
      const size = intro ? 24 : 13, y = intro ? 118 : H - 33;
      const [column] = world.project(towerX(i) + (j ? 1 : -1) * BW / 4, topY(i), 0, W, H);
      const x = intro ? clamp(px, 40, W - 40) - size - 1 + j * (size + 2) : clamp(column - size / 2, 2, W - size - 2);
      box(x, y, size, size, held[key] ? laneColor(key) : "rgba(0,0,0,.65)", laneColor(key));
      const name = keyName(key), big = intro && name.length < 3;
      text(name, x + size / 2, y + (big ? 6 : intro ? 9.5 : 3.5), big ? 2 : name.length < 3 ? 1 : 0.6, "center", size - 2);
    });
  }
  if (intro) text("DOPPELTURM", W / 2, 36, 1.6);
}
/* ================= QUICKTIME-BUTTONS =================
   Jede Taste hat ihre feste Seite, wie beim Bauen: F links, J rechts, Zerstören unten in der Mitte.
   Im Doppelturm: D ganz links, F über dem linken Turm, J über dem rechten, K ganz rechts.
   Jeder Button hat die Farbe seiner Taste (js/keys.js), der Ring zeigt den Schlag.
   Violetter dicker Ring = gedrückt halten, bis der Ring voll ist. */
const SPOTS = {                                               // pro Taste mehrere Plätze, der erste ist der Stammplatz
  single: { F: [[92, 64], [70, 104], [96, 138]], J: [[228, 64], [250, 104], [224, 138]], X: [[160, 138], [160, 106]] },   // unten in der Mitte, oben schwebt der Gegner
  dual: { D: [[46, 70], [34, 108], [52, 140]], F: [[118, 46], [82, 40]], J: [[202, 46], [238, 40]], K: [[274, 70], [286, 108], [268, 140]],
          X: [[160, 138], [160, 106]] }   // unten in der Mitte, zwischen den Türmen
};
const VIOLET = "#c9a0ff", GOLD = "#ffd36b";
/* «Turm kippt»: statt verstreut eine feste Tasten-Leiste unten, in der Reihenfolge der Finger (D F J K) */
const ROW_Y = 136, ROW_GAP = 36;
const rowKeys = list => ["D", "F", "J", "K"].filter(k => list.some(n => keyOf(n) === k));
const rowX = (keys, k) => W / 2 + (keys.indexOf(k) - (keys.length - 1) / 2) * ROW_GAP;
function layout(list) {                                       // Plätze verteilen: nie zwei gleichzeitig am selben Ort
  if (list[0].ev.type === "fall") { const keys = rowKeys(list); for (const n of list) n.spot = [rowX(keys, keyOf(n)), ROW_Y]; return; }
  const until = new Map();                                    // Platz -> bis wann er belegt ist
  for (const n of list) {
    if (n.charge) { n.spot = [W / 2, 116]; continue; }        // Finisher: gross in der Mitte
    const places = SPOTS[inDual(n) ? "dual" : "single"], spots = places[keyOf(n)] || places.X;
    const free = s => (until.get(s) ?? -Infinity) <= n.t - CFG.approach;
    const spot = spots.find(free) || spots.reduce((best, s) => until.get(s) < until.get(best) ? s : best);
    until.set(spot, n.t + n.dur + 0.35); n.spot = spot;
  }
}
/* Angriffe fliegen in ihren Button: Platz auf dem Bild -> Punkt in der Welt, kurz vor dem Turm (z = 0.6) */
setButtonPoint(n => {
  if (!n.spot) layout(eventNotes(n.ev));
  return world.unproject(n.spot[0] / W, n.spot[1] / H, 0.6);
});
const holding = n => (n.charging && !n.done) || run.holds.some(h => h.note === n);
function keyShape(x, y, r, wide) {                            // wide > 0: breite Form für lange Tastennamen (LEER)
  g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + wide, y - r); g.arc(x + wide, y, r, -Math.PI / 2, Math.PI / 2);
  g.lineTo(x - wide, y + r); g.arc(x - wide, y, r, Math.PI / 2, Math.PI * 1.5); g.closePath();
}
const BTN = 8.5;                                              // Radius eines Quicktime-Buttons
const HOLD_PX = 16;                                           // Halte-Balken: so lang pro Sekunde Halten (höchstens 46)
const wideOf = n => keyName(keyOf(n)).length > 1 ? 7 : 0;     // breite Form für lange Tastennamen (LEER)
const sizeOf = (n, next) => n.charge ? 1.4 : n === next ? 1.1 : 1;
function approachRing(x, y, r, wide, left, color, alpha) {    // schrumpft und deckt sich genau auf dem Schlag
  g.globalAlpha = ringAlpha(left) * alpha;
  keyShape(x, y, r * Math.max(0.35, 1 + left / CFG.approach * 1.3), wide); g.strokeStyle = color; g.lineWidth = 1.3; g.stroke();
}
function qteButton(t, n, size, alpha) {
  const [x, y] = n.spot, key = keyName(keyOf(n)), wide = wideOf(n) * size, r = BTN * size, outer = r + 3.5 * size;
  const hold = n.dur > 0, active = holding(n), left = n.t - t, end = n.t + n.dur - t, release = active && n.charge && end < CFG.approach;
  const lane = LANE_COLORS[keyOf(n)] || LANE_COLORS.F, color = lane.ui;
  g.globalAlpha = alpha;
  keyShape(x, y, r, wide); g.fillStyle = active ? (release && Math.abs(end) < 0.06 ? GOLD : VIOLET) : lane.block[0]; g.fill();
  if (!active && Math.abs(left) < 0.06) { g.fillStyle = "rgba(255,255,255,.55)"; g.fill(); }
  g.strokeStyle = hold ? VIOLET : color; g.lineWidth = 1.6; g.stroke();
  if (hold) {                                                 // dicker Halte-Ring, füllt sich beim Halten
    keyShape(x, y, outer, wide); g.strokeStyle = "rgba(201,160,255,.42)"; g.lineWidth = 3.5 * size; g.stroke();
    if (active) {
      const length = 4 * wide + 2 * Math.PI * outer;
      g.setLineDash([length * clamp((t - n.t) / n.dur, 0.001, 1), length]); g.strokeStyle = "#fff"; g.stroke(); g.setLineDash([]);
    }
    /* darunter: «HALTEN» und ein Balken, so lang wie gehalten werden muss; beim Halten läuft er leer */
    const barW = Math.min(46, n.dur * HOLD_PX), by = y + outer + 4.5 * size, rest = active ? 1 - clamp((t - n.t) / n.dur, 0, 1) : 1;
    box(x - barW / 2, by, barW, 2.4, "rgba(201,160,255,.25)");
    box(x - barW / 2, by, barW * rest, 2.4, VIOLET);
    if (!active) text(n.charge ? "HALTEN, DANN LOS" : "HALTEN", x, by + 4, 0.55, "center", undefined, VIOLET);
  }
  const sc = (wide ? 0.8 : 1.45) * size;
  text(key, x, y - 2.45 * sc, sc, "center", (r + wide) * 1.7, active ? "#14101f" : "#fff");
  if (!active) approachRing(x, y, hold ? outer : r, wide, left, color, alpha);
  else if (release) {                                         // Finisher: goldener Ring und Pfeile nach oben = loslassen
    approachRing(x, y, outer, wide, end, GOLD, 1);
    g.globalAlpha = clamp((CFG.approach - end) / 0.35, 0, 1); g.strokeStyle = GOLD; g.lineWidth = 2.5;
    for (const up of [0, 7]) { g.beginPath(); g.moveTo(x - 9, y - outer - 6 - up); g.lineTo(x, y - outer - 12 - up); g.lineTo(x + 9, y - outer - 6 - up); g.stroke(); }
  }
  g.globalAlpha = 1;
}
function drawButtons(t, q, list) {
  if (!list.length) return;
  if (!list[0].spot) layout(list);
  if (q.type === "fall") {                                    // Tasten-Leiste: leere Felder zeigen, wo welche Taste kommt
    const keys = rowKeys(list);
    g.globalAlpha = 0.45; g.lineWidth = 1;
    for (const k of keys) {
      const x = rowX(keys, k);
      keyShape(x, ROW_Y, BTN, 0); g.strokeStyle = laneColor(k); g.stroke();
      text(keyName(k), x, ROW_Y - 2.45, 1, "center", undefined, laneColor(k));
    }
    g.globalAlpha = 1;
  }
  const next = list.find(n => !n.done);
  const live = list.filter(n => holding(n) || (!n.done && n.t - t <= CFG.approach)).reverse();   // der nächste liegt oben
  for (const n of live) {
    const active = holding(n), left = n.t - t;
    qteButton(t, n, sizeOf(n, next), active || n === next ? 1 : 0.6 * clamp((CFG.approach - left) / 0.2, 0, 1));
  }
  for (const f of effects.rings) {                            // Aufblitzen am Button: getroffen oder verpasst
    if (f.n.ev !== q || !f.n.spot) continue;
    const size = sizeOf(f.n, f.n);
    g.globalAlpha = clamp(f.v, 0, 1); keyShape(...f.n.spot, BTN * size + (1 - f.v) * 14, wideOf(f.n) * size);
    g.strokeStyle = f.c; g.lineWidth = 1 + f.v * 3; g.stroke();
  }
  g.globalAlpha = 1;
}
export function drawQte(t, q) {
  const list = eventNotes(q), age = t - q.start;
  const bars = 13 * clamp(Math.min(age / (q.type === "classic" ? 0.4 : 0.08), (q.end + 0.4 - t) / 0.4), 0, 1);
  box(LEFT(), 0, FULL_W(), bars, "#000"); box(LEFT(), H - bars, FULL_W(), bars, "#000");
  const done = handled(list), over = list.every(n => n.done), training = run.level.tutorial && q.type === "classic";   // Tutorial: das Echo wirft
  if (bars > 11) {
    const boss = isBoss(q) ? bossState() : null;       // Boss: echte Lebenspunkte, Wächter: ein Feld pro Angriff
    const total = boss ? boss.hp : list.length, left = boss ? boss.left : list.length - done, step = Math.min(6, 170 / total);
    if (q.type === "fall") textMid("TURM KIPPT!", 8, 6.5, 0.6, "left");
    else {
      const name = isBoss(q) ? "BOSS" : training ? "TRAINING" : "WÄCHTER", x0 = 8 + measure(name, 0.6) + 6;
      textMid(name, 8, 6.5, 0.6, "left");
      for (let i = 0; i < total; i++) box(x0 + i * step, 5, step - 1.2, 3, i < left ? "#e06b86" : "rgba(255,255,255,.18)");
    }
    textMid(done + " / " + list.length, RIGHT() - 8, 6.5, 0.6, "right");
  }
  if (q.type === "classic" && age < run.spb * 2.6) text(training ? "DAS ECHO WIRFT" : "DER WÄCHTER GREIFT AN", W / 2, 34, 0.95);
  const tail = list[list.length - 1];
  if (over && tail && t > tail.t + tail.dur + 0.4) {
    const result = training ? (run.beaten.has(q) ? "GUT GEMACHT!" : "WEITER ÜBEN")
      : q.type === "classic" ? (run.beaten.has(q) ? "WÄCHTER BESIEGT" : "WÄCHTER ENTKOMMT")
      : q.type === "fall" ? (done === list.length ? "TURM GEFANGEN" : "TURM BESCHÄDIGT")
      : q.type === "finisher" ? (run.won ? "BOSS BESIEGT" : "BOSS ENTKOMMEN") : done + " / " + list.length + " ABGEWEHRT";
    text(result, W / 2, 34, 1.3);
  }
  drawButtons(t, q, list);
}
export function drawMarks() {                                 // weisser Randblitz um perfekt gelandete Klötze
  for (const m of effects.marks) {
    const x = m.mesh.position.x + (m.parent ? m.parent.position.x : 0), y = m.mesh.position.y + (m.parent ? m.parent.position.y : 0);
    const w = m.w / 2 + 0.06, h = (m.mesh.userData.grown ? m.mesh.scale.y : m.h) / 2 + 0.06;   // Halte-Klotz wächst mit
    g.beginPath();
    [[-w, -h], [w, -h], [w, h], [-w, h]].forEach(([dx, dy], k) => g[k ? "lineTo" : "moveTo"](...world.project(x + dx, y + dy, 0, W, H)));
    g.closePath();
    g.globalAlpha = m.life; g.strokeStyle = "#fff"; g.lineWidth = 0.5 + m.life * 1.6; g.stroke(); g.globalAlpha = 1;
  }
}
export function drawDamage(y) {                               // Fehler in Folge: so viel Halt hat der Turm noch
  if (!missLimit() || !run.streak) return;
  const total = missLimit(), left = total - run.streak, last = left === 1, x = W / 2 - total * 13 / 2;
  for (let i = 0; i < total; i++) box(x + i * 13 + 1, y, 11, 4, i < left ? (last ? "#ff5a5a" : "#fff") : "rgba(0,0,0,.6)");
  if (last) text("TURM WACKELT!", W / 2, y + 6, 0.6);
}
/* ---------- Belohnungen: Punkte, Sporen, Rush-Anzeige, Kombo-Zahl ---------- */
const MUTED = "rgba(226,234,250,.6)", COIN = 0.6, SPORE = 0.45, SEG = 10, PINK = "#ff9ad5", MINT = "#9dffc4", CYAN = "#5ff5ff";
export function updateHudFx(dt) {
  if (effects.popup) effects.popup.age = (effects.popup.age || 0) + dt;
  effects.coins = effects.coins.filter(c => { if ((c.age += dt) < COIN) return true; effects.bump = 1; return false; });
  effects.spores = effects.spores.filter(s => (s.age += dt) < SPORE);
  if (effects.banner && (effects.banner.life -= dt) <= 0) effects.banner = null;
  effects.bump *= Math.pow(0.001, dt);
  effects.rings = effects.rings.filter(r => (r.v -= dt * 3.5) > 0);
  if (run) {                                                    // der Punktestand zählt erst hoch, wenn die Punkte ankommen
    const goal = run.score - effects.coins.reduce((sum, c) => sum + c.pts, 0);
    run.shown += (goal - run.shown) * Math.min(1, dt * 16);
  }
}
function drawRushMeter(t) {                                     // lädt mit jedem Perfekt, läuft im Rush ab
  if (!rushOpen(t)) return;                                     // im Tutorial erst nach der Erklärung sichtbar
  const rush = run.rush;
  const part = rush ? (rush.end - t) / rushLength() : (run.charge - effects.spores.length) / CFG.rushAt;
  const lit = rush ? Math.ceil(clamp(part, 0, 1) * SEG) : Math.floor(clamp(part, 0, 1) * SEG + 1e-6);
  for (let i = 0; i < SEG; i++) {
    const x = LEFT() + 8 + i * 4.2;
    g.beginPath(); g.moveTo(x + 1.3, 16); g.lineTo(x + 4, 16); g.lineTo(x + 2.7, 19); g.lineTo(x, 19); g.closePath();
    g.fillStyle = i < lit ? (rush ? CYAN : MINT) : "rgba(255,255,255,.22)"; g.fill();
  }
  text(rush ? "RUSH × " + CFG.rushScore : "RUSH", LEFT() + 8, 21, 0.45, "left", undefined, rush ? CYAN : MUTED);
}
function drawSpores() {                                         // aus jedem Perfekt fliegt eine Spore in die Anzeige
  for (const s of effects.spores) {
    const tx = LEFT() + 8 + Math.floor(s.slot / CFG.rushAt * SEG) * 4.2 + 2, p = s.age / SPORE;
    for (let tail = 2; tail >= 0; tail--) {
      const k = Math.max(0, p - tail * 0.09) ** 1.6, a = 1 - k, size = 3.5 - tail;
      const x = a * a * s.x + 2 * a * k * (s.x - 60) + k * k * tx, y = a * a * s.y + 2 * a * k * (s.y - 45) + k * k * 17.5;
      box(x - size / 2, y - size / 2, size, size, tail ? "rgba(157,255,196,.55)" : MINT);
    }
  }
}
function drawCoins() {                                          // «+110» springt aus dem Klotz und fliegt zum Punktestand
  for (const c of effects.coins) {
    const p = c.age / COIN, up = Math.min(1, p / 0.45), k = Math.max(0, (p - 0.45) / 0.55) ** 2;
    const x0 = c.x + 24, y0 = c.y - 6 - 10 * (1 - (1 - up) ** 3);
    text("+" + c.pts, x0 + (LEFT() + 22 - x0) * k, y0 + (8 - y0) * k, c.big ? 0.85 : 0.7, "center", undefined, run.rush ? CYAN : c.big ? "#fff3c4" : "#fff");
  }
}
function drawPopup(q) {                                         // Kombo-Zahl federt, wächst und wechselt bei 5 / 10 / 25 die Farbe
  const p = effects.popup, y = q ? 26 : 24;                    // im Event oben, unten liegt der LEER-Button
  if (!p.combo || p.combo < 2) return text(p.str, W / 2, y, 1.2);
  const sc = 1.3 + Math.min(p.combo, 25) / 25 * 0.8, num = sc * (1 + 0.4 * Math.max(0, 1 - (p.age || 0) / 0.18) ** 2);
  const color = p.combo >= 25 ? PINK : p.combo >= 10 ? "#ffd36b" : p.combo >= 5 ? MINT : "#fff";
  const width = (str, s) => measure(str, s);
  const label = "× " + p.str, w = width(String(p.combo), sc), left = W / 2 - (w + 3 + width(label, 1.2)) / 2;
  text(String(p.combo), left + w / 2, y + 6 - 5 * num, num, "center", undefined, color);
  text(label, left + w + 3, y, 1.2, "left");
}
/* Rush: dezentes Tech-Overlay über dem Bild (der Hintergrund selbst bleibt gleich):
   Leiterbahnen an den Seiten mit einem Lichtpuls je Takt, Eckwinkel */
let rushFade = 0;
function drawRushOverlay(t, on) {
  rushFade += ((on ? 1 : 0) - rushFade) * 0.08;
  if (rushFade < 0.01) return;
  const a = rushFade, beat = t / run.spb, travel = ((beat % 1) + 1) % 1, pulse = Math.pow(1 - travel, 3);
  g.save();
  g.fillStyle = CYAN;
  for (const side of [-1, 1]) {                                  // Leiterbahnen am Rand
    const x0 = side < 0 ? LEFT() + 4 : RIGHT() - 4, path = [[x0, 30], [x0, 62], [x0 + side * -6, 68], [x0 + side * -6, 104], [x0, 110], [x0, 150]];
    g.globalAlpha = 0.28 * a; g.strokeStyle = CYAN; g.lineWidth = 0.5; g.beginPath(); path.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.stroke();
    for (const [x, y] of [path[1], path[3], path[4]]) g.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);   // Knoten
    const seg = path.length - 1, f = travel * seg, i = Math.min(seg - 1, Math.floor(f)), k = f - i;   // Lichtpuls läuft hinab
    const px = path[i][0] + (path[i + 1][0] - path[i][0]) * k, py = path[i][1] + (path[i + 1][1] - path[i][1]) * k;
    g.globalAlpha = (0.5 + 0.5 * pulse) * a; g.fillRect(px - 0.9, py - 2, 1.8, 4);
  }
  g.globalAlpha = 0.45 * a; g.fillStyle = CYAN;                 // Eckwinkel
  for (const [x, y, sx, sy] of [[LEFT() + 2, 26, 1, 1], [RIGHT() - 2, 26, -1, 1], [LEFT() + 2, H - 14, 1, -1], [RIGHT() - 2, H - 14, -1, -1]]) { g.fillRect(Math.min(x, x + sx * 8), y, 8, 0.6); g.fillRect(x - (sx < 0 ? 0.6 : 0), Math.min(y, y + sy * 8), 0.6, 8); }
  g.restore();
}
export const pausePage = () => ({ id: "pause", title: "PAUSE", items: [
  { label: "WEITER", action: resume },
  { label: "NEUSTART", action: restart },
  { label: "EINSTELLUNGEN", action: openSettings },
  { label: "MENÜ", action: toMenu }
], footer: [["ESC", "WEITER", resume], ["ENTER", "AUSWÄHLEN"]] });
export function drawHud(t) {
  const ended = state === "over" || state === "collapse";
  const q = ended ? null : activeEvent(t);
  drawRushOverlay(t, !!run.rush && !ended);
  if (state === "collapse" && run.collapse.age > 0.35) text("TURM EINGESTÜRZT", W / 2, 40, 1.6);
  if (!ended) {
    if (q) drawQte(t, q);
    else {
      drawSlotGuide(t);
      drawRushMeter(t);
      if (unlocked("punkte", t)) { text("PUNKTE", LEFT() + 8, 4, 0.42, "left", undefined, MUTED); text(String(Math.round(run.shown)), LEFT() + 8, 8, effects.bump > 0.05 ? 0.9 + effects.bump * 0.15 : 0.9, "left"); }
      if (unlocked("hoehe", t)) { text("HÖHE", RIGHT() - 8, 4, 0.42, "right", undefined, MUTED); text(String(height()), RIGHT() - 8, 8, 0.9, "right"); }   // Tutorial: Schritt für Schritt (js/tutorial.js)
      const c = stats();
      if (c.total && unlocked("rang", t)) { text(c.rank, RIGHT() - 8, 16.5, 1.1, "right"); text(percent(c.acc), RIGHT() - 8 - measure(c.rank, 1.1) - 3, 18.4, 0.5, "right", undefined, MUTED); }
    }
    drawHoldGuide(t);
    if (run.stacks.length > 1 && !q) drawTowerKeys(t);
    drawMarks();
    drawMeter(H - 9);
    drawDamage(q ? 23 : 8);
    if (!q) {
      drawSpores(); drawCoins();
      if (effects.banner) {
        g.globalAlpha = Math.min(1, effects.banner.life / 0.4);
        /* [ RUSH ]: gesperrt, senkrecht mittig; die Klammern richten sich nach der Textbreite und fahren von aussen heran */
        const BAN = { cy: 98, size: 1.5, track: 0.42 }, opt = { bold: true, track: BAN.track };
        const in_ = Math.max(0, effects.banner.life - 1.05) * 4;          // kurzer Versatz beim Erscheinen, wie ein Bildfehler
        if (in_ > 0) { textMid("RUSH", W / 2 - 4 * in_, BAN.cy, BAN.size, "center", undefined, CYAN, opt); textMid("RUSH", W / 2 + 4 * in_, BAN.cy, BAN.size, "center", undefined, MINT, opt); }
        textMid("RUSH", W / 2, BAN.cy, BAN.size, "center", undefined, "#e6feff", opt);
        const half = measure("RUSH", BAN.size, opt) / 2 + 9 + in_ * 10, bh = capHeight(BAN.size, opt) + 9, top = BAN.cy - bh / 2, arm = 4;
        for (const s of [-1, 1]) {
          const x = W / 2 + s * half;
          box(x - 0.4, top, 0.8, bh, CYAN);                                                  // senkrechter Strich
          box(s < 0 ? x - 0.4 : x - arm + 0.4, top, arm, 0.8, CYAN); box(s < 0 ? x - 0.4 : x - arm + 0.4, top + bh - 0.8, arm, 0.8, CYAN);   // Arme oben und unten
        }
        textMid("PUNKTE × " + CFG.rushScore, W / 2, top + bh + 7, 0.5, "center", undefined, CYAN, { track: 0.3 });
        g.globalAlpha = 1;
      }
    }
    if (effects.popup) drawPopup(q);
    drawTutor(t);
    if (t < 0) { const c = Math.ceil(-t / run.spb); text(c <= 4 ? String(c) : "BEREIT?", W / 2, 58, 2.4); }
    if (!EDITOR_PREVIEW) drawTouch();                             // Handy: Zonen unten und Pausen-Knopf (nicht in der Editor-Vorschau)
  }
  if (EDITOR_PREVIEW) return;                                    // Editor-Vorschau: kein Pausenmenü, keine Ergebnisse
  if (state === "pause" && !view) {
    buttons.length = 0; backdrop(0.9);
    showPage(pausePage());                                       // HTML-Menü (js/menuhtml.js)
    version(CFG.version);
  }
  if (state === "over") drawResults();                         // Ergebnis-Bildschirm: js/results.js
}
