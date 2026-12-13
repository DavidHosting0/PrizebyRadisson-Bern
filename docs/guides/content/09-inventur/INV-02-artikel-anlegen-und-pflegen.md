---
code: INV-02
title: Artikel anlegen und pflegen
subtitle: Wie du neue Artikel erfasst, Preise und Mindestbestände pflegst und Spirituosen richtig als Flaschenartikel anlegst.
topic: inventur
audience: Lagerleitung, F&B, Administration
where: «Stammdaten» › «Artikel»
device: Desktop
permission: Administrator, F&B-Manager, Lagerleiter (Ansehen auch Bar)
version: 1.0
updated: 2026-12-12
keywords: Artikel, Produkt, Stammdaten, SKU, Barcode, EAN, Einkaufspreis, Verkaufspreis, Mindestbestand, Flaschen, Spirituosen, ml, Kategorie, Warengruppe
related: INV-03, INV-04, INV-07
---

Jeder Artikel, der gezählt, verkauft oder geliefert wird, braucht einen sauberen Eintrag in den Stammdaten. Je genauer Einheit, Preis und Mindestbestand stimmen, desto besser funktionieren Inventur, Nachbestellung und Auswertungen. Diese Anleitung zeigt, wie du Artikel anlegst und aktuell hältst.

## Die Artikelliste

Öffne «Stammdaten» › «Artikel». Die Seite trägt den Titel «Produkte» und zeigt alle Artikel des Hotels.

- Oben suchst du nach Name, SKU oder Barcode.
- Die Spalten zeigen «Name», «SKU», «Barcode», «Kategorie», «Verkaufspreis», «Einkaufspreis», «Bestand» und ob der Artikel «Aktiv» oder «Inaktiv» ist.
- Ein Klick auf den Namen öffnet die Detailseite des Artikels.

## Einen neuen Artikel anlegen

1. **Formular öffnen.** Klicke auf «Produkt hinzufügen».
2. **Pflichtfelder ausfüllen.**
   - «Name» – so, wie der Artikel im Lager und an der Kasse heissen soll
   - «SKU» – die eigene Artikelnummer, sie muss eindeutig sein
   - «Kategorie» – die Warengruppe; fehlt sie, wählst du «Neue Kategorie…» und dann «Kategorie anlegen»
   - «Einheit» – «Stk.», «kg», «g», «l», «ml», «Fl.», «Kt.» oder «Pck.»
3. **Weitere Angaben ergänzen.** «Barcode», «MwSt.», «Einkaufspreis», «Verkaufspreis», «Mindestbestand», «Optimalbestand», «Maximalbestand» und «Beschreibung» sind freiwillig, aber für Nachbestellung und Auswertungen wichtig.
4. **Aktiv lassen.** Das Häkchen «Aktiv» bleibt gesetzt, damit der Artikel gezählt und verkauft werden kann.
5. **Speichern.** Der Artikel erscheint sofort in der Liste und im Bestand.

> **Wichtig:** Die SKU darf es nur einmal geben. Ist sie schon vergeben, meldet die Software „SKU already exists“. Wähle dann eine andere Nummer.

> **Tipp:** Trage immer einen Einkaufspreis ein. Ohne Preis zählt der Bestand mit 0 im Lagerwert, und der Wareneinsatz wird zu tief.

## Spirituosen und Weine: Flaschenartikel

Getränke, die glasweise ausgeschenkt werden, legst du als Flaschenartikel an. So wird im Hintergrund in Millilitern gerechnet, gezählt und geliefert wird aber in Flaschen.

1. **Häkchen setzen.** Aktiviere «Flüssigkeitsbestand (ml)».
2. **Flascheninhalt wählen.** Fülle «Flascheninhalt (ml)» aus. Schnellknöpfe gibt es für 50, 200, 330, 500, 700, 750 und 1000 ml; 700 ist vorausgefüllt.
3. **Preise und Bestände pro Flasche erfassen.** Die Felder heissen jetzt «Einkaufspreis pro Flasche», «Mindestbestand (Flaschen)», «Optimalbestand (Flaschen)» und «Maximalbestand (Flaschen)».

> **Beispiel:** Eine Flasche Gin mit 700 ml, Einkaufspreis 28.00. Beim Wareneingang buchst du 6 Flaschen, die Software führt 4200 ml. Wird an der Kasse ein Gin Tonic verkauft, zieht das Rezept zum Beispiel 40 ml ab. Bei der Inventur zählst du wieder in Flaschen, angebrochene Flaschen mit Füllstand.

## Einen Artikel bearbeiten

1. **Detailseite öffnen.** Klicke in der Liste auf den Namen.
2. **Bearbeiten.** Klicke auf «Bearbeiten», ändere die Felder und speichere.
3. **Bild hinzufügen.** Über «Produktbild hochladen (JPEG/PNG/WebP, max. 3MB)» bekommt der Artikel ein Foto, zum Beispiel für die Kasse.

Auf der Detailseite siehst du ausserdem «Verfügbarer Bestand» und kommst über Schnelllinks direkt zum Bestand und zu den Bestellungen dieses Artikels.

## Einen Artikel entfernen

Auf der Detailseite gibt es ein Papierkorb-Symbol «Löschen». Nach einer Rückfrage wird der Artikel **deaktiviert**, nicht endgültig gelöscht. Seine Buchungen bleiben in der Historie erhalten.

> **Hinweis:** Löschen dürfen standardmässig nur Administratoren. Ein deaktivierter Artikel erscheint nicht mehr in neuen Inventuren und lässt sich nicht mehr verkaufen.

## Unbekannter Barcode beim Zählen oder Liefern

Scannst du im Wareneingang oder in der Inventur einen Barcode, den die Software nicht kennt, bietet sie «Neues Produkt anlegen» an. Das Formular öffnet sich mit dem Barcode bereits ausgefüllt. Nach dem Speichern kommst du automatisch dorthin zurück, wo du warst.

## Was es (noch) nicht gibt

- **Kein Import:** Artikel und Bestände lassen sich nicht aus Excel oder CSV einlesen. Jeder Artikel wird einzeln erfasst.
- **Kein Lieferantenfeld im Artikelformular:** Die Nachbestellung gruppiert nach Lieferant, im Formular lässt er sich aber nicht hinterlegen. Artikel ohne Lieferant erscheinen dort unter „Ohne Lieferant“ (siehe INV-08).

## Häufige Fragen

### Welche Einheit wähle ich für Bier in Flaschen?

Wird das Bier als ganze Flasche verkauft, reicht die Einheit «Fl.» oder «Stk.». Den Flüssigkeitsbestand in ml brauchst du nur für Getränke, die ausgeschenkt werden, also vor allem Spirituosen und offene Weine.

### Wofür sind Mindest-, Optimal- und Maximalbestand?

Unter dem Mindestbestand erscheint der Artikel als «Niedrig» oder «Kritisch» und in der Nachbestellung. Bestellt wird bis zum Optimalbestand, höchstens bis zum Maximalbestand.

### Ich habe einen Artikel aus Versehen gelöscht. Was nun?

Er ist nur deaktiviert. Öffne ihn über die Artikelliste, klicke auf «Bearbeiten» und setze das Häkchen «Aktiv» wieder.
