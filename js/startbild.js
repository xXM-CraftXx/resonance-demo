/* ================= STARTBILD: der Titelbildschirm =================
   Gemalt wie ein Pixel-Art-Bild in Ebenen (von hinten nach vorne):
   Abendhimmel mit Wolken · ferne Bergkette im Dunst · der Gipfel: scharfe Grate, Lichtseite warm, Schattenseite kühl,
   Schnee an den Graten, Cyan-Adern laufen von der Turm-Ruine auf der Spitze hinab, darüber ein Gewitter, in dem etwas glimmt ·
   bewaldete Hügel mit einzelnen Tannen (je weiter weg, desto kleiner und dunstiger) · auf einem Hügel ein zerfallener
   Torbogen und ein halb versunkener Resonanz-Ring · ein Fluss spiegelt den Himmel und führt zum Berg · vorne rahmen Tannen das Bild.
   Das Bild steht still; bewegt sind nur Licht in den Adern, Gewitter, Blitz, Glimmen der Ruinen, Glitzern und Glühwürmchen.
   Farben: PAL. Lage: PEAK (Gipfel), RUIN (Torbogen), RIVER. */
import { FULL_W, H, LEFT, W, g } from "./stage.js";

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = list => list.map(hex);
const PAL = {
  sky: ramp(["#0a0c2a", "#10143a", "#18194c", "#24205e", "#36266e", "#502c7a", "#743580", "#9c4282", "#c45682", "#e57480", "#f7997c", "#ffc286"]),
  fog: hex("#8a6a9e"),
  far:  { shadow: ramp(["#3a3c78", "#46468a"]), lit: ramp(["#6a5a98", "#8a6aa2", "#b07aa6"]), snowS: ramp(["#7a80bc", "#8c90c8"]), snowL: ramp(["#c8c0e2", "#ecdcee"]), rim: hex("#ffd2c0") },
  peak: { shadow: ramp(["#161a44", "#1e2252", "#282a62"]), lit: ramp(["#4a3672", "#6e4280", "#9a5084", "#c8667e"]), snowS: ramp(["#4a5498", "#6470b4", "#7e88c8"]), snowL: ramp(["#c8c4e8", "#f0e6f2", "#fff6ee"]), rim: hex("#ffb48c") },
  hillFar:  { body: ramp(["#262a5a", "#2e3266"]), tree: ramp(["#1c2050", "#252a5c"]), rim: hex("#5a4a86") },
  hillMid:  { body: ramp(["#161c40", "#1c234a"]), tree: ramp(["#10163a", "#171e44"]), rim: hex("#4a3a70") },
  hillNear: { body: ramp(["#0b1028", "#10163a"]), tree: ramp(["#080c22", "#0d1230"]), rim: hex("#3a2c5c") },
  stone: ramp(["#262a54", "#3a3e6a", "#585a86", "#8480a8", "#c2a8c4"]), cyan: "#62f2ff", cyanDim: "#2a7aa0"
};
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map(r => r.map(v => (v + 0.5) / 16));
const dith = (x, y) => BAYER[y & 3][x & 3];
const pick = (list, t, x, y) => { const f = Math.max(0, Math.min(0.9999, t)) * (list.length - 1), i = Math.floor(f); return list[Math.min(list.length - 1, i + (f - i > dith(x, y) ? 1 : 0))]; };
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise1(x, seed) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, seed) + (hash(i + 1, seed) - hash(i, seed)) * u; }
const fbm1 = (x, seed) => (noise1(x, seed) * 0.55 + noise1(x * 2.1, seed + 1) * 0.3 + noise1(x * 4.3, seed + 2) * 0.15);

const HORIZON = 120, PEAK = { x: 236, y: 34 }, RUIN = { x: 92, y: 117 };
const RIVER = { x0: 150, x1: 214, y1: HORIZON + 15 };

/* ---------- Malfläche: Pixel direkt setzen ---------- */
function painter() {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), img = x.createImageData(W, H), d = img.data;
  return {
    c, put(px, py, col) { px |= 0; py |= 0; if (px < 0 || py < 0 || px >= W || py >= H) return; const i = (py * W + px) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; },
    done() { x.putImageData(img, 0, 0); return c; }
  };
}

/* ---------- Himmel und Wolken ---------- */
const SUN = { x: 300, y: HORIZON - 6 };
const skyCol = (x, y) => { const glow = Math.max(0, 1 - Math.hypot((x - SUN.x) / 190, (y - SUN.y) / 75)); return pick(PAL.sky, Math.pow(Math.max(0, y) / HORIZON, 1.2) * 0.78 + glow * 0.34, x, y); };
function sky(p) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) p.put(x, y, skyCol(x, y));
  for (let k = 0; k < 80; k++) { const x = hash(k, 3) * W, y = hash(k, 9) * 50, b = hash(k, 5) > 0.75 ? 255 : 160; p.put(x, y, [b, b, 255]); }
  /* Wolkenbänder, von unten rechts angeleuchtet */
  const banks = [[296, 62, 40, 12, 1], [40, 58, 34, 9, 4]];
  for (const [cx, cy, rx, ry, s] of banks) for (let y = cy - ry * 2; y <= cy + 3; y++) for (let x = cx - rx - 6; x <= cx + rx + 6; x++) {
    const top = cy - ry * (0.35 + 0.9 * fbm1(x * 0.12, s * 11)) * Math.max(0, 1 - ((x - cx) / rx) ** 2);   // geballte Oberkante
    const bottom = cy + 2 - Math.abs(Math.sin(x * 0.3 + s)) * 1.5;
    if (y < top || y > bottom || top > cy - 1) continue;
    const lit = y - top < 1.5, under = bottom - y < 1.5;
    p.put(x, y, lit ? hex("#ffb59a") : under ? hex("#d06c80") : dith(x, y) > 0.55 ? hex("#8a4482") : hex("#643478"));
  }
}

/* ---------- Berge mit Facetten ---------- */
function silhouette(x0, y0, x1, y1, rough, seed) {           // gezackte Linie (Mittelpunkt-Verschiebung), y für jedes x
  let pts = [[x0, y0], [x1, y1]], amp = rough;
  for (let it = 0; it < 7; it++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; next.push([(ax + bx) / 2, (ay + by) / 2 + (hash(ax * 7.3 + bx, seed + it) - 0.5) * amp]); next.push(pts[i]); }
    pts = next; amp *= 0.55;
  }
  return x => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; return ay + (by - ay) * (x - ax) / Math.max(0.001, bx - ax); } return y1; };
}
/* Grat: Linie von oben nach unten, leicht gezackt; gibt x für jedes y */
const ridge = (ax, ay, bx, by, seed) => y => ax + (bx - ax) * (y - ay) / (by - ay) + (fbm1(y * 0.25, seed) - 0.5) * 3;
function mountain(p, sx, sy, left, right, base, pal, haze, seed, snowFrac = 0.38) {
  const topL = silhouette(left, base, sx, sy, (sx - left) * 0.22, seed), topR = silhouette(sx, sy, right, base, (right - sx) * 0.22, seed + 50);
  const top = x => x < sx ? topL(x) : topR(x);
  const main = ridge(sx, sy, sx - (right - left) * 0.06, base, seed + 1);
  const ridgesL = [0.35, 0.68].map((f, k) => { const rx = sx - (sx - left) * f; return [ridge(rx, topL(rx), rx - (sx - left) * 0.12, base, seed + 3 + k), topL(rx)]; });
  const ridgesR = [0.3, 0.62].map((f, k) => { const rx = sx + (right - sx) * f; return [ridge(rx, topR(rx), rx - (right - sx) * 0.2, base, seed + 7 + k), topR(rx)]; });
  const fog = PAL.fog;
  for (let x = Math.floor(left); x <= Math.ceil(right); x++) {
    const ty = Math.ceil(top(x));
    for (let y = ty; y < base; y++) {
      const mx = main(y), litSide = x >= mx;
      let t, onRidge = Math.abs(x - mx) < 0.8 && y > sy + 2;
      if (litSide) {                                          // Lichtseite: Facetten zwischen den Graten, abwechselnd hell
        let face = 0; for (const [r, y0] of ridgesR) { if (y >= y0 && x > r(y)) face++; if (y >= y0 && Math.abs(x - r(y)) < 0.8) onRidge = true; }
        t = [0.55, 0.85, 0.65][face];
      } else {
        let face = 0; for (const [r, y0] of ridgesL) { if (y >= y0 && x < r(y)) face++; if (y >= y0 && Math.abs(x - r(y)) < 0.8) onRidge = true; }
        t = [0.6, 0.25, 0.45][face];
      }
      t -= (y - sy) / (base - sy) * 0.3;                      // unten dunkler
      const snowLine = sy + (base - sy) * snowFrac + (fbm1(x * 0.22, seed + 9) - 0.5) * 8;
      const nearRidge = Math.min(Math.abs(x - mx), ...ridgesL.concat(ridgesR).map(([r]) => Math.abs(x - r(y))));
      const snow = y < snowLine + Math.max(0, 9 - nearRidge * 2.5);   // Schnee zieht an den Graten weiter hinab
      let col = snow ? (litSide ? pick(pal.snowL, t + 0.15, x, y) : pick(pal.snowS, t + 0.2, x, y)) : (litSide ? pick(pal.lit, t, x, y) : pick(pal.shadow, t + 0.2, x, y));
      if (onRidge && litSide) col = snow ? pal.snowL[pal.snowL.length - 1] : pal.rim;                 // Gratlinie im Licht
      if (y === ty && x > sx) col = pal.rim;                                                         // Kante gegen den Himmel
      p.put(x, y, haze ? mix(col, fog, haze) : col);
    }
  }
  return { top, main };
}

/* ---------- Hügel mit Tannen ---------- */
function tinyPine(p, x, ground, h, pal, haze) {
  x = Math.round(x); ground = Math.round(ground);
  for (let r = 0; r < h; r++) {
    const half = Math.floor(r * 0.36 + (r % 3 === 2 ? 0.6 : 0)), y = ground - h + r;
    for (let i = -half; i <= half; i++) { const col = i === half && half > 0 ? pal.rim : pick(pal.tree, (i + half) / (2 * half + 1), x + i, y); p.put(x + i, y, haze ? mix(col, PAL.fog, haze) : col); }
  }
  p.put(x, ground, pal.tree[0]);
}
function hill(p, baseY, amp, freq, seed, pal, haze, treeH, density) {
  const top = x => baseY - amp * fbm1(x * freq, seed);
  for (let x = 0; x < W; x++) { const ty = Math.ceil(top(x)); for (let y = ty; y < H; y++) { const col = y === ty ? pal.rim : pick(pal.body, (y - ty) / 30, x, y); p.put(x, y, haze ? mix(col, PAL.fog, haze) : col); } }
  const trees = [];                                         // Tannen auf dem Kamm und darunter, hinten zuerst
  for (let k = 0; k < density; k++) { const x = hash(k, seed + 31) * (W + 10) - 5, row = hash(k, seed + 37); trees.push([x, top(x) + 1 + row * row * 16, treeH * (0.7 + 0.5 * hash(k, seed + 41)) * (1 + row * 0.3)]); }
  trees.sort((a, b) => a[1] - b[1]);
  for (const [x, gy, h] of trees) tinyPine(p, x, gy, Math.round(h), pal, haze);
  return top;
}

/* ---------- Fluss: spiegelt den Himmel, führt zum Berg ---------- */
function river(p) {
  for (let y = RIVER.y1; y < H; y++) {
    const [cx, half] = riverAt(y);
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
      const edge = Math.abs(x - cx) > half - 1;
      const s = skyCol(x, Math.max(0, 2 * HORIZON - y - 4));                 // Spiegelung des Himmels
      let col = edge ? hex("#0c1230") : (y % 3 === 0 && dith(x, y) > 0.6 ? mix(s, [255, 220, 200], 0.25) : mix(s, [20, 20, 60], 0.3));
      p.put(x, y, col);
    }
  }
}

/* Lage des Flusses in Zeile y: [Mitte, halbe Breite] */
const riverAt = y => { const k = (y - RIVER.y1) / (H - RIVER.y1); return [RIVER.x1 + (RIVER.x0 - RIVER.x1) * k + Math.sin(k * 7) * 10 * k, 3 + Math.pow(k, 1.4) * 32]; };
const inRiver = (x, y, pad = 0) => { if (y < RIVER.y1) return false; const [cx, half] = riverAt(y); return Math.abs(x - cx) <= half + pad; };

/* ---------- Pflanzen und Felsen für den Vordergrund ---------- */
const V = {
  bush: ramp(["#0a1028", "#101a3a", "#18244a"]), bushRim: hex("#4a3a72"), bushHi: hex("#7a5288"),
  rock: ramp(["#121834", "#20284c", "#323a62", "#4c4e7a"]), rockRim: hex("#9a80aa"),
  grass: ramp(["#16203e", "#22304e", "#30405e"]), grassTip: hex("#6a5086"),
  flower: [hex("#e08aa8"), hex("#ffc2a0"), hex("#62f2ff")]
};
function bush(p, x, y, r, seed) {                        // Busch: Klumpen aus Kreisen, oben rechts im Licht
  const blobs = [[0, 0, r], [-r * 0.7, r * 0.3, r * 0.7], [r * 0.7, r * 0.35, r * 0.65], [r * 0.1, -r * 0.45, r * 0.6]];
  for (let yy = Math.floor(y - r * 1.2); yy <= y + r; yy++) for (let xx = Math.floor(x - r * 1.8); xx <= x + r * 1.8; xx++) {
    let inside = false, lit = 0;
    for (const [bx, by, br] of blobs) { const dx = xx - (x + bx), dy = yy - (y + by), d = Math.hypot(dx, dy) + (hash(xx, yy + seed) - 0.5) * 1.2; if (d <= br) { inside = true; lit = Math.max(lit, (dx * 0.6 - dy) / br); } }
    if (!inside || yy > y + r * 0.6) continue;
    const col = lit > 0.85 ? V.bushHi : lit > 0.55 ? V.bushRim : pick(V.bush, 0.3 + lit * 0.6, xx, yy);
    p.put(xx, yy, col);
  }
}
function rock(p, x, y, w, h) {                            // Felsbrocken: flache Ellipse, oben rechts Lichtkante
  for (let yy = Math.floor(y - h); yy <= y; yy++) for (let xx = Math.floor(x - w); xx <= x + w; xx++) {
    const dx = (xx - x) / w, dy = (yy - y) / h, d = dx * dx + dy * dy + (hash(xx * 3, yy) - 0.5) * 0.15;
    if (d > 1) continue;
    const lit = dx * 0.7 - dy * 0.9;
    p.put(xx, yy, d > 0.78 && lit > 0.35 ? V.rockRim : pick(V.rock, 0.25 + lit * 0.55 + (dy > 0.5 ? -0.3 : 0), xx, yy));
  }
}
function tuft(p, x, y, h, seed) {                          // Grasbüschel: einzelne Halme, Spitzen heller
  for (let k = 0; k < 4; k++) {
    const lean = (hash(k, seed) - 0.5) * 2, len = Math.max(2, Math.round(h * (0.5 + hash(k, seed + 1) * 0.6)));
    for (let i = 0; i < len; i++) p.put(x + k - 1 + Math.round(lean * i / len), y - i, i === len - 1 ? V.grassTip : pick(V.grass, i / len, x + k, y - i));
  }
}
function decorate(p, nearTop, midTop) {
  /* Talboden um den Fluss: Büsche, Steine, Gras, Schilf, ein paar Blüten */
  const free = (x, y) => y > midTop(x) + 10 && y < nearTop(x) - 1 && !inRiver(x, y, 2);
  const items = [];
  for (let k = 0; k < 900 && items.length < 140; k++) {
    const x = hash(k, 101) * W, y = HORIZON + 22 + hash(k, 102) * (H - HORIZON - 22);
    if (!free(x, y)) continue;
    const r = hash(k, 103);
    items.push([y, r < 0.32 ? "busch" : r < 0.45 ? "fels" : "gras", x, k]);
  }
  for (let y = RIVER.y1 + 6; y < H; y += 2) {               // Schilf an beiden Ufern
    const [cx, half] = riverAt(y);
    for (const side of [-1, 1]) if (hash(y, side + 7) > 0.45) items.push([y, "schilf", cx + side * (half + 2 + hash(y, side) * 2), y * side]);
  }
  /* Hang vorne links und rechts: grössere Büsche, Felsen, kleine Tannen, Gras an der Kante */
  for (let k = 0; k < 130; k++) {
    const x = hash(k, 201) * W, top = nearTop(x); if (top > H - 4) continue;
    const y = top + 2 + hash(k, 202) * Math.min(26, H - top - 2), r = hash(k, 203);
    items.push([y, r < 0.4 ? "busch2" : r < 0.6 ? "fels2" : r < 0.75 ? "tanne" : "gras", x, k + 500]);
  }
  for (let x = 0; x < W; x += 3) { const top = nearTop(x); if (top < H - 2 && hash(x, 9) > 0.3) items.push([top + 1, "gras", x + hash(x, 11) * 2, x + 900]); }
  for (let k = 0; k < 9; k++) {                                 // Waldrand, aus dem der Fluss kommt
    const [cx] = riverAt(RIVER.y1), x = cx - 10 + k * 2.6 + hash(k, 301) * 2, y = RIVER.y1 + 1 + hash(k, 302) * 3;
    items.push([y, k % 3 === 1 ? "tanne" : "busch", x, k + 1200]);
  }
  items.sort((a, b) => a[0] - b[0]);                        // hinten zuerst
  for (const [y, what, x, k] of items) {
    const depth = (y - HORIZON) / (H - HORIZON);             // weiter vorne = grösser
    if (what === "busch") bush(p, x, y, k >= 1200 ? 2.5 + hash(k, 1) * 1.5 : 1.5 + depth * 4 + hash(k, 1) * 1.5, k);
    else if (what === "busch2") bush(p, x, y, 4 + hash(k, 1) * 4, k);
    else if (what === "fels") rock(p, x, y, 2 + depth * 4 + hash(k, 2) * 2, 1.5 + depth * 2.5);
    else if (what === "fels2") rock(p, x, y, 5 + hash(k, 2) * 6, 3 + hash(k, 3) * 3);
    else if (what === "tanne") tinyPine(p, x, y, Math.round(k >= 1200 ? 9 + hash(k, 4) * 4 : 12 + hash(k, 4) * 10), k >= 1200 ? PAL.hillMid : PAL.hillNear, 0);
    else if (what === "schilf") { const h = 3 + Math.round(depth * 6 * hash(k, 5) + 1); for (let i = 0; i < h; i++) p.put(x + (i > h * 0.6 ? 1 : 0), y - i, i === h - 1 ? V.grassTip : V.grass[1]); }
    else { tuft(p, Math.round(x), Math.round(y), 2 + depth * 4, k); if (hash(k, 6) > 0.86) p.put(x + 1, y - 3 - depth * 2, V.flower[Math.floor(hash(k, 7) * 3)]); }
  }
}

/* ---------- Ruinen ---------- */
function ruins(p, ground) {
  const S = PAL.stone, gy = Math.round(ground(RUIN.x));
  const pillar = (x, h, broken) => {
    for (let y = gy - h; y <= gy; y++) for (let i = 0; i < 5; i++) {
      if (y <= gy - h + 1 && broken && i > 2 - (y - (gy - h))) continue;   // abgebrochene Kante
      const col = i === 4 ? S[3] : i === 0 ? S[0] : (y + i * 2) % 6 === 0 ? S[0] : i === 3 ? S[2] : S[1];
      p.put(x + i, y, col);
    }
    p.put(x + 4, gy - h, S[4]);
  };
  pillar(RUIN.x, 26, false); pillar(RUIN.x + 20, 17, true);
  for (let a = 0; a <= 0.6; a += 0.015) {                    // Bogen: nur die linke Hälfte steht noch
    const ax = RUIN.x + 12 - Math.cos(a * Math.PI) * 10, ay = gy - 26 - Math.sin(a * Math.PI) * 9;
    for (let w = 0; w < 4; w++) p.put(ax, ay - w, w === 3 ? S[4] : w === 0 ? S[0] : S[2]);
  }
  const rx = RUIN.x + 36, ry = Math.round(ground(RUIN.x + 36)) + 2;   // halb versunkener Ring
  for (let a = Math.PI; a <= Math.PI * 2; a += 0.02) for (let w = 0; w < 2; w++) {
    const x = rx + Math.cos(a) * (10 - w), y = ry + Math.sin(a) * (7 - w);
    p.put(x, y, Math.cos(a) > 0.3 ? S[3] : S[1]);
  }
  p.put(RUIN.x + 24, gy, S[2]); p.put(RUIN.x + 25, gy, S[1]); p.put(RUIN.x - 4, gy, S[2]);   // Trümmer
  return { gy, ring: { x: rx, y: ry } };
}
function spire(p, x, y) {                                    // abgebrochener Turm auf dem Gipfel
  const S = [hex("#0c0e26"), hex("#161a3a"), hex("#3a3a6a")];
  for (let yy = y - 16; yy <= y + 2; yy++) for (let i = -2; i <= 2; i++) {
    if (yy < y - 12 && (i === -2 || (yy < y - 14 && i > 0))) continue;   // gezackter, abgebrochener Kopf
    p.put(x + i, yy, i === 2 ? S[2] : i === -2 ? S[0] : S[1]);
  }
  for (let k = 0; k < 6; k++) p.put(x + 4 + k, y - 9 - k, S[1]);       // Rest einer Strebe
}

/* ---------- Tannen vorne: grosse Silhouetten ---------- */
function pine(h, seed) {
  const w = Math.round(h * 0.5), c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"), cx = w / 2, tiers = 7 + Math.round(seed * 3);
  const put = (i, y, col) => { x.fillStyle = col; x.fillRect(i, y, 1, 1); };
  x.fillStyle = "#05070f"; x.fillRect(Math.round(cx) - 1, Math.round(h * 0.75), 3, h);
  for (let n = 0; n < tiers; n++) {
    const k = (n + 1) / tiers, y0 = Math.round(h * (0.02 + 0.7 * (n / tiers))), y1 = Math.round(h * (0.12 + 0.72 * k)), span = w * 0.48 * Math.pow(k, 0.85);
    for (let y = y0; y <= y1; y++) {
      const q = (y - y0) / Math.max(1, y1 - y0), half = Math.max(0.5, span * q + (hash(y, seed * 9 + n) - 0.5) * 2.4);
      for (let i = Math.floor(cx - half); i <= Math.ceil(cx + half); i++) {
        const u = (i - (cx - half)) / (2 * half);
        if (q > 0.85 && (u < 0.12 || u > 0.88) && hash(i, y + n) > 0.4) continue;
        put(i, y, u > 0.9 ? "#5a3c6a" : u > 0.74 && dith(i, y) > 0.45 ? "#1a2040" : q > 0.8 ? "#04060e" : "#0a0e1e");
      }
    }
  }
  return c;
}
/* ---------- Gewitterwolke ---------- */
function storm() {
  const w = 130, h = 50, c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"), blobs = [];
  for (let k = 0; k < 14; k++) { const near = k < 6; blobs.push([w / 2 + (hash(k, 31) - 0.5) * (near ? 40 : 110), h * 0.55 + (hash(k, 32) - 0.5) * (near ? 10 : 16), 8 + hash(k, 33) * (near ? 20 : 14), 4 + hash(k, 34) * 7]); }
  const on = (i, y) => { if (y < 0 || y >= h || i < 0 || i >= w) return false; let v = 0; for (const [cx, cy, rx, ry] of blobs) v = Math.max(v, 1 - ((i - cx) / rx) ** 2 - ((y - cy) / ry) ** 2); return v + (fbm1(i * 0.15 + y * 0.3, 5) - 0.5) * 0.25 > 0.1; };
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    if (!on(i, y)) continue;
    x.fillStyle = !on(i, y - 1) ? "#5a4e94" : !on(i, y - 2) && dith(i, y) > 0.4 ? "#2e2450" : !on(i, y + 2) ? "#0c0a1c" : dith(i, y) > 0.8 ? "#2a2048" : "#1a1430";
    x.fillRect(i, y, 1, 1);
  }
  return c;
}

/* ---------- Adern: leuchtende Linien, die von der Ruine den Berg hinablaufen ---------- */
function veins(main) {
  const list = [];
  const walk = (x, y, dir, len, seed) => { const path = []; for (let k = 0; k < len; k++) { path.push([Math.round(x), Math.round(y)]); y += 1; x += dir * (hash(k, seed) > 0.55 ? 1 : 0) + (hash(k, seed + 1) > 0.85 ? -dir : 0); } return path; };
  list.push(walk(PEAK.x + 1, PEAK.y + 3, 0.3, 44, 1));
  list.push(walk(PEAK.x + 3, PEAK.y + 12, 1, 34, 2));
  list.push(walk(PEAK.x + 2, PEAK.y + 22, 1.4, 28, 3));
  list.push(walk(PEAK.x - 2, PEAK.y + 16, -0.9, 30, 4));
  return list;
}

let art = null;
function build() {
  const back = painter();
  sky(back);
  mountain(back, 70, 72, -30, 170, HORIZON + 2, PAL.far, 0.38, 11, 0.32);          // ferne Kette links
  mountain(back, 140, 80, 60, 210, HORIZON + 2, PAL.far, 0.3, 21, 0.3);
  mountain(back, 312, 64, 250, 380, HORIZON + 2, PAL.far, 0.34, 31, 0.32);        // ferne Kette rechts
  mountain(back, PEAK.x, PEAK.y, 150, 330, HORIZON + 4, PAL.peak, 0, 41, 0.36);    // der Gipfel
  spire(back, PEAK.x, PEAK.y);
  const front = painter();
  /* Hügel: nur auf die vordere Fläche (durchsichtig dazwischen) */
  const farTop = hill(front, HORIZON + 2, 10, 0.02, 51, PAL.hillFar, 0.25, 5, 160);
  const midTop = hill(front, HORIZON + 16, 14, 0.016, 61, PAL.hillMid, 0.08, 8, 90);
  river(front);
  const ruin = ruins(front, midTop);
  const nearTop = (x => { const f = x => (x < 120 ? 150 - (120 - x) * 0.25 : x > 230 ? 150 - (x - 230) * 0.3 : 200) - 6 * fbm1(x * 0.05, 71); return f; })();
  for (let x = 0; x < W; x++) { const ty = Math.ceil(nearTop(x)); for (let y = ty; y < H; y++) front.put(x, y, y === ty ? PAL.hillNear.rim : pick(PAL.hillNear.body, (y - ty) / 20, x, y)); }
  decorate(front, nearTop, midTop);
  art = {
    back: back.done(), front: front.done(), storm: storm(), ember: null, veins: veins(),
    ruin, pines: [[pine(176, 0.2), -54, 6], [pine(128, 0.6), 2, 56], [pine(156, 0.4), 252, 28], [pine(116, 0.8), 290, 70]],
    glitter: Array.from({ length: 30 }, (_, k) => {          // Glitzern: nur auf dem Wasser
      const y = RIVER.y1 + 2 + Math.floor(hash(k, 81) * (H - RIVER.y1 - 4)), [cx, half] = riverAt(y);
      return [Math.round(cx + (hash(k, 82) - 0.5) * (half - 1) * 1.8), y];
    })
  };
  void farTop;
  /* Glut im Inneren der Gewitterwolke: rotes Rauschen, nur innerhalb der Wolke, zur Mitte stärker */
  const e = document.createElement("canvas"); e.width = art.storm.width; e.height = art.storm.height;
  const ex = e.getContext("2d"), ew = e.width, eh = e.height;
  for (let y = 0; y < eh; y++) for (let x = 0; x < ew; x++) {
    const d = Math.hypot((x - ew / 2) / (ew * 0.32), (y - eh * 0.62) / (eh * 0.42)), v = (1 - d) + (fbm1(x * 0.12 + y * 0.21, 91) - 0.5) * 0.7;
    if (v > 0.25 + dith(x, y) * 0.3) { ex.fillStyle = v > 0.7 ? "#ff6a8a" : "#a02a5a"; ex.fillRect(x, y, 1, 1); }
  }
  ex.globalCompositeOperation = "destination-in"; ex.drawImage(art.storm, 0, 0);
  art.ember = e;
}

/* Blitz am Gipfel: etwa alle 6 Sekunden, kurz und doppelt. 0 = kein Blitz (auch für den Donner in js/natur.js) */
export const lightningAt = t => { const cycle = (t + 2) % 6.1; return cycle < 0.07 ? 1 : cycle > 0.14 && cycle < 0.2 ? 0.55 : 0; };

/* ---------- Zeichnen ---------- */
export function drawStartScreen(t) {
  if (!art) build();
  g.save(); g.imageSmoothingEnabled = false;
  const k = FULL_W() / W; g.translate(LEFT(), -(H * k - H) / 2); g.scale(k, k);   // breite Bildschirme: Bild füllt die Breite
  /* Blitz: etwa alle 6 Sekunden, kurz und doppelt */
  const flash = lightningAt(t);
  g.drawImage(art.back, 0, 0);
  if (flash) {
    const lg = g.createRadialGradient(PEAK.x, PEAK.y - 12, 0, PEAK.x, PEAK.y - 12, 150);
    lg.addColorStop(0, `rgba(210,215,255,${0.35 * flash})`); lg.addColorStop(1, "rgba(210,215,255,0)");
    g.fillStyle = lg; g.fillRect(0, 0, W, HORIZON);
  }
  /* Adern: dunkles Cyan, ein heller Lichtpuls läuft hinab */
  art.veins.forEach((path, k) => {
    const head = ((t * 18 + k * 13) % (path.length + 20));
    path.forEach(([x, y], i) => {
      const d = head - i, bright = d >= 0 && d < 6 ? 1 - d / 6 : 0;
      g.fillStyle = bright > 0.2 ? PAL.cyan : PAL.cyanDim; g.globalAlpha = 0.55 + bright * 0.45; g.fillRect(x, y, 1, 1);
    });
  });
  g.globalAlpha = 1;
  const pulse = 0.5 + 0.5 * Math.sin(t * 1.1);
  g.fillStyle = PAL.cyan; g.globalAlpha = 0.5 + 0.5 * pulse; g.fillRect(PEAK.x, PEAK.y - 8, 1, 1); g.fillRect(PEAK.x - 1, PEAK.y - 3, 1, 1); g.globalAlpha = 1;   // Fenster der Turm-Ruine
  /* Gewitter um den Gipfel, darin ein Glimmen und zwei Lichtpunkte */
  const sx = Math.round(PEAK.x - 65 + Math.sin(t * 0.2) * 3), sy = PEAK.y - 40;
  g.drawImage(art.storm, sx, sy);
  const og = g.createRadialGradient(PEAK.x + 3, PEAK.y - 14, 0, PEAK.x + 3, PEAK.y - 14, 34);   // rötlicher Schein unter der Wolke, auf dem Gipfel
  og.addColorStop(0, `rgba(255,70,110,${0.12 + 0.12 * pulse})`); og.addColorStop(1, "rgba(255,70,110,0)");
  g.fillStyle = og; g.fillRect(PEAK.x - 34, PEAK.y - 48, 72, 68);
  g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.18 + 0.22 * pulse; g.drawImage(art.ember, sx, sy); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
  if (flash) {
    g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.5 * flash; g.drawImage(art.storm, sx, sy); g.globalCompositeOperation = "source-over";
    g.globalAlpha = flash; g.fillStyle = "#f0f2ff";
    let bx = PEAK.x + 16, by = PEAK.y - 16;
    for (let k = 0; k < 5; k++) { const nx = bx + (k % 2 ? 2 : -3); g.fillRect(Math.min(bx, nx), by, Math.abs(nx - bx) + 1, 1); g.fillRect(nx, by, 1, 3); bx = nx; by += 3; }
    g.globalAlpha = 1;
  }
  g.drawImage(art.front, 0, 0);
  /* Ruinen glimmen: Fugen im Torbogen und im Ring */
  const r = art.ruin;
  for (const [x, y, ph] of [[RUIN.x + 2, r.gy - 16, 0], [RUIN.x + 2, r.gy - 6, 1.3], [RUIN.x + 22, r.gy - 9, 2.1], [RUIN.x + 6, r.gy - 33, 2.8], [r.ring.x - 9, r.ring.y - 2, 0.7], [r.ring.x, r.ring.y - 7, 1.8], [r.ring.x + 8, r.ring.y - 3, 2.6]]) {
    const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.4 + ph));
    g.globalAlpha = a; g.fillStyle = PAL.cyan; g.fillRect(x, y, 1, 1); g.globalAlpha = a * 0.25; g.fillRect(x - 1, y - 1, 3, 3);
  }
  g.globalAlpha = 1;
  /* Glitzern auf dem Fluss */
  for (const [x, y] of art.glitter) { const a = Math.max(0, Math.sin(t * 2.2 + x * 0.7 + y)); if (a > 0.6) { g.globalAlpha = a; g.fillStyle = "#ffe2c0"; g.fillRect(x, y, 1, 1); } }
  g.globalAlpha = 1;
  if (flash) { g.fillStyle = `rgba(200,205,255,${0.06 * flash})`; g.fillRect(0, 0, W, H); }
  /* Glühwürmchen */
  for (let k = 0; k < 12; k++) {
    const x = Math.round(30 + ((k * 61) % 270) + Math.sin(t * 0.6 + k) * 6), y = Math.round(166 - ((t * 3 + k * 11) % 34));
    g.globalAlpha = Math.max(0, Math.sin(t * 2 + k * 1.3)) * 0.85; g.fillStyle = "#ffd9a0"; g.fillRect(x, y, 1, 1);
  }
  g.globalAlpha = 1;
  for (const [img, x, y] of art.pines) g.drawImage(img, x, y);
  /* Abdunklung: links für Titel und Liste, unten für die Fusszeile */
  let shade = g.createLinearGradient(0, 0, 200, 0);
  shade.addColorStop(0, "rgba(6,6,22,.45)"); shade.addColorStop(1, "rgba(6,6,22,0)");
  g.fillStyle = shade; g.fillRect(0, 0, 200, H);
  shade = g.createLinearGradient(0, H - 36, 0, H); shade.addColorStop(0, "rgba(6,6,22,0)"); shade.addColorStop(1, "rgba(6,6,22,.5)");
  g.fillStyle = shade; g.fillRect(0, H - 36, W, 36);
  g.restore();
}
