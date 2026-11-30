/* ================= MENÜ-KLICKS: leise, kurz, minimalistisch =================
   uiClick("move")   Auswahl wechselt (Pfeiltasten, Maus, Regler)
   uiClick("select") bestätigen (Enter, Klick)
   uiClick("back")   zurück (ESC)
   Lautstärke = Regler «Effekte». */
import { AC, master } from "./audio.js";
import { volFx } from "./settings.js";

const LOUD = 0.9;
let last = 0;
function blip(t, f0, f1, dur, vol, out) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = "triangle"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.01);
}
export function uiClick(kind = "move") {
  if (!AC || AC.state !== "running" || !master) return;
  const now = AC.currentTime;
  if (kind === "move" && now - last < 0.035) return;     // bei schnellem Scrollen nicht rattern
  last = now;
  const out = AC.createGain(), hp = AC.createBiquadFilter();
  out.gain.value = (volFx / 100) ** 2 * LOUD; hp.type = "highpass"; hp.frequency.value = 600;
  out.connect(hp).connect(master);
  if (kind === "select") { blip(now, 1500, 1400, 0.03, 0.05, out); blip(now + 0.045, 2300, 2200, 0.045, 0.045, out); }
  else if (kind === "back") blip(now, 1300, 850, 0.05, 0.045, out);
  else blip(now, 2600, 2100, 0.018, 0.035, out);
  setTimeout(() => out.disconnect(), 300);
}
