/* ================= OBJEKTE BEWEGEN: Klötze, Angriffe, Boss ================= */
import { Vector3 } from "three";
import { cam } from "./camera.js";
import { CFG } from "./config.js";
import { whoosh } from "./audio.js";
import { activeEvent, blockApproach, bossHome, eventNotes, floors, halfSide, halfSlot, handled, impact, isBoss, isHalf, keyOf, landY, maxHeight, missLimit, origin, sideOf, slotY, topY, towerOf, towerX } from "./helpers.js";
import { impactFrame } from "./impact.js";
import { playSound } from "./sounds.js";
import { laneColor } from "./keys.js";
import { world } from "./stage.js";
import { clamp, ease, run, state } from "./state.js";
import { BH, BW, slotCenter } from "./world.js";

function updateCollapse(dt) {                            // Einsturz: jeder Klotz fällt einzeln und bleibt liegen
  for (const stack of run.stacks) for (const b of stack) {
    const f = b.fall, m = b.mesh;
    if (f.wait > 0) { f.wait -= dt; continue; }
    f.vy -= 20 * dt; m.position.x += f.vx * dt; m.position.y += f.vy * dt; m.rotation.z += f.spin * dt;
    if (m.position.y <= f.floor) {
      m.position.y = f.floor; f.vy = f.vy < -3 ? -f.vy * 0.25 : 0; f.vx *= 0.7; f.spin *= 0.5;
      if (!f.vy) { f.vx *= 0.85; f.spin *= 0.8; }
    }
  }
}
function squash(m, dt) {                                 // perfekt gelandet: kurz breit und flach, dann zurück
  const p = m.userData.pop;
  if (!p) return;
  p.v = Math.max(0, p.v - dt * 5);
  const s = p.v * p.v; m.scale.set(p.w * (1 + 0.16 * s), p.h * (1 - 0.32 * s), 1);
  if (!p.v) delete m.userData.pop;
}
function updateTumble(dt) {                               // heruntergeschlagene Klötze und abgeprallte Geschosse
  for (let i = run.tumble.length - 1; i >= 0; i--) {
    const f = run.tumble[i], m = f.mesh;
    f.life -= dt; f.v.y -= 18 * dt; m.position.addScaledVector(f.v, dt); m.rotation.z += f.spin * dt;
    if (f.shot) m.scale.setScalar(Math.max(0.01, f.life * 2));
    if (f.life <= 0) { if (f.shot) world.removeShot(m); else world.clear([m]); run.tumble.splice(i, 1); }
  }
}
function updateWobble(dt) {                               // Feder: der Turm schwingt nach einem Treffer zurück
  const w = run.wob; w.v += (-90 * w.x - 9 * w.v) * dt; w.x += w.v * dt;
}
/* Ausholen des Gegners vor einem Wurf: >0 holt aus, <0 schnellt nach vorn, danach 0. s = Seite des Wurfs */
export function windup(t, e) {
  const W = CFG.event.ausholen;
  if (CFG.event.warnung <= 0 || W <= 0) return { pose: 0, s: 0 };
  let best = null, bd = Infinity;
  for (const n of run.notes) {
    if (!n.qte || n.counter || n.charge || (e && n.ev !== e)) continue;
    const d = t - (n.t - CFG.approach);                   // 0 = Wurf
    if (d >= -W && d < 0.4 && Math.abs(d) < bd) { best = n; bd = Math.abs(d); }
  }
  if (!best) return { pose: 0, s: 0 };
  const d = t - (best.t - CFG.approach), s = best.k === "X" ? 0 : sideOf(best) === "L" ? -1 : 1;
  const pose = d < 0 ? Math.pow(1 + d / W, 2) : d < 0.08 ? 1 - 2 * d / 0.08 : -(1 - (d - 0.08) / 0.32);
  return { pose, s };
}
function warn(n, t) {                                     // kurz vor dem Wurf: Licht, wo der Angriff herkommt, und «Ansaugen»
  n.warned = true;
  if (CFG.event.warnung <= 0) return;
  const p = impact(n), from = source(n, p), left = Math.max(0.05, n.t - CFG.approach - t);
  world.flash(from.x, from.y, from.z + 1.5, laneColor(keyOf(n)), 7, 1.6 * CFG.event.warnung, left + 0.15);
  if (t - (run.whooshAt || -9) > 0.18) { run.whooshAt = t; whoosh(left, 0.1 * CFG.event.warnung); }
}
export function updateObjects(t, dt) {
  updateTumble(dt);
  if (run.collapse) return updateCollapse(dt);
  updateWobble(dt);
  const limit = missLimit(), danger = limit ? clamp(run.streak / (limit - 1 || 1), 0, 1) : 0, sway = Math.sin(t * 11) * danger * danger * 0.28;
  const quick = Math.min(1, dt * 14), slide = Math.min(1, dt * 7);
  const fall = run.events.find(e => e.type === "fall" && e.begun && !e.ended);
  let lean = 0;
  if (fall) { const list = eventNotes(fall); lean = 0.32 * (1 - handled(list) / Math.max(1, list.length)) * clamp((t - fall.start) / 0.25, 0, 1); }
  run.lean = ease(run.lean, lean, dt, 8);
  const charging = run.notes.find(n => n.charging), power = charging ? clamp((t - charging.t) / charging.dur, 0, 1) : 0;
  run.stacks.forEach((stack, i) => {
    const pivot = topY(i) - 7, angle = i === Math.min(run.tiltTower, run.stacks.length - 1) ? run.lean : 0;
    let below = 0;
    stack.forEach(b => {
      const size = b.size || 1, centre = (below + size / 2) * BH, m = b.mesh; below += size;
      const dy = Math.max(0, centre - pivot);
      const wob = i === run.wob.tower ? run.wob.x * clamp(1 - (topY(i) - centre) / 8, 0, 1) : 0;   // nach einem Treffer schwingt die Spitze
      const x = towerX(i) + b.dx + Math.sin(angle) * dy + sway * Math.min(1, dy / 7) + wob + (Math.random() - .5) * power * 0.22, y = centre - (1 - Math.cos(angle)) * dy;
      m.position.x += (x - m.position.x) * (power ? 1 : slide); m.position.y += (y - m.position.y) * (b.growing ? 1 : quick);   // wachsender Klotz bleibt unten fest
      m.rotation.z = (dy > 0 ? -angle : 0) - wob * 0.12;
      for (const part of b.halves ? Object.values(b.halves) : [m]) squash(part, dt);
    });
  });
  const lead = CFG.event.ausholen / CFG.approach;         // so früh beginnt die Warnung vor einem Wurf
  for (const n of run.notes) {
    const approach = n.qte ? CFG.approach : blockApproach(n.t);
    const left = (n.t - t) / approach, coming = Math.max(0, left);
    if (n.done || left > 1 + lead || (!n.qte && left > 1)) continue;
    if (n.qte) {
      if (n.counter || n.charge) continue;
      if (left > 1) { if (!n.warned) warn(n, t); continue; }
      const p = impact(n);
      if (!n.shot) n.shot = world.makeShot(laneColor(keyOf(n)));   // Angriff hat die Farbe seiner Taste
      const from = source(n, p);
      n.shot.position.lerpVectors(p, from, coming); n.shot.position.y += Math.sin(coming * Math.PI) * (n.k === "X" ? 0 : 1.2);
      n.shot.scale.setScalar(n.k === "X" ? 1.25 : 1);   // Angriff erreicht den Ring genau auf dem Schlag
      continue;
    }
    const i = towerOf(n), side = sideOf(n), half = isHalf(n), col = half ? halfSide(n) : side, dir = col === "L" ? -1 : 1;
    if (!n.mesh) n.mesh = half ? world.makeHalf(col, keyOf(n)) : world.makeBlock(n.k === "X" ? "destroy" : n.dur ? "hold" : "normal", side, keyOf(n));
    const m = n.mesh, cx = towerX(i), tx = half ? cx + dir * BW / 4 : cx;
    const top = half ? slotY(i, halfSlot(n)) : landY(n);
    if (n.k === "X") { m.position.set(cx, top + left * 13, 0.1); m.rotation.z = coming * 2.5; }
    else if (run.stacks.length > 1 && "FJ".includes(keyOf(n))) {   // innere Tasten fallen aus der Lücke, ohne sich zu überdecken
      m.position.set(tx * (1 - coming * 0.65), top + left * 11, 0.1 + coming); m.rotation.z = -dir * coming * 0.6;
    } else {
      m.position.set(tx + dir * left * 13, top + coming * 0.9, 0.05 + coming * 2.2);   // kommt aus der Tiefe auf die Turm-Ebene
      m.rotation.z = dir * coming * 0.25;
    }
  }
  for (let i = run.counters.length - 1; i >= 0; i--) {  // Gegenschläge fliegen zum Gegner
    const c = run.counters[i]; c.p += dt * 3.2;
    c.mesh.position.lerpVectors(c.from, c.to, Math.min(1, c.p)); c.mesh.scale.setScalar(0.7);
    if (c.p >= 1) {
      world.burst(c.to, "#d98aa0", c.final ? 90 : 20, c.final ? 18 : 9); run.hurt = 1;
      playSound("treffer_gegner", null, 0, !!(c.final || c.strong));
      run.stagger = Math.max(run.stagger, (c.final || c.strong ? 1 : 0.35) * CFG.event.taumeln);   // Gegner taumelt
      if (c.final || c.strong) impactFrame(c.final ? "gross" : "mittel", c.to);   // Konter und letzter Schlag treffen den Gegner
      if (c.final) { const q = activeEvent(t); const l = q ? eventNotes(q) : []; if (q && handled(l) >= l.length * 0.6) run.beaten.add(q); }
      world.removeShot(c.mesh); run.counters.splice(i, 1);
    }
  }
  for (const h of run.holds) if (h.note.beam) {         // Strahl, den man blockt
    const to = impact(h.note), from = world.boss.group.visible ? world.boss.group.position : world.spirit.visible ? world.spirit.position : origin(h.note, to);
    world.setBeam(h.note.beam, from, to, 0.5 + Math.random() * 0.35);
    if (Math.random() < dt * 25) world.burst(to, "#c9a0ff", 3, 6);
  }
  if (power && (run.spark -= dt) <= 0) {                // Aufladen: Funken sammeln sich
    run.spark = 0.12 - power * 0.09;
    world.burst(new Vector3((Math.random() - .5) * 4, slotCenter(floors(run.stacks[0]) - 1 - Math.random() * 6), 0.8), "#e6d6ff", 2 + Math.round(power * 5), 5);
  }
  if (run.blast) {
    const b = run.blast; b.life -= dt;
    b.beams.forEach((m, i) => { world.setBeam(m, b.from, b.to, Math.max(0, b.life) * (i ? 0.9 : 2.6)); m.material.opacity = clamp(b.life * 2, 0, 1); });
    if (b.life <= 0) { b.beams.forEach(world.removeBeam); run.blast = null; }
  }
}
export function updateBoss(t, time) {
  const e = run.events.find(e => isBoss(e) && t >= e.start && t < e.end + 0.4), g = world.boss.group;
  g.visible = false;
  const tease = !e && run.teasers.find(x => t >= x.start && t < x.end);
  world.setTeaser(tease ? { type: tease.type, p: (t - tease.start) / (tease.end - tease.start), focus: cam.focus, flash: run.sky } : null, time);
  if (!e) return;
  const list = eventNotes(e), tail = list[list.length - 1], lastT = tail ? tail.t + tail.dur : e.end;
  const top = slotCenter(maxHeight()), k = clamp((t - e.start) / 0.35, 0, 1), over = list.every(n => n.done), after = t - lastT - 0.6;
  let x = Math.sin(time * 1.3) * 1.4, y = top + 4.4 + Math.sin(time * 2.1) * 0.3, s = 1.15;
  if (e.type === "ambush") { y = top - 4 + k * 8.4; s = 0.5 + k * 0.75; }
  if (e.type === "finisher") { x *= 0.3; s = 1.3; }
  if (e.type === "finisher" && run.won) {
    const dead = t - lastT; if (dead > 0.55) return;
    s *= 1 - dead; x += (Math.random() - .5) * 2;
  } else if (over && after > 0) {                        // flieht
    if (after > 1.2) return;
    y += after * 12; x += after * 6; s *= Math.max(0.15, 1 - after * 0.5);
  }
  const w = windup(t, e), st = run.stagger;               // ausholen vor dem Wurf, taumeln nach einem Konter
  g.visible = true; g.position.set(x + (Math.random() - .5) * run.hurt + Math.sin(time * 13) * st * 0.7, y + w.pose * 0.7 - st * 0.9, -6.5 - run.hurt * 1.5 + Math.min(0, w.pose) * -1.5);
  g.rotation.z = -w.s * w.pose * 0.16 + Math.sin(time * 21) * st * 0.22; g.scale.setScalar(s * (1 + Math.max(0, w.pose) * 0.08));
}
/* Gegner im Quicktime-Event: der Wächter, im Tutorial stattdessen das Echo, ein schwebendes Licht (Training, kein echter Gegner) */
const thrower = () => run && run.level.tutorial ? world.spirit : world.guardian;
export function updateGuardian(t, time) {
  const q = run && state !== "over" ? activeEvent(t) : null, actor = thrower();
  world.guardian.visible = world.spirit.visible = false;
  actor.visible = !!q && q.type === "classic";
  if (actor.visible) {
    const list = eventNotes(q), rise = clamp((t - q.start) / 0.9, 0, 1), gone = run.beaten.has(q) && list.every(n => n.done);
    const home = bossHome(), float = actor === world.spirit ? Math.sin(time * 2.4) * 0.4 : 0;
    const w = windup(t, q), st = run.stagger;             // ausholen vor dem Wurf, taumeln nach dem letzten Schlag
    actor.position.set(home.x + Math.sin(time * 1.4) * 0.8 + (Math.random() - .5) * run.hurt + Math.sin(time * 13) * st * 0.6,
                       home.y - (1 - rise) * 14 + float + w.pose * 0.6 - st * 0.8, home.z - run.hurt * 1.5 + Math.min(0, w.pose) * -1.5);
    actor.rotation.z = -w.s * w.pose * 0.2 + Math.sin(time * 21) * st * 0.25;
    const left = list.length ? t - list[list.length - 1].t : 0;   // Event ohne Noten (MIDI-Fehler): nicht abstürzen
    actor.scale.setScalar((gone && left > 0.35 ? Math.max(0.001, 1 - (left - 0.35) * 2.5) : 1) * (1 + Math.max(0, w.pose) * 0.1));
  }
}
const source = (n, p) => isBoss(n.ev) && world.boss.group.visible ? world.boss.group.position   // woher ein Angriff kommt
  : world.spirit.visible ? world.spirit.position : origin(n, p);
