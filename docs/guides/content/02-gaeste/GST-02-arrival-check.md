---
code: GST-02
title: Arrival Check
subtitle: Bereitet die Anreisen des Tages in EMMA vor. Du startest ihn, er arbeitet alle Gäste ab, und du erledigst nur noch, was er nicht selbst lösen kann.
topic: gaeste
audience: Rezeption
where: Linke Leiste › «Arrival Check»
device: Computer
version: 2.0
updated: 2026-12-19
keywords: Arrival Check, Anreise-Check, Anreisen vorbereiten, EMMA, Folio, Posten verschieben, VCC, virtuelle Kreditkarte, Kreditkarte belasten, BernTicket, Platzhalter-E-Mail, Booking.com, Expedia, Agoda, Manuell, Manuelle Bearbeitung, Fehlgeschlagen, Übersprungen, Abbrechen, Fortsetzen, pausiert, Check erledigt
related: GST-01, GST-04
---

Bevor ein Gast ankommt, muss seine Reservierung in EMMA stimmen: Die Posten stehen auf dem richtigen Folio, die Kreditkarte der Buchungsplattform ist belastet und das BernTicket ist angelegt. Der Arrival Check erledigt das für alle Anreisen, einen Gast nach dem anderen.

## In Kürze

- Starte den Check jeden Tag, sobald die Anreisen in EMMA stehen, und noch einmal nach neuen Buchungen.
- Er arbeitet von allein. Du musst nur auswählen und starten.
- Gäste, bei denen du etwas von Hand machen musst, stehen danach oben auf der Seite, bis jemand sie erledigt.

## Bevor du startest

Schliesse in EMMA alle Reservierungen von heute, die du gerade offen hast. Eine offene Reservierung kann der Arrival Check nicht bearbeiten.

## Was der Arrival Check für dich erledigt

Für jeden Gast macht er das, was zu seiner Buchung passt:

- **Posten verschieben.** Zimmer, Frühstück und Taxen kommen auf das richtige Folio, je nachdem, wo der Gast gebucht hat.
- **Kreditkarte belasten.** Bei Buchungen über Plattformen wie Booking.com, Expedia oder Agoda belastet er die virtuelle Kreditkarte (VCC) der Plattform. Die eigene Kreditkarte eines Gastes belastet er nie.
- **BernTicket anlegen.** Jeder Gast bekommt sein Ticket für den öffentlichen Verkehr (siehe GST-04).
- **E-Mail aufräumen.** Er löscht Platzhalter-Adressen der Plattformen wie „…@guest.booking.com“. Echte Adressen bleiben stehen.

> **Hinweis:** Ist er sich bei einem Gast nicht sicher, ändert er nichts und meldet ihn dir am Schluss. Folio 3 fasst er nie an.

## Anreisen prüfen lassen

1. **Seite öffnen.** Klicke in der linken Leiste auf «Arrival Check». Du siehst die Anreisen von heute.
2. **Liste aktualisieren.** Klicke oben rechts auf «Reservierungen synchronisieren» (A). Dann sind auch Buchungen von eben dabei.
3. **Gäste auswählen.** Klicke auf «Alle auswählen» (B). Einzelne Gäste wählst du mit dem Kästchen vorne in der Zeile.
4. **Starten.** Klicke auf «Anreise-Check starten» (C). Die Seite zeigt jetzt, wie der Check vorankommt.

```screen
title: Die Anreisen von heute, sechs Gäste sind ausgewählt
url: /r/arrival-check
width: 1320
height: 600
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra on"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sa., 12. Dez. · Frühschicht</div><div class="desk-c"><div><b>8</b><span>Anreisen</span></div><div><b>11</b><span>Abreisen</span></div><div><b>64</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Arrival Check</div><div class="pa-s">Reservierungen vor der Anreise prüfen</div>
    <div class="pl"><div class="pi on">Arrival Check</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Arrival Check</div><div class="hd-s">Reservierungen auswählen und Check starten</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span><span class="btn out" data-pin="A" data-at="bl">Reservierungen synchronisieren</span></div>
    </header>
    <div class="bd">
      <div class="card flush">
        <div class="row g4" style="padding:8px;background:rgba(36,48,68,.4);border-bottom:1px solid var(--bd6)">
          <span style="padding:8px 16px;border-radius:8px;background:var(--pn);box-shadow:0 0 0 1px var(--bd);font-weight:500;color:#fff">Anreisen</span>
          <span style="padding:8px 16px;font-weight:500;color:var(--mu)">Queue</span>
          <span style="padding:8px 16px;font-weight:500;color:var(--mu)">Check-Ins erledigt</span>
        </div>
        <div class="row between g12" style="padding:12px 16px;border-bottom:1px solid var(--bd6)">
          <div class="inp ph grow" style="min-height:40px;min-width:176px;white-space:nowrap;padding-left:16px">Gast, Res.-Nr., Zimmer…</div>
          <div class="row g8 none">
            <span class="btn out sm" data-pin="B" style="border-radius:8px;font-size:14px;margin-right:10px;padding-right:18px">Alle auswählen</span>
            <span class="mut">6 von 8 ausgewählt</span>
            <span class="chk" style="margin:0 2px 0 14px">Bereits erledigte erneut ausführen</span>
            <span class="btn sm" data-pin="C" data-at="bl" style="border-radius:8px;font-size:14px;font-weight:600">Anreise-Check starten</span>
          </div>
        </div>
        <table class="tbl">
          <thead><tr><th style="width:64px"></th><th style="color:#fff;font-size:11px">Gast</th><th style="font-size:11px">Res.</th><th style="font-size:11px">Zimmer</th><th style="font-size:11px">An / Ab</th><th style="font-size:11px">Typ</th><th style="font-size:11px">Pax</th></tr></thead>
          <tbody>
            <tr><td><span class="chk"></span></td><td style="color:#fff;font-weight:500">Anna Keller <span data-pin="D" data-at="r" style="margin-left:8px;border-radius:999px;border:1px solid rgba(16,185,129,.3);background:rgba(16,185,129,.15);padding:2px 8px;font-size:10px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#6ee7b7">Check erledigt</span></td><td>0178123401</td><td style="color:#fff">208</td><td>2026-12-12 <span style="opacity:.5;margin:0 6px">→</span> 2026-12-14</td><td>Standard</td><td style="color:#fff">2</td></tr>
            <tr style="background:rgba(99,102,241,.1)"><td><span class="chk on"></span></td><td style="color:#fff;font-weight:500">Emma Fischer</td><td>0178123402</td><td style="color:#fff">315</td><td>2026-12-12 <span style="opacity:.5;margin:0 6px">→</span> 2026-12-13</td><td>Standard</td><td style="color:#fff">1</td></tr>
            <tr style="background:rgba(99,102,241,.1)"><td><span class="chk on"></span></td><td style="color:#fff;font-weight:500">Jonas Weber</td><td>0178123403</td><td style="color:#fff">—</td><td>2026-12-12 <span style="opacity:.5;margin:0 6px">→</span> 2026-12-15</td><td>Corner</td><td style="color:#fff">2</td></tr>
            <tr><td><span class="chk"></span></td><td style="color:#fff;font-weight:500">Lea Brunner <span style="margin-left:8px;border-radius:999px;border:1px solid rgba(16,185,129,.3);background:rgba(16,185,129,.15);padding:2px 8px;font-size:10px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#6ee7b7">Check erledigt</span></td><td>0178123404</td><td style="color:#fff">517</td><td>2026-12-12 <span style="opacity:.5;margin:0 6px">→</span> 2026-12-16</td><td>View</td><td style="color:#fff">2</td></tr>
            <tr style="background:rgba(99,102,241,.1)"><td><span class="chk on"></span></td><td style="color:#fff;font-weight:500">Luca Bernasconi</td><td>0178123406</td><td style="color:#fff">412</td><td>2026-12-12 <span style="opacity:.5;margin:0 6px">→</span> 2026-12-13</td><td>Standard</td><td style="color:#fff">1</td></tr>
            <tr style="background:rgba(99,102,241,.1)"><td><span class="chk on"></span></td><td style="color:#fff;font-weight:500">Marco Rossi</td><td>0178123407</td><td style="color:#fff">304</td><td>2026-12-12 <span style="opacity:.5;margin:0 6px">→</span> 2026-12-14</td><td>Standard</td><td style="color:#fff">4</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: Holt die aktuelle Anreiseliste aus EMMA.
B: Wählt alle Gäste in der Liste aus.
C: Startet den Check für die ausgewählten Gäste.
D: Bei diesem Gast ist der Check schon fertig.
```

> **Tipp:** Gäste mit «Check erledigt» (D) musst du nicht abwählen. Der Arrival Check überspringt sie.

## Während der Check läuft

Der Check arbeitet die Gäste nacheinander ab. Die Seite aktualisiert sich von selbst.

```screen
title: Der Check läuft und arbeitet gerade an Luca Bernasconi
url: /r/arrival-check/runs/…
cover: ja
width: 1240
height: 690
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra on"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sa., 12. Dez. · Frühschicht</div><div class="desk-c"><div><b>8</b><span>Anreisen</span></div><div><b>11</b><span>Abreisen</span></div><div><b>64</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Arrival Check</div><div class="pa-s">Reservierungen vor der Anreise prüfen</div>
    <div class="pl"><div class="pi on">Arrival Check</div></div>
  </aside>
  <main class="mn">
    <header class="hd" style="min-height:89px">
      <div class="hd-t">Arrival Check</div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd col" style="gap:22px">
      <div class="row between"><span class="mut">← Zurück</span><span data-pin="D" data-at="l" style="color:#fb7185">Abbrechen</span></div>
      <div class="col" style="gap:18px">
        <div><div class="t20 b white" style="display:inline-block" data-pin="A" data-at="r">Anreise-Check läuft</div><div class="mut mt4">6 Reservierungen</div></div>
        <div class="bar" style="height:12px;border-radius:999px;background:rgba(255,255,255,.1);margin:0"><i style="width:54%;background:#818cf8;border-radius:999px"></i></div>
        <div class="row g8">
          <span class="bdg" style="background:rgba(16,185,129,.15);border-color:rgba(16,185,129,.3);color:#6ee7b7;padding:4px 10px"><span class="up" style="font-size:11px;opacity:.7;letter-spacing:.04em">Erledigt</span>2</span>
          <span class="bdg" style="background:rgba(16,185,129,.15);border-color:rgba(16,185,129,.3);color:#6ee7b7;padding:4px 10px"><span class="up" style="font-size:11px;opacity:.7;letter-spacing:.04em">VCC</span>1</span>
          <span class="bdg" style="background:rgba(249,115,22,.15);border-color:rgba(249,115,22,.3);color:#fdba74;padding:4px 10px"><span class="up" style="font-size:11px;opacity:.7;letter-spacing:.04em">Manuell</span>1</span>
          <span class="bdg" style="background:var(--pn);border-color:var(--bd);color:#fff;padding:4px 10px"><span class="up" style="font-size:11px;opacity:.7;letter-spacing:.04em">Ausstehend</span>2</span>
        </div>
      </div>
      <div class="card flush" style="border-color:rgba(129,140,248,.3)">
        <div style="padding:8px 16px;background:rgba(99,102,241,.1);border-bottom:1px solid rgba(129,140,248,.2)"><span data-pin="B" data-at="r" style="display:inline-block;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#a5b4fc">Aktuelle Reservierung</span></div>
        <div class="row top g12" style="padding:12px 16px;background:rgba(99,102,241,.1)">
          <span class="dot" style="background:#818cf8;margin-top:6px"></span>
          <div class="grow">
            <div class="row g8" style="align-items:baseline"><span class="m white">Luca Bernasconi</span><span class="t12 mut">Zi. 412</span><span class="t12 mut">In Bearbeitung</span></div>
            <div class="t12 mut" style="margin-top:2px">Booking mit VCC</div>
            <div class="t12" style="margin-top:6px;color:#c7d2fe">3 Posten werden in einer EMMA-Sitzung verschoben …</div>
            <div class="mt12"><span style="display:inline-flex;gap:6px">
              <span style="border-radius:6px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(16,185,129,.2);color:#6ee7b7">Folio laden</span>
              <span style="border-radius:6px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(99,102,241,.25);color:#c7d2fe;box-shadow:0 0 0 1px rgba(129,140,248,.4)">Posten verschieben</span>
              <span style="border-radius:6px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(255,255,255,.05);color:var(--mu)">VCC belasten</span>
            </span></div>
          </div>
          <span style="border-radius:6px;padding:2px 8px;font-size:10px;font-weight:500;background:rgba(244,63,94,.15);color:#fecdd3">✓ BernTicket</span>
        </div>
      </div>
      <div class="card flush">
        <div style="padding:10px 16px;background:rgba(36,48,68,.4);border-bottom:1px solid var(--bd6)"><span data-pin="C" data-at="r" style="display:inline-block;font-weight:600;color:#fff">Warteschlange</span></div>
        <div class="row top g12" style="padding:12px 16px"><span class="dot" style="background:#34d399;margin-top:6px"></span><div class="grow"><div class="row g8" style="align-items:baseline"><span class="m white">Emma Fischer</span><span class="t12 mut">Zi. 315</span><span class="t12 mut">Erledigt</span></div><div class="t12 mut" style="margin-top:6px">Expedia Prepaid (Folio 1): 2 Posten erfolgreich verschoben. E-Mail wurde gelöscht.</div></div><span style="border-radius:6px;padding:2px 8px;font-size:10px;font-weight:500;background:rgba(244,63,94,.15);color:#fecdd3">✓ BernTicket</span></div>
        <div class="row top g12" style="padding:12px 16px;border-top:1px solid rgba(45,58,79,.5)"><span class="dot" style="background:#34d399;margin-top:6px"></span><div class="grow"><div class="row g8" style="align-items:baseline"><span class="m white">Jonas Weber</span><span class="t12 mut">Erledigt</span></div><div class="t12 mut" style="margin-top:6px">Booking mit VCC: 3 Posten erfolgreich verschoben. VCC als Anzahlung belastet.</div></div><span style="border-radius:6px;padding:2px 8px;font-size:10px;font-weight:500;background:rgba(244,63,94,.15);color:#fecdd3">✓ BernTicket</span></div>
        <div class="row top g12" style="padding:12px 16px;border-top:1px solid rgba(45,58,79,.5)"><span class="dot" style="background:#fb923c;margin-top:6px"></span><div class="grow"><div class="row g8" style="align-items:baseline"><span class="m white">Sophie Meier</span><span class="t12 mut">Zi. 112</span><span class="t12 mut">Manuell</span></div><div class="t12" style="margin-top:6px;color:#fdba74">Unbekannte Buchungsquelle – keine automatische Regel, manuelle Zuordnung nötig.</div></div></div>
        <div class="row top g12" style="padding:12px 16px;border-top:1px solid rgba(45,58,79,.5)"><span class="dot" style="background:rgba(148,163,184,.5);margin-top:6px"></span><div class="grow"><div class="row g8" style="align-items:baseline"><span class="m white">Marco Rossi</span><span class="t12 mut">Zi. 304</span><span class="t12 mut">Ausstehend</span></div></div></div>
      </div>
    </div>
  </main>
</div>
---
A: Wie weit der Check ist.
B: Der Gast, an dem er gerade arbeitet.
C: Alle ausgewählten Gäste und ihr Stand.
D: Stoppt den Check.
```

Der farbige Punkt vor jedem Namen zeigt, wie weit der Gast ist:

| Punkt | Bedeutung |
| --- | --- |
| {#94a3b8} Ausstehend | Kommt noch dran. |
| {#818cf8} In Bearbeitung | Daran arbeitet der Check gerade. |
| {#34d399} Erledigt | Alles ist vorbereitet. |
| {#64748b} Übersprungen | War schon erledigt oder steht nicht mehr in der Anreiseliste. |
| {#fb923c} Manuell | Hier musst du etwas von Hand machen. |
| {#fb7185} Fehlgeschlagen | Ein technischer Fehler. Der Check kann es noch einmal versuchen. |

> **Tipp:** Du musst nicht auf der Seite bleiben. Gäste, die du von Hand erledigen musst, findest du später auch oben auf der Seite «Arrival Check».

## Nach dem Check: Gäste von Hand erledigen

Steht oben **Alles erledigt**, bist du fertig. Sonst erscheinen die Gäste, bei denen der Check nicht weiterkam, oben auf der Seite «Arrival Check» in der Liste **Offene manuelle Fälle**. Sie bleiben dort, bis jemand sie erledigt, auch wenn du die Seite schliesst oder die nächste Schicht übernimmt.

```screen
title: Zwei Gäste warten darauf, von Hand erledigt zu werden
url: /r/arrival-check
width: 1240
height: 560
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra on"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sa., 12. Dez. · Frühschicht</div><div class="desk-c"><div><b>8</b><span>Anreisen</span></div><div><b>11</b><span>Abreisen</span></div><div><b>64</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Arrival Check</div><div class="pa-s">Reservierungen vor der Anreise prüfen</div>
    <div class="pl"><div class="pi on">Arrival Check</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Arrival Check</div><div class="hd-s">Reservierungen auswählen und Check starten</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span><span class="btn out">Reservierungen synchronisieren</span></div>
    </header>
    <div class="bd col" style="gap:24px">
      <div data-pin="A" data-at="tl"><div class="card flush" style="border-color:rgba(251,146,60,.3)">
        <div style="padding:10px 16px;background:rgba(249,115,22,.1);border-bottom:1px solid rgba(251,146,60,.2)">
          <div style="display:inline-block;font-size:14px;font-weight:600;color:#fed7aa">Offene manuelle Fälle (2)</div>
          <div style="margin-top:2px;font-size:12px;color:rgba(254,215,170,.7)">Von Hand in EMMA erledigen und dann auf «Erledigt» klicken – der Fall verschwindet für alle.</div>
        </div>
        <div class="row top between g12" style="padding:16px">
          <div class="grow"><div class="m white">Sophie Meier <span class="mut" style="font-weight:400;margin-left:8px">Zi. 112</span></div><div class="t12 mut" style="margin-top:2px">0178123405 · geprüft 08:14</div><div style="margin-top:8px;font-size:14px;color:#fdba74"><span data-pin="B" data-at="r" style="display:inline-block">Unbekannte Buchungsquelle – keine automatische Regel, manuelle Zuordnung nötig.</span></div></div>
          <div class="row g8"><span class="btn out sm" data-pin="C" data-at="b" style="border-radius:8px;font-size:14px">Öffnen</span><span class="btn out sm" data-pin="D" data-at="b" style="border-radius:8px;font-size:14px;border-color:rgba(52,211,153,.4)">Erledigt</span></div>
        </div>
        <div class="row top between g12" style="padding:16px;border-top:1px solid rgba(45,58,79,.5)">
          <div class="grow"><div class="m white">Luca Bernasconi <span class="mut" style="font-weight:400;margin-left:8px">Zi. 412</span></div><div class="t12 mut" style="margin-top:2px">0178123406 · geprüft 08:16</div><div style="margin-top:8px;font-size:14px;color:#fda4af">VCC abgelehnt: Zahlung nicht erfolgreich. Bitte manuell prüfen.</div><span style="display:inline-block;margin-top:4px;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(244,63,94,.2);color:#fda4af">VCC abgelehnt</span></div>
          <div class="row g8"><span class="btn out sm" style="border-radius:8px;font-size:14px">Öffnen</span><span class="btn out sm" style="border-radius:8px;font-size:14px;border-color:rgba(52,211,153,.4)">Erledigt</span></div>
        </div>
      </div></div>
      <div class="card flush">
        <div class="row g4" style="padding:8px;background:rgba(36,48,68,.4);border-bottom:1px solid var(--bd6)">
          <span style="padding:8px 16px;border-radius:8px;background:var(--pn);box-shadow:0 0 0 1px var(--bd);font-weight:500;color:#fff">Anreisen</span>
          <span style="padding:8px 16px;font-weight:500;color:var(--mu)">Queue</span>
          <span style="padding:8px 16px;font-weight:500;color:var(--mu)">Check-Ins erledigt</span>
        </div>
        <div style="height:120px"></div>
      </div>
    </div>
  </main>
</div>
---
A: Die Gäste, die du noch von Hand erledigen musst.
B: Was der Check bei diesem Gast nicht tun konnte.
C: Öffnet die Reservierung in PrizeBern.
D: Nimmt den Gast aus der Liste, für alle.
```

1. **Grund lesen.** Unter jedem Namen steht, was der Check nicht tun konnte (B).
2. **In EMMA erledigen.** Öffne die Reservierung in EMMA und mach diesen Schritt von Hand. Was zu tun ist, steht in der Tabelle unten.
3. **BernTicket prüfen.** Hat der Gast noch kein Ticket, legst du es von Hand an (siehe GST-04).
4. **Erledigt klicken.** Klicke auf «Erledigt» (D). Der Gast verschwindet aus der Liste, auch bei deinen Kolleginnen und Kollegen.

> **Wichtig:** Klicke erst auf «Erledigt», wenn du den Gast in EMMA wirklich erledigt hast. Rückgängig machen kannst du es nicht.

Steht bei einem Gast **Fehlgeschlagen**, gab es einen technischen Fehler, zum Beispiel weil EMMA kurz nicht erreichbar war. Wähle ihn in einem neuen Check noch einmal aus. Direkt nach einem Check geht das auch mit «Fehlgeschlagene wiederholen» auf der Seite des Checks.

Die häufigsten Gründe und was du dann tust:

| Die Meldung beginnt mit … | Was du tust |
| --- | --- |
| „Unbekannte Buchungsquelle“ | Die Posten in EMMA selbst auf das richtige Folio schieben. |
| „Folio 3 enthält Posten“ | Folio 3 in EMMA selbst bearbeiten. |
| „VCC abgelehnt“ | Die Karte wurde abgelehnt. Mit der Buchungsplattform oder dem Gast klären. |
| „Geplanter Betrag … weicht … ab“ | Den Betrag in EMMA prüfen und die Karte selbst belasten. |
| „… Doppelbelastung verhindert“ | Die Karte ist schon belastet. Nichts mehr belasten. |
| „EMMA-Sperre“ | Die Reservierung war in EMMA offen. Schliessen und den Gast in einem neuen Check noch einmal auswählen. |


## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Die Liste der Anreisen ist leer. | Das Suchfeld leeren und auf «Reservierungen synchronisieren» klicken. |
| Oben steht **Anreise-Check pausiert**. | Ein anderer Check läuft gerade, oder das System wurde neu gestartet. Frag im Team, ob noch ein Check läuft. Wenn nicht, klicke auf «Fortsetzen». |
| Die Meldung „Einige Reservierungen sind keine gültigen Anreisen …“ erscheint. | Die Seite neu laden, synchronisieren und die Gäste neu auswählen. |
| Ein roter Kasten mit vielen Zeichen erscheint, etwa `{"statusCode":409, …}`. | Lies den Text nach „message“. Dort steht, was los ist. |
| Bei einem Gast steht **✗ BernTicket**. | Das Ticket fehlt. Lege es von Hand an (siehe GST-04). |

## Häufige Fragen

### Kann ich den Check mehrmals am Tag starten?

Ja. Gäste mit «Check erledigt» überspringt er. Starte ihn nach neuen Buchungen einfach noch einmal mit «Alle auswählen».

### Wie lange bleibt ein Gast in der Liste «Offene manuelle Fälle»?

Bis jemand auf «Erledigt» klickt oder ein späterer Check den Gast doch noch schafft. Gäste, die vorgestern oder früher angereist sind, fallen von selbst aus der Liste.

### Wie stoppe ich einen laufenden Check?

Klicke oben rechts auf «Abbrechen». Der Check macht den aktuellen Gast noch fertig und hört dann auf. Die übrigen Gäste bleiben, wie sie sind.

### Kann eine Karte doppelt belastet werden?

Zeigt EMMA das Folio schon als bezahlt, belastet der Check nicht. Gab es bei einer Zahlung einen Fehler, schau trotzdem zuerst in EMMA nach, bevor du den Gast noch einmal prüfen lässt.

### Wozu sind die Reiter «Queue» und «Check-Ins erledigt»?

Zum Nachschauen. «Queue» zeigt die Gäste in der Check-In-Queue von EMMA, «Check-Ins erledigt» die Gäste, die schon eingecheckt sind. Starten kannst du nur im Reiter «Anreisen».

### Was macht «Bereits erledigte erneut ausführen»?

Damit prüft der Check auch Gäste mit «Check erledigt» noch einmal von vorn, zum Beispiel nach einer Umbuchung. Ein BernTicket, das es schon gibt, bleibt dabei bestehen. Passt es nicht mehr zur Buchung, steht beim Gast ein Hinweis.
