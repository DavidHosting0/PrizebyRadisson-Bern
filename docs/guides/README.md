# PrizeBern-Anleitungen

Anleitungen für die PrizeBern-Website, Puzzel und die Inventur-Software. Jede Anleitung erklärt **eine Funktion** (zum Beispiel Arrival Check, Zuweisungsboard, BernTicket) für die Leute, die sie im Alltag benutzen. **Vorbild für alle Anleitungen ist GST-02 Arrival Check** (`content/02-gaeste/GST-02-arrival-check.md`): Aufbau, Ton, Länge und Skizzen so wie dort. Geschrieben wird in Markdown, daraus entstehen PDFs im gleichen Design. Die geplanten Anleitungen stehen in [KATALOG.md](KATALOG.md), die Gestaltungsregeln in [DESIGN.md](DESIGN.md).

```
docs/guides/
  content/          Markdown-Quellen, ein Ordner pro Themenbereich
    00-vorlage/     VOR-00: Muster mit allen Bausteinen
    _vorlage.md     leere Vorlage für neue Anleitungen
  content-en/       englische Fassungen, gleiche Ordner und Codes wie in content/
  _alt/             frühere Anleitungen nach Rollen (nur noch Quellmaterial, werden nicht gebaut)
  template/         guide.css (Seiten), screens.css (Bildschirm-Skizzen), fonts/ (Inter)
  tools/            build.mjs, topics.mjs (Themen und Farben), icons.mjs
  pdf/              Ergebnis: PDFs, Übersicht und index.json
    en/             englische PDFs, eigene Übersicht und eigenes index.json
```

## Bauen

Im Hauptordner des Repos (Node 20+, die Pakete aus `node_modules` genügen):

```
node docs/guides/tools/build.mjs            alle Anleitungen (Deutsch und Englisch), Übersichten und index.json
node docs/guides/tools/build.mjs ZIM-02     nur Anleitungen, deren Code oder Dateiname "ZIM-02" enthält
node docs/guides/tools/build.mjs --lang=en  nur eine Sprache (de oder en)
node docs/guides/tools/build.mjs --html     zusätzlich das HTML in docs/guides/.html behalten
```

Fehlt der Chromium von Playwright (Meldung „Executable doesn't exist“), zeigt `GUIDES_CHROMIUM_PATH` auf einen anderen Chromium, zum Beispiel `GUIDES_CHROMIUM_PATH=/opt/pw-browsers/chromium node docs/guides/tools/build.mjs`.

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

## Englische Fassungen

Für Mitarbeitende, die PrizeBern auf Englisch benutzen, gibt es englische Fassungen, zuerst für das Housekeeping. Eine englische Fassung ist meist eine Übersetzung der deutschen Anleitung mit demselben Code. Es gibt auch Anleitungen nur auf Englisch (zum Beispiel GRU-04 Horeca HERO); der Build meldet sie mit „there is no German guide with this code“, das ist dann gewollt.

- Quelle: `content-en/<Themenordner>/<CODE>-<englischer-name>.md`, zum Beispiel `content-en/03-zimmer/ZIM-03-cleaning-rooms.md`. Kopf wie im Deutschen; `code`, `topic`, `version` und `related` bleiben gleich.
- Aufbau 1:1 wie die deutsche Anleitung: gleiche Kapitel, Schritte, Tabellen, Skizzen und Punkte. Einfaches Englisch, kurze Sätze.
- Feste Überschriften: `## In short`, `## Before you start`, `## Who does what`, `## If something goes wrong`, `## Frequently asked questions`. Hinweise: `> **Important:**`, `**Tip:**`, `**Note:**`, `**Example:**`, `**Result:**`. Farbfelder auch englisch: `{red}`, `{green}`, `{grey}` …
- Beschriftungen («…») und Text in den Skizzen genau so, wie die App sie auf Englisch zeigt (`apps/web/messages/en.json`). Ist ein Text in der App fest auf Deutsch, bleibt er auch in der englischen Anleitung deutsch.
- Verweise mit Code (`see ZIM-04`) werden zum englischen Titel. Gibt es eine Anleitung nur auf Deutsch, steht ihr deutscher Titel mit „(in German)“.
- Ändert sich eine deutsche Anleitung, muss die englische Fassung nachgezogen werden.

Auf der Website sieht, wer die App auf Englisch eingestellt hat, die englische Fassung. Anleitungen ohne englische Fassung erscheinen dort auf Deutsch, mit dem Hinweis „In German“. Alle anderen Sprachen sehen die deutschen Anleitungen, dazu die Anleitungen, die es nur auf Englisch gibt (Hinweis „Nur auf Englisch“). Wer welche Anleitung sehen darf, gilt pro Code für beide Sprachen.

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

Ein Gesamt-Build schreibt `pdf/index.json` (und für die englischen Fassungen `pdf/en/index.json`): pro Anleitung Code, Titel, Untertitel, Thema, Rollen, Ort, Berechtigung, Stichwörter, verwandte Anleitungen, Kapitel, Seitenzahl, Pfade und den ganzen Text (inklusive Bildunterschriften und Legenden der Skizzen). Darauf lassen sich eine Stichwortsuche und ein KI-Assistent aufbauen, der mit Verweis auf die passende Anleitung antwortet. Die Markdown-Dateien passen ausserdem zum bestehenden Guides-Modul der Website (Markdown-Text, Titel, Kategorie).

## Auf der Website

Die Seite «Anleitungen» (`/r/guides`) zeigt alle PDFs aus `pdf/` nach Thema geordnet. Die API liest dafür `pdf/index.json` und liefert die PDFs nur an angemeldete Personen mit dem Recht, Anleitungen zu lesen (`GET /api/v1/guides/documents`, `GET /api/v1/guides/documents/:code/pdf`). Die Vorlage VOR-00 erscheint dort nicht.

Wer welche PDF sieht, legt ein Admin unter «Anleitungen: Zugriff» (`/a/guide-access`) pro Rolle fest. Ohne Einstellung sehen alle mit Leserecht eine Anleitung, ausser Anleitungen für Admins (Thema `admin` oder `audience: Admins`): die sehen zu Beginn nur Admins. Admins sehen immer alle. Gespeichert wird das in der Datenbank (`GuideDocumentAccess`), nicht in `index.json`.

So kommt eine neue oder geänderte Anleitung auf den Server:

1. Gesamt-Build ohne Filter laufen lassen (`node docs/guides/tools/build.mjs`). Nur er schreibt die `index.json` neu.
2. Markdown, PDFs und `index.json` committen und mergen.
3. Auf dem Server wie gewohnt deployen. Für neue oder geänderte Anleitungen braucht es keine Migration. Liegt `docs/guides` dort an einem anderen Ort, zeigt die Umgebungsvariable `GUIDES_DIR` der API den Ordner.
