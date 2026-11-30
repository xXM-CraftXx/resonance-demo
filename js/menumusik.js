/* ================= MENÜMUSIK: Platzhalter mit dem Resonance-Thema =================
   Ruhig und abenteuerlich: weiche Flächen, ein klingendes Arpeggio, eine Flöten-Melodie mit Echo,
   im zweiten Durchgang ein leiser Herzschlag. d-Moll wie Level 1, 76 BPM, 16 Takte, läuft in Schleife.
   Alles wird live mit Web Audio erzeugt. Liegt in assets/musik/ eine Datei «menu» (.ogg, .mp3 oder .wav),
   wird stattdessen diese in Schleife gespielt.
   Die Musik läuft im Startbildschirm, in der Level-Auswahl und in den Einstellungen,
   nicht im Synchronisator und nicht im Spiel. */
import { AC, initAudio, master } from "./audio.js";
import { volMusic } from "./settings.js";
import { state, view } from "./state.js";

const BPM = 76, BEAT = 60 / BPM, BAR = BEAT * 4, BARS = 16;
const LOUD = 1.4;                                         // Gesamtlautstärke der Menümusik
const hz = m => 440 * 2 ** ((m - 69) / 12);

/* Akkorde: einer pro Takt, wie im Song von Level 1 (Wurzelwald): Dm – Bb – F – C. [Grundton (MIDI), Moll?] */
const CHORDS = [[62, 1], [58, 0], [65, 0], [60, 0]];
const chordAt = bar => CHORDS[bar % CHORDS.length];

/* Das Thema aus dem Wurzelwald-Song (Refrain), ruhiger gespielt. d-Moll.
   [MIDI-Ton, Start in Sechzehnteln, Länge in Sechzehnteln]  C5 = 72, D5 = 74, E5 = 76, F5 = 77, G5 = 79, A5 = 81, C6 = 84, D6 = 86
   Takt 1–4: das Thema wie im Song. Takt 5–8: Variation, greift höher und führt in die Schleife zurück. */
const MELODY = [
  [74, 0, 6], [77, 6, 2], [81, 8, 8],                         // Takt 1  Dm   D – F – A
  [79, 16, 6], [77, 22, 2], [74, 24, 8],                      // Takt 2  Bb   G – F – D
  [72, 32, 4], [74, 36, 4], [77, 40, 4], [81, 44, 4],         // Takt 3  F    C – D – F – A
  [79, 48, 12], [76, 60, 4],                                  // Takt 4  C    G – E
  [74, 64, 6], [77, 70, 2], [81, 72, 4], [84, 76, 4],         // Takt 5  Dm   wie Takt 1, dann höher
  [86, 80, 6], [84, 86, 2], [81, 88, 4], [79, 92, 4],         // Takt 6  Bb
  [77, 96, 4], [79, 100, 4], [81, 104, 4], [84, 108, 4],      // Takt 7  F
  [79, 112, 10], [76, 122, 6]                                 // Takt 8  C    offen, zurück zum Anfang
];
/* in Schlägen; die Schleife spielt das Thema zweimal (16 Takte), beim zweiten Mal mit Herzschlag */
const THEME = [0, 32].flatMap(at => MELODY.map(([m, s, l]) => [m, at + s / 4, l / 4]));

/* ---------- Instrumente ---------- */
let out = null, wet = null, echo = null, nextBar = 0, nextTime = 0, file = null, fileSource = null;
function env(t, vol, attack, hold, release) {             // Hüllkurve: einblenden, halten, ausklingen
  const a = AC.createGain();
  a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(vol, t + attack);
  a.gain.setValueAtTime(vol, t + attack + hold); a.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  return a;
}
function osc(type, f, t, end, dest, detune = 0) {
  const o = AC.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
  o.connect(dest); o.start(t); o.stop(end + 0.05); return o;
}
function send(node, dry, wetAmount, echoAmount = 0) {     // trocken, Hall und Echo
  const d = AC.createGain(); d.gain.value = dry; node.connect(d).connect(out);
  const w = AC.createGain(); w.gain.value = wetAmount; node.connect(w).connect(wet);
  if (echoAmount) { const e = AC.createGain(); e.gain.value = echoAmount; node.connect(e).connect(echo); }
}
function pad(t, notes, dur) {                             // weiche Fläche: zwei leicht verstimmte Sägezähne, stark gefiltert
  const f = AC.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1100, t + dur / 2); f.frequency.linearRampToValueAtTime(600, t + dur);
  const a = env(t, 0.022, 1.4, dur - 1.4, 2.2); f.connect(a); send(a, 0.6, 0.7);
  for (const m of notes) { osc("sawtooth", hz(m), t, t + dur + 2.2, f, -7); osc("sawtooth", hz(m), t, t + dur + 2.2, f, 7); }
}
function bass(t, m, dur) {
  const a = env(t, 0.16, 0.08, dur - 0.6, 1.2); send(a, 1, 0.15);
  osc("sine", hz(m), t, t + dur + 1.2, a);
}
function pluck(t, m, vol) {                               // Arpeggio: kurzer, klingender Anschlag
  const f = AC.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.6);
  const a = env(t, vol, 0.005, 0.02, 0.9); f.connect(a); send(a, 0.55, 0.6, 0.35);
  osc("triangle", hz(m), t, t + 1, f); osc("sine", hz(m + 12), t, t + 1, f);
}
function flute(t, m, dur) {                               // Melodie: weiche, gedämpfte Flöte mit sanftem Vibrato
  const end = t + dur + 0.9;
  const a = env(t, 0.085, 0.14, Math.max(0.05, dur - 0.25), 0.8); send(a, 0.7, 0.75, 0.25);
  const warm = AC.createBiquadFilter(); warm.type = "lowpass"; warm.frequency.value = Math.min(1500, hz(m) * 1.6); warm.Q.value = 0.3; warm.connect(a);   // nimmt das Schrille weg
  const body = AC.createGain(); body.gain.value = 0.85; body.connect(warm);
  const edge = AC.createGain(); edge.gain.value = 0.18; edge.connect(warm);
  const o = osc("sine", hz(m), t, end, body), o2 = osc("triangle", hz(m), t, end, edge);   // vor allem Sinus, nur wenig Dreieck
  const air = AC.createBufferSource(), band = AC.createBiquadFilter(), breath = env(t, 0.006, 0.08, Math.max(0.05, dur - 0.2), 0.5);   // leiser Atem
  air.buffer = noiseBuffer(); band.type = "bandpass"; band.frequency.value = hz(m) * 2; band.Q.value = 1.2;
  air.connect(band).connect(breath).connect(warm); air.start(t, Math.random()); air.stop(end);
  const lfo = AC.createOscillator(), depth = AC.createGain(); lfo.frequency.value = 4.3;
  depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(hz(m) * 0.003, t + Math.min(0.9, dur));
  lfo.connect(depth); depth.connect(o.frequency); depth.connect(o2.frequency); lfo.start(t); lfo.stop(end);
}
function heartbeat(t, vol) {                              // leiser, tiefer Schlag
  const a = env(t, vol, 0.005, 0.05, 0.5); send(a, 1, 0.2);
  const o = osc("sine", 90, t, t + 0.6, a); o.frequency.exponentialRampToValueAtTime(42, t + 0.35);
}
function shaker(t, vol) {
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), len = 0.08;
  s.buffer = noiseBuffer(); f.type = "highpass"; f.frequency.value = 6500;
  const a = env(t, vol, 0.01, 0.01, len); s.connect(f).connect(a); send(a, 0.8, 0.3);
  s.start(t, Math.random()); s.stop(t + len + 0.1);
}
let noiseBuf = null;
function noiseBuffer() {
  if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return noiseBuf;
}

/* ---------- Ein Takt ---------- */
function scheduleBar(bar, t) {
  const [root, minor] = chordAt(bar), third = minor ? 3 : 4, second = bar >= 8;   // zweiter Teil: etwas mehr Bewegung
  pad(t, [root, root + third, root + 7, root + 12], BAR); bass(t, root - 24, BAR);
  const arp = [0, 7, 12, 12 + third, 19, 12 + third, 12, 7];
  arp.forEach((iv, i) => pluck(t + i * BEAT / 2, root + iv, (i % 2 ? 0.035 : 0.05) * (second ? 1 : 0.8)));
  if (second) {
    heartbeat(t, 0.22); heartbeat(t + BEAT * 2.5, 0.14);
    for (let i = 0; i < 4; i++) shaker(t + (i + 0.5) * BEAT, 0.02);
  }
  const from = bar * 4, to = from + 4;
  for (const [m, b, l] of THEME) if (b >= from && b < to) flute(t + (b - from) * BEAT, m, l * BEAT);
}

/* ---------- Start, Stopp, Lautstärke ---------- */
function build() {
  out = AC.createGain(); out.gain.value = 0.0001; out.connect(master);
  wet = AC.createConvolver(); wet.buffer = hall(3.2); wet.connect(out);
  echo = AC.createDelay(2); echo.delayTime.value = BEAT * 0.75;   // punktierte Achtel
  const fb = AC.createGain(), tone = AC.createBiquadFilter(); fb.gain.value = 0.38; tone.type = "lowpass"; tone.frequency.value = 2400;
  echo.connect(tone).connect(fb).connect(echo); tone.connect(out); tone.connect(wet);
}
function hall(sec) {                                      // Hall: rauschendes, abklingendes Echo in Stereo
  const n = Math.floor(AC.sampleRate * sec), b = AC.createBuffer(2, n, AC.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.6; }
  return b;
}
const level = () => (volMusic / 100) ** 2 * LOUD;
function start() {
  build();
  out.gain.setValueAtTime(0.0001, AC.currentTime); out.gain.exponentialRampToValueAtTime(Math.max(0.0001, level()), AC.currentTime + 2.5);
  if (file) { fileSource = AC.createBufferSource(); fileSource.buffer = file; fileSource.loop = true; fileSource.connect(out); fileSource.start(); }
  nextBar = 0; nextTime = AC.currentTime + 0.1; shownVolume = volMusic;
}
function stop() {
  const o = out, src = fileSource; out = null; fileSource = null;
  o.gain.cancelScheduledValues(AC.currentTime); o.gain.setValueAtTime(Math.max(0.0001, o.gain.value), AC.currentTime);
  o.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + 0.8);
  setTimeout(() => { o.disconnect(); if (src) try { src.stop(); } catch (e) {} }, 900);
}
let shownVolume = -1;
export function updateMenuMusic() {                       // jedes Bild aus main.js
  const want = state === "menu" && view !== "calibrate" && view !== "visual" && AC && AC.state === "running";
  if (want && !out) start();
  else if (!want && out) stop();
  if (!out) return;
  if (volMusic !== shownVolume) {   // Lautstärke folgt dem Regler
    shownVolume = volMusic; out.gain.cancelScheduledValues(AC.currentTime); out.gain.setTargetAtTime(Math.max(0.0001, level()), AC.currentTime, 0.2);
  }
  if (file) return;
  while (nextTime < AC.currentTime + 0.6) { scheduleBar(nextBar, nextTime); nextBar = (nextBar + 1) % BARS; nextTime += BAR; }
}
/* Der Browser erlaubt Ton erst nach einer Eingabe: der erste Klick oder Tastendruck im Menü startet die Musik */
const wake = () => { if (state === "menu") initAudio(); };
addEventListener("pointerdown", wake, true); addEventListener("keydown", wake, true);

/* Eigene Datei: assets/musik/menu.ogg / .mp3 / .wav */
(async () => {
  try {
    const list = await (await fetch("assets/musik/")).text(), hit = list.match(/["/>](menu\.(?:ogg|mp3|wav))/i);
    if (!hit) return;
    const data = await (await fetch("assets/musik/" + hit[1])).arrayBuffer();
    const decode = () => AC ? AC.decodeAudioData(data).then(b => { file = b; }) : setTimeout(decode, 500);
    decode();
  } catch (e) {}
})();
