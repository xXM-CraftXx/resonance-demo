/* ================= EINSTELLUNGEN: Timing, Fehlerkosten, Auflösung, Ränge ================= */
export const CFG = {
  version: "Demo-Build 0.9.0",                  // steht oben rechts in den Menüs; bei jeder verteilten Demo erhöhen
  perfect: 0.050, good: 0.100, window: 0.160,   // Sekunden
  release: 0.200,                               // Toleranz beim Loslassen (Finisher)
  approach: 1.4,                                // so lange ist ein Klotz oder Angriff unterwegs
  destroyCost: 3, qteCost: 2, finisherCost: 4,  // verlorene Klötze bei Fehlern
  /* Boss: Jeder getroffene Angriff im Bosskampf kostet ihn ein Leben, der Finisher viele.
     Besiegt ist er erst, wenn alle Leben weg sind; sonst flieht er (Level trotzdem geschafft, aber kein Boss-Kern). */
  boss: {
    finisher: 0.35,                             // Schaden des Finishers, im Verhältnis zu allen anderen Boss-Angriffen (0.35 = 35 %)
    leben: 0.85                                 // Lebenspunkte = so viel vom möglichen Schaden (0.85: etwa 15 % darf man verfehlen)
  },
  /* Quicktime-Events: wie stark sie sich anfühlen (jeweils 0 = aus) */
  event: {
    daempfen: 1,                                // Musik klingt beim Start eines Events kurz dumpf (etwa einen halben Takt)
    abdunkeln: 0.6,                             // Welt wird im Event dunkler, die Mitte bleibt hell (braucht Licht-Effekte)
    warnung: 1,                                 // Gegner holt aus, Licht und «Ansaug»-Ton, bevor ein Angriff losfliegt
    ausholen: 0.3,                              // so viele Sekunden vor dem Wurf beginnt das Ausholen
    hitstop: 0.05,                              // Perfekt im Event: Bild steht so viele Sekunden still (Musik läuft weiter)
    wackeln: 1,                                 // Treffer am Turm: Turm wackelt in Schlagrichtung, Klötze fallen herunter
    taumeln: 1                                  // Konter und letzter Schlag: Gegner taumelt
  },
  missLimit: 5,                                // Fehler in Folge, dann stürzt der Turm ein (0 = aus)
  comboSteps: [10, 25, 50],                     // Kombo-Sounds; nach der letzten Stufe alle 25 erneut
  perfectSteps: [0, 2, 4, 7, 9, 12],            // Perfekt-Sound in der Kombo: Halbtöne pro Stufe, die letzte bleibt
  rushAt: 10,                                   // so viele Perfekt in Folge starten den Rush (0 = aus)
  rushBeats: 16,                                // Länge in Beats, auch die Obergrenze beim Verlängern
  rushExtend: 1,                                // Beats, die jedes weitere Perfekt anhängt
  rushScore: 2,                                 // Punkte-Faktor im Rush
  rushVolume: 1,                                // Lautstärke der zusätzlichen Rush-Spur (1 = normal, 0 = aus)
  rushPump: 0.65,                               // so stark duckt sich der Song im Rush auf jeden Beat (0 = aus, höchstens 0.9)
  rushBass: 6,                                  // Bass-Anhebung des Songs im Rush in dB (0 = aus)
  impactLength: 1,                              // Dauer der Impact Frames (1 = normal, 1.5 = länger, 0 = aus)
  impactGap: 0.4,                               // Mindestabstand in Sekunden, bitte nicht unter 0.35 (Blitzlicht)
  impactColors: { hit: ["#07070d", "#f4fbff"], damage: ["#14000a", "#ff3355"] },   // [dunkel, hell]
  holdBeats: 1,                                 // MIDI: länger als so viele Beats = Halte-Klotz
  growPerBeat: 1,                               // Halte-Klotz: Etagen pro gehaltenem Schlag (mindestens 2)
  chargeVolume: 1,                              // Lautstärke des Ladegeräuschs (0 = aus, 2 = doppelt)
  towerX: 3.4,                                  // Doppelturm: Abstand jedes Turms von der Mitte
  fxRender: [384, 216],                         // Pixelraster der Effekte, kleiner = gröber
  /* Licht (Einstellungen › Bild › Licht-Effekte). Farbe und Stärke pro Level stehen in js/world.js bei THEMES. */
  licht: {
    strahlen: 1,                                // Lichtstrahlen von der Sonne im Himmelsbild (0 = aus)
    strahlenLaenge: 0.85,                       // wie weit die Strahlen reichen (0.5 kurz, 1 lang)
    leuchten: 0.6,                              // Leuchten von Neon-Bäumen, Blitzen und Geschossen (Klötze leuchten nie)
    vignette: 0.25,                             // dunkle Bildränder (0 = aus)
    lichter: 1,                                 // Stärke der dynamischen Lichter (Steine, Treffer, Kugeln, Blitze; 0 = aus)
    kloetze: 0.5,                               // wie stark Klötze vom Licht beeinflusst werden (0 = gar nicht, 1 = voll)
    relief: 3                                   // wie plastisch das Licht die Pixel modelliert (0 = flach)
  },
  maxHeight: 1080,                              // Obergrenze für die Auflösung der Welt (1080 = genau 6-fach scharf; 720 für schwache Geräte)
  weight: { perfect: 100, good: 70, ok: 40, miss: 0 },
  ranks: [["S", 95], ["A", 90], ["B", 80], ["C", 70], ["D", 0]]
};
