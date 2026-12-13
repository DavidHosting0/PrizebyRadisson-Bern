---
code: INV-07
title: Wareneingang und Lieferscheine
subtitle: Wie du eine Lieferung von Hand oder per Foto des Lieferscheins erfasst, prüfst und ins Lager buchst.
topic: inventur
audience: Lagerleitung, Administration
where: «Lager» › «Wareneingang»
device: Desktop, Tablet oder Handy mit Kamera
permission: Standardmässig Administrator
version: 1.0
updated: 2026-12-12
keywords: Wareneingang, Lieferung, Lieferschein, Goods Receipt, Lieferant, Einkaufspreis, beschädigt, fehlend, Barcode, Foto, OCR, KI, Kiste, Entwurf, buchen
related: INV-08, INV-02, INV-03
---

Jede Lieferung, die ins Lager kommt, wird als Wareneingang gebucht. Erst dann stimmt der Bestand, und die Einkaufspreise fliessen in Lagerwert und Wareneinsatz ein. Es gibt zwei Wege: den manuellen Wareneingang mit Barcode-Scanner und den Lieferschein-Scan per Foto.

> **Hinweis:** Wareneingänge erfassen und buchen dürfen standardmässig nur Administratoren. Brauchst du das Recht, wende dich an die Hotelleitung.

## Manueller Wareneingang

1. **Seite öffnen.** Öffne «Lager» › «Wareneingang».
2. **Lieferant wählen.** Wähle unter «Lieferant» den Lieferanten der Lieferung.
3. **Lieferschein-Nummer eintragen.** Trage unter «Lieferschein» die Nummer vom Papier ein. Das Feld ist freiwillig, hilft aber beim späteren Suchen.
4. **Artikel hinzufügen.** Scanne die Artikel in das Feld «Barcode scannen» oder öffne den Kamera-Scanner. Jeder Scan fügt eine Zeile hinzu; ein Kisten-Barcode zählt gleich die ganze Kiste.
5. **Mengen und Preis prüfen.** Fülle pro Zeile «Bestellt», «Geliefert», «Beschädigt» und «EK-Preis» aus. «Fehlend» rechnet die Software selbst aus.
6. **Zwischenspeichern.** Mit «Als Entwurf speichern» sicherst du die Erfassung, ohne den Bestand zu ändern.
7. **Buchen.** Klicke auf «Bestätigen & Bestand buchen». Die Meldung „Lieferung ins Lager gebucht“ bestätigt die Buchung.

> **Wichtig:** Der Lieferant ist ein Pflichtfeld, auch wenn die leere Auswahl in der Liste „Alle“ heisst. Ohne Lieferanten lässt sich nicht buchen.

### Was beim Buchen passiert

- Der Bestand steigt um **Geliefert minus Beschädigt**.
- Der Einkaufspreis wird zum **gleitenden Durchschnitt** mit dem bisherigen Bestand verrechnet.
- Die Lieferung erscheint im Reiter «Lieferungen» der Artikel-Details (INV-03).

### Flaschenartikel

Bei Spirituosen und Weinen mit Flüssigkeitsbestand erfasst du in Flaschen: «Bestellt (Fl.)», «Geliefert (Fl.)», «Beschädigt (Fl.)». Die Software zeigt dazu, wie viel im Lager landet, z. B. „700 ml/Flasche → 4200 ml auf Lager“.

### Hinweise zur Plausibilität

Die Software warnt vor typischen Tippfehlern, bevor du buchst:

| Hinweis | Bedeutung |
| --- | --- |
| „Preis … % über dem bisherigen Einkaufspreis …“ | Tippfehler oder neue Preisliste? |
| „Preis … % unter dem bisherigen Einkaufspreis …“ | Tippfehler oder Aktion? |
| „Kein Einkaufspreis. …“ | Ohne Preis wird der Lagerwert zu tief |
| „Mehr beschädigt als geliefert.“ | Mengen vertauscht |
| „Deutlich mehr als üblich …“ | Vielleicht eine Null zu viel |
| „… sieht nach Millilitern aus. Gezählt wird in Flaschen …“ | Bei Flaschenartikeln ml statt Flaschen eingegeben |

> **Tipp:** Lies die Hinweise jedes Mal, bevor du speicherst. Ein falscher Preis verfälscht den Lagerwert über Monate.

## Lieferschein scannen

Statt jede Zeile zu tippen, fotografierst du den Lieferschein. Eine KI liest die Positionen aus, du prüfst sie und buchst.

1. **Scan starten.** Klicke im Wareneingang auf «Lieferschein scannen». Die Seite zeigt den Ablauf „Fotografieren → Prüfen → Ins Lager buchen“.
2. **Fotografieren.** Tippe auf «Kamera öffnen» und dann «Foto aufnehmen», oder lade mit «Bild hochladen» ein Bild hoch. Für mehrseitige Lieferscheine gibt es «Weitere Seite».
3. **Auswerten.** Klicke auf «Scan abschliessen & auswerten». Während der Auswertung steht „Wird ausgewertet…“.
4. **Positionen prüfen.** Unter «Lieferschein erkannt» steht jede Zeile mit einer Treffer-Sicherheit «Hoch», «Mittel» oder «Niedrig».
5. **Offene Zeilen klären.** Für Zeilen ohne passenden Artikel wählst du «Artikel suchen», «Produkt-Barcode scannen» oder «Neues Produkt». Gehört eine Zeile nicht ins Lager, wählst du «Offen lassen»; «Wieder einbeziehen» holt sie zurück.
6. **Buchen.** Klicke auf «Alle Artikel ins Lager buchen».

> **Wichtig:** Die KI ändert den Bestand nie von selbst. Gebucht wird erst, wenn du auf «Alle Artikel ins Lager buchen» klickst. Vorher muss jede Zeile zugeordnet oder übersprungen sein, und ein Lieferant muss gewählt sein.

Weitere Hinweise beim Scannen:

- **Kisten-Code erkannt:** „1 Kiste = n. Menge und Preis sind pro Stück umgerechnet – bitte prüfen.“
- **Möglicher Doppel-Lieferschein:** Die Software vermutet, dass dieser Lieferschein schon gebucht wurde. Nur wenn du sicher bist, dass es eine neue Lieferung ist, klickst du «Trotzdem erneut buchen».
- **„OCR/AI ist nicht konfiguriert“:** Die Texterkennung ist für das Hotel noch nicht eingerichtet. Das erledigt der Konzern unter «KI-Konfiguration». Bis dahin erfasst du von Hand.

## Die Liste der Eingänge

Unter «Eingänge» stehen alle bisherigen Wareneingänge. Der Status erscheint als Code:

| Status | Bedeutung |
| --- | --- |
| {orange} DRAFT | Entwurf, Bestand noch nicht verändert; mit «Bestätigen & Bestand buchen» buchen |
| {grün} CONFIRMED | Gebucht, Bestand erhöht |

Bei gescannten Lieferscheinen öffnet «Lieferschein anzeigen» das Originalfoto.

## Häufige Fragen

### Hängt der Wareneingang an einer Bestellung?

Nein. Der manuelle Wareneingang ist nicht mit einer Bestellung verknüpft. Trage bei «Bestellt» die bestellte Menge von Hand ein, damit «Fehlend» stimmt.

### Ich habe eine Lieferung doppelt gebucht. Wie mache ich das rückgängig?

Für gebuchte Wareneingänge gibt es keinen Knopf zum Löschen. Korrigiere den Bestand der betroffenen Artikel mit einer Korrektur (INV-03) und dem Grund „Wareneingang doppelt gebucht“, ohne Kostenstelle.

### Der Scanner erkennt einen Artikel nicht.

Wähle «Produkt-Barcode scannen» und scanne den Barcode auf der Ware, oder suche den Artikel mit «Artikel suchen» nach Name, SKU oder EAN. Gibt es den Artikel noch nicht, legst du ihn mit «Neues Produkt» an (INV-02).
