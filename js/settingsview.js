/* ================= EINSTELLUNGS-ANSICHT: Lautstärke, Synchronisator, Tastenbelegung ================= */
import { AC, applyVolume, bus, click, heardTime, initAudio, newBus, seenTime, stopAudio, syncClock, tone } from "./audio.js";
import { signedMs } from "./helpers.js";
import { LANES, TOUCH, bind, keyName, longName, resetKeys } from "./keys.js";
import { UI, arrow, backdrop, caption, chosenIn, diamond, footer, listKey, page, select, title, version } from "./ui.js";
import { CFG } from "./config.js";
import { menuKey, selectRow, showPage } from "./menuhtml.js";
import { camFx, impactFx, lightFx, setOffset, setOffsetTo, setVisualOffset, setVolume, toggleCam, toggleImpact, toggleLight, toggleVib, userOffset, vibFx, visualOffset, volFx, volMusic } from "./settings.js";
import { W, box, g, text, textMid, toggleFullscreen } from "./stage.js";
import { buttons, held, setView, state, view } from "./state.js";

const BEAT = 0.6, WARMUP = 4, MEASURE = 16, NEEDED = 8;       // Klicks im Abstand von 0.6 s (100 BPM)
let cal = null;

export const openSettings = () => { sub = null; setView("settings"); };
export function closeView() {                                  // eine Ebene zurück
  if (view === "calibrate" || view === "visual") { cal = vis = null; stopAudio(); setView("settings"); }
  else if (view === "keys") setView("settings");
  else if (view === "settings" && sub) sub = null;          // aus einer Seite zurück zur Übersicht
  else setView(null);
}
/* ---------- Tastenbelegung: Spur anklicken, dann die neue Taste oder Maustaste drücken ---------- */
let waiting = null, note = "";
export const isWaiting = () => waiting !== null;
function openKeys() { waiting = null; note = ""; setView("keys"); }
const release = () => { for (const lane in held) held[lane] = false; };
export function keyInput(e) {
  if (!waiting) { if (e.code === "KeyM" || e.code === "Escape") closeView(); else listKey(e.code); return; }
  if (e.code === "Escape") { waiting = null; note = ""; return; }
  const done = bind(waiting, e);
  if (!done) { note = "DIESE TASTE GEHT NICHT, NIMM EINE ANDERE"; return; }
  note = done.swapped ? "GETAUSCHT: " + longName(done.swapped) + " IST JETZT " + LANES.find(l => l[0] === done.swapped)[1] : "GESPEICHERT";
  waiting = null; release();
}
function drawKeys() {                                          // wie eine Einstellungs-Seite: Spur links, Taste rechts
  const items = LANES.map(([lane, label]) => ({ label, value: waiting === lane ? "TASTE DRÜCKEN …" : keyName(lane), action: () => { waiting = lane; note = ""; } }));
  items.push({ label: "STANDARD", action: () => { resetKeys(); release(); waiting = null; note = "STANDARD WIEDERHERGESTELLT"; } });
  const bottom = page("keys", "TASTENBELEGUNG", items);
  caption(note || (waiting ? "TASTE ODER MAUSTASTE DRÜCKEN" : "ENTER ODER KLICK: TASTE ÄNDERN"), bottom + 6);
  footer(waiting ? [["ESC", "ABBRECHEN"]] : [["ESC", "ZURÜCK", closeView], ["ENTER", "ÄNDERN"]]);
  version(CFG.version);
}
/* ---------- Lautstärke ---------- */
function change(kind, value) {
  setVolume(kind, value); applyVolume();
  if (state === "pause") return;                               // in der Pause bleibt der Ton angehalten
  initAudio(); if (!bus) newBus();
  if (kind === "effekte") tone(AC.currentTime, "triangle", 660, 0.12, 0.2);   // Hörprobe
}
function progress(y, done) {                                   // 16 kurze Striche: welche Klicks schon getippt sind
  const w = 4, gap = 2, x0 = W / 2 - (MEASURE * (w + gap) - gap) / 2;
  for (let i = 0; i < MEASURE; i++) box(x0 + i * (w + gap), y, w, 0.8, done(i) ? UI.ink : "rgba(255,255,255,.16)");
}
/* ---------- Synchronisator, Schritt 1 · Ton: bei jedem Klick tippen, jeder Tipp erscheint sofort auf der Zeitleiste ---------- */
const RANGE = 150;                                             // Zeitleiste reicht von -150 ms (früh) bis +150 ms (spät)
const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function freshAudio() { initAudio(); stopAudio(); newBus(); syncClock(); }   // sauberer Start für Klicks
export function startCalibration() {
  freshAudio();
  const first = AC.currentTime + 0.8;
  const clicks = Array.from({ length: WARMUP + MEASURE }, (_, i) => first + i * BEAT);
  clicks.forEach((t, i) => click(t, i < WARMUP));
  cal = { clicks, used: new Set(), taps: [], result: null };
  setView("calibrate");
}
export function tap(perf) {
  if (!cal || cal.result) return;
  const t = heardTime(perf), k = Math.round((t - cal.clicks[0]) / BEAT);
  if (k < WARMUP || k >= cal.clicks.length || cal.used.has(k)) return;
  cal.used.add(k); cal.taps.push({ ms: (t - cal.clicks[k]) * 1000, at: performance.now() });
}
function evaluate(list) {
  const taps = list.map(x => x.ms);
  if (taps.length < NEEDED) return { problem: "Zu wenig Tastendrücke (" + taps.length + " von " + MEASURE + ")" };
  const mid = median(taps), spread = median(taps.map(v => Math.abs(v - mid)));   // Median: einzelne Ausreisser zählen nicht
  if (spread > 45) return { problem: "Zu unregelmässig getippt" };
  return { ms: Math.max(-300, Math.min(300, Math.round(mid))), spread: Math.round(spread) };
}
function timeline(y, taps, mark) {                             // Zeitleiste: links früh, rechts spät, Punkte = Tipps
  const x0 = 70, w = 180, at = ms => x0 + (Math.max(-RANGE, Math.min(RANGE, ms)) + RANGE) / (2 * RANGE) * w;
  box(x0, y, w, 0.4, UI.line);
  for (const ms of [-100, -50, 50, 100]) box(at(ms) - 0.2, y - 1.4, 0.4, 3.2, UI.line);
  box(at(0) - 0.3, y - 3.5, 0.6, 7.4, UI.ink);                  // Mitte = genau auf dem Klick
  text("FRÜH", x0, y + 5, 0.5, "left", undefined, UI.muted, { track: 0.16 });
  text("SPÄT", x0 + w, y + 5, 0.5, "right", undefined, UI.muted, { track: 0.16 });
  const now = performance.now();
  taps.forEach((tp, i) => {                                     // neuester Tipp gross, ältere kleiner und blasser
    const last = i === taps.length - 1, age = Math.min(1, (now - tp.at) / 400), s = last ? 2.6 - age : 1.6;
    g.globalAlpha = last ? 1 : 0.45; diamond(at(tp.ms), y + 0.2, s, Math.abs(tp.ms) > RANGE ? "#ff8a96" : UI.ink); g.globalAlpha = 1;
  });
  if (mark !== null && taps.length) {                           // Mittelwert als Linie mit Zahl
    const mx = at(mark);
    box(mx - 0.3, y - 6, 0.6, 9, "#8fdcff");
    textMid(signedMs(mark), mx, y - 10, 0.55, "center", undefined, "#8fdcff", { track: 0.12 });
  }
}
/* Kopf beider Schritte: Titel mittig, darunter Schritt und Anleitung (klein, grau) */
function syncHead(step, hint) {
  title("SYNCHRONISIEREN", 22);
  caption(step, 36);
  if (hint) text(hint, W / 2, 50, 0.55, "center", 250, UI.muted, { track: 0.12 });
}
const accept = () => { if (cal && cal.result && !cal.result.problem) { setOffsetTo(cal.result.ms); startVisual(); } };
export function calibrateKey(code) {                           // R = nochmal, Enter = übernehmen
  if (code === "KeyR") startCalibration();
  else if (code === "Enter" || code === "NumpadEnter") accept();
}
function drawCalibration() {
  const now = heardTime(performance.now());
  if (!cal.result && now > cal.clicks[cal.clicks.length - 1] + BEAT * 0.7) cal.result = evaluate(cal.taps);
  const r = cal.result, ms = cal.taps.map(x => x.ms);
  if (!r) {
    syncHead("SCHRITT 1 VON 2 · TON", "Hör auf den Klick, nicht auf das Bild. Tipp bei jedem Klick " + longName("F") + ", " + longName("J") + " oder " + longName("X") + ".");
    const listening = now < cal.clicks[WARMUP] - BEAT / 2;
    textMid(listening ? "ERST ZUHÖREN" : "JETZT MITTIPPEN", W / 2, 74, 0.95, "center", undefined, UI.ink, { track: 0.2 });
    timeline(108, cal.taps, cal.taps.length ? median(ms) : null);
    progress(128, i => cal.used.has(i + WARMUP));
    footer([["ESC", "ABBRECHEN", closeView]]);
  } else if (r.problem) {
    syncHead("SCHRITT 1 VON 2 · TON");
    textMid(r.problem, W / 2, 74, 0.95, "center", 260, UI.ink, { track: 0.16 });
    timeline(108, cal.taps, null);
    footer([["ESC", "ABBRECHEN", closeView], ["R", "NOCHMAL", startCalibration]]);
  } else {
    syncHead("SCHRITT 1 VON 2 · TON");
    caption("GEMESSEN", 56);
    textMid(signedMs(r.ms), W / 2, 72, 1.6, "center", undefined, UI.ink, { bold: true, track: 0.06 });
    const quality = r.spread <= 15 ? "SEHR GLEICHMÄSSIG GETIPPT" : r.spread <= 30 ? "GLEICHMÄSSIG GETIPPT" : "ETWAS UNRUHIG, BESSER NOCHMAL";
    caption("BISHER " + signedMs(userOffset) + "  ·  " + quality, 84);
    timeline(118, cal.taps, r.ms);
    footer([["ESC", "ABBRECHEN", closeView], ["R", "NOCHMAL", startCalibration], ["ENTER", "ÜBERNEHMEN", accept]]);
  }
}

/* ---------- Synchronisator, Schritt 2 · Bild: ein Klotz fällt im Takt, ← / → bis er genau beim Klick landet ---------- */
let vis = null;
export function startVisual() {
  freshAudio();
  cal = null; vis = { t0: AC.currentTime + 0.5, next: 0 };
  setView("visual");
}
const nudge = d => () => setVisualOffset(visualOffset + d);   // Bild-Latenz in 5-ms-Schritten
export function visualKey(code) {                              // Pfeiltasten verstellen, Enter übernimmt
  if (code === "ArrowLeft") nudge(-5)();
  else if (code === "ArrowRight") nudge(5)();
  else if (code === "Enter") closeView();
}
function drawVisual() {
  syncHead("SCHRITT 2 VON 2 · BILD", "Ein Klotz fällt im Takt. Stell ein, bis er genau beim Klick aufschlägt.");
  for (; vis.t0 + vis.next * BEAT < AC.currentTime + 0.3; vis.next++) click(vis.t0 + vis.next * BEAT, vis.next % 4 !== 0);   // Klicks laufen weiter
  /* so, wie das Spiel zeichnet: gehörte Zeit, minus Ton-Latenz, plus Bild-Latenz */
  const seen = seenTime();
  const p = (((seen - vis.t0) / BEAT) % 1 + 1) % 1, cx = W / 2, line = 112, from = 62;
  const fall = p * p;                                           // fällt schneller werdend, wie ein Klotz
  box(cx - 22, line, 44, 0.5, UI.ink);
  if (p < 0.15) { g.globalAlpha = 1 - p / 0.15; box(cx - 26, line - 0.8, 52, 2, UI.ink); g.globalAlpha = 1; }   // Aufschlag
  box(cx - 5, from + (line - 4 - from) * fall, 10, 4, UI.ink);
  /* Wert mit Pfeilen, wie eine Auswahl in den Einstellungen */
  const y = 128;
  arrow(cx - 24, y, -1, UI.ink); arrow(cx + 24, y, 1, UI.ink);
  textMid(signedMs(visualOffset), cx, y, 0.8, "center", undefined, UI.ink, { track: 0.12 });
  buttons.push({ x: cx - 30, y: y - 5, w: 12, h: 10, action: nudge(-5) }, { x: cx + 18, y: y - 5, w: 12, h: 10, action: nudge(5) });
  caption("SCHLÄGT ER NACH DEM KLICK AUF: →   ·   DAVOR: ←", 140);
  footer([["ESC", "ZURÜCK", closeView], ["← →", "VERSTELLEN"], ["ENTER", "FERTIG", closeView]]);
}
/* ---------- Einstellungen: Übersicht (TON, BILD, STEUERUNG), jede Seite mit wenigen Zeilen ----------
   ↑ ↓ wählen, ← → verstellen, Enter ändert oder öffnet, ESC eine Seite zurück */
export const settingsKey = code => menuKey(code, settingsPage());   // ↑ ↓ ← → Enter: das HTML-Menü (js/menuhtml.js), immer mit der aktuellen Seite
let sub = null;                                                // offene Seite: null = Übersicht, sonst "ton", "bild", "steuerung"
const open = name => () => { sub = name; selectRow("settings-" + name, 0); };
const onOff = v => v ? "AN" : "AUS";
const flip = fn => ({ step: fn });
function pages() {
  const home = state === "menu";
  return {
    null: { title: "EINSTELLUNGEN", items: [
      { label: "TON", action: open("ton"), info: "LAUTSTÄRKE UND TON-LATENZ" },
      { label: "BILD", action: open("bild"), info: "EFFEKTE, KAMERA, VOLLBILD" },
      { label: "STEUERUNG", action: open("steuerung"), info: "TASTEN UND SYNCHRONISIEREN" }
    ] },
    ton: { title: "TON", items: [
      { label: "MUSIK", slider: { value: volMusic, set: v => change("musik", v) }, info: "LAUTSTÄRKE DES SONGS" },
      { label: "EFFEKTE", slider: { value: volFx, set: v => change("effekte", v) }, info: "LAUTSTÄRKE DER TREFFER UND EVENTS" },
      { label: "TON-LATENZ", choice: { text: signedMs(userOffset), step: d => setOffset(d * 5) }, info: "STEHT OFT «ZU SPÄT»? DANN DEN WERT ERHÖHEN" },
      { label: "STANDARD", action: () => { setVolume("musik", 100); setVolume("effekte", 100); applyVolume(); setOffsetTo(0); }, info: "ALLES AUF DEN ANFANG ZURÜCK" }
    ] },
    bild: { title: "BILD", items: [
      { label: "IMPACT FRAMES", choice: { text: onOff(impactFx), step: toggleImpact }, info: "KURZE STANDBILDER BEI GROSSEN TREFFERN" },
      { label: "KAMERA", choice: { text: camFx ? "VOLL" : "RUHIG", step: toggleCam }, info: "«RUHIG» IST ANGENEHMER BEI EMPFINDLICHEN AUGEN" },
      { label: "LICHT-EFFEKTE", choice: { text: onOff(lightFx), step: toggleLight }, info: "AUSSCHALTEN, WENN DAS SPIEL RUCKELT" },
      { label: "VOLLBILD", choice: { text: onOff(!!document.fullscreenElement), step: toggleFullscreen }, info: "GANZER BILDSCHIRM" },
      ...(TOUCH ? [{ label: "VIBRATION", choice: { text: onOff(vibFx), step: toggleVib }, info: "HANDY RÜTTELT BEI TREFFERN UND FEHLERN" }] : []),
      { label: "STANDARD", action: () => { if (!impactFx) toggleImpact(); if (!camFx) toggleCam(); if (!lightFx) toggleLight(); }, info: "ALLES AUF DEN ANFANG ZURÜCK" }
    ] },
    steuerung: { title: "STEUERUNG", items: [
      ...(TOUCH ? [] : [{ label: "TASTEN", value: LANES.map(([lane]) => keyName(lane)).join(" "), action: openKeys, disabled: !home, info: "TASTEN NEU BELEGEN" }]),   // Handy: keine Tasten
      { label: "TON MESSEN", value: signedMs(userOffset), action: startCalibration, disabled: !home, info: "MITTIPPEN, DAS SPIEL MISST DIE TON-LATENZ" },
      { label: "BILD-LATENZ", choice: { text: signedMs(visualOffset), step: d => setVisualOffset(visualOffset + d * 5) }, action: home ? startVisual : null,
        info: home ? "← → VERSTELLEN · ENTER: MIT FALLENDEM KLOTZ EINSTELLEN" : "← → VERSTELLEN" },
      { label: "STANDARD", action: () => { resetKeys(); setVisualOffset(0); }, info: "TASTEN UND BILD-LATENZ ZURÜCKSETZEN" }
    ] }
  };
}
function settingsPage() {                                      // die offene Seite als Daten für das HTML-Menü
  const p = pages()[sub], adjust = p.items.some(i => i.slider || i.choice);
  return { id: sub ? "settings-" + sub : "settings", title: p.title, items: p.items,
    footer: [["ESC", "ZURÜCK", closeView], ...(adjust ? [["← →", "VERSTELLEN"]] : []), ["ENTER", "AUSWÄHLEN"]] };
}
export function drawSettings() {
  backdrop(state === "menu" ? 1 : 0.92);                       // im Menü ganz ruhig, im Spiel scheint es leicht durch
  if (view === "calibrate") return drawCalibration();
  if (view === "visual") return drawVisual();
  if (view === "keys") return drawKeys();
  /* Die Seiten selbst sind HTML (js/menuhtml.js, Aussehen in css/style.css); hier nur Hintergrund und Version */
  showPage(settingsPage());
  version(CFG.version);
}
