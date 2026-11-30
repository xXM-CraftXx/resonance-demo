# MIDI-Regelblatt – Charts für Resonance

So baust du in FL Studio (oder einem anderen Programm) ein MIDI, das Resonance als Level lesen kann.
Stand: Demo-Build 0.9.0. Die Spiel-Noten stehen in `js/midi.js` (`NOTE`), Abschnitts-Steuerungen in `CHART_SETTINGS`.

---

## Map-Editor (Dev-Modus)

**MAP EDITOR** und **EIGENE SONGS** stehen nur im Dev-Modus im Hauptmenü: Spiel mit `?dev` in der Adresse öffnen, z. B. `http://127.0.0.1:5500/index.html?dev`. Ohne `?dev` sind sie ausgeblendet, auch lokal. Alle Tastenkürzel zeigt im Editor der Knopf **?**.

- **Start**: Song laden (oder ins Fenster ziehen). Bei einer leeren Map erkennt **Beat-Sync** Tempo und Takt 1 automatisch und legt das Raster auf den Song; das Metronom läuft zum Prüfen mit. Korrekturen (÷ 2, × 2, Takt 1 um einen Schlag, ±10 ms) unter **SYNC**.
- **Spuren**: jede Notenart hat ihre eigene Spur (F, J, X, Doppelturm D/F/J/K, Konter, Events, Doppelturm-Abschnitt, Stimmung, Blocktempo, Kamera). Der Typ für neue Noten wird links an der Spur gewählt (z. B. Klotz oder Splitter).
- **Noten**: Klick in eine Spur setzt eine Note, Ziehen setzt die Länge, Rechtsklick löscht. Shift + Klick/Ziehen wählt mehrere; Pfeiltasten verschieben, Ctrl+C/V/D kopieren, einfügen, duplizieren.
- **REC**: Song abspielen und F / J / X / D / K im Takt drücken – die Noten werden eingespielt.
- **Navigation**: Mausrad scrollt, Ctrl + Mausrad zoomt, Klick auf die Wellenform setzt den Playhead. Beim Ziehen an den Rand scrollt die Timeline mit.
- **Lautstärke** (Lautsprecher-Knopf): Song- und Klick-Lautstärke im Editor; **Normalisieren** setzt den Song-Pegel auf die Lautheit der Story-Songs.
- **Vorschau**: zeigt nur das Spiel und läuft synchron zur Timeline.
- **Speichern**: **EXPORTIEREN** (Ctrl+S) speichert eine `.resonance`-Datei mit Map, Song, Pegel und Versatz in einer Datei. Shift + Exportieren speichert nur das MIDI (`.mid`) für FL Studio. **▶ INS SPIEL** legt die Map direkt unter «Eigene Songs» ab.
- **Öffnen**: `.resonance` lädt Map und Song zusammen; `.mid` bleibt importierbar (Song dann separat laden).

---

## 1. Grundregeln

| Regel | Warum |
| --- | --- |
| Die Spur heisst **«Chart»** (oder es gibt nur eine Spur mit Noten). | Andere Spuren werden ignoriert. |
| **C5 = MIDI-Note 60** (wie in FL Studio). | Eine Oktave daneben = falsche Bedeutung. |
| Das Tempo im MIDI muss zum Song passen; der Song beginnt bei Takt 1. | Die Noten werden über das Tempo in Sekunden umgerechnet. |
| Audio und MIDI zusammen importieren (Hauptmenü → Eigene Songs, Dev-Modus) – oder eine `.resonance`-Datei aus dem Map-Editor. | Für mehrere Songs gleiche Dateinamen: `song.ogg` + `song.mid`. |

Es gibt zwei Arten von Noten:

- **Spiel-Noten**: Das ist ein Klotz oder Angriff, den man trifft. Die **Länge zählt nur bei Halte-Noten**.
- **Abschnitts-Noten** (Events, Doppelturm, Kamera, Tempo, Teaser): **Die Länge ist der Abschnitt.** Ziehe sie über den ganzen Bereich, in dem das passieren soll.

> ⚠ Häufigster Fehler: Abschnitts-Noten nur antippen. Dann dauert das Event 0,1 Sekunden, und keine Note liegt darin.

---

## 2. Spiel-Noten

| Note | MIDI | Bedeutung | Taste |
| --- | --- | --- | --- |
| **C5** | 60 | Klotz links | F |
| **C#5** | 61 | Splitter links (halber Klotz) | F |
| **D5** | 62 | Klotz rechts | J |
| **D#5** | 63 | Splitter rechts (halber Klotz) | J |
| **E5** | 64 | Zerstören | X / Leertaste |

**Halte-Klotz:** C5 oder D5 **länger als 1 Beat** = Taste gedrückt halten, der Klotz wächst (1 Etage pro Beat).
Splitter, Konter und Zerstören werden nie zu Halte-Noten. Ausnahme: das lange E5 im Finisher (siehe Abschnitt 4).

**Splitter-Paare:** Ein C#5 und ein D#5 im Abstand von höchstens 1 Beat ergeben zusammen eine Etage.

---

## 3. Doppelturm

| Note | MIDI | Bedeutung |
| --- | --- | --- |
| **B5** | 71 | Abschnitt Doppelturm (**über den ganzen Abschnitt ziehen**) |
| **C6** | 72 | Taste D (linker Turm, aussen) |
| **D6** | 74 | Taste F (linker Turm, innen) |
| **E6** | 76 | Taste J (rechter Turm, innen) |
| **F6** | 77 | Taste K (rechter Turm, aussen) |

- Die Noten **C6 bis F6 nur innerhalb eines B5-Abschnitts** setzen.
- Im Doppelturm gibt es nur Splitter und kein Halten. Lange Noten zählen dort als kurze.
- Am Ende des B5-Abschnitts wachsen die Türme wieder zu einem zusammen.

---

## 4. Events (Quicktime und Boss)

Alle Event-Noten sind **Abschnitts-Noten**. In den Abschnitt gehören die Spiel-Noten (C5, D5, E5), die man in diesem Event abwehren muss.

| Note | MIDI | Event | Was passiert |
| --- | --- | --- | --- |
| **F5** | 65 | Wächter | Der Wächter wirft Angriffe, man wehrt sie mit den Tasten ab. |
| **F#5** | 66 | Hinterhalt (Boss) | Angriffe kommen überraschend. |
| **G#5** | 68 | Turm kippt | Der Turm neigt sich, die Tasten fangen ihn auf. |
| **A#5** | 70 | Duell (Boss) | Schlagabtausch mit dem Boss |
| **F#6** | 78 | Finisher (Boss) | Aufladen und loslassen, der letzte Schlag gegen den Boss |

**Konter** (nur in Boss-Events: F#5, A#5, F#6):

| Note | MIDI | Bedeutung |
| --- | --- | --- |
| **C7** | 84 | Konter links |
| **D7** | 86 | Konter rechts |
| **E7** | 88 | Konter Zerstören |

**Finisher:** Im F#6-Abschnitt braucht es ein **langes E5 (länger als 1 Beat)**. Taste halten = aufladen, am Ende der Note loslassen.

Hat ein Song Boss-Events oder «Turm kippt», wählt das Spiel automatisch die Sturm-Landschaft, sonst den Wald.

---

## 5. Kamera und Stimmung (optional)

| Note | MIDI | Bedeutung |
| --- | --- | --- |
| **G5** | 67 | Drop: Kamera und Effekte auf voller Energie |
| **A5** | 69 | Aufbau: mittlere Energie |

Beide sind Abschnitts-Noten. Ohne sie bleibt die Kamera ruhig, in Events ist sie leicht angespannt.

---

## 6. Beatmap-Steuerung: Tempo und Kamera pro Abschnitt (optional)

Diese Abschnitts-Noten werden direkt in der Beatmap gesetzt. Ihre **Länge bestimmt den Abschnitt**; danach gelten wieder die Standardwerte. So kann der Map-Creator schnelle Songteile anpassen, ohne das Treffer-Timing oder Songtempo zu verändern.

**Blocktempo** – ein höherer Wert verkürzt die sichtbare Flugzeit: Die Klötze erscheinen später, fliegen schneller und überlappen dadurch weniger. Trefferzeit und Songtempo bleiben unverändert.

| Note | MIDI | Tempo |
| --- | --- | --- |
| **F7** | 89 | Eigener Wert über Velocity (siehe unten) |
| **F#7** | 90 | 1,25× |
| **G7** | 91 | 1,5× |
| **G#7** | 92 | 1,75× |
| **A7** | 93 | 2,0× |

Bei **F7** entspricht Velocity 100 dem Standardtempo 1,0×. Jede Velocity-Stufe darüber erhöht das Tempo um 0,1× (z. B. Velocity 115 = 2,5×; maximal Velocity 127 = 3,7×). Werte unter 100 bleiben bei 1,0×. So lässt sich das Tempo pro Abschnitt fein einstellen.

**Kamera-Abstand** – höhere Werte zoomen weiter heraus:

| Note | MIDI | Abstand |
| --- | --- | --- |
| **A#7** | 94 | 1,0× (Standard) |
| **B7** | 95 | 1,15× |
| **C8** | 96 | 1,3× |
| **C#8** | 97 | 1,45× |
| **D8** | 98 | 1,6× |

Die Abschnitte für Blocktempo und Kamera dürfen gleichzeitig aktiv sein. Abschnitte derselben Art sollen sich nicht überlappen. Ohne solche Noten bleibt das bisherige Verhalten erhalten.

## 7. Teaser: Boss-Vorzeichen (optional, rein optisch)

| Note | MIDI | Bedeutung |
| --- | --- | --- |
| **G6** | 79 | Schatten kreist weit hinten |
| **G#6** | 80 | Annäherung: Kamera schaut hoch, zwei Blitze |
| **A6** | 81 | Silhouette im Gewitter, zwei Blitze |
| **A#6** | 82 | Vorbeiflug quer über das Bild |
| **B6** | 83 | Riesiger Flügel rauscht vorbei, Bild wackelt |

Auch das sind Abschnitts-Noten: Die Länge bestimmt, wie lange die Animation dauert.

---

## 8. Checkliste vor dem Export

- [ ] Die Spur heisst «Chart», C5 = 60.
- [ ] Alle Abschnitts-Noten (Events, B5, G5/A5, Teaser, Tempo und Kamera) über den ganzen Abschnitt gezogen; Velocity auf F7 passend zum gewünschten Blocktempo setzen.
- [ ] Tempo- und Kamera-Abschnitte derselben Art überlappen sich nicht.
- [ ] In jedem Event liegen Spiel-Noten.
- [ ] C6 bis F6 nur im B5-Abschnitt.
- [ ] Konter nur in Boss-Events (F#5, A#5, F#6).
- [ ] Im Finisher ein langes E5.
- [ ] Keine Noten nach dem Ende des Songs.

Beim Import prüft das Spiel diese Punkte. Songs mit Fehlern bekommen in «Eigene Songs» ein ⚠, und die Fehler stehen mit Zeitangabe darunter.

Vorlage zum Starten: `assets/levels/chart-vorlage.mid`.
