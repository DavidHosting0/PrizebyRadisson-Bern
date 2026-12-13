---
code: INV-12
title: Einstellungen, Kostenstellen und Benutzer
subtitle: Wie Hotel-Administratoren die Inventurregeln, Zählzonen, Kostenstellen und Kassen-Grundlagen einstellen und neue Benutzer anlegen.
topic: inventur
audience: Hotel-Administration
where: «Einstellungen» · «Benutzer»
device: Desktop
permission: Administrator
version: 1.0
updated: 2026-12-12
keywords: Einstellungen, Kostenstelle, Outlet, Food-Cost-Ziel, Soll, Zählzone, Zone, Blindzählung, Vier-Augen-Prinzip, Nachzählen, Differenzgrund, Freigabe, Benutzer, Rolle, Kartenmarke, Gratis-Gründe
related: INV-04, INV-06, INV-11
---

In den Einstellungen legt die Hotel-Administration fest, wie streng eine Inventur kontrolliert wird, welche Zonen und Kostenstellen es gibt und welche Gründe an Kasse und Inventur zur Wahl stehen. Hier werden auch neue Benutzer angelegt. Alle Einstellungen gelten nur für das eigene Hotel.

## Hotel

Die Karte «Hotel» enthält «Name», «Adresse», «Stadt», «Land» und «Zeitzone». «Währung» und «Locale» sind nur lesbar; sie werden beim Anlegen des Hotels festgelegt.

> **Hinweis:** Die Karte «Lager» weist darauf hin, dass alle Artikel in einem zentralen Lager liegen. Eigene Unterlager gibt es nicht.

## Inventur

Die Karte «Inventur» steuert Ablauf und Abschlussregeln. Gespeichert wird mit «Inventur-Einstellungen speichern»; «Standard wiederherstellen» setzt alles zurück.

| Einstellung | Standard | Wirkung |
| --- | --- | --- |
| «Blindzählung» | an | Zählende sehen weder Systemmenge noch Differenz |
| «Prüfung vor Abschluss verlangen» | an | Abschliessen nur aus dem Status «Prüfung» |
| «Abschluss mit ungezählten Positionen erlauben» | aus | Sonst muss jede Position gezählt sein |
| «Ungezählt als 0 buchen» | aus | Nur wirksam, wenn Ungezähltes erlaubt ist |
| «ml neben Flaschen anzeigen» | an | Zeigt bei Spirituosen zusätzlich Milliliter |
| «Schrittweite Flaschen (z. B. 0.05)» | 0.05 | Feinheit beim Zählen angebrochener Flaschen |
| «Warnung nach offenen Tagen» | 14 | Ab wann eine offene Inventur als zu alt markiert wird |
| «Füllstands-Presets (Flaschen)» | 0, 0.25, 0.5, 0.75, 1 | Schnellwahl beim Zählen |

### Kontrolle und Freigabe

| Einstellung | Standard | Wirkung |
| --- | --- | --- |
| «Vier-Augen-Prinzip» | an | Wer mitgezählt hat, kann nicht freigeben |
| «Nachzählen ab Wertdifferenz» | 50 | Positionen ab dieser Wertdifferenz werden einmal nachgezählt (0 = aus) |
| «Nachzählen ab Mengendifferenz (%)» | 0 (aus) | Zusätzlich nach Prozent der Sollmenge |
| «Grund nötig ab Wertdifferenz» | 20 | Darunter ist kein Grund nötig (0 = jede Differenz braucht einen) |
| «Freigabe durch Direktion / Konzern ab» | 1000 | Summe aller Wertdifferenzen, ab der die Direktion endgültig freigibt (0 = aus) |
| «Differenzgründe» | 7 Gründe | Auswahl bei der Prüfung; neue mit «Hinzufügen» |

> **Wichtig:** Diese Regeln schützen vor Fehlern und Verlusten. Schalte das Vier-Augen-Prinzip oder die Prüfung nur aus, wenn es organisatorisch wirklich nicht anders geht, zum Beispiel in einem sehr kleinen Team.

### Permanente Inventur (ABC)

Hier legst du fest, nach wie vielen Tagen Artikel jeder Klasse wieder gezählt werden (standardmässig A 30, B 90, C 180 Tage) und wie viele «Artikel pro Zählung» höchstens dabei sind (standardmässig 30).

## Zählzonen

Zählzonen sind Bereiche, in denen gleichzeitig gezählt wird, zum Beispiel Keller, Kühlraum und Bar. Die Mengen aller Zonen werden pro Artikel addiert.

1. **Zone anlegen.** Trage unter «Neue Zone» einen Namen ein und klicke auf «Hinzufügen».
2. **Zone pausieren.** Mit «Deaktivieren» blendest du eine Zone aus, mit «Aktivieren» wieder ein.
3. **Zone löschen.** «Löschen» entfernt die Zone. Wurde darin schon gezählt, wird sie nur deaktiviert.

> **Tipp:** Lege Zonen so an, wie das Lager räumlich aufgeteilt ist. Dann kann jede Person eine Zone übernehmen, und niemand zählt doppelt.

## Kostenstellen

Kostenstellen zeigen, wo Ware verbraucht wird. Jeder Verkauf, jeder Schwund und jede Entnahme landet auf einer Kostenstelle. Standardmässig gibt es Bar, Küche, Frühstück und Minibar.

1. **Umbenennen.** Klicke in den Namen, ändere ihn und verlasse das Feld. Gespeichert wird automatisch.
2. **Soll setzen.** Trage unter «Soll» das Food-Cost-Ziel in Prozent ein (0 bis 100). Leer lassen, wenn es keins gibt.
3. **Neue Kostenstelle.** Trage unter «Neue Kostenstelle» den Namen ein und klicke auf «Hinzufügen».
4. **Deaktivieren.** «Deaktivieren» blendet eine Kostenstelle aus. Löschen geht nicht, weil alte Buchungen sie behalten.

### Zuordnungen

| Zuordnung | Wirkung |
| --- | --- |
| «Kassen» | Alles, was an dieser Kasse verkauft wird, zählt für die gewählte Kostenstelle (z. B. Bar-Kasse → Bar). Standard: «Nach Warengruppe» |
| «Warengruppen» | Gilt, wenn die Kasse keine eigene Kostenstelle hat, und für Schwund ohne eigene Auswahl. Standard: «Nicht zugeordnet» |

> **Hinweis:** Inventurdifferenzen bekommen nie eine Kostenstelle. Sie bleiben bewusst unerklärt.

## Kasse: Gratis-Gründe und Kartenmarken

- **«Gratis-Gründe (POS)»:** die Gründe, die an der Kasse für Gratisartikel zur Wahl stehen. Neue mit «Hinzufügen», speichern mit «Gründe speichern».
- **«Kartenmarken für „Karte offline“»:** die Kartenmarken, die beim Bezahlen am separaten Kartengerät gewählt werden. Die ersten neun lassen sich an der Kasse mit den Tasten 1–9 wählen. Speichern mit «Kartenmarken speichern».

## Benutzer anlegen

Unter «Benutzer» verwaltest du die Hotel-Benutzer. Konzernkonten werden im Konzernbereich angelegt (INV-13).

1. **Formular öffnen.** Klicke auf «Neuer Hotel-Benutzer».
2. **Angaben ausfüllen.** «Name», «Benutzername» (mindestens 2 Zeichen), «E-Mail», «Passwort» (mindestens 6 Zeichen) und «Rolle».
3. **Speichern.** Der Benutzer erscheint in der Liste und kann sich sofort mit E-Mail und Passwort anmelden.

| Rolle | Darf standardmässig |
| --- | --- |
| Administrator | Alles im Hotel |
| F&B-Manager | Artikel, Inventur inklusive Abschluss, Korrekturen, Kasse inklusive Storno und Abschluss, Kassenkonfigurator, Rezepte, Berichte |
| Lagerleiter | Artikel, Inventur inklusive Abschluss, Korrekturen, Berichte |
| Bar | Kasse (verkaufen, Rabatt, Storno, Kassenabschluss), Artikel und Bestand ansehen, blind zählen |

> **Wichtig:** Bestehende Benutzer lassen sich in der Software weder bearbeiten noch deaktivieren, und Passwörter lassen sich nicht zurücksetzen. Ist eine E-Mail-Adresse schon vergeben, meldet die Software „Email or username already exists“. Für Änderungen an bestehenden Konten wende dich an die Gruppen-Administration.

## Häufige Fragen

### Wir zählen zu zweit. Wer darf abschliessen?

Mit Vier-Augen-Prinzip darf niemand abschliessen, der mitgezählt hat. Plant eine dritte berechtigte Person für den Abschluss ein, oder lasst eine Person nur prüfen und nicht zählen.

### Eine Kostenstelle fehlt im Food Cost.

Prüfe, ob sie aktiv ist und ob ihr eine Kasse oder Warengruppen zugeordnet sind. Ohne Zuordnung landet kein Umsatz und kein Verbrauch auf ihr.

### Kann ich eine Zone umbenennen?

Lege eine neue Zone mit dem richtigen Namen an und deaktiviere die alte. Bereits gezählte Mengen bleiben der alten Zone zugeordnet.
