/* ================= FEHLERPROTOKOLL: was ist beim Absturz passiert? =================
   Jeder Fehler im Spiel wird mit dem Zustand von diesem Moment gespeichert (die letzten 10, im Browser):
   Fehlermeldung, Stelle im Code, Level oder eigener Song, Songzeit, die Noten und Events rundherum,
   die letzten Schritte (Spur) und Gerät/Browser.
   Stürzt die Hauptschleife ab (Bild bleibt stehen), erscheint ein Absturz-Bildschirm mit
   «PROTOKOLL KOPIEREN», «ALS DATEI SPEICHERN», «ZUM MENÜ» und «NEU LADEN».
   Ansehen ohne Absturz: Eigene Songs → «LETZTER ABSTURZ» oder in der Konsole spiel.fehler(). */
import { CFG } from "./config.js";
import { run, state, view } from "./state.js";

const KEY = "stapeldemo.fehler", MAX = 10;
const steps = [];                                            // die letzten Schritte vor dem Fehler
export function trail(text) { steps.push((performance.now() / 1000).toFixed(2) + "s  " + text); if (steps.length > 25) steps.shift(); }

export function loadLogs() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
const round = v => typeof v === "number" ? Math.round(v * 1000) / 1000 : v;
const short = n => n && [round(n.t), n.k + (n.dur ? " halten " + round(n.dur) + "s" : "") + (n.split ? " splitter" : "") + (n.counter ? " konter" : "") + (n.charge ? " aufladen" : "") + (n.done ? " ✓" : "")].join("  ");

/* Zustand rund um den Fehler: was spielte gerade? */
function snapshot() {
  const s = { zustand: state, ansicht: view };
  if (!run) return s;
  const l = run.level, t = run.now;
  s.level = (l.own ? "EIGENER SONG: " : "") + l.name + " (" + l.id + ")";
  s.songzeit = round(t); s.ende = round(run.endAt); s.bpm = round(l.bpm); s.thema = l.theme;
  if (l.warnungen) s.midi_warnungen = l.warnungen;
  s.inhalt = { noten: l.notes.length, events: l.events.map(e => e.type + " " + round(e.start) + "–" + round(e.end)), doppelturm: (l.duals || []).map(d => round(d.start) + "–" + round(d.end)), teaser: (l.teasers || []).length };
  const i = run.notes.findIndex(n => n.t >= t - 1);
  s.noten_rundherum = run.notes.slice(Math.max(0, i - 3), i + 5).map(short);
  s.aktives_event = (run.events.find(e => t >= e.start && t < e.end) || {}).type || null;
  s.tuerme = run.stacks.map(st => st.length); s.halten = run.holds.length; s.rush = !!run.rush; s.kombo = run.combo; s.punkte = run.score;
  return s;
}

let crashed = false;
export function logError(err, where) {
  const e = err instanceof Error ? err : new Error(String(err && err.message || err));
  const entry = { zeit: new Date().toISOString(), version: CFG.version, wo: where, fehler: e.message, stelle: (e.stack || "").split("\n").slice(0, 8).join("\n"),
    spiel: (() => { try { return snapshot(); } catch (x) { return { snapshot_fehler: x.message }; } })(),
    schritte: steps.slice(), geraet: navigator.userAgent + " · " + innerWidth + "×" + innerHeight };
  console.error("[Fehlerprotokoll]", entry);
  try { const list = loadLogs(); list.unshift(entry); localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch (x) {}
  return entry;
}
export const logText = entry => "RESONANCE – FEHLERPROTOKOLL\n" + JSON.stringify(entry, null, 2);

/* Absturz-Bildschirm (HTML, Aussehen in css/style.css «Absturz») */
export function showCrash(entry, { fatal = true, onMenu } = {}) {
  if (crashed && fatal) return; crashed = crashed || fatal;
  document.getElementById("absturz")?.remove();
  const box = document.createElement("div"); box.id = "absturz";
  const add = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; box.append(e); return e; };
  add("h1", "", fatal ? "ABSTURZ" : "LETZTER ABSTURZ");
  add("p", "fehler", entry.fehler);
  const sp = entry.spiel || {};
  add("p", "wo", [sp.level, sp.songzeit !== undefined ? "bei " + sp.songzeit + " s" : "", sp.aktives_event ? "im Event «" + sp.aktives_event + "»" : ""].filter(Boolean).join(" · ") || entry.wo);
  add("pre", "", logText(entry));
  const row = add("div", "knoepfe");
  const button = (label, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.addEventListener("click", fn); row.append(b); return b; };
  const copy = button("PROTOKOLL KOPIEREN", async () => { try { await navigator.clipboard.writeText(logText(entry)); copy.textContent = "KOPIERT ✓"; } catch (e) { copy.textContent = "GEHT NICHT – DATEI SPEICHERN"; } });
  button("ALS DATEI SPEICHERN", () => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([logText(entry)], { type: "text/plain" }));
    a.download = "resonance-fehler-" + entry.zeit.slice(0, 19).replace(/[:T]/g, "-") + ".txt"; a.click();
  });
  button(fatal ? "ZUM MENÜ" : "SCHLIESSEN", () => { box.remove(); crashed = false; if (onMenu) onMenu(); });
  if (fatal) button("NEU LADEN", () => location.reload());
  document.body.append(box);
}
export const isCrashed = () => crashed;

/* Fehler ausserhalb der Hauptschleife (Tasten, Laden …): nur eigene Dateien, nicht Browser-Erweiterungen */
const ours = e => !e || !e.stack || e.stack.includes(location.origin);
addEventListener("error", ev => { if (ours(ev.error)) logError(ev.error || ev.message, "Ereignis (" + (ev.filename || "").split("/").pop() + ":" + ev.lineno + ")"); });
addEventListener("unhandledrejection", ev => { if (ours(ev.reason)) logError(ev.reason, "Promise (z. B. Laden)"); });
