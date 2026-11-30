# MIDI-Regelblatt – Charts für Resonance

So baust du in FL Studio (oder einem anderen Programm) ein MIDI, das Resonance als Level lesen kann.
Stand: Demo-Build 0.7.0. Die Belegung steht im Code in `js/midi.js` (`NOTE`).

---

## 1. Grundregeln

| Regel | Warum |
| --- | --- |
| Die Spur heisst **«Chart»** (oder es gibt nur eine Spur mit Noten). | Andere Spuren werden ignoriert. |
| **C5 = MIDI-Note 60** (wie in FL Studio). | Eine Oktave daneben = falsche Bedeutung. |
| Das Tempo im MIDI muss zum Song passen; der Song beginnt bei Takt 1. | Die Noten werden über das Tempo in Sekunden umgerechnet. |
| Audio und MIDI zusammen importieren (Hauptmenü → Eigene Songs). | Für mehrere Songs gleiche Dateinamen: `song.ogg` + `song.mid`. |

Es gibt zwei Arten von Noten:

- **Spiel-Noten**: Das ist ein Klotz oder Angriff, den man trifft. Die **Länge zählt nur bei Halte-Noten**.
- **Abschnitts-Noten** (Events, Doppelturm, Kamera, Teaser): **Die Länge ist der Abschnitt.** Ziehe sie über den ganzen Bereich, in dem das passieren soll.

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

## 6. Teaser: Boss-Vorzeichen (optional, rein optisch)

| Note | MIDI | Bedeutung |
| --- | --- | --- |
| **G6** | 79 | Schatten kreist weit hinten |
| **G#6** | 80 | Annäherung: Kamera schaut hoch, zwei Blitze |
| **A6** | 81 | Silhouette im Gewitter, zwei Blitze |
| **A#6** | 82 | Vorbeiflug quer über das Bild |
| **B6** | 83 | Riesiger Flügel rauscht vorbei, Bild wackelt |

Auch das sind Abschnitts-Noten: Die Länge bestimmt, wie lange die Animation dauert.

---

## 7. Checkliste vor dem Export

- [ ] Die Spur heisst «Chart», C5 = 60.
- [ ] Alle Abschnitts-Noten (Events, B5, G5/A5, Teaser) über den ganzen Abschnitt gezogen.
- [ ] In jedem Event liegen Spiel-Noten.
- [ ] C6 bis F6 nur im B5-Abschnitt.
- [ ] Konter nur in Boss-Events (F#5, A#5, F#6).
- [ ] Im Finisher ein langes E5.
- [ ] Keine Noten nach dem Ende des Songs.

Beim Import prüft das Spiel diese Punkte. Songs mit Fehlern bekommen in «Eigene Songs» ein ⚠, und die Fehler stehen mit Zeitangabe darunter.

Vorlage zum Starten: `assets/levels/chart-vorlage.mid`.
