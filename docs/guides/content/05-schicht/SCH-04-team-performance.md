---
code: SCH-04
title: Team-Performance
subtitle: Drei Zahlen zu den letzten sieben Tagen. Wie lange Reinigungen und Serviceanfragen dauern und wer wie viel erledigt hat.
topic: schicht
audience: Housekeeping-Leitung
where: Linke Leiste › «Team» › «Performance»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Performance, Team-Performance, Leistung, Auswertung, Kennzahlen, Statistik, Durchschnitt, Reinigungszeit, Avg. clean time, Avg. request resolve, Serviceanfragen, Bearbeitungszeit, Tasks completed per housekeeper, erledigte Aufgaben, Sekunden, letzte sieben Tage, No data yet
related: SRV-01, ZIM-03, SCH-03, ZIM-02
---

Die Seite «Performance» fasst die letzten sieben Tage in wenigen Zahlen zusammen. Du siehst, wie lange Serviceanfragen im Schnitt offen sind und wie viel jede Reinigungskraft erledigt hat. Die Zahlen zeigen, dass etwas länger dauert, aber nicht warum.

## In Kürze

- Die Seite zeigt immer die letzten sieben Tage bis jetzt. Einen anderen Zeitraum kannst du nicht wählen.
- Zeiten stehen in Sekunden: 3600s sind eine Stunde.
- Lies die Zahlen als Hinweis, nicht als Urteil über einzelne Personen.

## Bevor du startest

Die Seite ist englisch beschriftet. Diese Anleitung erklärt jede Zahl auf Deutsch.

## Die Seite öffnen

1. **Bereich öffnen.** Klicke in der linken Leiste auf «Team».
2. **Seite öffnen.** Klicke auf «Performance» (A). Die Zahlen laden von selbst.

```screen
title: Die Seite «Performance» mit den Zahlen der letzten sieben Tage
url: /s/performance
width: 1240
height: 432
cover: ja
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconBoard"></i>Board</div>
    <div class="ra"><i data-i="AreaIconCleaning"></i>Reinigung</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra on"><i data-i="AreaIconGuests"></i>Team</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Haus heute</div><div class="desk-c" style="gap:14px"><div><b>18</b><span>Schmutzig</span></div><div><b>6</b><span>In Arbeit</span></div><div class="warn"><b>9</b><span>Kontrolle</span></div></div><div class="bar"><i style="width:58%"></i></div><div class="desk-cap">42 von 72 Zimmern fertig</div></div>
    <div class="pa-t">Team</div><div class="pa-s">Schichtplan und Leistung</div>
    <div class="pl"><div class="pi">Schichtplan</div><div class="pi on" data-pin="A" data-at="in">Performance</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Performance</div><div class="hd-s">Averages and throughput</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd col" style="gap:32px">
      <div class="grid2" style="gap:16px">
        <div class="card" style="padding:20px"><div style="font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--mu)"><span data-pin="B" data-at="r">Avg. clean time</span></div><div class="mono" style="margin-top:8px;font-size:30px;font-weight:600;color:#fff">0s</div></div>
        <div class="card" style="padding:20px"><div style="font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--mu)"><span data-pin="C" data-at="r">Avg. request resolve</span></div><div class="mono" style="margin-top:8px;font-size:30px;font-weight:600;color:#fff">2700s</div></div>
      </div>
      <div>
        <div style="font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--mu)"><span data-pin="D" data-at="r">Tasks completed per housekeeper</span></div>
        <div style="margin-top:16px;font-size:14px;color:var(--mu)">No data yet.</div>
      </div>
    </div>
  </main>
</div>
---
A: Die Seite im Bereich «Team».
B: Wie lange eine Reinigung im Schnitt dauert.
C: Wie lange eine Serviceanfrage im Schnitt offen ist.
D: Wie viel jede Reinigungskraft erledigt hat.
```

## Was die Zahlen bedeuten

| Anzeige | Was sie zählt |
| --- | --- |
| «Avg. clean time» | Wie lange eine Reinigung im Schnitt dauert, vom Beginn bis zum Ende (B). |
| «Avg. request resolve» | Wie lange es im Schnitt dauert, bis eine Serviceanfrage erledigt ist. Gezählt wird ab dem Moment, in dem die Anfrage erfasst wurde (C). |
| «Tasks completed per housekeeper» | Eine Karte pro Reinigungskraft mit der Zahl der Punkte, die sie in der Zimmer-Checkliste abgehakt hat (D). |

> **Beispiel:** Bei «Avg. request resolve» steht 2700s. Geteilt durch 60 sind das 45 Minuten. Im Schnitt war eine Anfrage also eine Dreiviertelstunde offen, bis jemand sie erledigt hatte.

> **Hinweis:** Im Moment misst PrizeBern die Dauer einer Reinigung noch nicht, und auf dem Handy werden keine Checklisten abgehakt. Darum steht bei «Avg. clean time» 0s und unter «Tasks completed per housekeeper» „No data yet.“ Echte Werte liefert zurzeit nur «Avg. request resolve».

## Die Zahlen fair lesen

Ein Durchschnitt über sieben Tage ist schnell gelesen, aber leicht missverstanden. Achte auf diese Punkte:

- **Wartezeit zählt mit.** Die Zeit läuft ab dem Erfassen der Anfrage, nicht erst ab der Übernahme. Wartet eine Anfrage lange, weil alle beschäftigt sind, wird der Schnitt länger, auch wenn die Arbeit selbst schnell ging.
- **Ein Ausreisser zählt viel.** Bleibt eine einzige Anfrage über Nacht offen, zieht sie den Schnitt der ganzen Woche nach oben.
- **Nur übernommene Anfragen.** Abgebrochene Anfragen und solche, die nie jemand übernommen hat, zählen nicht mit.
- **Das ganze Team.** «Avg. request resolve» gilt für alle zusammen. Über einzelne Personen sagt die Zahl nichts.
- **Punkte, nicht Zimmer.** Bei «Tasks completed per housekeeper» zählt jeder abgehakte Punkt. Wer mehr Schichten oder grössere Zimmer hatte, hat mehr Punkte. Vergleiche Personen nur mit Blick auf den Schichtplan (siehe SCH-03).

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Bei «Avg. clean time» steht 0s. | Die Reinigungszeit wird noch nicht gemessen. Lass die Zahl beiseite. |
| Unter «Tasks completed per housekeeper» steht „No data yet.“ | In den letzten sieben Tagen wurden keine Punkte in einer Zimmer-Checkliste abgehakt. |
| Bei «Avg. request resolve» steht 0s. | In den letzten sieben Tagen wurde keine übernommene Anfrage erledigt. |
| In der linken Leiste fehlt «Performance». | Die Seite ist für dich nicht freigeschaltet. Brauchst du sie, frag einen Admin. |

## Häufige Fragen

### Kann ich einen anderen Zeitraum wählen?

Nein, es sind immer die letzten sieben Tage bis jetzt. Willst du Wochen vergleichen, schau jede Woche am gleichen Tag nach und notiere dir die Zahl.

### Sehen die Reinigungskräfte diese Seite?

Nein. Auf dem Handy der Reinigungskräfte gibt es die Seite nicht.

### Warum ist die Seite englisch?

Sie ist noch nicht übersetzt. Die Zahlen bedeuten trotzdem das, was in dieser Anleitung steht.
