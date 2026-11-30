/* ================= RUSH: Belohnung für eine Perfekt-Serie =================
   Start nach CFG.rushAt Perfekt in Folge. Er läuft CFG.rushBeats Beats, jedes Perfekt verlängert ihn,
   ein Fehler beendet ihn. Hier stehen die Regeln und die Musik dazu. */
import { AC, master, music, noiseBuf, songBass, songDuck } from "./audio.js";
import { CFG } from "./config.js";
import { ownSound, playSound } from "./sounds.js";
import { run, state } from "./state.js";
import { unlocked } from "./helpers.js";

export const rushLength = () => CFG.rushBeats * run.spb;
/* Gibt es den Rush schon? Im Tutorial erst, wenn die Stimme ihn einführt (js/tutorial.js) */
export const rushOpen = t => !!CFG.rushAt && unlocked("rush", t);
export function chargeRush(t) {                         // bei jedem Perfekt; true = der Rush startet jetzt
  if (!rushOpen(t)) return false;
  if (run.rush) { run.rush.end = Math.min(t + rushLength(), run.rush.end + CFG.rushExtend * run.spb); return false; }
  if (++run.charge < CFG.rushAt) return false;
  run.charge = 0; run.rush = { end: t + rushLength() };
  return true;
}
export function endRush() { if (run.rush) { run.rush = null; playSound("rush_ende"); } }
export function updateRush(t) { if (run.rush && t >= run.rush.end) endRush(); }

/* ---------- Musik: der Song pumpt und bekommt mehr Bass, darüber läuft eine zusätzliche Spur ----------
   Die Spur ist die Datei assets/sounds/rush_levelN, sonst der Platzhalter unten (Schlagzeug, Bass, Akkorde).
   Sie geht am Kompressor vorbei direkt auf den Ausgang, damit der Rush wirklich lauter wird. */
let layer = null;
export function syncRushMusic() {                       // jedes Bild: Musik passend zum Spielstand an oder aus
  const on = !!(run && run.rush) && (state === "play" || state === "pause");
  if (layer && (!on || layer.run !== run)) stopLayer();
  if (!on || state !== "play") return;
  if (!layer) startLayer();
  layer.volume.gain.value = music.gain.value * CFG.rushVolume;     // folgt dem Musik-Regler
  schedule();
}
function startLayer() {
  const now = AC.currentTime, out = AC.createGain(), volume = AC.createGain(), duck = AC.createGain(), file = ownSound("rush_level" + run.level.id);
  out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(1, now + 0.02);
  volume.gain.value = music.gain.value * CFG.rushVolume;
  duck.connect(out); out.connect(volume).connect(master);
  layer = { run, out, volume, duck, source: null, first: true, next: Math.ceil((now - run.startAt) / (run.spb / 4)) };
  songBass.gain.setTargetAtTime(CFG.rushBass, now, 0.04);
  if (file) {                                           // läuft im Gleichschritt mit dem Song, kurze Loops wiederholen sich
    const s = AC.createBufferSource(); s.buffer = file; s.loop = true; s.connect(out);
    s.start(now, Math.max(0, now - run.startAt) % file.duration); layer.source = s;
  } else impact(now);
}
function stopLayer() {
  const now = AC.currentTime;
  layer.out.gain.cancelScheduledValues(now); layer.out.gain.setTargetAtTime(0, now, 0.08);
  if (layer.source) layer.source.stop(now + 0.4);
  songDuck.gain.cancelScheduledValues(now); songDuck.gain.setTargetAtTime(1, now, 0.04);
  songBass.gain.cancelScheduledValues(now); songBass.gain.setTargetAtTime(0, now, 0.12);
  layer = null;
}
function schedule() {                                   // in Sechzehnteln, genau im Takt des Songs
  const step = run.spb / 4;
  for (; run.startAt + layer.next * step < AC.currentTime + 0.2; layer.next++) {
    const t = run.startAt + layer.next * step;
    if (t < AC.currentTime) continue;
    const n = ((layer.next % 16) + 16) % 16, beat = n % 4 === 0;
    if (beat) { pump(songDuck.gain, t); pump(layer.duck.gain, t); }
    if (layer.source) continue;
    if (beat) kick(t);
    if (n === 4 || n === 12) for (const d of [0, 0.011, 0.022]) hiss(t + d, 0.13, 0.22, "bandpass", 1700);
    hiss(t, n % 4 === 2 ? 0.11 : 0.035, n % 4 === 2 ? 0.13 : 0.07, "highpass", 8000);
    if (layer.next % 64 === 0) hiss(t, 1.1, 0.16, "highpass", 4500);
    const chord = chordAt(Math.floor(layer.next / 16));
    if (!chord) continue;
    const [root, third] = chord;
    if (n % 4 >= 2) synth(t, "sawtooth", 36 + root, step * 0.9, 0.3, 700);                                   // Bass auf dem Nachschlag
    synth(t, "square", 72 + root + [0, 7, 12, third, 7, 12, 12 + third, 19][n % 8], step * 0.8, 0.06, 5000);  // Arpeggio
    if (n === 0 || layer.first) for (const iv of [0, third, 7, 12]) for (const cent of [-0.13, 0.13])       // breite Akkorde
      synth(t, "sawtooth", 60 + root + iv + cent, step * (16 - n), 0.035, 3200, true);
    layer.first = false;
  }
}
function chordAt(bar) {                                 // [Grundton 0-11, Terz] laut js/levels.js
  const list = run.level.akkorde, m = list && list.length && /^([A-G])([#b]?)(m?)/.exec(list[((bar % list.length) + list.length) % list.length]);
  if (!m) return null;
  const root = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === "#" ? 1 : m[2] ? -1 : 0) + 12) % 12;
  return [root, m[3] ? 3 : 4];
}
function pump(param, t) {                               // kurz wegducken und bis zum nächsten Beat zurück
  if (!CFG.rushPump) return;
  param.setValueAtTime(1, t); param.linearRampToValueAtTime(1 - Math.min(0.9, CFG.rushPump), t + 0.012);
  param.linearRampToValueAtTime(1, t + run.spb * 0.75);
}
function synth(t, type, note, dur, vol, cutoff, pad) {
  const o = AC.createOscillator(), f = AC.createBiquadFilter(), a = AC.createGain();
  o.type = type; o.frequency.value = 440 * 2 ** ((note - 69) / 12); f.type = "lowpass"; f.frequency.value = cutoff;
  a.gain.setValueAtTime(0.001, t); a.gain.linearRampToValueAtTime(vol, t + 0.008);
  if (pad) a.gain.setValueAtTime(vol, t + Math.max(0.01, dur - 0.05));
  a.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(f).connect(a).connect(layer.duck); o.start(t); o.stop(t + dur + 0.02);
}
function impact(t) {                                    // Einschlag beim Start: tiefer Fall und Becken
  boom(t, 120, 32, 0.9, 0.8); hiss(t, 1.4, 0.35, "highpass", 2500);
}
function kick(t) { boom(t, 170, 46, 0.26, 0.75); }
function boom(t, from, to, dur, vol) {
  const o = AC.createOscillator(), a = AC.createGain();
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.7);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(a).connect(layer.out); o.start(t); o.stop(t + dur + 0.02);
}
function hiss(t, dur, vol, type, freq) {
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), a = AC.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq;
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(a).connect(layer.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
