---
code: ZIM-05
title: Abreisen
subtitle: Zeigt dir alle Gäste, die heute abreisen. Du siehst, wer schon ausgecheckt ist und wer das Zimmer reinigt.
topic: zimmer
audience: Housekeeping-Leitung, Rezeption
where: Linke Leiste › «Reinigung» › «Abreisen»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Abreisen, Abreise, Daily departures, Departures, Check-out, Auschecken, ausgecheckt, Checked out, In room, Gast noch im Zimmer, späte Abreise, Late Check-out, Spätabreise, Abreisezeit, Checkout, Assigned, Unassigned, nicht zugewiesen, Refresh from EMMA, Last synced, Stale, Unmapped EMMA rooms, EMMA expected, Zimmerzuweisung, Etage, Floor
related: ZIM-02, ZIM-06, ZIM-03, GST-01
---

Jeden Tag reisen Gäste ab, und ihre Zimmer müssen bis zur nächsten Anreise sauber sein. Die Seite «Abreisen» zeigt dir alle Abreisen des Tages, nach Etage geordnet. Du siehst, wer noch im Zimmer ist, wer schon weg ist und wer das Zimmer reinigt.

## In Kürze

- Schau am Morgen, ob jede Abreise jemandem zugewiesen ist. Dann steht bei «Unassigned» eine 0.
- Die Gäste und Zeiten kommen aus EMMA. Checkt die Rezeption einen Gast aus, steht bei ihm kurz danach «Checked out».
- Zuweisen machst du nicht in der Tabelle, sondern mit «Zimmerzuweisung» oder auf dem Zuweisungsboard.

## Bevor du startest

Die Seite gehört zum Housekeeping und steht in der linken Leiste unter «Reinigung». Ihre Beschriftungen sind englisch. Die Anleitung nennt sie so, wie sie auf dem Bildschirm stehen.

## Die Abreisen des Tages ansehen

1. **Seite öffnen.** Klicke in der linken Leiste auf «Reinigung» und dann auf «Abreisen». Du siehst die Abreisen von heute.
2. **Stand prüfen.** Neben «Last synced» steht, wann die Daten zuletzt aus EMMA kamen (A).
3. **Neu laden.** Brauchst du den neusten Stand, klicke auf «Refresh from EMMA» (B).
4. **Offene Zimmer finden.** «Unassigned» (C) zählt die Abreisen, die noch niemand reinigt. In der Tabelle steht bei ihnen „—“.
5. **Verteilen.** Klicke auf «Zimmerzuweisung» (E), um die offenen Zimmer zu verteilen (siehe ZIM-02).

```screen
title: Die Abreisen von heute, drei Zimmer hat noch niemand
url: /s/departures
cover: ja
width: 1320
height: 720
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconBoard"></i>Board<b class="rb" style="background:#3b6fa0">3</b></div>
    <div class="ra on"><i data-i="AreaIconCleaning"></i>Reinigung</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Team</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Haus heute</div><div class="desk-c" style="justify-content:space-between;gap:6px"><div><b>14</b><span>Schmutzig</span></div><div><b>3</b><span style="white-space:nowrap">In Arbeit</span></div><div class="warn"><b>5</b><span>Kontrolle</span></div></div><div class="bar"><i style="width:62%"></i></div><div class="desk-cap">40 von 64 Zimmern fertig</div></div>
    <div class="pa-t">Reinigung</div><div class="pa-s">Offene Zimmer und Abreisen von heute</div>
    <div class="pl"><div class="pi">Offene Aufgaben <span class="cnt info">17</span></div><div class="pi on">Abreisen <span class="cnt info">12</span></div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Daily departures</div><div class="hd-s">Rooms with guests departing on the selected day — use room assignment to distribute work.</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span><span class="btn out" data-pin="B" data-at="b">Refresh from EMMA</span><span class="btn" data-pin="E" data-at="b">Zimmerzuweisung</span></div>
    </header>
    <div class="row g16" style="align-items:flex-end;padding:12px 20px;background:rgba(36,48,68,.4)">
      <div class="field"><span class="flbl" style="font-size:10px;text-transform:uppercase;letter-spacing:.05em">Date</span><div class="inp sm" style="width:176px">13.12.2026</div></div>
      <span class="mut" style="padding-bottom:9px;display:inline-block" data-pin="A" data-at="r">Last synced: 13.12.26, 08:42</span>
    </div>
    <div class="bd col" style="gap:20px">
      <div class="grid5" style="gap:12px">
        <div class="card" style="padding:16px 18px"><div class="t10 b up mut">Departures</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">12</div></div>
        <div class="card" style="padding:16px 18px"><div class="t10 b up mut">Assigned</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">9</div></div>
        <div class="card" style="padding:16px 18px" data-pin="C" data-at="tr"><div class="t10 b up mut">Unassigned</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">3</div></div>
        <div class="card" style="padding:16px 18px"><div class="t10 b up mut">EMMA expected</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">12</div><div class="t12 mut mt4">Today only</div></div>
        <div class="card" style="padding:16px 18px"><div class="t10 b up mut">Unmapped rooms</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">0</div><div class="t12 mut mt4">No local room match</div></div>
      </div>
      <div class="card flush">
        <div style="padding:12px 16px;background:rgba(255,255,255,.05);border-bottom:1px solid var(--bd6)"><div class="t14 b white">Floor 2</div><div class="t12 mut">4 departures</div></div>
        <table class="tbl">
          <thead><tr><th>Room</th><th>Guest</th><th>Checkout</th><th>Status</th><th>Assigned to</th></tr></thead>
          <tbody>
            <tr><td>203</td><td>Brunner Lea</td><td>10:00</td><td><span style="font-size:12px;font-weight:500;color:#94a3b8">Checked out</span></td><td>Cleaner · Nina Graf</td></tr>
            <tr><td>207</td><td>Keller Tobias</td><td>11:00</td><td><span style="display:inline-block;font-size:12px;font-weight:500;color:#fff" data-pin="D" data-at="r">In room</span></td><td>Cleaner · Nina Graf</td></tr>
            <tr><td>214</td><td>Sommer Paul</td><td>14:00</td><td><span style="font-size:12px;font-weight:500;color:#fff">In room</span></td><td>—</td></tr>
            <tr><td>219</td><td>Frei Martina</td><td>—</td><td><span style="font-size:12px;font-weight:500;color:#94a3b8">Checked out</span></td><td>Cleaner · Tomás Silva</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: Wann die Daten zuletzt aus EMMA kamen.
B: Holt die Abreisen neu aus EMMA.
C: So viele Abreisen reinigt noch niemand.
D: Der Gast ist noch im Zimmer.
E: Öffnet das Fenster «Zimmerzuweisung».
```

Die Seite lädt sich jede Minute von selbst neu. Im Feld «Date» kannst du auch einen anderen Tag wählen.

### Die Zahlen oben

| Zahl | Was sie zählt |
| --- | --- |
| «Departures» | Alle Abreisen des Tages. |
| «Assigned» und «Unassigned» | Abreisen mit und ohne Reinigungskraft. |
| «EMMA expected» | So viele Abreisen zählt EMMA für heute. Für andere Tage steht dort „—“. |
| «Unmapped rooms» | Abreisen in Zimmern, die PrizeBern nicht kennt. Normalerweise 0. |

### Die Spalten der Tabelle

| Spalte | Was sie zeigt |
| --- | --- |
| «Room» und «Guest» | Das Zimmer und der Name des Gastes. |
| «Checkout» | Die Abreisezeit, die in EMMA steht. Steht keine Zeit in EMMA, siehst du „—“. |
| «Status» | «Checked out»: Der Gast ist ausgecheckt. «In room»: Er ist noch im Haus. |
| «Assigned to» | Wer das Zimmer heute reinigt. „—“ heisst: noch niemand. |

## Späte Abreisen

Bleibt ein Gast länger, steht bei ihm weiter «In room». In der Spalte «Checkout» siehst du die Zeit, die in EMMA steht, zum Beispiel 14:00.

1. **Zeit prüfen.** Schau in der Spalte «Checkout», bis wann der Gast bleibt. Fehlt die Zeit oder stimmt sie nicht, frag an der Rezeption nach.
2. **Zimmer zugewiesen lassen.** Auf dem Handy der Reinigungskraft steht bei dem Zimmer „Gast noch im Zimmer“ (siehe ZIM-03). Sie reinigt zuerst die Zimmer, deren Gäste schon weg sind.
3. **Spät einplanen.** Reist der Gast erst am Nachmittag ab, gib das Zimmer auf dem Zuweisungsboard jemandem, der dann noch arbeitet (siehe ZIM-02).
4. **Auf das Auschecken achten.** Sobald der Gast in EMMA ausgecheckt ist, wechselt die Zeile auf «Checked out». Jetzt kann die Reinigung beginnen.

> **Beispiel:** Paul Sommer in Zimmer 214 reist um 14:00 ab. Bis die Rezeption ihn auscheckt, steht bei ihm «In room». Auf dem Zuweisungsboard steht bei seinem Zimmer „Gast noch im Zimmer — zuerst anklopfen“.

## So hängt die Seite mit der Reinigung zusammen

Die Seite «Abreisen» ist der Anfang. Danach läuft jedes Zimmer durch diese Stationen:

- **Zuweisen.** Abreisen ohne Reinigungskraft verteilst du mit «Zimmerzuweisung» oder auf dem Zuweisungsboard (siehe ZIM-02). Der Link «Open assignment board» unten auf der Seite führt direkt dorthin.
- **Reinigen.** Die Reinigungskraft sieht das Zimmer auf ihrem Handy mit „Abreise heute“ (siehe ZIM-03).
- **Offen bleiben.** Bis das Zimmer sauber gemeldet ist, steht es unter «Offene Aufgaben» im Reiter «Abreisen» (siehe ZIM-06).
- **Kontrollieren.** Danach kommt es in die Liste der Inspektionen (siehe ZIM-04).

Ausgecheckte Gäste bleiben bis zum Ende des Tages in der Liste. So siehst du auch am Nachmittag noch, wer welches Zimmer hat.

## An der Rezeption

Die Seite «Abreisen» öffnet nur das Housekeeping. An der Rezeption zeigt die Zahl «Abreisen» oben in der linken Leiste, wie viele Gäste heute abreisen. Die Gäste selbst findest du unter «Gäste» › «Im Haus» (siehe GST-01).

Was du in EMMA machst, sieht das Housekeeping kurz danach auf seiner Seite:

- **Auschecken.** Checkst du einen Gast in EMMA aus, steht bei ihm «Checked out». Das Zimmer kann gereinigt werden.
- **Späte Abreise.** Achte darauf, dass die abgemachte Abreisezeit in EMMA steht. Nur dann sieht das Housekeeping sie in der Spalte «Checkout».
- **Bescheid geben.** Sag dem Housekeeping bei einer späten Abreise trotzdem Bescheid, zum Beispiel im Team-Chat (siehe GRU-03).

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Neben «Last synced» steht «Stale». | Die Daten sind älter als 15 Minuten. Klicke auf «Refresh from EMMA». |
| Ein gelber Kasten „Expected … departures from EMMA but found …“ erscheint. | In der Liste fehlen Abreisen, die EMMA kennt. Klicke auf «Refresh from EMMA». Bleibt der Kasten, gib dem Admin Bescheid. |
| Ein Kasten «Unmapped EMMA rooms» erscheint. | PrizeBern kennt diese Zimmer aus EMMA nicht, sie lassen sich nicht zuweisen. Gib dem Admin Bescheid. |
| Ein Gast ist abgereist, die Zeile zeigt noch «In room». | Klicke auf «Refresh from EMMA». Ändert sich nichts, frag an der Rezeption, ob der Gast in EMMA ausgecheckt ist. |
| Der Knopf «Refresh from EMMA» fehlt. | Die Seite lädt sich trotzdem jede Minute neu. Brauchst du den Knopf, frag den Admin. |

## Häufige Fragen

### Kann ich in der Tabelle Zimmer zuweisen?

Nein, die Tabelle zeigt nur den Stand. «Zimmerzuweisung» öffnet dasselbe Fenster wie auf dem Zuweisungsboard. Einzelne Zimmer verschiebst du auf dem Board (siehe ZIM-02).

### Kann ich die Abreisen von morgen sehen?

Ja. Wähle im Feld «Date» den Tag. Du siehst dann die Gäste, die schon im Haus sind und an diesem Tag abreisen. Gäste, die erst noch anreisen, fehlen in dieser Liste.

### Warum steht ein ausgecheckter Gast noch in der Liste?

Am heutigen Tag bleiben alle Abreisen stehen, auch wenn der Gast schon weg ist. An der Spalte «Assigned to» siehst du, wer das Zimmer reinigt.

### Was heisst «EMMA expected»?

So viele Abreisen zählt EMMA für heute. Fehlen in der Liste Abreisen, erscheint oben ein gelber Kasten (siehe Tabelle oben).
