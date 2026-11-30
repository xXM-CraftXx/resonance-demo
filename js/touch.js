/* ================= HANDY-STEUERUNG: Tippen statt Tasten =================
   Schaltet sich auf Geräten mit Touchscreen als Haupteingabe von selbst ein (Test am PC: index.html?touch).
   Das Bild ist in gleich breite Zonen geteilt:
     ein Turm:   links = F (linke Spur) · Mitte = X (Zerstören) · rechts = J (rechte Spur)   (je ein Drittel)
     Doppelturm: D · F · J · K   (je ein Viertel)
   Finger draufhalten = Taste halten (Halte-Klötze). Oben in der Mitte: Pause.
   Menüs bedient man durch Antippen (wie mit der Maus). */
import { TOUCH } from "./keys.js";
import { pause, press, release } from "./game.js";
import { tap } from "./settingsview.js";
import { FULL_W, H, LEFT, W, asApp, box, cv, fullscreen, g } from "./stage.js";
import { held, run, state, view } from "./state.js";
import { UI, capWidth, keyCap } from "./ui.js";
import { laneColor, keyName } from "./keys.js";

/* Alle Zonen gleich breit. Im Doppelturm gibt es keine Zerstören-Klötze, darum dort keine Mitte.
   (Kommt in einem neuen Level doch ein X-Klotz im Doppelturm vor: hier ["X", …] ergänzen.) */
export const ZONES = {
  single: [["F", 1 / 3], ["X", 2 / 3], ["J", 1]],          // [Spur, rechte Grenze]: Drittel
  dual: [["D", 0.25], ["F", 0.5], ["J", 0.75], ["K", 1]]    // Viertel
};
const PAUSE = { x: W / 2, y: 7, r: 10 };                    // Pausen-Knopf oben in der Mitte (Bildkoordinaten)
const dual = () => !!run && run.stacks.length > 1;
const zones = () => ZONES[dual() ? "dual" : "single"];
function laneAt(fx) { for (const [lane, edge] of zones()) if (fx <= edge) return lane; return "J"; }

const active = new Map();                                    // Finger -> Spur
function pos(t) { const r = cv.getBoundingClientRect(); return [(t.clientX - r.left) / r.width, (t.clientY - r.top) / r.height]; }
if (TOUCH) {
  /* Vollbild: schon beim ersten Antippen (der Browser erlaubt es nur direkt nach einer Berührung) */
  let asked = false;
  addEventListener("touchend", () => { if (!asked && !asApp()) { asked = true; fullscreen(); } }, true);
  cv.addEventListener("touchstart", e => {
    const playing = state === "play" && !view, calibrating = view === "calibrate";
    if (!playing && !calibrating) return;                    // Menüs: das Antippen wird zum Klick
    e.preventDefault();
    for (const t of e.changedTouches) {
      const [fx, fy] = pos(t);
      if (calibrating) { tap(e.timeStamp); continue; }
      if (Math.abs(fx * W - PAUSE.x) < PAUSE.r && fy * H < PAUSE.y + PAUSE.r) { pause(); continue; }
      const lane = laneAt(fx);
      active.set(t.identifier, lane); held[lane] = true; press(lane, e.timeStamp);
    }
  }, { passive: false });
  const end = e => {
    for (const t of e.changedTouches) {
      const lane = active.get(t.identifier); if (!lane) continue;
      active.delete(t.identifier);
      if (![...active.values()].includes(lane)) { held[lane] = false; release(lane, e.timeStamp); }
    }
  };
  cv.addEventListener("touchend", end); cv.addEventListener("touchcancel", end);
}

/* Anzeige im Spiel: feine Trennlinien unten, die Spur als Kappe, und der Pausen-Knopf */
export function drawTouch() {
  if (!TOUCH || state !== "play") return;
  g.save();
  let from = 0;
  for (const [lane, edge] of zones()) {
    const x0 = LEFT() + from * FULL_W(), x1 = LEFT() + edge * FULL_W(), cx = (x0 + x1) / 2;   // Zonen über die ganze Breite
    if (from > 0) { g.globalAlpha = 0.22; box(x0 - 0.25, H - 30, 0.5, 22, UI.ink); }
    g.globalAlpha = held[lane] ? 0.9 : 0.35;
    const label = keyName(lane), w = capWidth(label);
    keyCap(label, cx - w / 2, H - 20);
    if (held[lane]) { g.globalAlpha = 0.12; g.fillStyle = laneColor(lane); g.fillRect(x0, H - 34, x1 - x0, 34); }
    from = edge;
  }
  g.globalAlpha = 0.7;                                       // Pause: zwei Striche
  box(PAUSE.x - 2.2, PAUSE.y - 3, 1.4, 6, UI.ink); box(PAUSE.x + 0.8, PAUSE.y - 3, 1.4, 6, UI.ink);
  g.restore();
}
