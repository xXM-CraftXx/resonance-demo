/* ================= KAMERA (3D) ================= */
/* Die Welt ist flach, die Kamera nicht: Schwenken, Fahren, Neigen und Zoomen verschieben
   die Ebenen gegeneinander. Zu starke Drehung würde die Ebenen als flach entlarven (Grenze MAX_YAW). */
import { CFG } from "./config.js";
import { activeEvent, blockApproach, chartSetting, energyAt, eventNotes, maxHeight, sideOf } from "./helpers.js";
import { camFx } from "./settings.js";
import { world } from "./stage.js";
import { clamp, ease, effects, run, state } from "./state.js";
import { slotCenter } from "./world.js";
import { flyProgress } from "./results.js";

/* ================= KAMERA (3D) =================
   Die Welt ist flach, die Kamera nicht: Schwenken, Fahren, Neigen und Zoomen verschieben
   die Ebenen gegeneinander. Zu starke Drehung würde die Ebenen als flach entlarven (Grenze MAX_YAW). */
export const MAX_YAW = 0.36;
export const cam = { yaw: 0, roll: 0, dist: 17.5, height: 2.5, fov: 42, focus: 3, side: 0, look: 0, truck: 0 };
export const rest = { side: 0, look: 0, truck: 0 };
export function eventCamera(q, t, focus, pulse) {              // Cutscene-Kamera je nach Event
  const fx = camFx, list = eventNotes(q), next = list.find(n => !n.done), age = t - q.start;
  const intro = Math.max(0, 1 - age / (run.spb * 3));
  const side = next ? sideOf(next) : "X", s = side === "L" ? -1 : side === "R" ? 1 : 0, drift = Math.sin(age * 0.9) * 0.05;
  const base = { ...rest, yaw: 0, roll: 0, dist: 17, height: 1.5, fov: 46, focus: focus + 0.6 };
  if (q.type === "classic") return [{ ...base, yaw: fx * (s * 0.3 + drift + intro * 0.36), roll: fx * (s * -0.1 + intro * 0.14),
    dist: 15 + (side === "X" ? 1.5 : 0) + fx * (intro * 8 - pulse * 0.8), height: side === "X" ? 1 - 2.4 * fx : 1.8 + intro * 4 * fx,
    side: s * 0.4, truck: fx * s * 1.6, look: side === "X" ? 1.2 : 0.6 }, 4.5];
  if (q.type === "ambush") return [{ ...base, yaw: fx * (s * 0.28 + drift), roll: fx * (0.17 - age * 0.05), dist: 14 + Math.min(5, age * 1.4),
    height: 1 - 2.6 * fx, look: 2.2, truck: fx * s }, 6];
  if (q.type === "fall") return [{ ...base, yaw: fx * (-0.22 + drift), roll: fx * -run.lean * 0.75, dist: 19.5 - fx * pulse,
    height: 1 - fx * 1.2, look: 0.4, truck: run.stacks.length > 1 ? fx * 1.2 : 0 }, 7];
  if (q.type === "duel") {
    const hit = next && next.counter;
    return [{ ...base, yaw: fx * (s * 0.34 + drift), roll: fx * (s * -0.14 + (hit ? 0.08 : 0)), dist: (hit ? 14.5 : 16.5) - fx * pulse * 1.1,
      height: hit ? 1 - 2.5 * fx : 1.6, look: hit ? 2.8 : 1.2, truck: fx * s * 1.8 }, 6.5];
  }
  const c = run.notes.find(n => n.charging), p = c ? clamp((t - c.t) / c.dur, 0, 1) : 0;
  if (run.won) return [{ ...base, yaw: fx * Math.sin(age * 0.7) * 0.2, dist: 25, height: 2, look: 1.5 }, 3];
  if (c) return [{ ...base, yaw: fx * Math.sin(p * Math.PI * 1.7) * 0.34, roll: fx * p * 0.16, dist: 23 - p * 9, height: 2.5 - fx * p * 4.5,
    fov: 46 + p * 6, look: 0.8 + p * 2 }, 9];
  return [{ ...base, yaw: fx * drift * 2, roll: fx * s * -0.08, dist: 19 + fx * intro * 4, look: 1.4 }, 5];
}
export function updateCamera(time, dt, t) {
  let goal, speed = 3.5, pulse = 0, beat = time * 1.6, energy = 0.2;
  if (!run) goal = { ...rest, yaw: 0, roll: 0, dist: 18, height: 3.2, fov: 42, focus: 3.5 };   // Startbildschirm: Kamera steht still
  else {
    run.energy = ease(run.energy, energyAt(t), dt, 2.2); energy = run.energy;
    beat = t / run.spb; pulse = t > 0 ? Math.pow(1 - ((beat % 1) + 1) % 1, 3) : 0;
    const fx = camFx, wild = Math.max(0, energy - 0.55) / 0.45;      // 0 = ruhig, 1 = Drop
    const dual = run.stacks.length > 1, calm = dual ? 0.5 : 1;
    const holding = run.notes.some(n => n.dur && !n.qte && (run.holds.some(h => h.note === n) || (!n.done && n.t - t < blockApproach(n.t))));
    const focus = Math.max(3, slotCenter(maxHeight()) - 1.4) + (holding ? 1 : 0);   // beim Halten Platz für den Zielstreifen
    const phrase = Math.sin(beat * Math.PI / 8), bar = Math.tanh(Math.sin(beat * Math.PI / 4) * 3);
    goal = {
      yaw: fx * calm * (phrase * (0.07 + energy * 0.08) + bar * wild * 0.24 + effects.kick * 0.04),
      roll: fx * calm * (-bar * wild * 0.12 + Math.sin(beat * Math.PI / 16) * 0.018 * energy),
      dist: 17.5 + (dual ? 5 : 0) - fx * (energy * 2.2 * calm + pulse * wild * 1.1),
      height: 2.6 + fx * (Math.sin(beat * Math.PI / 32) * 1.4 - wild * 2.8 * calm),
      fov: 42 + fx * (wild * 4 + pulse * energy * 3.5),
      truck: fx * calm * calm * Math.sin(beat * Math.PI / 16) * (0.8 + energy),   // seitliche Fahrt = deutlichste Parallaxe
      focus, side: 0, look: 0
    };
    const tease = run.teasers.find(x => t >= x.start && t < x.end);
    if (tease && tease.type === "approach") { goal.look = 1.8; goal.dist += 1.5; goal.height -= fx * 1.5; }
    const q = state === "over" || run.dead ? null : activeEvent(t);
    if (q) [goal, speed] = eventCamera(q, t, focus, pulse);
    const fly = state === "over" ? flyProgress() : null;
    if (fly !== null && fly < 1) {                          // Kamerafahrt am eigenen Turm hinauf
      speed = 9;
      goal = { ...rest, yaw: (0.16 - fly * 0.1) * camFx, roll: 0, dist: 13 + fly * 3, height: 0.6, fov: 40, focus: 1.5 + (slotCenter(maxHeight()) - 1.5) * fly };
    } else if (state === "over") goal = { ...rest, yaw: Math.sin(time * 0.25) * 0.28 * camFx, roll: 0, dist: 22, height: 4, fov: 42, focus: run.dead ? 3.5 : Math.max(3, maxHeight() * 0.5) };
    if (state === "collapse") { speed = 2.5; goal = { ...rest, yaw: 0.14 * camFx, roll: 0.07 * camFx, dist: 21, height: 3, fov: 45, focus: 3.5 }; }   // Fahrt nach unten
  }
  goal.dist *= chartSetting("cameraDistance", t, 100) / 100;
  const snap = !run || (run.cut && camFx);
  for (const key in cam) cam[key] = snap ? goal[key] : ease(cam[key], goal[key], dt, key === "focus" ? (state === "collapse" ? 2.2 : 5) : speed);
  if (run) run.cut = false;
  const jit = effects.shake * camFx * 0.35, c = world.camera;
  const yaw = clamp(cam.yaw, -MAX_YAW, MAX_YAW);
  c.position.set(cam.truck + Math.sin(yaw) * cam.dist + (Math.random() - .5) * jit, cam.focus + cam.height + (Math.random() - .5) * jit, Math.cos(yaw) * cam.dist);
  c.up.set(Math.sin(cam.roll), Math.cos(cam.roll), 0);
  c.lookAt(cam.truck * 0.6 + cam.side, cam.focus + cam.look, 0);
  c.fov = cam.fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
  return { beat, pulse, energy };
}
