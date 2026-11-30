/* ================= CONTROLLER (Gamepad, z. B. Xbox oder PlayStation) =================
   Wird jedes Bild abgefragt (main.js). Belegung nach dem Standard-Layout des Browsers:
     Spiel, ein Turm:   LB = links (F) · RB = rechts (J) · A = Zerstören (X)   (auch: X / B, Steuerkreuz ← →)
     Spiel, Doppelturm: LT · LB · RB · RT = D · F · J · K (von aussen nach innen)
     Start = Pause
     Menüs: Steuerkreuz oder linker Stick = Pfeiltasten, A = bestätigen, B = zurück, Y = nochmal, X = Menü, Y = nochmal (eigene Songs: löschen)
   Sobald der Controller benutzt wird, zeigen Hinweise und Klötze die Controller-Tasten (runde Knöpfe). */
import { pause, press, release } from "./game.js";
import { PAD } from "./keys.js";
import { tap } from "./settingsview.js";
import { held, state, view } from "./state.js";
import { hints } from "./ui.js";

const B = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  SELECT: 8,
  START: 9,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
};
const LANE = {
  [B.LT]: "D",
  [B.LB]: "F",
  [B.RB]: "J",
  [B.RT]: "K",
  [B.A]: "X",
  [B.X]: "F",
  [B.B]: "J",
  [B.LEFT]: "F",
  [B.RIGHT]: "J",
};
const MENU = {
  [B.A]: "Enter",
  [B.B]: "Escape",
  [B.Y]: "KeyR",
  [B.X]: "KeyM",
  [B.START]: "Escape",
};
const DIRS = {
  [B.UP]: "ArrowUp",
  [B.DOWN]: "ArrowDown",
  [B.LEFT]: "ArrowLeft",
  [B.RIGHT]: "ArrowRight",
};
const REPEAT = { first: 0.38, next: 0.11 }; // Halten im Menü: erst nach 0,38 s, dann alle 0,11 s

const was = new Set(),
  lanes = new Map(); // gedrückte Knöpfe, Knopf -> Spur
let repeatAt = 0,
  dirHeld = null;
export let pad = null; // der zuletzt benutzte Controller (für Vibration)

function key(code, type = "keydown") {
  dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
}
function activate() {
  if (!PAD.on) {
    PAD.on = true;
    hints.controller = true;
  }
}

export function updateGamepad() {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = [...list].find((g) => g && g.connected);
  if (!gp) return;
  const now = performance.now() / 1000,
    playing = state === "play" && !view,
    calibrating = view === "calibrate";
  const down = new Set();
  gp.buttons.forEach((b, i) => {
    if (b.pressed || b.value > 0.5) down.add(i);
  });
  /* linker Stick als Steuerkreuz (nur Menüs) */
  const [ax, ay] = gp.axes,
    stick =
      Math.abs(ax) > 0.55 || Math.abs(ay) > 0.55
        ? Math.abs(ax) > Math.abs(ay)
          ? ax < 0
            ? B.LEFT
            : B.RIGHT
          : ay < 0
            ? B.UP
            : B.DOWN
        : null;
  if (stick !== null && !playing) down.add(stick);
  for (const i of down)
    if (!was.has(i)) {
      // neu gedrückt
      activate();
      pad = gp;
      if (playing) {
        if (i === B.START) {
          pause();
          continue;
        }
        const lane = LANE[i];
        if (lane) {
          lanes.set(i, lane);
          held[lane] = true;
          press(lane, performance.now());
        }
      } else if (calibrating && LANE[i]) tap(performance.now());
      else if (DIRS[i]) {
        key(DIRS[i]);
        dirHeld = i;
        repeatAt = now + REPEAT.first;
      } else if (MENU[i]) key(MENU[i]);
    }
  for (const i of was)
    if (!down.has(i)) {
      // losgelassen
      const lane = lanes.get(i);
      if (lane) {
        lanes.delete(i);
        if (![...lanes.values()].includes(lane)) {
          held[lane] = false;
          release(lane, performance.now());
        }
      }
      if (i === dirHeld) dirHeld = null;
    }
  if (dirHeld !== null && down.has(dirHeld) && now >= repeatAt && !playing) {
    key(DIRS[dirHeld]);
    repeatAt = now + REPEAT.next;
  } // Halten: wiederholen
  was.clear();
  for (const i of down) was.add(i);
}
/* Tastatur oder Maus benutzt: wieder Tastatur-Hinweise zeigen */
export function usedKeyboard() {
  if (PAD.on) {
    PAD.on = false;
    hints.controller = false;
  }
}
