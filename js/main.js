/* ================= START UND HAUPTSCHLEIFE ================= */
import "./input.js";                                     // registriert Tastatur und Maus
import { songTime, stopAudio, testClock } from "./audio.js";
import { loadLogs, logError, showCrash } from "./crashlog.js";
import { cam, updateCamera } from "./camera.js";
import { CFG } from "./config.js";
import { advance, fail, start, toMenu, updateChargeSounds, updateHolds } from "./game.js";
import { activeEvent, stats } from "./helpers.js";
import { drawHud, updateHudFx } from "./hud.js";
import { currentImpact } from "./impact.js";
import { loadLevel, loadOwnImages, startLevel } from "./loader.js";
import { drawLevels, drawMenu } from "./menu.js";
import { updateMenuMusic } from "./menumusik.js";
import { updateNature } from "./natur.js";
import { updateGamepad } from "./gamepad.js";
import { backdrop, clearList, pointer } from "./ui.js";
import { drawSlashes } from "./slash.js";
import { updateBoss, updateGuardian, updateObjects } from "./objects.js";
import { syncRushMusic, updateRush } from "./rush.js";
import { drawSettings } from "./settingsview.js";
import { drawSongs } from "./eigenesongs.js";
import { beginFrame, endFrame } from "./menuhtml.js";
import { visualOffset } from "./settings.js";
import { FULL_W, H, LEFT, W, TITLE_FONT, baseTransform, box, cv, font, g, text, textMid, world } from "./stage.js";
import { nextFrame, buttons, ease, effects, message, react, run, setEndedAt, setRun, setState, setView, state, view } from "./state.js";

export let lastFrame = performance.now();
let edge = null;
const edgeGlow = () => edge || (edge = (() => {           // roter Rand, die Mitte bleibt frei (einmal erstellt)
  const r = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
  r.addColorStop(0, "rgba(255,40,60,0)"); r.addColorStop(1, "rgba(255,40,60,.55)"); return r;
})());
/* Leistungsanzeige (F3): Bilder pro Sekunde und Rechenzeit von Welt und Anzeigen, gleitend gemittelt */
export const perf = { on: false, fps: 60, world: 0, hud: 0 };
/* Ein Bild. Wirft es einen Fehler, hält die Schleife an: Fehlerprotokoll speichern und Absturz-Bildschirm zeigen (js/crashlog.js) */
export function frame(now) {
  try { drawFrame(now); }
  catch (e) {
    const entry = logError(e, "Hauptschleife");
    try { stopAudio(); } catch (x) {}
    showCrash(entry, { onMenu: () => {
      try { toMenu(); } catch (x) { setRun(null); setState("menu"); setView(null); try { world.setTheme("wald"); } catch (y) {} }   // Aufräumen geht auch kaputt: hart zurück
      requestAnimationFrame(frame);
    } });
    return;
  }
  requestAnimationFrame(frame);
}
function drawFrame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000)); lastFrame = now;
  const time = now / 1000, live = state !== "pause", frozen = now < (effects.stopUntil || 0);   // frozen = Hitstop: Bild steht kurz, Musik läuft
  let impact = null;
  updateGamepad();                                       // Controller abfragen (vor dem Spiel-Update, für genaues Timing)
  buttons.length = 0; clearList(); beginFrame(); nextFrame();                       // Klickflächen und Menüliste entstehen jedes Bild neu
  if (run && state === "play") {
    const t = run.now = songTime();
    advance(t);
    for (const n of run.notes) {
      if (state !== "play") break;                       // eingestürzt
      if (n.done) continue;
      if (n.charging) { if (t - (n.t + n.dur) > CFG.release) fail(n, "ZU SPÄT LOSGELASSEN"); }
      else if (t - n.t > CFG.window) fail(n, "VERPASST");
    }
    if (state === "play") updateHolds(t);
    if (state === "play") updateRush(t);
    if (state === "play" && t > run.endAt) { setState("over"); setEndedAt(now); }
  }
  if (run && state === "collapse" && (run.collapse.age += dt) > 2.4) { setState("over"); setEndedAt(now); }
  const t = run ? run.now : 0;
  const tv = run ? t + visualOffset / 1000 : 0;          // Bild-Latenz (wie seenTime): was man sieht, läuft voraus, die Bewertung bleibt bei t
  updateChargeSounds(t);
  if (live && frozen) world.render(impact = currentImpact());
  else if (live) {
    if (effects.popup && (effects.popup.life -= dt) <= 0) effects.popup = null;
    effects.marks = effects.marks.filter(m => (m.life -= dt * 4) > 0);
    updateHudFx(dt);
    const m = updateCamera(time, dt, tv);                 // Kamera zuerst: Angriffe fliegen in Buttons auf dem Bild, das braucht die aktuelle Kamera
    if (run) { for (const h of run.errs) h.life = Math.max(0, h.life - dt); updateBoss(tv, time); updateObjects(tv, dt); run.hurt *= Math.pow(0.01, dt); run.sky *= Math.pow(0.03, dt); run.stagger *= Math.pow(0.04, dt);
      run.dim = ease(run.dim, state === "play" && activeEvent(tv) ? CFG.event.abdunkeln : 0, dt, 4); world.setDim(run.dim); }
    else world.setDim(0);
    effects.edge = (effects.edge || 0) * Math.pow(0.03, dt);
    effects.shake *= Math.pow(0.004, dt); effects.flash.v *= Math.pow(0.002, dt); effects.kick *= Math.pow(0.02, dt);
    for (const k in react) react[k] *= Math.pow(0.02, dt);
    updateGuardian(tv, time);
    world.setRush(!!(run && run.rush && (state === "play" || state === "pause")));
    world.animate(time, dt, m.beat, m.pulse, m.energy, react, cam.focus);
    const w0 = performance.now();
    world.render(impact = currentImpact());
    perf.world = ease(perf.world, performance.now() - w0, dt, 3);
  }
  syncRushMusic(); updateMenuMusic(); updateNature();
  const h0 = performance.now();
  baseTransform();
  g.clearRect(LEFT(), 0, FULL_W(), H);
  if (effects.flash.v > 0.05 && !impact) { g.globalAlpha = effects.flash.v * 0.22; box(LEFT(), 0, FULL_W(), H, effects.flash.c); g.globalAlpha = 1; }
  if (effects.edge > 0.03 && !impact && run) { g.globalAlpha = Math.min(1, effects.edge); g.fillStyle = edgeGlow(); g.fillRect(LEFT(), 0, FULL_W(), H); g.globalAlpha = 1; }   // Treffer: rote Ränder
  if (state === "menu") { if (!view) drawMenu(); }
  else if (state === "loading") {                      // Laden: ruhig, nur ein Wort und ein wandernder Strich
    backdrop(1); textMid("LADEN", W / 2, 86, 0.6, "center", undefined, "rgba(226,234,250,.75)", { track: 0.35 });
    const p = 0.5 - 0.5 * Math.cos(now / 700 * Math.PI);
    box(W / 2 - 20, 93, 40, 0.4, "rgba(255,255,255,.15)"); box(W / 2 - 20 + 32 * p, 93, 8, 0.4, "#ffffff");
  }
  else if (run) { drawHud(tv); drawSlashes(state === "pause" ? 0 : dt); }   // Swipe-Hiebe laufen auch im Hitstop weiter
  if (view === "levels") drawLevels();
  else if (view === "songs") drawSongs();
  else if (view) drawSettings();
  endFrame();                                            // HTML-Menüs, die in diesem Bild nicht gezeigt wurden, verschwinden
  pointer.moved = false;
  perf.hud = ease(perf.hud, performance.now() - h0, dt, 3);
  if (dt > 0) perf.fps = ease(perf.fps, 1 / dt, dt, 3);
  if (perf.on) text(Math.round(perf.fps) + " FPS · Welt " + perf.world.toFixed(1) + " ms · Anzeigen " + perf.hud.toFixed(1) + " ms", W / 2, 2, 0.6, "center", undefined, "#9dffc4");
}
loadOwnImages();
/* Ladebildschirm (index.html): bleibt, bis die Schriften geladen sind und das erste Bild steht, mindestens aber BOOT_MIN ms,
   damit der Titel in Ruhe erscheint. Dann blendet er weich aus. */
const BOOT_MIN = 1800;
function hideBoot() {
  const el = document.getElementById("boot"); if (!el) return;
  setTimeout(() => { el.classList.add("weg"); setTimeout(() => el.remove(), 1000); }, Math.max(0, BOOT_MIN - performance.now()));
}
Promise.all([document.fonts.load(font(30)), document.fonts.load(font(30, 900)), document.fonts.load(font(30, 700, TITLE_FONT))])
  .finally(() => requestAnimationFrame(t => { frame(t); hideBoot(); }));
/* für Tests in der Browser-Konsole */
window.spiel = { get state() { return state; }, get run() { return run; }, get message() { return message; },
  songTime: () => songTime(), fehler: () => loadLogs(), test: { clock: testClock, frame: drawFrame }, stats, perf, start, startLevel, toMenu, loadLevel, cam, vorlagen: () => world.templates() };
