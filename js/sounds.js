/* ================= SPIEL-SOUNDS =================
   Jeder Sound hat einen Platzhalter (hier im Code erzeugt).
   Liegt in assets/sounds/ eine Datei mit gleichem Namen (.wav, .ogg oder .mp3), wird diese gespielt. */
import { AC, noise, sfx, sweep, tone } from "./audio.js";
import { CFG } from "./config.js";

const arpeggio = (t, notes, gap, vol) => notes.forEach((f, i) => tone(t + i * gap, "triangle", f, 0.18, vol));
const PLACEHOLDER = {
  treffer_perfekt: (t, side, level, r) => {                       // heller Ting, wird mit jeder Stufe höher und voller
    const full = level / Math.max(1, CFG.perfectSteps.length - 1);   // 0 = erster Treffer, 1 = oberste Stufe
    tone(t, "sine", 1760 * r, 0.22 + 0.12 * full, 0.14); tone(t, "sine", 2637 * r, 0.16, 0.08 * (1 - 0.5 * full)); tone(t, "triangle", 880 * r, 0.08, 0.1);
    if (level >= 2) tone(t + 0.045, "sine", 1760 * r * 1.5, 0.18, 0.035 + 0.025 * full);   // Nachklang eine Quinte höher
    if (level >= 4) tone(t, "triangle", 440 * r, 0.2, 0.09);                              // Fundament
    if (full >= 1) noise(t, 0.12, 0.05, 7000);                                            // Glitzern ganz oben
  },
  treffer_gut: t => { tone(t, "triangle", 230, 0.09, 0.26, 140); noise(t, 0.025, 0.07, 900); },                                           // Holz-Tock
  treffer_knapp: (t, side) => tone(t, "triangle", side === "L" ? 520 : 660, 0.07, 0.14),
  kombo_1: t => arpeggio(t, [660, 880, 1320], 0.07, 0.13),
  kombo_2: t => arpeggio(t, [660, 880, 1109, 1320], 0.065, 0.14),
  kombo_3: t => { arpeggio(t, [660, 880, 1109, 1320, 1760], 0.06, 0.15); noise(t + 0.2, 0.5, 0.07, 5000); },
  kombo_ende: t => { tone(t, "square", 440, 0.12, 0.06, 330); tone(t + 0.11, "square", 311, 0.28, 0.06, 150); },
  rush_start: t => { tone(t, "sawtooth", 180, 0.5, 0.07, 1400); arpeggio(t + 0.1, [880, 1109, 1320, 1760, 2217], 0.055, 0.12); noise(t + 0.35, 0.6, 0.08, 4000); },
  rush_ende: t => { tone(t, "sine", 880, 0.45, 0.12, 220); noise(t, 0.25, 0.04, 2500); },
  /* Quicktime-Events: jede Aktion klingt anders */
  aktion_block: t => {                                                    // Parieren: kurzer Luftzug, dann heller Metall-Klang mit dumpfem Schlag
    sweep(t, 0.08, 900, 4200, 0.22, 1.2);
    tone(t + 0.02, "sine", 190, 0.14, 0.3, 60);
    [[1870, 0.32, 0.07], [2790, 0.22, 0.05], [4020, 0.14, 0.04]].forEach(([f, d, v]) => tone(t + 0.02, "sine", f, d, v));   // unharmonisch = Metall
    noise(t + 0.02, 0.05, 0.22, 3500);
  },
  aktion_halten: t => { noise(t, 0.04, 0.14, 2500); tone(t, "sawtooth", 150, 0.35, 0.13, 520); tone(t + 0.03, "sine", 520, 0.35, 0.14, 1040); },   // Schild fährt hoch
  aktion_gehalten: t => { arpeggio(t, [784, 1175], 0.07, 0.15); noise(t + 0.07, 0.2, 0.05, 6000); },                                     // gelöst
  aktion_konter: t => {                                                   // Kontern: schwerer Schwung, Klinge trifft, Wucht im Bauch
    sweep(t, 0.16, 400, 5200, 0.32, 1.6);
    tone(t + 0.06, "sine", 140, 0.32, 0.4, 38); noise(t + 0.06, 0.18, 0.22, 250);
    [[1480, 0.4, 0.08], [2217, 0.3, 0.06], [3322, 0.2, 0.05]].forEach(([f, d, v]) => tone(t + 0.06, "triangle", f, d, v));
    tone(t + 0.06, "sawtooth", 600, 0.12, 0.06, 120);
  },
  treffer_gegner: (t, side, level, r, strong) => {                        // Gegenschlag kommt beim Gegner an
    tone(t, "sine", strong ? 110 : 160, strong ? 0.4 : 0.2, strong ? 0.36 : 0.2, 35); noise(t, strong ? 0.25 : 0.12, strong ? 0.2 : 0.12, 400);
    tone(t, "square", strong ? 240 : 320, 0.08, 0.06, 90);
  },
  aktion_fangen: t => { tone(t, "sine", 210, 0.16, 0.34, 85); tone(t, "triangle", 523, 0.08, 0.14); noise(t, 0.07, 0.07, 400); },         // weich aufgefangen
  aktion_zerschmettern: t => { tone(t, "square", 120, 0.28, 0.16, 40); noise(t, 0.3, 0.26, 700); [3100, 2400, 1900].forEach((f, i) => tone(t + 0.03 + i * 0.045, "triangle", f, 0.09, 0.08)); },   // Splittern
  aktion_finale: t => { tone(t, "sine", 150, 0.7, 0.36, 32); noise(t, 0.45, 0.24, 200); arpeggio(t + 0.06, [440, 659, 880, 1319], 0.05, 0.12); },   // grosser Schlag
  aktion_finisher: t => { tone(t, "sine", 130, 1.1, 0.5, 24); tone(t, "sawtooth", 900, 0.5, 0.12, 70); noise(t, 0.8, 0.3, 120); arpeggio(t + 0.1, [587, 880, 1175, 1760, 2349], 0.06, 0.13); }
};
const TRACKS = [1, 2, 3, 4].map(n => "rush_level" + n);   // Musikspuren: nur als Datei, den Platzhalter macht rush.js
export const SOUND_NAMES = [...Object.keys(PLACEHOLDER), ...TRACKS];

const own = {};                                          // eigene, geladene Dateien
export const ownSound = name => own[name];
let loading = null;
export function loadSounds() {                           // einmal pro Seitenaufruf, braucht den AudioContext
  return loading || (loading = (async () => {
    try {
      const res = await fetch("assets/sounds/");         // Ordnerliste des lokalen Servers
      if (!res.ok) return;
      const list = await res.text();
      await Promise.all(SOUND_NAMES.map(async name => {
        const hit = list.match(new RegExp('["/>](' + name + "\\.(?:wav|ogg|mp3))", "i"));
        if (!hit) return;
        try { own[name] = await AC.decodeAudioData(await (await fetch("assets/sounds/" + hit[1])).arrayBuffer()); }
        catch (e) { console.warn("Sound nicht lesbar: " + hit[1]); }
      }));
    } catch (e) {}
  })());
}
export function playSound(name, side, level = 0, extra) {   // level = Stufe beim Stapeln (nur treffer_perfekt), extra = z. B. starker Treffer
  const steps = CFG.perfectSteps, i = Math.min(level, steps.length - 1), rate = 2 ** (steps[i] / 12);
  if (!own[name]) return PLACEHOLDER[name](AC.currentTime, side, i, rate, extra);
  const s = AC.createBufferSource(); s.buffer = own[name]; s.playbackRate.value = rate; s.connect(sfx); s.start();
}
