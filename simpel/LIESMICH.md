# Stapel-Rhythmus (einfache Version)

Ein 2D-Rhythmusspiel aus HTML-Elementen. Klötze fallen im Takt des Songs «Wurzelwald».
Wer die richtige Taste drückt, während ein Klotz in der Zielzone ist, baut den Turm höher.

## Starten
1. Den Ordner `simpel/` in VS Code öffnen.
2. Die Erweiterung «Five Server» installieren (falls noch nicht da). «Live Server» geht auch.
3. `index.html` mit Rechtsklick → «Open with Five Server» öffnen (bei Live Server: unten rechts «Go Live»).
4. Im Browser auf **Start** klicken.

## Steuerung
| Taste | Spur |
| --- | --- |
| **F** | linke Spur (normaler Klotz) |
| **Leertaste** | mittlere Spur über dem Turm (Zerstör-Klotz) |
| **J** | rechte Spur (normaler Klotz) |

Nach dem Klick auf **START** zählt das Spiel 3 – 2 – 1 herunter, dann startet die Musik.

## Regeln
- Klotz in der kleinen weissen Zone = **PERFEKT** (100 Punkte + Combo).
- Klotz in der grossen gelben Zone = **GUT** (70 Punkte).
- Ein normaler Klotz kommt bei einem Treffer oben auf den Turm. Ein Zerstör-Klotz wird zerstört.
- Klotz verpasst (berührt die rote Linie): 2 Klötze weg, beim Zerstör-Klotz 3 Klötze weg.
- Falsche Taste (ein Klotz ist im Ziel, aber in einer anderen Spur): 2 Klötze weg.
- Jeder Fehler setzt die Combo auf 0.
- Am Ende gibt es einen Rang: S+ (alles perfekt), S ab 95 %, A ab 90 %, B ab 80 %, C ab 70 %, sonst D.
  Die Werte stammen aus `js/config.js` der grossen Version.

## Dateien
| Datei | Inhalt |
| --- | --- |
| `index.html` | Grundgerüst: Welt (Landschaft + Turm), Spuren, Anzeige, Titel- und Endbildschirm |
| `style.css` | Aussehen, Ebenen, Position der festen Elemente, Animationen im Titelbild |
| `script.js` | das ganze Spiel |
| `bbzgame.js` | Kurs-Framework (unveränderte Kopie von `https://bbz-biel-informatik.github.io/288-javascript/game-framework/bbzgame.js`) |
| `assets/` | Song, Bilder und Schrift Jura (aus `assets/musik/`, `assets/vorlagen/` und `assets/fonts/` der grossen Version) |

## Bausteine aus dem Modul 288
| Baustein | Kapitel im Modul | Wo im Code (`script.js`) |
| --- | --- | --- |
| `<script src="./script.js">` am Ende von `index.html` | 1 – JavaScript Setup | `index.html`, letzte Zeilen |
| `document.querySelector` | 2 – HTML-Elemente auswählen | Abschnitt 3 (alle Elemente) |
| `el.style.xyz` | 2 – HTML-Elemente verändern | `meldungZeigen`, `spielStarten`, `spielEnde` (`style.color`, `style.display` für Titel- und Endbildschirm) |
| `el.textContent` | 2 – HTML-Elemente verändern | `anzeigeAktualisieren`, `meldungZeigen`, `spielEnde` |
| `el.remove()` | 2 – HTML-Elemente verändern | `einenKlotzVerlieren`, `treffer`, `verpasst`, `alleKloetzeEntfernen` |
| `addEventListener("click", ...)` | 3 – Events | Abschnitt 6: `startKnopf`, `nochmalKnopf` |
| `document.addEventListener("keydown", ...)` mit `event.key` | 3 – Events / 10 – Cheatsheet | Abschnitt 6: Tastenabfrage |
| `let`, Zahlen, Texte, `+=`, `-=`, `*`, `/` | 4 – Variablen | Abschnitte 1 und 4, z. B. `schrittZeit = 60000 / bpm / 2`, `punkte += 70` |
| Texte zusammensetzen mit `+` | 4 – Variablen | `anzeigeAktualisieren`, `"spur-" + spur` |
| `if` / `else if` / `else`, `==`, `!=`, `<`, `>`, `>=` | 5 – If-Else | `klotzErstellen`, Countdown in `naechsterSchritt`, `kameraBerechnen`, keydown-Event, Rang-Kette in `spielEnde` |
| Game Loop mit `window.requestAnimationFrame(gameLoop)` | 6 – Game Loop | Abschnitt 8: `gameLoop` (Klötze fallen, Kamera fährt) |
| `setPosition`, `moveElement`, `isColliding` (Framework) | 6 – Game Loop | `klotzErstellen`, `turmKlotzHinzufuegen`, `gameLoop` (auch Kamera: `setPosition(welt, ...)`), `tasteGedrueckt`, `verpassteSuchen` |
| `function name(parameter) { ... }` | 7 – Funktionen | Abschnitt 5, z. B. `klotzErstellen(spur)`, `kloetzeVerlieren(anzahl)` |
| Liste `[ ... ]` und Zugriff `liste[i]` | 8 – Listen und Loops | Abschnitt 2: `muster`, `muster[schritt]` in `naechsterSchritt` |
| `document.querySelectorAll` + `forEach(function (x) { ... })` | 8 – Listen und Loops | `gameLoop`, `verpassteSuchen`, `tasteGedrueckt`, `alleKloetzeEntfernen` |
| `setInterval(function () { ... }, ms)` | 8 – Listen und Loops | Abschnitt 7: Rhythmus (300 ms) und Uhr (10 ms) |
| `document.createElement` + `appendChild` | 10 – Cheatsheet | `klotzErstellen`, `turmKlotzHinzufuegen` |
| `el.src` | 10 – Cheatsheet | `klotzErstellen`, `turmKlotzHinzufuegen` |
| `el.classList.add` / `remove` | 10 – Cheatsheet | `klotzErstellen`, `turmKlotzHinzufuegen`, `fehler`, `tasteGedrueckt` (Spur leuchtet), `naechsterSchritt` |

## Ausnahme (nicht im Modul)
Musik abspielen mit `new Audio(...)`, `musik.play()` und `musik.pause()`.
Jede dieser Stellen ist im Code mit `// Ausnahme: nicht im Modul, nur für die Musik` markiert
(in `spielStarten`, `naechsterSchritt` und `spielEnde`).

## So funktioniert der Rhythmus
- Der Song hat 100 BPM. Ein Schritt ist eine Achtelnote: `60000 / 100 / 2 = 300` ms.
- Die Liste `muster` hat einen Eintrag pro Schritt. Sie wurde einmalig aus der MIDI-Datei
  `assets/levels/wurzelwald.mid` der grossen Version erzeugt und steht jetzt fest im Code.
- Ein Klotz braucht 8 Schritte (2,4 Sekunden), bis er in der Zielzone ist. Darum startet die Musik
  erst beim 8. Schritt. So kommt jeder Klotz genau dann an, wenn seine Note im Song erklingt.
- Eine Uhr zählt alle 10 ms einen Tick. Der Game Loop bewegt die Klötze um `Ticks * 4` Pixel.
  So fallen sie auf jedem Bildschirm gleich schnell, egal wie viele Bilder pro Sekunde er zeigt.
- Die Klötze starten 960 Pixel über der Zielzone, also meistens oberhalb des Fensters.
  Sie gleiten darum von oben ins Bild, egal wie hoch der Bildschirm ist.

## So funktioniert die Kamera
- Landschaft und Turm liegen zusammen im Element `#welt`.
- Wird die Turmspitze höher als 190 Pixel (also bis knapp unter die Tastenschilder), rechnet `kameraBerechnen` aus, wie weit die Welt
  nach unten muss. Der Game Loop schiebt sie dann mit `setPosition(welt, 0, -kamera)` jedes Bild
  2 Pixel weiter. Der Himmel bleibt stehen. So sieht es aus, als würde die Kamera mit dem Turm nach oben fahren.
