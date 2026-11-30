/* ================= DATEIEN LADEN: Level, eigene Grafiken, eigene Songs ================= */
import { AC, initAudio } from "./audio.js";
import { start } from "./game.js";
import { LEVELS } from "./levels.js";
import { midiLevel } from "./midi.js";
import { fullscreen, world } from "./stage.js";
import { DEV, setMessage, setState, setView, state } from "./state.js";
import { addSongs, isSongFile } from "./eigenesongs.js";
import { IMAGE_NAMES } from "./world.js";

export function useImage(name, url, report) {
  const img = new Image();
  img.onload = () => { try { world.setImage(name, img); if (report) setMessage("GRAFIK GELADEN: " + name); } catch (e) { if (report) setMessage("GRAFIK NICHT NUTZBAR"); } };
  img.src = url;
}
export async function loadOwnImages() {                       // alles, was in assets/grafik/ liegt
  let names = IMAGE_NAMES;
  try {
    const res = await fetch("assets/grafik/");             // Ordnerliste des lokalen Servers
    if (res.ok) {
      const list = await res.text();
      names = IMAGE_NAMES.filter(n => new RegExp('["/>]' + n + "\\.png", "i").test(list));
    }
  } catch (e) {}
  for (const n of names) useImage(n, "assets/grafik/" + n + ".png");
}
export const cache = {};
export async function fetchBytes(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error("Datei fehlt: " + path);
  return res.arrayBuffer();
}
export async function loadLevel(id = 1) {                      // Song + MIDI laut js/levels.js
  if (!cache[id]) {
    const info = LEVELS.find(l => l.id === id);
    const [chart, song] = await Promise.all([fetchBytes(info.midi), fetchBytes(info.song)]);
    const level = midiLevel(chart);
    level.buffer = await AC.decodeAudioData(song);
    cache[id] = { ...level, name: info.titel, theme: info.stimmung || level.theme, end: level.buffer.duration - 1.5, id, akkorde: info.akkorde, tutorial: !!info.tutorial };
  }
  return cache[id];
}
export async function startLevel(id) {
  initAudio(); fullscreen(); setView(null); setState("loading");   // Menü sofort zu, auch während des Ladens
  try { start(await loadLevel(id)); }
  catch (e) { console.error(e); setMessage("LEVEL " + id + " NICHT LADBAR"); setState("menu"); }
}
export const fileInput = document.getElementById("file");
export async function loadFiles(files) {
  const list = Array.from(files);
  let images = 0;
  for (const f of list) {
    const name = f.name.toLowerCase().replace(/\.png$/, "");
    if (/\.png$/i.test(f.name) && IMAGE_NAMES.includes(name)) { useImage(name, URL.createObjectURL(f), true); images++; }
  }
  const songFiles = list.filter(isSongFile);              // Audio + MIDI: in «Eigene Songs» (js/eigenesongs.js)
  if (songFiles.length && DEV) { await addSongs(songFiles); return; }   // Eigene Songs nur im Dev-Modus (js/state.js)
  if (!images) setMessage("DATEINAME NICHT ERKANNT");
}
fileInput.addEventListener("change", () => { if (fileInput.files.length) loadFiles(fileInput.files).then(() => { fileInput.value = ""; }); });
addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => { e.preventDefault(); if (state === "menu") loadFiles(e.dataTransfer.files); });   // im Menü: Grafiken oder eigene Songs
