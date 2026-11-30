/* Prüf-Werkzeug (nicht Teil des Spiels): spielt zufällige Charts automatisch durch und sucht Abstürze.
   Im Browser-Konsole (Spiel offen, im Hauptmenü):
     const t = await import("/werkzeuge/chart-test.js");
     await t.fuzz({ runs: 10, seed: 1 })          // zufällige Charts
     await t.playMidi(arrayBuffer)                // ein bestimmtes MIDI durchspielen
   Die Songzeit wird über spiel.test.clock vorgegeben, jedes Bild direkt gezeichnet (spiel.test.frame). */
import { AC, initAudio, stopAudio } from "/js/audio.js";
import { press, release, start, toMenu } from "/js/game.js";
import { keyOf } from "/js/helpers.js";
import { NOTE, midiLevel } from "/js/midi.js";
import * as S from "/js/state.js";

/* ---------- MIDI schreiben (Format 0, eine Spur «Chart») ---------- */
const DIV = 96;
export function writeMidi(notes, bpm = 120) {             // notes: [{ key, beat, len }]
  const ev = [];
  for (const n of notes) { ev.push([Math.round(n.beat * DIV), 0x90, n.key, 100]); ev.push([Math.round((n.beat + n.len) * DIV), 0x80, n.key, 0]); }
  ev.sort((a, b) => a[0] - b[0] || (a[1] === 0x80 ? -1 : 1));
  const tr = [], vlq = v => { const b = [v & 127]; while ((v >>= 7)) b.unshift((v & 127) | 128); return b; };
  const name = [..."Chart"].map(c => c.charCodeAt(0)), us = Math.round(60e6 / bpm);
  tr.push(0, 0xFF, 0x03, name.length, ...name, 0, 0xFF, 0x51, 3, us >> 16 & 255, us >> 8 & 255, us & 255);
  let last = 0;
  for (const [tick, st, key, vel] of ev) { tr.push(...vlq(tick - last), st, key, vel); last = tick; }
  tr.push(0, 0xFF, 0x2F, 0);
  const u32 = v => [v >>> 24, v >> 16 & 255, v >> 8 & 255, v & 255];
  return new Uint8Array([..."MThd"].map(c => c.charCodeAt(0)).concat(u32(6), [0, 0, 0, 1, DIV >> 8, DIV & 255], [..."MTrk"].map(c => c.charCodeAt(0)), u32(tr.length), tr)).buffer;
}

/* ---------- zufälliges Chart: alle Notenarten, auch schräge Fälle ---------- */
export function randomChart(seed, beats = 64) {
  let s = seed * 9301 + 49297; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
  const notes = [], play = ["left", "right", "destroy", "splitL", "splitR", "d", "f", "j", "k", "counterL", "counterR", "counterX"];
  const spans = ["qte", "ambush", "fall", "duel", "finisher", "dual", "drop", "build", "circle", "approach", "silhouette", "flyby", "wing"];
  for (let i = 0; i < 1 + rnd() * 5; i++) { const b = Math.floor(rnd() * beats); notes.push({ key: NOTE[pick(spans)], beat: b, len: 2 + Math.floor(rnd() * 14) }); }
  for (let b = 2; b < beats; b += pick([0.5, 1, 1, 2])) {
    const len = rnd() < 0.2 ? 1 + Math.floor(rnd() * 4) : 0.25;               // manchmal lang = Halten
    notes.push({ key: NOTE[pick(play)], beat: b, len });
    if (rnd() < 0.1) notes.push({ key: NOTE[pick(play)], beat: b, len: 0.25 });  // zwei gleichzeitig
  }
  return { midi: writeMidi(notes, 100 + Math.floor(rnd() * 80)), notes };
}

/* ---------- ein Level automatisch spielen ---------- */
const wait = () => new Promise(r => setTimeout(r, 0));
export async function playLevel(level, { style = "perfekt", seed = 1, step = 1 / 30 } = {}) {
  let s = seed * 7 + 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  initAudio();
  level.buffer = level.buffer || AC.createBuffer(1, Math.ceil(AC.sampleRate * ((level.notes.at(-1)?.t || 0) + 6)), AC.sampleRate);
  const clock = spiel.test.clock; clock.t = -3;
  try {
    start(level);
    const plan = new Map(), down = new Map();               // Note -> geplante Zeit; Taste -> Loslassen um
    for (const n of S.run.notes) {
      if (style === "schlampig" && rnd() < 0.25) continue;  // verpasst
      plan.set(n, n.t + (style === "perfekt" ? 0 : (rnd() - 0.5) * 0.16));
    }
    for (let t = -3, i = 0; S.state !== "over" && S.state !== "menu" && t < S.run.endAt + 3; t += step, i++) {
      clock.t = t;
      for (const [key, until] of down) if (t >= until) { down.delete(key); S.held[key] = false; release(key, 0); }
      for (const [n, at] of plan) if (t >= at) {
        plan.delete(n); const key = keyOf(n);
        S.held[key] = true; press(key, 0);
        down.set(key, n.dur ? at + n.dur : t + step);
      }
      if (style === "chaos" && rnd() < 0.15) { const key = "DFJKX"[Math.floor(rnd() * 5)]; S.held[key] = true; press(key, 0); down.set(key, t + rnd() * 0.5); }
      if (S.state === "pause") S.setState("play");
      spiel.test.frame(performance.now());
      if (i % 20 === 0) await wait();
    }
    return { ok: true, ende: S.state };
  } catch (e) {
    return { ok: false, zeit: clock.t, fehler: e.message, stelle: (e.stack || "").split("\n").slice(0, 5).join(" | ") };
  } finally {
    clock.t = null; for (const k in S.held) S.held[k] = false;
    try { toMenu(); } catch (e) { S.setRun(null); S.setState("menu"); } S.setView(null); stopAudio();
  }
}
export async function playMidi(buffer, opts) { return playLevel(midiLevel(buffer), opts); }

export async function fuzz({ runs = 10, seed = 1, styles = ["perfekt", "schlampig", "chaos"] } = {}) {
  const found = [];
  for (let r = 0; r < runs; r++) {
    const chart = randomChart(seed + r);
    let level; try { level = midiLevel(chart.midi); } catch (e) { found.push({ seed: seed + r, beimLesen: e.message }); continue; }
    for (const style of styles) {
      const res = await playLevel(level, { style, seed: seed + r });
      if (!res.ok) found.push({ seed: seed + r, style, ...res });
    }
  }
  return found;
}
