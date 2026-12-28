---
code: GST-05
title: EMMA Backup
subtitle: Was du machst, wenn EMMA ausfällt. Zimmerstatus, Gäste im Haus und offene Anreisen aus dem letzten Stand in PrizeBern.
topic: gaeste
audience: Rezeption
where: Linke Leiste › «Backup» (unten, bei EMMA-Ausfall)
device: Computer
version: 1.0
updated: 2026-12-28
keywords: EMMA Backup, EMMA down, EMMA Ausfall, Notfall, Backup-Modus, Backup-Bericht, Drucken, Zimmerstatus, Eingecheckt, Anreise offen, Geteilte Zimmer, EMMA-Update, Offene Check-ins, Datenalter, Nachtabschluss
related: GST-01, GST-02, GRU-01
---

Fällt EMMA aus, arbeitest du mit dem letzten Stand, den PrizeBern gespeichert hat. Die Seite «EMMA Backup» zeigt dir, welche Zimmer sauber sind, wer im Haus ist und wer noch anreist. Du kannst alles als Notfallliste drucken.

## In Kürze

- Bei einem Ausfall erscheint oben rechts ein roter Kasten und unten in der linken Leiste der Bereich «Backup».
- Alle Angaben sind ein gespeicherter Stand, nicht live. Prüfe vor jeder Entscheidung, wie alt sie sind.
- Drucke den Backup-Bericht, solange PrizeBern läuft.

## Woran du den Ausfall erkennst

Kann PrizeBern EMMA nicht erreichen, erscheint auf jeder Seite oben rechts ein roter, blinkender Kasten. Dauert der Ausfall länger, bekommen die Admins von selbst eine Nachricht aufs Handy.

```screen
title: Der rote Kasten bei einem EMMA-Ausfall
device: bare
width: 720
height: 190
---
<div style="background:#0f1724;height:190px;position:relative">
  <div style="position:absolute;top:22px;right:24px;width:400px;border-radius:8px;border:4px solid #4c0519;background:#e11d48;padding:16px 20px;color:#fff;box-shadow:0 8px 32px rgba(190,18,60,.55)">
    <div style="font-size:18px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;line-height:1.15">EMMA DOWN — BACKUP SYSTEM</div>
    <div style="margin-top:8px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#ffe4e6">Reservierungssync fehlgeschlagen · 3 ausstehende Push(es)</div>
    <div style="margin-top:12px"><span data-pin="A" data-at="r" style="font-size:11px;font-weight:700;text-transform:uppercase;text-decoration:underline">Backup-Übersicht öffnen</span></div>
  </div>
</div>
---
A: Öffnet die Seite «EMMA Backup».
```

Die zweite Zeile sagt, was nicht klappt. Der Kasten verschwindet von selbst, sobald EMMA wieder antwortet. In der Nacht zwischen 2 und 7 Uhr erscheint er erst, wenn EMMA länger als eine halbe Stunde weg ist. So stört der kurze Unterbruch beim Nachtabschluss nicht.

## Die Seite EMMA Backup

1. **Seite öffnen.** Klicke im roten Kasten auf «Backup-Übersicht öffnen». Oder klicke unten in der linken Leiste auf «Backup» (A).
2. **Datenalter prüfen.** Unter «Datenalter» (B) steht, wann die Daten zuletzt aus EMMA kamen.
3. **Liste wählen.** Klicke oben auf eine Liste (C). Die Zahl daneben sagt, wie viele Einträge sie hat.

```screen
title: Die Seite «EMMA Backup»
url: /r/front-office/backup
cover: ja
width: 1400
height: 640
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
    <div class="rail-foot"><div class="ra on" data-pin="A" data-at="r"><i data-i="AreaIconBackup"></i>Backup</div><span class="sq"><i data-i="IconBell"></i></span><span class="sq"><i data-i="IconSettings"></i></span></div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sa., 12. Dez. · Spätschicht</div><div class="desk-c"><div><b>6</b><span>Anreisen</span></div><div><b>11</b><span>Abreisen</span></div><div><b>64</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Backup</div><div class="pa-s">Ersatz, wenn EMMA ausfällt</div>
    <div class="pl"><div class="pi on">EMMA Backup</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">EMMA Backup — Front Office</div><div class="hd-s">Lokale Snapshots aus PrizeBern — nicht live EMMA.</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd col g12">
      <div style="border:1px solid rgba(251,113,133,.4);background:rgba(244,63,94,.1);border-radius:10px;padding:12px 18px"><div style="font-size:13px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#fecdd3">EMMA DOWN — BACKUP SYSTEM</div><div style="margin-top:4px;font-size:13px;color:rgba(255,228,230,.8)">Alle Angaben stammen aus dem lokalen Cache. Vor Entscheidungen manuell prüfen.</div></div>
      <div class="card" style="padding:10px 16px;width:620px"><div class="flbl" data-pin="B" data-at="r" style="display:inline-block">Datenalter</div>
        <div class="t13 mut mt8" style="line-height:1.75">Reservierungen zuletzt synchronisiert: <b class="white">vor 42 Min.</b> <span style="margin-left:6px;border-radius:999px;border:1px solid rgba(251,113,133,.3);background:rgba(244,63,94,.15);padding:1px 8px;font-size:10px;font-weight:600;text-transform:uppercase;color:#fda4af">Letzter Sync fehlgeschlagen</span><br>Zimmerstatus zuletzt synchronisiert: <b class="white">vor 40 Min.</b><br>Ältester Zimmer-EMMA-Stand (aktueller Sync): <b class="white">vor 3 Std.</b><br>Stand dieser Übersicht: <b class="white">12.12.2026, 18:14</b></div></div>
      <div class="row g12">
        <div class="card" style="min-width:150px;padding:10px 16px"><div class="flbl">Sauber / Inspiziert</div><div class="t24 b white mt4">38</div></div>
        <div class="card" style="min-width:120px;padding:10px 16px"><div class="flbl">Eingecheckt</div><div class="t24 b white mt4">57</div></div>
        <div class="card" style="min-width:120px;padding:10px 16px"><div class="flbl">Anreise offen</div><div class="t24 b white mt4">6</div></div>
        <div class="card" style="min-width:130px;padding:10px 16px"><div class="flbl">Geteilte Zimmer</div><div class="t24 b white mt4">2</div></div>
      </div>
      <div class="row g12" style="margin-top:14px">
        <div class="row g4 grow" data-pin="C" data-at="t" style="border:1px solid rgba(45,58,79,.7);border-radius:8px;padding:4px;background:#1a2332">
          <span class="grow" style="text-align:center;padding:9px 0;border-radius:6px;background:#3b6fa0;color:#fff;font-size:13px;font-weight:500">Zimmer <span style="opacity:.8">72</span></span>
          <span class="grow mut" style="text-align:center;padding:9px 0;font-size:13px;font-weight:500">Eingecheckt <span style="opacity:.7">57</span></span>
          <span class="grow mut" style="text-align:center;padding:9px 0;font-size:13px;font-weight:500">Anreise offen <span style="opacity:.7">6</span></span>
          <span class="grow mut" style="text-align:center;padding:9px 0;font-size:13px;font-weight:500">Geteilte Zimmer <span style="opacity:.7">2</span></span>
          <span class="grow mut" style="text-align:center;padding:9px 0;font-size:13px;font-weight:500">EMMA-Update</span>
        </div>
        <span class="btn out" data-pin="D" data-at="b">Backup-Bericht drucken</span>
      </div>
      <div class="card flush">
        <table class="tbl" style="font-size:13px">
          <thead><tr><th>Zimmer</th><th>Etage</th><th>Status</th><th>EMMA-Code</th><th>Datenalter</th></tr></thead>
          <tbody>
            <tr><td style="color:#fff">101</td><td>1</td><td><span class="bdg s-clean">Sauber</span></td><td>—</td><td>vor 40 Min.</td></tr>
            <tr><td style="color:#fff">102</td><td>1</td><td><span class="bdg s-dirty">Schmutzig</span></td><td>—</td><td>vor 40 Min.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: Der Bereich «Backup». Er steht unten in der Leiste.
B: Wie alt die Daten sind.
C: Die Listen.
D: Druckt den Backup-Bericht.
```

| Liste | Was du dort siehst |
| --- | --- |
| «Zimmer» | Jedes Zimmer mit Status. Oben kannst du nach Status filtern, zum Beispiel nur «Sauber». |
| «Eingecheckt» | Alle Gäste im Haus mit Zimmer und offenem Betrag |
| «Anreise offen» | Wer noch anreist, mit dem offenen Betrag |
| «Geteilte Zimmer» | Zimmer mit mehr als einer Reservierung |
| «EMMA-Update» | Die offenen Check-ins neu laden (siehe unten) |

> **Wichtig:** Die Liste zeigt den letzten Stand vor dem Ausfall. Was seither in EMMA passiert ist, fehlt. Frag bei Unklarheit das Housekeeping oder schau im Zimmer nach.

## Anreisen in der Nacht

Nach Mitternacht stehen zuoberst die Gäste von gestern, die noch fehlen. Darunter kommen die Anreisen des neuen Tages.

Ist der Night Audit gemacht, bleiben nur die Anreisen des neuen Tages. Hake den Night Audit darum gleich in der «To-Do-Liste» ab (siehe SCH-02). Das geht auch, wenn EMMA weg ist.

## Die offenen Beträge

PrizeBern holt die Beträge laufend aus EMMA, solange EMMA läuft. Nur während des Night Audits macht es Pause. Unter «Betrag von» steht, wie alt ein Betrag ist.

- **Nur ein Betrag.** Das ist noch offen. Steht dort 0.00, ist alles bezahlt.
- **Aufgeteilt nach Folio.** Folio 1 zahlt der Gast. Die anderen zahlt meist die Firma oder das Buchungsportal.
- **Ein Strich.** PrizeBern kennt den Betrag nicht. Das heisst nicht, dass nichts offen ist.

## Den Backup-Bericht drucken

Der Bericht ist deine Notfallliste auf Papier. Er hilft, falls auch PrizeBern oder das Internet ausfällt.

1. **Liste öffnen.** Öffne irgendeine Liste ausser «EMMA-Update».
2. **Drucken.** Klicke auf «Backup-Bericht drucken» (D). Das Druckfenster des Browsers öffnet sich.
3. **Ausdrucken.** Wähle den Drucker und drucke.

Der Bericht enthält alle Zimmer mit Status, alle Gäste im Haus, die offenen Anreisen und die geteilten Zimmer. Bei den Gästen steht der offene Betrag. Er ist auf Englisch.

## Offene Check-ins neu laden

Antwortet EMMA noch halb, holt PrizeBern die offenen Check-ins neu. In EMMA ändert sich dabei nichts.

1. **Liste öffnen.** Klicke oben auf «EMMA-Update».
2. **Starten.** Klicke auf «Offene Check-ins aktualisieren» (A). Danach speichert «PDF herunterladen» die Liste als Datei.
3. **Hinweise lesen.** Steht in der Spalte «Hinweis» (B) etwas, sind diese Daten vom letzten Stand und nicht frisch.
4. **Gast öffnen.** Klicke auf einen Namen. «Zur Backup-Liste» bringt dich zurück.

```screen
title: Die Liste «EMMA-Update»
url: /r/front-office/backup
width: 1100
height: 290
---
<div style="background:#0f1724;padding:22px 26px" class="col g12">
  <div class="card col g12" style="padding:16px">
    <div class="t13 mut">Geht nur durch noch offene Check-ins, holt Gast, Rate, Folio und Karte neu bei EMMA und speichert eine Liste. Es wird nichts nach EMMA zurückgeschrieben.</div>
    <div class="row g12"><span class="btn" data-pin="A" data-at="r">Offene Check-ins aktualisieren</span><span class="btn out" style="margin-left:44px">PDF herunterladen</span></div>
  </div>
  <div class="card flush">
    <table class="tbl" style="font-size:13px">
      <thead><tr><th>Zimmer</th><th>Gast</th><th>Offen</th><th style="width:320px">Hinweis</th></tr></thead>
      <tbody>
        <tr><td style="color:#fff">208</td><td style="color:#fff">Anna Keller</td><td style="color:#fecdd3">CHF 386.00</td><td style="color:#fde68a">—</td></tr>
        <tr><td style="color:#fff">315</td><td style="color:#fff">Emma Fischer</td><td style="color:#fecdd3">CHF 0.00</td><td style="color:#fde68a"><span data-pin="B" data-at="r">Folio nicht neu geladen</span></td></tr>
      </tbody>
    </table>
  </div>
</div>
---
A: Holt die Daten der offenen Check-ins neu.
B: Diese Daten sind nicht frisch.
```

## Wenn EMMA wieder läuft

Der rote Kasten verschwindet, und der Bereich «Backup» geht wieder weg. PrizeBern holt die Daten von selbst.

- **Nachtragen.** Alles, was du während des Ausfalls auf Papier gemacht hast, trägst du in EMMA nach: Check-ins, Check-outs und Zahlungen.
- **Prüfen.** Vergleiche danach die Zahlen unter «Gäste» › «Anreisen» mit EMMA (siehe GST-01).

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| „Backup-Übersicht konnte nicht geladen werden.“ | Der Ausfall ist vielleicht schon vorbei. Lade die Seite neu. |
| „Neu laden klappt gerade nicht.“ | Du siehst den letzten geladenen Stand. Schliess die Seite nicht und drucke den Bericht. |
| Die Daten sind mehrere Stunden alt. | Verlass dich nicht auf den Status. Frag beim Housekeeping nach. |
| Beim offenen Betrag steht ein Strich. | PrizeBern kennt den Betrag nicht. Kläre ihn mit dem Gast. |
| Der Knopf «Offene Check-ins aktualisieren» fehlt. | Ihn sehen nicht alle. Frag deine Vorgesetzten. |
| Der rote Kasten bleibt, obwohl EMMA läuft. | Steht darin „Manueller Backup-Modus“, hat ein Admin ihn eingeschaltet. Sag ihm Bescheid. |

## Häufige Fragen

### Kann ich im Backup jemanden einchecken?

Nein. Die Seite zeigt nur den gespeicherten Stand. Notiere den Check-in und trage ihn in EMMA nach, sobald EMMA wieder läuft.

### Warum sehe ich «Backup» manchmal auch ohne Ausfall?

Einige sehen den Bereich immer. Wichtig ist nur der rote Kasten: Erst dann ist EMMA wirklich weg.

### Aktualisiert sich die Seite von selbst?

Ja, jede Minute. Neue Daten aus EMMA kommen aber erst, wenn EMMA wieder antwortet.
