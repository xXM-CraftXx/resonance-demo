/* ================= TUTORIAL ERZEUGEN: Chart (MIDI) und Platzhalter-Song (OGG) =================
   Aufruf im Projektordner:  node werkzeuge/tutorial-erzeugen.mjs
   Schreibt assets/levels/tutorial.mid und assets/musik/tutorial.ogg (braucht ffmpeg, sonst .wav).
   Jede Note im Chart hat im Song ihren eigenen Ton: so hört man, was man treffen muss.
   Wer nur das Chart ändern will, kann die MIDI auch direkt in FL Studio bearbeiten,
   dann passen die Töne im Song aber nicht mehr dazu. */
import { writeFile, unlink } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const { NOTE } = await import(pathToFileURL(join(ROOT, "js/midi.js")).href);
const { LINES, FREE_FROM } = await import(pathToFileURL(join(ROOT, "js/tutorial.js")).href);

const BPM = 100, SPB = 60 / BPM;
const BARS = Math.max(...LINES.map(l => l.bis)) - 1;     // Song endet mit dem letzten Satz der Stimme
const CHORDS = [[0, 4], [7, 4], [9, 3], [5, 4]];         // C G Am F: [Grundton, Terz], ein Akkord pro Takt

/* ---------- Chart: [Takt, Schlag, Name, Länge in Schlägen] ---------- */
const C = [];
const n = (bar, beat, name, len = 0.25) => C.push({ at: (bar - 1) * 4 + (beat - 1), name, len });
const seq = (bar, list) => { for (const [beat, name, len] of list) n(bar, beat, name, len); };
const L = "left", R = "right", X = "destroy", HL = "splitL", HR = "splitR";

// F allein
seq(5, [[1, L], [3, L]]); seq(6, [[1, L], [3, L]]); seq(7, [[1, L], [2, L], [3, L]]); seq(8, [[1, L], [3, L]]);
// J allein
seq(11, [[1, R], [3, R]]); seq(12, [[1, R], [2, R], [3, R]]);
// beide
seq(15, [[1, L], [3, R]]); seq(16, [[1, L], [2, R], [3, L]]); seq(17, [[1, R], [2, L], [3, R], [4, L]]); seq(18, [[1, L], [1.5, R], [2, L], [3, R]]);
// Zerstören
seq(21, [[1, X], [3, L], [4, R]]); seq(22, [[1, L], [2, R], [3, X]]); seq(23, [[1, X], [3, R], [4, L]]); seq(24, [[1, L], [2, R], [3, X]]);
// Halten
seq(27, [[1, L, 2], [4, R]]); seq(28, [[1, R, 2], [4, L]]); seq(29, [[1, L, 3]]); seq(30, [[1, R], [2, L], [3, R]]);
// Splitter
seq(33, [[1, HL], [2, HR], [3, HL], [4, HR]]); seq(34, [[1, HL], [1, HR], [3, HL], [3, HR]]);
seq(35, [[1, L], [2, R], [3, HL], [3.5, HR]]); seq(36, [[1, HL], [1, HR], [3, X]]);
// Doppelturm (Takt 41 bis 50)
n(41, 1, "dual", 9 * 4);
seq(43, [[1, "d"], [3, "f"]]); seq(44, [[1, "j"], [3, "k"]]); seq(45, [[1, "d"], [2, "f"], [3, "j"], [4, "k"]]); seq(46, [[1, "d"], [1, "k"], [3, "f"], [3, "j"]]);
seq(47, [[1, "d"], [2, "f"], [3, "j"], [4, "k"]]); seq(48, [[1, "k"], [2, "j"], [3, "f"], [4, "d"]]); seq(49, [[1, "d"], [1, "k"], [3, "f"], [3, "j"]]);
// Training: das Echo wirft Kugeln (Quicktime-Event, Takt 52 bis 57)
n(52, 1, "qte", 20);
seq(53, [[1, L], [3, R]]); seq(54, [[1, X], [3, L]]); seq(55, [[1, R, 2]]); seq(56, [[1, L]]);
// Jetzt du! (16 Takte ab FREE_FROM)
const F = FREE_FROM - 1;                                 // Takt F + 1 = erster Takt von «Jetzt du!»
n(F + 1, 1, "build", 32); n(F + 9, 1, "drop", 32);
seq(F + 1, [[1, L], [3, R]]); seq(F + 2, [[1, L], [2, R], [3, L]]); seq(F + 3, [[1, X], [3, R], [4, L]]); seq(F + 4, [[1, L, 2], [4, R]]);
seq(F + 5, [[1, HL], [2, HR], [3, HL], [3, HR]]); seq(F + 6, [[1, X], [3, L], [3.5, R]]); seq(F + 7, [[1, R], [2, L], [3, R], [4, L]]); seq(F + 8, [[1, HL], [1, HR], [3, X]]);
n(F + 9, 1, "dual", 6 * 4);
seq(F + 10, [[3, "d"], [4, "k"]]); seq(F + 11, [[1, "f"], [2, "j"], [3, "d"], [4, "k"]]); seq(F + 12, [[1, "d"], [1, "k"], [3, "f"], [3, "j"]]);
seq(F + 13, [[1, "d"], [1.5, "f"], [3, "j"], [3.5, "k"]]); seq(F + 14, [[1, "d"], [1, "k"], [3, "f"], [3, "j"]]);
seq(F + 15, [[1, X], [3, L], [4, R]]); seq(F + 16, [[1, L], [1.5, R], [2, L], [2.5, R], [3, X]]); seq(F + 17, [[1, L, 2]]);

/* ---------- MIDI schreiben: Spur «Tempo» und Spur «Chart» ---------- */
const DIV = 96;
const vlq = v => { const out = [v & 127]; while ((v >>= 7)) out.unshift((v & 127) | 128); return out; };
const text = s => [...Buffer.from(s, "latin1")];
function track(events) {                                 // events: { tick, bytes }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const data = []; let last = 0;
  for (const e of events) { data.push(...vlq(e.tick - last), ...e.bytes); last = e.tick; }
  data.push(0, 0xFF, 0x2F, 0);
  return [...text("MTrk"), ...u32(data.length), ...data];
}
const u32 = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const us = Math.round(60e6 / BPM);
const tempo = track([{ tick: 0, order: 0, bytes: [0xFF, 0x03, ...vlq(5), ...text("Tempo")] }, { tick: 0, order: 1, bytes: [0xFF, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] }]);
const chartEvents = [{ tick: 0, order: 0, bytes: [0xFF, 0x03, ...vlq(5), ...text("Chart")] }];
for (const c of C) {
  const key = NOTE[c.name]; if (key === undefined) throw new Error("Unbekannte Note: " + c.name);
  const on = Math.round(c.at * DIV), off = Math.round((c.at + c.len) * DIV);
  chartEvents.push({ tick: on, order: 2, bytes: [0x90, key, 100] }, { tick: off, order: 1, bytes: [0x80, key, 0] });
}
const midi = Buffer.from([...text("MThd"), ...u32(6), 0, 1, 0, 2, DIV >> 8, DIV & 255, ...tempo, ...track(chartEvents)]);
await writeFile(join(ROOT, "assets/levels/tutorial.mid"), midi);

/* ---------- Song: einfache Synthese in zwei Kanälen ---------- */
const SR = 32000, LEN = Math.ceil((BARS * 4 * SPB + 3) * SR);
const out = [new Float32Array(LEN), new Float32Array(LEN)];
const sec = beats => beats * SPB;
const hz = m => 440 * 2 ** ((m - 69) / 12);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
function add(t0, dur, pan, fn) {                         // fn(Zeit seit Start) -> Wert; pan -1 links … 1 rechts
  const a = Math.round(t0 * SR), b = Math.min(LEN, Math.round((t0 + dur) * SR));
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  for (let i = Math.max(0, a); i < b; i++) { const v = fn((i - a) / SR); out[0][i] += v * gl; out[1][i] += v * gr; }
}
const TAU = Math.PI * 2;
function pluck(t0, m, vol, pan) {                        // Marimba-artig: Grundton + Oberton, schnell abklingend
  const f = hz(m);
  add(t0, 1.1, pan, t => vol * Math.exp(-t * 5) * (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 4 * t) * Math.exp(-t * 18)) * Math.min(1, t * 400));
}
function bell(t0, m, vol, pan) {                         // heller, für Konter
  const f = hz(m);
  add(t0, 1.4, pan, t => vol * Math.exp(-t * 3.5) * (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 6)) * Math.min(1, t * 400));
}
function organ(t0, dur, m, vol, pan) {                   // gehaltener Ton für Halte-Klötze, leicht schwebend
  const f = hz(m);
  add(t0, dur + 0.3, pan, t => {
    const env = Math.min(1, t * 30) * (t > dur ? Math.exp(-(t - dur) * 14) : 1), vib = 1 + 0.004 * Math.sin(TAU * 5.5 * t);
    return vol * env * (Math.sin(TAU * f * vib * t) + 0.3 * Math.sin(TAU * f * 3 * vib * t) + 0.15 * Math.sin(TAU * f * 5 * vib * t));
  });
}
function swell(t0, dur, m, vol) {                        // Finisher: steigt bis zum Loslassen
  add(t0, dur + 0.05, 0, t => { const p = t / dur, f = hz(m + p * 12); return vol * p * p * (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 2.01 * t)); });
}
function kick(t0, vol) { let ph = 0; add(t0, 0.35, 0, t => { ph += TAU * (45 + 110 * Math.exp(-t * 28)) / SR; return vol * Math.exp(-t * 9) * Math.sin(ph); }); }
function tom(t0, vol, pan) { let ph = 0; add(t0, 0.4, pan, t => { ph += TAU * (70 + 70 * Math.exp(-t * 14)) / SR; return vol * Math.exp(-t * 7) * (Math.sin(ph) + 0.5 * rnd() * Math.exp(-t * 40)); }); }
function hat(t0, vol) { let prev = 0; add(t0, 0.06, 0.2, t => { const x = rnd(), y = x - prev; prev = x; return vol * Math.exp(-t * 70) * y; }); }
function snare(t0, vol) { add(t0, 0.25, -0.1, t => vol * Math.exp(-t * 16) * (0.6 * rnd() + 0.5 * Math.sin(TAU * 190 * t))); }
function crash(t0, vol) { let prev = 0; add(t0, 1.6, 0, t => { const x = rnd(), y = x - prev; prev = x; return vol * Math.exp(-t * 2.6) * y; }); }
function bass(t0, dur, m, vol) {
  const f = hz(m);
  add(t0, dur, 0, t => { const env = Math.min(1, t * 200) * Math.exp(-t * 2.5) * Math.min(1, (dur - t) * 40); return vol * env * (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * f * 2 * t)); });
}
function pad(t0, dur, notes, vol) {                       // weicher Akkord, langsam ein- und ausgeblendet
  for (const [k, m] of notes.entries()) for (const det of [-0.08, 0.08]) {
    const f = hz(m + det), pan = (k % 2 ? 0.4 : -0.4) * Math.sign(det);
    add(t0, dur + 0.4, pan, t => {
      const env = Math.min(1, t / 0.35) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.4) : 1);
      let s = 0; for (let h = 1; h <= 4; h++) s += Math.sin(TAU * f * h * t + h) / (h * h);
      return vol * env * s;
    });
  }
}

const talking = bar => LINES.some(l => bar >= l.takt && bar < l.bis);
const lastNote = Math.max(...C.filter(c => c.len < 4).map(c => Math.floor(c.at / 4) + 1));
const accents = new Set(C.filter(c => ["dual", "qte", "build", "drop"].includes(c.name)).map(c => Math.floor(c.at / 4) + 1));   // Becken bei jedem neuen Abschnitt
const busy = new Set(C.filter(c => c.len < 4 || ["left", "right", "destroy"].includes(c.name)).map(c => Math.floor(c.at / 4) + 1));
for (let bar = 1; bar <= BARS; bar++) {
  const [root, third] = CHORDS[(bar - 1) % 4], t0 = sec((bar - 1) * 4), free = bar >= FREE_FROM && bar <= lastNote;
  const energy = free ? 2 : busy.has(bar) && !talking(bar) ? 1 : 0;
  const last = bar === BARS;
  pad(t0, sec(last ? 3 : 4), [48 + root, 60 + root, 60 + root + third, 67 + root], last ? 0.05 : 0.035);
  if (last) { pluck(t0, 72 + root, 0.25, 0); bass(t0, sec(4), 36 + root, 0.3); crash(t0, 0.08); continue; }
  for (let b = 0; b < 4; b++) {
    const tb = t0 + sec(b);
    kick(tb, energy ? 0.5 : (b % 2 ? 0.18 : 0.3));                    // jeder Schlag hörbar: Hilfe fürs Timing
    if (energy) { hat(tb + sec(0.5), 0.07); if (energy > 1) hat(tb, 0.05); }
    if (energy && b % 2) snare(tb, energy > 1 ? 0.22 : 0.14);
    if (energy && b % 2 === 0) bass(tb, sec(2) * 0.95, 36 + root, 0.32);
  }
  if (energy > 1) for (let s = 0; s < 8; s++) pluck(t0 + sec(s / 2), [72, 79, 76, 84, 79, 76, 72, 79][s] + root - (root > 6 ? 12 : 0), 0.045, s % 2 ? 0.5 : -0.5);   // Arpeggio im Finale
  if (accents.has(bar)) crash(t0, 0.1);
}
/* Töne der Noten: links tief, rechts höher, Doppelturm von D (tief) bis K (hoch), Zerstören dumpf */
const chordOf = at => CHORDS[Math.floor(at / 4) % 4];
for (const c of C) {
  const t = sec(c.at), [root, third] = chordOf(c.at), base = 72 + root - (root > 6 ? 12 : 0);
  const pitch = { left: base, splitL: base + 12, f: base, right: base + 7, splitR: base + 7 + 12, j: base + 7, d: base - 5, k: base + 12, counterL: base + 12, counterR: base + 19 }[c.name];
  const pan = { left: -0.5, splitL: -0.5, d: -0.8, f: -0.3, right: 0.5, splitR: 0.5, j: 0.3, k: 0.8, counterL: -0.4, counterR: 0.4 }[c.name] || 0;
  if (c.name === "destroy" && c.len > 1) { swell(t, sec(c.len), 60 + root, 0.12); crash(t + sec(c.len), 0.25); kick(t + sec(c.len), 0.7); }
  else if (c.name === "destroy" || c.name === "counterX") { tom(t, 0.55, 0); if (c.name === "counterX") bell(t, base + 24, 0.12, 0); }
  else if (c.name.startsWith("counter")) bell(t, pitch, 0.2, pan);
  else if (pitch !== undefined) {
    if (c.len > 1) organ(t, sec(c.len), pitch + third - 12, 0.13, pan);
    pluck(t, pitch, 0.3, pan);
  }
}
/* etwas Raum: Echo links und rechts versetzt */
for (const [ch, delay] of [[0, 0.21], [1, 0.27]]) {
  const d = Math.round(delay * SR), x = out[ch];
  for (let i = d; i < LEN; i++) x[i] += x[i - d] * 0.22;
}
let peak = 0; for (const x of out) for (const v of x) peak = Math.max(peak, Math.abs(v));
const gain = 0.89 / peak;
const pcm = Buffer.alloc(LEN * 4);
for (let i = 0; i < LEN; i++) for (let ch = 0; ch < 2; ch++) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, out[ch][i] * gain)) * 32767), i * 4 + ch * 2);
const header = Buffer.alloc(44);
header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVE", 8); header.write("fmt ", 12);
header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22); header.writeUInt32LE(SR, 24);
header.writeUInt32LE(SR * 4, 28); header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34); header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
const wav = join(tmpdir(), "tutorial-" + process.pid + ".wav");
await writeFile(wav, Buffer.concat([header, pcm]));
const ogg = join(ROOT, "assets/musik/tutorial.ogg");
try {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-c:a", "libvorbis", "-q:a", "4", ogg]);
  await unlink(wav);
  console.log("Fertig: assets/levels/tutorial.mid und assets/musik/tutorial.ogg (" + C.length + " Noten, " + (LEN / SR).toFixed(1) + " s)");
} catch (e) {
  const fallback = join(ROOT, "assets/musik/tutorial.wav");
  await writeFile(fallback, Buffer.concat([header, pcm])); await unlink(wav);
  console.log("ffmpeg fehlt: Song als assets/musik/tutorial.wav gespeichert. In js/levels.js den Dateinamen anpassen.");
}
