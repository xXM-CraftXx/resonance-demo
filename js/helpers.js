/* ================= HILFSFUNKTIONEN: Tasten, Türme, Events, Ranking ================= */
import { Vector3 } from "three";
import { CFG } from "./config.js";
import { run } from "./state.js";
import { FREE_FROM, SHOW } from "./tutorial.js";
import { slotCenter } from "./world.js";

/* Tasten, Seiten und Türme: F/J im Einzelturm, D F (links) und J K (rechts) im Doppelturm */
/* In Events nur F, J und Zerstören, ausser im Doppelturm: dort bleiben D, F, J und K wie beim Bauen */
const single = n => n.qte && !inDual(n);
export const keyOf = n => n.k === "L" || (n.k === "D" && single(n)) ? "F" : n.k === "R" || (n.k === "K" && single(n)) ? "J" : n.k;
export const sideOf = n => n.k === "X" ? "X" : n.k === "L" || n.k === "D" || n.k === "J" ? "L" : "R";
export const towerOf = n => Math.min(run.stacks.length - 1, "JK".includes(keyOf(n)) ? 1 : 0);
export const towerX = i => run.stacks.length > 1 ? (i ? CFG.towerX : -CFG.towerX) : 0;
/* Höhen: ein Eintrag im Turm ist eine Etage, ein gewachsener Halte-Klotz zählt mehrere (size) */
export const floors = stack => stack.reduce((sum, b) => sum + (b.size || 1), 0);
export const slotY = (i, k) => slotCenter(floors(run.stacks[i].slice(0, k)));   // Mitte der Etage Nummer k
export const topY = (i = 0) => slotCenter(floors(run.stacks[i]));
export const maxHeight = () => Math.max(...run.stacks.map(floors));
export const height = () => Math.floor(run.stacks.reduce((sum, s, i) => sum + floors(i ? s.filter(b => !b.clone) : s), 0) + 0.001);
export const holdFloors = n => Math.max(2, Math.round(n.dur / run.spb * CFG.growPerBeat));
export function landY(n) {                             // dort landet der Klotz: ein wachsender Klotz zählt schon mit voller Höhe
  const i = towerOf(n);
  const missing = run.holds.reduce((sum, h) => h.block && run.stacks[i].includes(h.block) && n.t >= h.note.t + h.note.dur - 0.01 ? sum + h.block.goal - h.block.size : sum, 0);
  return topY(i) + missing;
}
/* Splitter: halbe Klötze. Im Doppelturm gibt es nur Splitter, jede Taste hat ihre eigene Spalte (D F | J K) */
export const inDual = n => run.duals.some(d => n.t >= d.start - 0.001 && n.t < d.end - 0.001);
export const isHalf = n => n.k !== "X" && !n.qte && (!!n.split || inDual(n));
export const halfSide = n => inDual(n) ? ("DJ".includes(keyOf(n)) ? "L" : "R") : sideOf(n);
export function openSlot(i, side) {                    // Doppelturm: tiefste freie Hälfte in den obersten drei Etagen, sonst neu
  const stack = run.stacks[i];
  const k = stack.findIndex((f, k) => f.dual && !f.halves[side] && k >= stack.length - 3);   // so bleibt das Ziel immer im Bild
  return k < 0 ? stack.length : k;
}
export function halfSlot(n) {                          // in welche Etage die Hälfte fällt
  const i = towerOf(n);
  if (run.stacks.length > 1) return openSlot(i, halfSide(n));
  const k = run.stacks[i].indexOf(n.pair && n.pair.floor);
  return k < 0 ? run.stacks[i].length : k;
}
export const activeEvent = t => run.events.find(e => t >= e.start && t < e.end + 0.4);
export function chartSetting(name, t, fallback) {
  let value = fallback;
  for (const section of run?.level.chartSettings?.[name] || []) if (t >= section.start && t < section.end) value = section.value;
  return value;
}
export const blockApproach = t => CFG.approach * 100 / chartSetting("blockSpeed", t, 100);
export const eventNotes = e => run.notes.filter(n => n.ev === e);
export const isBoss = e => !!e && (e.type === "ambush" || e.type === "duel" || e.type === "finisher");
export function actionOf(n) {                           // Art der Aktion im Event: bestimmt Farbe und Sound
  if (n.charge) return "laden";
  if (n.counter) return "konter";
  if (n.ev.type === "fall") return "fangen";
  if (n.dur) return "halten";
  if (n.ev.type === "classic" && n === eventNotes(n.ev).at(-1)) return "finale";
  return n.k === "X" ? "zerschmettern" : "block";
}
export const handled = list => list.filter(n => n.done && n.grade !== "miss").length;
/* Lebenspunkte des Bosses: getroffene Angriffe zählen je 1, der Finisher viel (CFG.boss) */
export function bossState() {
  const hits = run.notes.filter(n => isBoss(n.ev) && !n.charge), hasFinisher = run.notes.some(n => n.charge);
  const finisher = hasFinisher ? Math.max(3, Math.round(hits.length * CFG.boss.finisher)) : 0;
  const hp = Math.max(1, Math.round((hits.length + finisher) * CFG.boss.leben));
  const damage = handled(hits) + (run.finisherHit ? finisher : 0);
  return { hp, left: Math.max(0, hp - damage), down: damage >= hp };
}
/* Trefferpunkte der Angriffe: im Event fliegt jeder Angriff genau in seinen Button (hud.js meldet, wo der in der Welt liegt) */
let buttonPoint = null;
export const setButtonPoint = f => { buttonPoint = f; };
export function impact(n) {
  if (n.ev && buttonPoint) return buttonPoint(n);
  const i = towerOf(n), y = Math.max(2, slotCenter(floors(run.stacks[i]) - 1));
  if (n.k === "X") return new Vector3(towerX(i), y + 2.4, 0.4);
  if (run.stacks.length > 1 && "DFJK".includes(n.k))
    return new Vector3({ D: -6.2, F: -1.05, J: 1.05, K: 6.2 }[n.k], y + (n.k === "F" ? 0.9 : n.k === "J" ? -0.9 : 0), 0.6);
  return new Vector3(sideOf(n) === "L" ? -3.5 : 3.5, y, 0.6);
}
export function origin(n, p) {
  if (n.k === "X") return new Vector3(p.x, p.y + 10, -5);
  if (run.stacks.length > 1 && (n.k === "F" || n.k === "J")) return new Vector3(p.x * 0.2, p.y + 9, -5);
  return new Vector3(p.x + (sideOf(n) === "L" ? -7.5 : 7.5), p.y + 2, -5);
}
export const bossHome = () => new Vector3(0, Math.max(2, slotCenter(maxHeight() - 1)) + 5, -6.5);
export function energyAt(t) {
  const s = run.level.sections || [];
  let e = 0.35;
  for (const x of s) if (t >= x.t) e = x.e;
  return t < 0 ? 0.15 : e;
}
export function stats() {
  const c = { perfect: 0, good: 0, ok: 0, miss: 0 };
  for (const n of run.notes) if (n.grade && counts(n.t)) c[n.grade]++;   // Tutorial: nur der Testteil zählt
  c.total = c.perfect + c.good + c.ok + c.miss;
  c.acc = c.total ? Object.keys(CFG.weight).reduce((sum, k) => sum + c[k] * CFG.weight[k], 0) / c.total : 100;
  c.rank = c.total && c.perfect === c.total ? "S+" : CFG.ranks.find(r => c.acc >= r[1])[0];
  return c;
}
export const missLimit = () => run && run.level.tutorial ? 0 : CFG.missLimit;   // im Tutorial stürzt der Turm nie ein
/* Tutorial: Anzeigen kommen Schritt für Schritt (js/tutorial.js, SHOW). In anderen Leveln ist alles sofort da. */
const fromBar = bar => (bar - 1) * 4 * run.spb - 0.001;
export const unlocked = (what, t) => !run || !run.level.tutorial || t >= fromBar(SHOW[what]);
export const counts = t => !run || !run.level.tutorial || t >= fromBar(FREE_FROM);   // der Rang bewertet nur «Jetzt du!»
export const signedMs = ms => (ms > 0 ? "+" : ms < 0 ? "−" : "") + Math.abs(Math.round(ms)) + " ms";   // z. B. «+28 ms»
export const percent = v => (Math.floor(v * 10 + 1e-6) / 10).toFixed(1) + " %";
