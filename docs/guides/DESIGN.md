# Design der Anleitungen

Gilt für alle PDFs aus `docs/guides`. Wenn CSS und dieses Dokument auseinanderlaufen, gilt dieses Dokument.

**Abgenommenes Vorbild:** GST-02 Arrival Check (Stand 12.12.2026, 7 Seiten). Deckblatt, Seitenaufbau, Skizzen, Punkte und Ton aller neuen Anleitungen richten sich danach. Weicht eine Anleitung davon ab, wird sie angeglichen, nicht das Vorbild.

## Ausgangslage

- **Was:** Gedruckte und am Bildschirm gelesene A4-Anleitungen (PDF) für die interne Hotel-Software PrizeBern, Puzzel und die Inventur.
- **Für wen:** Mitarbeitende an Rezeption, im Housekeeping, in Küche und Technik und Admins. Unterschiedliche Erfahrung mit Software, oft unter Zeitdruck.
- **Ziel:** Eine Funktion ohne Hilfe benutzen können. Schnell die richtige Stelle auf dem Bildschirm finden.
- **Eigenschaften:** klar, handfest, ruhig, zeitgemäss, genau.
- **Richtung (vom Auftraggeber gewählt):** „Produkt-Doku“, wie moderne Software-Hilfe: viel Weissraum, die gleiche Schrift wie die App, grosse Bildschirm-Skizzen im Mittelpunkt.

## Erkennungszeichen

Die Software selbst ist das Bild. Jede Anleitung zeigt die echten Seiten der App als gezeichnete Skizzen im dunklen App-Design, mit nummerierten Punkten in der Themenfarbe und einer Legende. Auf dem Deckblatt liegt die wichtigste Seite gross auf der Themenfarbe und wird vom Seitenrand angeschnitten.

## Schrift

- **Inter** für alles (400, 500, 600, 700), weil die App Inter verwendet. Titel mit engerer Laufweite (−0.02 bis −0.03 em), Text normal.
- **Cascadia Mono** (Ersatz Consolas) für Codes wie `ZIM-02`, Adressen und Nummern im Inhaltsverzeichnis.
- Schriftgrade (Verhältnis ungefähr 1,25): Text 9,4 pt · Lead und h3 10,6 pt · h2 15,5 pt · Seitentitel 19 pt · Deckblatt 33 pt.

## Farbe

- Neutrale Töne (Slate): Text `#1e293b`, zweitrangig `#475569`, Linien `#e2e8f0`, Flächen `#f8fafc`.
- Eine Themenfarbe pro Bereich (siehe `tools/topics.mjs`). Daraus abgeleitet: dunkel (28 % Schwarz), Tönung (93 % Weiss), Tönung 2 (82 % Weiss).
- Verteilung etwa 70 % neutral, 25 % Skizzen im App-Dunkel, 5 % Themenfarbe (Kapitelnummern, Schritte, Punkte, Deckblatt).
- Signalfarben nur mit Bedeutung: Wichtig `#b42318`, Ergebnis `#067647`. Status immer mit Farbfeld **und** Namen.

## Formen und Abstände

- Zwei Radien: 1,2 mm (Tasten, Kapitelnummer, Farbfelder) und 2,4 mm (Kästen, Tabellen, Skizzen). Geräterahmen sind die Ausnahme.
- Ein Kantenprinzip: feine Kontur. Schatten nur für die Skizze auf dem Deckblatt.
- Abstände: eng innerhalb einer Gruppe (1–2 mm), grosszügig zwischen Kapiteln (11 mm). Alles volle Breite (172 mm).

## Seiten

- **Deckblatt:** Themenfarbe vollflächig, oben links das Prize-by-Radisson-Logo in Weiss, darunter Thema, Titel, Untertitel und eine ruhige Zeile „Für die Rezeption · Stand …“, darunter die Skizze. Kein Code, keine Kästchen mit Eckdaten, keine Lesezeit. Ohne Skizze steht dort das Inhaltsverzeichnis.
- **Codes** wie GST-04 gibt es nur in Dateinamen und im Suchindex. Im Text wird „siehe GST-04“ automatisch zu „siehe Anleitung „BernTicket““, die Kopfzeile zeigt nur den Titel.
- **Seite 2:** Überblick mit Einleitung und den Kästen „In Kürze“, „Wer macht was“, „Bevor du startest“. Rechts eine Spalte mit Eckdaten, Inhalt und „Siehe auch“.
- **Kapitel:** Überschrift ohne Nummer. Schritte als Zeitstrahl mit Nummern, Hinweise als getönte Kästen mit Symbol, Tabellen mit feiner Kontur. Text, Listen, Hinweise und Tabellen haben alle die volle Breite.
- **Nummern:** Nur Schritte haben Zahlen (gefüllte Kreise). Punkte in Skizzen sind Buchstaben in einem Ring, im Text als (A) verlinkt. Keine Kapitel- und keine Abbildungsnummern.
- **Seitenumbruch:** Absätze, Listen, Schrittfolgen, Tabellen, Hinweise und Skizzen werden nie getrennt. Ein Absatz, der eine Liste, Tabelle oder Skizze einleitet, bleibt bei ihr. Ein Kapitel, das auf eine Seite passt, rutscht ganz auf die nächste Seite.
- **Beschriftungen aus der App:** fett, ohne Kästchen.
- **Kopf und Fuss:** Code und Titel, Thema in Farbe, Hotel und Stand, Seitenzahl.

## Skizzen

- Gezeichnet in den Pixelmassen der App (`template/screens.css`), beim Bauen passend skaliert.
- Desktop im Browserfenster, Handy im Gerät mit Legende daneben, Tablet und Seitenpanel eigene Rahmen.
- Nur erfundene Namen und Zahlen.

## Prüfung gegen den KI-Look (12.12.2026)

| Prüfpunkt | Ergebnis |
| --- | --- |
| Lila/Indigo-Verläufe, Verlaufstext, Glas-Effekte | keine |
| Symbol-Kachel über Überschrift, Karten-Raster als einzige Struktur | keine |
| Seitliche Farbbalken an Kästen | entfernt (Version 1 hatte sie) |
| Kontur und weicher Schatten am selben Element | nein, nur Kontur; Schatten nur Deckblatt |
| Dekorative Rasterlinien | entfernt |
| Radius über 16 px | nein |
| Echte Produktbilder statt Stock oder Illustration | ja, gezeichnete App-Seiten |
| Inter als Hauptschrift | bewusst gewählt (gleiche Schrift wie die App, Wunsch des Auftraggebers) |

## Änderungen

- 2.2 (12.12.2026): GST-02 vom Auftraggeber als perfekt abgenommen und zum Vorbild erklärt. Neues Deckblatt (Logo, Zeile „Für … · Stand …“, kein Code, keine Eckdaten). Punkte lassen sich mit `data-at="b"` / `"t"` unter oder über ein Element setzen, damit sie nie auf Text liegen.
- 2.1 (12.12.2026): Nach Rückmeldung „zu technisch, zu viele Nummern, schlechte Umbrüche“: keine Kapitelnummern, Punkte als Buchstaben, Beschriftungen fett statt Kästchen, nichts wird über Seiten getrennt, Inhalt ohne Technik.
- 2.0 (12.12.2026): Neues Design „Produkt-Doku“, Anleitungen nach Funktion statt Rolle, Bildschirm-Skizzen, Überblicksseite.
- 1.0 (12.12.2026): Erste Fassung mit Bahnschrift und Randspalte.
