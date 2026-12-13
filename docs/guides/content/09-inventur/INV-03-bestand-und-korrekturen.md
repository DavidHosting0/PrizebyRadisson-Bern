---
code: INV-03
title: Bestand und Korrekturen
subtitle: Wie du den Lagerbestand prüfst, die Geschichte eines Artikels nachverfolgst und Bestände korrigierst oder als Entnahme für eine Kostenstelle buchst.
topic: inventur
audience: Lagerleitung, F&B, Bar
where: «Lager» › «Bestand»
device: Desktop oder Tablet
permission: Ansehen alle; Korrektur Administrator, F&B-Manager, Lagerleiter
version: 1.0
updated: 2026-12-12
keywords: Bestand, Lagerbestand, Lager, Korrektur, Entnahme, Kostenstelle, Mindestbestand, kritisch, Lagerwert, Export, CSV, Bewegungen, Verlauf
related: INV-02, INV-04, INV-12
---

Die Seite «Bestand» zeigt, was im Lager liegt, was es wert ist und wo es knapp wird. Von hier aus korrigierst du einzelne Bestände und buchst Entnahmen, zum Beispiel Ware, die von der Bar in die Küche geht. Jedes Hotel hat genau ein zentrales Lager; alle Artikel liegen dort.

## Die Bestandsliste

Öffne «Lager» › «Bestand». Unter dem Titel steht, wie viele Artikel im Lager sind und wie hoch der Lagerwert ist.

- **Suchen:** Das Feld «Name, Nummer oder Barcode» filtert sofort.
- **Warengruppe:** «Alle Warengruppen» lässt sich auf eine Gruppe einschränken.
- **Ansicht:** «Nach Warengruppe» gruppiert die Liste, «Als Liste» zeigt alles untereinander.
- **Zeilen:** Jede Zeile zeigt Bestand, «Min n» und «Soll n», «Ø EK-Preis» und «Letzte Buchung» (z. B. „heute 14:20“ oder „gestern“).

### Status der Artikel

| Status | Bedeutung |
| --- | --- |
| {rot} «Kritisch» | Unter 50 % vom Mindestbestand |
| {orange} «Niedrig» | Unter Mindestbestand |
| {grün} «In Ordnung» | Mindestbestand erreicht |

Über die Chips «Alle», «Kritisch», «Niedrig» und «In Ordnung» blendest du nur diese Artikel ein.

### Bestand exportieren

«Export» lädt die aktuelle Liste als CSV-Datei herunter (Name `bestand-JJJJ-MM-TT.csv`, getrennt mit Semikolon). Die Datei öffnet sich direkt in Excel.

## Die Geschichte eines Artikels

Klicke auf eine Zeile. Rechts öffnet sich «Artikel-Details» mit drei Reitern:

| Reiter | Inhalt |
| --- | --- |
| «Übersicht» | «Ø EK-Preis», «Wert», «Reserviert», «Verfügbar», «Lieferant», «Letzte Bewegung» |
| «Verlauf» | Alle Bewegungen: Verkauf, Wareneingang, Inventurkorrektur, Verlust / Waste, Rückgabe, Manuelle Buchung |
| «Lieferungen» | Jede Lieferung mit Lieferschein, Geliefert, Bestellt, EK-Preis, Beschädigt, Fehlend, Charge, MHD |

> **Hinweis:** Jede Änderung am Bestand erzeugt eine Bewegung im Verlauf. Es gibt keine stillen Änderungen; man sieht immer, wer wann was gebucht hat.

Unten im Panel stehen drei Knöpfe: «Korrektur», «Bestellen» (führt zu den Bestellungen) und «Artikel» (öffnet die Stammdaten).

## Einen Bestand korrigieren

Eine Korrektur brauchst du, wenn der Bestand zwischen zwei Inventuren offensichtlich falsch ist, zum Beispiel nach einem Zählfehler beim Wareneingang.

1. **Artikel öffnen.** Klicke in der Bestandsliste auf den Artikel.
2. **Korrektur wählen.** Klicke auf «Korrektur».
3. **Menge eingeben.** Trage unter «Menge (+/−)» ein, um wie viel sich der Bestand ändern soll: positiv für mehr, negativ für weniger.
4. **Grund angeben.** Schreibe in «Grund», warum du korrigierst. Ohne Eingabe wird „Manuelle Anpassung“ gespeichert.
5. **Kostenstelle wählen oder leer lassen.** Siehe nächster Abschnitt.
6. **Buchen.** Klicke auf «Anpassen».

Bei Flaschenartikeln gibst du die Menge in Flaschen ein; die Software zeigt dazu „Wird als … ml gebucht.“

## Korrektur oder Entnahme: die Kostenstelle

Das Feld «Kostenstelle» entscheidet, wie die Buchung in den Auswertungen erscheint.

| Auswahl | Wirkung in den Auswertungen |
| --- | --- |
| «Keine – nur Korrektur» | Zählt als **unerklärte** Änderung, wie eine Inventurdifferenz |
| Eine Kostenstelle, z. B. Küche | Zählt als **erklärte Entnahme** für diese Kostenstelle |

> **Beispiel:** Die Küche holt 2 Flaschen Weisswein zum Kochen. Buche −2 mit dem Grund „Kochwein“ und der Kostenstelle Küche. Damit landet der Verbrauch im Wareneinsatz der Küche und nicht als Verlust in der nächsten Inventur.

> **Wichtig:** Lass das Feld nur leer, wenn es wirklich eine Korrektur ist. Jede Entnahme ohne Kostenstelle erscheint später als unerklärter Verlust in den Inventurdifferenzen.

## Häufige Fragen

### Kann ich Ware zwischen Lagern umbuchen?

Nein. Jedes Hotel hat genau ein zentrales Lager, die Funktion „Lagertransfer“ ist ausgeschaltet. Zählzonen wie Keller oder Bar sind nur Bereiche für die Inventur, keine eigenen Lager.

### Warum ist der Bestand negativ?

Es wurde mehr ausgebucht als gebucht war, meistens weil ein Wareneingang fehlt. Prüfe den «Verlauf» des Artikels und buche den fehlenden Wareneingang nach. Die «Lagerbewertung» listet solche Artikel unter „Auffällige Bestände“.

### Wer darf korrigieren?

Standardmässig Administratoren, F&B-Manager und Lagerleiter. Das Bar-Team kann den Bestand ansehen, aber nicht korrigieren.
