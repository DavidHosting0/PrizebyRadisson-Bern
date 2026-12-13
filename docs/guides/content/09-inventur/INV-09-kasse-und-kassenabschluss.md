---
code: INV-09
title: Kasse und Kassenabschluss
subtitle: Verkaufen an Bar und Theke, Rabatte und Gratisartikel, die verschiedenen Zahlungsarten, Stornos und der Kassenabschluss am Ende der Schicht.
topic: inventur
audience: Bar, F&B
where: «Verbrauch» › «Kasse»
device: Tablet oder PC an der Bar
permission: Bar, F&B-Manager, Administrator
version: 1.0
updated: 2026-12-12
keywords: Kasse, POS, Verkauf, Bar, Zahlung, Bargeld, Karte, TWINT, offline, Rabatt, Voucher, Gratis, Free Article, Beleg, Storno, Rückerstattung, Kassenabschluss, Wechselgeld, Parken
related: INV-03, INV-11, INV-12
---

Die Kasse ist das Verkaufsterminal für Bar, Getränke und Snacks. Sie läuft im Vollbild und ist mit dem Lager verbunden: Jeder bezahlte Verkauf bucht die Ware aus, bei Rezepten mit allen Zutaten. Diese Anleitung zeigt einen Verkauf von Anfang bis Ende und den Kassenabschluss.

> **Wichtig:** Die Kasse erstellt **keine Zimmerbelastung** und kein Folio. Soll ein Gast aufs Zimmer zahlen, verwendest du die Zahlungsart «Verrechnen» mit einem Vermerk und verrechnest den Betrag separat.

## Die Kasse öffnen

- Konten mit der Rolle Bar landen nach dem Login direkt in der Kasse.
- Alle anderen öffnen «Verbrauch» › «Kasse» oder klicken in der Übersicht auf «Kasse öffnen».
- Zurück in die Verwaltung geht es mit «Zur Verwaltung».

Die Kasse öffnet sich automatisch mit dem ersten Verkauf einer Schicht. Es gibt keinen eigenen Knopf zum Öffnen.

## Einen Verkauf erfassen

1. **Artikel wählen.** Tippe auf die Kacheln der Kategorien oder unter «Favoriten». Alternativ suchst du mit «Produkt suchen…» oder scannst einen Barcode.
2. **Menge anpassen.** Im «Warenkorb» änderst du die Menge mit «Eins mehr» und «Eins weniger». «Warenkorb leeren» beginnt von vorn.
3. **Optional: Rabatt.** Tippe auf «Rabatt oder Voucher» (siehe unten).
4. **Zahlungsart wählen.** Tippe unter dem Warenkorb auf die Zahlungsart: «Bar», «Karte», «TWINT», «Karte offline» oder «Verrechnen». Es öffnet sich das Fenster «Bezahlen».
5. **Zahlung bestätigen.** Bestätige erst, wenn das Geld wirklich da ist: mit «Zahlung erhalten» (Karte, TWINT, Karte offline) oder «Zahlung abschliessen» (Bar, Verrechnen). Danach zeigt die Kasse «Bezahlt» mit den Knöpfen «Beleg» und «Neuer Verkauf».

> **Wichtig:** Der Bestand sinkt **erst nach der Zahlung**. Ein abgebrochener oder geparkter Verkauf ändert nichts am Lager. Ist ein Artikel nicht an Lager, lässt sich der Verkauf nicht abschliessen: „… ist nicht an Lager. Bestand im Lager prüfen oder buchen.“

### Zahlungsarten

| Zahlungsart | Taste | So gehst du vor |
| --- | --- | --- |
| «Bar» | F4 | Unter «Erhalten» den Betrag des Gastes eingeben oder «Passend» wählen; die Kasse zeigt «Rückgeld» |
| «Karte» | F5 | Betrag am Kartenterminal eingeben, erst bestätigen, wenn das Terminal die Zahlung angenommen hat; «Referenz vom Terminal (freiwillig)» |
| «TWINT» | F6 | Gast mit TWINT zahlen lassen, erst bestätigen, wenn die Zahlung angekommen ist |
| «Karte offline» | F7 | Am separaten Kartengerät kassieren, dann unter «Kartenmarke» die Marke wählen und bestätigen |
| «Verrechnen» | F8 | Wird nicht sofort bezahlt, z. B. aufs Zimmer oder auf eine offene Rechnung; der «Vermerk (Zimmer, Gast, Tab …)» steht auf dem Beleg |

> **Tipp:** Am PC mit Tastatur geht es schneller: F2 springt ins Barcode-Feld, die Pfeiltasten wählen Kacheln, F4 bis F8 öffnen direkt die Zahlungsart.

## Rabatte, Voucher und Gratisartikel

- **Voucher:** Unter «Rabatt oder Voucher» stehen die Voucher des Hotels, standardmässig zum Beispiel Club 10 %, Premium 15 % und VIP 20 %.
- **Manueller Rabatt:** «Rabatt %» oder «Betrag» frei eingeben. «Rabatt entfernen» nimmt ihn zurück.
- **Gratisartikel:** Mit «Gratis» wird ein Artikel als «Free Article» verbucht. Dafür ist ein Grund Pflicht («Grund für Gratisartikel»).

> **Hinweis:** Rabatte dürfen nur Rollen mit diesem Recht geben, sonst erscheint „Keine Berechtigung für Rabatte“. Gratisartikel immer mit Grund buchen: Sonst erscheint der Verbrauch später als unerklärter Verlust in der Inventur.

## Bestellungen parken

Ein Tisch bestellt nach und nach? Mit «Parken» legst du den Warenkorb unter einem Namen ab, zum Beispiel „Tisch 4“ oder „Zimmer 212“. Unter «Geparkte Bestellungen» holst du ihn wieder hervor.

> **Wichtig:** Geparkte Bestellungen bleiben **auf diesem Gerät**. An einem anderen Tablet sind sie nicht zu sehen.

## Belege und Stornos

Unter «Verkäufe» stehen die letzten Verkäufe des Hotels. Ein Tipp öffnet den «Beleg» mit allen Positionen, Rabatten und der Zahlungsart. Von dort aus kannst du drucken oder ein PDF erstellen.

Einen Verkauf stornieren:

1. **Beleg öffnen.** Tippe in «Verkäufe» auf den Verkauf.
2. **Stornieren.** Tippe auf «Stornieren». Es öffnet sich «Verkauf stornieren».
3. **Grund angeben.** Trage unter «Grund» ein, warum storniert wird.
4. **Bestätigen.** Tippe auf «Stornieren». Der Verkauf erhält den Status «Storniert», die Ware wird wieder eingebucht.
5. **Geld zurückgeben.** Gib dem Gast den Betrag zurück. Die Software macht das nicht für dich.

## Kassenabschluss

Am Ende der Schicht wird die Kasse abgeschlossen. So lassen sich Soll und Ist vergleichen.

1. **Abschluss öffnen.** Tippe in der Kasse auf «Kassenabschluss».
2. **Umsatz prüfen.** Oben stehen «Umsatz dieser Schicht», Anzahl Verkäufe und Stornos. Stornierte Verkäufe zählen nicht zum Umsatz.
3. **Bargeld zählen.** Unter «Bargeld zählen» nutzt du die «Zählhilfe» (Anzahl pro Note und Münze) oder gibst den «Betrag» direkt ein.
4. **Wechselgeld abziehen.** Unter «Wechselgeld» steht der feste Bestand, der in der Kasse bleibt. Er wird vom gezählten Geld abgezogen und auf diesem Gerät gemerkt.
5. **Soll und Ist vergleichen.** Die Tabelle «Nach Zahlungsart» zeigt pro Zahlungsart «Soll», «Ist» und «Differenz». Zahlungen am separaten Kartengerät stehen zusätzlich «Nach Kartenmarke».
6. **Abschliessen.** Tippe auf «Kasse abschliessen» und bestätige mit «Ja, abschliessen».

Danach zeigt die Kasse „Kasse abgeschlossen“. Mit dem nächsten Verkauf beginnt automatisch eine neue Schicht.

> **Tipp:** Vergleiche die Werte «Nach Kartenmarke» mit dem Tagesabschluss des Kartengeräts. So fallen falsch gewählte Kartenmarken sofort auf.

## Häufige Fragen

### Ein Artikel hat keinen Preis und lässt sich nicht verkaufen.

Die Meldung lautet „… hat keinen Verkaufspreis. Preis in der Kassen-Konfiguration hinterlegen.“ Wende dich an F&B-Management oder Administration; sie pflegen die Preise im «Kassenkonfigurator».

### Ich habe die falsche Zahlungsart gewählt.

Storniere den Verkauf über den Beleg und erfasse ihn neu mit der richtigen Zahlungsart.

### Kann ich die Kasse ohne Verkäufe abschliessen?

Ohne offene Schicht steht „Keine offene Kasse“. Die Kasse öffnet sich erst mit dem nächsten Verkauf wieder.
