/* ================= MENÜS: Startbildschirm und Level-Auswahl =================
   Startbildschirm: eigenes Pixelbild (js/startbild.js), Titel RESONANCE, links die Liste.
   «Eigene Songs» öffnet js/eigenesongs.js (eigene Lieder, nicht im Story-Modus). «Eigene Songs» und «Map Editor»
   erscheinen nur im Dev-Modus (DEV in js/state.js: nur mit ?dev in der Adresse).
   «Spielen» öffnet die Level-Auswahl (Ansicht "levels", Aufstiegs-Karte in js/levelkarte.js). Die Einstellungen stehen in js/settingsview.js,
   die gemeinsamen Bausteine (Liste, Tasten-Kappen, Fusszeile) in js/ui.js. */
import { CFG } from "./config.js";
import { TUTORIAL } from "./levels.js";
import { startLevel } from "./loader.js";
import { openSettings, startCalibration } from "./settingsview.js";
import { openSongs } from "./eigenesongs.js";
import { drawStartScreen } from "./startbild.js";
import { LEFT, asApp, box, canFullscreen, isIOS, text, toggleFullscreen } from "./stage.js";
import { TOUCH } from "./keys.js";
import { DEV, buttons, message, setMessage, setView } from "./state.js";
import { UI, caption, footer, mark, menuList, version } from "./ui.js";

export const openLevels = () => { setMessage(""); setView("levels"); };
export const playTutorial = () => startLevel(TUTORIAL.id);

/* ---------- Startbildschirm ---------- */
export function drawMenu() {
  drawStartScreen(performance.now() / 1000);
  text("RESONANCE", 22, 15, 3.6, "left", undefined, UI.ink, { title: true, glow: true });   // Titel in Jura, leuchtend
  box(22, 42, 186, 0.8, UI.ink); box(22, 44.2, 180, 0.35, UI.line); mark(204, 40.6);
  menuList("main", [
    { label: "SPIELEN", action: openLevels },
    ...(DEV ? [                                                // nur im Dev-Modus (js/state.js)
      { label: "EIGENE SONGS", action: openSongs },
      { label: "MAP EDITOR", action: () => { location.href = "editor.html?dev"; } }
    ] : []),
    { label: "EINSTELLUNGEN", action: openSettings },
    { label: "SYNCHRONISIEREN", action: startCalibration }
  ], 22, 64, { w: 100 });
  if (message) text(message, 24, 150, 0.7, "left", 272, UI.accent);
  footer([["ENTER", "AUSWÄHLEN"]]);
  version(CFG.version);
  if (TOUCH && !asApp()) touchScreenHint();
}
/* Handy: Vollbild-Knopf oben links; auf dem iPhone (kein Vollbild im Browser) ein Hinweis auf den Home-Bildschirm */
function touchScreenHint() {
  if (canFullscreen() && !document.fullscreenElement) {
    const x = LEFT() + 6, y = 5, s = 7;
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + s, y, -1, 1], [x, y + s, 1, -1], [x + s, y + s, -1, -1]]) { box(Math.min(cx, cx + dx * 2.5), cy - (dy < 0 ? 0.6 : 0), 2.5, 0.6, UI.ink); box(cx - (dx < 0 ? 0.6 : 0), Math.min(cy, cy + dy * 2.5), 0.6, 2.5, UI.ink); }
    text("VOLLBILD", x + s + 4, y + 1.6, 0.42, "left", undefined, UI.muted, { track: 0.18 });
    buttons.push({ x: x - 4, y: y - 4, w: s + 44, h: s + 8, action: toggleFullscreen });
  } else if (isIOS()) caption("VOLLBILD: TEILEN → ZUM HOME-BILDSCHIRM", 168);
}

/* ---------- Level wählen: die Aufstiegs-Karte steht in js/levelkarte.js ---------- */
export { drawLevelMap as drawLevels, mapKey as levelKey } from "./levelkarte.js";
