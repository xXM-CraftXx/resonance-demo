# Resonance

Rhythmusspiel: Im Takt einen Turm stapeln, vom Wurzelwald bis über die Baumgrenze.
(Arbeitsname war «Stapel-Rhythmus», daher heisst der Ordner noch so.)

## Starten
- **VS Code (empfohlen):** Ordner öffnen, Erweiterung «Five Server» (`yandeu.five-server`) installieren, dann `index.html` mit Rechtsklick → «Open with Five Server» starten. Die Seite lädt nach jedem Speichern neu. «Live Server» funktioniert genauso (Knopf «Go Live» unten rechts).
- **Ohne VS Code:** Im Projektordner ein Terminal öffnen, `python -m http.server 8000` eingeben und im Browser `http://localhost:8000` öffnen. Braucht Python. Unter Linux/macOS geht auch `./start.sh`.

`index.html` direkt doppelklicken funktioniert nicht: Der Browser blockiert dann das Laden der Dateien.

## Online mit GitHub Pages
Der Workflow in `.github/workflows/pages.yml` veröffentlicht das Spiel bei jedem Push auf `main`. Er erzeugt Datei-Auflistungen für eigene Grafiken und Sounds, die GitHub Pages nicht automatisch bereitstellt. `assets/Test Midi Files` wird aus der Website ausgeschlossen.

Die Pages-Seite ist öffentlich und der ausgelieferte Spielcode kann im Browser angesehen werden. Vor dem Push ins öffentliche Repository wird diese Test-MIDI auch aus dem neuen Repository und dessen Git-Historie ausgeschlossen; das lokale Original bleibt unverändert.

## Ordner
| Ort | Inhalt |
| --- | --- |
| `index.html` | Grundgerüst der Seite |
| `css/style.css` | Aussehen der Seite, Schrift |
| `js/` | Spielcode |
| `assets/musik/` | Songs; `menu.ogg` (oder .mp3/.wav) ersetzt die Platzhalter-Menümusik |
| `assets/levels/` | MIDI-Charts |
| `assets/grafik/` | deine eigenen Grafiken (Anleitung darin) |
| `assets/sounds/` | deine eigenen Sounds (Anleitung darin) |
| `assets/vorlagen/` | Vorlagen zum Kopieren |
| `lib/three/` | 3D-Bibliothek three.js, nicht bearbeiten |
| `simpel/` | einfache 2D-Version für Modul 288 (eigenes `LIESMICH.md`) |
| `werkzeuge/` | Hilfsskripte, z. B. erzeugt `tutorial-erzeugen.mjs` Chart und Platzhalter-Song des Tutorials |

## Was ändere ich wo?
| Ich will ... | Datei |
| --- | --- |
| Timing, Fehlerkosten, Ränge | `js/config.js` |
| die Standard-Tasten (im Spiel: Einstellungen) | `js/keys.js` |
| die Farbe jeder Taste | `js/keys.js` (`LANE_COLORS`) |
| ein Level hinzufügen | `js/levels.js` |
| Spielregeln | `js/game.js` |
| Bewegung von Klötzen und Boss | `js/objects.js` |
| Kamerafahrten | `js/camera.js` |
| Zielringe und Anzeigen | `js/hud.js` |
| Aussehen aller Menüs (Liste, Auswahl-Kasten, Tasten-Kappen, Fusszeile) | `js/ui.js` (Grössen in `MENU`) |
| Schrift im ganzen Spiel | `js/stage.js` (`FONT`, Titel: `TITLE_FONT`) und `css/style.css` |
| Startbild (Pixel-Art) | `js/startbild.js` (Farben in `PAL`) |
| Menümusik (Platzhalter, Thema) | `js/menumusik.js` (Akkorde in `CHORDS`, Melodie in `MELODY`) |
| Natur-Klänge (Fluss, Wind, Grillen, Donner) | `js/natur.js` (Lautstärke `LOUD`) |
| Klicks in den Menüs | `js/klick.js` |
| Handy-Steuerung (Tippen, Zonen, Pause) | `js/touch.js` (Zonen in `ZONES`); am PC testen mit `index.html?touch` |
| Controller (Xbox, PlayStation …) | `js/gamepad.js` (Belegung in `LANE` und `MENU`) |
| Vibration (Handy und Controller) | `js/haptik.js` (Muster in `VIBE`) |
| Als App auf den Home-Bildschirm (Vollbild) | `manifest.json`, Symbole in `assets/app/` (neu erzeugen: `node werkzeuge/app-symbol.mjs`) |
| Farben aller Menüs | `css/style.css` (`:root`: `--ink`, `--muted`, `--line` …) |
| HTML-Menüs: Einstellungen, Pause, Info-Karte der Level-Karte | Aufbau `js/menuhtml.js`, Aussehen `css/style.css` (Abschnitte «HTML-Menüs» und «Level-Karte»); Inhalt in `js/settingsview.js`, `js/hud.js` (`pausePage`), `js/levelkarte.js` (`cardHtml`) |
| Startmenü | `js/menu.js` |
| Eigene Songs (Tab im Hauptmenü, nur Dev-Modus) | `js/eigenesongs.js`; Noten-Belegung des MIDI in `js/midi.js` (`NOTE`) |
| Map-Editor (nur Dev-Modus) | `editor.html`, `js/editor.js`, `js/editor-core.js` (Spuren, MIDI-Export, Beat-Sync, Lautheit), `css/editor.css`; Bedienung in `MIDI-REGELN.md` |
| Dev-Modus an/aus | `DEV` in `js/state.js`: nur an, wenn die Adresse `?dev` enthält (z. B. `index.html?dev`), auch lokal |
| Level-Auswahl (Aufstiegs-Karte) | `js/levelkarte.js`, Vorschaubilder in `js/levelbild.js`, Reihenfolge und Boss in `js/levels.js` |
| Ergebnis-Bildschirm nach dem Level, Rekorde, Baumgrenze | `js/results.js` |
| Ebenen, Effekte, Regen, Blitze | `js/world.js` |
| Platzhalter-Pixelart | `js/art.js` |
| was die Stimme im Tutorial sagt, Tasten-Hinweise | `js/tutorial.js` (Anzeige und Murmeln in `js/tutor.js`) |
| Noten und Song des Tutorials neu erzeugen | `werkzeuge/tutorial-erzeugen.mjs`, dann `node werkzeuge/tutorial-erzeugen.mjs` (braucht Node.js und ffmpeg) |

## Neuer Song vom Producer
OGG ersetzen (`assets/musik/`) und die passende MIDI ersetzen (`assets/levels/`), Dateinamen behalten, F5.

## Eigenen Song spielen
Nur im Dev-Modus (siehe oben). Hauptmenü → **EIGENE SONGS** → **SONG HINZUFÜGEN**: eine `.resonance`-Datei aus dem Map-Editor, oder Audio-Datei (OGG, MP3, WAV …) und MIDI zusammen auswählen (oder ins Fenster ziehen).
Das MIDI braucht eine Spur namens «Chart» (oder nur eine Spur mit Noten); C5 = links, D5 = rechts, E5 = Zerstören, weitere Noten in `js/midi.js`.
Mehrere Songs auf einmal: Audio und MIDI gleich benennen (`song1.ogg` + `song1.mid`). Die Songs bleiben im Browser gespeichert; Entf löscht (zweimal drücken).

Alle Noten und Regeln: **`MIDI-REGELN.md`**. Beim Hinzufügen wird das MIDI geprüft (`checkLevel` in `js/midi.js`). Songs mit Fehlern bekommen ein ⚠, die Fehler stehen unter der Liste. Wichtigste Regeln:
- Event-Noten (F5 Wächter, F#5 Hinterhalt, G#5 Turm kippt, A#5 Duell, F#6 Finisher) und Doppelturm (B5) **so lang ziehen wie der ganze Abschnitt**, nicht nur antippen.
- Im Abschnitt müssen die passenden Spiel-Noten liegen: D/F/J/K nur im Doppelturm, Konter nur in Boss-Events, im Finisher eine lange E5-Note (Aufladen).

Charts automatisch durchspielen (sucht Abstürze): `werkzeuge/chart-test.js`, Anleitung oben in der Datei.

## Wenn das Spiel abstürzt
Es erscheint ein Absturz-Bildschirm mit dem Fehlerprotokoll (Fehler, Stelle im Code, Song und Songzeit, Noten und Events rundherum, letzte Schritte).
«PROTOKOLL KOPIEREN» oder «ALS DATEI SPEICHERN» und das Protokoll weitergeben. Die letzten 10 Fehler bleiben gespeichert:
Eigene Songs → «LETZTER ABSTURZ», oder in der Browser-Konsole `spiel.fehler()`. Code: `js/crashlog.js`.

## Lizenzen
three.js (MIT, `lib/three/LICENSE`), Schriften Exo 2 und Jura (SIL Open Font License, `assets/fonts/LICENSE-Exo2.txt` und `LICENSE-Jura.txt`).
