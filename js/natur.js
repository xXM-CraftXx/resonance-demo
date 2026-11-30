/* ================= NATUR-KLÄNGE: Fluss, Wind, Grillen, Donner =================
   Läuft auf dem Titelbildschirm (leise unter der Menümusik): der Fluss rauscht und gluckert, Wind streicht,
   nachts zirpen Grillen, und zu jedem Blitz am fernen Gipfel schlägt der Donner dumpf ein und grollt nach.
   thunder() wird auch im Sturmgipfel benutzt. Alles live erzeugt (Platzhalter), Lautstärke = Regler «Effekte». */
import { AC, initAudio, master } from "./audio.js";
import { lightningAt } from "./startbild.js";
import { volFx } from "./settings.js";
import { state, view } from "./state.js";

const RUMBLE = 0.35;                                      // Grollen auf dem Titelbildschirm im Verhältnis zum Schlag
const LOUD = 0.6;                                         // Gesamtlautstärke der Natur-Klänge (leise unter der Musik)
let noise = null;
function noiseBuffer() {                                   // 3 s Rauschen, rosa gefärbt (weicher als weisses)
  if (noise && noise.sampleRate === AC.sampleRate) return noise;
  const n = AC.sampleRate * 3; noise = AC.createBuffer(2, n, AC.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = noise.getChannelData(c); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.02) * 2.2; }
  }
  return noise;
}
function loop(dest, type, freq, q, vol) {                  // endloses Rauschen durch einen Filter
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuffer(); s.loop = true; s.loopStart = Math.random(); f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(dest); s.start(AC.currentTime, Math.random() * 2);
  return { s, f, g };
}
function lfo(param, rate, depth) {                         // langsames Schwanken eines Werts
  const o = AC.createOscillator(), d = AC.createGain(); o.frequency.value = rate; d.gain.value = depth;
  o.connect(d).connect(param); o.start(); return o;
}

/* ---------- Donner: Krachen (nur nah) und langes, rollendes Grollen ---------- */
export function thunder(when, vol = 1, near = false, dest = null, thud = false) {   // thud = dumpfer Schlag sofort (fern, aber zum Blitz passend)
  if (!AC) return;
  const out = dest || ambient?.out; if (!out) return;
  const t = Math.max(AC.currentTime, when);
  if (near) {                                              // Krachen
    const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
    s.buffer = noiseBuffer(); f.type = "bandpass"; f.frequency.value = 1400; f.Q.value = 0.6;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + 0.4);
  }
  if (thud) {                                              // tiefer Schlag: kurzes, dumpfes Aufbäumen
    const o = AC.createOscillator(), og = AC.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.5);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.7 * vol, t + 0.02); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(og).connect(out); o.start(t); o.stop(t + 0.75);
  }
  const s = AC.createBufferSource(), lp = AC.createBiquadFilter(), lp2 = AC.createBiquadFilter(), g = AC.createGain(), len = 3 + Math.random() * 1.5;
  const rv = thud ? vol * RUMBLE : vol;                   // Grollen: beim fernen Donner leiser als der Schlag
  s.buffer = noiseBuffer(); s.loop = true; lp.type = lp2.type = "lowpass"; lp.frequency.value = near ? 260 : 150; lp2.frequency.value = near ? 200 : 120;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * rv, t + (thud || near ? 0.06 : 0.25));
  for (let k = 1; k <= 4; k++) {                           // rollt mehrmals nach
    const at = t + 0.25 + k * len / 5;
    g.gain.linearRampToValueAtTime((0.35 + Math.random() * 0.5) * rv * (1 - k * 0.15), at - 0.15); g.gain.linearRampToValueAtTime((0.7 - k * 0.12) * rv, at);
  }
  g.gain.exponentialRampToValueAtTime(0.0001, t + len + 1.2);
  s.connect(lp).connect(lp2).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + len + 1.3);
}

/* ---------- Umgebung auf dem Titelbildschirm ---------- */
let ambient = null, nextPlip = 0, nextChirp = 0, lastFlash = false;
function start() {
  const out = AC.createGain(); out.gain.value = 0.0001; out.connect(master);
  out.gain.exponentialRampToValueAtTime(Math.max(0.0001, level()), AC.currentTime + 2);
  const river = AC.createStereoPanner(); river.pan.value = 0.15; river.connect(out);   // der Fluss liegt leicht rechts der Mitte
  const water = loop(river, "bandpass", 520, 0.7, 0.09), babble = loop(river, "bandpass", 2300, 1.2, 0.02);
  const wind = loop(out, "lowpass", 380, 0.5, 0.05);
  const nodes = [water.s, babble.s, wind.s, lfo(babble.g.gain, 0.35, 0.012), lfo(wind.g.gain, 0.06, 0.035), lfo(wind.f.frequency, 0.045, 160), lfo(water.g.gain, 0.21, 0.02)];
  ambient = { out, river, nodes, shown: volFx };
  nextPlip = nextChirp = AC.currentTime + 0.5;
}
function stop() {
  const a = ambient; ambient = null;
  a.out.gain.cancelScheduledValues(AC.currentTime); a.out.gain.setValueAtTime(Math.max(0.0001, a.out.gain.value), AC.currentTime);
  a.out.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + 0.8);
  setTimeout(() => { for (const n of a.nodes) try { n.stop(); } catch (e) {} a.out.disconnect(); }, 900);
}
const level = () => (volFx / 100) ** 2 * LOUD;
function plip(t) {                                         // Wassertropfen: kurzer Ton, der schnell nach unten gleitet
  const o = AC.createOscillator(), g = AC.createGain(), f = 700 + Math.random() * 900;
  o.type = "sine"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.06);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.018, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  o.connect(g).connect(ambient.river); o.start(t); o.stop(t + 0.1);
}
function chirp(t, pan) {                                   // Grille: drei schnelle, hohe Pulse
  const p = AC.createStereoPanner(); p.pan.value = pan; p.connect(ambient.out);
  for (let k = 0; k < 3; k++) {
    const o = AC.createOscillator(), g = AC.createGain(), at = t + k * 0.045;
    o.type = "sine"; o.frequency.value = 4300 + pan * 300;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.006, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
    o.connect(g).connect(p); o.start(at); o.stop(at + 0.04);
  }
}
export function updateNature() {                           // jedes Bild aus main.js
  const want = state === "menu" && !view && AC && AC.state === "running";
  if (want && !ambient) start();
  else if (!want && ambient) stop();
  if (!ambient) return;
  if (volFx !== ambient.shown) { ambient.shown = volFx; ambient.out.gain.cancelScheduledValues(AC.currentTime); ambient.out.gain.setTargetAtTime(Math.max(0.0001, level()), AC.currentTime, 0.2); }
  const now = AC.currentTime;
  while (nextPlip < now + 0.3) { plip(nextPlip); nextPlip += 0.12 + Math.random() * 0.45; }
  while (nextChirp < now + 0.3) { const pan = Math.random() < 0.5 ? -0.7 : 0.6; chirp(nextChirp, pan); if (Math.random() < 0.6) chirp(nextChirp + 0.22, pan); nextChirp += 1.1 + Math.random() * 1.6; }
  /* Donner zum Blitz am Gipfel: der dumpfe Schlag kommt mit dem Aufleuchten, das Grollen rollt danach nach */
  const flash = lightningAt(performance.now() / 1000) > 0;
  if (flash && !lastFlash) { thunder(now + 0.05, 1.6 + Math.random() * 0.5, false, ambient.out, true); }
  lastFlash = flash;
}
/* Der Browser erlaubt Ton erst nach einer Eingabe (wie die Menümusik) */
addEventListener("pointerdown", () => { if (state === "menu") initAudio(); }, true);
