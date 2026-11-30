/* ================= TUTORIAL: was die Stimme aus der Ferne sagt =================
   Niemand ist zu sehen: eine ferne Stimme (das Echo des Berges) sagt nur ein paar Worte.
   Die Bedienung erklären die Tasten-Hinweise, die genau beim ersten Klotz jeder Art erscheinen (js/tutor.js).
   takt = ab diesem Takt sichtbar, bis = ab diesem Takt wieder weg (1 Takt = 4 Schläge = 2,4 s bei 100 BPM).
   Wer hier Takte ändert, muss auch das Chart anpassen: werkzeuge/tutorial-erzeugen.mjs (erzeugt MIDI und Platzhalter-Song neu).
   Im Tutorial gibt es keine Gegner: im Quicktime-Event wirft das Echo (ein schwebendes Licht) zum Training. */
export const LINES = [
  { takt: 1,  bis: 3,  text: "… hörst du das?" },
  { takt: 3,  bis: 5,  text: "Der Berg hat einen Herzschlag." },
  { takt: 9,  bis: 11, text: "Rechts geht auch. Erstaunlich, nicht?" },
  { takt: 13, bis: 15, text: "Bleib im Takt. Der Berg mag Pünktlichkeit." },
  { takt: 19, bis: 21, text: "Rot gehört nicht zu dir. Weg damit." },
  { takt: 25, bis: 27, text: "Manche Töne wollen gehalten werden." },
  { takt: 31, bis: 33, text: "Zwei Hälften. Ein Klang." },
  { takt: 37, bis: 39, text: "Zehnmal im Einklang … und alles leuchtet." },
  { takt: 39, bis: 41, text: "Jetzt zwei Stimmen. Keine Panik." },
  { takt: 50, bis: 52, text: "Etwas kommt auf dich zu. Antworte ihm." },
  { takt: 57, bis: 59, text: "Nicht schlecht. Ab jetzt zählt es." },
  { takt: 77, bis: 80, text: "Der Gipfel ruft. Hoffentlich hast du gute Schuhe." }
];
/* Tasten-Hinweise: Wort unter der Taste, beim ersten Klotz jeder Art (ZAHL = wie viele Klötze den Hinweis bekommen) */
export const PROMPTS = { F: "LINKS", J: "RECHTS", D: "AUSSEN", K: "AUSSEN", X: "ZERSTÖREN", halten: "HALTEN", halb: "HALB" };
export const PROMPT_COUNT = 2;
export const FREE_FROM = 59;                          // ab diesem Takt: «Jetzt du!», alles gemischt, keine Hinweise mehr
/* Ab welchem Takt eine Anzeige erscheint: Schritt für Schritt.
   Vorher zählt sie auch nicht (keine Punkte, kein Rush). Der Rang bewertet nur «Jetzt du!». */
export const SHOW = { hoehe: 9, punkte: 13, rush: 37, rang: 57 };
