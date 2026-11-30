/* ================= IMPACT FRAMES: kurze Standbilder im Anime-Stil bei grossen Treffern =================
   Hier steht, WANN und WIE LANGE ein Bild erscheint. Gezeichnet wird es in world.js.
   Zum Schutz vor zu schnellem Blitzen liegt zwischen zwei Impacts immer mindestens CFG.impactGap. */
import { CFG } from "./config.js";
import { impactFx } from "./settings.js";

/* je Bild: [Dauer in Sekunden, Farben vertauscht]; lines = Speedlines, star = Grösse des Einschlags */
const KINDS = {
  klein: { frames: [[0.07, false]], lines: 0.5, star: 0.05, colors: "hit" },
  mittel: {
    frames: [
      [0.07, false],
      [0.06, true],
    ],
    lines: 0.75,
    star: 0.09,
    colors: "hit",
  },
  gross: {
    frames: [
      [0.08, true],
      [0.12, false],
      [0.08, true],
    ],
    lines: 1,
    star: 0.16,
    colors: "hit",
  },
  schaden: {
    frames: [
      [0.07, false],
      [0.06, true],
    ],
    lines: 0.85,
    star: 0.07,
    colors: "damage",
  },
  rang: {
    frames: [
      [0.08, false],
      [0.09, true],
      [0.06, false],
    ],
    lines: 1,
    star: 0.16,
    colors: "hit",
  }, // Ergebnis: gezeichnet (results.js)
};
let active = null,
  last = -Infinity;
const clock = () => performance.now() / 1000;
export function impactFrame(kind, point) {
  // point = Ort in der Welt, dort laufen die Linien zusammen
  const now = clock();
  if (!impactFx || !CFG.impactLength || now - last < CFG.impactGap)
    return false;
  last = now;
  active = {
    ...KINDS[kind],
    point: point.clone(),
    start: now,
    seed: Math.random() * 100,
  };
  return true;
}
export function currentImpact() {
  // was jetzt zu zeichnen ist, oder null
  if (!active) return null;
  let age = (clock() - active.start) / CFG.impactLength;
  for (let i = 0; i < active.frames.length; i++) {
    const [dur, flip] = active.frames[i];
    if (age < dur || (i === 0 && !active.shown)) {
      // das erste Bild erscheint immer, auch bei einem Ruckler
      active.shown = true;
      const [dark, light] = CFG.impactColors[active.colors];
      return {
        key: active.seed + ":" + i,
        point: active.point,
        dark: flip ? light : dark,
        light: flip ? dark : light,
        lines: active.lines,
        star: active.star,
        seed: active.seed + i,
      };
    }
    age -= dur;
  }
  return (active = null);
}
export function clearImpact() {
  active = null;
}
/* Für gezeichnete Impact Frames (Rang im Ergebnis): welches Bild bei diesem Alter dran ist, mit Farben, sonst null */
export function impactFrameAt(kind, age) {
  if (!impactFx || !CFG.impactLength || age < 0) return null;
  const k = KINDS[kind];
  age /= CFG.impactLength;
  for (let i = 0; i < k.frames.length; i++) {
    const [dur, flip] = k.frames[i];
    if (age < dur) {
      const [dark, light] = CFG.impactColors[k.colors];
      return { i, dark: flip ? light : dark, light: flip ? dark : light };
    }
    age -= dur;
  }
  return null;
}
