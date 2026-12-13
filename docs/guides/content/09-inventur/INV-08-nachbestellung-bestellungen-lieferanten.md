---
code: INV-08
title: Nachbestellung, Bestellungen und Lieferanten
subtitle: Wie die Software Bestellvorschläge berechnet, wie daraus ein Bestellentwurf wird und wie du Lieferanten pflegst.
topic: inventur
audience: Lagerleitung, Einkauf, Administration
where: «Lager» › «Nachbestellung» · «Einkauf» › «Bestellungen»
device: Desktop
permission: Bestellen standardmässig Administrator
version: 1.0
updated: 2026-12-12
keywords: Nachbestellung, Bestellung, Bestellvorschlag, Einkauf, Lieferant, Lieferzeit, Mindestbestellwert, Bestellpunkt, Mindestbestand, ausverkauft, Reorder, Purchase Order
related: INV-07, INV-02, INV-03
---

Die Nachbestellung zeigt, welche Artikel bald ausgehen, und schlägt passende Mengen vor. Daraus entsteht mit einem Klick ein Bestellentwurf pro Lieferant. Diese Anleitung erklärt die Berechnung, den Weg vom Vorschlag zur Bestellung und die Pflege der Lieferanten.

## Die Seite Nachbestellung

Öffne «Lager» › «Nachbestellung». Oben stehen vier Kennzahlen:

| Kennzahl | Bedeutung |
| --- | --- |
| «Artikel zum Bestellen» | Wie viele der überwachten Artikel jetzt bestellt werden sollten |
| «Ausverkauft» | Bestand 0 oder darunter |
| «Unter Mindestbestand» | Bestand unter dem Minimum |
| «Bestellwert» | Wert aller Vorschläge, verteilt auf die Lieferanten |

Darunter sind die Artikel nach Lieferant gruppiert. Pro Lieferant stehen Lieferzeit, Anzahl Artikel und gegebenenfalls der «Mindestbestellwert».

### Dringlichkeit

| Zeichen | Bedeutung |
| --- | --- |
| {rot} «Ausverkauft» | Nichts mehr da |
| {orange} «Unter Minimum» | Unter dem Mindestbestand |
| {gelb} «Bestellpunkt erreicht» | Reicht nicht mehr bis zur nächsten Lieferung, wenn jetzt nicht bestellt wird |

### So rechnet die Software

- **«Ø pro Tag»** ist der Verbrauch aus Verkäufen, Minibar, Schwund und Entnahmen der letzten Tage.
- **«Reicht noch»** zeigt, wie viele Tage der Bestand bei diesem Verbrauch noch reicht.
- **Bestellpunkt** = Mindestbestand + Verbrauch während der Lieferzeit.
- **Vorschlag:** aufgefüllt bis zum Optimalbestand, höchstens bis zum Maximalbestand. Offene Bestellungen und Entwürfe zählen schon mit.

> **Hinweis:** Die Vorschläge sind nur so gut wie die Stammdaten. Fehlen Mindest- und Optimalbestand im Artikel (INV-02), kann die Software nichts vorschlagen.

## Einen Bestellentwurf anlegen

1. **Vorschläge prüfen.** Gehe die Artikel eines Lieferanten durch.
2. **Mengen anpassen.** Ändere die Menge in der Spalte «Bestellen», wenn du mehr oder weniger willst. Liegt der Wert unter dem Mindestbestellwert, warnt die Software.
3. **Entwurf anlegen.** Klicke beim Lieferanten auf «Bestellentwurf anlegen». Die Meldung sagt, wie viele Artikel im Entwurf stehen, und dass du ihn unter «Bestellungen» findest.

## Die Seite Bestellungen

Öffne «Einkauf» › «Bestellungen».

- **«Bestellvorschlaege»** zeigt die aktuellen Vorschläge kurz zusammengefasst; «Zur Nachbestellung» führt zur ausführlichen Seite.
- **«Bestellungen»** listet alle Bestellungen mit ihrem Status.

| Status | Bedeutung |
| --- | --- |
| {grau} DRAFT | Entwurf, kann noch angepasst werden |
| {blau} ORDERED | Als bestellt markiert |
| {grün} RECEIVED | Geliefert |

Mit «Bestellen» setzt du einen Entwurf auf ORDERED.

> **Wichtig:** «Bestellen» **verschickt nichts** an den Lieferanten. Die Software merkt sich nur, dass bestellt wurde. Die eigentliche Bestellung schickst du wie gewohnt per E-Mail, Telefon oder Lieferantenportal.

## Lieferanten pflegen

Öffne «Einkauf» › «Lieferanten».

1. **Neuen Lieferanten anlegen.** Klicke auf «Neuer Lieferant».
2. **Angaben ausfüllen.** «Name», «Kontakt», «E-Mail», «Telefon», «Adresse» und «Lieferzeit» (in Tagen).
3. **Speichern.**

Bestehende Lieferanten bearbeitest du über «Lieferant bearbeiten». Löschen lassen sich Lieferanten nicht.

> **Tipp:** Pflege die «Lieferzeit» ehrlich. Sie bestimmt direkt den Bestellpunkt: Je länger die Lieferzeit, desto früher schlägt die Software eine Bestellung vor.

## Artikel „Ohne Lieferant“

Artikel ohne zugeordneten Lieferanten erscheinen in der Nachbestellung in der Gruppe „Ohne Lieferant“ mit dem Hinweis, den Lieferanten im Artikel zu hinterlegen. Für sie lässt sich kein Bestellentwurf anlegen.

> **Hinweis:** Im Artikelformular gibt es derzeit kein Feld für den Lieferanten. Wende dich an die Administration, wenn wichtige Artikel ohne Lieferant erscheinen.

## Häufige Fragen

### Warum schlägt die Software einen Artikel nicht vor, obwohl er fast leer ist?

Prüfe im Artikel den Mindestbestand. Liegt er bei 0 oder fehlt, gilt der Artikel nie als knapp. Auch eine offene Bestellung oder ein Entwurf für denselben Artikel zählt schon mit.

### Wird der Bestand beim Bestellen erhöht?

Nein. Der Bestand steigt erst mit dem Wareneingang (INV-07). Die Bestellung ist nur die Planung.

### Wer darf bestellen?

Standardmässig nur Administratoren. Wer das Recht nicht hat, bekommt beim Bestellen die Meldung „Keine Berechtigung“.
