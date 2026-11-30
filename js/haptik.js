/* ================= VIBRATION (Handy und Controller) =================
   Kurzes Rütteln als Rückmeldung: Treffer leicht, Fehler deutlicher, Einsturz lang.
   Funktioniert nur, wo der Browser es erlaubt (Android; auf dem iPhone unterstützt Safari keine Vibration).
   An/aus: Einstellungen → BILD → VIBRATION. */
import { TOUCH } from "./keys.js";
import { vibFx } from "./settings.js";
import { PAD } from "./keys.js";
import { pad } from "./gamepad.js";

const can =
  TOUCH &&
  typeof navigator !== "undefined" &&
  typeof navigator.vibrate === "function";
export const VIBE = {
  perfekt: 12,
  treffer: 8,
  event: 22, // Millisekunden
  fehler: 35,
  schaden: [40, 30, 60],
  einsturz: [80, 50, 160],
  rush: [12, 40, 12, 40, 24],
};
export function haptic(kind) {
  if (!vibFx) return;
  const v = VIBE[kind] ?? kind;
  if (PAD.on && pad && pad.vibrationActuator) {
    // Controller rüttelt (wo der Browser es kann)
    const ms = Array.isArray(v)
        ? v.reduce((s, x, i) => (i % 2 ? s : s + x), 0)
        : v,
      strong = Math.min(1, ms / 80);
    try {
      pad.vibrationActuator.playEffect("dual-rumble", {
        duration: ms,
        strongMagnitude: strong * 0.8,
        weakMagnitude: 0.4 + strong * 0.4,
      });
    } catch (e) {}
    return;
  }
  if (!can) return;
  try {
    navigator.vibrate(v);
  } catch (e) {}
}
