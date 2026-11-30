/* ================= HTML-MENÜS: Menüseiten als echte HTML-Elemente über dem Spielbild =================
   Aussehen komplett in css/style.css (Abschnitt «HTML-Menüs»), Grössen in Spiel-Einheiten (--u = Bildhöhe / 180).
   Eine Seite: { id, title, items, footer, note? }  –  item wie in js/ui.js:
     { label, action?, value?, slider?: { value, set(v) }, choice?: { text, step(dir) }, disabled?, info? }
   Bedienung: ↑ ↓ wählen, ← → verstellen, Enter auslösen (Controller schickt dieselben Tasten), Maus und Touch direkt.
   Pilot: zuerst nur die Einstellungen (js/settingsview.js). */
import { uiClick } from "./klick.js";
import { PAD, TOUCH } from "./keys.js";
import { padLabel } from "./ui.js";

const root = document.getElementById("menu");
const sel = {};                                            // Seite -> gewählte Zeile
let shown = null, sig = "", current = null, used = false;   // used = in diesem Bild gezeigt (sonst blendet endFrame aus)

const full = item => !!(item.slider || item.choice || item.value);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function arrow(dir, onClick) { const b = el("button", "pfeil " + (dir < 0 ? "links" : "rechts")); b.type = "button"; b.tabIndex = -1; b.addEventListener("click", e => { e.stopPropagation(); uiClick("move"); onClick(); }); return b; }

/* Seite zeigen (jedes Bild aufgerufen; baut nur neu, wenn sich etwas geändert hat) */
export function showPage(page) {
  current = page;
  if (sel[page.id] === undefined || sel[page.id] >= page.items.length) sel[page.id] = Math.max(0, page.items.findIndex(i => !i.disabled));
  const s = JSON.stringify([page.id, page.title, sel[page.id], TOUCH, PAD.on, page.items.map(i => [i.label, i.value, i.slider && i.slider.value, i.choice && i.choice.text, i.disabled]), page.footer.map(f => f.slice(0, 2)), page.note]);
  show(page.id, s, () => build(page));
}
/* Beliebiger HTML-Inhalt (z. B. Info-Karte der Level-Karte): baut nur neu, wenn sich die Kennung s ändert */
export function showCustom(id, s, make) { current = null; show(id, id + "|" + s, make); }
function show(id, s, make) {
  used = true; root.hidden = false; shown = id;
  document.body.classList.toggle("touch", TOUCH); document.body.classList.toggle("pad", PAD.on);
  const key = s + "|" + TOUCH + PAD.on;                  // Handy oder Controller gewechselt: neu bauen
  if (key === sig) return;
  sig = key; root.replaceChildren(make());
  const a = root.querySelector(".liste.lang .aktiv");       // lange Liste: gewählte Zeile in die Mitte scrollen
  if (a) a.parentElement.scrollTop = a.offsetTop - (a.parentElement.clientHeight - a.offsetHeight) / 2;
}
export function hideMenu() { if (!root.hidden) { root.hidden = true; root.replaceChildren(); shown = null; sig = ""; current = null; } }
/* main.js: am Anfang jedes Bildes beginFrame(), am Ende endFrame(); nicht gezeigte Menüs verschwinden */
export function beginFrame() { used = false; }
export function endFrame() { if (!used) hideMenu(); }
export const menuShown = () => shown !== null;

function build(page) {
  const box = el("div", "seite"), i0 = sel[page.id], plain = !page.items.some(full);
  box.append(el("h1", "titel", page.title));
  const list = el("ul", "liste" + (plain ? " schmal" : "") + (page.items.length > 6 ? " lang" : ""));   // lang: scrollt
  page.items.forEach((item, i) => {
    const row = el("li", "zeile" + (full(item) ? " voll" : " nur-text") + (i === i0 ? " aktiv" : "") + (item.disabled ? " aus" : ""));
    row.append(el("span", "bez", item.label));
    if (item.slider) {
      const s = item.slider, v = Math.max(0, Math.min(100, s.value)), w = el("span", "regler");
      const bar = el("span", "balken"), fill = el("span", "fuell"); fill.style.width = v + "%"; bar.append(fill);
      bar.addEventListener("click", e => { e.stopPropagation(); const r = bar.getBoundingClientRect(); uiClick("move"); s.set(Math.ceil((e.clientX - r.left) / r.width * 10) * 10); });
      w.append(el("span", "zahl", v + " %"), arrow(-1, () => s.set(v - 10)), bar, arrow(1, () => s.set(v + 10)));
      row.append(w);
    } else if (item.choice) {
      const c = item.choice, w = el("span", "auswahl");
      w.append(arrow(-1, () => c.step(-1)), el("span", "text", c.text), arrow(1, () => c.step(1)));
      row.append(w);
    } else if (item.value) row.append(el("span", "wert", item.value));
    if (!item.disabled) {
      row.addEventListener("mouseenter", () => { if (sel[page.id] !== i) { sel[page.id] = i; uiClick("move"); } });
      row.addEventListener("click", () => { sel[page.id] = i; if (item.action) { uiClick("select"); item.action(); } });
    }
    list.append(row);
  });
  box.append(list);
  const cur = page.items[i0];
  if (cur && cur.info && !TOUCH) box.append(el("p", "info", cur.info));
  if (page.note) box.append(el("p", "notiz", page.note));
  box.append(footer(page.footer));
  return box;
}
/* Fusszeile: Tastatur = Tasten-Kappen, Controller = runde Knöpfe, Handy = Knöpfe zum Antippen */
export function footer(hints) {
  const f = el("div", "fuss");
  for (const [key, label, action] of hints) {
    if (TOUCH && !action) continue;
    const b = el(action ? "button" : "span", "hinweis");
    if (action) { b.type = "button"; b.tabIndex = -1; b.addEventListener("click", () => { uiClick("select"); action(); }); }
    if (!TOUCH) b.append(el("span", "kappe", padLabel(key)));
    b.append(el("span", "was", label));
    f.append(b);
  }
  return f;
}

/* Tasten für die gezeigte Seite: true = verarbeitet */
export function menuKey(code, page = current) {
  if (!page) return false;
  if (sel[page.id] === undefined) sel[page.id] = Math.max(0, page.items.findIndex(i => !i.disabled));
  const items = page.items, n = items.length, cur = sel[page.id] || 0, item = items[cur];
  if (code === "ArrowDown" || code === "ArrowUp") {
    let next = cur;
    do next = (next + (code === "ArrowDown" ? 1 : -1) + n) % n; while (items[next].disabled && next !== cur);
    if (next !== cur) uiClick("move");
    sel[page.id] = next; return true;
  }
  if ((code === "ArrowLeft" || code === "ArrowRight") && item) {
    const dir = code === "ArrowLeft" ? -1 : 1;
    if (item.slider) { uiClick("move"); item.slider.set(item.slider.value + dir * 10); return true; }
    if (item.choice) { uiClick("move"); item.choice.step(dir); return true; }
  }
  if ((code === "Enter" || code === "NumpadEnter") && item && !item.disabled) {
    uiClick("select"); if (item.action) item.action(); else if (item.choice) item.choice.step(1);
    return true;
  }
  return false;
}
export const selectRow = (id, i) => { sel[id] = i; };
export const selected = id => sel[id] || 0;
export { el };
