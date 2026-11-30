/* ================= LEVEL-KARTE: der Aufstieg vom Wald zum Gipfel =================
   Die Level sind Wegpunkte auf einem Pfad, der einen Berg hinaufführt: unten Wald, dann die Baumgrenze,
   oben Fels, Schnee und Gewitter. Die Karte scrollt zum gewählten Level. Rechts eine Karte mit
   Vorschau, Rang, Highscore und Boss-Kern. ↑ ↓ wählt, Enter spielt. (Eigene Songs: eigener Tab im Hauptmenü, js/eigenesongs.js)
   Freischalten: ein Level ist offen, wenn das Level darunter geschafft ist (das Tutorial ist immer offen).
   Wurde seit dem letzten Besuch ein Level frei, springt die Karte dorthin und zeigt es mit einem Lichtring.
   Die Reihenfolge kommt aus js/levels.js (von unten nach oben). Das Bild wird einmal gezeichnet (Pixel-Art). */
import { CFG } from "./config.js";
import { levelPicture } from "./levelbild.js";
import { LEVELS, TUTORIAL } from "./levels.js";
import { startLevel } from "./loader.js";
import { CORE_COLOR, RANK, hasCore, loadRecord } from "./results.js";
import { uiClick } from "./klick.js";
import { el, footer as htmlFooter, showCustom } from "./menuhtml.js";
import { TOUCH } from "./keys.js";
import { FULL_W, H, LEFT, W, box, g, measure, text, textMid } from "./stage.js";
import { buttons, frameNo, message, setView } from "./state.js";
import { UI, backdrop, version } from "./ui.js";

const SP = 58, BOTTOM = 52, TOP = 70, PAD = 40;           // PAD = so viel breiter wird die Karte links und rechts gemalt                     // Abstand der Wegpunkte, Rand unten und oben
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map(r => r.map(v => (v + 0.5) / 16));
const dith = (x, y) => BAYER[y & 3][x & 3];
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (list, t, x, y) => { const f = Math.max(0, Math.min(0.9999, t)) * (list.length - 1), i = Math.floor(f); return list[Math.min(list.length - 1, i + (f - i > dith(x, y) ? 1 : 0))]; };

/* ---------- Wegpunkte und Freischalten ---------- */
const route = () => [TUTORIAL, ...LEVELS.filter(l => !l.tutorial).sort((a, b) => a.id - b.id)];
const SEEN = "stapeldemo.offen";                           // wie viele Level schon offen gezeigt wurden
const openCount = () => { const list = route(); let n = 1; while (n < list.length && loadRecord(list[n - 1].id)) n++; return n; };
export function unlocked(id) { const i = route().findIndex(l => l.id === id); return i >= 0 && i < openCount(); }
let map = null;
function layout() {
  const list = route(), mapH = Math.max(H + 60, BOTTOM + TOP + (list.length - 1) * SP);
  const nodes = list.map((level, i) => ({ level, x: 104 + Math.sin(i * 2.1 + 0.6) * 34, y: mapH - BOTTOM - i * SP }));
  /* Baumgrenze: zwischen dem letzten Wald- und dem ersten Sturm-Level, sonst bei 55 % */
  const firstStorm = nodes.findIndex(n => n.level.stimmung === "sturm");
  const treeline = firstStorm > 0 ? (nodes[firstStorm].y + nodes[firstStorm - 1].y) / 2 : mapH * 0.45;
  return { list, nodes, mapH, treeline, peak: nodes[nodes.length - 1].y - 34 };
}

/* ---------- das Bild der Karte (einmal) ---------- */
function paint(L) {
  const PW = W + 2 * PAD, c = document.createElement("canvas"); c.width = PW; c.height = L.mapH;   // breiter gemalt: füllt auch breite Bildschirme
  const x = c.getContext("2d"), img = x.createImageData(PW, L.mapH), d = img.data;
  const put = (px, py, hex) => { px = (px | 0) + PAD; py |= 0; if (px < 0 || py < 0 || px >= PW || py >= L.mapH) return; const [r, gg, b] = typeof hex === "string" ? rgb(hex) : hex, i = (py * PW + px) * 4; d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255; };
  const SKY = ["#0a0c2a", "#10143a", "#18194c", "#24205e", "#36266e", "#502c7a", "#743580"];
  const center = y => 104 + Math.sin(y * 0.012) * 10;
  const half = (y, side = 1) => { const k = Math.max(0, (y - L.peak) / (L.mapH - L.peak));   // spitzer Gipfel, zackige Flanken
    return 2 + k * 118 + Math.abs(Math.sin(y * (side > 0 ? 0.23 : 0.19))) * 5 * k + Math.sin(y * 0.071 + side) * 7 * Math.min(1, k * 3); };
  const snow = L.peak + (L.treeline - L.peak) * 0.42;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /* Himmel (unten warmes Abendlicht, oben Gewitternacht), ferne Bergketten */
  for (let y = 0; y < L.mapH; y++) for (let px = -PAD; px < W + PAD; px++) put(px, y, ramp(SKY, y / L.mapH, px, y));
  for (let i = 0; i < 80; i++) { const sx = rnd() * PW - PAD, sy = rnd() * L.treeline * 0.9; put(sx, sy, rnd() > 0.7 ? "#cfd6ff" : "#6f6cc0"); }
  for (const [base, amp, col, f] of [[L.mapH * 0.62, 34, "#262a5a", 0.021], [L.mapH * 0.78, 26, "#1c234a", 0.034]])
    for (let px = -PAD; px < W + PAD; px++) { const top = base - amp * (0.6 + 0.4 * Math.sin(px * f + base)) - Math.abs(Math.sin(px * f * 2.7)) * 10; for (let y = Math.floor(top); y < L.mapH; y++) put(px, y, col); }
  /* der Berg: Licht kommt von rechts, oben Schnee */
  for (let y = Math.floor(L.peak); y < L.mapH; y++) {
    const cx = center(y), x0 = Math.floor(cx - half(y, -1)), x1 = Math.ceil(cx + half(y, 1));
    for (let px = Math.max(-PAD, x0); px <= Math.min(W + PAD - 1, x1); px++) {
      const u = (px - x0) / Math.max(1, x1 - x0), edgeR = x1 - px < 2, edgeL = px - x0 < 1;
      let col;
      if (y < snow + Math.sin(px * 0.5) * 5 + Math.abs(Math.sin(px * 0.13)) * 6) col = edgeR ? "#ffffff" : u > 0.55 ? (dith(px, y) > 0.3 ? "#f0e6f2" : "#c8c4e8") : ramp(["#5a6ab4", "#8492d0", "#b4bce6"], u * 1.6, px, y);
      else col = edgeL ? "#0c1028" : edgeR ? "#ee8a74" : u > 0.82 ? ramp(["#46387c", "#924c84", "#c4617e"], (u - 0.82) / 0.18, px, y) : ramp(["#10142e", "#1e2252", "#2a2c66"], u / 0.82 + (y % 9 === 0 ? -0.2 : 0), px, y);
      put(px, y, col);
    }
  }
  /* Felsbänder über der Baumgrenze */
  for (let i = 0; i < 14; i++) { const y = L.peak + 10 + rnd() * (L.treeline - L.peak), cx = center(y) + (rnd() - 0.5) * half(y) * 1.4, w = 4 + rnd() * 12;
    for (let k = 0; k < w; k++) { put(cx + k, y, "#0c1028"); put(cx + k, y - 1, k > w * 0.6 ? "#924c84" : "#30316e"); } }
  /* Wald unter der Baumgrenze: kleine Tannen, nach unten dichter */
  const pines = [];
  for (let i = 0; i < 420; i++) {
    const y = L.treeline - 4 + rnd() * (L.mapH - L.treeline + 6), depth = (y - L.treeline) / (L.mapH - L.treeline);
    if (rnd() > 0.15 + depth * 0.85) continue;
    const cx = center(y) + (rnd() * 2 - 1) * (half(y) + 14);
    pines.push([cx, y, 3 + rnd() * 3 + depth * 3]);
  }
  pines.sort((a, b) => a[1] - b[1]);
  for (const [cx, y, h] of pines) {
    const far = y < L.treeline + 30, base = far ? "#1c2050" : "#10163a", rim = far ? "#5a4a86" : "#4a3a70";
    for (let r = 0; r < h; r++) { const w = Math.max(1, Math.round(r * 0.45)); for (let k = -w; k <= w; k++) put(cx + k, y - h + r, k === w ? rim : k > w - 2 && dith(cx + k | 0, y | 0) > 0.6 ? rim : base); }
    put(cx, y + 1, "#080c22");
  }
  /* Wolkenbänder um den Gipfel */
  for (let i = 0; i < 4; i++) {
    const cy = L.peak - 6 + rnd() * (snow - L.peak + 40), cx = rnd() * PW - PAD, rw = 18 + rnd() * 30, rh = 3 + rnd() * 4;
    for (let y = -rh; y <= rh; y++) for (let k = -rw; k <= rw; k++) { const q = (k / rw) ** 2 + (y / rh) ** 2; if (q <= 1 && dith(cx + k | 0, cy + y | 0) > 0.35 + q * 0.6) put(cx + k, cy + y, y < -rh * 0.3 ? "#5a4e94" : "#2a2048"); }
  }
  x.putImageData(img, 0, 0);
  x.translate(PAD, 0);
  /* Baumgrenze als feine Linie mit Beschriftung */
  x.fillStyle = "rgba(220,230,255,.35)";
  for (let px = 6; px < 186; px += 4) x.fillRect(px, Math.round(L.treeline), 2, 1);
  return c;
}

/* ---------- Bedienung ---------- */
let pick = -1, view = null, lastT = 0, fresh = null, seenFrame = -9;         // fresh = gerade freigeschaltet { i, t }
const clampPick = () => { pick = Math.max(0, Math.min(openCount() - 1, pick)); };   // gesperrte Level kann man nicht wählen
function playLevel(l) { if (unlocked(l.id)) startLevel(l.id); }
export function openMap() {                               // beim Öffnen: zum höchsten offenen Level, neue Freischaltung zeigen
  const open = openCount(); let seen = 1;
  try { seen = parseInt(localStorage.getItem(SEEN)) || 1; localStorage.setItem(SEEN, String(open)); } catch (e) {}
  pick = open - 1; view = null;
  fresh = open > seen ? { i: open - 1, t: performance.now() + 500 } : null;   // kurz warten, dann aufleuchten
  if (fresh && map) view = Math.max(0, Math.min(map.mapH - H, map.nodes[open - 2].y - 96));   // vom letzten Level hinauf scrollen
}
export function mapKey(code) {                            // true = verarbeitet
  if (!map) return false;
  const was = pick;
  if (code === "ArrowUp" || code === "KeyW" || code === "ArrowRight") { pick++; clampPick(); if (pick !== was) uiClick("move"); return true; }
  if (code === "ArrowDown" || code === "KeyS" || code === "ArrowLeft") { pick--; clampPick(); if (pick !== was) uiClick("move"); return true; }
  if (code === "Enter" || code === "NumpadEnter") { uiClick("select"); playLevel(map.nodes[pick].level); return true; }
  return false;
}

/* ---------- Zeichnen ---------- */
export function drawLevelMap() {
  if (!map) { map = layout(); map.img = paint(map); }
  const now = performance.now();
  if (pick < 0 || frameNo - seenFrame > 1) openMap();      // Karte frisch geöffnet (im Bild davor nicht zu sehen), auch nach einem Level
  seenFrame = frameNo;
  clampPick();
  const open = openCount(), dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now;
  const want = Math.max(0, Math.min(map.mapH - H, map.nodes[pick].y - 96));
  view = view === null ? want : view + (want - view) * Math.min(1, dt * 7);
  const oy = -view;
  backdrop(1);                                              // breite Bildschirme: Rand neben der Karte
  g.imageSmoothingEnabled = false; g.drawImage(map.img, -PAD, oy);
  box(LEFT(), 0, FULL_W(), H, "rgba(6,8,22,.28)");                     // etwas ruhiger, damit die Wegpunkte hervorstechen
  /* Regen über der Baumgrenze */
  g.fillStyle = "rgba(190,200,255,.28)";
  const tl = map.treeline + oy, tnow = now / 1000;
  for (let i = 0; i < 70; i++) { const rx = (i * 53 + tnow * 40) % 340 - 10, ry = ((i * 37 + tnow * 160) % 200) - 10; if (ry < tl - 6) g.fillRect(rx - ry * 0.2, ry, 0.5, 4); }
  text("BAUMGRENZE", 8, tl - 6, 0.4, "left", undefined, "rgba(220,230,255,.6)", { track: 0.2 });

  /* Pfad: gepunktet, bis zum gewählten Wegpunkt hell */
  for (let i = 0; i < map.nodes.length - 1; i++) {
    const a = map.nodes[i], b = map.nodes[i + 1], mx = (a.x + b.x) / 2 + (i % 2 ? 26 : -26), my = (a.y + b.y) / 2, steps = 22;
    for (let s = 1; s < steps; s++) {
      const t = s / steps, px = (1 - t) ** 2 * a.x + 2 * (1 - t) * t * mx + t * t * b.x, py = (1 - t) ** 2 * a.y + 2 * (1 - t) * t * my + t * t * b.y;
      if (i + 1 >= open && s % 2) continue;                 // Weg zu gesperrten Leveln: lockerer gepunktet
      box(px - 0.6, py + oy - 0.6, 1.2, 1.2, i < pick ? "rgba(255,255,255,.85)" : i + 1 < open ? "rgba(220,230,255,.4)" : "rgba(220,230,255,.18)");
    }
  }
  /* Wegpunkte */
  map.nodes.forEach((n, i) => {
    const l = n.level, y = n.y + oy, on = i === pick, rec = loadRecord(l.id), tag = l.tutorial ? "T" : String(l.id);
    if (y < -20 || y > H + 20) return;
    if (i >= open) { lockedNode(n.x, y, l); return; }
    if (fresh && fresh.i === i) burst(n.x, y, (now - fresh.t) / 1000);
    if (on) { const p = 0.5 + 0.5 * Math.sin(now / 300); g.strokeStyle = `rgba(255,255,255,${0.25 + 0.35 * p})`; g.lineWidth = 0.6; g.beginPath(); g.arc(n.x, y, 8 + p * 2, 0, Math.PI * 2); g.stroke(); }
    if (l.boss) {                                           // Boss: Raute statt Kreis
      const core = hasCore(l.id);
      g.save(); g.translate(n.x, y); g.rotate(Math.PI / 4);
      g.fillStyle = on ? "#ffffff" : core ? CORE_COLOR : "rgba(10,12,30,.85)"; g.fillRect(-4.6, -4.6, 9.2, 9.2);
      g.strokeStyle = core ? CORE_COLOR : UI.ink; g.lineWidth = 0.7; g.strokeRect(-4.6, -4.6, 9.2, 9.2); g.restore();
    } else {
      g.beginPath(); g.arc(n.x, y, on ? 5.2 : 4.2, 0, Math.PI * 2);
      g.fillStyle = on ? "#ffffff" : rec ? "rgba(235,240,255,.9)" : "rgba(10,12,30,.85)"; g.fill();
      g.strokeStyle = UI.ink; g.lineWidth = 0.7; g.stroke();
    }
    textMid(tag, n.x, y, 0.5, "center", undefined, on || rec || (l.boss && hasCore(l.id)) ? UI.dark : UI.ink, { bold: true, track: 0, flat: true });
    /* Name neben dem Punkt, auf der Seite zum Rand hin */
    const left = n.x > 104, lx = n.x + (left ? -10 : 10);
    textMid(l.titel, lx, y, on ? 0.6 : 0.5, left ? "right" : "left", undefined, on ? UI.ink : UI.strong, { track: 0.18 });
    if (rec) { const nw = measure(l.titel, on ? 0.6 : 0.5, { track: 0.18 }); textMid(rec.rank, lx + (left ? -nw - 5 : nw + 5), y, 0.5, "center", undefined, RANK[rec.rank] || UI.ink, { bold: true, track: 0 }); }
    const hit = TOUCH ? 13 : 8;                         // Handy: grössere Tippfläche
    buttons.push({ x: n.x - hit, y: y - hit, w: hit * 2, h: hit * 2, action: () => on ? playLevel(l) : (pick = i) });
  });

  /* Kopf und Fuss lesbar halten */
  let sh = g.createLinearGradient(0, 0, 0, 24); sh.addColorStop(0, "rgba(6,8,20,.85)"); sh.addColorStop(1, "rgba(6,8,20,0)"); g.fillStyle = sh; g.fillRect(LEFT(), 0, FULL_W(), 24);
  sh = g.createLinearGradient(0, H - 26, 0, H); sh.addColorStop(0, "rgba(6,8,20,0)"); sh.addColorStop(1, "rgba(6,8,20,.9)"); g.fillStyle = sh; g.fillRect(LEFT(), H - 26, FULL_W(), 26);
  text("LEVEL WÄHLEN", 12, 7, 0.9, "left", undefined, UI.ink, { track: 0.24 });
  version(CFG.version);

  /* Info-Karte und Fusszeile sind HTML (js/menuhtml.js, Aussehen in css/style.css «Level-Karte») */
  const l = map.nodes[pick].level, rec = loadRecord(l.id), core = hasCore(l.id);
  const hints = [["ESC", "ZURÜCK", () => setView(null)], ["↑ ↓", "LEVEL"], ["ENTER", "SPIELEN", () => playLevel(map.nodes[pick].level)]];
  showCustom("levelkarte", JSON.stringify([l.id, rec, core, message]), () => cardHtml(l, rec, core, hints));
}

/* Karte rechts als HTML: Vorschau, Nummer, Name, Beschreibung, Rang, Highscore, Boss-Kern */
const pictures = {};
const pictureUrl = kind => pictures[kind] || (pictures[kind] = levelPicture(kind).toDataURL());
function cardHtml(l, rec, core, hints) {
  const box = el("div", "levelkarte"), card = el("div", "karte");
  const img = el("img", "bild"); img.alt = ""; img.src = pictureUrl(l.tutorial ? "tutorial" : l.stimmung === "sturm" ? "sturm" : "wald");
  const head = el("div", "kopf"); head.append(el("span", "nummer", l.tutorial ? "T" : String(l.id)), el("span", "name", l.titel));
  card.append(img, head, el("p", "beschreibung", l.info));
  const row = (label, value, color) => { const r = el("div", "wert-zeile"); const v = el("span", "wert", value); if (color) v.style.color = color; r.append(el("span", "bez", label), v); card.append(r); };
  row("RANG", rec ? rec.rank : "–", rec ? RANK[rec.rank] : null);
  row("HIGHSCORE", rec ? String(rec.score) : "–");
  if (l.boss) row("BOSS-KERN", (core ? "◆ ERHALTEN" : "◇ OFFEN"), core ? CORE_COLOR : null);
  box.append(card);
  if (message) box.append(el("p", "meldung", message));
  box.append(htmlFooter(hints));
  return box;
}

/* Gesperrter Wegpunkt: dunkler Kreis mit Schloss, Name blass */
function lockedNode(x, y, l) {
  g.beginPath(); g.arc(x, y, 4.2, 0, Math.PI * 2); g.fillStyle = "rgba(10,12,30,.9)"; g.fill();
  g.strokeStyle = "rgba(220,230,255,.35)"; g.lineWidth = 0.6; g.stroke();
  g.fillStyle = "rgba(220,230,255,.6)";                    // Schloss: Bügel und Körper
  g.fillRect(x - 1.6, y - 0.4, 3.2, 2.4);
  g.strokeStyle = "rgba(220,230,255,.6)"; g.lineWidth = 0.5; g.beginPath(); g.arc(x, y - 0.6, 1.1, Math.PI, 0); g.stroke();
  const left = x > 104;
  textMid("GESPERRT", x + (left ? -10 : 10), y, 0.45, left ? "right" : "left", undefined, "rgba(220,230,255,.4)", { track: 0.2 });
}
/* Neu freigeschaltet: Lichtring, der sich ausbreitet, und ein kurzer Hinweis */
function burst(x, y, t) {
  if (t < 0 || t > 3) return;
  for (let k = 0; k < 2; k++) {
    const p = Math.min(1, (t - k * 0.25) / 1.1); if (p <= 0) continue;
    g.strokeStyle = `rgba(255,255,255,${(1 - p) * 0.8})`; g.lineWidth = 1.2 * (1 - p) + 0.3;
    g.beginPath(); g.arc(x, y, 6 + p * 26, 0, Math.PI * 2); g.stroke();
  }
  const a = t < 0.3 ? t / 0.3 : t > 2.4 ? (3 - t) / 0.6 : 1;
  g.globalAlpha = Math.max(0, a);
  textMid("FREIGESCHALTET", x, y - 14 - Math.min(1, t * 2) * 3, 0.5, "center", undefined, "#ffffff", { track: 0.24 });
  g.globalAlpha = 1;
}
