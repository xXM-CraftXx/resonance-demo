/* ================= PLATZHALTER-PIXELART (Stil: Resonance) =================
   Jede Funktion zeichnet EIN Bild in der Grösse, die auch deine eigene PNG haben sollte.
   Stil wie das Startbild (js/startbild.js): Abendrot, Bayer-Raster statt weicher Verläufe,
   Licht kommt von rechts (dort steht die Sonne im Himmel), Schatten sind violett.
   Alles hier ist nur Platzhalter und wird durch geladene PNGs ersetzt. Farben: P. */
import { LANE_COLORS } from "./keys.js";
const lane = k => LANE_COLORS[k].block;                 // Farben der Taste k (in js/keys.js)
const P = {                                               // Farbwelt wie das Startbild: kühle blaue Schatten, warmes Licht an den Kanten
  sky: ["#0a0c2a", "#10143a", "#18194c", "#24205e", "#36266e", "#502c7a", "#743580", "#9c4282", "#c45682", "#e57480", "#f7997c", "#ffc286"],
  sun: ["#fff6da", "#ffe2b8", "#ffc28c"],
  cloud: { shade: "#3a2a64", body: "#643478", mid: "#8a4482", light: "#d06c80", rim: "#ffb59a" },
  far: { base: "#46468a", lit: "#b07aa6", shade: "#3a3c78" },
  near: { base: "#22295c", lit: "#924c84", shade: "#181f46" },
  pineFar: { base: "#1c2050", rim: "#5a4a86", dot: "#252a5c" },
  pineMid: { base: "#10163a", rim: "#4a3a70", dot: "#171e44" },
  rock: { dark: "#0c1028", base: "#20284c", mid: "#323a62", lit: "#4c4e7a", warm: "#c46a84", crack: "#121834" },
  grass: { dark: "#16203e", base: "#22304e", lit: "#30405e", sun: "#6a5086" },
  stone: { dark: "#262a54", base: "#3a3e6a", light: "#8480a8", warm: "#c2a8c4" },
  glow: "#62f2ff", night: ["#080c22", "#0d1230", "#141a3a"]
};
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map(r => r.map(v => (v + 0.5) / 16));
const dith = (x, y) => BAYER[((y % 4) + 4) % 4][((x % 4) + 4) % 4];
function ramp(list, t, x, y) {                            // Farbe aus einer Liste, Zwischenstufen als Raster
  const f = Math.max(0, Math.min(0.9999, t)) * (list.length - 1), i = Math.floor(f);
  return list[Math.min(list.length - 1, i + (f - i > dith(x, y) ? 1 : 0))];
}
let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function sheet(w, h, s, draw) {
  seed = s;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d");
  const r = (col, px, py, pw = 1, ph = 1) => { x.fillStyle = col; x.fillRect(Math.round(px), Math.round(py), Math.round(pw), Math.round(ph)); };
  const disc = (col, cx, cy, rad, inner = 0) => {
    for (let y = -rad; y <= rad; y++) for (let i = -rad; i <= rad; i++) {
      const d = Math.hypot(i, y); if (d <= rad && d >= inner) r(col, cx + i, cy + y);
    }
  };
  draw(r, disc, w, h);
  return c;
}
/* Maske -> Pixel: in(x, y) sagt, was zur Form gehört; paint(x, y, edges) gibt die Farbe.
   edges: r = rechts frei (Sonnenseite), l = links frei, t = oben frei, b = unten frei */
function shape(r, w, h, inside, paint) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inside(x, y)) continue;
    const col = paint(x, y, { r: !inside(x + 1, y), l: !inside(x - 1, y), t: !inside(x, y - 1), b: !inside(x, y + 1), r2: !inside(x + 2, y), t2: !inside(x, y - 2) });
    if (col) r(col, x, y);
  }
}
function pine(r, pal, cx, base, height, width) {          // Tanne in Stufen, rechte Kante im Abendlicht
  r(pal.base, cx - 1, base - height * 0.2, 3, height * 0.2 + 1);
  for (let i = 0; i < height * 0.85; i++) {
    const k = i / (height * 0.85), step = (i % 7) / 7;
    const half = Math.max(0, Math.round(width / 2 * (k * 0.8 + step * 0.3))), y = base - height + i;
    r(pal.base, cx - half, y, half * 2 + 1, 1);
    if (half > 0) r(pal.rim, cx + half, y, 1, 1);
    if (half > 3 && step > 0.7) r(pal.rim, cx + half - 1, y, 1, 1);
  }
}
function cloudBank(r, w, h, list, C = P.cloud) {                       // Wolken mit hellem Rand unten (Sonne steht tief)
  const mask = new Uint8Array(w * h);
  for (const [cx, cy, len] of list) for (let b = 0; b < 6; b++) {
    const bx = cx + (rnd() - 0.5) * len, by = cy + (rnd() - 0.6) * len * 0.22, rx = len * (0.18 + rnd() * 0.2), ry = rx * (0.32 + rnd() * 0.12);
    for (let y = Math.floor(by - ry); y <= by + ry; y++) for (let i = Math.floor(bx - rx); i <= bx + rx; i++)
      if (y >= 0 && y < h && i >= 0 && i < w && ((i - bx) / rx) ** 2 + ((y - by) / ry) ** 2 <= 1) mask[y * w + i] = 1;
  }
  shape(r, w, h, (x, y) => x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x], (x, y, e) => {
    if (e.b) return C.rim;
    if (!mask[(y + 2) * w + x]) return C.light;
    if (e.t) return C.mid;
    return dith(x, y) < 0.3 && mask[Math.max(0, y - 3) * w + x] ? C.shade : C.body;
  });
}
/* Fels mit Schichten: hell an der Sonnenseite, Gras oben */
function rockColor(x, y, e, grassy = true) {
  const R = P.rock, G = P.grass;
  if (grassy && e.t) return dith(x, y) > 0.55 ? G.sun : G.lit;
  if (grassy && e.t2) return G.base;
  let col = (y + Math.round(Math.sin(x * 0.25) * 2)) % 7 === 0 ? R.crack : dith(x, y) > 0.78 ? R.mid : R.base;
  if (e.r) col = R.warm; else if (e.r2) col = R.lit;
  if (e.b) col = R.dark;
  return col;
}

export const ART = {
  himmel: () => sheet(320, 180, 3, (r, disc, w, h) => {  // Abendhimmel; die Sonne steht bei (232, 96), dort beginnen die Lichtstrahlen
    const sx = 232, sy = 96;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const glow = Math.max(0, 1 - Math.hypot((x - sx) / 170, (y - sy) / 90));
      r(ramp(P.sky, Math.pow(y / h, 1.1) * 0.93 + glow * 0.24, x, y), x, y);
    }
    for (let y = -16; y <= 16; y++) for (let x = -16; x <= 16; x++) {
      const d = Math.hypot(x, y);
      if (d < 10) r(P.sun[0], sx + x, sy + y);
      else if (d < 12) r(P.sun[1], sx + x, sy + y);
      else if (d < 16 && dith(x, y) > (d - 12) / 4 + 0.3) r(P.sun[2], sx + x, sy + y);
    }
    for (let i = 0; i < 60; i++) { const y = rnd() * 50; if (rnd() > y / 50) r(rnd() < 0.3 ? "#ffe9f0" : "#b9a6e6", rnd() * w, y); }   // Sterne oben
    cloudBank(r, w, h, [[60, 52, 70], [150, 30, 60], [300, 60, 80], [190, 118, 50], [24, 120, 46], [270, 136, 60]]);
  }),
  berge: () => sheet(320, 120, 11, (r, d, w, h) => {      // zwei Bergketten, Hänge nach rechts im Licht
    for (const [pal, base, amp, n] of [[P.far, 66, 52, 6], [P.near, 88, 38, 8]]) {
      const peaks = Array.from({ length: n + 1 }, (_, i) => [i * w / n + (rnd() - .5) * 20, base - rnd() * amp]);
      peaks[0][0] = 0; peaks[n][0] = w;
      const top = [];
      for (let i = 0; i < n; i++) {
        const [ax, ay] = peaks[i], [bx, by] = peaks[i + 1], mx = (ax + bx) / 2, my = base + 8;
        for (let x = Math.floor(ax); x <= bx; x++) top[x] = Math.round(x < mx ? ay + (my - ay) * (x - ax) / (mx - ax || 1) : my + (by - my) * (x - mx) / (bx - mx || 1));
      }
      for (let x = 0; x < w; x++) {
        const t = top[x] ?? base, facing = (top[x + 1] ?? t) - (top[x - 1] ?? t);   // > 0: fällt nach rechts ab = zur Sonne
        for (let y = t; y < h; y++) {
          const depth = y - t;
          let col = pal.base;
          if (facing > 0 && depth < 7 && dith(x, y) > depth / 7) col = pal.lit;
          else if (facing < 0 && depth < 5 && dith(x, y) > depth / 5) col = pal.shade;
          r(col, x, y);
        }
      }
    }
  }),
  wald_hinten: () => sheet(320, 120, 23, (r, d, w, h) => {
    for (let x = 0; x < w; x += 7) pine(r, P.pineFar, x + rnd() * 5, 86 + rnd() * 8, 22 + rnd() * 30, 14 + rnd() * 8);
    r(P.pineFar.base, 0, 86, w, h - 86);
    for (let i = 0; i < 26; i++) r(P.pineFar.dot, rnd() * w, 92 + rnd() * 24, 3, 1);
  }),
  wald_mitte: () => sheet(320, 140, 41, (r, disc, w, h) => {
    for (const [cx, rad] of [[52, 30], [276, 22]]) {      // alte Resonanz-Ringe aus Stein
      disc(P.stone.dark, cx, 82, rad, rad - 4); disc(P.stone.light, cx, 82, rad - 1, rad - 2);
      for (let a = 0; a < 8; a++) { const k = a / 8 * Math.PI * 2; r(P.stone.warm, cx + Math.cos(k) * (rad - 2) - 1, 82 + Math.sin(k) * (rad - 2) - 1, 3, 3); }
      r(P.pineMid.base, cx - rad, 90, rad * 2 + 1, 4);
    }
    for (let x = 4; x < w; x += 15) {
      const edge = Math.abs(x - w / 2) / (w / 2);           // Mitte bleibt niedrig, damit der Turm gut sichtbar ist
      pine(r, P.pineMid, x + rnd() * 8, 118 + rnd() * 6, 16 + edge * 70 * (0.55 + rnd() * 0.45), 14 + edge * 20);
    }
    r(P.pineMid.base, 0, 116, w, h - 116);
    for (let i = 0; i < 60; i++) r(P.pineMid.dot, rnd() * w, 118 + rnd() * 20, 2 + rnd() * 3, 1);
  }),
  inseln: () => sheet(320, 360, 57, (r, disc, w, h) => {  // schwebende Felsinseln, oben Gras und ein Resonanz-Stein
    const isles = [[38, 62, 52], [284, 128, 44], [66, 214, 30], [268, 286, 56], [24, 332, 36]].map(([cx, cy, wid]) => ({ cx, cy, wid, depth: wid * 0.5, wob: rnd() * 10 }));
    const inside = (x, y) => isles.some(s => {
      const k = (y - s.cy) / s.depth;
      if (k < 0 || k > 1) return false;
      const half = s.wid / 2 * (1 - k * k * 0.9) * (1 - k * 0.35) + Math.sin(y * 0.9 + s.wob) * 1.2;
      return Math.abs(x - s.cx) <= half;
    });
    shape(r, w, h, inside, (x, y, e) => rockColor(x, y, e));
    for (const s of isles) {
      for (let i = 0; i < 4; i++) { const x = s.cx - s.wid / 3 + rnd() * s.wid * 0.66, len = 4 + rnd() * 14; for (let d = 0; d < len; d++) r(d < len * 0.6 ? P.grass.base : P.grass.dark, x, s.cy + s.depth * 0.5 + d); }   // Wurzeln
      const px = Math.round(s.cx - 3);
      r(P.stone.dark, px, s.cy - 11, 6, 11); r(P.stone.base, px, s.cy - 11, 4, 11); r(P.stone.warm, px + 5, s.cy - 11, 1, 11); r(P.stone.light, px, s.cy - 12, 6, 1);
      r(P.glow, px + 2, s.cy - 9, 2, 4); r("#ffffff", px + 2, s.cy - 8, 1, 2);
    }
  }),
  boden: () => sheet(320, 64, 71, (r, d, w, h) => {      // Grasnarbe auf Höhe 8, darunter Fels mit Schichten
    shape(r, w, h, (x, y) => x >= 0 && x < w && y >= 8 && y < h, (x, y, e) => {
      if (y < 10) return dith(x, y) > 0.6 ? P.grass.sun : P.grass.lit;
      if (y < 13) return dith(x, y) > 0.7 ? P.grass.lit : P.grass.base;
      if (y < 15) return dith(x, y) > 0.5 ? P.grass.dark : P.rock.mid;
      return rockColor(x, y, { ...e, t: false, t2: false, r: false, r2: false }, false);
    });
    for (let x = 0; x < w; x += 3) { const len = 1 + rnd() * 4; r(P.grass.lit, x + rnd() * 2, 8 - len, 1, len); r(P.grass.sun, x + rnd() * 2, 8 - len, 1, 1); }
    for (let i = 0; i < 40; i++) { const px = rnd() * w, py = 22 + rnd() * 36; r(P.stone.dark, px, py, 5 + rnd() * 8, 3); r(P.stone.base, px, py, 4, 1); r(P.rock.warm, px + 4, py, 1, 1); }
  }),
  sockel: () => sheet(80, 16, 5, (r) => {                 // flacher Steinsockel wie die Steine des Startbilds
    r(P.stone.dark, 2, 1, 76, 15); r(P.stone.base, 1, 1, 77, 12); r(P.stone.light, 1, 0, 78, 3); r(P.stone.warm, 74, 1, 4, 12); r(P.stone.warm, 2, 0, 74, 1);
    for (let x = 12; x < 72; x += 14) r(P.stone.dark, x, 4, 1, 8);
    r(P.glow, 36, 7, 8, 2); r("#ffffff", 38, 7, 4, 1);
  }),
  vordergrund: () => sheet(320, 180, 91, (r, disc, w, h) => {   // dunkle Blätter und Halme am Bildrand
    const leaf = (cx, cy, n, sx, sy) => {
      for (let i = 0; i < n; i++) {
        const px = cx + (rnd() - .5) * sx, py = cy + (rnd() - .5) * sy, s = 3 + rnd() * 4;
        disc(i % 3 ? P.night[0] : P.night[1], Math.round(px), Math.round(py), Math.round(s));
      }
    };
    const blade = (cx, len, bend) => {
      for (let i = 0; i < len; i++) { const k = i / len; r(k < 0.6 ? P.night[0] : P.night[2], cx + bend * k * k, h - 8 - i, k < 0.55 ? 3 : k < 0.85 ? 2 : 1, 1); if (k > 0.5) r("#3a2c5c", cx + bend * k * k + (k < 0.85 ? 1 : 0), h - 8 - i, 1, 1); }
    };
    for (const [from, to, dir] of [[2, 66, 1], [254, 318, -1]])
      for (let x = from; x < to; x += 4) blade(x + rnd() * 3, 18 + rnd() * 36, dir * (-6 + rnd() * 26));
    leaf(12, 174, 48, 64, 24); leaf(308, 175, 48, 62, 22);
  }),
  ring: () => sheet(128, 128, 1, (r, disc) => {           // Resonanz-Ring (wird eingefärbt)
    disc("#b7a6d6", 64, 64, 62, 59); disc("#8f7fae", 64, 64, 59, 58);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; r("#fff1e6", 62 + Math.cos(a) * 60, 62 + Math.sin(a) * 60, 5, 5); }
  }),
  stein: () => sheet(48, 48, 7, (r) => {                  // schwebender Kristall hinter dem Turm (wird bei F / J eingefärbt)
    for (let y = 0; y < 48; y++) {
      const half = y < 18 ? y + 2 : Math.max(0, 22 - (y - 18) * 0.75);
      r("#d9d0f0", 24 - half, y, half, 1); r("#9e8fc4", 24, y, half, 1);
      if (half > 1) r("#fff1e6", 24 + half - 1, y, 1, 1);
    }
    r("#ffffff", 22, 13, 4, 14); r(P.glow, 23, 15, 2, 10);
  }),
  normal: () => block(...lane("F")),
  normal_rechts: () => block(...lane("J")),
  normal_d: () => block(...lane("D")),
  normal_k: () => block(...lane("K")),
  hold: () => { const c = block("#6d4aa8", "#a98be0", "#3c2763"), x = c.getContext("2d"); x.fillStyle = "#c9b0ff"; for (let i = 5; i < 44; i += 6) x.fillRect(i, 12, 3, 2); return c; },
  destroy: () => { const c = block(...lane("X")), x = c.getContext("2d"); x.fillStyle = "#ffd0c8";
    for (let i = 0; i < 6; i++) for (const bx of [4, 38]) { x.fillRect(bx + i, 5 + i, 1, 1); x.fillRect(bx + 5 - i, 5 + i, 1, 1); } return c; },
  waechter: () => sheet(96, 96, 13, (r) => {             // Wächter: schwebende Steinmaske mit leuchtendem Auge
    shape(r, 96, 96, (x, y) => y >= 10 && y < 86 && Math.abs(x - 48) <= 34 - Math.abs(y - 48) * 0.55, (x, y, e) => {
      if (e.t || e.b) return P.stone.warm;
      if (e.r || e.r2) return "#e8a090";
      if (e.l) return "#3e2f5a";
      if ((y + Math.round(Math.sin(x * 0.3) * 2)) % 9 === 0) return P.stone.dark;
      return dith(x, y) > 0.82 ? "#8a76a6" : "#6b5a86";
    });
    r("#1a1226", 26, 38, 44, 16); r("#2a1c40", 26, 52, 44, 2);
    r(P.glow, 30, 43, 36, 6); r("#ffffff", 34, 44, 28, 4);
    for (const x of [2, 82]) { r("#4a3a5e", x, 34, 12, 28); r("#8a76a6", x, 34, 10, 28); r("#e8a090", x + 10, 34, 2, 28); r(P.stone.warm, x, 34, 12, 2); }
  }),
  kristall: () => neonBlock(48),
  kristall_halb: () => neonBlock(24),
  leuchtbaum: () => sheet(48, 96, 19, (r) => {           // Rush: dunkle Tanne mit leuchtenden Leiterbahnen
    for (let y = 4; y < 86; y++) {                       // Silhouette in Stufen
      const k = (y - 4) / 82, half = Math.round(2 + k * 15 + ((y - 4) % 14) * 0.45);
      r("#0b2229", 24 - half, y, half * 2, 1);
      if ((y - 4) % 14 === 13) { r("#1f8f9c", 24 - half, y, 5, 1); r("#1f8f9c", 24 + half - 5, y, 5, 1); }
    }
    r("#5ff5ff", 23, 8, 2, 88); r("#e6feff", 23, 4, 2, 6);               // Stamm
    for (let i = 0; i < 5; i++) {                        // Äste: waagrecht, dann schräg nach oben, mit Knoten
      const y = 26 + i * 14, run = 3 + i * 2, up = 4 + (i % 2) * 2;
      for (const s of [-1, 1]) {
        const sy = y + (s > 0 ? 6 : 0);
        for (let d = 1; d <= run; d++) r("#5ff5ff", 23.5 + s * d, sy);
        for (let d = 1; d <= up; d++) r("#5ff5ff", 23.5 + s * (run + d), sy - d);
        r(i % 2 ? "#9dffc4" : "#e6feff", 22.5 + s * (run + up + 1), sy - up - 2, 3, 3);
      }
    }
  }),
  leiterbahn: () => sheet(160, 24, 29, (r) => {          // Rush: Bahnen am Boden, links innen, rechts aussen
    const trace = (col, y, points) => {                  // points: [x, neues y], dazwischen 45 Grad
      let x = 0;
      for (const [to, next] of points) {
        r(col, x, y, to - x, 1); x = to;
        while (y !== next) { y += Math.sign(next - y); r(col, x, y); x++; }
      }
      r("#e6feff", x, y - 1, 3, 3);
    };
    trace("#5ff5ff", 2, [[34, 7], [92, 3], [150, 3]]);
    trace("#2fc4d6", 8, [[18, 14], [70, 14], [104, 19], [136, 19]]);
    trace("#9dffc4", 12, [[8, 21], [46, 21], [66, 17], [112, 12], [124, 12]]);
    for (let i = 0; i < 14; i++) r("#2fc4d6", 20 + rnd() * 130, 4 + rnd() * 18, 2 + rnd() * 4, 1);
  }),
  rune: () => sheet(24, 32, 5, (r) => {                  // Rush: Cyber-Markierung (Winkel, Pfeile, Balken)
    r("#5ff5ff", 0, 0, 9, 2); r("#5ff5ff", 0, 0, 2, 9); r("#5ff5ff", 15, 30, 9, 2); r("#5ff5ff", 22, 23, 2, 9);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) { r("#e6feff", 7 + i, 7 + k * 6 + i, 3, 1); r("#e6feff", 15 - i, 7 + k * 6 + i, 3, 1); }
    for (let i = 0; i < 5; i++) r("#9dffc4", 3 + i * 3, 27, 2, i % 2 ? 2 : 4);
    r("#9dffc4", 19, 2, 3, 3);
  }),
  splitter: () => block24(...lane("F")),
  splitter_rechts: () => block24(...lane("J")),
  splitter_d: () => block24(...lane("D")),
  splitter_k: () => block24(...lane("K")),
  boss: () => sheet(96, 96, 31, (r, disc) => {           // Sturm-Wächter: dunkler Panzer, Rand im Abendlicht, Resonanz-Kern
    const body = (x, y) => y >= 22 && y < 90 && Math.abs(x - 48) <= (y < 50 ? 8 + (y - 22) * 0.75 : Math.max(3, 29 - (y - 50) * 0.7));
    shape(r, 96, 96, body, (x, y, e) => e.r || e.r2 ? "#ff9a8a" : e.l ? "#140c26" : e.t ? "#d06b8e" : (y % 8 === 0 ? "#1d1438" : dith(x, y) > 0.85 ? "#3a2766" : "#2a1d4c"));
    const head = (x, y) => y >= 4 && y < 34 && Math.abs(x - 48) <= (y < 14 ? (y - 4) * 1.5 + 2 : Math.max(2, 17 - (y - 14) * 0.8));
    shape(r, 96, 96, head, (x, y, e) => e.r || e.r2 ? "#ffb08a" : e.t ? "#e8c7b0" : e.l ? "#1d1438" : "#3a2766");
    r("#0c0818", 36, 14, 24, 8); r(P.glow, 38, 16, 7, 3); r(P.glow, 51, 16, 7, 3); r("#ffffff", 40, 17, 3, 1); r("#ffffff", 53, 17, 3, 1);
    for (let y = 30; y < 42; y++) { const half = Math.max(0, 6 - (y - 30) * 0.5); r("#e8c7b0", 48 - half, y, half * 2, 1); r("#ffb08a", 48 + half - 1, y, 1, 1); }
    disc("#d06b8e", 48, 56, 9, 6); disc("#ff9ad5", 48, 56, 6, 4); disc(P.glow, 48, 56, 3); r("#ffffff", 47, 55, 2, 2);
    for (let i = 0; i < 4; i++) r("#d06b8e", 38 + i * 2, 68 + i * 5, 20 - i * 4, 1);
  }),
  fluegel: () => sheet(96, 64, 37, (r) => {              // rechter Flügel, wird für links gespiegelt
    for (let f = 0; f < 6; f++) {
      const len = 88 - f * 11, sx = 2 + f * 3, sy = 8 + f * 8;
      for (let i = 0; i < len; i++) {
        const k = i / len, th = Math.max(1, Math.round(8 * (1 - k * k))), y = sy - Math.sin(k * 2.2) * (10 - f);
        r(f % 2 ? "#2a1d4c" : "#3a2766", sx + i, y, 1, th);
        r(k > 0.55 ? "#ff9a8a" : "#d06b8e", sx + i, y + th - 1, 1, 1);   // Unterkante leuchtet im Abendlicht
      }
      r("#ffb08a", sx, sy - 1, len * 0.4, 1);
    }
    r("#e8c7b0", 0, 6, 16, 5);
  }),
  echo: () => sheet(24, 24, 17, (r) => {                 // Tutorial: das Echo, ein schwebendes Licht (die Stimme aus der Ferne)
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const d = Math.hypot(x - 11.5, y - 11.5) / 11.5;
      if (d > 1) continue;
      const v = 1 - d + (dith(x, y) - 0.5) * 0.35;          // weich nach aussen, als Raster
      if (v > 0.78) r("#ffffff", x, y); else if (v > 0.55) r("#dff7ff", x, y); else if (v > 0.32) r(P.glow, x, y); else if (v > 0.12) r("#5a8fc8", x, y);
    }
  }),
  angriff: () => sheet(24, 24, 2, (r) => {               // Geschoss: heller Splitter (wird in der Farbe der Taste eingefärbt)
    for (let y = 0; y < 24; y++) {
      const half = 12 - Math.abs(y - 11.5);
      r("#cfc4e8", 12 - half, y, half * 2, 1);
      if (half > 4) r("#ffffff", 16 - half, y, (half - 4) * 2, 1);
      if (half > 1) r("#8f7fae", 12 + half - 2, y, 2, 1);
    }
  })
};
function neonBlock(width) {                             // Platzhalter: dunkler Block mit Leiterbahnen, Mitte bleibt frei für die Taste
  return sheet(width, 16, 9, (r) => {
    r("#8ff6ff", 0, 0, width, 16); r("#06161d", 1, 1, width - 2, 14); r("#0f3844", 1, 1, width - 2, 12); r("#2fc4d6", 2, 2, width - 4, 1);
    const edge = width < 48 ? 2 : 5;                    // Zeilen 4 bis 10 nur senkrechte Linien: Halte-Klötze strecken sie
    for (const [from, dir] of [[3, 1], [width - 4, -1]]) {
      for (let i = 0; i <= edge; i++) r("#5ff5ff", from + dir * i, 3);
      for (let y = 3; y <= 11; y++) r("#5ff5ff", from + dir * edge, y);
      for (let i = edge; i <= edge + 3; i++) r("#5ff5ff", from + dir * i, 11);
      r("#e6feff", from + dir * (edge + 4) - (dir < 0 ? 1 : 0), 11, 2, 2); r("#9dffc4", from - (dir < 0 ? 1 : 0), 11, 2, 2);
    }
  });
}
function block24(main, light, dark) {                    // Splitter: halber Klotz, Licht von rechts oben
  return sheet(24, 16, 9, (r) => {
    r("#1a1226", 0, 0, 24, 16); r(dark, 1, 1, 22, 14); r(main, 1, 1, 21, 12); r(light, 1, 1, 21, 2); r("#fff1e6", 1, 1, 22, 1);
    r("#ffe0c8", 21, 2, 1, 11); r(dark, 4, 4, 1, 9); r(dark, 19, 4, 1, 9);
  });
}
function block(main, light, dark) {                      // Klotz: dunkler Rand, oben und rechts im Abendlicht, unten Schatten
  return sheet(48, 16, 9, (r) => {
    r("#1a1226", 0, 0, 48, 16); r(dark, 1, 1, 46, 14); r(main, 1, 1, 45, 12); r(light, 1, 1, 45, 2); r("#fff1e6", 1, 1, 46, 1);
    r("#ffe0c8", 45, 2, 1, 11); r(dark, 12, 4, 1, 9); r(dark, 35, 4, 1, 9);
    for (let x = 3; x < 44; x += 4) r(light, x + (x % 8 ? 2 : 0), 3, 1, 1);   // feines Raster unter der Lichtkante
  });
}

/* ================= STURMGIPFEL: eigene Landschaft (über der Baumgrenze) =================
   Keine Bäume: Felsgrate und -nadeln mit Schnee, schwere Sturmwolken, ferne Gipfel über einem Wolkenmeer,
   Ruinen-Säulen mit Cyan-Fugen. Gleiche Grössen wie die Wald-Bilder; die Welt tauscht sie beim Level «sturm» ein. */
const S = {
  sky: ["#05061a", "#080a22", "#0c0f2e", "#12153a", "#181b48", "#202254", "#2a2a62"],
  cloud: { shade: "#0a0c20", body: "#12152e", mid: "#1c2040", light: "#2e3260", rim: "#5a5c94" },
  sea: { shade: "#1c2044", body: "#262c56", mid: "#323a68", light: "#4a5284", rim: "#7a80b4" },
  rock: { dark: "#070a1c", base: "#121834", mid: "#1c2446", lit: "#323c68", warm: "#6a6496", crack: "#0a0e24" },
  far: { dark: "#141a3c", base: "#1e2650", mid: "#283062", lit: "#3a4274", warm: "#5e5e90", crack: "#141a3c" },
  snow: { shade: "#5a6496", base: "#8890be", lit: "#c4c8e6", rim: "#eef0ff" }
};
/* Bergkette mit scharfen Gipfeln: rechts von jedem Gipfel Lichtseite, links Schatten, Schnee oben */
function range(r, w, h, base, amp, count, width, R, snowFrac) {
  const peaks = Array.from({ length: count }, (_, i) => ({ x: (i + 0.2 + rnd() * 0.6) * w / count, h: amp * (0.45 + rnd() * 0.55), w: width * (0.7 + rnd() * 0.6) }));
  const top = [], owner = [];
  let walk = 0;
  for (let x = 0; x < w; x++) {
    walk = Math.max(-3, Math.min(3, walk + (rnd() - 0.5) * 1.4));
    let best = 0, who = null;
    for (const p of peaks) { const v = p.h * Math.max(0, 1 - Math.abs(x - p.x) / p.w); if (v > best) { best = v; who = p; } }
    top[x] = Math.round(base - best - walk * (best > 4 ? 1 : 0.3)); owner[x] = who;
  }
  for (let x = 0; x < w; x++) {
    const p = owner[x], lit = p && x > p.x, height = p ? p.h * Math.max(0, 1 - Math.abs(x - p.x) / p.w) : 0;
    for (let y = top[x]; y < h; y++) {
      const depth = y - top[x], snow = p && height > p.h * (1 - snowFrac) && depth < 4 + (height - p.h * (1 - snowFrac)) * 0.6;
      let col;
      if (snow) col = depth === 0 && lit ? S.snow.rim : lit ? (dith(x, y) > 0.25 ? S.snow.lit : S.snow.base) : (dith(x, y) > 0.7 ? S.snow.base : S.snow.shade);
      else col = depth === 0 && lit ? R.warm : lit ? (dith(x, y) > 0.5 ? R.lit : R.mid) : y % 9 === 0 ? R.crack : dith(x, y) > 0.8 ? R.base : R.dark;
      r(col, x, y);
    }
  }
  return top;
}
function ruinPillar(r, x, ground, h) {                    // Säule mit Cyan-Fuge
  for (let y = ground - h; y <= ground; y++) for (let i = 0; i < 5; i++) {
    if (y < ground - h + 2 && i > 2 - (y - (ground - h))) continue;
    r(i === 4 ? P.stone.light : i === 0 ? P.stone.dark : (y + i * 2) % 6 === 0 ? P.stone.dark : P.stone.base, x + i, y);
  }
  r(P.glow, x + 2, ground - Math.round(h * 0.55), 1, 2); r(P.glow, x + 1, ground - Math.round(h * 0.3), 1, 1);
}
Object.assign(ART, {
  himmel_sturm: () => sheet(320, 180, 3, (r, disc, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) r(ramp(S.sky, Math.pow(y / h, 1.1) * 0.95, x, y), x, y);
    cloudBank(r, w, h, [[40, 30, 90], [170, 18, 110], [300, 40, 90], [100, 72, 80], [240, 90, 90], [20, 120, 70], [180, 130, 80], [300, 150, 70]], S.cloud);
  }),
  berge_sturm: () => sheet(320, 120, 11, (r, d, w, h) => {   // ferne Gipfel ragen aus einem Wolkenmeer
    range(r, w, h, 92, 60, 6, 46, S.far, 0.45);
    cloudBank(r, w, h, [[30, 96, 90], [130, 100, 110], [230, 94, 100], [310, 102, 80], [80, 110, 120], [200, 112, 120]], S.sea);
  }),
  wald_hinten_sturm: () => sheet(320, 120, 23, (r, d, w, h) => {   // Felsgrate mit Schnee
    range(r, w, h, 100, 46, 9, 30, S.rock, 0.35);
  }),
  wald_mitte_sturm: () => sheet(320, 140, 41, (r, d, w, h) => {    // Felsnadeln am Rand, Mitte frei für den Turm, Ruinen
    const top = [];
    for (const [cx, ph, pw] of [[14, 96, 26], [52, 64, 22], [92, 30, 20], [228, 34, 22], [268, 70, 22], [306, 100, 26]]) {
      for (let x = Math.max(0, cx - pw); x < Math.min(w, cx + pw); x++) { const v = ph * (1 - Math.abs(x - cx) / pw) + (rnd() - 0.5) * 3; top[x] = Math.min(top[x] ?? h, Math.round(120 - Math.max(0, v))); }
    }
    for (let x = 0; x < w; x++) top[x] = Math.min(top[x] ?? 120, 120 - Math.round(Math.abs(Math.sin(x * 0.07)) * 3));
    shape(r, w, h, (x, y) => x >= 0 && x < w && y >= top[x] && y < h, (x, y, e) => {
      if (e.t) return e.r || x % 3 ? S.snow.lit : S.snow.base;           // Schnee auf den Kanten
      if (e.t2 && dith(x, y) > 0.3) return S.snow.shade;
      if (e.r) return S.rock.warm; if (e.r2) return S.rock.lit; if (e.l) return S.rock.dark;
      return (y + Math.round(Math.sin(x * 0.3) * 2)) % 8 === 0 ? S.rock.crack : dith(x, y) > 0.82 ? S.rock.mid : S.rock.base;
    });
    ruinPillar(r, 112, 119, 22); ruinPillar(r, 124, 119, 13); ruinPillar(r, 196, 119, 17);
  }),
  boden_sturm: () => sheet(320, 64, 71, (r, d, w, h) => {      // Fels mit Schneeflecken, keine Wiese
    shape(r, w, h, (x, y) => x >= 0 && x < w && y >= 8 && y < h, (x, y) => {
      if (y < 10) return dith(x, y) > 0.35 ? S.snow.lit : S.snow.base;
      if (y < 13) return dith(x, y) > 0.6 ? S.snow.shade : S.rock.lit;
      return (y + Math.round(Math.sin(x * 0.25) * 2)) % 7 === 0 ? S.rock.crack : dith(x, y) > 0.78 ? S.rock.mid : S.rock.base;
    });
    for (let i = 0; i < 30; i++) { const px = rnd() * w, py = 18 + rnd() * 40, len = 4 + rnd() * 12; r(S.snow.shade, px, py, len, 1); r(S.snow.base, px + 1, py, len * 0.5, 1); }
    for (let x = 0; x < w; x += 5) r(S.snow.rim, x + rnd() * 3, 8, 2, 1);
  }),
  vordergrund_sturm: () => sheet(320, 180, 91, (r, disc, w, h) => {   // dunkle Felsscherben am Rand, Schnee obendrauf
    const shard = (cx, wid, hei, lean) => {
      for (let i = 0; i < hei; i++) {
        const k = i / hei, half = Math.max(0, wid / 2 * k), x0 = cx + lean * (1 - k);
        r(S.rock.dark, x0 - half, h - hei + i, half * 2 + 1, 1);
        if (half > 1) r(S.rock.base, x0 + half - 1, h - hei + i, 1, 1);
        if (k < 0.12) r(S.snow.base, x0 - half, h - hei + i, half * 2 + 1, 1);
      }
    };
    for (const [from, to, dir] of [[0, 70, 1], [250, 320, -1]]) for (let x = from; x < to; x += 9) shard(x + rnd() * 5, 8 + rnd() * 14, 20 + rnd() * 46, dir * (rnd() * 8));
    disc(S.rock.dark, 10, 178, 26); disc(S.rock.dark, 310, 178, 24);
  })
});

/* ================= RUSH: Tech-Narben auf den Klötzen (durchsichtig, wird leuchtend über den Klotz gelegt) ================= */
function scar(w, seed) {
  return sheet(w, 16, seed, (r) => {
    const C = "#62f2ff", D = "#2a9ac0";
    let x = 1 + Math.floor(rnd() * 3), y = 6 + Math.floor(rnd() * 4);
    while (x < w - 2) {                                     // Leiterbahn quer über den Klotz, mit rechtwinkligen Knicken
      const run = 3 + Math.floor(rnd() * (w / 5));
      r(C, x, y, Math.min(run, w - 2 - x), 1); x += run;
      if (x >= w - 2) break;
      const ny = Math.max(3, Math.min(12, y + (rnd() < 0.5 ? -1 : 1) * (2 + Math.floor(rnd() * 3))));
      r(C, x, Math.min(y, ny), 1, Math.abs(ny - y) + 1); y = ny;
    }
    for (let k = 0; k < w / 12; k++) { const nx = 3 + Math.floor(rnd() * (w - 6)), ny = 3 + Math.floor(rnd() * 10); r(C, nx, ny, 2, 2); r(D, nx + 2, ny + 1, 3, 1); }   // Knoten mit kurzem Abzweig
    for (let k = 0; k < w / 16; k++) { const nx = 2 + Math.floor(rnd() * (w - 4)); r(D, nx, 2, 1, 3); r(D, nx + 1, 4, 1, 2); }   // feine Risse von oben
  });
}
Object.assign(ART, { narbe: () => scar(48, 61), narbe_halb: () => scar(24, 67) });
/* Narben für Halte-Klötze: oben und unten nahtlos, damit sie sich Etage für Etage wiederholen können.
   Zwei senkrechte Leiterbahnen laufen ganz durch; Abzweige und Knoten bleiben innen und berühren die Kante nie. */
Object.assign(ART, {
  narbe_lang: () => sheet(48, 16, 73, (r) => {
    const C = "#62f2ff", D = "#2a9ac0";
    r(C, 11, 0, 1, 16); r(C, 33, 0, 1, 16);               // durchgehende Bahnen
    r(D, 12, 0, 1, 16);                                   // feiner Schatten neben der ersten Bahn
    r(C, 12, 5, 8, 1); r(C, 19, 5, 1, 5); r(C, 19, 9, 6, 1); r(C, 24, 9, 2, 2);   // Abzweig mit Knoten
    r(C, 34, 11, 6, 1); r(C, 39, 7, 1, 5); r(C, 39, 7, 4, 1); r(D, 43, 7, 2, 1);  // zweiter Abzweig nach rechts
    r(C, 5, 3, 6, 1); r(C, 5, 3, 1, 4); r(C, 4, 7, 2, 2);                         // kurzer Abzweig nach links
    r(D, 27, 3, 1, 3); r(D, 28, 5, 1, 2); r(D, 44, 12, 1, 2);                     // feine Risse
  })
});
