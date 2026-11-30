/* ================= LEVEL-LISTE =================
   Neues Level: Song (OGG/WAV) nach assets/musik/, MIDI nach assets/levels/, hier eine Zeile ergänzen.
   id = Zahl fürs Menü, stimmung = "wald" oder "sturm", farbe = Menüknopf.
   akkorde = ein Akkord pro Takt, wiederholt ab Songbeginn (z.B. "Dm", "Bb", "F#m"). Damit passt die
   Platzhalter-Musik im Rush zum Song. Ohne akkorde spielt im Rush nur das Schlagzeug.
   tutorial = eine ferne Stimme führt durch (Texte in js/tutorial.js), und der Turm kann nicht einstürzen.
   info = kurze Beschreibung auf der Karte «Level wählen». boss = am Ende wartet ein Boss (eigener Wegpunkt, Boss-Kern).
   Reihenfolge = Weg auf der Karte von unten nach oben; die Baumgrenze liegt zwischen dem letzten "wald"- und dem ersten "sturm"-Level.
   Das Tutorial hat id 0 (Taste T oder 0). */
export const LEVELS = [
  { id: 0, titel: "TUTORIAL",    song: "assets/musik/tutorial.ogg",    midi: "assets/levels/tutorial.mid",    stimmung: "wald",  farbe: "#3d7d8c", akkorde: ["C", "G", "Am", "F"], tutorial: true, info: "EINE STIMME AUS DER FERNE" },
  { id: 1, titel: "WURZELWALD",  song: "assets/musik/wurzelwald.ogg",  midi: "assets/levels/wurzelwald.mid",  stimmung: "wald",  farbe: "#2f6f55", akkorde: ["Dm", "Bb", "F", "C"], info: "EINSTIEG · 100 BPM" },
  { id: 2, titel: "STURMGIPFEL", song: "assets/musik/sturmgipfel.ogg", midi: "assets/levels/sturmgipfel.mid", stimmung: "sturm", farbe: "#4c3f80", akkorde: ["Dm", "Bb", "F", "C"], boss: true, info: "SCHWER · 140 BPM" }
];
export const TUTORIAL = LEVELS.find(l => l.tutorial);
