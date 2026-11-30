/* Erzeugt die App-Symbole (assets/app/symbol-*.png) für «Zum Home-Bildschirm hinzufügen».
   Aufruf: node werkzeuge/app-symbol.mjs   Motiv: der Gipfel mit Schnee und der Turm-Ruine (Cyan-Fenster) auf Nachtblau (Pixel-Stil, 32 x 32 vergrössert). */
import { writeFileSync } from "fs";
import { deflateSync } from "zlib";

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const N = 32, px = [];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const sky = ["#0a0c2a", "#10143a", "#18194c", "#24205e", "#36266e", "#502c7a", "#743580"];
  let col = sky[Math.min(sky.length - 1, Math.floor(y / N * sky.length * 0.95 + ((x + y) % 2) * 0.4))];
  const half = (y - 7) * 0.62;                               // der Berg
  if (y >= 7 && Math.abs(x - 16) <= half) {
    const right = x >= 16, snow = y < 15 + Math.abs(Math.sin(x * 0.9)) * 2;
    col = snow ? (right ? "#f0e6f2" : "#8492d0") : (right ? (x - 16 > half - 1.2 ? "#ee8a74" : "#924c84") : "#22295c");
  }
  if (y >= 26) col = (x + y) % 3 ? "#0a1028" : "#10163a";    // Wald unten
  if (x >= 15 && x <= 17 && y >= 3 && y <= 7 && !(y === 3 && x === 17)) col = x === 17 ? "#3a3a6a" : "#141634";   // Turm-Ruine auf dem Gipfel
  if (x === 16 && y === 5) col = "#62f2ff";                                                                      // leuchtendes Fenster
  px.push(hex(col));
}
function png(size) {
  const k = size / N, raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) { const [r, g, b] = px[Math.floor(y / k) * N + Math.floor(x / k)], i = y * (size * 4 + 1) + 1 + x * 4; raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; raw[i + 3] = 255; }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
for (const s of [180, 192, 512]) writeFileSync(new URL(`../assets/app/symbol-${s}.png`, import.meta.url), png(s));
console.log("Symbole erzeugt: assets/app/symbol-180/192/512.png");
