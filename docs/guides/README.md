# PrizeBern-Anleitungen

Anleitungen für die PrizeBern-Website, Puzzel und die Inventur-Software. Jede Anleitung erklärt **eine Funktion** (zum Beispiel Arrival Check, Zuweisungsboard, BernTicket) für die Leute, die sie im Alltag benutzen. **Vorbild für alle Anleitungen ist GST-02 Arrival Check** (`content/02-gaeste/GST-02-arrival-check.md`): Aufbau, Ton, Länge und Skizzen so wie dort. Geschrieben wird in Markdown, daraus entstehen PDFs im gleichen Design. Die geplanten Anleitungen stehen in [KATALOG.md](KATALOG.md), die Gestaltungsregeln in [DESIGN.md](DESIGN.md).

```
docs/guides/
  content/          Markdown-Quellen, ein Ordner pro Themenbereich
    00-vorlage/     VOR-00: Muster mit allen Bausteinen
    _vorlage.md     leere Vorlage für neue Anleitungen
  _alt/             frühere Anleitungen nach Rollen (nur noch Quellmaterial, werden nicht gebaut)
  template/         guide.css (Seiten), screens.css (Bildschirm-Skizzen), fonts/ (Inter)
  tools/            build.mjs, topics.mjs (Themen und Farben), icons.mjs
  pdf/              Ergebnis: PDFs, Übersicht und index.json
```

## Bauen

Im Hauptordner des Repos (Node 20+, die Pakete aus `node_modules` genügen):

```
node docs/guides/tools/build.mjs            alle Anleitungen, Übersicht und index.json
node docs/guides/tools/build.mjs ZIM-02     nur Anleitungen, deren Code oder Dateiname "ZIM-02" enthält
node docs/guides/tools/build.mjs --html     zusätzlich das HTML in docs/guides/.html behalten
```

Die Schrift Inter liegt in `template/fonts` (SIL Open Font License). Die Icons der Skizzen liest der Build direkt aus den Icon-Dateien der Web-App.

## Eine neue Anleitung schreiben

1. `content/_vorlage.md` kopieren, in den Ordner des Themas legen und umbenennen, zum Beispiel `04-service/SRV-06-mein-thema.md`.
2. Kopf ausfüllen: `code`, `title`, `subtitle`, `topic`, `audience`, `where`, `device`, `version`, `updated`, `keywords`, `related`.
3. Den Aufbau aus GST-02 übernehmen: Einleitung, «In Kürze», bei Bedarf «Bevor du startest», ein Kapitel pro Aufgabe, «Wenn etwas nicht klappt», «Häufige Fragen».
4. Für jede wichtige Seite eine Bildschirm-Skizze zeichnen (Block ` ```screen `, siehe VOR-00 «Bildschirm-Skizzen»).
5. Bauen und das PDF ansehen.

### So schreibst du

Die Leserin steht an der Rezeption oder im Zimmer und will eine Aufgabe erledigen. Alles andere lässt du weg.

- **Keine Technik.** Keine Rechte, Rollen, Server, Schnittstellen, Feldnamen oder Regeln aus dem Code. Was nur Admins brauchen, gehört in eine ADM-Anleitung.
- **Kapitel sind Aufgaben.** Titel wie „Anreisen prüfen lassen“ oder „Gäste von Hand erledigen“, nicht „Die Laufseite“.
- **Wenig Nummern.** Höchstens 5 Schritte pro Liste, ein Handgriff pro Schritt. Höchstens 4 bis 5 Punkte pro Skizze, nur für das, was man für die Aufgabe braucht.
- **Kurze Absätze.** Höchstens drei Sätze. Was zusammengehört, steht zusammen.
- **Fett** nur für Beschriftungen aus der Software («Speichern»).
- **Tabellen klein.** „Wenn etwas nicht klappt“ höchstens 5 Zeilen, zwei Spalten: Problem und was du tust.
- Randfälle (abbrechen, mehrfach starten) kommen in „Häufige Fragen“.

### Bausteine

| Markdown | Ergebnis |
| --- | --- |
| `## In Kürze`, `## Wer macht was`, `## Bevor du startest` (vor dem ersten Kapitel) | Kästen im Überblick auf Seite 2 |
| `## Titel` | nummeriertes Kapitel |
| `1. **Schritt.** Text` | Schritt mit Nummer und Verbindungslinie |
| `> **Wichtig:** …` (auch Tipp, Hinweis, Beispiel, Ergebnis) | farbiger Hinweis-Kasten mit Symbol |
| `«Speichern»` | Beschriftung aus der Software, fett |
| `(A)` | Verweis auf Punkt A in der Skizze daneben |
| `«Service» › «Serviceanfragen»` | Menüweg |
| `{rot}`, `{grün}`, `{#3B6FA0}` | Farbfeld |
| `- [ ]` / `- [x]` | Checkliste |
| ` ```screen ` | Bildschirm-Skizze mit Punkten und Legende |
| `## Häufige Fragen` mit `### Frage?` | Fragen und Antworten |
| `---` | Seitenumbruch |

### Bildschirm-Skizzen

Ein Block ` ```screen ` hat drei Teile, getrennt durch `---`: Angaben (`title`, `url`, `device`, `height`, `width`, `theme`, `cover`), die Seite als HTML mit den Klassen aus `template/screens.css` und die Legende (`1: Text`). Punkte setzt `data-pin="A"` (Buchstaben, damit sie sich nicht mit den Schritt-Nummern mischen; Zahlen werden automatisch zu Buchstaben), die Lage `data-at="tl|tr|bl|br|l|r|c|in"`. Mehr als 5 Punkte meldet der Build als Warnung. Icons: `<i data-i="IconRooms"></i>` mit den Namen der App-Icons (`IconX`, `AreaIconX`) oder den Zusatz-Icons in `tools/icons.mjs`. Die erste Skizze kommt aufs Deckblatt, ausser eine andere hat `cover: ja`.

Stolperfallen bei Punkten:

- Ein Eltern-Element mit `overflow: hidden` (zum Beispiel `.card.flush`, Listen- und Tabellen-Hüllen) schneidet Punkte ab. Den Punkt dann an ein Element ausserhalb setzen.
- Punkte werden mit `::after` gezeichnet. Auf Elementen, die selbst `::after` nutzen (etwa ein Auswahlfeld mit Pfeil), verschwindet der Punkt. Das Element in ein `div` mit dem Punkt packen.
- Ein Punkt braucht gut 30 px freie Höhe. Bei kleinen Beschriftungen mit `data-at="r"` überlappt er sonst die Zeile darunter.
- Prüfe jede Seite im PDF. Der Build meldet abgeschnittene Inhalte nicht.

## Themen und Farben

Definiert in `tools/topics.mjs`. Jeder Themenbereich hat eine Farbe für Deckblatt, Kapitelnummern, Schritte und Punkte.

| Code | Thema | Farbe |
| --- | --- | --- |
| GRU | Grundlagen | `#334155` |
| GST | Gäste & Anreise | `#0E7490` |
| ZIM | Zimmer & Reinigung | `#15803D` |
| SRV | Service & Anliegen | `#C2410C` |
| SCH | Schicht & Team | `#7E2A73` |
| KUE | Küche & Frühstück | `#A16207` |
| PLN | Planung & Bewertungen | `#BE185D` |
| PUZ | Puzzel | `#1D4ED8` |
| INV | Inventur | `#7C2D12` |
| ADM | Administration | `#4D7C0F` |

## Suchindex (für Wissenssuche und KI)

Ein Gesamt-Build schreibt `pdf/index.json`: pro Anleitung Code, Titel, Untertitel, Thema, Rollen, Ort, Berechtigung, Stichwörter, verwandte Anleitungen, Kapitel, Seitenzahl, Pfade und den ganzen Text (inklusive Bildunterschriften und Legenden der Skizzen). Darauf lassen sich eine Stichwortsuche und ein KI-Assistent aufbauen, der mit Verweis auf die passende Anleitung antwortet. Die Markdown-Dateien passen ausserdem zum bestehenden Guides-Modul der Website (Markdown-Text, Titel, Kategorie).

## Auf der Website

Die Seite «Anleitungen» (`/r/guides`) zeigt alle PDFs aus `pdf/` nach Thema geordnet. Die API liest dafür `pdf/index.json` und liefert die PDFs nur an angemeldete Personen mit dem Recht, Anleitungen zu lesen (`GET /api/v1/guides/documents`, `GET /api/v1/guides/documents/:code/pdf`). Die Vorlage VOR-00 erscheint dort nicht.

Wer welche PDF sieht, legt ein Admin unter «Anleitungen: Zugriff» (`/a/guide-access`) pro Rolle fest. Ohne Einstellung sehen alle mit Leserecht eine Anleitung, ausser Anleitungen für Admins (Thema `admin` oder `audience: Admins`): die sehen zu Beginn nur Admins. Admins sehen immer alle. Gespeichert wird das in der Datenbank (`GuideDocumentAccess`), nicht in `index.json`.

So kommt eine neue oder geänderte Anleitung auf den Server:

1. Gesamt-Build ohne Filter laufen lassen (`node docs/guides/tools/build.mjs`). Nur er schreibt `index.json` neu.
2. Markdown, PDFs und `index.json` committen und mergen.
3. Auf dem Server wie gewohnt deployen. Für neue oder geänderte Anleitungen braucht es keine Migration. Liegt `docs/guides` dort an einem anderen Ort, zeigt die Umgebungsvariable `GUIDES_DIR` der API den Ordner.
