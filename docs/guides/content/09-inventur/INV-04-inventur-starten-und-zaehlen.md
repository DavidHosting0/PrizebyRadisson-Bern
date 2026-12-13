---
code: INV-04
title: Eine Inventur starten und zählen
subtitle: Von der richtigen Inventurart über Zählzonen bis zur letzten gezählten Position – so läuft eine Inventur am PC ab.
topic: inventur
audience: Lagerleitung, F&B, Bar
where: «Lager» › «Inventur»
device: Desktop oder Tablet, zum Zählen auch Handy
permission: Starten und zählen Administrator, F&B-Manager, Lagerleiter, Bar
version: 1.0
updated: 2026-12-12
keywords: Inventur, Stocktake, Zählung, Bestandsaufnahme, Stichtagsinventur, Teilinventur, permanente Inventur, ABC, Zone, Blindzählung, Barcode, Flaschen, Füllstand, Zählliste
related: INV-05, INV-06, INV-12
---

Bei einer Inventur wird gezählt, was physisch im Lager ist. Die Software vergleicht die Zählung mit dem Buchbestand, zeigt die Differenzen und korrigiert beim Abschluss den Bestand. Diese Anleitung beschreibt den ersten Teil: eine Inventur anlegen und vollständig zählen. Prüfen und Abschliessen erklärt INV-06, das Zählen mit dem Handy INV-05.

## Wer was darf

| Aufgabe | Standardmässig erlaubt für |
| --- | --- |
| Inventur starten | Administrator, F&B-Manager, Lagerleiter, Bar |
| Zählen, «Zur Prüfung», «Zurück zum Zählen» | Administrator, F&B-Manager, Lagerleiter, Bar |
| Prüfen, Gründe erfassen, abschliessen, stornieren | Administrator, F&B-Manager, Lagerleiter |
| Grosse Differenzen endgültig freigeben | Administrator, Konzern |

> **Hinweis:** Das Bar-Team zählt **blind**: Es sieht weder Systemmenge noch Differenz. Das ist gewollt und verhindert, dass man „auf den Sollwert hin“ zählt.

## Die Seite Inventur

Öffne «Lager» › «Inventur». Oben stehen drei Kennzahlen: «Offen / in Arbeit», «Abgeschlossen» und «Turnus» mit dem Hinweis „Empfohlen: alle 3 Monate“.

### Fällige Inventuren

Plant der Konzern regelmässige Inventuren, erscheinen sie unter «Fällige Inventuren – Vom Konzern geplant» mit «fällig bis …» und dem Knopf «Inventur starten» oder «Öffnen».

| Status | Bedeutung |
| --- | --- |
| {grau} «Geplant» | Kommt noch, noch nicht fällig |
| {orange} «Fällig» | Jetzt zählen |
| {rot} «Überfällig» | Frist inklusive Nachfrist ist vorbei |
| {blau} «In Zählung» | Inventur läuft |
| {lila} «In Prüfung» | Zählen beendet, wird geprüft |
| {grün} «Abgeschlossen» | Erledigt |

Pro Periode gibt es nur eine Inventur. Versuchst du eine zweite zu starten, meldet die Software „Für diese Periode gibt es schon eine Inventur.“

### Laufende Inventuren und Archiv

- **«Laufende Inventur»** zeigt jede offene Inventur mit Status, Art, «Begonnen», Fortschritt („x/y gezählt“) und Anzahl Differenzen. Mögliche Zusatzzeichen: „n nachzählen“, «Wartet auf Direktion» und die Warnung „Offen seit über 14 Tagen“.
- **«Inventurarchiv»** listet abgeschlossene und stornierte Inventuren nach Jahr.

## Eine neue Inventur anlegen

1. **Startbereich finden.** Scrolle zu «Neue Inventur anlegen».
2. **Inventurart wählen.** Wähle eine der drei Karten unter «Inventurart» (siehe Tabelle).
3. **Bezeichnung prüfen.** Unter «Bezeichnung» steht „Inventur“ mit dem Datum. Ändere sie bei Bedarf, z. B. „Inventur Q1 2026“.
4. **Starten.** Klicke auf «Inventur starten». Die Inventur ist sofort im Status «In Arbeit», und die Zählliste öffnet sich.

| Inventurart | Was gezählt wird | Wann sinnvoll |
| --- | --- | --- |
| «Stichtagsinventur» | Alle aktiven Artikel des Lagers | Quartals- oder Jahresinventur |
| «Teilinventur» | Nur die gewählten «Kategorien» (mindestens eine) | Z. B. nur Spirituosen nach einem Verdacht |
| «Permanente Inventur (ABC)» | Die fälligen Artikel nach ABC-Klasse | Laufend in kleinen Portionen zählen |

> **Hinweis:** Bei der permanenten Inventur sind A-Artikel die, die 80 % des Verbrauchswerts der letzten 90 Tage ausmachen. Standardmässig werden A alle 30, B alle 90 und C alle 180 Tage gezählt, höchstens 30 Artikel pro Zählung. Eine Vorschau zeigt, wie viele Artikel gezählt werden. Ist nichts fällig, steht dort „Im Moment ist kein Artikel für die permanente Inventur fällig.“

## Die Zählseite

Die Zählseite einer Inventur hat oben diese Knöpfe:

- «Am Handy zählen» – öffnet die Zählseite für das Handy (INV-05)
- «Live» – die Live-Kontrolle (nicht für Blind-Zählende)
- «Zur Prüfung» – beendet das Zählen (INV-06)
- «Inventur stornieren» und «Inventur abschließen» – nur für Prüfende

Darunter stehen die Kennzahlen «Fortschritt», «Ungezählt», «Differenzen» und «Wertdifferenz» sowie «Gezählt von».

### Am PC zählen

1. **Zone wählen.** Wähle unter «Zone» den Bereich, in dem du zählst, zum Beispiel Keller. Ohne Zonen wählst du «Ganzes Lager (ohne Zone)».
2. **Artikel aufrufen.** Scanne den Barcode in das Feld «Barcode scannen oder eingeben» oder klicke den Artikel in der Liste an.
3. **Menge eingeben.** Trage die gezählte Menge ein. Bei Flaschenartikeln erfasst du «Voll» und «Angebrochen»; für angebrochene Flaschen gibt es die Schnellwahl 0, 0.25, 0.5, 0.75 und 1.
4. **Speichern.** Klicke auf «Speichern & weiter». Der nächste Artikel ist bereit.

Haben andere den Artikel schon in einer anderen Zone gezählt, steht „Von anderen bereits gezählt: …“ dabei.

> **Tipp:** Hand-Scanner per USB oder Bluetooth funktionieren in jedem Barcode-Feld. Sie tippen den Code ein und drücken Enter. Ein Kisten-Barcode zählt gleich die ganze Packung, z. B. „Kiste erkannt: +6 …“.

### Die Reiter der Zählliste

| Reiter | Inhalt |
| --- | --- |
| «Nachzählen» | Positionen, die nach der ersten Prüfung nachgezählt werden müssen |
| «Ungezählt» | Was noch fehlt |
| «Alle» | Die ganze Liste |
| «Differenzen» | Positionen mit Abweichung (bei Blindzählung nur für Prüfende sichtbar) |

## Regeln beim Zählen

> **Wichtig:** **Jede Position muss gezählt sein.** Ist ein Artikel nicht da, trage **0** ein. Eine leere Position ist nicht dasselbe wie null. Solange etwas ungezählt ist, meldet «Zur Prüfung» standardmässig „Es sind noch ungezählte Positionen vorhanden.“

- **Blindzählung:** Standardmässig sehen Zählende ohne Abschlussrecht keine Systemmenge, keine Differenz, keine Live-Ansicht und keine Exporte. Hinweis auf der Seite: „Blindzählung: Zählen Sie, was physisch vorhanden ist. …“
- **Zonen werden addiert:** Die Mengen aller Zonen und aller Personen werden pro Artikel zusammengezählt. Steht derselbe Artikel im Keller und an der Bar, zählt jede Zone ihren Teil.
- **Eigene Zählung ersetzen:** Speicherst du denselben Artikel in derselben Zone noch einmal, ersetzt deine neue Menge deine alte.
- **Stichtag pro Position:** Der Buchbestand wird festgehalten, sobald eine Position zum ersten Mal gezählt wird. Verkäufe danach verfälschen die Differenz nicht.

> **Wichtig:** Teilt euch die Zonen auf und zählt nicht zu zweit in derselben Zone. Sonst werden Mengen doppelt addiert. Die Live-Kontrolle zeigt solche Fälle unter „Vielleicht doppelt gezählt“.

## Eine Inventur stornieren

Prüfende können eine Inventur mit «Inventur stornieren» abbrechen. Die Rückfrage lautet „Inventur stornieren? Der Bestand bleibt unverändert, die Zählungen werden verworfen.“ Die Inventur landet als «Storniert» im Archiv.

## Status einer Inventur

| Status | Bedeutung |
| --- | --- |
| {blau} «In Arbeit» | Zählen ist offen |
| {lila} «Prüfung» | Zählen gesperrt, eine prüfende Person kontrolliert |
| {grün} «Abgeschlossen» | Bestand korrigiert, nur noch lesbar |
| {grau} «Storniert» | Abgebrochen, Bestand unverändert |

## Häufige Fragen

### Ich habe mich verzählt. Wie korrigiere ich das?

Zähle den Artikel in derselben Zone noch einmal und speichere. Deine neue Menge ersetzt deine alte. Geht es um die Zählung einer anderen Person, kann die prüfende Person in der Live-Kontrolle einen Eintrag entfernen.

### Ein Artikel fehlt in der Zählliste.

Die Liste entsteht beim Start aus den aktiven Artikeln (bei der Teilinventur nur aus den gewählten Kategorien). Scanne oder suche den Artikel trotzdem: Ein aktiver Artikel, der noch nicht auf der Liste steht, wird beim Speichern der Zählung automatisch ergänzt. Kennt die Software den Barcode gar nicht, legst du den Artikel mit «Neues Produkt anlegen» an.

### Wie lange darf eine Inventur offen bleiben?

So kurz wie möglich, idealerweise einen Tag. Nach 14 Tagen (Einstellung des Hotels) zeigt die Übersicht die Warnung „Offen seit über 14 Tagen“.
