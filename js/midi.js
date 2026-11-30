/* ================= MIDI LESEN: macht aus der Spur «Chart» ein Level ================= */
import { CFG } from "./config.js";

/* MIDI-Noten (C5 = 60 wie in FL Studio) */
export const NOTE = {
  left: 60, splitL: 61, right: 62, splitR: 63, destroy: 64, qte: 65, ambush: 66, drop: 67, fall: 68, build: 69, duel: 70, dual: 71,
  d: 72, f: 74, j: 76, k: 77, finisher: 78, circle: 79, approach: 80, silhouette: 81, flyby: 82, wing: 83, counterL: 84, counterR: 86, counterX: 88
};
export const PLAY_NOTES = {
  left: { k: "L" }, right: { k: "R" }, destroy: { k: "X" }, splitL: { k: "L", split: true }, splitR: { k: "R", split: true },
  d: { k: "D" }, f: { k: "F" }, j: { k: "J" }, k: { k: "K" }, counterL: { k: "L", counter: true }, counterR: { k: "R", counter: true }, counterX: { k: "X", counter: true }
};
export const EVENT_NOTES = { qte: "classic", ambush: "ambush", fall: "fall", duel: "duel", finisher: "finisher" };
export const TEASER_NOTES = { circle: "circle", approach: "approach", silhouette: "silhouette", flyby: "flyby", wing: "wing" };
export const CHART_SETTINGS = {
  blockSpeed: { 89: "velocity", 90: 125, 91: 150, 92: 175, 93: 200 },
  cameraDistance: { 94: 100, 95: 115, 96: 130, 97: 145, 98: 160 }
};
/* ---------- Map-Datei «.resonance» ----------
   Eine Datei mit allem: Beatmap (MIDI), Song, Pegel und Audio-Versatz. Innen ist es ein normales MIDI mit Zusatzblöcken
   (siehe unten) – umbenannt in .mid öffnet es auch FL Studio. Editor und Spiel nehmen .resonance und .mid an. */
export const MAP_EXT = ".resonance";
export const MAP_TYPE = "application/x-resonance";
export const isMapFile = file => /\.(midi?|resonance)$/i.test(file.name) || /midi|resonance/.test(file.type || "");

/* ---------- Song im MIDI: eine Datei statt zwei ----------
   Der Map-Editor hängt das Audio als eigenen Block «RSau» hinter die Spuren. MIDI-Programme (FL Studio usw.)
   und parseMidi überspringen unbekannte Blöcke, die Datei bleibt also ein normales MIDI.
   Aufbau: "RSau" · Länge (u32) · Typ-Länge (u8) · Typ · Namen-Länge (u16) · Name · Audio-Bytes */
const AUDIO_CHUNK = "RSau";
export function embedAudio(midi, audio, type = "", name = "") {
  const enc = new TextEncoder(), t = enc.encode(type).slice(0, 255), n = enc.encode(name).slice(0, 65535);
  const len = 1 + t.length + 2 + n.length + audio.byteLength;
  const out = new Uint8Array(midi.byteLength + 8 + len), view = new DataView(out.buffer);
  out.set(new Uint8Array(midi), 0);
  let p = midi.byteLength;
  for (const c of AUDIO_CHUNK) out[p++] = c.charCodeAt(0);
  view.setUint32(p, len); p += 4;
  out[p++] = t.length; out.set(t, p); p += t.length;
  view.setUint16(p, n.length); p += 2;
  out.set(n, p); p += n.length;
  out.set(new Uint8Array(audio), p);
  return out.buffer;
}
export function readEmbeddedAudio(buffer) {
  const d = new DataView(buffer), dec = new TextDecoder();
  for (let p = 0; p + 8 <= d.byteLength;) {
    const id = String.fromCharCode(d.getUint8(p), d.getUint8(p + 1), d.getUint8(p + 2), d.getUint8(p + 3));
    const len = d.getUint32(p + 4), start = p + 8;
    if (id === AUDIO_CHUNK && start + len <= d.byteLength) {
      let q = start;
      const tl = d.getUint8(q++), type = dec.decode(new Uint8Array(buffer, q, tl)); q += tl;
      const nl = d.getUint16(q); q += 2;
      const name = dec.decode(new Uint8Array(buffer, q, nl)); q += nl;
      const midi = new Uint8Array(d.byteLength - 8 - len);         // MIDI ohne den Audio-Block
      midi.set(new Uint8Array(buffer, 0, p)); midi.set(new Uint8Array(buffer, start + len), p);
      return { audio: buffer.slice(q, start + len), type, name, midi: midi.buffer };
    }
    p = start + len;
  }
  return null;
}
/* ---------- Zusatzwerte aus dem Map-Editor: je ein eigener Block mit einer Float32-Zahl ----------
   «RSgn» Song-Pegel in dB (Lautstärke normalisieren). Der Song selbst bleibt unverändert, das Spiel regelt beim Abspielen.
   «RSof» Audio-Versatz in Sekunden (Beat-Sync): So viel später startet der Song, damit Takt 1 genau auf einem Schlag liegt. */
function withFloat(midi, id, value) {
  if (!value) return midi;
  const out = new Uint8Array(midi.byteLength + 12), view = new DataView(out.buffer);
  out.set(new Uint8Array(midi), 0);
  [...id].forEach((c, i) => { out[midi.byteLength + i] = c.charCodeAt(0); });
  view.setUint32(midi.byteLength + 4, 4);
  view.setFloat32(midi.byteLength + 8, value);
  return out.buffer;
}
function readFloat(buffer, wanted, min, max) {
  const d = new DataView(buffer);
  for (let p = 0; p + 8 <= d.byteLength;) {
    const id = String.fromCharCode(d.getUint8(p), d.getUint8(p + 1), d.getUint8(p + 2), d.getUint8(p + 3)), len = d.getUint32(p + 4);
    if (id === wanted && len >= 4 && p + 12 <= d.byteLength) {
      const value = d.getFloat32(p + 8);
      return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 0;
    }
    p += 8 + len;
  }
  return 0;
}
export const withGain = (midi, db) => withFloat(midi, "RSgn", db);
export const readGain = buffer => readFloat(buffer, "RSgn", -24, 24);
export const withAudioDelay = (midi, seconds) => withFloat(midi, "RSof", seconds);
export const readAudioDelay = buffer => readFloat(buffer, "RSof", 0, 10);
export function parseMidi(buffer) {
  const d = new DataView(buffer);
  let p = 0;
  const u8 = () => d.getUint8(p++);
  const u16 = () => { p += 2; return d.getUint16(p - 2); };
  const u32 = () => { p += 4; return d.getUint32(p - 4); };
  const tag = () => String.fromCharCode(u8(), u8(), u8(), u8());
  const vlq = () => { let v = 0, b; do { b = u8(); v = v * 128 + (b & 127); } while (b & 128); return v; };
  if (tag() !== "MThd") throw new Error("KEINE MIDI-DATEI");
  const headLen = u32(); u16(); const count = u16(), div = u16(); p += headLen - 6;
  if (div & 0x8000) throw new Error("MIDI-FORMAT NICHT UNTERSTÜTZT");
  const tracks = [], tempos = [];
  for (let n = 0; n < count && p + 8 <= d.byteLength; n++) {
    const id = tag(), len = u32(), end = p + len;
    if (id !== "MTrk") { p = end; n--; continue; }
    const tr = { name: "", notes: [] }, open = {};
    let tick = 0, status = 0;
    while (p < end) {
      tick += vlq();
      let b = d.getUint8(p);
      if (b & 128) p++; else b = status;
      if (b === 0xFF) {
        const type = u8(), l = vlq();
        if (type === 0x51) tempos.push({ tick, us: (u8() << 16) | (u8() << 8) | u8() });
        else if (type === 0x03) { let s = ""; for (let i = 0; i < l; i++) s += String.fromCharCode(u8()); tr.name = s; }
        else p += l;
      } else if (b === 0xF0 || b === 0xF7) { const l = vlq(); p += l; }
      else {
        status = b;
        const kind = b & 0xF0, key = u8(), val = (kind === 0xC0 || kind === 0xD0) ? 0 : u8();
        const id2 = (b & 15) + ":" + key;
        if (kind === 0x90 && val > 0) (open[id2] = open[id2] || []).push({ tick, velocity: val });
        else if ((kind === 0x80 || kind === 0x90) && open[id2] && open[id2].length) {
          const start = open[id2].shift();
          tr.notes.push({ key, channel: b & 15, on: start.tick, off: tick, velocity: start.velocity });
        }
      }
    }
    p = end; tracks.push(tr);
  }
  tempos.sort((a, b) => a.tick - b.tick);
  const seconds = tick => {
    let t = 0, last = 0, us = 500000;
    for (const x of tempos) { if (x.tick >= tick) break; t += (x.tick - last) / div * us / 1e6; last = x.tick; us = x.us; }
    return t + (tick - last) / div * us / 1e6;
  };
  return { tracks, div, tempos, seconds, bpm: 60e6 / (tempos[0] ? tempos[0].us : 500000) };
}
export function midiLevel(buffer) {
  const m = parseMidi(buffer);
  const filled = m.tracks.filter(t => t.notes.length);
  let chosen = filled.find(t => /chart/i.test(t.name));
  if (!chosen && filled.length === 1) chosen = filled[0];
  if (!chosen) throw new Error(filled.length ? "SPUR 'CHART' NICHT GEFUNDEN" : "MIDI HAT KEINE NOTEN");
  const notes = [], events = [], duals = [], teasers = [], parts = [];
  const chartSettings = { blockSpeed: [], cameraDistance: [] };
  const lookup = {};                                    // MIDI-Nummer -> Bedeutung
  for (const [name, def] of Object.entries(PLAY_NOTES)) lookup[NOTE[name]] = def;
  const find = (table, key) => Object.keys(table).find(name => NOTE[name] === key);
  for (const n of chosen.notes) {
    const t = m.seconds(n.on), end = m.seconds(n.off), type = find(EVENT_NOTES, n.key), tease = find(TEASER_NOTES, n.key);
    if (type) { events.push({ start: t, end, type: EVENT_NOTES[type] }); continue; }
    if (tease) { teasers.push({ start: t, end, type: TEASER_NOTES[tease] }); continue; }
    if (n.key === NOTE.dual) { duals.push({ start: t, end }); continue; }
    if (n.key === NOTE.drop || n.key === NOTE.build) { parts.push({ t, end, e: n.key === NOTE.drop ? 1 : 0.55 }); continue; }
    const setting = Object.entries(CHART_SETTINGS).find(([, values]) => values[n.key] !== undefined);
    if (setting) {
      const value = setting[1][n.key] === "velocity" ? 100 + Math.max(0, n.velocity - 100) * 10 : setting[1][n.key];
      chartSettings[setting[0]].push({ start: t, end, value });
      continue;
    }
    const def = lookup[n.key];
    if (!def) continue;
    const long = (n.off - n.on) / m.div > CFG.holdBeats + 0.01;
    notes.push({ t, long, end, ...def });
  }
  if (!notes.length) throw new Error("KEINE NOTEN AUF C5 D5 E5");
  notes.sort((a, b) => a.t - b.t); events.sort((a, b) => a.start - b.start); duals.sort((a, b) => a.start - b.start);
  for (const sections of Object.values(chartSettings)) sections.sort((a, b) => a.start - b.start);
  for (const n of notes) {                              // lange Noten: Halten, im Finisher: Aufladen
    const finisher = n.k === "X" && n.long && events.some(e => e.type === "finisher" && n.t >= e.start - 0.001 && n.t < e.end);
    n.charge = finisher;
    const inside = x => n.t >= x.start - 0.001 && n.t < x.end - 0.001;
    const splitterOnly = duals.some(inside) && !events.some(inside);      // Doppelturm: nur Splitter, kein Halten
    n.dur = n.long && !n.split && !n.counter && !splitterOnly && (finisher || (n.k !== "X" && !"DFJK".includes(n.k))) ? n.end - n.t : 0;
    delete n.long; delete n.end;
  }
  /* Intensität für die Kamera: G5 = Drop, A5 = Aufbau, Event = angespannt, sonst ruhig */
  const edges = [0, ...parts.flatMap(p => [p.t, p.end]), ...events.flatMap(q => [q.start, q.end])].sort((a, b) => a - b);
  const sections = edges.map(t => {
    const inside = p => t >= p.t - 0.001 && t < p.end - 0.001;
    const q = events.some(q => t >= q.start - 0.001 && t < q.end - 0.001);
    return { t, e: q ? 0.7 : Math.max(0.25, ...parts.filter(inside).map(p => p.e)) };
  });
  const storm = events.some(e => e.type !== "classic");
  return { name: "EIGENES LEVEL", theme: storm ? "sturm" : "wald", bpm: m.bpm, notes, events, duals, teasers, sections, chartSettings, gainDb: readGain(buffer), audioDelay: readAudioDelay(buffer) };
}

/* ---------- MIDI prüfen: findet typische Fehler im Chart (beim Import von eigenen Songs) ----------
   Gibt kurze Warnungen zurück (leer = alles gut). Das Spiel läuft trotzdem, aber diese Stellen tun nicht, was man will.
   Häufigster Fehler: Event- oder Doppelturm-Noten nur kurz angetippt statt über den ganzen Abschnitt gezogen. */
export function checkLevel(level) {
  const out = [], spb = 60 / level.bpm, time = t => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
  const inside = (n, x) => n.t >= x.start - 0.001 && n.t < x.end - 0.001;
  const list = (items, text) => { const at = [...new Set(items.map(time))]; if (at.length) out.push(text + " (" + at.slice(0, 4).join(", ") + (at.length > 4 ? " …" : "") + ")"); };
  const NAMES = { classic: "WÄCHTER", ambush: "HINTERHALT", fall: "TURM KIPPT", duel: "DUELL", finisher: "FINISHER" };
  list(level.events.filter(e => e.end - e.start < spb * 0.9).map(e => e.start), "EVENT-NOTEN ZU KURZ – SIE MÜSSEN SO LANG SEIN WIE DAS EVENT");
  list(level.events.filter(e => e.end - e.start >= spb * 0.9 && !level.notes.some(n => inside(n, e))).map(e => e.start), "EVENT OHNE SPIEL-NOTEN DARIN");
  list((level.duals || []).filter(d => d.end - d.start < spb * 0.9).map(d => d.start), "DOPPELTURM-NOTEN (B5) ZU KURZ – ÜBER DEN GANZEN ABSCHNITT ZIEHEN");
  for (const [name, text] of [["blockSpeed", "BLOCKTEMPO"], ["cameraDistance", "KAMERA-ABSTAND"]]) {
    const sections = level.chartSettings?.[name] || [];
    list(sections.filter(s => s.end - s.start < spb * 0.9).map(s => s.start), text + "-ABSCHNITT ZU KURZ – ÜBER DEN GANZEN BEREICH ZIEHEN");
    let end = -Infinity; const overlaps = [];
    for (const s of sections) { if (s.start < end - 0.001) overlaps.push(s.start); end = Math.max(end, s.end); }
    list(overlaps, text + "-ABSCHNITTE ÜBERLAPPEN");
  }
  list(level.notes.filter(n => "DFJK".includes(n.k) && !(level.duals || []).some(d => inside(n, d))).map(n => n.t), "D/F/J/K-NOTEN AUSSERHALB VOM DOPPELTURM");
  list(level.notes.filter(n => n.counter && !level.events.some(e => e.type !== "classic" && e.type !== "fall" && inside(n, e))).map(n => n.t), "KONTER-NOTEN AUSSERHALB EINES BOSS-EVENTS");
  list(level.events.filter(e => e.type === "finisher" && e.end - e.start >= spb * 0.9 && !level.notes.some(n => n.charge && inside(n, e))).map(e => e.start), NAMES.finisher + " OHNE LANGE E5-NOTE (AUFLADEN)");
  const end = Math.max(level.notes.length ? level.notes[level.notes.length - 1].t : 0,
    ...Object.values(level.chartSettings || {}).flat().map(s => s.end));
  if (level.buffer && end > level.buffer.duration) out.push("NOTEN NACH DEM ENDE DES SONGS (" + time(end) + ")");
  return out;
}
