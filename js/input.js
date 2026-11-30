/* ================= EINGABE: Tastatur und Maus ================= */
import { initAudio } from "./audio.js";
import {
  pause,
  press,
  release,
  restart,
  resume,
  start,
  toMenu,
} from "./game.js";
import { laneOf, mouseKey } from "./keys.js";
import { LEVELS } from "./levels.js";
import { levelKey, openLevels, playTutorial } from "./menu.js";
import { songKey } from "./eigenesongs.js";
import { unlocked } from "./levelkarte.js";
import { resultsDone, skipResults } from "./results.js";
import { startLevel } from "./loader.js";
import { toggleCam } from "./settings.js";
import {
  calibrateKey,
  closeView,
  isWaiting,
  keyInput,
  openSettings,
  settingsKey,
  tap,
  visualKey,
} from "./settingsview.js";
import { listKey, pointer } from "./ui.js";
import { uiClick } from "./klick.js";
import { usedKeyboard } from "./gamepad.js";
import { menuKey } from "./menuhtml.js";
import { pausePage } from "./hud.js";
import { perf } from "./main.js";
import { FULL_W, H, LEFT, W, cv, fullscreen, resize } from "./stage.js";
import { EDITOR_PREVIEW, buttons, held, run, state, view } from "./state.js";

/* Editor-Vorschau: keine Eingaben im Spiel – alles kommt von der Timeline des Map-Editors.
   Die Sperre sitzt in der Capture-Phase von window und läuft damit vor allen Listenern unten. */
if (EDITOR_PREVIEW) {
  for (const type of ["keydown", "keyup", "mousedown", "mouseup", "click", "dblclick", "contextmenu", "touchstart", "touchend", "pointerdown", "pointerup"])
    addEventListener(type, e => { e.stopImmediatePropagation(); if (e.cancelable && !e.type.startsWith("touch")) e.preventDefault(); }, { capture: true });
}
function toCanvas(e) {
  // Mausposition in Bildkoordinaten (320 x 180)
  const r = cv.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * FULL_W()) / r.width + LEFT(),
    ((e.clientY - r.top) * H) / r.height,
  ]; // breite Bildschirme: Rand links abziehen
}
function buttonAt(e) {
  const [x, y] = toCanvas(e);
  return buttons.find(
    (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
  );
}
addEventListener("mousemove", (e) => {
  [pointer.x, pointer.y] = toCanvas(e);
  pointer.moved = true;
}); // Maus wählt Menüeinträge aus
let swallow = false; // dieser Mausklick wurde gerade als Taste belegt
cv.addEventListener("click", (e) => {
  if (state === "over" && !resultsDone()) return skipResults(); // Klick überspringt die Auswertung
  const b = buttonAt(e);
  if (b && !swallow) {
    uiClick("select");
    b.action();
  }
});
/* ---------- Maustasten als Spieltasten (Menüs bedient weiterhin der Linksklick) ---------- */
addEventListener("mousedown", (e) => {
  const k = laneOf(mouseKey(e).code),
    b = buttonAt(e);
  swallow = false;
  if (run && run.preview && state === "play") {
    e.preventDefault();
    return;
  }
  if (k || view === "keys" || e.button >= 3) e.preventDefault(); // kein Autoscroll, kein «Zurück» im Browser
  if (view === "keys") {
    // Linksklick auf einen anderen Knopf bedient den Knopf
    if (isWaiting() && !(e.button === 0 && b && !b.waiting)) {
      keyInput(mouseKey(e));
      swallow = e.button === 0;
    }
    return;
  }
  if (!k) return;
  held[k] = true;
  if (view === "calibrate") {
    if (!b) tap(e.timeStamp);
  } else if (!view && state === "play") press(k, e.timeStamp);
});
addEventListener("mouseup", (e) => {
  if (run && run.preview && state === "play") {
    e.preventDefault();
    return;
  }
  const k = laneOf(mouseKey(e).code);
  if (e.button >= 3) e.preventDefault();
  if (k) {
    held[k] = false;
    release(k, e.timeStamp);
  }
});
addEventListener("contextmenu", (e) => e.preventDefault()); // Rechtsklick gehört dem Spiel
addEventListener("keydown", (e) => {
  if (e.isTrusted) usedKeyboard(); // echte Tastatur: wieder Tastatur-Hinweise (Controller schickt eigene Ereignisse)
  if (e.code === "F3") {
    e.preventDefault();
    perf.on = !perf.on;
    return;
  } // Leistungsanzeige an/aus
  if (run && run.preview && state === "play") {
    e.preventDefault();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (view === "keys") {
    // Tastenbelegung offen: jede Taste geht dorthin
    if (!/^F\d/.test(e.code)) e.preventDefault();
    if (!e.repeat) keyInput(e);
    return;
  }
  const k = laneOf(e.code);
  if (k || e.code === "Enter") e.preventDefault();
  if (e.repeat) return;
  if (k) held[k] = true;
  if (
    state !== "play" &&
    (view || state === "pause") &&
    (e.code === "Escape" || e.code === "Backspace")
  )
    uiClick("back"); // leiser Klick beim Zurückgehen
  if (state !== "play" && state !== "over" && listKey(e.code)) {
    e.preventDefault();
    return;
  } // Menüliste: ↑ ↓ und Enter
  const digit = /^(Digit|Numpad)[0-9]$/.test(e.code)
    ? LEVELS.find((l) => String(l.id) === e.code.slice(-1))
    : null;
  if (view === "levels") {
    // Level-Auswahl: Zahl oder T startet, Esc geht zurück
    if (e.code === "Escape" || e.code === "KeyM" || e.code === "Backspace")
      closeView();
    else if (levelKey(e.code))
      e.preventDefault(); // ← → wählen, Enter spielt
    else if (digit && unlocked(digit.id))
      startLevel(digit.id); // nur freigeschaltete Level
    else if (e.code === "KeyT") playTutorial();
  } else if (view === "songs") {
    // Eigene Songs: ↑ ↓ Enter, Entf löscht, Esc zurück
    if (e.code === "Escape" || e.code === "KeyM" || e.code === "Backspace")
      closeView();
    else if (songKey(e.code)) e.preventDefault();
  } else if (view) {
    // Einstellungen offen: nur deren Tasten
    if (e.code === "KeyM" || e.code === "Escape") closeView();
    else if (view === "settings")
      settingsKey(e.code); // Q / E oder ← / → wechseln den Tab
    else if (view === "visual")
      visualKey(e.code); // Bild-Latenz: ← / → verstellen, Enter fertig
    else if (view === "calibrate") {
      if (k) tap(e.timeStamp);
      else calibrateKey(e.code);
    }
  } else if (state === "play") {
    if (e.code === "KeyP" || e.code === "Escape") pause();
    else if (k) press(k, e.timeStamp);
  } else if (state === "pause") {
    if (menuKey(e.code, pausePage())) return; // ↑ ↓ Enter im HTML-Pausenmenü
    if (e.code === "KeyP" || e.code === "Enter" || e.code === "Escape")
      resume();
    else if (e.code === "KeyR") restart();
    else if (e.code === "KeyM") toMenu();
    else if (e.code === "KeyE") openSettings();
  } else if (state === "over") {
    if (!resultsDone()) {
      if (/^(Enter|Space|KeyR|KeyM|Escape)$/.test(e.code)) skipResults();
    } // Auswertung läuft: überspringen
    else if (e.code === "KeyR" || e.code === "Enter") restart();
    else if (e.code === "KeyM") toMenu();
  } else if (state === "menu") {
    // Hauptmenü (Enter erledigt die Menüliste)
    if (e.code === "KeyT") playTutorial();
    else if (digit && unlocked(digit.id))
      startLevel(digit.id); // nur freigeschaltete Level
    else if (e.code === "KeyK") toggleCam();
    else if (e.code === "KeyE") openSettings();
  }
});
addEventListener("keyup", (e) => {
  if (run && run.preview && state === "play") {
    e.preventDefault();
    return;
  }
  const k = laneOf(e.code);
  if (k) {
    held[k] = false;
    release(k, e.timeStamp);
  }
});
addEventListener("blur", () => {
  if (!EDITOR_PREVIEW) pause();                                // Vorschau: Pause steuert nur der Editor
  for (const k in held) held[k] = false;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !EDITOR_PREVIEW) pause();
});
document.addEventListener("fullscreenchange", () => {
  resize();
  if (!document.fullscreenElement && !EDITOR_PREVIEW) pause();
});
