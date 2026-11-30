/* ================= SWIPE: sichtbarer Schwung beim Blocken und Kontern =================
   Ein sichelförmiger Hieb, der in wenigen Hundertstelsekunden durchzieht und verblasst.
   Gezeichnet auf der Anzeige (320x180), Position kommt aus der 3D-Welt (world.project). */
import { g } from "./stage.js";

const list = [];
const easeOut = p => 1 - Math.pow(1 - p, 3);
/* x, y = Mitte; r = Radius; face = Richtung, in die der Hieb zeigt (Bogenmass, 0 = rechts, -PI/2 = oben);
   opt: sweep = Bogenlänge, width = Dicke, color = Farbsaum, life = Dauer, delay = später beginnen, flip = andere Schwungrichtung */
export function slash(x, y, r, face, opt = {}) {
  list.push({ x, y, r, face, sweep: opt.sweep || 2.4, width: opt.width || 3, color: opt.color || "#ffffff",
              life: opt.life || 0.2, age: -(opt.delay || 0), flip: opt.flip ? -1 : 1 });
}
function crescent(s, from, to, r, width) {               // Sichel: in der Mitte dick, an beiden Enden spitz
  const N = 18;
  g.beginPath();
  for (let i = 0; i <= N; i++) {                         // aussen hin
    const u = i / N, a = s.face + s.flip * (from + (to - from) * u), w = Math.sin(u * Math.PI) * width;
    g.lineTo(s.x + Math.cos(a) * (r + w / 2), s.y + Math.sin(a) * (r + w / 2));
  }
  for (let i = N; i >= 0; i--) {                         // innen zurück
    const u = i / N, a = s.face + s.flip * (from + (to - from) * u), w = Math.sin(u * Math.PI) * width;
    g.lineTo(s.x + Math.cos(a) * (r - w / 2), s.y + Math.sin(a) * (r - w / 2));
  }
  g.closePath(); g.fill();
}
export function drawSlashes(dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i]; s.age += dt;
    if (s.age < 0) continue;
    const p = s.age / s.life;
    if (p >= 1) { list.splice(i, 1); continue; }
    const head = easeOut(Math.min(1, p * 1.6)), tail = easeOut(Math.max(0, (p - 0.25) / 0.75));   // Spitze schiesst voraus, das Ende holt auf
    const from = -s.sweep / 2 + s.sweep * tail, to = -s.sweep / 2 + s.sweep * head;
    if (to - from < 0.02) continue;
    const grow = 1 + p * 0.15;
    g.save();
    g.globalAlpha = Math.min(1, (1 - p) * 2.2);
    g.fillStyle = s.color; crescent(s, from, to, s.r * grow, s.width * 1.9);   // farbiger Saum
    g.fillStyle = "#ffffff"; crescent(s, from, to, s.r * grow, s.width);       // heller Kern
    g.restore();
  }
}
export function clearSlashes() { list.length = 0; }
