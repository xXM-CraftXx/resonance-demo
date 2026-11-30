/* ================= LEVEL-VORSCHAU: kleines Bild der Landschaft jedes Levels =================
   Wird aus denselben Platzhalter-Bildern wie die 3D-Welt zusammengesetzt (js/art.js):
   Himmel, Berge, Wälder, Boden, ein kleiner Turm. Sturmgipfel wird kühl eingefärbt, mit Regen.
   Jedes Bild wird nur einmal gezeichnet (320 x 180) und dann verkleinert angezeigt. */
import { ART } from "./art.js";

const cache = {};
const art = {};
const img = name => art[name] || (art[name] = ART[name]());
function layer(x, name, dx, dy, tint) {                   // Ebene zeichnen, bei Sturm eingefärbt
  const c = img(name);
  if (!tint) { x.drawImage(c, dx, dy); return; }
  const t = document.createElement("canvas"); t.width = c.width; t.height = c.height;
  const k = t.getContext("2d");
  k.drawImage(c, 0, 0); k.globalCompositeOperation = "multiply"; k.fillStyle = tint; k.fillRect(0, 0, c.width, c.height);
  k.globalCompositeOperation = "destination-in"; k.drawImage(c, 0, 0);
  x.drawImage(t, dx, dy);
}

/* kind: "tutorial" | "wald" | "sturm" | "eigen" */
export function levelPicture(kind) {
  if (cache[kind]) return cache[kind];
  const c = document.createElement("canvas"); c.width = 320; c.height = 180;
  const x = c.getContext("2d"); x.imageSmoothingEnabled = false;
  if (kind === "eigen") return (cache[kind] = own(c, x));
  const v = n => kind === "sturm" && ART[n + "_sturm"] ? n + "_sturm" : n;   // Sturmgipfel: eigene Bilder (Fels und Schnee)
  layer(x, v("himmel"), 0, 0); layer(x, v("berge"), 0, 52); layer(x, v("wald_hinten"), 0, 70);
  layer(x, v("wald_mitte"), 0, 66); layer(x, v("boden"), 0, 142);
  /* kleiner Turm auf dem Sockel (Sturmgipfel: zwei Türme, wie im Level) */
  const blocks = ["normal", "normal_rechts"], count = kind === "tutorial" ? 3 : 5;
  const tower = (cx, n) => {
    x.drawImage(img("sockel"), cx - 28, 140, 56, 11);
    for (let i = 0; i < n; i++) x.drawImage(img(blocks[i % 2]), cx - 17 + ((i * 7) % 5) - 2, 129 - i * 11, 34, 11);
  };
  if (kind === "sturm") { tower(124, count); tower(196, count - 1); } else tower(160, count);
  if (kind === "tutorial") {                               // das Echo: ein Licht über dem Wald
    const glow = x.createRadialGradient(206, 74, 0, 206, 74, 26); glow.addColorStop(0, "rgba(200,240,255,.45)"); glow.addColorStop(1, "rgba(200,240,255,0)");
    x.fillStyle = glow; x.fillRect(180, 48, 52, 52); x.drawImage(img("echo"), 194, 62);
  }
  if (kind === "sturm") {                                  // Gewitter: abdunkeln, dann Regen und Blitz
    x.globalCompositeOperation = "multiply"; x.fillStyle = "#c4c8e8"; x.fillRect(0, 0, 320, 180);   // die Türme etwas in die Gewitternacht ziehen
    x.globalCompositeOperation = "screen"; const flash = x.createRadialGradient(246, 30, 0, 246, 30, 120);
    flash.addColorStop(0, "rgba(170,180,255,.35)"); flash.addColorStop(1, "rgba(170,180,255,0)"); x.fillStyle = flash; x.fillRect(0, 0, 320, 180);
    x.globalCompositeOperation = "source-over";
  }
  layer(x, v("vordergrund"), 0, 0);
  if (kind === "sturm") {
    x.fillStyle = "rgba(190,200,255,.4)";
    for (let i = 0; i < 160; i++) { const rx = (i * 73) % 340, ry = (i * 41) % 180; x.fillRect(rx - ry * 0.25, ry, 1, 6); }
    x.strokeStyle = "rgba(235,240,255,.95)"; x.lineWidth = 1.5; x.beginPath();
    x.moveTo(250, 0); x.lineTo(244, 22); x.lineTo(252, 26); x.lineTo(240, 54); x.lineTo(246, 58); x.lineTo(238, 80); x.stroke();
  }
  return (cache[kind] = c);
}
function own(c, x) {                                      // eigenes Level: dunkle Fläche mit Notenlinien
  const gr = x.createLinearGradient(0, 0, 0, 180); gr.addColorStop(0, "#1a2448"); gr.addColorStop(1, "#0a0f22");
  x.fillStyle = gr; x.fillRect(0, 0, 320, 180);
  x.fillStyle = "rgba(200,218,255,.14)";
  for (let i = 0; i < 5; i++) x.fillRect(40, 62 + i * 12, 240, 2);
  const notes = [[70, 0], [104, 2], [138, 1], [172, 3], [206, 2], [240, 4]];
  x.fillStyle = "rgba(200,218,255,.4)";
  for (const [nx, step] of notes) { x.beginPath(); x.ellipse(nx, 110 - step * 12, 7, 5, -0.4, 0, Math.PI * 2); x.fill(); x.fillRect(nx + 5, 80 - step * 12, 2, 30); }
  return c;
}
