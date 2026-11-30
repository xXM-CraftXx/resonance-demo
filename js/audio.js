/* ================= AUDIO: Song, Effekte, Songzeit ================= */
import { CFG } from "./config.js";
import { userOffset, visualOffset, volFx, volMusic } from "./settings.js";
import { run } from "./state.js";

export let AC = null, bus = null, music = null, sfx = null, noiseBuf = null, source = null, clockOff = 0;
let songLevel = 1;                                       // Song-Pegel als Faktor (playSong, fadeSong)
export let master = null, songDuck = null, songBass = null, songMuffle = null;   // Ausgang (Übersteuerungsschutz), Rush-Effekte und Event-Dämpfer am Song
export function initAudio() {
  if (!AC) {
    AC = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    master = makeLimiter();
  }
  if (AC.state !== "running") AC.resume();
}
function makeLimiter() {                                 // bis 0.85 unverändert, darüber sanft abgerundet statt verzerrt
  const input = AC.createGain(), shaper = AC.createWaveShaper(), curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * 2, a = Math.abs(x);       // die Kurve deckt Pegel bis 2 ab
    curve[i] = Math.sign(x) * (a <= 0.85 ? a : 0.85 + 0.14 * Math.tanh((a - 0.85) / 0.14));
  }
  input.gain.value = 0.5; shaper.curve = curve; input.connect(shaper).connect(AC.destination);
  return input;
}
export function tone(t, type, f, dur, vol, to) {
  const o = AC.createOscillator(), a = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(a).connect(sfx); o.start(t); o.stop(t + dur + 0.02);
}
export function noise(t, dur, vol, hp) {
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), a = AC.createGain();
  s.buffer = noiseBuf; f.type = "highpass"; f.frequency.value = hp;
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(a).connect(sfx); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
export function newBus() {
  bus = AC.createGain(); bus.gain.value = 0.9;
  const comp = AC.createDynamicsCompressor(); bus.connect(comp); comp.connect(master);
  music = AC.createGain(); sfx = AC.createGain(); music.connect(bus); sfx.connect(bus);   // getrennt regelbar
  applyVolume();
}
export function applyVolume() {                          // quadratisch: 50 % klingt etwa halb so laut
  if (bus) { music.gain.value = (volMusic / 100) ** 2; sfx.gain.value = (volFx / 100) ** 2; }
}
export function click(t, soft) {                         // Metronom des Synchronisators, immer hörbar
  const o = AC.createOscillator(), a = AC.createGain();
  o.type = "square"; o.frequency.value = soft ? 880 : 1320;
  a.gain.setValueAtTime(0.25, t); a.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  o.connect(a).connect(bus); o.start(t); o.stop(t + 0.08);
}
/* offset = Songzeit, ab der gespielt wird. gainDb = Song-Pegel, delay = Audio-Versatz aus dem Map-Editor (js/midi.js):
   Bei Songzeit t läuft die Audio-Stelle t − delay, davor ist Stille. */
export function playSong(buffer, startAt, offset = 0, gainDb = 0, delay = 0) {
  source = AC.createBufferSource(); source.buffer = buffer;
  songLevel = Math.pow(10, gainDb / 20);
  const level = AC.createGain(); level.gain.value = songLevel;
  songDuck = AC.createGain(); songBass = AC.createBiquadFilter(); songBass.type = "lowshelf"; songBass.frequency.value = 160; songBass.gain.value = 0;
  songMuffle = AC.createBiquadFilter(); songMuffle.type = "lowpass"; songMuffle.frequency.value = 20000; songMuffle.Q.value = 0.9;
  source.connect(level).connect(songDuck).connect(songBass).connect(songMuffle).connect(music);
  const pos = Math.max(0, offset - delay);
  source.start(Math.max(AC.currentTime, startAt + delay + pos), pos);
}
/* Event beginnt: Song klingt kurz wie durch eine Wand (hold Sekunden), dann öffnet er sich wieder (open Sekunden) */
export function muffleSong(hold, open, amount = 1) {
  if (!songMuffle || amount <= 0) return;
  const f = songMuffle.frequency, now = AC.currentTime, low = 20000 * Math.pow(500 / 20000, Math.min(1, amount));   // amount 1 = 500 Hz
  f.cancelScheduledValues(now); f.setValueAtTime(Math.max(low, f.value), now);
  f.exponentialRampToValueAtTime(low, now + 0.06);
  f.setValueAtTime(low, now + 0.06 + hold);
  f.exponentialRampToValueAtTime(20000, now + 0.06 + hold + open);
}
/* Luftzug eines Schwungs: Rauschen, dessen Tonhöhe von f0 nach f1 gleitet (Swipe, Schwert, Schlag) */
export function sweep(t, dur, f0, f1, vol, q = 1.4) {
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), a = AC.createGain();
  s.buffer = noiseBuf; f.type = "bandpass"; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  a.gain.setValueAtTime(0.001, t); a.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); a.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(a).connect(sfx); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
}
/* «Ansaugen» vor einem Angriff: Rauschen, das in dur Sekunden heller und lauter wird und genau beim Wurf endet */
export function whoosh(dur, vol = 0.12) {
  if (!sfx) return;
  const t = AC.currentTime, end = t + Math.max(0.08, dur);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), a = AC.createGain();
  s.buffer = noiseBuf; f.type = "bandpass"; f.Q.value = 2.2;
  f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(3200, end);
  a.gain.setValueAtTime(0.001, t); a.gain.exponentialRampToValueAtTime(vol, end - 0.01); a.gain.exponentialRampToValueAtTime(0.001, end + 0.05);
  s.connect(f).connect(a).connect(sfx); s.start(t, Math.random() * 0.4); s.stop(end + 0.08);
}
/* Ladegeräusch beim Halten: steigt bis zum Ende der Note an, das Flattern wird schneller.
   strong = Finisher (tiefer Start, lauter). Gibt eine Funktion zurück, die den Ton beendet. */
export function chargeSound(dur, strong) {
  const t = AC.currentTime, end = t + Math.max(0.1, dur), peak = Math.max(0.001, (strong ? 0.2 : 0.12) * CFG.chargeVolume);
  const filter = AC.createBiquadFilter(), pulse = AC.createGain(), out = AC.createGain(), lfo = AC.createOscillator(), depth = AC.createGain();
  const rise = (param, from, to) => { param.setValueAtTime(from, t); param.exponentialRampToValueAtTime(to, end); };
  const oscs = [["sawtooth", 1], ["triangle", 2.01]].map(([type, factor]) => {
    const o = AC.createOscillator(); o.type = type; rise(o.frequency, (strong ? 70 : 140) * factor, (strong ? 700 : 560) * factor);
    o.connect(filter); o.start(t); return o;
  });
  filter.type = "lowpass"; filter.Q.value = 6; rise(filter.frequency, 400, strong ? 5000 : 2800);
  pulse.gain.value = 0.75; depth.gain.value = 0.25; rise(lfo.frequency, 6, strong ? 28 : 18); lfo.connect(depth).connect(pulse.gain); lfo.start(t);
  rise(out.gain, peak * 0.4, peak);
  filter.connect(pulse).connect(out).connect(sfx);
  return () => {
    const now = AC.currentTime, g = out.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now); else g.cancelScheduledValues(now);
    g.setTargetAtTime(0, now, 0.025);                   // kurz ausblenden, sonst knackt es
    for (const o of [...oscs, lfo]) o.stop(now + 0.15);
  };
}
export function syncClock() { clockOff = AC.currentTime - performance.now() / 1000; }
export function boomSound(vol) { tone(AC.currentTime, "sine", 120, 0.7, vol, 28); noise(AC.currentTime, 0.35, vol * 0.5, 120); }
/* was man sieht: gehörte Zeit, minus Ton-Latenz, plus Bild-Latenz (Spiel: run.now + visualOffset, Synchronisator: seenTime) */
export function seenTime(perf = performance.now()) { return heardTime(perf) + (visualOffset - userOffset) / 1000; }
export const testClock = { t: null };                    // nur für Tests (werkzeuge/chart-test.js): feste Songzeit statt der Audio-Uhr
export function songTime(perf = performance.now()) { if (testClock.t !== null) return testClock.t; return heardTime(perf) - run.startAt - userOffset / 1000; }
export function heardTime(perf) {                        // Zeitpunkt auf der Audio-Uhr, der gerade zu hören ist
  const raw = AC.currentTime - performance.now() / 1000;
  if (Math.abs(raw - clockOff) > 0.03) clockOff = raw; else clockOff += (raw - clockOff) * 0.05;
  return perf / 1000 + clockOff - (AC.outputLatency || AC.baseLatency || 0);
}
export function fadeSong(dur) {                          // Song leiert aus (Einsturz)
  if (!source) return;
  const now = AC.currentTime, g = AC.createGain();
  source.disconnect(); source.connect(g).connect(music);
  g.gain.setValueAtTime(songLevel, now); g.gain.linearRampToValueAtTime(0, now + dur);   // vom Song-Pegel aus, kein Sprung
  source.playbackRate.setValueAtTime(1, now); source.playbackRate.linearRampToValueAtTime(0.35, now + dur);
  try { source.stop(now + dur); } catch (e) {}
  source = null;
}
export function stopAudio() {
  if (source) { try { source.stop(); } catch (e) {} source = null; }
  if (bus) { bus.disconnect(); bus = null; }
}
