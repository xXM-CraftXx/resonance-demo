import { parseMidi } from "./midi.js";

// Eine Spur pro Bedeutung: Die Spur bestimmt, welche Note beim Klicken entsteht.
// kind "play" = Spiel-Note (kurz), "section" = Abschnitts-Note (Länge = Abschnitt).
export const LANES = [
  { id: "f", label: "F · LINKS", group: "play", kind: "play", keys: [60, 61], color: "#78d8ff" },
  { id: "j", label: "J · RECHTS", group: "play", kind: "play", keys: [62, 63], color: "#6fa8ff" },
  { id: "x", label: "X · ZERSTÖREN", group: "play", kind: "play", keys: [64], color: "#ffa36b" },
  { id: "dtd", label: "DT · D", group: "dt", kind: "play", keys: [72], color: "#cf9aff" },
  { id: "dtf", label: "DT · F", group: "dt", kind: "play", keys: [74], color: "#cf9aff" },
  { id: "dtj", label: "DT · J", group: "dt", kind: "play", keys: [76], color: "#cf9aff" },
  { id: "dtk", label: "DT · K", group: "dt", kind: "play", keys: [77], color: "#cf9aff" },
  { id: "konter", label: "KONTER", group: "dt", kind: "play", keys: [84, 86, 88], color: "#ff8fa6" },
  { id: "events", label: "EVENTS", group: "section", kind: "section", keys: [65, 66, 68, 70, 78], color: "#ff748f" },
  { id: "dual", label: "DOPPELTURM", group: "section", kind: "section", keys: [71], color: "#cf9aff" },
  { id: "mood", label: "STIMMUNG", group: "section", kind: "section", keys: [67, 69, 79, 80, 81, 82, 83], color: "#ffd36b" },
  { id: "speed", label: "BLOCKTEMPO", group: "section", kind: "section", keys: [89, 90, 91, 92, 93], color: "#7ce6b2" },
  { id: "camera", label: "KAMERA", group: "section", kind: "section", keys: [94, 95, 96, 97, 98], color: "#a9aaff" },
  { id: "other", label: "ANDERE MIDI", group: "other", kind: "other", keys: [], color: "#aeb8cc" }
];

export const NOTE_LABELS = {
  60: "F – LINKS", 61: "F – SPLITTER", 62: "J – RECHTS", 63: "J – SPLITTER", 64: "X – ZERSTÖREN",
  65: "WÄCHTER", 66: "HINTERHALT", 67: "DROP", 68: "TURM KIPPT", 69: "AUFBAU", 70: "DUELL", 71: "DOPPELTURM",
  72: "D", 74: "F", 76: "J", 77: "K", 78: "FINISHER",
  79: "SCHATTEN", 80: "ANNÄHERUNG", 81: "SILHOUETTE", 82: "VORBEIFLUG", 83: "FLÜGEL",
  84: "KONTER LINKS", 86: "KONTER RECHTS", 88: "KONTER ZERSTÖREN",
  89: "TEMPO GENAU", 90: "TEMPO 1,25×", 91: "TEMPO 1,5×", 92: "TEMPO 1,75×", 93: "TEMPO 2×",
  94: "KAMERA 1×", 95: "KAMERA 1,15×", 96: "KAMERA 1,3×", 97: "KAMERA 1,45×", 98: "KAMERA 1,6×"
};

const laneOf = key => LANES.find(lane => lane.keys.includes(key)) || LANES[LANES.length - 1];
const vlq = value => {
  let n = Math.max(0, Math.round(value)), bytes = [n & 127];
  while ((n >>= 7)) bytes.unshift((n & 127) | 128);
  return bytes;
};
const u32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255];
const ascii = text => [...text].map(char => char.charCodeAt(0));

export function readChart(buffer) {
  const parsed = parseMidi(buffer), filled = parsed.tracks.filter(track => track.notes.length);
  const track = filled.find(item => /chart/i.test(item.name)) || (filled.length === 1 ? filled[0] : null);
  if (!track) throw new Error(filled.length ? "Spur „Chart“ nicht gefunden" : "MIDI enthält keine Noten");
  return {
    division: parsed.div,
    bpm: parsed.bpm,
    tempos: parsed.tempos.map(t => ({ ...t })),
    notes: track.notes.map(note => ({ ...note })),
    duration: Math.max(0, ...track.notes.map(note => note.off))
  };
}

export function secondsAtTick(tick, chart) {
  let seconds = 0, last = 0, us = 500000;
  for (const tempo of chart.tempos) {
    if (tempo.tick >= tick) break;
    seconds += (tempo.tick - last) / chart.division * us / 1e6;
    last = tempo.tick; us = tempo.us;
  }
  return seconds + (tick - last) / chart.division * us / 1e6;
}

export function tickAtSeconds(seconds, chart) {
  let elapsed = 0, last = 0, us = 500000;
  for (const tempo of chart.tempos) {
    if (tempo.tick <= last) { us = tempo.us; continue; }
    const span = (tempo.tick - last) / chart.division * us / 1e6;
    if (seconds <= elapsed + span) return Math.round(last + (seconds - elapsed) * 1e6 * chart.division / us);
    elapsed += span; last = tempo.tick; us = tempo.us;
  }
  return Math.round(last + (seconds - elapsed) * 1e6 * chart.division / us);
}

export function laneFor(key) { return laneOf(key).id; }
export function labelFor(key) { return NOTE_LABELS[key] || "MIDI " + key; }

export function exportChart(chart) {
  const division = Math.round(chart.division);
  if (division < 1 || division > 0x7fff) throw new Error("Ungültige MIDI-Auflösung");
  const events = [{ tick: 0, order: 0, bytes: [0xff, 0x03, 5, ...ascii("Chart")] }];
  const tempos = chart.tempos.length ? chart.tempos : [{ tick: 0, us: 500000 }];
  for (const tempo of tempos) {
    const us = Math.round(tempo.us);
    if (!Number.isInteger(tempo.tick) || tempo.tick < 0 || us < 1 || us > 0xffffff) throw new Error("Ungültiger MIDI-Tempo-Marker");
    events.push({ tick: tempo.tick, order: 0, bytes: [0xff, 0x51, 3, us >>> 16 & 255, us >>> 8 & 255, us & 255] });
  }
  for (const note of chart.notes) {
    const channel = Math.max(0, Math.min(15, Math.round(note.channel || 0)));
    const key = Math.round(note.key), velocity = Math.max(1, Math.min(127, Math.round(note.velocity || 100)));
    if (!Number.isInteger(note.on) || !Number.isInteger(note.off) || note.on < 0 || note.off <= note.on || key < 0 || key > 127)
      throw new Error("Ungültige MIDI-Note");
    events.push({ tick: note.on, order: 2, bytes: [0x90 | channel, key, velocity] });
    events.push({ tick: note.off, order: 1, bytes: [0x80 | channel, key, 0] });
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const track = []; let last = 0;
  for (const event of events) { track.push(...vlq(event.tick - last), ...event.bytes); last = event.tick; }
  track.push(0, 0xff, 0x2f, 0);
  return new Uint8Array([
    ...ascii("MThd"), ...u32(6), 0, 0, 0, 1, division >>> 8, division & 255,
    ...ascii("MTrk"), ...u32(track.length), ...track
  ]).buffer;
}

export function laneForKey(key) { return laneOf(key); }

/* ---------- Beat-Sync: Tempo und ersten Taktschlag eines Songs erkennen ----------
   1. Onsets: Wo setzen neue Töne ein? Spectral Flux (Zunahme der Lautstärke je Frequenz) mit einer FFT.
   2. Tempo grob per Autokorrelation (bevorzugt 70–180 BPM), dann fein per Kammfilter über den ganzen Song.
   3. Phase: Wo liegen die Schläge? Taktanfang = die betonteste von vier Schlag-Positionen.
   Ergebnis: { bpm, downbeat (Sek. im Audio), beat (Sek. erster Schlag), confidence 0–1 } */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = -2 * Math.PI / len, wr = Math.cos(angle), wi = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
function onsetEnvelope(buffer) {
  const step = buffer.sampleRate > 30000 ? 2 : 1, rate = buffer.sampleRate / step;   // auf ~22 kHz reduzieren
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const length = Math.floor(buffer.length / step), mono = new Float32Array(length);
  for (const data of channels) for (let i = 0; i < length; i++) mono[i] += data[i * step] / channels.length;
  const size = 512, hop = 256, frames = Math.max(0, Math.floor((length - size) / hop));
  const window = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / size));
  const re = new Float32Array(size), im = new Float32Array(size), prev = new Float32Array(size / 2), flux = new Float32Array(frames);
  const low = new Float32Array(frames), lowBins = Math.max(2, Math.round(180 / (rate / size)));   // Bass bis ~180 Hz (Kick-Drum)
  for (let f = 0; f < frames; f++) {
    const start = f * hop;
    for (let i = 0; i < size; i++) { re[i] = mono[start + i] * window[i]; im[i] = 0; }
    fft(re, im);
    let sum = 0;
    for (let k = 1; k < size / 2; k++) {
      const mag = Math.log1p(100 * Math.hypot(re[k], im[k])), diff = mag - prev[k];
      if (diff > 0) { sum += diff; if (k <= lowBins) low[f] += diff; }
      prev[k] = mag;
    }
    flux[f] = sum;
  }
  // Langsamen Pegel abziehen (gleitender Mittelwert über ~0,4 s), nur Anstiege behalten
  const radius = Math.round(0.2 * rate / hop), env = new Float32Array(frames);
  let acc = 0;
  for (let f = 0; f < Math.min(frames, radius); f++) acc += flux[f];
  for (let f = 0; f < frames; f++) {
    if (f + radius < frames) acc += flux[f + radius];
    if (f - radius - 1 >= 0) acc -= flux[f - radius - 1];
    const count = Math.min(frames - 1, f + radius) - Math.max(0, f - radius) + 1;
    env[f] = Math.max(0, flux[f] - acc / count);
  }
  return { env, low, fps: rate / hop, latency: size / 2 / rate };   // latency: Frame-Mitte statt Frame-Anfang
}
function sampleAt(env, position) {
  const i = Math.floor(position), t = position - i;
  return i + 1 < env.length ? env[i] * (1 - t) + env[i + 1] * t : 0;
}
function combScore(env, period, phaseSteps = 48) {
  let best = -1, bestPhase = 0, total = 0;
  for (let s = 0; s < phaseSteps; s++) {
    const phase = s / phaseSteps * period;
    let sum = 0, count = 0;
    for (let p = phase; p < env.length - 1; p += period) { sum += sampleAt(env, p); count++; }
    const score = count ? sum / count : 0;
    total += score;
    if (score > best) { best = score; bestPhase = phase; }
  }
  return { score: best, phase: bestPhase, mean: total / phaseSteps };
}
export function detectBeat(buffer) {
  const { env, low, fps, latency } = onsetEnvelope(buffer);
  if (env.length < fps * 8) throw new Error("Song zu kurz für die Beat-Erkennung");
  // 1. Grob: Autokorrelation, gewichtet zu üblichen Tempi (um 120 BPM)
  const minLag = Math.floor(fps * 60 / 200), maxLag = Math.ceil(fps * 60 / 60);
  let bestLag = minLag, bestValue = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < env.length; i++) sum += env[i] * env[i + lag];
    const bpm = 60 * fps / lag, weight = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    const value = sum / (env.length - lag) * weight;
    if (value > bestValue) { bestValue = value; bestLag = lag; }
  }
  // 2. Fein: Kammfilter über den ganzen Song, ±4 % in 0,02-BPM-Schritten
  const rough = 60 * fps / bestLag;
  let best = { bpm: rough, score: -1, phase: 0, mean: 1 };
  for (let bpm = rough * 0.96; bpm <= rough * 1.04; bpm += 0.02) {
    const result = combScore(env, 60 * fps / bpm);
    if (result.score > best.score) best = { bpm, ...result };
  }
  // Viele Songs haben ganzzahlige BPM: runden, wenn das praktisch gleich gut passt
  const rounded = Math.round(best.bpm), roundedResult = combScore(env, 60 * fps / rounded);
  if (Math.abs(rounded - best.bpm) < 0.3 && roundedResult.score >= best.score * 0.95) best = { bpm: rounded, ...roundedResult };
  // 3. Taktanfang: Die Kick-Drum (Bass) liegt meist auf Schlag 1 und 3, die Snare auf 2 und 4.
  //    Darum zählt hier nur der Bass: Welches Paar (1+3 oder 2+4) ist stärker? Zwischen 1 und 3 entscheidet der kleinere Versatz.
  const period = 60 * fps / best.bpm, strength = [0, 0, 0, 0];
  let index = 0;
  for (let p = best.phase; p < low.length - 1; p += period, index++) strength[index % 4] += sampleAt(low, p);
  const beat = best.phase / fps + latency, spb = period / fps, bar = 4 * spb;
  // Versatz, den ein Taktanfang an dieser Position bräuchte (fast 0 zählt als 0)
  const delayFor = i => { const d = (bar - (beat + i * spb) % bar) % bar; return d > bar - 0.025 ? 0 : d; };
  const pairA = strength[0] + strength[2], pairB = strength[1] + strength[3];
  const candidates = pairA > pairB * 1.1 ? [0, 2] : pairB > pairA * 1.1 ? [1, 3] : [0, 1, 2, 3];
  // Wo die Musik zum ersten Mal deutlich einsetzt, ist meistens Takt 1
  const sorted = Float32Array.from(env).sort(), loud = sorted[Math.floor(sorted.length * 0.95)] * 0.3;
  const firstFrame = env.findIndex(v => v > loud);
  const firstIndex = ((Math.round((firstFrame - best.phase) / period) % 4) + 4) % 4;
  const downIndex = candidates.includes(firstIndex) ? firstIndex : candidates.reduce((a, b) => (delayFor(b) < delayFor(a) ? b : a));
  return {
    bpm: Math.round(best.bpm * 100) / 100,
    beat,
    downbeat: beat + downIndex * spb,
    strength: strength.map(s => Math.round(s / Math.max(...strength) * 100) / 100),
    confidence: Math.max(0, Math.min(1, (best.score / Math.max(1e-9, best.mean) - 1) / 1.5))
  };
}

/* Lautheit eines Songs in dB (vereinfacht nach LUFS: 400-ms-Blöcke, leise Stellen werden ausgeblendet).
   Ergebnis: { loudness, peak } in dB relativ zur Vollaussteuerung. */
export function measureLoudness(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const block = Math.max(1, Math.round(buffer.sampleRate * 0.4)), energies = [];
  let peak = 0;
  for (let start = 0; start + block <= buffer.length; start += block) {
    let sum = 0;
    for (const data of channels) {
      for (let i = start; i < start + block; i += 2) {           // jedes zweite Sample reicht und spart Zeit
        const s = data[i]; sum += s * s;
        const a = s < 0 ? -s : s; if (a > peak) peak = a;
      }
    }
    energies.push(sum / (block / 2) / channels.length);
  }
  const db = e => 10 * Math.log10(Math.max(e, 1e-12));
  const mean = list => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
  const loud = energies.filter(e => db(e) > -70);                // Stille ignorieren
  const gate = db(mean(loud)) - 10;                              // relativ leise Stellen ignorieren
  const gated = loud.filter(e => db(e) > gate);
  return { loudness: db(mean(gated.length ? gated : loud)), peak: 20 * Math.log10(Math.max(peak, 1e-6)) };
}
