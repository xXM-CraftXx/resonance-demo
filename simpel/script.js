/* =====================================================================
   STAPEL-RHYTHMUS (einfache Version)
   Aufbau: 1. Einstellungen  2. Muster  3. Elemente  4. Spielstand
           5. Funktionen  6. Events  7. Intervalle  8. Game Loop
   ===================================================================== */

/* ===== 1. Einstellungen ===== */

// Tempo des Songs "Wurzelwald" (aus der MIDI-Datei)
let bpm = 100;

// Ein Schritt = eine Achtelnote = eine halbe Zählzeit
let schrittZeit = 60000 / bpm / 2; // 300 Millisekunden

// So viele Schritte fällt ein Klotz von oben bis zur Zielzone
let vorlauf = 8;

// So viele Pixel fällt ein Klotz pro Uhr-Tick (ein Tick = 10 ms)
let tempo = 4;

// Hier ist ein Klotz genau in der Mitte der Zielzone (Abstand vom unteren Rand)
let zielHoehe = 300;

// Hier startet ein neuer Klotz: Ziel + Fallweg
// Fallweg = 8 Schritte * 30 Ticks pro Schritt * 4 Pixel = 960 Pixel
let startHoehe = zielHoehe + vorlauf * (schrittZeit / 10) * tempo;

// x-Position eines Klotzes in seiner Spur (Spur 130 breit, Klotz 72 breit)
let klotzX = 29;

// Der Turm
let klotzHoehe = 24; // so hoch ist ein Turmklotz
let turmBasis = 136; // Oberkante vom Sockel (vom unteren Rand)
let turmGrenze = 190; // höher darf die Turmspitze nicht sein, sonst fährt die Kamera mit (bleibt unter den Tastenschildern)

// Fehlerkosten (aus js/config.js der grossen Version)
let kostenVerpasst = 2; // qteCost: normaler Klotz verpasst
let kostenZerstoer = 3; // destroyCost: Zerstör-Klotz verpasst
let kostenFalsch = 2; // qteCost: falsche Taste gedrückt

/* ===== 2. Muster ===== */

// Ein Eintrag pro Schritt (Achtelnote). 8 Schritte = 1 Takt.
// "f" = Taste F, "j" = Taste J, "x" = Zerstör-Klotz (Leertaste), "" = Pause
// Einmalig aus assets/levels/wurzelwald.mid erzeugt.
let muster = [
  "", "", "", "", "", "", "", "", // Takt 1
  "", "", "", "", "", "", "", "", // Takt 2
  "f", "", "", "", "j", "", "", "", // Takt 3
  "f", "", "", "", "j", "", "", "", // Takt 4
  "f", "", "", "", "j", "", "", "", // Takt 5
  "f", "", "j", "", "f", "", "", "", // Takt 6
  "j", "", "", "", "", "", "", "", // Takt 7
  "f", "", "", "", "", "", "", "", // Takt 8
  "j", "", "f", "", "j", "", "", "", // Takt 9
  "x", "", "", "", "f", "", "j", "", // Takt 10
  "f", "", "", "", "", "", "", "", // Takt 11
  "j", "", "f", "", "j", "", "f", "", // Takt 12
  "x", "", "", "", "f", "", "j", "", // Takt 13
  "f", "f", "j", "", "", "", "", "", // Takt 14
  "x", "", "", "", "j", "", "f", "", // Takt 15
  "j", "j", "f", "", "f", "", "", "", // Takt 16
  "x", "", "", "", "f", "j", "f", "j", // Takt 17
  "f", "", "", "", "x", "", "", "", // Takt 18
  "j", "", "", "", "", "", "", "", // Takt 19
  "f", "", "j", "", "f", "", "", "", // Takt 20
  "", "", "", "", "", "", "", "", // Takt 21
  "f", "", "", "", "j", "", "", "", // Takt 22
  "x", "", "", "", "f", "", "j", "", // Takt 23
  "f", "", "", "", "x", "", "", "", // Takt 24
  "", "", "", "", "f", "", "j", "", // Takt 25
  "f", "j", "f", "", "", "", "", "", // Takt 26
  "x", "", "", "", "j", "", "", "", // Takt 27
  "", "", "", "", "f", "j", "f", "", // Takt 28
  "j", "", "", "", "x", "", "", "", // Takt 29
  "f", "", "", "", "", "", "", "", // Takt 30
  "j", "", "f", "", "j", "", "f", "", // Takt 31
  "j", "f", "", "", "j", "", "", "", // Takt 32
  "x", "", "", "", "", "", "", "", // Takt 33
  "", "", "", "", "", "", "", "", // Takt 34: Auslaufen, damit der letzte Klotz noch ankommt
  "ende"
];

/* ===== 3. HTML-Elemente auswählen ===== */

let playground = document.querySelector("#playground");
let welt = document.querySelector("#welt");
let turm = document.querySelector("#turm");
let zoneGut = document.querySelector("#zoneGut");
let zonePerfekt = document.querySelector("#zonePerfekt");
let verpasstLinie = document.querySelector("#verpasstLinie");
let meldung = document.querySelector("#meldung");
let punkteText = document.querySelector("#punkteText");
let comboText = document.querySelector("#comboText");
let turmText = document.querySelector("#turmText");
let titelBildschirm = document.querySelector("#titelBildschirm");
let endBildschirm = document.querySelector("#endBildschirm");
let startKnopf = document.querySelector("#startKnopf");
let nochmalKnopf = document.querySelector("#nochmalKnopf");
let endRang = document.querySelector("#endRang");
let endPunkte = document.querySelector("#endPunkte");
let endDetails = document.querySelector("#endDetails");

/* ===== 4. Spielstand ===== */

let spielLaeuft = false;
let schritt = 0; // welcher Eintrag im Muster ist als Nächstes dran
let uhrTicks = 0; // wie viele 10-ms-Ticks seit dem letzten Bild vergangen sind
let musik = null; // der Song, wird beim Start erstellt

let punkte = 0;
let combo = 0;
let besteCombo = 0;
let turmHoehe = 0; // Anzahl Klötze im Turm
let anzahlKloetze = 0; // so viele Klötze sind bisher gefallen
let perfektAnzahl = 0;
let gutAnzahl = 0;
let verpasstAnzahl = 0;
let gewicht = 0; // für den Rang: PERFEKT = 100, GUT = 70, verpasst = 0

let kamera = 0; // so weit ist die Welt gerade nach unten geschoben
let kameraZiel = 0; // so weit soll sie geschoben werden

/* ===== 5. Funktionen ===== */

// Punkte, Combo und Turmhöhe oben anzeigen
function anzeigeAktualisieren() {
  punkteText.textContent = "PUNKTE " + punkte;
  comboText.textContent = "COMBO " + combo;
  turmText.textContent = "TURM " + turmHoehe;
}

// Eine Meldung über der Zielzone zeigen (PERFEKT, GUT, VERPASST ...)
function meldungZeigen(text, farbe) {
  meldung.textContent = text;
  meldung.style.color = farbe;
}

// Kamera: Ist die Turmspitze zu hoch, wird die Welt nach unten geschoben
function kameraBerechnen() {
  let turmSpitze = turmBasis + turmHoehe * klotzHoehe;
  if (turmSpitze > turmGrenze) {
    kameraZiel = turmSpitze - turmGrenze;
  } else {
    kameraZiel = 0;
  }
}

// Einen neuen fallenden Klotz in der passenden Spur erstellen
function klotzErstellen(spur) {
  let klotz = document.createElement("img");
  klotz.classList.add("klotz");
  klotz.classList.add("gameobject");
  klotz.classList.add("spur-" + spur);

  // Zerstör-Klötze sehen anders aus
  if (spur == "x") {
    klotz.src = "assets/destroy.png";
  } else {
    klotz.src = "assets/normal.png";
  }

  // Der Klotz kommt direkt in seine Spur, z. B. in #bahn-f
  let bahn = document.querySelector("#bahn-" + spur);
  bahn.appendChild(klotz);
  setPosition(klotz, klotzX, startHoehe);
  anzahlKloetze += 1;
}

// Wird alle 300 ms aufgerufen: nächsten Eintrag im Muster lesen
function naechsterSchritt() {
  // Rotes Aufblinken und leuchtende Spuren vom letzten Schritt ausschalten
  playground.classList.remove("blitz");
  document.querySelectorAll(".bahn").forEach(function (bahn) {
    bahn.classList.remove("leuchten");
  });

  // Countdown bis die Musik startet (Musik startet bei Schritt 8)
  if (schritt == 2) {
    meldungZeigen("3", "#ffffff");
  } else if (schritt == 4) {
    meldungZeigen("2", "#ffffff");
  } else if (schritt == 6) {
    meldungZeigen("1", "#ffffff");
  }

  // Die Musik startet erst, wenn der erste Klotz die Zielzone erreichen kann
  if (schritt == vorlauf) {
    musik.play(); // Ausnahme: nicht im Modul, nur für die Musik
    meldungZeigen("LOS!", "#ffe066");
  }

  // Nächsten Eintrag im Muster lesen
  let eintrag = muster[schritt];
  if (eintrag == "ende") {
    spielEnde();
  } else if (eintrag != "") {
    klotzErstellen(eintrag);
  }

  schritt += 1;
}

// Einen Klotz oben auf den Turm setzen
function turmKlotzHinzufuegen() {
  turmHoehe += 1;

  let turmKlotz = document.createElement("img");
  turmKlotz.src = "assets/normal.png";
  turmKlotz.classList.add("turmklotz");
  turmKlotz.classList.add("gameobject");
  // Jeder Turmklotz bekommt eine eigene Klasse, z. B. "turm-5",
  // damit wir später genau den obersten wieder finden
  turmKlotz.classList.add("turm-" + turmHoehe);

  // Position im Turm: 24 Pixel über dem Sockel, dann jeder Klotz 24 Pixel höher
  turm.appendChild(turmKlotz);
  setPosition(turmKlotz, 24, turmHoehe * klotzHoehe);
  kameraBerechnen();
}

// Den obersten Klotz vom Turm entfernen
function einenKlotzVerlieren() {
  if (turmHoehe > 0) {
    let obersterKlotz = document.querySelector(".turm-" + turmHoehe);
    obersterKlotz.remove();
    turmHoehe -= 1;
    kameraBerechnen();
  }
}

// Mehrere Klötze verlieren (höchstens 3)
function kloetzeVerlieren(anzahl) {
  if (anzahl >= 1) {
    einenKlotzVerlieren();
  }
  if (anzahl >= 2) {
    einenKlotzVerlieren();
  }
  if (anzahl >= 3) {
    einenKlotzVerlieren();
  }
}

// Treffer: Punkte, Combo und Turm
function treffer(klotz, spur, bewertung) {
  klotz.remove();
  combo += 1;
  if (combo > besteCombo) {
    besteCombo = combo;
  }

  if (bewertung == "perfekt") {
    punkte += 100 + combo;
    gewicht += 100;
    perfektAnzahl += 1;
    meldungZeigen("PERFEKT", "#ffe066");
  } else {
    punkte += 70;
    gewicht += 70;
    gutAnzahl += 1;
    meldungZeigen("GUT", "#9be8b0");
  }

  // Zerstör-Klötze werden zerstört, normale Klötze kommen auf den Turm
  if (spur != "x") {
    turmKlotzHinzufuegen();
  }

  anzeigeAktualisieren();
}

// Fehler: Combo weg, Klötze verlieren, rot aufblinken
function fehler(text, kosten) {
  combo = 0;
  kloetzeVerlieren(kosten);
  meldungZeigen(text, "#ff6060");
  playground.classList.add("blitz");
  anzeigeAktualisieren();
}

// Ein Klotz ist an der Zielzone vorbeigefallen
function verpasst(klotz, kosten) {
  klotz.remove();
  verpasstAnzahl += 1;
  fehler("VERPASST", kosten);
}

// Prüfen, ob ein Klotz einer Spur die rote Linie berührt
function verpassteSuchen(spur, kosten) {
  document.querySelectorAll(".spur-" + spur).forEach(function (klotz) {
    if (isColliding(klotz, verpasstLinie)) {
      verpasst(klotz, kosten);
    }
  });
}

// Eine Spieltaste wurde gedrückt
function tasteGedrueckt(spur) {
  // Die Spur kurz aufleuchten lassen
  document.querySelector("#bahn-" + spur).classList.add("leuchten");

  // Wie viele Klötze (egal welche Spur) sind gerade in der Zielzone?
  let imZiel = 0;
  document.querySelectorAll(".klotz").forEach(function (klotz) {
    if (isColliding(klotz, zoneGut)) {
      imZiel += 1;
    }
  });

  // Klotz in der eigenen Spur suchen (nur einer pro Tastendruck)
  let getroffen = false;
  document.querySelectorAll(".spur-" + spur).forEach(function (klotz) {
    if (getroffen == false) {
      if (isColliding(klotz, zonePerfekt)) {
        getroffen = true;
        treffer(klotz, spur, "perfekt");
      } else if (isColliding(klotz, zoneGut)) {
        getroffen = true;
        treffer(klotz, spur, "gut");
      }
    }
  });

  // Nichts getroffen, aber ein anderer Klotz war im Ziel: falsche Taste
  if (getroffen == false) {
    if (imZiel > 0) {
      fehler("FALSCHE TASTE", kostenFalsch);
    }
  }
}

// Alle Klötze entfernen (fallende und Turm)
function alleKloetzeEntfernen() {
  document.querySelectorAll(".klotz").forEach(function (klotz) {
    klotz.remove();
  });
  document.querySelectorAll(".turmklotz").forEach(function (klotz) {
    klotz.remove();
  });
}

// Neues Spiel starten
function spielStarten() {
  if (spielLaeuft == false) {
    alleKloetzeEntfernen();

    // Spielstand zurücksetzen
    schritt = 0;
    uhrTicks = 0;
    punkte = 0;
    combo = 0;
    besteCombo = 0;
    turmHoehe = 0;
    anzahlKloetze = 0;
    perfektAnzahl = 0;
    gutAnzahl = 0;
    verpasstAnzahl = 0;
    gewicht = 0;
    kameraBerechnen();

    // Ausnahme: nicht im Modul, nur für die Musik
    musik = new Audio("assets/wurzelwald.ogg");

    titelBildschirm.style.display = "none";
    endBildschirm.style.display = "none";
    meldungZeigen("BEREIT?", "#ffffff");
    anzeigeAktualisieren();
    spielLaeuft = true;
  }
}

// Spiel fertig: Rang ausrechnen und Endbildschirm zeigen
function spielEnde() {
  spielLaeuft = false;
  musik.pause(); // Ausnahme: nicht im Modul, nur für die Musik

  // Rang-Grenzen aus js/config.js: S 95 %, A 90 %, B 80 %, C 70 %, sonst D
  // Statt gewicht / anzahlKloetze >= 95 rechnen wir gewicht >= anzahlKloetze * 95
  let rang = "D";
  if (perfektAnzahl == anzahlKloetze) {
    rang = "S+";
  } else if (gewicht >= anzahlKloetze * 95) {
    rang = "S";
  } else if (gewicht >= anzahlKloetze * 90) {
    rang = "A";
  } else if (gewicht >= anzahlKloetze * 80) {
    rang = "B";
  } else if (gewicht >= anzahlKloetze * 70) {
    rang = "C";
  }

  endRang.textContent = rang;
  endPunkte.textContent = "PUNKTE " + punkte + "   TURM " + turmHoehe;
  endDetails.textContent =
    "Perfekt " + perfektAnzahl + "  ·  Gut " + gutAnzahl + "  ·  Verpasst " + verpasstAnzahl + "  ·  Beste Combo " + besteCombo;
  endBildschirm.style.display = "flex";
  meldungZeigen("", "#ffffff");
}

/* ===== 6. Events ===== */

startKnopf.addEventListener("click", function () {
  spielStarten();
});

nochmalKnopf.addEventListener("click", function () {
  spielStarten();
});

// Tasten: F, J und Leertaste (auch grosses F und J, falls Caps Lock an ist)
document.addEventListener("keydown", function (event) {
  if (spielLaeuft == true) {
    let spur = "";
    if (event.key == "f") {
      spur = "f";
    } else if (event.key == "F") {
      spur = "f";
    } else if (event.key == "j") {
      spur = "j";
    } else if (event.key == "J") {
      spur = "j";
    } else if (event.key == " ") {
      spur = "x";
    }

    if (spur != "") {
      tasteGedrueckt(spur);
    }
  }
});

/* ===== 7. Intervalle ===== */

// Rhythmus: alle 300 ms den nächsten Schritt im Muster lesen
setInterval(function () {
  if (spielLaeuft == true) {
    naechsterSchritt();
  }
}, schrittZeit);

// Uhr: alle 10 ms einen Tick zählen.
// So fallen die Klötze auf jedem Bildschirm gleich schnell (60 Hz oder 144 Hz).
setInterval(function () {
  if (spielLaeuft == true) {
    uhrTicks += 1;
  }
}, 10);

/* ===== 8. Game Loop ===== */

function gameLoop() {
  if (spielLaeuft == true) {
    // So weit fallen die Klötze seit dem letzten Bild
    let weg = uhrTicks * tempo;
    uhrTicks = 0;

    // Alle fallenden Klötze nach unten bewegen
    document.querySelectorAll(".klotz").forEach(function (klotz) {
      moveElement(klotz, 0, -weg);
    });

    // Verpasste Klötze suchen
    verpassteSuchen("f", kostenVerpasst);
    verpassteSuchen("j", kostenVerpasst);
    verpassteSuchen("x", kostenZerstoer);
  }

  // Kamera: die Welt langsam (2 Pixel pro Bild) zum Ziel schieben
  if (kamera < kameraZiel) {
    kamera += 2;
  } else if (kamera > kameraZiel) {
    kamera -= 2;
  }
  setPosition(welt, 0, -kamera);

  window.requestAnimationFrame(gameLoop);
}

gameLoop();
