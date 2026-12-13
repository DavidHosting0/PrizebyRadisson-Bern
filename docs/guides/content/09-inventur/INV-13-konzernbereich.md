---
code: INV-13
title: Konzernbereich
subtitle: Wie Konzern-Benutzer alle Hotels überblicken, in ein Hotel wechseln, Inventuren für alle Hotels planen und Konzernkonten verwalten.
topic: inventur
audience: Konzern-Administration, Konzern-Management
where: «Konzernübersicht»
device: Desktop
permission: Konzern-Administrator, Konzern-Manager (Lesen auch Analyst und Viewer)
version: 1.0
updated: 2026-12-12
keywords: Konzern, Gruppe, Group, Hotels, Hotel öffnen, Hotel anlegen, Inventurkalender, Inventurplan, Hotelvergleich, Konzern-Benutzer, KI-Konfiguration, Audit-Protokoll, Freigabe
related: INV-04, INV-06, INV-12
---

Konzernkonten sehen nicht nur ein Hotel, sondern alle Hotels der Organisation. Sie vergleichen Kennzahlen, planen Inventuren für alle Häuser, geben grosse Inventurdifferenzen frei und verwalten die Konzernkonten. Diese Anleitung richtet sich an die wenigen Personen mit einem solchen Konto.

## Hotel- und Konzernkonten

| Kontotyp | Sieht | Kann wechseln |
| --- | --- | --- |
| Hotel-Konto | Genau ein Hotel | Nein; fremde Hotel-Adressen leiten zurück ins eigene Hotel |
| Konzern-Konto | Alle erlaubten Hotels | Ja, über die Konzernübersicht oder den Hotel-Umschalter |

Nach dem Login landen Konzernkonten in der «Konzernübersicht».

## Das Konzernmenü

| Gruppe | Einträge |
| --- | --- |
| (oben) | «Konzernübersicht» |
| «Hotels» | «Alle Hotels», «Inventuren» (Inventurkalender), «Hotelvergleich» |
| «Auswertung» | «Umsatzvergleich», «Top-Produkte», «Sparpotenzial», «Empfehlungen» |
| «Verwaltung» | «Benutzer», «Berechtigungen», «KI-Konfiguration», «API-Konfiguration», «Audit-Protokoll» |
| (unten) | «Systemeinstellungen» |

> **Hinweis:** Die vier Seiten unter «Auswertung» sind derzeit Demo-Seiten mit festen Beispieldaten. «Berechtigungen» und «Systemeinstellungen» sind nur lesbar.

## In ein Hotel wechseln

1. **Hotel suchen.** Öffne «Alle Hotels» oder den Hotel-Umschalter oben und suche mit «Hotel suchen».
2. **Hotel öffnen.** Klicke auf «Hotel öffnen». Du arbeitest jetzt im Hotel mit dessen Menü.
3. **Zwischen Hotels springen.** Im Umschalter wechselst du direkt in ein anderes Hotel. Dabei bleibst du im gleichen Bereich („Gleicher Bereich im anderen Hotel“). Mit Ctrl-Klick öffnet sich das Hotel in einem neuen Tab.
4. **Zurück zum Konzern.** Wähle im Umschalter «Konzernübersicht».

## Inventuren für alle Hotels planen

Im Inventurkalender legt der Konzern fest, wann die Hotels zählen. Fällige Inventuren erscheinen dann direkt auf der Inventurseite jedes Hotels (INV-04).

1. **Kalender öffnen.** Öffne «Hotels» › «Inventuren». Oben stehen die Zahlen «Abgeschlossen», «Offen» und «Überfällig».
2. **Neuen Plan anlegen.** Klicke auf «Neuer Plan».
3. **Plan ausfüllen.**
   - «Name» – z. B. „Monatsinventur“
   - «Art» – Stichtagsinventur, Teilinventur oder permanente Inventur
   - «Rhythmus» – «Wöchentlich», «Monatlich», «Quartalsweise» oder «Jährlich»
   - «Nachfrist (Tage)» – wie lange nach dem Stichtag noch gezählt werden darf
   - «Kategorien (Teilinventur)» – nur bei einer Teilinventur, mindestens eine
   - «Hotels» – keine Auswahl bedeutet alle Hotels, auch neue
   - «Aktiv» – angehakt lassen
4. **Speichern.** Der Plan erscheint unter «Pläne». Mit «Bearbeiten» und «Löschen» pflegst du ihn später.

> **Hinweis:** Wird ein Plan gelöscht, bleiben bereits gezählte Inventuren erhalten.

Im Kalender siehst du pro Hotel den Stand jeder geplanten Inventur: «Geplant», «Fällig», «Überfällig», «In Zählung», «In Prüfung» oder «Abgeschlossen». «Öffnen» führt direkt in die Inventur des Hotels.

## Grosse Inventurdifferenzen freigeben

Übersteigt die Gesamtdifferenz einer Inventur die Freigabegrenze des Hotels (standardmässig 1000), wartet sie nach der ersten Freigabe auf «Endgültig freigeben» durch Direktion oder Konzern. Konzern-Administratoren und Konzern-Manager dürfen das.

1. **Benachrichtigung öffnen.** Du erhältst eine Benachrichtigung über die wartende Freigabe.
2. **Inventur prüfen.** Öffne das Hotel und die Inventur. Prüfe Differenzen und Gründe.
3. **Freigeben.** Klicke auf «Endgültig freigeben».

Den Ablauf im Detail beschreibt INV-06.

## Ein neues Hotel anlegen

«Hotel anlegen» startet den Assistenten «Neues Hotel einrichten» in mehreren Schritten.

1. **Stammdaten.** «Name», «URL-Slug», «Adresse», «Stadt», «Land», «Währung», «Locale» und «Zeitzone».
2. **Titelbild.** «Titelbild auswählen». Jedes Hotel braucht ein eigenes Titelbild; ohne Bild geht es nicht weiter.
3. **Prüfen und anlegen.** Klicke auf «Hotel anlegen & einrichten».

Automatisch eingerichtet werden das zentrale Lager, die Standard-Kategorien, Voucher und Kulanzgründe der Kasse sowie die Hauptkasse. Das Hotel ist danach sofort betriebsbereit.

> **Wichtig:** Währung und Locale lassen sich später im Hotel nicht mehr ändern. Prüfe sie vor dem Anlegen genau.

## Konzern-Benutzer anlegen

Unter «Verwaltung» › «Benutzer» legst du Konzernkonten an. Hotel-Mitarbeitende gehören in die Benutzerverwaltung des jeweiligen Hotels (INV-12).

1. **Formular öffnen.** Klicke auf «Neuer Konzern-Benutzer».
2. **Angaben und Rolle.** Name, E-Mail, Passwort und Konzernrolle.
3. **Hotel-Zugriff einschränken (optional).** Unter «Hotel-Zugriff (optional)» wählst du einzelne Hotels. Leer bedeutet Zugriff über die Rolle, bei Konzern-Administratoren also auf alle Hotels.
4. **Speichern.**

| Konzernrolle | Darf standardmässig |
| --- | --- |
| Konzern-Administrator | Alles |
| Konzern-Manager | Hotels, Analysen, Benutzer, Audit, Einstellungen, Inventuren ansehen und grosse Differenzen freigeben |
| Konzern-Analyst, Konzern-Viewer | Nur lesen |

## Weitere Verwaltungsseiten

- **«KI-Konfiguration»:** Anbieter, Modell und API-Schlüssel für die Lieferschein-Erkennung (INV-07). Der Schlüssel wird nur geschrieben, nie angezeigt; leer lassen behält den bisherigen.
- **«Audit-Protokoll»:** Sicherheits- und Änderungsprotokoll mit Zeitpunkt, Aktion, Entität und Benutzer.

## Häufige Fragen

### Warum zeigt die Konzernübersicht keine Konzernsumme?

Rechnen die Hotels in verschiedenen Währungen, bildet die Software ohne Wechselkurse keine Summe. Die Werte stehen dann pro Hotel in der Tabelle.

### Ein Hotel sieht den geplanten Termin nicht.

Prüfe im Plan, ob er «Aktiv» ist und ob das Hotel unter «Hotels» gewählt ist (keine Auswahl = alle Hotels). Der Termin erscheint im Hotel unter «Fällige Inventuren».
