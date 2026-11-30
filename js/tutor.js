/* ================= TUTORIAL: Stimme aus der Ferne und Tasten-Hinweise =================
   1. Die Stimme: kein Kasten, kein Gesicht. Wenige Worte erscheinen weich, eines nach dem anderen,
      im unteren Drittel und verwehen wieder. Dazu ein leises, hallendes Murmeln (keine echten Wörter).
   2. Die Hinweise: beim ersten Klotz jeder Art leuchtet die Taste über dem Zielrahmen auf, mit einem Wort darunter.
   Texte und Wörter stehen in js/tutorial.js. */
import { AC, sfx } from "./audio.js";
import { isHalf, keyOf } from "./helpers.js";
import { noteShape } from "./hud.js";
import { keyName, laneColor } from "./keys.js";
import { W, g, measure, text } from "./stage.js";
import { clamp, run } from "./state.js";
import { FREE_FROM, LINES, PROMPTS, PROMPT_COUNT } from "./tutorial.js";
import { solidLabel } from "./ui.js";

const VOICE = { y: 151, size: 0.85, step: 0.17, fade: 0.45, color: "#e9eeff" };   // y = Höhe der Zeile, step = Abstand der Wörter (s)
const OPT = { asWritten: true, track: 0.06 };                  // dunkler Schatten: lesbar auf hellem und dunklem Grund

/* ---------- die Stimme ---------- */
let spoken = null;                                       // zuletzt gesprochene Zeile (damit das Murmeln nur einmal kommt)
export function drawTutor(t) {
  if (!run || !run.level.tutorial) return;
  drawPrompts(t);
  const bar = t / (run.spb * 4) + 1, line = LINES.find(l => bar >= l.takt && bar < l.bis);
  if (!line) return;
  const start = (line.takt - 1) * 4 * run.spb, end = (line.bis - 1) * 4 * run.spb;
  if (spoken !== line && t - start < 0.5) { spoken = line; murmur(line.text); }
  const words = line.text.split(" "), space = measure(" ", VOICE.size, OPT);
  const widths = words.map(w => measure(w, VOICE.size, OPT)), total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
  const out = clamp((end - t) / 0.6, 0, 1);              // am Ende verweht die ganze Zeile
  const shade = g.createRadialGradient(W / 2, VOICE.y + 3, 0, W / 2, VOICE.y + 3, total * 0.7 + 20);   // weicher, dunkler Hauch hinter der Zeile
  shade.addColorStop(0, "rgba(6,8,20,.55)"); shade.addColorStop(1, "rgba(6,8,20,0)");
  g.globalAlpha = clamp((t - start) / 0.4, 0, 1) * out; g.fillStyle = shade; g.fillRect(0, VOICE.y - 14, W, 32); g.globalAlpha = 1;
  let x = W / 2 - total / 2;
  words.forEach((w, i) => {
    const a = clamp((t - start - i * VOICE.step) / VOICE.fade, 0, 1) * out;
    if (a > 0) {
      g.globalAlpha = a;
      text(w, x, VOICE.y + (1 - a) * 2 - (1 - out) * 2, VOICE.size, "left", undefined, VOICE.color, OPT);
    }
    x += widths[i] + space;
  });
  g.globalAlpha = 1;
}

/* Murmeln: weiche Silben durch einen «Vokal»-Filter, viel Hall, darunter ein tiefer Ton. Keine echten Wörter. */
let hall = null;
function impulse() {
  if (hall && hall.sampleRate === AC.sampleRate) return hall;
  const n = Math.floor(AC.sampleRate * 2.6); hall = AC.createBuffer(2, n, AC.sampleRate);
  for (let c = 0; c < 2; c++) { const d = hall.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.4; }
  return hall;
}
const hz = m => 440 * 2 ** ((m - 69) / 12);
function murmur(str) {
  if (!AC || !sfx) return;
  const now = AC.currentTime, out = AC.createGain(), wet = AC.createConvolver(), dry = AC.createGain();
  out.gain.value = 0.9; wet.buffer = impulse(); dry.gain.value = 0.25;
  out.connect(wet).connect(sfx); out.connect(dry).connect(sfx);
  const notes = [60, 62, 64, 67, 69, 72];                 // Pentatonik, passt zu jedem Akkord des Tutorials
  let seed = str.length * 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  str.split(" ").forEach((word, i) => {
    const syllables = Math.max(1, Math.min(3, Math.round(word.length / 4)));
    for (let s = 0; s < syllables; s++) {
      const t = now + i * VOICE.step + s * 0.08, f = hz(notes[Math.floor(rnd() * notes.length)]);
      const o = AC.createOscillator(), vowel = AC.createBiquadFilter(), a = AC.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(f * 1.03, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
      vowel.type = "bandpass"; vowel.frequency.value = 500 + rnd() * 900; vowel.Q.value = 3;
      a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(0.09, t + 0.04); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(vowel).connect(a).connect(out); o.start(t); o.stop(t + 0.35);
    }
  });
  const len = str.split(" ").length * VOICE.step + 1.2;    // tiefer, ferner Ton unter der ganzen Zeile
  for (const m of [48, 55]) {
    const o = AC.createOscillator(), a = AC.createGain();
    o.type = "sine"; o.frequency.value = hz(m);
    a.gain.setValueAtTime(0.0001, now); a.gain.exponentialRampToValueAtTime(0.035, now + 0.6); a.gain.setValueAtTime(0.035, now + len); a.gain.exponentialRampToValueAtTime(0.0001, now + len + 1.4);
    o.connect(a).connect(out); o.start(now); o.stop(now + len + 1.5);
  }
}

/* ---------- Tasten-Hinweise beim ersten Klotz jeder Art ---------- */
const kindOf = n => n.k === "X" ? "X" : n.dur ? "halten" : isHalf(n) ? "halb" : keyOf(n);
function promptNotes() {                                 // einmal pro Durchgang: welche Klötze einen Hinweis bekommen
  if (run.tutorPrompts) return run.tutorPrompts;
  const until = (FREE_FROM - 1) * 4 * run.spb, seen = {}, list = new Set();
  for (const n of [...run.notes].sort((a, b) => a.t - b.t)) {
    if (n.qte || n.t >= until) continue;
    const k = kindOf(n); seen[k] = (seen[k] || 0) + 1;
    if (seen[k] <= PROMPT_COUNT && PROMPTS[k]) list.add(n);
  }
  return (run.tutorPrompts = list);
}
function drawPrompts(t) {
  for (const n of promptNotes()) {
    const left = n.t - t;
    if (left > 1.8 || (n.done && !n.charging)) continue;
    const key = keyOf(n), label = keyName(key), word = PROMPTS[kindOf(n)], shape = noteShape(n);
    const a = clamp((1.8 - left) / 0.4, 0, 1), near = left < 0.25 ? 1 : 0;
    const size = 0.75, w = Math.max(11, measure(label, size, { bold: true }) + 6), h = 11;   // grössere Kappe als in den Menüs
    const cx = shape.cx, cy = shape.cy - 28 - (1 - a) * 3;
    g.globalAlpha = a;
    if (near) { g.fillStyle = laneColor(key); g.globalAlpha = a * 0.4; g.fillRect(cx - w / 2 - 2, cy - 2, w + 4, h + 4); g.globalAlpha = a; }
    solidLabel(label, cx - w / 2, cy, size, { bold: true, w, h, r: 2 });
    text(word, cx, cy + h + 3, 0.55, "center", undefined, laneColor(key), { track: 0.24 });
    g.globalAlpha = 1;
  }
}
