import { MAP_EXT, MAP_TYPE, checkLevel, embedAudio, isMapFile, midiLevel, readAudioDelay, readEmbeddedAudio, readGain, withAudioDelay, withGain } from "./midi.js";
import { detectBeat, exportChart, labelFor, LANES, measureLoudness, readChart, secondsAtTick, tickAtSeconds } from "./editor-core.js";

const $ = id => document.getElementById(id);
const audio = $("audio"), canvas = $("timeline"), ctx = canvas.getContext("2d");
const view = $("timelineView"), labels = $("laneLabels"), grid = $("editorGrid"), frame = $("gamePreview");
const overview = $("overview"), octx = overview.getContext("2d");
const WAVE = 54, RULER = 24, HEADER = WAVE + RULER, MINUTE = 60, BASE_PPS = 80;

// Kurze Beschriftung auf der Note und Namen in den Spur-Auswahlen
const SHORT = { 60: "F", 61: "F½", 62: "J", 63: "J½", 64: "X", 72: "D", 74: "F", 76: "J", 77: "K", 84: "◀", 86: "▶", 88: "X" };
const VARIANT = { 60: "Klotz", 61: "Splitter", 62: "Klotz", 63: "Splitter", 84: "Links", 86: "Rechts", 88: "Zerstören", 89: "Eigener Wert" };
const SPLITTERS = new Set([61, 63]);
const HOLDABLE = new Set([60, 62, 64]);
const HIT_FREQ = { 60: 880, 61: 880, 72: 740, 74: 880, 62: 1175, 63: 1175, 76: 1175, 77: 1400, 64: 587, 84: 1600, 86: 1600, 88: 1600 };
const REC_KEYS = { KeyF: [60, 74], KeyJ: [62, 76], KeyX: [64, 64], KeyD: [72, 72], KeyK: [77, 77] };

let chart = null, dirty = false;
let gameSongId = null, audioType = "";
// Lautstärke: Song-Pegel (chart.gainDb) wird mit der Map gespeichert, Editor-Lautstärke nur hier im Browser
const TARGET_LOUDNESS = -12;                                   // dB, etwa so laut wie Wurzelwald und Sturmgipfel
const VOLUME_KEY = "resonance.editor.lautstaerke";
let editorVolume = { song: 0.8, click: 0.6 };
try { editorVolume = { ...editorVolume, ...JSON.parse(localStorage.getItem(VOLUME_KEY) || "{}") }; } catch { /* Standardwerte */ }
let songLevelNode = null, songVolumeNode = null, clickVolumeNode = null, songLoudness = null, decodedAudio = null;
let audioBytes = null, audioFileName = "", audioUrl = "", audioContext = null, peaks = null, overviewWave = null;
let selection = new Set(), hoverId = null, hoverPoint = null, nextId = 1;
let pps = BASE_PPS, viewStart = 0, snapBeats = 0.25, tool = "draw";
let undoStack = [], redoStack = [], clipboard = null;
let dragging = null, scrubbing = null, pan = null, spaceDown = false, spacePanned = false, overviewDrag = null;
let rows = LANES.filter(lane => lane.id !== "other"), rowHeight = 34;
const variants = Object.fromEntries(LANES.map(lane => [lane.id, lane.keys[0]]));
let recording = false, hitsounds = true, metronome = false, follow = true;
const recHeld = new Map();
let raf = 0, lastAudioTime = 0, lastBeat = -1, lastPlayheadX = 0, validateTimer = null;
let viewWidth = 1, viewHeight = 1, overviewWidth = 1, overviewHeight = 1, ratio = 1;
let frameReady = false, livePreview = false, livePreviewTimer = null;
let previewRequestId = 0, previewAudioRevision = 0, previewAudioSentRevision = -1;
let previewClock = null, livePreviewStartTime = 0;

/* ---------- Hilfsfunktionen ---------- */

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const laneOfKey = key => LANES.find(lane => lane.keys.includes(key)) || LANES[LANES.length - 1];
const rowIndex = note => rows.indexOf(laneOfKey(note.key));
const noteById = id => chart.notes.find(note => note.id === id);
const selectedNotes = () => chart.notes.filter(note => selection.has(note.id));
const startSeconds = note => secondsAtTick(note.on, chart);
const endSeconds = note => secondsAtTick(note.off, chart);
const xOf = seconds => (seconds - viewStart) * pps;
const secAt = x => viewStart + x / pps;
const comma = (value, digits = 2) => value.toFixed(digits).replace(".", ",");
function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return "rgba(" + (n >> 16) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + alpha + ")";
}
function songEnd() {
  const end = chart && chart.notes.length ? Math.max(...chart.notes.map(endSeconds)) : 0;
  return Math.max(songDuration(), end, 15);
}
function fmtTime(seconds) {
  const mins = Math.floor(seconds / MINUTE), rest = Math.max(0, seconds - mins * MINUTE);
  return mins + ":" + rest.toFixed(2).padStart(5, "0");
}
function barBeat(seconds) {
  const beats = tickAtSeconds(Math.max(0, seconds), chart) / chart.division;
  return { bar: Math.floor(beats / 4) + 1, beat: beats % 4 + 1 };
}
function posLabel(seconds) {
  const { bar, beat } = barBeat(seconds);
  return "Takt " + bar + " · Schlag " + String(Math.round(beat * 100) / 100).replace(".", ",");
}
function gridTick() { return Math.max(1, Math.round(chart.division * snapBeats)); }
function snapTick(tick, free = false) {
  if (free) return Math.max(0, Math.round(tick));
  const step = gridTick();
  return Math.max(0, Math.round(tick / step) * step);
}
// Songzeit (Timeline, Spiel) vs. Audio-Position: Der Audio-Versatz (Beat-Sync) verschiebt den Song nach hinten,
// damit Takt 1 genau auf einem Schlag liegt. Songzeit = Audio-Position + Versatz.
const audioDelay = () => chart?.audioDelay || 0;
const songDuration = () => (audio.duration || 0) + audioDelay();
const songNow = () => audio.currentTime + audioDelay();
const songToAudio = time => Math.max(0, time - audioDelay());
function currentPreviewTime() {
  if (!previewClock) return songNow();
  const elapsed = previewClock.playing ? (performance.now() - previewClock.receivedAt) / 1000 : 0;
  return Math.max(0, previewClock.time + elapsed);
}
function currentTime() {
  if (scrubbing) return scrubbing.targetTime;
  return livePreview && previewClock ? currentPreviewTime() : songNow();
}
function isPlaying() { return livePreview ? !!previewClock?.playing : !audio.paused && !audio.ended; }
function noteSpeed(note) {
  if (note.key === 89) return (100 + Math.max(0, note.velocity - 100) * 10) / 100;
  return ({ 90: 1.25, 91: 1.5, 92: 1.75, 93: 2 })[note.key] || 1;
}
function setSpeed(note, value) {
  const speed = clamp(Math.round(Number(value) * 10) / 10, 1, 3.7);
  const preset = [[1.25, 90], [1.5, 91], [1.75, 92], [2, 93]].find(([v]) => Math.abs(v - speed) < 0.001);
  if (preset) { note.key = preset[1]; note.velocity = 100; return preset[0]; }
  note.key = 89;
  note.velocity = 100 + clamp(Math.round((speed - 1) * 10), 0, 27);
  return (100 + (note.velocity - 100) * 10) / 100;
}
function displayLabel(note) {
  if (laneOfKey(note.key).id === "speed") return "TEMPO " + comma(noteSpeed(note), 1) + "×";
  return labelFor(note.key);
}
function variantLabel(key) { return VARIANT[key] || labelFor(key).replace(/^(TEMPO|KAMERA) /, ""); }

/* ---------- Status & Panels ---------- */

function setStatus(text, isError = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", isError);
}
function setValidation(messages) {
  const list = $("warnings");
  list.replaceChildren();
  const add = text => { const item = document.createElement("li"); item.textContent = text; list.append(item); };
  if (!messages.length) add(chart.notes.length ? "✓ Keine Warnungen." : "Noch keine Noten.");
  else {
    messages.slice(0, 8).forEach(add);
    if (messages.length > 8) add("+" + (messages.length - 8) + " weitere");
  }
  list.classList.toggle("ok", !messages.length);
  $("validation").textContent = messages.length ? "⚠ " + messages.length + " WARNUNG" + (messages.length === 1 ? "" : "EN") : "";
}
function validate() {
  if (!chart.notes.length) return setValidation([]);
  try {
    const level = midiLevel(exportChart(chart));
    if (audio.duration) level.buffer = { duration: songDuration() };
    setValidation(checkLevel(level));
  } catch (error) { setValidation([String(error.message || error)]); }
}
function validateSoon() { clearTimeout(validateTimer); validateTimer = setTimeout(validate, 200); }
function updateHeader() {
  $("chartName").textContent = (dirty ? "● " : "") + (chart.name || "Unbenannte Beatmap");
  $("chartName").title = dirty ? "Nicht exportierte Änderungen" : "";
  $("chartMeta").textContent = bpmText(chart.bpm) + " BPM · " + chart.notes.length + " Noten · " +
    (audioFileName ? "Song: " + audioFileName : "Kein Song geladen");
  if (document.activeElement !== $("bpm")) $("bpm").value = String(Math.round(chart.bpm * 100) / 100);
  document.title = (dirty ? "● " : "") + (chart.name || "Beatmap") + " — Resonance Map Editor";
  $("emptyState").hidden = !!audio.src || chart.notes.length > 0;
}
function updateActions() {
  const hasSelection = selection.size > 0;
  $("undo").disabled = !undoStack.length;
  $("redo").disabled = !redoStack.length;
  $("deleteNote").disabled = !hasSelection;
  $("playPause").disabled = !audio.src;
  $("stop").disabled = !audio.src;
  $("toolDraw").setAttribute("aria-pressed", String(tool === "draw"));
  $("toolSelect").setAttribute("aria-pressed", String(tool === "select"));
  $("recToggle").setAttribute("aria-pressed", String(recording));
  $("hitToggle").setAttribute("aria-pressed", String(hitsounds));
  $("metroToggle").setAttribute("aria-pressed", String(metronome));
  $("followToggle").setAttribute("aria-pressed", String(follow));
}
function updatePlayButton() {
  const playing = isPlaying(), button = $("playPause");
  const text = playing ? "❚❚" : "▶";
  if (button.textContent !== text) {
    button.textContent = text;
    button.setAttribute("aria-label", playing ? "Pause (Leertaste)" : "Abspielen (Leertaste)");
  }
}
function hintFor(note, beats) {
  const key = note.key, lane = laneOfKey(key);
  if (key === 60 || key === 62) return beats > 1
    ? "Halte-Klotz: Taste gedrückt halten, der Klotz wächst (1 Etage pro Schlag)."
    : "Klotz. Länger als 1 Schlag ziehen = Halte-Klotz.";
  if (SPLITTERS.has(key)) return "Splitter: Ein F- und ein J-Splitter innerhalb von 1 Schlag ergeben zusammen eine Etage.";
  if (key === 64) return "Zerstören. Im Finisher-Abschnitt: länger als 1 Schlag = aufladen und loslassen.";
  if (lane.group === "dt" && lane.id !== "konter") return "Doppelturm-Taste: nur innerhalb eines DOPPELTURM-Abschnitts setzen.";
  if (lane.id === "konter") return "Konter: nur in Boss-Events (Hinterhalt, Duell, Finisher).";
  if (key === 78) return "Finisher: Braucht ein langes X (länger als 1 Schlag) im Abschnitt.";
  if (lane.kind === "section") return "Abschnitts-Note: Die Länge bestimmt, wie lange der Abschnitt gilt. Über den ganzen Bereich ziehen.";
  return "Unbekannte MIDI-Note – wird vom Spiel ignoriert.";
}
function updateInspector() {
  const list = selectedNotes(), one = list.length === 1 ? list[0] : null;
  $("emptyInspector").hidden = list.length > 0;
  $("multiInspector").hidden = list.length < 2;
  $("noteInspector").hidden = !one;
  $("deleteNote").disabled = !list.length;
  $("inspectorTitle").textContent = list.length > 1 ? list.length + " NOTEN" : "INSPEKTOR";
  $("multiCount").textContent = list.length + " Noten ausgewählt";
  if (!one) return;
  const lane = laneOfKey(one.key), start = startSeconds(one), end = endSeconds(one);
  const beats = (one.off - one.on) / chart.division;
  $("selectedColor").style.setProperty("--lane-color", lane.color);
  $("selectedName").textContent = displayLabel(one);
  $("selectedLane").textContent = lane.label;
  const select = $("noteKey");
  $("typeField").hidden = lane.keys.length < 2 || lane.id === "speed";
  if (select.dataset.lane !== lane.id) {
    select.replaceChildren(...lane.keys.map(key => new Option(variantLabel(key), String(key))));
    select.dataset.lane = lane.id;
  }
  select.value = String(one.key);
  if (document.activeElement !== $("noteStart")) $("noteStart").value = start.toFixed(3);
  if (document.activeElement !== $("noteLength")) $("noteLength").value = String(Math.round(beats * 1000) / 1000);
  $("noteLength").step = String(Math.round(snapBeats * 10000) / 10000);
  $("startBeat").textContent = posLabel(start);
  $("lengthSecs").textContent = comma(end - start) + " s";
  $("speedField").hidden = lane.id !== "speed";
  if (document.activeElement !== $("blockSpeed")) $("blockSpeed").value = noteSpeed(one).toFixed(1);
  $("noteHint").textContent = hintFor(one, beats);
}
function updateSelectionUI() { updateInspector(); updateActions(); requestDraw(); }

/* ---------- Spuren ---------- */

function buildLabels() {
  labels.replaceChildren();
  const head = document.createElement("div");
  head.className = "label-head";
  head.innerHTML = '<div class="label-wave">AUDIO</div><div class="label-ruler">TAKT</div>';
  labels.append(head);
  rows.forEach((lane, i) => {
    const row = document.createElement("div");
    row.className = "lane-label";
    if (i > 0 && rows[i - 1].group !== lane.group) row.classList.add("group-start");
    row.style.setProperty("--lane-color", lane.color);
    row.style.height = rowHeight + "px";
    const name = document.createElement("span");
    name.className = "lane-name"; name.textContent = lane.label;
    row.append(name);
    if (lane.keys.length > 1) {
      const select = document.createElement("select");
      select.className = "lane-variant";
      select.title = "Notentyp für neue Noten in dieser Spur";
      select.setAttribute("aria-label", "Notentyp für " + lane.label);
      for (const key of lane.keys) select.append(new Option(variantLabel(key), String(key)));
      select.value = String(variants[lane.id]);
      select.addEventListener("change", () => { variants[lane.id] = Number(select.value); select.blur(); requestDraw(); });
      row.append(select);
    }
    labels.append(row);
  });
}
function refreshRows() {
  const needOther = chart.notes.some(note => laneOfKey(note.key).id === "other");
  const next = LANES.filter(lane => lane.id !== "other" || needOther);
  if (next.length === rows.length) return;
  rows = next; buildLabels(); layout();
}

/* ---------- Layout & Zeichnen ---------- */

function layout() {
  ratio = Math.min(2, window.devicePixelRatio || 1);
  viewWidth = Math.max(1, Math.floor(view.clientWidth));
  viewHeight = Math.max(1, Math.floor(view.clientHeight));
  rowHeight = clamp(Math.floor((viewHeight - HEADER) / rows.length), 18, 64);
  canvas.width = Math.round(viewWidth * ratio); canvas.height = Math.round(viewHeight * ratio);
  canvas.style.width = viewWidth + "px"; canvas.style.height = viewHeight + "px";
  overviewWidth = Math.max(1, Math.floor(overview.clientWidth));
  overviewHeight = Math.max(1, Math.floor(overview.clientHeight));
  overview.width = Math.round(overviewWidth * ratio); overview.height = Math.round(overviewHeight * ratio);
  labels.querySelectorAll(".lane-label").forEach(row => { row.style.height = rowHeight + "px"; });
  labels.classList.toggle("compact", rowHeight < 26);
  overviewWave = null;
  clampView();
  requestDraw();
}
function clampView() {
  const min = -24 / pps, max = Math.max(min, songEnd() + 2 - viewWidth / pps);
  viewStart = clamp(viewStart, min, max);
}
function requestDraw() { if (!raf) raf = requestAnimationFrame(frameLoop); }
function frameLoop() {
  raf = 0;
  const playing = isPlaying();
  if (playing) { followPlayhead(); playSounds(); }
  else { lastAudioTime = songNow(); lastBeat = -1; }
  drawTimeline(); drawOverview(); updateReadout(); updatePlayButton();
  if (playing) raf = requestAnimationFrame(frameLoop);
}
function updateReadout() {
  const time = currentTime(), { bar, beat } = barBeat(time);
  $("songTime").textContent = fmtTime(time);
  $("songPos").textContent = "T" + bar + " · " + Math.floor(beat);
  $("zoomLabel").textContent = Math.round(pps / BASE_PPS * 100) + " %";
}
function drawWaveform(width) {
  ctx.fillStyle = "#10052e"; ctx.fillRect(0, 0, width, WAVE);
  if (!peaks || !audio.duration) {
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.font = "12px 'Exo 2', sans-serif";
    ctx.fillText(audio.src ? "Wellenform wird berechnet …" : "Song laden (oder hierher ziehen), um die Wellenform zu sehen", 14, WAVE / 2 + 4);
    return;
  }
  const mid = WAVE / 2, amp = WAVE * 0.44;
  ctx.fillStyle = "rgba(255,255,255,.5)";
  for (let x = 0; x < width; x++) {
    const s0 = secAt(x) - audioDelay(), s1 = secAt(x + 1) - audioDelay();   // Audio-Position (Versatz beachten)
    if (s1 < 0) continue;
    if (s0 > audio.duration) break;
    const b0 = Math.max(0, Math.floor(s0 * peaks.rate));
    const b1 = Math.min(peaks.max.length, Math.max(b0 + 1, Math.floor(s1 * peaks.rate)));
    let lo = 1, hi = -1;
    const stride = Math.max(1, Math.floor((b1 - b0) / 48));
    for (let b = b0; b < b1; b += stride) { if (peaks.min[b] < lo) lo = peaks.min[b]; if (peaks.max[b] > hi) hi = peaks.max[b]; }
    if (hi < lo) continue;
    const top = mid - hi * amp, bottom = mid - lo * amp;
    ctx.fillRect(x, top, 1, Math.max(1, bottom - top));
  }
}
function drawGrid(width, height) {
  const div = chart.division, step = gridTick();
  const beatPx = (secondsAtTick(div, chart) - secondsAtTick(0, chart)) * pps, barPx = beatPx * 4;
  const firstTick = tickAtSeconds(Math.max(0, secAt(0)), chart), lastTick = tickAtSeconds(Math.max(0, secAt(width)), chart);
  let labelEvery = 1;
  while (barPx * labelEvery < 40) labelEvery *= 2;
  const showSub = step < div && step / div * beatPx >= 7;
  const unit = showSub ? step : beatPx >= 6 ? div : div * 4;
  ctx.font = "700 10px 'Exo 2', sans-serif";
  for (let tick = Math.floor(firstTick / unit) * unit; tick <= lastTick + unit; tick += unit) {
    const x = Math.round(xOf(secondsAtTick(tick, chart)));
    if (x > width) break;
    const isBar = tick % (div * 4) === 0, isBeat = tick % div === 0;
    ctx.fillStyle = isBar ? "rgba(255,255,255,.28)" : isBeat ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.05)";
    ctx.fillRect(x, isBar ? WAVE : HEADER, 1, height);
    if (isBar && (tick / (div * 4)) % labelEvery === 0) {
      ctx.fillStyle = "rgba(255,255,255,.8)";
      ctx.fillText(String(tick / (div * 4) + 1), x + 4, WAVE + 16);
    } else if (isBeat && beatPx >= 24) {
      ctx.fillStyle = "rgba(255,255,255,.35)";
      ctx.fillRect(x, WAVE + RULER - 6, 1, 6);
    }
  }
}
function noteRect(note) {
  const r = rowIndex(note);
  if (r < 0) return null;
  const lane = rows[r], start = startSeconds(note), end = endSeconds(note);
  const realW = (end - start) * pps, pad = Math.max(2, Math.round(rowHeight * 0.13));
  let x = xOf(start), y = HEADER + r * rowHeight + pad, h = rowHeight - pad * 2, w = realW;
  if (lane.kind === "play") {
    w = Math.max(w, 14);
    if (SPLITTERS.has(note.key)) { const inner = h * 0.6; y += (h - inner) / 2; h = inner; }
  } else w = Math.max(w, 4);
  return { x, y, w, h, lane, realW };
}
function roundRect(x, y, w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawNote(note, rect) {
  const selected = selection.has(note.id), hovered = note.id === hoverId;
  const { x, y, w, h, lane } = rect;
  if (lane.kind === "play") {
    const hold = rect.realW > 16 && note.off - note.on > chart.division;
    if (hold) {
      ctx.fillStyle = hexA(lane.color, selected ? 0.6 : 0.38);
      roundRect(x, y + h * 0.25, w, h * 0.5, 0); ctx.fill();
    }
    ctx.fillStyle = selected ? "#ffffff" : lane.color;
    roundRect(x, y, hold ? Math.min(w, Math.max(14, h)) : w, h, 0); ctx.fill();
  } else {
    ctx.fillStyle = hexA(lane.color, selected ? 0.55 : 0.28);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = selected ? "#ffffff" : lane.color;
    ctx.fillRect(x, y, 3, h);
  }
  if (selected || hovered) {
    ctx.strokeStyle = selected ? "#ffffff" : "rgba(255,255,255,.75)";
    ctx.lineWidth = selected ? 2 : 1;
    roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 0); ctx.stroke();
    if (w >= 20 && lane.kind === "section") { ctx.fillStyle = "#ffffff"; ctx.fillRect(x + w - 4, y + 3, 2, h - 6); }
  }
  const text = lane.kind === "play" ? (SHORT[note.key] || String(note.key)) : displayLabel(note);
  if (w >= 12 && h >= 10) {
    ctx.save(); ctx.beginPath(); ctx.rect(x + 2, y, w - 4, h); ctx.clip();
    ctx.font = "800 " + (h < 16 ? 9 : 11) + "px 'Exo 2', sans-serif";
    if (lane.kind === "play") {
      ctx.fillStyle = "#08001f"; ctx.textAlign = "center";
      ctx.fillText(text, x + Math.min(w, Math.max(14, h)) / 2, y + h / 2 + 4);
    } else {
      ctx.fillStyle = selected ? "#ffffff" : hexA(lane.color, 1);
      ctx.fillText(text, x + 8, y + h / 2 + 4);
    }
    ctx.restore();
  }
}
function drawGhost() {
  if (tool !== "draw" || !hoverPoint || dragging || pan || hoverId !== null || recording && isPlaying()) return;
  const r = rowAt(hoverPoint.y);
  if (r < 0 || rows[r].kind === "other") return;
  const key = variants[rows[r].id], tick = snapTick(tickAtSeconds(Math.max(0, secAt(hoverPoint.x)), chart));
  const rect = noteRect({ key, on: tick, off: tick + defaultLength(key) });
  if (!rect) return;
  ctx.save();
  ctx.setLineDash([4, 3]); ctx.strokeStyle = hexA(rect.lane.color, 0.9); ctx.lineWidth = 1;
  ctx.fillStyle = hexA(rect.lane.color, 0.15);
  roundRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, 0); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function drawTimeline() {
  const width = viewWidth, height = viewHeight;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  drawWaveform(width);
  ctx.fillStyle = "#0c0328"; ctx.fillRect(0, WAVE, width, RULER);
  rows.forEach((lane, i) => {
    const y = HEADER + i * rowHeight;
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,.014)" : "rgba(255,255,255,.034)";
    ctx.fillRect(0, y, width, rowHeight);
    if (hoverPoint && rowAt(hoverPoint.y) === i && !dragging) { ctx.fillStyle = "rgba(255,255,255,.03)"; ctx.fillRect(0, y, width, rowHeight); }
    ctx.fillStyle = i > 0 && rows[i - 1].group !== lane.group ? "rgba(255,255,255,.3)" : "rgba(255,255,255,.07)";
    ctx.fillRect(0, y, width, 1);
  });
  if (xOf(0) > 0) { ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, HEADER, xOf(0), height); }
  if (audio.duration && xOf(songDuration()) < width) {
    const ex = Math.max(0, xOf(songDuration()));
    ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.fillRect(ex, HEADER, width - ex, height);
  }
  drawGrid(width, height);
  const visible = [];
  for (const note of chart.notes) {
    const rect = noteRect(note);
    if (!rect || rect.x > width || rect.x + rect.w < 0) continue;
    visible.push([note, rect]);
  }
  for (const [note, rect] of visible) if (!selection.has(note.id)) drawNote(note, rect);
  for (const [note, rect] of visible) if (selection.has(note.id)) drawNote(note, rect);
  drawGhost();
  if (dragging?.mode === "box" && dragging.moved) {
    const x0 = Math.min(dragging.x0, dragging.x1), y0 = Math.min(dragging.y0, dragging.y1);
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.fillStyle = "rgba(255,255,255,.06)";
    ctx.fillRect(x0, y0, Math.abs(dragging.x1 - dragging.x0), Math.abs(dragging.y1 - dragging.y0));
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, Math.abs(dragging.x1 - dragging.x0), Math.abs(dragging.y1 - dragging.y0));
    ctx.restore();
  }
  const px = xOf(currentTime());
  if (px >= -6 && px <= width + 6) {
    ctx.fillStyle = recording ? "#ff4d6d" : "#ffffff";
    ctx.fillRect(Math.round(px) - 1, 0, 2, height);
    ctx.beginPath(); ctx.moveTo(px - 7, 0); ctx.lineTo(px + 7, 0); ctx.lineTo(px, 9); ctx.closePath(); ctx.fill();
  }
}
function drawOverview() {
  const width = overviewWidth, height = overviewHeight, total = songEnd(), scale = width / total;
  octx.setTransform(ratio, 0, 0, ratio, 0, 0);
  octx.fillStyle = "#0c0328"; octx.fillRect(0, 0, width, height);
  if (peaks && audio.duration) {
    if (!overviewWave || overviewWave.total !== total || overviewWave.delay !== audioDelay()) {
      const wave = document.createElement("canvas");
      wave.width = Math.round(width * ratio); wave.height = Math.round(height * ratio);
      const w = wave.getContext("2d"); w.scale(ratio, ratio); w.fillStyle = "rgba(255,255,255,.16)";
      const binsPerPx = peaks.rate / scale;
      for (let x = 0; x < width; x++) {
        const shift = audioDelay() * peaks.rate, b0 = Math.max(0, Math.floor(x * binsPerPx - shift)), b1 = Math.min(peaks.max.length, Math.floor((x + 1) * binsPerPx - shift));
        let peak = 0;
        for (let b = b0; b < b1; b += Math.max(1, Math.floor((b1 - b0) / 32))) peak = Math.max(peak, peaks.max[b], -peaks.min[b]);
        const bar = peak * height * 0.9;
        w.fillRect(x, (height - bar) / 2, 1, bar);
      }
      overviewWave = { canvas: wave, total, delay: audioDelay() };
    }
    octx.drawImage(overviewWave.canvas, 0, 0, width, height);
  }
  const lane = (height - 6) / rows.length;
  for (const note of chart.notes) {
    const r = rowIndex(note);
    if (r < 0) continue;
    const start = startSeconds(note);
    octx.fillStyle = hexA(rows[r].color, selection.has(note.id) ? 1 : 0.8);
    octx.fillRect(start * scale, 3 + r * lane, Math.max(1, (endSeconds(note) - start) * scale), Math.max(1, lane - 0.5));
  }
  const vx = viewStart * scale, vw = Math.max(4, viewWidth / pps * scale);
  octx.fillStyle = "rgba(255,255,255,.1)"; octx.fillRect(vx, 0, vw, height);
  octx.strokeStyle = "rgba(255,255,255,.75)"; octx.lineWidth = 1; octx.strokeRect(vx + 0.5, 0.5, vw - 1, height - 1);
  octx.fillStyle = recording ? "#ff4d6d" : "#ffffff";
  octx.fillRect(Math.round(currentTime() * scale), 0, 1.5, height);
}

/* ---------- Abspielen, Hitsounds, Folgen ---------- */

// Song läuft über WebAudio: <audio> → Song-Pegel (gespeichert) → Editor-Lautstärke → Lautsprecher.
// So geht auch Verstärkung über 100 %, und man hört den Pegel genau so wie später im Spiel.
function ensureAudioContext() {
  const AudioContextType = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextType) return null;
  audioContext = audioContext || new AudioContextType();
  if (!songLevelNode) {
    songLevelNode = audioContext.createGain(); songVolumeNode = audioContext.createGain(); clickVolumeNode = audioContext.createGain();
    songLevelNode.connect(songVolumeNode).connect(audioContext.destination);
    clickVolumeNode.connect(audioContext.destination);
    try { audioContext.createMediaElementSource(audio).connect(songLevelNode); } catch { /* dann läuft der Song ohne Pegel direkt */ }
    applyVolumes();
  }
  if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
  return audioContext;
}
const dbToGain = db => Math.pow(10, db / 20);
function applyVolumes(previewDb = chart?.gainDb || 0) {
  if (!songLevelNode) return;
  songLevelNode.gain.value = dbToGain(previewDb);
  songVolumeNode.gain.value = editorVolume.song ** 2;          // quadratisch wie im Spiel: 50 % klingt etwa halb so laut
  clickVolumeNode.gain.value = editorVolume.click ** 2;
}
function blip(freq, gain = 0.16, duration = 0.05) {
  const ac = audioContext;
  if (!ac || ac.state !== "running" || !clickVolumeNode) return;
  const osc = ac.createOscillator(), env = ac.createGain();
  osc.type = "triangle"; osc.frequency.value = freq;
  env.gain.setValueAtTime(gain * 2, ac.currentTime);
  env.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
  osc.connect(env).connect(clickVolumeNode);
  osc.start(); osc.stop(ac.currentTime + duration + 0.02);
}
function playSounds() {
  if (livePreview) return;
  const now = songNow(), prev = lastAudioTime;
  lastAudioTime = now;
  if (now < prev || now - prev > 0.3) { lastBeat = -1; return; }
  if (hitsounds) {
    for (const note of chart.notes) {
      if (laneOfKey(note.key).kind !== "play") continue;
      const start = startSeconds(note);
      if (start > prev && start <= now) blip(HIT_FREQ[note.key] || 900);
    }
  }
  if (metronome) {
    const beat = Math.floor(tickAtSeconds(now, chart) / chart.division);
    if (lastBeat >= 0 && beat !== lastBeat) blip(beat % 4 === 0 ? 1700 : 1150, 0.1, 0.03);
    lastBeat = beat;
  }
}
function followPlayhead() {
  const x = xOf(currentTime());
  if (follow && !dragging && !pan && !overviewDrag && lastPlayheadX <= viewWidth * 0.85 && x > viewWidth * 0.85 && x < viewWidth + 80) {
    viewStart = currentTime() - viewWidth * 0.12 / pps; clampView();
  }
  lastPlayheadX = xOf(currentTime());
}
function ensureVisible(seconds) {
  const x = xOf(seconds);
  if (x < 0 || x > viewWidth * 0.9) { viewStart = seconds - viewWidth * 0.12 / pps; clampView(); }
  lastPlayheadX = xOf(seconds);
}
async function togglePlay() {
  if (!audio.src) { setStatus("Zuerst einen Song laden", true); return; }
  ensureAudioContext();
  if (livePreview) {
    if (!previewClock) { scheduleLivePreview(0); return; }
    const time = currentPreviewTime();
    if (previewClock.state === "play") {
      sendPreviewTransport("pause"); setPreviewClock(time, "pause");
    } else if (previewClock.state === "over" || previewClock.state === "menu") {
      livePreviewStartTime = 0; sendPreviewTransport("restart"); setPreviewClock(0, "play");
    } else {
      sendPreviewTransport("resume"); setPreviewClock(time, "play");
    }
    return;
  }
  if (audio.paused) {
    ensureVisible(songNow());
    try { await audio.play(); } catch { setStatus("Song konnte nicht gestartet werden", true); }
  } else audio.pause();
}
function seek(time) {
  if (!audio.duration) return;
  time = clamp(time, 0, songDuration());
  audio.currentTime = songToAudio(time); lastAudioTime = time; lastBeat = -1;
  if (livePreview) {
    const playing = !!previewClock?.playing;
    livePreviewStartTime = time;
    setPreviewClock(time, playing ? "play" : "pause");
    sendPreviewTransport("seek", time, playing);
  }
  ensureVisible(time); requestDraw();
}
function stopPlayback() {
  if (livePreview) {
    livePreviewStartTime = 0; sendPreviewTransport("stop"); setPreviewClock(0, "pause");
  } else { audio.pause(); audio.currentTime = 0; }
  viewStart = 0; clampView(); lastPlayheadX = 0; requestDraw();
}

/* ---------- Bearbeiten ---------- */

function snapshot() { return JSON.stringify({ notes: chart.notes, tempos: chart.tempos, bpm: chart.bpm, gainDb: chart.gainDb || 0, audioDelay: chart.audioDelay || 0 }); }
// MIDI der aktuellen Map inkl. Song-Pegel (js/midi.js, withGain)
function chartMidi() { return withAudioDelay(withGain(exportChart(chart), chart.gainDb || 0), chart.audioDelay || 0); }
function remember() {
  undoStack.push(snapshot());
  if (undoStack.length > 200) undoStack.shift();
  redoStack = [];
  updateActions();
}
function restore(json) {
  const previous = JSON.parse(json);
  chart.notes = previous.notes; chart.tempos = previous.tempos; chart.bpm = previous.bpm; chart.gainDb = previous.gainDb || 0; chart.audioDelay = previous.audioDelay || 0; overviewWave = null;
  applyVolumes(); updateVolumePanel();
  selection = new Set([...selection].filter(id => chart.notes.some(note => note.id === id)));
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot()); restore(undoStack.pop()); changed("Rückgängig gemacht");
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot()); restore(redoStack.pop()); changed("Wiederholt");
}
function changed(message = "Nicht exportierte Änderungen") {
  dirty = true;
  setStatus(message);
  refreshRows(); updateHeader(); updateInspector(); updateActions(); updateSyncPanel(); validateSoon(); requestDraw();
  syncLivePreview(); scheduleLivePreview();
}
function defaultLength(key) {
  return laneOfKey(key).kind === "section" ? chart.division * 4 : Math.max(1, Math.round(chart.division / 4));
}
function newNote(key, tick) {
  const note = { id: nextId++, key, channel: 0, on: tick, off: tick + defaultLength(key), velocity: 100 };
  chart.notes.push(note);
  return note;
}
function removeSelected(message) {
  const count = selection.size;
  if (!count) return;
  remember();
  chart.notes = chart.notes.filter(note => !selection.has(note.id));
  selection = new Set();
  changed(message || (count === 1 ? "Note gelöscht" : count + " Noten gelöscht"));
}
function selectAll() { selection = new Set(chart.notes.map(note => note.id)); setStatus(selection.size + " Noten ausgewählt"); updateSelectionUI(); }
function copySelection() {
  const list = selectedNotes();
  if (!list.length) { setStatus("Nichts ausgewählt"); return false; }
  const min = Math.min(...list.map(note => note.on));
  clipboard = list.map(note => ({ key: note.key, channel: note.channel, velocity: note.velocity, on: note.on - min, off: note.off - min }));
  setStatus(list.length + (list.length === 1 ? " Note" : " Noten") + " kopiert – Ctrl+V fügt am Playhead ein");
  return true;
}
function insertNotes(items, base) {
  remember();
  selection = new Set();
  for (const item of items) {
    const note = { id: nextId++, key: item.key, channel: item.channel || 0, velocity: item.velocity ?? 100, on: base + item.on, off: base + item.off };
    chart.notes.push(note); selection.add(note.id);
  }
}
function paste() {
  if (!clipboard?.length) { setStatus("Zwischenablage ist leer"); return; }
  const time = currentTime(), base = snapTick(tickAtSeconds(time, chart));
  insertNotes(clipboard, base);
  ensureVisible(time);
  changed(clipboard.length + " eingefügt bei " + posLabel(secondsAtTick(base, chart)));
}
function duplicate() {
  const list = selectedNotes();
  if (!list.length) return;
  const min = Math.min(...list.map(note => note.on)), max = Math.max(...list.map(note => note.off));
  const span = Math.max(1, Math.ceil((max - min) / chart.division)) * chart.division;
  insertNotes(list.map(note => ({ key: note.key, channel: note.channel, velocity: note.velocity, on: note.on - min, off: note.off - min })), min + span);
  changed(list.length + (list.length === 1 ? " Note" : " Noten") + " dupliziert");
}
function nudge(direction, mode) {
  const list = selectedNotes();
  if (!list.length) return;
  const step = mode === "bar" ? chart.division * 4 : mode === "tick" ? 1 : gridTick();
  let delta = direction * step;
  const minOn = Math.min(...list.map(note => note.on));
  if (minOn + delta < 0) delta = -minOn;
  if (!delta) return;
  remember();
  for (const note of list) { note.on += delta; note.off += delta; }
  changed("Verschoben");
}
function moveRows(direction) {
  const list = selectedNotes();
  if (!list.length) return;
  const ok = list.every(note => { const r = rowIndex(note); return rows[r]?.kind === "play" && rows[r + direction]?.kind === "play"; });
  if (!ok) { setStatus("Nur Spielnoten können die Spur wechseln"); return; }
  remember();
  for (const note of list) {
    const r = rowIndex(note), src = rows[r], dst = rows[r + direction];
    note.key = dst.keys[src.keys.indexOf(note.key)] ?? dst.keys[0];
  }
  changed("Spur gewechselt");
}
function confirmDiscard() {
  return !(dirty && chart.notes.length) || confirm("Die Beatmap hat nicht exportierte Änderungen. Trotzdem verwerfen?");
}
function blankChart(name) {
  return { division: 96, bpm: 120, tempos: [{ tick: 0, us: 500000 }], notes: [], duration: 0, name, gainDb: 0, audioDelay: 0 };
}
function newMap() {
  if (!confirmDiscard()) return;
  chart = blankChart(audioFileName ? audioFileName.replace(/\.[^.]+$/, "") : "Neue Beatmap");
  selection = new Set(); undoStack = []; redoStack = []; gameSongId = null;
  changed("Neue Beatmap erstellt"); dirty = false; updateHeader();
}
function updateBpm() {
  const bpm = clamp(Math.round((Number($("bpm").value) || 120) * 100) / 100, 30, 300);
  $("bpm").value = String(bpm);
  if (bpm === chart.bpm) return;
  remember();
  const initial = chart.tempos.find(tempo => tempo.tick === 0);
  if (initial) initial.us = Math.round(60e6 / bpm);
  else chart.tempos.push({ tick: 0, us: Math.round(60e6 / bpm) });
  chart.tempos.sort((a, b) => a.tick - b.tick);
  chart.bpm = bpm;
  changed("BPM auf " + bpm + " gesetzt");
}

/* ---------- Live einspielen ---------- */

function recordDown(code) {
  const time = currentTime();
  const inDual = chart.notes.some(note => note.key === 71 && startSeconds(note) <= time + 0.001 && endSeconds(note) > time);
  const key = REC_KEYS[code][inDual ? 1 : 0];
  remember();
  const note = newNote(key, snapTick(tickAtSeconds(time, chart)));
  recHeld.set(code, note.id);
  changed("REC: " + labelFor(key) + " bei " + posLabel(time));
}
function recordUp(code) {
  const id = recHeld.get(code);
  if (id === undefined) return;
  recHeld.delete(code);
  const note = noteById(id);
  if (!note || !HOLDABLE.has(note.key)) return;
  const endTick = snapTick(tickAtSeconds(currentTime(), chart));
  if (endTick - note.on > chart.division) { note.off = endTick; changed("REC: Halte-Note " + labelFor(note.key)); }
}
function toggleRec() {
  if (!recording && livePreview) { setStatus("REC funktioniert nicht während der Live-Vorschau", true); return; }
  recording = !recording;
  updateActions(); requestDraw();
  setStatus(recording ? "REC an: Song abspielen und F / J / X / D / K im Takt drücken" : "REC aus");
}

/* ---------- Maus auf der Timeline ---------- */

function pointerPos(e) { const rect = canvas.getBoundingClientRect(); return { x: e.clientX - rect.left, y: e.clientY - rect.top }; }
function rowAt(y) {
  if (y < HEADER) return -1;
  const r = Math.floor((y - HEADER) / rowHeight);
  return r < rows.length ? r : -1;
}
function hitNote(x, y) {
  const r = rowAt(y);
  if (r < 0) return null;
  let best = null;
  for (let i = chart.notes.length - 1; i >= 0; i--) {
    const note = chart.notes[i];
    if (rowIndex(note) !== r) continue;
    const rect = noteRect(note);
    if (x < rect.x - 3 || x > rect.x + rect.w + 3) continue;
    const hit = { note, rect, edge: rect.realW >= 18 && x >= rect.x + rect.w - 7 };
    if (selection.has(note.id)) return hit;
    best = best || hit;
  }
  return best;
}
function updateHoverInfo(point, hit) {
  if (!point) { $("hoverInfo").textContent = ""; return; }
  const seconds = Math.max(0, secAt(point.x));
  let text = posLabel(seconds) + " · " + fmtTime(seconds);
  if (point.y < HEADER) text = (audio.duration ? "Klicken = Playhead setzen · " : "") + text;
  else if (hit) text += " · " + displayLabel(hit.note) + (hit.edge ? " · Länge ziehen" : "");
  else if (rowAt(point.y) >= 0) text += " · " + rows[rowAt(point.y)].label;
  $("hoverInfo").textContent = text;
}
function cursorFor(point, hit) {
  if (point.y < HEADER) return audio.duration ? "col-resize" : "default";
  if (hit) return hit.edge ? "ew-resize" : "grab";
  return tool === "draw" && rowAt(point.y) >= 0 && rows[rowAt(point.y)].kind !== "other" ? "crosshair" : "default";
}
function startScrub(e, point) {
  if (!audio.duration) { setStatus("Zuerst einen Song laden", true); return; }
  const startTime = clamp(secAt(point.x), 0, songDuration());
  const wasPlaying = isPlaying();
  scrubbing = { pointerId: e.pointerId, startX: e.clientX, startTime, targetTime: startTime, precision: e.shiftKey, wasPlaying };
  if (wasPlaying) {
    if (livePreview) { setPreviewClock(currentPreviewTime(), "pause"); sendPreviewTransport("pause"); }
    else audio.pause();
  }
  canvas.setPointerCapture(e.pointerId);
  moveScrub(e);
}
function moveScrub(e) {
  const point = pointerPos(e);
  const time = scrubbing.precision ? scrubbing.startTime + (e.clientX - scrubbing.startX) / pps * 0.1 : secAt(point.x);
  scrubbing.targetTime = clamp(time, 0, songDuration());
  if (scrubbing.precision) {                                   // Fein-Scrubbing: Playhead bleibt im Bild
    const x = xOf(scrubbing.targetTime);
    if (x < EDGE || x > viewWidth - EDGE) { viewStart = scrubbing.targetTime - (x < EDGE ? EDGE : viewWidth - EDGE) / pps; clampView(); }
  }
  requestDraw();
}

/* Auto-Scroll am Rand (wie in Premiere/Audition): Beim Ziehen von Playhead, Noten oder Auswahlrahmen
   scrollt die Timeline, sobald die Maus nahe am Rand oder darüber hinaus ist – je weiter, desto schneller. */
const EDGE = 56;
let edgeRaf = 0, edgeTime = 0, lastDrag = null;
function rememberDrag(e) {
  lastDrag = { clientX: e.clientX, clientY: e.clientY, altKey: e.altKey, shiftKey: e.shiftKey, pointerId: e.pointerId };
  if (!edgeRaf) { edgeTime = performance.now(); edgeRaf = requestAnimationFrame(edgeTick); }
}
function edgeTick(now) {
  edgeRaf = 0;
  const id = lastDrag?.pointerId;
  const active = scrubbing ? !scrubbing.precision && scrubbing.pointerId === id : dragging?.pointerId === id && dragging.moved;
  if (!active) return;
  const point = pointerPos(lastDrag);
  const distance = point.x < EDGE ? point.x - EDGE : point.x > viewWidth - EDGE ? point.x - (viewWidth - EDGE) : 0;
  const dt = Math.min(0.05, Math.max(0, (now - edgeTime) / 1000));
  edgeTime = now;
  if (!distance) return;
  const before = viewStart;
  // Pixel pro Sekunde: sanft am Rand, schneller ausserhalb (quadratisch, max. 2400 px/s)
  const speed = Math.min(2400, (Math.abs(distance) / EDGE) ** 2 * 600);
  const step = Math.sign(distance) * speed * dt / pps;
  viewStart += step;
  clampView();
  if (step && viewStart === before) return;                    // Anfang oder Ende erreicht
  if (scrubbing) moveScrub(lastDrag); else dragMove(lastDrag, point);
  requestDraw();
  edgeRaf = requestAnimationFrame(edgeTick);
}
function endScrub() {
  const { targetTime, wasPlaying } = scrubbing;
  scrubbing = null;
  audio.currentTime = songToAudio(targetTime); lastAudioTime = targetTime; lastPlayheadX = xOf(targetTime);
  if (livePreview) {
    livePreviewStartTime = targetTime;
    setPreviewClock(targetTime, wasPlaying ? "play" : "pause");
    sendPreviewTransport("seek", targetTime, wasPlaying);
  } else if (wasPlaying) audio.play().catch(() => setStatus("Song konnte nicht fortgesetzt werden", true));
  requestDraw();
}
function startPan(e) {
  e.preventDefault();
  if (e.button === 0) spacePanned = true;
  pan = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, viewStart, button: e.button, moved: false };
  canvas.setPointerCapture(e.pointerId);
  canvas.style.cursor = "grabbing";
}
function movePan(e) {
  if (Math.abs(e.clientX - pan.x) > 3 || Math.abs(e.clientY - pan.y) > 3) pan.moved = true;
  viewStart = pan.viewStart - (e.clientX - pan.x) / pps;
  clampView(); requestDraw();
}
function endPan(e) {
  const done = pan;
  pan = null;
  canvas.style.cursor = "";
  if (done.moved || done.button !== 2) return;
  const point = pointerPos(e), hit = hitNote(point.x, point.y);
  if (!hit) return;
  if (!selection.has(hit.note.id)) selection = new Set([hit.note.id]);
  removeSelected();
}
function onPointerDown(e) {
  if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
  const point = pointerPos(e);
  if (e.button === 1 || e.button === 2 || e.button === 0 && spaceDown) { startPan(e); return; }
  if (e.button !== 0) return;
  if (point.y < HEADER) { startScrub(e, point); return; }
  const hit = hitNote(point.x, point.y), additive = e.shiftKey || e.ctrlKey || e.metaKey;
  if (hit) {
    const note = hit.note;
    if (additive) {
      if (selection.has(note.id)) { selection.delete(note.id); updateSelectionUI(); return; }
      selection.add(note.id);
    } else if (!selection.has(note.id)) selection = new Set([note.id]);
    if (hit.edge) {
      dragging = { mode: "resize", id: note.id, pointerId: e.pointerId, startX: point.x, startY: point.y, saved: false, moved: false };
    } else {
      const orig = new Map(selectedNotes().map(n => [n.id, { on: n.on, off: n.off, key: n.key, row: rowIndex(n) }]));
      dragging = { mode: "move", pointerId: e.pointerId, startX: point.x, startY: point.y, startSec: secAt(point.x), anchorOn: note.on, startRow: rowIndex(note),
        orig, saved: false, moved: false, clickedId: note.id, additive, lastDelta: 0, lastRow: 0 };
    }
    canvas.setPointerCapture(e.pointerId);
    updateSelectionUI();
    return;
  }
  const r = rowAt(point.y);
  if (r < 0) return;
  if (tool === "draw" && !additive && rows[r].kind !== "other") {
    const key = variants[rows[r].id];
    const tick = snapTick(tickAtSeconds(Math.max(0, secAt(point.x)), chart), e.altKey);
    remember();
    const note = newNote(key, tick);
    selection = new Set([note.id]);
    dragging = { mode: "resize", id: note.id, pointerId: e.pointerId, startX: point.x, startY: point.y, saved: true, moved: false, created: true };
    canvas.setPointerCapture(e.pointerId);
    changed(labelFor(key) + " gesetzt bei " + posLabel(secondsAtTick(tick, chart)));
    return;
  }
  dragging = { mode: "box", pointerId: e.pointerId, t0: secAt(point.x), x0: point.x, y0: point.y, x1: point.x, y1: point.y, startX: point.x, startY: point.y,
    base: additive ? new Set(selection) : new Set(), moved: false };
  if (!additive) selection = new Set();
  canvas.setPointerCapture(e.pointerId);
  updateSelectionUI();
}
function dragMove(e, point) {
  const d = dragging;
  if (Math.abs(point.x - d.startX) > 3 || Math.abs(point.y - d.startY) > 3) d.moved = true;
  if (!d.moved) return;
  if (d.mode === "box") {
    d.x0 = xOf(d.t0); d.x1 = point.x; d.y1 = point.y;            // Startpunkt hängt an der Songzeit, scrollt also mit
    const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
    selection = new Set(d.base);
    for (const note of chart.notes) {
      const rect = noteRect(note);
      if (rect && rect.x < x1 && rect.x + rect.w > x0 && rect.y < y1 && rect.y + rect.h > y0) selection.add(note.id);
    }
    updateSelectionUI();
    return;
  }
  if (d.mode === "resize") {
    const note = noteById(d.id);
    if (!note) return;
    const tick = snapTick(tickAtSeconds(Math.max(0, secAt(point.x)), chart), e.altKey);
    const off = Math.max(note.on + (e.altKey ? 1 : gridTick()), tick);
    if (off === note.off) return;
    if (!d.saved) { remember(); d.saved = true; }
    note.off = off;
    updateInspector(); requestDraw();
    return;
  }
  const anchorSeconds = secondsAtTick(d.anchorOn, chart) + (secAt(point.x) - d.startSec);   // zeitbasiert, damit Auto-Scroll mitzieht
  let delta = snapTick(tickAtSeconds(Math.max(0, anchorSeconds), chart), e.altKey) - d.anchorOn;
  const origins = [...d.orig.values()];
  delta = Math.max(delta, -Math.min(...origins.map(o => o.on)));
  const targetRow = rowAt(clamp(point.y, HEADER, HEADER + rows.length * rowHeight - 1));
  let rowDelta = targetRow - d.startRow;
  if (rowDelta && !origins.every(o => rows[o.row]?.kind === "play" && rows[o.row + rowDelta]?.kind === "play")) rowDelta = 0;
  if (delta === d.lastDelta && rowDelta === d.lastRow) return;
  d.lastDelta = delta; d.lastRow = rowDelta;
  if (!d.saved) { remember(); d.saved = true; }
  for (const [id, o] of d.orig) {
    const note = noteById(id);
    if (!note) continue;
    note.on = o.on + delta; note.off = o.off + delta;
    if (rowDelta) {
      const src = rows[o.row], dst = rows[o.row + rowDelta];
      note.key = dst.keys[src.keys.indexOf(o.key)] ?? dst.keys[0];
    } else note.key = o.key;
  }
  canvas.style.cursor = "grabbing";
  updateInspector(); requestDraw();
}
function onPointerMove(e) {
  const point = pointerPos(e);
  if (pan && e.pointerId === pan.pointerId) { movePan(e); return; }
  if (scrubbing && e.pointerId === scrubbing.pointerId) { moveScrub(e); rememberDrag(e); return; }
  if (dragging && e.pointerId === dragging.pointerId) { dragMove(e, point); rememberDrag(e); return; }
  hoverPoint = point;
  const hit = hitNote(point.x, point.y);
  hoverId = hit ? hit.note.id : null;
  canvas.style.cursor = cursorFor(point, hit);
  updateHoverInfo(point, hit);
  requestDraw();
}
function onPointerUp(e) {
  if (pan && e.pointerId === pan.pointerId) { endPan(e); return; }
  if (scrubbing && e.pointerId === scrubbing.pointerId) { endScrub(); return; }
  const d = dragging;
  if (!d || e.pointerId !== d.pointerId) return;
  dragging = null;
  canvas.style.cursor = "";
  if (d.mode === "move" && !d.moved && !d.additive) { selection = new Set([d.clickedId]); updateSelectionUI(); }
  if (d.saved) changed(d.created ? $("status").textContent : d.mode === "resize" ? "Länge geändert" : "Verschoben");
  else requestDraw();
}
function onWheel(e) {
  e.preventDefault();
  const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? viewWidth : 1;
  if (e.ctrlKey || e.altKey || e.metaKey) {
    const point = pointerPos(e);
    setZoom(pps * Math.exp(-e.deltaY * unit * 0.0018), clamp(point.x, 0, viewWidth));
    return;
  }
  const delta = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
  viewStart += delta / pps;
  clampView(); requestDraw();
}
function setZoom(value, anchorX = viewWidth / 2) {
  const next = clamp(value, 6, 900);
  if (next === pps) return;
  const anchor = secAt(anchorX);
  pps = next;
  viewStart = anchor - anchorX / pps;
  clampView(); requestDraw();
}
function zoomFit() { pps = clamp((viewWidth - 30) / songEnd(), 6, 900); viewStart = -24 / pps; clampView(); requestDraw(); }
function overviewSeek(e) {
  const rect = overview.getBoundingClientRect();
  const seconds = clamp((e.clientX - rect.left) / overviewWidth, 0, 1) * songEnd();
  viewStart = seconds - viewWidth / pps / 2;
  clampView(); requestDraw();
}

/* ---------- Dateien ---------- */

// Export: Mit geladenem Song steckt das Audio in der .mid (js/midi.js, embedAudio) – eine Datei statt zwei.
function downloadMidi(midiOnly = false) {
  if (!chart.notes.length) { setStatus("Die Beatmap ist noch leer", true); return; }
  try {
    const withSong = !midiOnly && !!audioBytes;
    const midi = withSong ? embedAudio(chartMidi(), audioBytes, audioType, audioFileName) : chartMidi();
    const url = URL.createObjectURL(new Blob([midi], { type: withSong ? MAP_TYPE : "audio/midi" }));
    const link = document.createElement("a");
    const base = (chart.name || audioFileName || "beatmap").replace(/\.[^.]+$/, "").replace(/[<>:"/\\|?*]+/g, "_");
    link.href = url; link.download = base + (withSong ? MAP_EXT : ".mid"); link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    dirty = false; updateHeader();
    setStatus((withSong ? "Exportiert (Map + Song in einer Datei): " : "Nur MIDI exportiert: ") + link.download);
  } catch (error) { setStatus(String(error.message || error), true); }
}
// Direkt in «Eigene Songs» des Spiels speichern (gleiche IndexedDB wie js/eigenesongs.js) – ganz ohne Datei.
function songDb() {
  return new Promise((ok, fail) => {
    const request = indexedDB.open("resonance", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("songs", { keyPath: "id", autoIncrement: true });
    request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error);
  });
}
async function saveToGame() {
  if (!chart.notes.length) { setStatus("Die Beatmap ist noch leer", true); return; }
  if (!audioBytes) { setStatus("Zuerst den Song laden – er wird mitgespeichert", true); return; }
  try {
    const midi = chartMidi();
    const song = {
      name: (chart.name || audioFileName).replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().toUpperCase().slice(0, 22),
      midi, audio: new Blob([audioBytes], { type: audioType }), bpm: Math.round(chart.bpm),
      notes: midiLevel(midi).notes.length, added: Date.now()
    };
    if (gameSongId !== null) song.id = gameSongId;
    const db = await songDb();
    gameSongId = await new Promise((ok, fail) => {
      const tx = db.transaction("songs", "readwrite"), request = tx.objectStore("songs").put(song);
      tx.oncomplete = () => ok(request.result); tx.onerror = () => fail(tx.error);
    });
    db.close();
    dirty = false; updateHeader();
    setStatus("In «Eigene Songs» gespeichert: " + song.name + " – im Spiel unter Hauptmenü → Eigene Songs");
  } catch (error) { setStatus("Speichern im Spiel fehlgeschlagen: " + String(error.message || error), true); }
}
async function loadMidi(file) {
  if (!confirmDiscard()) return;
  try {
    const buffer = await file.arrayBuffer(), inside = readEmbeddedAudio(buffer);
    const data = readChart(inside ? inside.midi : buffer);
    gameSongId = null;
    data.name = file.name.replace(/\.[^.]+$/, "");
    data.notes = data.notes.map(note => ({ ...note, id: nextId++ }));
    data.gainDb = readGain(buffer); data.audioDelay = readAudioDelay(buffer);
    chart = data; selection = new Set(); undoStack = []; redoStack = [];
    viewStart = 0; dirty = false;
    applyVolumes(); updateVolumePanel();
    refreshRows(); updateHeader(); updateInspector(); updateActions(); validate(); clampView(); requestDraw();
    if (inside) {
      const name = inside.name || file.name.replace(/\.(midi?|resonance)$/i, ".ogg");
      await loadAudio(new File([inside.audio], name, { type: inside.type }));
      setStatus(file.name + " geladen – Song war in der Datei enthalten");
    } else setStatus(file.name + " geladen" + (audio.src ? "" : " – jetzt noch den Song laden"));
    syncLivePreview(); scheduleLivePreview();
  } catch (error) { setStatus("MIDI konnte nicht geladen werden: " + String(error.message || error), true); }
}
function makePeaks(buffer) {
  const samples = buffer.getChannelData(0), bins = Math.ceil(samples.length / 512);
  const min = new Float32Array(bins), max = new Float32Array(bins);
  for (let bin = 0; bin < bins; bin++) {
    let lo = 1, hi = -1;
    const end = Math.min(samples.length, (bin + 1) * 512);
    for (let i = bin * 512; i < end; i++) { const s = samples[i]; if (s < lo) lo = s; if (s > hi) hi = s; }
    min[bin] = lo; max[bin] = hi;
  }
  return { min, max, rate: buffer.sampleRate / 512 };
}
async function loadAudio(file) {
  try {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    previewAudioRevision++; previewAudioSentRevision = -1;
    peaks = null; overviewWave = null; songLoudness = null; decodedAudio = null;
    audioFileName = file.name; audioType = file.type || "audio/ogg"; audioUrl = URL.createObjectURL(file);
    audio.src = audioUrl; audio.playbackRate = Number($("rate").value); audio.load();
    if (!chart.notes.length && !dirty) chart.name = file.name.replace(/\.[^.]+$/, "");
    updateHeader(); updateActions(); requestDraw();
    setStatus(file.name + " wird geladen …");
    audioBytes = await file.arrayBuffer();
    const context = ensureAudioContext();
    if (!context) throw new Error("Web Audio wird in diesem Browser nicht unterstützt");
    const decoded = await context.decodeAudioData(audioBytes.slice(0));
    peaks = makePeaks(decoded);
    songLoudness = measureLoudness(decoded); decodedAudio = decoded;
    updateActions(); validate(); requestDraw(); updateVolumePanel();
    const off = TARGET_LOUDNESS - songLoudness.loudness - (chart.gainDb || 0);
    setStatus(file.name + " geladen" + (Math.abs(off) >= 2
      ? " – " + comma(Math.abs(off), 1) + " dB " + (off > 0 ? "leiser" : "lauter") + " als die Story-Songs: im Lautstärke-Menü normalisieren"
      : chart.notes.length ? "" : " – klicke in eine Spur, um Noten zu setzen"));
    updateSyncPanel();
    if (!chart.notes.length) await autoSync({ quiet: true });       // leere Map: Raster gleich passend zum Song
    syncLivePreview(); scheduleLivePreview();
  } catch (error) { setStatus("Audio konnte nicht geladen werden: " + String(error.message || error), true); }
}
function openFile(file) {
  if (isMapFile(file)) loadMidi(file);                         // .resonance oder .mid
  else if (file.type.startsWith("audio/") || /\.(ogg|oga|wav|mp3|flac|m4a|aac|opus|webm)$/i.test(file.name)) loadAudio(file);
  else setStatus("Unbekannter Dateityp: " + file.name, true);
}

/* ---------- Spielvorschau ---------- */

function exportTest(autoPlay = false) {
  if (!chart.notes.length || !audioBytes || !frameReady) return;
  try {
    const midi = chartMidi(), requestId = ++previewRequestId;
    const hasClock = autoPlay && livePreview && !!previewClock;
    const startOffset = autoPlay ? (hasClock ? currentPreviewTime() : livePreviewStartTime) : 0;
    const immediate = autoPlay && (hasClock || startOffset > 0);
    const message = {
      type: "resonance-editor-preview", midi, name: chart.name, autoPlay, requestId,
      audioVersion: previewAudioRevision, startOffset, immediate,
      paused: hasClock && !previewClock.playing
    };
    const transfers = [midi];
    let sentAudio = false;
    if (previewAudioSentRevision !== previewAudioRevision) {
      message.audio = audioBytes.slice(0);
      transfers.push(message.audio);
      sentAudio = true;
    }
    frame.contentWindow.postMessage(message, location.origin, transfers);
    if (sentAudio) previewAudioSentRevision = previewAudioRevision;
    $("previewStatus").textContent = "Beatmap wird im Spiel geladen …";
  } catch (error) { $("previewStatus").textContent = String(error.message || error); }
}
function scheduleLivePreview(delay = 350) {
  clearTimeout(livePreviewTimer);
  livePreviewTimer = null;
  if (!livePreview || $("previewPanel").hidden || !frameReady || !chart.notes.length || !audioBytes) return;
  livePreviewTimer = setTimeout(() => { livePreviewTimer = null; exportTest(true); }, delay);
}
function setPreviewClock(time, state) {
  previewClock = { time: Number.isFinite(time) ? time : 0, playing: state === "play", state, receivedAt: performance.now() };
  requestDraw();
}
function sendPreviewTransport(action, time, playing) {
  if (!frameReady || $("previewPanel").hidden) return;
  frame.contentWindow.postMessage({ type: "resonance-editor-transport", action, time, playing }, location.origin);
}
function setLivePreview(open, resumeAudio = true) {
  if (livePreview === open) return;
  if (open) {
    if (recording) { recording = false; setStatus("REC aus – Live-Vorschau aktiv"); }
    livePreview = true;
    livePreviewStartTime = songNow();
    previewClock = null;
    audio.pause();
    $("previewStatus").textContent = "Live-Vorschau wird gestartet …";
    updateActions();
    scheduleLivePreview(0);
    return;
  }
  const wasPlaying = !!previewClock?.playing, time = previewClock ? currentPreviewTime() : songNow();
  sendPreviewTransport("pause");
  clearTimeout(livePreviewTimer);
  livePreviewTimer = null;
  livePreview = false;
  previewClock = null;
  audio.currentTime = Math.min(audio.duration || 0, songToAudio(time));
  updateActions();
  if (wasPlaying && resumeAudio) audio.play().catch(() => setStatus("Song konnte nicht fortgesetzt werden", true));
  requestDraw();
  $("previewStatus").textContent = "Live-Vorschau pausiert";
}
// Vorschau offen = Live: Das Spiel hängt an der Timeline, sobald es Noten und einen Song gibt.
function syncLivePreview() {
  const want = !$("previewPanel").hidden && chart.notes.length > 0 && !!audioBytes;
  if (want !== livePreview) setLivePreview(want);
}
function setPreview(open) {
  if (!open && livePreview) setLivePreview(false);
  $("previewPanel").hidden = !open;
  grid.classList.toggle("preview-open", open);
  $("togglePreview").setAttribute("aria-expanded", String(open));
  $("togglePreview").setAttribute("aria-pressed", String(open));
  if (open && frame.getAttribute("src") !== frame.dataset.src) {
    frameReady = false; previewAudioSentRevision = -1; previewRequestId++;
    frame.setAttribute("src", frame.dataset.src);
    $("previewStatus").textContent = "Lade die Vorschau …";
  } else if (!open && frame.getAttribute("src") !== "about:blank") {
    frameReady = false; previewAudioSentRevision = -1; previewRequestId++;
    frame.setAttribute("src", "about:blank");
  }
  if (open && !(chart.notes.length && audioBytes)) $("previewStatus").textContent = "Startet, sobald Song und Noten da sind.";
  syncLivePreview();
  updateActions();
}

/* ---------- Ereignisse ---------- */

const on = (id, type, handler) => $(id).addEventListener(type, handler);
on("openMidi", "click", () => $("midiFile").click());
on("emptyMidi", "click", () => $("midiFile").click());
on("openAudio", "click", () => $("audioFile").click());
on("emptyAudio", "click", () => $("audioFile").click());
on("newMap", "click", newMap);
on("midiFile", "change", e => { const file = e.target.files[0]; if (file) loadMidi(file); e.target.value = ""; });
on("audioFile", "change", e => { const file = e.target.files[0]; if (file) loadAudio(file); e.target.value = ""; });
on("exportMidi", "click", e => downloadMidi(e.shiftKey));
on("saveGame", "click", saveToGame);
on("playPause", "click", togglePlay);
on("stop", "click", stopPlayback);
on("undo", "click", undo);
on("redo", "click", redo);
on("deleteNote", "click", () => removeSelected());
on("toolDraw", "click", () => { tool = "draw"; updateActions(); });
on("toolSelect", "click", () => { tool = "select"; updateActions(); });
on("recToggle", "click", toggleRec);
on("hitToggle", "click", () => { hitsounds = !hitsounds; ensureAudioContext(); updateActions(); });
on("metroToggle", "click", () => { metronome = !metronome; ensureAudioContext(); updateActions(); });
on("followToggle", "click", () => { follow = !follow; updateActions(); });
on("showShortcuts", "click", () => $("shortcutDialog").showModal());
on("closeShortcuts", "click", () => $("shortcutDialog").close());
/* Lautstärke-Menü */
function suggestedGain() {
  if (!songLoudness) return null;
  return clamp(Math.round((TARGET_LOUDNESS - songLoudness.loudness) * 2) / 2, -12, 12);
}
function dbText(db) { return (db < 0 ? "−" : "") + comma(Math.abs(db), 1) + " dB"; }
function signedDb(db) { return (db > 0 ? "+" : db < 0 ? "−" : "") + comma(Math.abs(db), 1) + " dB"; }
function updateVolumePanel() {
  const gain = chart?.gainDb || 0;
  $("volSong").value = String(Math.round(editorVolume.song * 100));
  $("volClick").value = String(Math.round(editorVolume.click * 100));
  $("volSongOut").textContent = Math.round(editorVolume.song * 100) + " %";
  $("volClickOut").textContent = Math.round(editorVolume.click * 100) + " %";
  if (document.activeElement !== $("songGain")) $("songGain").value = String(gain);
  $("songGainOut").textContent = signedDb(gain);
  const suggestion = suggestedGain();
  $("normalize").disabled = suggestion === null || suggestion === gain;
  if (!songLoudness) { $("loudnessInfo").textContent = "Lade einen Song, um die Lautheit zu messen."; return; }
  const result = songLoudness.loudness + gain;
  $("loudnessInfo").textContent = "Song gemessen: " + dbText(songLoudness.loudness) + " · mit Pegel: " + dbText(result) +
    " · Ziel (Story-Songs): " + dbText(TARGET_LOUDNESS) + (suggestion !== gain ? " → Normalisieren setzt " + signedDb(suggestion) + "." : " ✓");
}
function saveEditorVolume() {
  try { localStorage.setItem(VOLUME_KEY, JSON.stringify(editorVolume)); } catch { /* privat-Modus */ }
}
function setSongGain(db, message) {
  db = clamp(Math.round(db * 2) / 2, -12, 12);
  if (db === (chart.gainDb || 0)) { updateVolumePanel(); return; }
  remember(); chart.gainDb = db; applyVolumes(); updateVolumePanel();
  changed(message || "Song-Pegel: " + signedDb(db));
}
function toggleVolumePanel(open = $("volumePanel").hidden) {
  $("volumePanel").hidden = !open;
  $("volumeButton").setAttribute("aria-expanded", String(open));
  if (open) { toggleSyncPanel(false); ensureAudioContext(); updateVolumePanel(); }
}
on("volumeButton", "click", () => toggleVolumePanel());
on("volSong", "input", e => { editorVolume.song = Number(e.target.value) / 100; ensureAudioContext(); applyVolumes(); updateVolumePanel(); saveEditorVolume(); });
on("volClick", "input", e => { editorVolume.click = Number(e.target.value) / 100; ensureAudioContext(); applyVolumes(); updateVolumePanel(); saveEditorVolume(); });
on("volClick", "change", () => blip(1175));                     // Probe-Klick
on("songGain", "input", e => { ensureAudioContext(); applyVolumes(Number(e.target.value)); $("songGainOut").textContent = signedDb(Number(e.target.value)); });
on("songGain", "change", e => { setSongGain(Number(e.target.value)); e.target.blur(); });
on("normalize", "click", () => { const db = suggestedGain(); if (db !== null) setSongGain(db, "Normalisiert: Song-Pegel " + signedDb(db)); });
on("resetGain", "click", () => setSongGain(0, "Song-Pegel zurückgesetzt"));
document.addEventListener("pointerdown", e => {             // Klick daneben schliesst ein offenes Menü
  if (!(e.target instanceof Element)) return;
  if (!$("volumePanel").hidden && !$("volumePanel").parentElement.contains(e.target)) toggleVolumePanel(false);
  if (!$("syncPanel").hidden && !$("syncPanel").parentElement.contains(e.target)) toggleSyncPanel(false);
});

/* Beat-Sync: Tempo und Taktanfang erkennen (js/editor-core.js, detectBeat) und als BPM + Audio-Versatz übernehmen */
const bpmText = bpm => String(Math.round(bpm * 100) / 100).replace(".", ",");
// Versatz, damit ein Taktanfang an Audio-Position «down» auf einer Taktlinie liegt (0 … 1 Takt)
function delayForDownbeat(down, bpm) {
  const bar = 240 / bpm;
  let delay = ((-down % bar) + bar) % bar;
  if (delay < 0.005 || delay > bar - 0.005) delay = 0;
  return Math.round(delay * 1000) / 1000;
}
// Neues Tempo und neuer Versatz; Noten bleiben an ihrer Stelle in der Musik
function applyTiming(bpm, delay, message) {
  bpm = clamp(Math.round(bpm * 100) / 100, 30, 300);
  const old = chart.audioDelay || 0;
  const times = chart.notes.map(n => [secondsAtTick(n.on, chart) - old, secondsAtTick(n.off, chart) - old]);
  remember();
  chart.tempos = [{ tick: 0, us: Math.round(60e6 / bpm) }]; chart.bpm = bpm; chart.audioDelay = delay;
  chart.notes.forEach((note, i) => {
    note.on = Math.max(0, tickAtSeconds(Math.max(0, times[i][0] + delay), chart));
    note.off = Math.max(note.on + 1, tickAtSeconds(Math.max(0, times[i][1] + delay), chart));
  });
  overviewWave = null;
  changed(message);
  updateSyncPanel();
}
function updateSyncPanel() {
  $("autoSync").disabled = !decodedAudio;
  const ready = !!audio.src;
  for (const id of ["syncHalf", "syncDouble", "syncBeatEarlier", "syncBeatLater", "syncEarlier", "syncLater"]) $(id).disabled = !ready;
  $("syncState").textContent = "Jetzt: " + bpmText(chart.bpm) + " BPM · Audio-Versatz " + comma(audioDelay(), 3) + " s" +
    (chart.tempos.length > 1 ? " · " + chart.tempos.length + " Tempowechsel" : "");
}
async function autoSync({ quiet = false } = {}) {
  if (!decodedAudio) { setStatus("Zuerst einen Song laden", true); return; }
  $("syncInfo").textContent = "Analysiere den Song …";
  setStatus("Beat-Sync: analysiere den Song …");
  await new Promise(resolve => setTimeout(resolve, 30));          // Anzeige zuerst aktualisieren
  try {
    const result = detectBeat(decodedAudio);
    const delay = delayForDownbeat(result.downbeat, result.bpm);
    const sure = result.confidence > 0.6 ? "hoch" : result.confidence > 0.3 ? "mittel" : "niedrig – bitte mit dem Metronom prüfen";
    $("syncInfo").textContent = "Erkannt: " + bpmText(result.bpm) + " BPM · Takt 1 bei " + comma(result.downbeat % (240 / result.bpm), 3) +
      " s im Song · Sicherheit " + sure + ".";
    applyTiming(result.bpm, delay, "Beat-Sync: " + bpmText(result.bpm) + " BPM, Versatz " + comma(delay, 3) + " s" + (quiet ? " (automatisch) – mit dem Metronom prüfen" : ""));
    if (!metronome) { metronome = true; ensureAudioContext(); updateActions(); }
  } catch (error) {
    $("syncInfo").textContent = "Erkennung fehlgeschlagen: " + String(error.message || error);
    setStatus("Beat-Sync fehlgeschlagen: " + String(error.message || error), true);
  }
}
function toggleSyncPanel(open = $("syncPanel").hidden) {
  $("syncPanel").hidden = !open;
  $("syncButton").setAttribute("aria-expanded", String(open));
  if (open) { toggleVolumePanel(false); updateSyncPanel(); }
}
const spbNow = () => 60 / chart.bpm;
on("syncButton", "click", () => toggleSyncPanel());
on("autoSync", "click", () => autoSync());
on("syncHalf", "click", () => applyTiming(chart.bpm / 2, delayForDownbeat(-audioDelay(), chart.bpm / 2), "Tempo halbiert: " + bpmText(chart.bpm / 2) + " BPM"));
on("syncDouble", "click", () => applyTiming(chart.bpm * 2, delayForDownbeat(-audioDelay(), chart.bpm * 2), "Tempo verdoppelt: " + bpmText(chart.bpm * 2) + " BPM"));
on("syncBeatEarlier", "click", () => applyTiming(chart.bpm, delayForDownbeat(-audioDelay() - spbNow(), chart.bpm), "Takt 1 einen Schlag früher"));
on("syncBeatLater", "click", () => applyTiming(chart.bpm, delayForDownbeat(-audioDelay() + spbNow(), chart.bpm), "Takt 1 einen Schlag später"));
on("syncEarlier", "click", () => applyTiming(chart.bpm, delayForDownbeat(-audioDelay() - 0.01, chart.bpm), "Raster 10 ms früher"));
on("syncLater", "click", () => applyTiming(chart.bpm, delayForDownbeat(-audioDelay() + 0.01, chart.bpm), "Raster 10 ms später"));
on("rate", "change", e => { audio.playbackRate = Number(e.target.value); e.target.blur(); });
on("snap", "change", e => { snapBeats = Number(e.target.value); e.target.blur(); updateInspector(); requestDraw(); });
on("bpm", "change", updateBpm);
on("zoomIn", "click", () => setZoom(pps * 1.3));
on("zoomOut", "click", () => setZoom(pps / 1.3));
on("zoomFit", "click", zoomFit);
on("togglePreview", "click", () => setPreview($("previewPanel").hidden));
on("closePreview", "click", () => setPreview(false));
on("noteKey", "change", e => {
  const note = selectedNotes()[0]; if (!note) return;
  remember(); note.key = Number(e.target.value); changed("Typ geändert: " + labelFor(note.key));
});
on("noteStart", "change", e => {
  const note = selectedNotes()[0]; if (!note) return;
  const length = note.off - note.on;
  remember();
  note.on = Math.max(0, tickAtSeconds(Math.max(0, Number(e.target.value) || 0), chart));
  note.off = note.on + length;
  changed("Startzeit geändert");
});
on("noteLength", "change", e => {
  const note = selectedNotes()[0]; if (!note) return;
  remember();
  note.off = note.on + Math.max(1, Math.round((Number(e.target.value) || 0) * chart.division));
  changed("Länge geändert");
});
on("blockSpeed", "change", e => {
  const note = selectedNotes()[0]; if (!note) return;
  remember(); e.target.value = setSpeed(note, e.target.value).toFixed(1); changed("Blocktempo geändert");
});

canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerup", onPointerUp);
canvas.addEventListener("pointercancel", onPointerUp);
canvas.addEventListener("pointerleave", () => { if (dragging || pan) return; hoverPoint = null; hoverId = null; updateHoverInfo(null); requestDraw(); });
canvas.addEventListener("contextmenu", e => e.preventDefault());
view.addEventListener("wheel", onWheel, { passive: false });
labels.addEventListener("wheel", onWheel, { passive: false });
overview.addEventListener("pointerdown", e => { overviewDrag = e.pointerId; overview.setPointerCapture(e.pointerId); overviewSeek(e); });
overview.addEventListener("pointermove", e => { if (overviewDrag === e.pointerId) overviewSeek(e); });
overview.addEventListener("pointerup", () => { overviewDrag = null; });
overview.addEventListener("pointercancel", () => { overviewDrag = null; });
overview.addEventListener("dblclick", e => {
  const rect = overview.getBoundingClientRect();
  seek(clamp((e.clientX - rect.left) / overviewWidth, 0, 1) * songEnd());
});
// Buttons sollen den Fokus nicht behalten, sonst löst die Leertaste den Button erneut aus
document.addEventListener("mousedown", e => {
  if (!(e.target instanceof Element) || !e.target.closest("button")) return;
  e.preventDefault();
  if (document.activeElement?.matches?.("input")) document.activeElement.blur();
});

audio.addEventListener("play", () => { lastAudioTime = songNow(); requestDraw(); });
audio.addEventListener("pause", requestDraw);
audio.addEventListener("seeked", requestDraw);
audio.addEventListener("loadedmetadata", () => { overviewWave = null; clampView(); updateHeader(); validate(); requestDraw(); });

document.addEventListener("dragover", e => {
  if (!e.dataTransfer?.types.includes("Files")) return;
  e.preventDefault(); document.body.classList.add("dropping");
});
document.addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("dropping"); });
document.addEventListener("drop", e => {
  e.preventDefault(); document.body.classList.remove("dropping");
  const files = [...(e.dataTransfer?.files || [])];
  files.sort((a, b) => Number(isMapFile(b)) - Number(isMapFile(a)));
  files.forEach(openFile);
});

frame.addEventListener("load", () => {
  frameReady = frame.getAttribute("src") === frame.dataset.src;
  if (frameReady) previewAudioSentRevision = -1;
  updateActions();
  if (frameReady) scheduleLivePreview(0);
});
window.addEventListener("message", event => {
  if ($("previewPanel").hidden || event.source !== frame.contentWindow || event.origin !== location.origin) return;
  const data = event.data;
  if (data?.type === "resonance-editor-ready") { frameReady = true; $("previewStatus").textContent = "Vorschau bereit"; updateActions(); scheduleLivePreview(0); }
  if (data?.type === "resonance-editor-preview-audio-ready" && data.audioVersion === previewAudioRevision) previewAudioSentRevision = previewAudioRevision;
  if (data?.type === "resonance-editor-preview-error") {
    if (data.audioError && data.audioVersion === previewAudioRevision) previewAudioSentRevision = -1;
    if (data.requestId === previewRequestId) $("previewStatus").textContent = data.message;
  }
  if (data?.type === "resonance-editor-preview-started" && data.requestId === previewRequestId) {
    $("previewStatus").textContent = "Beatmap läuft in der Vorschau";
    if (livePreview) setPreviewClock(data.time, data.state);
  }
  if (data?.type === "resonance-editor-preview-clock" && livePreview) setPreviewClock(data.time, data.state);
});

window.addEventListener("keydown", e => {
  if ($("shortcutDialog").open) return;
  const element = e.target instanceof Element ? e.target : null;
  const typing = !!element && element.matches("input, textarea, select, [contenteditable='true']");
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.code === "KeyS") { e.preventDefault(); downloadMidi(e.shiftKey); return; }
  if (typing) {
    if (e.key === "Escape" || e.key === "Enter" && element.matches("input")) element.blur();
    return;
  }
  if (mod) {
    const actions = { KeyZ: () => (e.shiftKey ? redo() : undo()), KeyY: redo, KeyC: copySelection, KeyV: paste, KeyD: duplicate, KeyA: selectAll,
      KeyX: () => { if (copySelection()) removeSelected("Ausgeschnitten"); } };
    if (actions[e.code]) { e.preventDefault(); actions[e.code](); }
    return;
  }
  if (e.code === "Space") { e.preventDefault(); if (!e.repeat) spaceDown = true; return; }
  if (recording && isPlaying() && REC_KEYS[e.code]) { e.preventDefault(); if (!e.repeat) recordDown(e.code); return; }
  if (e.key === "?") { e.preventDefault(); $("shortcutDialog").showModal(); return; }
  if (e.key === "+") { setZoom(pps * 1.3); return; }
  if (e.key === "-") { setZoom(pps / 1.3); return; }
  switch (e.code) {
    case "Delete": case "Backspace": e.preventDefault(); removeSelected(); break;
    case "Escape":
      if (!$("volumePanel").hidden || !$("syncPanel").hidden) { toggleVolumePanel(false); toggleSyncPanel(false); break; }
      selection = new Set(); updateSelectionUI(); break;
    case "ArrowLeft": case "ArrowRight":
      e.preventDefault(); nudge(e.code === "ArrowLeft" ? -1 : 1, e.shiftKey ? "bar" : e.altKey ? "tick" : "grid"); break;
    case "ArrowUp": case "ArrowDown": e.preventDefault(); moveRows(e.code === "ArrowUp" ? -1 : 1); break;
    case "KeyB": tool = "draw"; updateActions(); requestDraw(); break;
    case "KeyV": tool = "select"; updateActions(); requestDraw(); break;
    case "KeyR": toggleRec(); break;
    case "KeyH": hitsounds = !hitsounds; ensureAudioContext(); updateActions(); setStatus("Hitsound " + (hitsounds ? "an" : "aus")); break;
    case "KeyM": metronome = !metronome; ensureAudioContext(); updateActions(); setStatus("Metronom " + (metronome ? "an" : "aus")); break;
    case "KeyL": follow = !follow; updateActions(); setStatus("Folgen " + (follow ? "an" : "aus")); break;
    case "Digit0": case "Numpad0": zoomFit(); break;
    case "Home": e.preventDefault(); seek(0); break;
    case "End": e.preventDefault(); seek(songDuration()); break;
  }
});
window.addEventListener("keyup", e => {
  if (REC_KEYS[e.code] && recHeld.has(e.code)) { recordUp(e.code); return; }
  if (e.code !== "Space" || !spaceDown) return;
  e.preventDefault();
  spaceDown = false;
  if (spacePanned) spacePanned = false;
  else togglePlay();
});
window.addEventListener("blur", () => { spaceDown = false; for (const code of [...recHeld.keys()]) recordUp(code); });
window.addEventListener("beforeunload", e => {
  if (dirty && chart.notes.length) { e.preventDefault(); e.returnValue = ""; }
});
window.addEventListener("pagehide", () => {
  clearTimeout(livePreviewTimer);
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  if (audioContext) audioContext.close();
});
new ResizeObserver(layout).observe(view);
new ResizeObserver(layout).observe(overview);

chart = blankChart("Neue Beatmap");
buildLabels(); layout();
updateHeader(); updateInspector(); updateActions(); updateVolumePanel(); updateSyncPanel(); validate(); requestDraw();
