/* ================= SPIELREGELN: Treffer, Fehler, Splitter, Doppelturm, Events ================= */
import { Vector3 } from "three";
import { AC, boomSound, chargeSound, fadeSong, initAudio, muffleSong, newBus, noise, playSong, sfx, songTime, stopAudio, syncClock, tone } from "./audio.js";
import { thunder } from "./natur.js";
import { haptic } from "./haptik.js";
import { CFG } from "./config.js";
import { clearImpact, impactFrame } from "./impact.js";
import { chargeRush, endRush, rushOpen } from "./rush.js";
import { laneColor } from "./keys.js";
import { clearSlashes, slash } from "./slash.js";
import { loadSounds, playSound } from "./sounds.js";
import { actionOf, bossHome, bossState, energyAt, eventNotes, floors, halfSide, halfSlot, holdFloors, impact, isBoss, isHalf, keyOf, maxHeight, missLimit, origin, unlocked, sideOf, slotY, topY, towerOf, towerX } from "./helpers.js";
import { H, W, world } from "./stage.js";
import { clamp, effects, held, react, run, setMessage, setRun, setState, setView, state } from "./state.js";
import { BH, BW, slotCenter } from "./world.js";
import { trail } from "./crashlog.js";

export function clearNote(n) {
  world.clear([n.mesh]); n.mesh = null;
  if (n.shot) { world.removeShot(n.shot); n.shot = null; }
  if (n.beam) { world.removeBeam(n.beam); n.beam = null; }
}
export function clearMeshes() {
  if (!run) return;
  for (const s of run.stacks) for (const b of s) world.clear([b.mesh]);
  for (const n of run.notes) clearNote(n);
  for (const f of run.counters) world.removeShot(f.mesh);
  for (const f of run.tumble) if (f.shot) world.removeShot(f.mesh); else world.clear([f.mesh]);
  world.reset(); clearImpact();
}
export function start(level, { preview = false, immediate = false, offset = 0, paused = false } = {}) {
  trail("start: " + level.name + " (" + level.notes.length + " Noten, " + level.events.length + " Events, " + (level.duals || []).length + " Doppelturm)");
  setView(null);                                        // offenes Menü (z. B. Level wählen) schliessen
  initAudio(); stopAudio(); clearMeshes();
  world.setTheme(level.theme);
  newBus();
  const spb = 60 / level.bpm;
  offset = immediate ? Math.max(0, Math.min(level.buffer.duration + (level.audioDelay || 0), Number(offset) || 0)) : 0;
  const startAt = immediate ? AC.currentTime - offset : AC.currentTime + 0.15 + Math.max(2.4, 4 * spb);
  const fresh = list => (list || []).map(x => ({ ...x, begun: false, ended: false, shown: false }));
  const notes = level.notes.map(n => ({ ...n, done: false })).sort((a, b) => a.t - b.t);
  const events = fresh(level.events).sort((a, b) => a.start - b.start);
  let eventIndex = 0, activeEvents = [];
  for (const n of notes) {
    while (eventIndex < events.length && events[eventIndex].start <= n.t + 0.001) activeEvents.push(events[eventIndex++]);
    activeEvents = activeEvents.filter(e => e.end >= n.t - 0.001);
    n.ev = activeEvents.find(e => n.t <= e.end + 0.001) || null;
    n.qte = !!n.ev;
  }
  let open = null;                                      // je zwei Splitter bilden eine Etage
  for (const n of notes) if (n.split) {
    if (open && open.k !== n.k && n.t - open.t <= spb * 1.01) { n.pair = open.pair; open = null; } else { n.pair = { floor: null }; open = n; }
  }
  const last = notes.reduce((m, n) => Math.max(m, n.t + n.dur), 0);
  setRun({ level, preview, spb, startAt, notes, events, duals: fresh(level.duals), teasers: fresh(level.teasers), stacks: [[]], holds: [],
          score: 0, shown: 0, combo: 0, charge: 0, rush: null, streak: 0, collapse: null, dead: false, best: 0, perfect: 0, hits: 0, now: -4, endAt: Math.max(last + 2.5, level.end || 0), errs: [], counters: [],
          energy: 0.15, beaten: new Set(), lean: 0, tiltTower: 1, blast: null, won: null, finisherHit: false, cut: false, sky: 0, hurt: 0, spark: 0, phrase: -1,
          previewCursor: 0, previewReleases: [], previewHeldCounts: Object.create(null), previewSeeking: false,
          tumble: [], wob: { x: 0, v: 0, tower: 0 }, stagger: 0, dim: 0 });
  for (const key in held) held[key] = false;
  playSong(level.buffer, startAt, offset, level.gainDb || 0, level.audioDelay || 0);
  if (!immediate) for (let i = 4; i >= 1; i--) if (startAt - i * spb > AC.currentTime) tone(startAt - i * spb, "square", 880, 0.05, 0.08);
  syncClock();
  effects.popup = null; effects.shake = 0; effects.flash.v = 0; effects.marks = []; effects.coins = []; effects.spores = []; effects.banner = null; effects.rings = []; effects.edge = 0; effects.stopUntil = 0; setMessage("");
  loadSounds(); clearSlashes();
  run.now = immediate ? offset : -4;
  setState("play");
  if (preview && immediate && offset > 0) {
    run.previewSeeking = true;
    const times = new Set([0, offset]);
    const include = time => { if (time >= 0 && time <= offset) times.add(time); };
    for (const n of notes) { include(n.t); include(n.t + n.dur); }
    for (const e of events) { include(e.start); include(e.end); include(e.start + 0.3); include(e.start + 0.9); }
    for (const d of run.duals) { include(d.start); include(d.end); }
    for (const x of run.teasers) { include(x.start); include((x.start + x.end) / 2); include(x.end); }
    for (const time of [...times].sort((a, b) => a - b)) {
      run.now = time;
      advance(time);
      updateHolds(time);
    }
    run.previewSeeking = false;
    run.now = offset;
    effects.popup = null; effects.shake = 0; effects.flash.v = 0; effects.marks = []; effects.coins = [];
    effects.spores = []; effects.banner = null; effects.rings = []; effects.edge = 0; effects.stopUntil = 0;
    clearImpact(); clearSlashes();
  }
  if (paused) { setState("pause"); AC.suspend(); }
}
export function say(str) { effects.popup = { str, life: 0.6 }; }
export function loseBlocks(count, tower = 0, dir = 0) {   // dir: Schlagrichtung (-1 links, 1 rechts), die Klötze fliegen dorthin
  const stack = run.stacks[Math.min(tower, run.stacks.length - 1)];
  const lost = [];                                      // count = Etagen
  while (count > 0 && stack.length) {
    const b = stack[stack.length - 1], size = b.size || 1;
    if (!b.growing && size > count + 0.01) {            // gewachsener Klotz: wird nur kürzer
      world.burst(b.mesh.position, "#8b928e", 14);
      b.size = size - count; world.setGrow(b.mesh, b.size); b.mesh.position.y -= count * BH / 2; break;
    }
    count -= size; lost.push(stack.pop());
  }
  for (const b of lost) {
    world.burst(b.mesh.position, "#8b928e", 14);
    if (CFG.event.wackeln > 0 && dir) tumbleOff(b.mesh, dir);   // Klotz fällt sichtbar vom Turm
    else world.clear([b.mesh]);
  }
  run.holds = run.holds.filter(h => !h.block || !lost.includes(h.block));
}
function tumbleOff(mesh, dir, shot = false) {           // fliegt im Bogen weg, dreht sich und verschwindet (objects.js bewegt ihn)
  const s = dir || (Math.random() < 0.5 ? -1 : 1);
  run.tumble.push({ mesh, shot, life: shot ? 0.5 : 1.3, v: new Vector3(s * (3 + Math.random() * 3), 3 + Math.random() * 4, 1 + Math.random() * 2), spin: -s * (3 + Math.random() * 5) });
}
/* Treffer am Turm: er wackelt in Schlagrichtung, rote Ränder (objects.js federt ihn zurück, main.js zeichnet die Ränder) */
function knock(dir, tower, power = 1) {
  const k = CFG.event.wackeln;
  if (k <= 0) return;
  run.wob.v += (dir || (Math.random() < 0.5 ? -1 : 1)) * 5.5 * power * k; run.wob.tower = tower;
  effects.edge = Math.min(1.2, (effects.edge || 0) + power);
}
const hitDir = n => { const p = impact(n), from = n.k === "X" ? null : origin(n, p); return from ? Math.sign(p.x - from.x) : 0; };   // wohin der Angriff schiebt
export function hitstop() { if (CFG.event.hitstop > 0) effects.stopUntil = performance.now() + CFG.event.hitstop * 1000; }
/* ---------- Etagen aus zwei Splittern ---------- */
export function addHalf(floor, side, key, mesh) {
  const m = mesh || world.makeHalf(side, key);
  floor.mesh.add(m); m.position.set((side === "L" ? -1 : 1) * BW / 4, 0, 0); m.rotation.z = 0; floor.halves[side] = m;
}
export function newFloor(x, y, keys, dx = 0) {          // keys: ["D", "F"] setzt beide Hälften, ohne keys bleibt sie leer
  const floor = { mesh: world.makeFloor(), side: "X", dx, halves: {}, dual: false };
  floor.mesh.position.set(x, y, 0);
  if (keys) { addHalf(floor, "L", keys[0]); addHalf(floor, "R", keys[1]); }
  return floor;
}
/* ---------- Doppelturm: besteht nur aus Splittern ---------- */
export function splitTowers(d) {
  if (run.stacks.length > 1) return;
  for (const h of run.holds) if (h.block) finishGrow(h.block);
  run.holds = run.holds.filter(h => !h.block);
  const a = [], b = [];
  for (const old of run.stacks[0]) {                    // jede Etage zerfällt in zwei schmale Splitter-Etagen
    const shiny = isCrystal(old);
    for (let k = Math.round(old.size || 1); k > 0; k--) {
      const y = slotCenter(a.length);
      a.push(newFloor(0, y, ["D", "F"], old.dx)); b.push({ ...newFloor(0, y, ["J", "K"], old.dx), clone: true });
      if (shiny) { shine(a[a.length - 1], ["D", "F"]); shine(b[b.length - 1], ["J", "K"]); }
    }
    world.clear([old.mesh]);
  }
  d.base = a.length;
  run.stacks = [a, b];
  if (!run.previewSeeking) {
    for (let i = Math.max(0, a.length - 10); i < a.length; i += 2) world.burst(a[i].mesh.position, "#d9d2ff", 8, 12);
    effects.flash = { v: 1, c: "#ffffff" }; effects.shake = 0.8; boomSound(0.3);
  }
}
export function mergeTowers(d) {
  if (run.stacks.length < 2) return;
  const [a, b] = run.stacks, keep = a.slice(0, Math.min(d.base || 0, a.length)), newA = a.slice(keep.length), newB = b.filter(x => !x.clone);
  for (const x of b) if (x.clone) world.clear([x.mesh]);
  const merged = keep.slice();
  for (let i = 0; i < Math.max(newA.length, newB.length); i++) { if (newA[i]) merged.push(newA[i]); if (newB[i]) merged.push(newB[i]); }
  for (const f of merged) if (f.halves) {               // zurück zum Einzelturm: Lücken schliessen, Tasten F und J
    const shiny = isCrystal(f);
    for (const m of Object.values(f.halves)) f.mesh.remove(m);
    f.halves = {}; f.dual = false; addHalf(f, "L", "F"); addHalf(f, "R", "J");
    if (shiny) shine(f, ["F", "J"]);
  }
  run.stacks = [merged]; run.holds = [];
  if (!run.previewSeeking) {
    for (let i = 0; i < 5; i++) world.burst(new Vector3(0, slotCenter(Math.max(0, floors(merged) - 1 - i * 2)), 0.5), "#ffffff", 16, 14);
    effects.flash = { v: 1, c: "#ffffff" }; effects.shake = 1.3; boomSound(0.45);
  }
}
/* ---------- Treffer und Fehler ---------- */
function comboSound(combo) {
  const [a, b, c] = CFG.comboSteps;
  if (combo === a) playSound("kombo_1");
  else if (combo === b) playSound("kombo_2");
  else if (combo >= c && (combo - c) % 25 === 0) playSound("kombo_3");
}
function endCombo() { if (run.combo >= CFG.comboSteps[0]) playSound("kombo_ende"); run.combo = 0; run.charge = 0; effects.spores = []; }
/* ---------- Belohnungen: fliegende Punkte, Sporen, Rush ---------- */
function spot(n) {                                       // wo auf dem Bild dieser Treffer landet
  if (n.qte) { const p = impact(n); return world.project(p.x, p.y, p.z, W, H); }
  const i = towerOf(n), half = isHalf(n);
  return world.project(towerX(i) + (half ? (halfSide(n) === "L" ? -1 : 1) * BW / 4 : 0), half ? slotY(i, halfSlot(n)) : topY(i), 0, W, H);
}
function reward(base, [x, y], big) {                     // Punkte gutschreiben und aus dem Klotz springen lassen
  if (!unlocked("punkte", run.now)) return;             // Tutorial: Punkte erst, wenn die Stimme sie eingeführt hat
  const pts = base * (run.rush ? CFG.rushScore : 1);
  run.score += pts; effects.coins.push({ x, y, pts, big, age: 0 });
}
function rushStart() {
  for (const stack of run.stacks) for (const b of stack) b.dx = 0;      // Belohnung: der Turm richtet sich gerade
  effects.spores = []; effects.banner = { life: 1.3 };
  effects.flash = { v: 1.2, c: "#8ff6ff" }; effects.shake = Math.max(effects.shake, 0.9);
  run.stacks.forEach((s, i) => world.shockwave(towerX(i), topY(i), BW * 1.5));
  playSound("rush_start"); haptic("rush");
}
const isCrystal = b => b.mesh.userData.crystal || Object.values(b.halves || {}).some(m => m.userData.crystal);
function shine(floor, keys) { world.crystallize(floor.halves.L, keys[0], true); world.crystallize(floor.halves.R, keys[1], true); }
function landing(mesh, n, width, parent, squash = true) {      // Rückmeldung am Klotz: Einrasten, Randblitz, Schockwelle, Staub
  if (run.previewSeeking) return;
  if (run.rush) world.crystallize(mesh, keyOf(n), !!parent);   // im Rush bekommt der Klotz Tech-Narben (bleiben als Erinnerung)
  const x = mesh.position.x + (parent ? parent.position.x : 0), y = mesh.position.y + (parent ? parent.position.y : 0);
  if (n.grade === "perfect") {
    if (squash) mesh.userData.pop = { v: 1, w: mesh.scale.x, h: mesh.scale.y };
    effects.marks.push({ mesh, parent, w: width, h: BH, life: 1 });
    world.shockwave(x, y, width);
  } else if (n.grade === "good") world.burst(new Vector3(x, y - BH / 2, 0.2), "#b9c4bd", 6, 4);
}
export function success(n, err) {
  const a = Math.abs(err);
  n.done = true; run.hits++; run.streak = 0; n.err = err;
  n.grade = a <= CFG.perfect ? "perfect" : a <= CFG.good ? "good" : "ok";
  if (run.previewSeeking) {
    if (n.grade === "perfect") { run.combo++; run.best = Math.max(run.best, run.combo); run.perfect++; }
    else run.combo = 0;
    return;
  }
  haptic(n.qte ? "event" : n.grade === "perfect" ? "perfekt" : "treffer");
  run.errs.push({ e: err, life: 3 }); if (run.errs.length > 12) run.errs.shift();
  const at = spot(n);
  if (n.qte) effects.rings.push({ n, v: 1, c: "#ffffff" });
  if (n.grade === "perfect") {                                // nur Perfekt hält die Kombo
    run.combo++; run.best = Math.max(run.best, run.combo); run.perfect++;
    reward(100 + run.combo, at, true);
    effects.popup = { str: "PERFEKT", life: 0.7, age: 0, combo: run.combo };
    playSound("treffer_perfekt", sideOf(n), run.combo - 1);   // stapelt sich bis zum Kombo-Abbruch
    if (chargeRush(n.t + err)) rushStart();
    else {
      comboSound(run.combo);
      if (!run.rush && rushOpen(n.t + err)) effects.spores.push({ x: at[0], y: at[1], slot: run.charge - 1, age: 0 });
    }
  } else {
    endCombo();
    reward(n.grade === "good" ? 70 : 40, at, false);
    say(n.grade === "good" ? "GUT" : err < 0 ? "ZU FRÜH" : "ZU SPÄT");
    if (!n.qte) playSound(n.grade === "good" ? "treffer_gut" : "treffer_knapp", sideOf(n));   // im Event klingt die Aktion
  }
  const side = sideOf(n); react[side] = 1; effects.kick = side === "L" ? -1 : side === "R" ? 1 : 0;
}
export function fail(n, label) {
  if (n.shot) world.burst(n.shot.position, "#a93b3b", 14);
  n.done = true; n.charging = false; n.grade = "miss"; endCombo(); endRush(); say(label);
  haptic(n.ev ? "schaden" : "fehler");
  if (n.ev) { impactFrame("schaden", impact(n)); effects.rings.push({ n, v: 1, c: "#ff4a5e" }); }
  clearNote(n);
  let cost = 0, tower = towerOf(n), dir = 0;
  if (n.ev) {
    if (n.ev.type === "fall") { cost = 1; tower = run.tiltTower; }
    else if (n.charge) { cost = CFG.finisherCost; run.won = false; }
    else cost = n.counter ? 1 : CFG.qteCost;
    dir = n.ev.type === "fall" ? 1 : hitDir(n);          // der kippende Turm neigt sich nach rechts
  } else if (n.k === "X") cost = CFG.destroyCost;
  if (cost) {
    knock(dir, tower, n.ev ? 1 : 0.6);
    loseBlocks(cost, tower, dir || (Math.random() < 0.5 ? -1 : 1)); effects.shake = 1; effects.flash = { v: 1, c: "#ff3030" };
    tone(AC.currentTime, "sawtooth", 140, 0.35, 0.25, 40);
  }
  strike();
}
/* ---------- Schaden: zu viele Fehler in Folge, und der Turm stürzt ein ---------- */
export function strike() {
  run.streak++;
  const limit = missLimit();
  if (!limit) return;
  if (run.streak >= limit) collapse();
  else if (run.streak >= limit - 2) { effects.shake = Math.max(effects.shake, 0.7); tone(AC.currentTime, "sine", 70, 0.5, 0.3, 35); }
}
export function collapse() {
  haptic("einsturz");
  for (const n of run.notes) if (!n.done) { clearNote(n); n.done = true; n.charging = false; }   // alles Anfliegende verschwindet
  for (const c of run.counters) world.removeShot(c.mesh);
  if (run.blast) run.blast.beams.forEach(world.removeBeam);
  for (const h of run.holds) if (h.note.beam) { world.removeBeam(h.note.beam); h.note.beam = null; }
  run.counters = []; run.blast = null; run.holds = [];
  run.stacks.forEach((stack, i) => {
    const dir = run.stacks.length > 1 ? (i ? 1 : -1) : Math.random() < 0.5 ? -1 : 1;   // Doppelturm kippt nach aussen
    stack.forEach((b, k) => {
      const high = (k + 1) / stack.length, back = Math.random() < 0.25 ? -0.6 : 1;
      b.fall = { vx: dir * back * (0.5 + high * 5) * (0.4 + Math.random()), vy: Math.random() * 3 * high,
                 spin: -dir * back * (0.5 + Math.random() * 4), wait: (1 - high) * 0.3,
                 floor: slotCenter(0) + Math.random() * 1.4 + ((b.size || 1) - 1) * 0.3 };
      b.mesh.position.z = Math.random() * 0.4;
    });
    if (stack.length) world.burst(stack[stack.length - 1].mesh.position, "#d9d2ff", 30, 12);
  });
  trail("eingestürzt"); run.dead = true; run.collapse = { age: 0 }; run.combo = 0;
  effects.popup = null; effects.shake = 2; effects.flash = { v: 1.4, c: "#ff3030" };
  fadeSong(0.9); boomSound(0.6);
  tone(AC.currentTime, "sawtooth", 90, 1.4, 0.25, 24);
  for (let i = 1; i < 7; i++) noise(AC.currentTime + i * 0.2 + Math.random() * 0.08, 0.35, 0.3 - i * 0.035, 90 + Math.random() * 300);
  setState("collapse");
}
export function place(n, err) {                                // normaler Klotz oder Halte-Klotz
  const i = towerOf(n), side = sideOf(n);
  const mesh = n.mesh || world.makeBlock(n.dur ? "hold" : "normal", side, keyOf(n));
  n.mesh = null;
  const dx = n.grade === "perfect" ? 0 : clamp(err * 3.5 * (side === "L" ? 1 : -1), -0.35, 0.35);   // perfekt rastet bündig ein
  mesh.position.set(towerX(i) + dx, topY(i), 0); mesh.rotation.z = 0;
  const block = { mesh, side, dx };
  run.stacks[i].push(block);
  if (n.dur) {                                          // startet als eine Etage und wächst, solange gedrückt wird
    block.size = 1; block.goal = holdFloors(n); block.growing = true;
    world.growBlock(mesh); run.holds.push({ note: n, block });
  }
  landing(mesh, n, BW, null, !n.dur);
}
export function finishGrow(block) { block.size = block.goal; block.growing = false; world.setGrow(block.mesh, block.size); }
export function placeHalf(n) {                                 // Splitter: zwei Hälften = eine Etage
  const i = towerOf(n), side = halfSide(n), stack = run.stacks[i];
  let floor = stack[halfSlot(n)];
  if (!floor) {
    floor = newFloor(towerX(i), topY(i)); floor.dual = run.stacks.length > 1;
    stack.push(floor); if (n.pair) n.pair.floor = floor;
  }
  addHalf(floor, side, keyOf(n), n.mesh); n.mesh = null;
  landing(floor.halves[side], n, BW / 2, floor.mesh);
}
export function bolt(from, final, strong, mesh) {               // Gegenschlag fliegt zum Gegner; mesh = abgewehrtes Geschoss, das zurückfliegt
  run.counters.push({ mesh: mesh || world.makeShot("#dfeee6"), from: from.clone(), to: bossHome(), p: 0, final, strong });
}
export function defend(n) {                                    // Angriff abwehren, zurückschlagen oder Turm fangen
  const e = n.ev, p = impact(n), i = towerOf(n);
  const list = e.type === "classic" ? eventNotes(e) : null, last = !!list && n === list[list.length - 1];
  const framed = n.grade === "perfect" && !n.counter && !last && impactFrame("klein", p);   // der letzte Schlag trifft erst beim Gegner
  if (n.grade === "perfect" && !framed) hitstop();     // ohne Impact Frame: kurz anhalten, damit der Treffer Wucht hat
  playSound("aktion_" + actionOf(n));
  swing(n, p, list && last);
  if (n.counter) {                                      // der Turm schlägt zurück
    const top = new Vector3(towerX(i), topY(i), 1);
    bolt(top, false, true); world.shockwave(top.x, top.y - 0.5, BW * 1.4); world.flash(top.x, top.y, 1.5, "#ffffff", 7, 1.6, 0.3);
    effects.flash = { v: 0.6, c: "#ffffff" }; effects.shake = 0.4; return;
  }
  if (n.grade === "perfect") world.shockwave(p.x, p.y, BW * 0.7);
  world.burst(p, "#e8efe9", 22, 10); world.burst(p, laneColor(keyOf(n)), 10, 7);   // Funken in der Farbe der Taste
  world.flash(p.x, p.y, 1.2, laneColor(keyOf(n)), 6, 1.4, 0.25);
  const shot = n.shot; n.shot = null;                   // abgewehrt: das Geschoss fliegt zurück, statt zu verschwinden
  if (list) bolt(p, last, false, shot);
  else if (isBoss(e)) bolt(p, false, false, shot);
  else if (shot) tumbleOff(shot, -hitDir(n), true);
  if (n.dur) { n.beam = world.makeBeam("#c9a0ff"); run.holds.push({ note: n, block: null }); }
  effects.flash = { v: 0.55, c: "#ffffff" }; effects.shake = n.k === "X" ? 0.7 : 0.25;
}
/* Swipe: sichtbarer Hieb beim Abwehren (js/slash.js). Blocken = Sichel zum Angreifer, Kontern = grosser Doppelhieb nach oben */
function swing(n, p, final) {
  const [x, y] = world.project(p.x, p.y, p.z, W, H), col = laneColor(keyOf(n)), big = n.grade === "perfect";
  const flip = Math.random() < 0.5, up = -Math.PI / 2;
  if (n.counter) {
    const top = new Vector3(towerX(towerOf(n)), topY(towerOf(n)), 1), [tx, ty] = world.project(top.x, top.y, top.z, W, H);
    slash(tx, ty - 6, 24, up, { sweep: 2.9, width: 5, color: "#c9a0ff", life: 0.24, flip });
    slash(tx, ty - 10, 19, up + 0.35, { sweep: 2.5, width: 3.5, color: "#ffffff", life: 0.2, delay: 0.06, flip: !flip });
    return;
  }
  if (n.k === "X") {                                   // Zerschmettern: zwei gekreuzte Hiebe
    slash(x, y, 15, up - 0.5, { sweep: 2.2, width: 4, color: col, life: 0.2 });
    slash(x, y, 15, up + 0.5, { sweep: 2.2, width: 4, color: col, life: 0.2, delay: 0.05, flip: true });
    return;
  }
  if (n.ev.type === "fall") return;                    // Fangen ist kein Hieb
  const from = origin(n, p), [fx, fy] = world.project(from.x, from.y, from.z, W, H);
  const face = Math.atan2(fy - y, fx - x);              // die Sichel zeigt zum Angreifer
  slash(x, y, final ? 19 : big ? 15 : 12, face, { sweep: final ? 2.8 : 2.4, width: final ? 5 : big ? 4 : 3, color: col, life: final ? 0.24 : 0.17, flip });
  if (final) slash(x, y, 13, face + 0.4, { sweep: 2.3, width: 3, color: "#ffffff", life: 0.2, delay: 0.06, flip: !flip });
}
export function press(key, perf) {
  if (state !== "play") return;
  const t = songTime(perf);
  let low = 0, high = run.notes.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (run.notes[mid].t < t - CFG.window) low = mid + 1;
    else high = mid;
  }
  let n = null, qte = null;
  for (let i = low; i < run.notes.length && run.notes[i].t <= t + CFG.window; i++) {
    const candidate = run.notes[i];
    if (candidate.done || candidate.charging) continue;
    if (keyOf(candidate) === key) { n = candidate; break; }
    if (!qte && candidate.qte) qte = candidate;
  }
  if (!n) { if (qte) fail(qte, "FALSCHE TASTE"); return; }
  const err = t - n.t;
  if (n.charge) { n.charging = true; return; }
  success(n, err);
  if (n.qte) { if (!run.previewSeeking) defend(n); }
  else if (n.k === "X") {
    if (run.previewSeeking) return;
    world.burst(n.mesh ? n.mesh.position : new Vector3(0, topY(0), 0), "#c04848", 28, 11);
    if (n.grade === "perfect") world.shockwave(towerX(towerOf(n)), topY(towerOf(n)), BW);
    world.clear([n.mesh]); n.mesh = null; effects.shake = 0.6; noise(AC.currentTime, 0.2, 0.25, 600);
  } else if (isHalf(n)) placeHalf(n);
  else place(n, err);
}
export function release(key, perf) {                           // nur für den Finisher wichtig
  if (state !== "play") return;
  const n = run.notes.find(n => n.charging && keyOf(n) === key);
  if (!n) return;
  const err = songTime(perf) - (n.t + n.dur);
  if (Math.abs(err) > CFG.release) return fail(n, err < 0 ? "ZU FRÜH LOSGELASSEN" : "ZU SPÄT LOSGELASSEN");
  n.charging = false; success(n, err);
  if (run.previewSeeking) { run.finisherHit = true; return; }
  run.finisherHit = true; fireFinisher();
  run.won = bossState().down;                           // besiegt nur, wenn der Finisher die letzten Leben nimmt, sonst flieht er
}
export function fireFinisher() {
  const from = new Vector3(0, slotCenter(Math.max(0, floors(run.stacks[0]) - 1)), 0.5), to = bossHome();
  run.blast = { life: 1.1, from, to, beams: [world.makeBeam("#c9a0ff"), world.makeBeam("#ffffff")] };
  for (let i = 0; i < 4; i++) world.burst(to, i % 2 ? "#ffffff" : "#c9a0ff", 55, 12 + i * 5);
  world.lightning(-7, to.y + 9, -14); world.lightning(7, to.y + 9, -14);
  impactFrame("gross", to);
  effects.flash = { v: 1.6, c: "#ffffff" }; effects.shake = 2; playSound("aktion_finisher");
}
export function updateHolds(t) {
  for (let j = run.holds.length - 1; j >= 0; j--) {
    const h = run.holds[j], n = h.note, end = n.t + n.dur, down = held[keyOf(n)], b = h.block;
    if (b && down) {                                    // wachsen: oben angekommen genau am Ende der Note
      b.size = 1 + (b.goal - 1) * clamp((t - n.t) / n.dur, 0, 1); world.setGrow(b.mesh, b.size);
    }
    if (t >= end - CFG.window && (t >= end || !down)) {
      if (b) finishGrow(b);
      if (run.previewSeeking) {
        if (n.beam) { world.removeBeam(n.beam); n.beam = null; }
        run.holds.splice(j, 1);
        continue;
      }
      const top = b ? new Vector3(b.mesh.position.x, b.mesh.position.y + b.size * BH / 2, 0) : impact(n);
      reward(100, world.project(top.x, top.y, top.z, W, H), false); say("GEHALTEN");
      world.burst(top, "#b99ae8", 14);
      if (n.ev) { effects.rings.push({ n, v: 1, c: "#c9a0ff" }); playSound("aktion_gehalten"); }
    } else if (!down) {
      if (b) {
        for (const s of run.stacks) { const i = s.indexOf(b); if (i >= 0) s.splice(i, 1); }
        const low = b.mesh.position.y - b.size * BH / 2;
        for (let k = 0; k < b.size; k++) world.burst(new Vector3(b.mesh.position.x, low + k + 0.5, 0), "#8c6cc0");
        world.clear([b.mesh]);
      } else { loseBlocks(CFG.qteCost, towerOf(n)); effects.shake = 1; effects.flash = { v: 1, c: "#ff3030" }; }
      n.grade = "miss"; endCombo(); endRush(); run.hits--; say("LOSGELASSEN");
      if (n.ev) effects.rings.push({ n, v: 1, c: "#ff4a5e" });
    } else continue;
    if (n.beam) { world.removeBeam(n.beam); n.beam = null; }
    run.holds.splice(j, 1);
    if (n.grade === "miss") strike();
    if (state !== "play") return;                       // Turm ist gerade eingestürzt
  }
}
/* ---------- Ladegeräusch: läuft genau so lange, wie gehalten oder aufgeladen wird ---------- */
const charges = new Map();                             // Note -> Funktion, die ihren Ton beendet
export function updateChargeSounds(t) {
  const active = new Set();
  if (run && (state === "play" || state === "pause")) {
    for (const h of run.holds) active.add(h.note);
    for (const n of run.notes) if (n.charging && !n.done) active.add(n);
  }
  for (const [n, stop] of charges) if (!active.has(n)) { stop(); charges.delete(n); }
  if (state === "play") for (const n of active) if (!charges.has(n)) charges.set(n, chargeSound(n.t + n.dur - t, !!n.charge));
}
/* ---------- Ablauf: Türme, Events, Vorzeichen ---------- */
function advancePreview(t) {
  if (!run.preview) return;
  const now = performance.now();
  while (run.previewCursor < run.notes.length && run.notes[run.previewCursor].t <= t) {
    const n = run.notes[run.previewCursor++];
    if (n.previewAttempted || n.done) continue;
    const key = keyOf(n);
    n.previewAttempted = true;
    held[key] = true;
    press(key, now + (n.t - t) * 1000);
    if (!n.charge && !n.done || n.charge && !n.charging) continue;
    run.previewHeldCounts[key] = (run.previewHeldCounts[key] || 0) + 1;
    n.previewReleaseAt = n.t + n.dur;
    run.previewReleases.push({ note: n, key, time: n.previewReleaseAt });
  }
  for (let i = run.previewReleases.length - 1; i >= 0; i--) {
    const item = run.previewReleases[i];
    if (item.time > t) continue;
    run.previewReleases.splice(i, 1);
    const { note, key, time } = item;
    if (note.charge && note.charging) {
      note.previewReleased = true;
      release(key, now + (time - t) * 1000);
    }
    note.previewReleaseAt = undefined;
    const count = Math.max(0, (run.previewHeldCounts[key] || 1) - 1);
    if (count) run.previewHeldCounts[key] = count;
    else delete run.previewHeldCounts[key];
    held[key] = count > 0;
  }
}
export function advance(t) {
  advancePreview(t);
  for (const d of run.duals) {
    if (!d.begun && t >= d.start) { d.begun = true; if (!run.previewSeeking) trail("doppelturm an bei " + t.toFixed(2)); splitTowers(d); }
    if (!d.ended && t >= d.end) { d.ended = true; if (!run.previewSeeking) trail("doppelturm aus bei " + t.toFixed(2)); mergeTowers(d); }
  }
  for (const e of run.events) {
    if (!e.begun && t >= e.start) {
      e.begun = true; if (!run.previewSeeking) trail("event " + e.type + " bei " + t.toFixed(2));
      if (!run.previewSeeking && t - e.start < 0.3) muffleSong(run.spb, run.spb, CFG.event.daempfen);   // Übergang: Musik kurz dumpf, dann wieder offen
      if (e.type !== "classic") {                       // spontan: harter Schnitt, Blitz, Schlag
        run.cut = true;
        if (!run.previewSeeking) {
          effects.flash = { v: 1.4, c: "#ffffff" }; effects.shake = 1.2; boomSound(0.4);
          if (e.type === "fall") world.lightning(towerX(run.tiltTower = run.stacks.length - 1) + 1.5, slotCenter(maxHeight()) + 9, -2);
          else { const y = slotCenter(maxHeight()) + 13; world.lightning(-8, y); world.lightning(8, y); }
        } else if (e.type === "fall") run.tiltTower = run.stacks.length - 1;
      }
    }
    if (!run.previewSeeking && !e.shown && t >= e.start + (e.type === "classic" ? 0.9 : 0.3) && t < e.end) {   // der Gegner ist jetzt ganz da
      e.shown = true; impactFrame("mittel", e.type === "fall" ? new Vector3(towerX(run.tiltTower), topY(run.tiltTower), 0) : bossHome());
    }
    if (run.previewSeeking && !e.shown && t >= e.start + (e.type === "classic" ? 0.9 : 0.3) && t < e.end) e.shown = true;
    if (!e.ended && t >= e.end) { e.ended = true; if (!run.previewSeeking) trail("event " + e.type + " vorbei"); if (e.type === "finisher" && run.won === null) run.won = false; }
  }
  for (const x of run.teasers) {
    const p = (t - x.start) / (x.end - x.start);
    if (!x.begun && p >= 0) {
      x.begun = true;
      if (x.type === "silhouette" || x.type === "approach") { run.sky = 1; if (!run.previewSeeking) world.lightning(x.type === "approach" ? 11 : -13, slotCenter(maxHeight()) + 15, -34); }
      if (x.type === "wing") effects.shake = 0.9;
    }
    if (x.begun && !x.second && p >= 0.5 && x.type !== "circle" && x.type !== "wing") { x.second = true; run.sky = 1; if (!run.previewSeeking) world.lightning(x.type === "approach" ? -12 : -5, slotCenter(maxHeight()) + 15, -34); }
  }
  const phrase = Math.floor(t / run.spb / 16);          // Gewitter im Takt: alle 4 Takte ein Blitz in lauten Teilen
  if (run.level.theme === "sturm" && phrase !== run.phrase) {
    run.phrase = phrase;
    if (!run.previewSeeking && phrase > 0 && energyAt(t) > 0.8) {
      world.lightning((phrase % 2 ? 1 : -1) * (11 + Math.random() * 5), slotCenter(maxHeight()) + 14, -24);
      thunder(AC.currentTime + 0.3 + Math.random() * 0.4, 0.45 + Math.random() * 0.25, Math.random() < 0.4, sfx);   // Donner, manchmal mit Krachen
    }
  }
}
export function pause() { if (state === "play") { trail("pause"); setState("pause"); AC.suspend(); } }
export function resume() { if (state === "pause") AC.resume().then(() => { syncClock(); setState("play"); }); }
export function restart() { AC.resume(); start(run.level); }
export function toMenu() { if (AC) { stopAudio(); AC.resume(); } const own = run && run.level.own; clearMeshes(); setRun(null); effects.popup = null; world.setTheme("wald"); setState("menu"); setView(own ? "songs" : "levels"); }   // zurück auf die Level-Karte (eigener Song: zu den eigenen Songs)
