/* ================= EINSTELLUNGEN DES SPIELERS (bleiben im Browser gespeichert) ================= */
export const load = (k, d) => { try { const v = localStorage.getItem("stapeldemo." + k); return v === null ? d : Number(v); } catch (e) { return d; } };
export const save = (k, v) => { try { localStorage.setItem("stapeldemo." + k, v); } catch (e) {} };
export let userOffset = load("offset", 0);
export let camFx = load("camfx", matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1);
export let impactFx = load("impact", matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1);
export function toggleImpact() { impactFx = impactFx ? 0 : 1; save("impact", impactFx); }
export let lightFx = load("licht", 1);                    // Licht-Effekte (Bloom, Stimmung); bei schwachen Geräten aus
export function toggleLight() { lightFx = lightFx ? 0 : 1; save("licht", lightFx); }
export let vibFx = load("vibration", 1);                  // Handy: Vibration bei Treffern und Fehlern
export function toggleVib() { vibFx = vibFx ? 0 : 1; save("vibration", vibFx); }
export function setOffset(d) { userOffset = Math.max(-300, Math.min(300, userOffset + d)); save("offset", userOffset); }
export function setOffsetTo(v) { setOffset(v - userOffset); }
/* Bild-Latenz: so viele ms hinkt der Bildschirm hinterher. Verschiebt nur, was man sieht, nicht die Bewertung. */
export let visualOffset = load("bild", 0);
export function setVisualOffset(v) { visualOffset = Math.max(-200, Math.min(200, Math.round(v))); save("bild", visualOffset); }
export let volMusic = load("musik", 100), volFx = load("effekte", 100);   // 0 bis 100
export function setVolume(kind, v) {
  v = Math.max(0, Math.min(100, v));
  if (kind === "musik") volMusic = v; else volFx = v;
  save(kind, v);
}
export function toggleCam() { camFx = camFx ? 0 : 1; save("camfx", camFx); }
