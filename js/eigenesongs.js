/* ================= EIGENE SONGS: eigene Lieder spielen (nicht Teil des Story-Modus) =================
   Hauptmenü → «EIGENE SONGS». Ein Song = Audio-Datei (OGG, MP3, WAV …) + MIDI mit der Spur «Chart» (Noten wie in js/midi.js).
   Hinzufügen: «SONG HINZUFÜGEN» wählt die Dateien (beide zusammen markieren) oder Dateien ins Fenster ziehen.
   Mehrere Songs auf einmal gehen auch: Audio und MIDI werden über den gleichen Dateinamen zusammengesucht.
   Eine .resonance-Datei aus dem Map-Editor enthält Map und Song (js/midi.js) – dann reicht die eine Datei.
   Die Songs bleiben im Browser gespeichert (IndexedDB), auch nach dem Neuladen. Rekorde pro Song wie bei den Leveln.
   Bedienung: ↑ ↓ wählen, Enter spielt, Entf (Controller: Y) löscht nach einer Rückfrage, Esc zurück. */
import { AC, initAudio } from "./audio.js";
import { start } from "./game.js";
import { checkLevel, isMapFile, midiLevel, readEmbeddedAudio } from "./midi.js";
import { menuKey, selectRow, selected, showPage } from "./menuhtml.js";
import { loadRecord } from "./results.js";
import { CFG } from "./config.js";
import { loadLogs, showCrash } from "./crashlog.js";
import { fullscreen } from "./stage.js";
import { setMessage, setState, setView } from "./state.js";
import { backdrop, version } from "./ui.js";

const ID = "songs", AUDIO = /\.(ogg|wav|mp3|flac|m4a|aac|opus)$/i;   // Map-Dateien (.resonance, .mid): isMapFile in js/midi.js
let songs = [], note = "", confirm = null, saved = true;     // confirm = Song, der beim nächsten Entf gelöscht wird
const levels = {}, checks = {};                              // fertig gelesene Level, Warnungen der MIDI-Prüfung (pro Song einmal)
const warnings = s => checks[s.id] || (checks[s.id] = (() => { try { return checkLevel(midiLevel(s.midi)); } catch (e) { return [String(e.message).toUpperCase()]; } })());

/* ---------- Speicher im Browser ---------- */
let dbp = null;
function db() {
  return dbp || (dbp = new Promise((ok, fail) => {
    const r = indexedDB.open("resonance", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("songs", { keyPath: "id", autoIncrement: true });
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  }));
}
async function store(mode, fn) {
  const d = await db();
  return new Promise((ok, fail) => {
    const t = d.transaction("songs", mode), req = fn(t.objectStore("songs"));
    t.oncomplete = () => ok(req.result); t.onerror = () => fail(t.error);
  });
}
(async () => { try { songs = (await store("readonly", s => s.getAll())) || []; } catch (e) { saved = false; } })();

/* ---------- Hinzufügen ---------- */
const base = name => name.replace(/\.[^.]+$/, "").toLowerCase();
const nice = name => name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().toUpperCase().slice(0, 22);
export const isSongFile = f => AUDIO.test(f.name) || isMapFile(f);
export async function addSongs(files) {
  const midis = files.filter(f => isMapFile(f)), audios = files.filter(f => AUDIO.test(f.name));
  setView("songs"); confirm = null;
  if (!midis.length) { note = "ES FEHLT DAS MIDI ZUM SONG"; return; }
  /* Paare: genau eins von beidem, sonst über den gleichen Dateinamen.
     Ohne passende Audio-Datei: Der Song kann im MIDI stecken (Export aus dem Map-Editor). */
  const pairs = midis.length === 1 && audios.length === 1 ? [[midis[0], audios[0]]]
    : midis.map(m => [m, audios.find(a => base(a.name) === base(m.name)) || null]);
  let added = 0, error = "", missing = 0;
  for (const [mid, audio] of pairs) {
    try {
      let chart = await mid.arrayBuffer(), sound, name = mid.name;
      const inside = readEmbeddedAudio(chart);
      if (inside) chart = inside.midi;                                    // Audio nicht doppelt speichern
      if (audio) { sound = new Blob([await audio.arrayBuffer()], { type: audio.type }); name = audio.name; }
      else if (inside) sound = new Blob([inside.audio], { type: inside.type });
      else { missing++; continue; }
      const level = midiLevel(chart);                                     // prüft das MIDI schon jetzt
      const song = { name: nice(name), midi: chart, audio: sound,
                     bpm: Math.round(level.bpm), notes: level.notes.length, added: Date.now() };
      try { song.id = await store("readwrite", s => s.add(song)); } catch (e) { saved = false; song.id = "tmp" + Date.now() + added; }
      songs.push(song); added++;
    } catch (e) { error = e instanceof RangeError ? "MIDI-DATEI IST BESCHÄDIGT" : String(e.message || e).toUpperCase(); }
  }
  if (!added && missing && !error) error = midis.length > 1 ? "AUDIO UND MIDI BRAUCHEN DEN GLEICHEN NAMEN" : "ES FEHLT DIE AUDIO-DATEI ZUM MIDI";
  if (added) selectSong(songs[songs.length - 1]);
  const warned = songs.slice(-added).filter(s => warnings(s).length).length;
  note = added ? (added === 1 ? "SONG HINZUGEFÜGT" : added + " SONGS HINZUGEFÜGT") + (warned ? " · MIDI HAT FEHLER, SIEHE UNTEN" : "") + (saved ? "" : " · NUR BIS ZUM SCHLIESSEN GESPEICHERT") + (error ? " · " + error : "") : error;
}
let pickIndex = null;                                        // nach dem Hinzufügen: auf den neuen Song springen
function selectSong(song) { pickIndex = songs.indexOf(song) + 1; }

/* ---------- Spielen und Löschen ---------- */
async function play(song) {
  initAudio(); fullscreen(); setView(null); setState("loading"); note = ""; confirm = null;
  try {
    if (!levels[song.id]) {
      const level = midiLevel(song.midi);
      level.buffer = await AC.decodeAudioData(await song.audio.arrayBuffer());
      levels[song.id] = { ...level, name: song.name, end: level.buffer.duration + (level.audioDelay || 0) - 1.5, id: "eigen-" + song.id, own: true };
      levels[song.id].warnungen = checkLevel(levels[song.id]);   // landen auch im Fehlerprotokoll
    }
    start(levels[song.id]);
  } catch (e) {
    console.error(e); setState("menu"); setView("songs"); note = "SONG NICHT LESBAR";
  }
}
async function remove(song) {
  songs = songs.filter(s => s !== song); delete levels[song.id]; delete checks[song.id]; confirm = null; note = "GELÖSCHT: " + song.name;
  try { localStorage.removeItem("stapeldemo.rekord.eigen-" + song.id); } catch (e) {}
  try { if (typeof song.id === "number") await store("readwrite", s => s.delete(song.id)); } catch (e) {}
}
const pick = () => document.getElementById("file").click();   // Datei-Feld in index.html (js/loader.js liest es)

/* ---------- Seite ---------- */
function page() {
  const items = [{ label: "SONG HINZUFÜGEN", value: "+", action: () => { note = ""; confirm = null; pick(); }, info: "AUDIO UND MIDI ZUSAMMEN WÄHLEN · ODER INS FENSTER ZIEHEN" }];
  for (const s of songs) {
    const rec = loadRecord("eigen-" + s.id);
    const w = warnings(s).length;
    items.push({ label: (w ? "⚠ " : "") + s.name, value: rec ? rec.rank + " · " + rec.score : s.bpm + " BPM", action: () => play(s),
                 info: confirm === s ? "NOCHMAL ENTF: «" + s.name + "» LÖSCHEN" : s.notes + " NOTEN · " + s.bpm + " BPM" + (w ? " · " + w + (w === 1 ? " FEHLER" : " FEHLER") + " IM MIDI" : "") });
  }
  const logs = loadLogs();                                   // gab es einen Absturz? Protokoll ansehen, kopieren, speichern
  if (logs.length) items.push({ label: "LETZTER ABSTURZ", value: logs[0].zeit.slice(5, 16).replace("T", " "), action: () => showCrash(logs[0], { fatal: false }), info: logs[0].fehler.slice(0, 60) });
  const cur = songs[selected(ID) - 1];
  const list = cur ? warnings(cur) : [];                     // MIDI-Fehler des gewählten Songs (js/midi.js, checkLevel)
  const problems = list.slice(0, 3).join("\n") + (list.length > 3 ? "\n+ " + (list.length - 3) + " WEITERE" : "");
  return { id: ID, title: "EIGENE SONGS", items, note: [note, problems].filter(Boolean).join("\n") || (songs.length ? "" : "NOCH KEINE SONGS"),
    footer: [["ESC", "ZURÜCK", () => setView(null)], ["ENTER", cur ? "SPIELEN" : "AUSWÄHLEN"], ...(cur ? [["ENTF", confirm === cur ? "WIRKLICH LÖSCHEN" : "LÖSCHEN", () => songKey("Delete")]] : [])] };
}
export function drawSongs() {
  backdrop(1);
  if (pickIndex !== null) { selectRow(ID, pickIndex); pickIndex = null; }
  showPage(page());
  version(CFG.version);
}
export const openSongs = () => { note = ""; confirm = null; setMessage(""); setView("songs"); };

/* Tasten: true = verarbeitet */
export function songKey(code) {
  const cur = songs[selected(ID) - 1];
  if (code === "Delete" || code === "KeyR") {               // Controller Y = R
    if (!cur) return true;
    if (confirm === cur) remove(cur); else { confirm = cur; note = ""; }
    return true;
  }
  if (code === "ArrowUp" || code === "ArrowDown") confirm = null;
  return menuKey(code, page());
}
