---
code: INV-06
title: Inventur prüfen und abschliessen
subtitle: Vom Knopf «Zur Prüfung» bis zur endgültigen Freigabe – wie Nachzählen, Differenzgründe, Vier-Augen-Prinzip und die Freigabe grosser Differenzen zusammenspielen.
topic: inventur
audience: Lagerleitung, F&B-Management, Direktion
where: «Lager» › «Inventur» › Inventur öffnen
device: Desktop
permission: Prüfen und abschliessen Administrator, F&B-Manager, Lagerleiter; endgültige Freigabe Administrator oder Konzern
version: 1.0
updated: 2026-12-12
keywords: Inventur abschliessen, Prüfung, Freigabe, Vier-Augen-Prinzip, Nachzählen, Differenz, Differenzgrund, Wertdifferenz, Live-Kontrolle, Protokoll, PDF, Excel, Direktion, Stocktake
related: INV-04, INV-05, INV-11
---

Wenn alles gezählt ist, beginnt die Kontrolle. Die Software sorgt mit festen Regeln dafür, dass grosse Abweichungen nachgezählt, begründet und von einer zweiten Person freigegeben werden. Erst beim Abschluss wird der Bestand korrigiert. Diese Anleitung führt durch alle Schritte und erklärt, warum die Software manchmal noch nicht abschliessen lässt.

## Der Ablauf im Überblick

| Schritt | Wer | Was passiert |
| --- | --- | --- |
| 1. Zählen | Zählende | Status «In Arbeit» (INV-04, INV-05) |
| 2. «Zur Prüfung» | Zählende oder Prüfende | Grosse Differenzen werden einmal zum Nachzählen markiert |
| 3. Nachzählen | Zählende | Nur die markierten Positionen, die zweite Zählung ersetzt die erste |
| 4. «Zur Prüfung» | Zählende oder Prüfende | Status «Prüfung», Zählen gesperrt |
| 5. Gründe erfassen | Prüfende | Jede grössere Differenz bekommt einen Grund |
| 6. «Inventur abschließen» | Eine Person, die nicht mitgezählt hat | Bestand wird korrigiert, oder es braucht noch die Freigabe der Direktion |
| 7. «Endgültig freigeben» | Administrator oder Konzern | Nur bei sehr grossen Gesamtdifferenzen |

## Während des Zählens: die Live-Kontrolle

Prüfende verfolgen die Zählung mit «Live». Die Seite «Live-Kontrolle» aktualisiert sich von selbst.

- **Kennzahlen:** «Fortschritt», «Zählen gerade», «Mit Barcode», «Differenz bisher», «Zu prüfen»
- **Reiter:** «Zonen», «Offene Artikel», «Warengruppen», «Gelernte Barcodes»
- **«Neueste Zählungen»:** wer wann was in welcher Zone gezählt hat; neue Einträge leuchten kurz auf
- **«Vielleicht doppelt gezählt»:** mehrere Personen haben denselben Artikel in derselben Zone gezählt. Stimmt die Summe nicht, entfernst du einen Eintrag mit «Entfernen».
- **«Handy verbinden»:** zeigt den QR-Code für weitere Zählende (INV-05)

> **Tipp:** Unter «Gelernte Barcodes» kannst du einen falsch angelernten Code mit «Rückgängig» wieder vom Artikel lösen.

## Zur Prüfung geben

1. **Vollständigkeit prüfen.** Der Reiter «Ungezählt» muss leer sein. Fehlende Artikel werden gezählt oder mit 0 erfasst.
2. **Zur Prüfung geben.** Klicke auf «Zur Prüfung».
3. **Nachzählen, falls verlangt.** Haben Positionen eine grosse Differenz, bleibt die Inventur «In Arbeit». Die Meldung lautet sinngemäss „n Positionen haben eine große Differenz. Bitte nachzählen, dann erneut zur Prüfung geben.“ Die Positionen stehen im Reiter «Nachzählen» und tragen das Zeichen «Nachzählen».
4. **Erneut zur Prüfung geben.** Nach dem Nachzählen klickst du noch einmal auf «Zur Prüfung». Jetzt wechselt der Status zu «Prüfung».

> **Wichtig:** Nachgezählt wird **nur einmal**. Die zweite Zählung **ersetzt** die erste vollständig. Standardmässig wird ab einer Wertdifferenz von 50 nachgezählt (Einstellung des Hotels).

Wer in der Prüfung noch etwas ändern muss, klickt auf «Zurück zum Zählen». Die Inventur ist dann wieder «In Arbeit».

## Differenzen begründen

In der Prüfung sehen Prüfende Systemmenge, gezählte Menge, «Differenz» und «Wertdifferenz». Für jede Position mit einer grösseren Wertdifferenz braucht es einen Grund.

1. **Reiter Differenzen öffnen.** Klicke auf «Differenzen».
2. **Grund wählen.** Wähle in der Spalte «Grund» unter «Grund wählen …» den passenden Eintrag.
3. **Notiz ergänzen.** Schreibe bei Bedarf eine kurze Erklärung in «Notiz (optional)».

Die Standard-Gründe sind:

| Grund | Typischer Fall |
| --- | --- |
| Bruch / Verderb | Flasche zerbrochen, Ware verdorben |
| Ausschank / Verbrauch nicht gebucht | Ausgeschenkt, aber nicht an der Kasse erfasst |
| Einladung / Kulanz nicht gebucht | Getränk offeriert, ohne Gratisbuchung |
| Fehlbuchung Wareneingang | Lieferung falsch oder doppelt gebucht |
| Zählfehler | Falsch gezählt, Nachzählung bestätigt es |
| Diebstahl / Verlust | Ware fehlt ohne Erklärung |
| Sonstiges | Alles andere, mit Notiz |

> **Wichtig:** Ohne Gründe lässt sich nicht abschliessen. Die Meldung lautet „Bitte zuerst für alle größeren Differenzen einen Grund angeben.“ Standardmässig ist ab einer Wertdifferenz von 20 ein Grund nötig.

## Abschliessen

1. **Abschliessen.** Klicke auf «Inventur abschließen».
2. **Ergebnis lesen.** Entweder ist die Inventur jetzt «Abgeschlossen», oder sie wartet auf die Freigabe der Direktion (siehe unten).

### Vier-Augen-Prinzip

> **Wichtig:** Wer bei der Inventur **mitgezählt** hat, kann sie **nicht freigeben**. Die Software meldet „Wer mitgezählt hat, kann nicht freigeben. Bitte eine andere Person freigeben lassen.“ Hat zum Beispiel eine Administratorin allein gezählt, muss eine zweite berechtigte Person abschliessen. Plant das vorher ein.

### Freigabe grosser Differenzen

Ist die Summe aller Wertdifferenzen (positiv und negativ zusammengezählt) sehr hoch, reicht eine Freigabe nicht. Standardmässig gilt das ab 1000.

1. **Erste Freigabe.** Eine prüfende Person ohne Direktionsrecht klickt auf «Inventur abschließen». Die Software meldet „Ihre Freigabe ist erfasst. Die Inventur wartet jetzt auf die Freigabe durch Direktion oder Konzern.“ Die Inventur trägt das Zeichen «Wartet auf Direktion», und es wird eine Benachrichtigung verschickt.
2. **Endgültige Freigabe.** Ein Administrator des Hotels oder eine berechtigte Person aus dem Konzern öffnet die Inventur und klickt auf «Endgültig freigeben».

Unter «Freigaben» sieht man, wer auf welcher Stufe freigegeben hat: «Prüfung» und «Direktion / Konzern».

## Was beim Abschluss passiert

- Der Bestand jedes Artikels wird um die Differenz korrigiert (Bewegung „Inventur: …“). Unter 0 geht kein Bestand.
- Der Lagerwert wird eingefroren und ist der Anfangsbestand für die nächste Auswertung: „Lagerwert beim Abschluss: … Dieser Stand ist der Anfangsbestand für die nächste Auswertung.“
- Die Inventur ist **gesperrt** und lässt sich nicht mehr bearbeiten („Inventur kann nicht bearbeitet werden“).
- Es erscheint der Link «Wareneinsatz ansehen» zum Bericht über diese Periode (INV-11).

## Protokoll und Export

Prüfende können die Inventur als Dokument sichern:

| Knopf | Inhalt |
| --- | --- |
| «Protokoll (PDF)» | Druckbares Protokoll mit Feldern für „Datum, Unterschrift“ |
| «Excel» | Arbeitsmappe mit den Blättern „Protokoll“ und „Zähleinträge“ |

> **Tipp:** Drucke das PDF-Protokoll nach dem Abschluss aus und lass es von zählender und prüfender Person unterschreiben. So ist die Inventur auch auf Papier belegt.

## Häufige Fragen

### Der Knopf «Inventur abschließen» bringt eine Fehlermeldung. Was fehlt?

| Meldung | Lösung |
| --- | --- |
| „Bitte zuerst zur Prüfung geben.“ | Erst «Zur Prüfung» klicken |
| „Es sind noch ungezählte Positionen vorhanden.“ | Reiter «Ungezählt» abarbeiten, fehlende Artikel mit 0 erfassen |
| „Es sind noch Positionen nachzuzählen.“ | Reiter «Nachzählen» abarbeiten |
| „Bitte zuerst für alle größeren Differenzen einen Grund angeben.“ | Gründe in «Differenzen» erfassen |
| „Wer mitgezählt hat, kann nicht freigeben. …“ | Eine andere berechtigte Person abschliessen lassen |
| „Die Freigabe durch Direktion oder Konzern steht noch aus.“ | Auf «Endgültig freigeben» durch Administrator oder Konzern warten |

### Kann ich eine abgeschlossene Inventur noch korrigieren?

Nein, sie ist gesperrt. Stellst du danach einen Fehler fest, buchst du ihn als Korrektur im Bestand (INV-03), mit Grund und, wenn passend, mit Kostenstelle.

### Wo sehe ich, wie gross der Verlust war?

Im Bericht «Wareneinsatz ansehen» direkt in der Inventur und auf der Seite «Inventurdifferenzen» (INV-11).
