---
code: GST-01
title: Anreisen, Im Haus und Reservierungen
subtitle: Wer heute anreist, wer im Haus ist und alle Reservierungen aus EMMA, ohne dass du EMMA öffnen musst.
topic: gaeste
audience: Rezeption
where: Linke Leiste › «Gäste»
device: Computer
version: 1.0
updated: 2026-12-29
keywords: Anreisen, Arrivals, Im Haus, In House, Reservierungen, Reservierung suchen, Gast suchen, Folio, EMMA Detail, Restant, Stayover, Abreise heute, Synchronisieren, Check erledigt, Anzeigen, Queue
related: GST-02, GRU-01, ZIM-09
---

Im Bereich «Gäste» siehst du die Reservierungen aus EMMA, ohne EMMA zu öffnen. Die Listen zeigen, wer heute anreist und wer im Haus ist. Mit der Suche findest du auch ältere Reservierungen und öffnest sie mit einem Klick.

## In Kürze

- PrizeBern holt die Reservierungen alle paar Minuten aus EMMA. Mit «Jetzt synchronisieren» geht es sofort.
- «Anreisen» und «Im Haus» sind die Listen von heute. «Reservierungen» durchsucht alles, was PrizeBern kennt.
- «Anzeigen» öffnet eine Reservierung mit allen Angaben und dem Folio.

## Was du im Bereich Gäste findest

| Seite | Was sie zeigt |
| --- | --- |
| «Anreisen» | Alle Gäste, die heute anreisen |
| «Zimmer-Vorschläge» | Welches Zimmer zu einer Anreise passt (siehe ZIM-09) |
| «Im Haus» | Alle eingecheckten Gäste mit Zimmer |
| «Reservierungen» | Alle Reservierungen, die PrizeBern kennt, auch vergangene |

> **Tipp:** Die Zahlen oben in der Leiste öffnen die Listen direkt. Ein Klick auf «Anreisen» oder «Im Haus» genügt.

## Die Anreisen von heute

1. **Seite öffnen.** Klicke in der linken Leiste auf «Gäste» und dann auf «Anreisen».
2. **Zahlen vergleichen.** «Anreisen» ist die Zahl aus EMMA, «In Liste» die Zahl in PrizeBern (B). Beide sollten gleich sein.
3. **Bei Bedarf synchronisieren.** Sind die Zahlen verschieden, klicke auf «Jetzt synchronisieren» (A).
4. **Gast suchen.** Tippe einen Namen, eine Reservierungsnummer oder ein Zimmer ins Suchfeld (C). Die Liste filtert sofort.
5. **Reservierung öffnen.** Klicke in der Zeile auf «Anzeigen» (D).

```screen
title: Die Anreisen von heute
url: /r/arrivals
width: 1400
height: 580
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra on"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sa., 12. Dez. · Frühschicht</div><div class="desk-c"><div><b>6</b><span>Anreisen</span></div><div><b>11</b><span>Abreisen</span></div><div><b>64</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Gäste</div><div class="pa-s">Anreise, Aufenthalt und Buchungen</div>
    <div class="pl"><div class="pi on">Anreisen <span class="cnt">6</span></div><div class="pi">Zimmer-Vorschläge</div><div class="pi">Im Haus <span class="cnt">64</span></div><div class="pi">Reservierungen</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Anreisen</div><div class="hd-s">Zuletzt synchronisiert 07:42:10</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span><span class="btn" data-pin="A" data-at="b">Jetzt synchronisieren</span></div>
    </header>
    <div class="bd">
      <div class="row between" style="align-items:flex-end">
        <div class="row g12"><div class="card" style="min-width:112px;padding:12px 16px"><div class="flbl">Anreisen</div><div class="t24 b white mt4">6</div></div><div class="card" data-pin="B" data-at="r" style="min-width:112px;padding:12px 16px"><div class="flbl">In Liste</div><div class="t24 b white mt4">6</div></div></div>
        <span class="t14 mut" style="padding:8px 12px">Weitere Kennzahlen</span>
      </div>
      <div class="card flush mt16">
        <div style="padding:12px 16px;border-bottom:1px solid var(--bd6)"><div class="inp ph" data-pin="C" data-at="in" style="min-height:40px">Gast, Res.-Nr., Zimmer…</div></div>
        <table class="tbl" style="font-size:13px">
          <thead><tr><th style="color:#fff">Gast ↑</th><th>Res.</th><th>Zimmer</th><th>An / Ab</th><th>Typ</th><th>Pax</th><th>VIP</th><th>Karte</th><th></th></tr></thead>
          <tbody>
            <tr><td>Anna Keller <span data-pin="E" data-at="r" style="margin-left:6px;border-radius:999px;border:1px solid rgba(16,185,129,.3);background:rgba(16,185,129,.15);padding:2px 8px;font-size:10px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#6ee7b7">Check erledigt</span></td><td>0178123401</td><td style="color:#fff">208</td><td>2026-12-12 → 2026-12-14</td><td>Standard</td><td style="color:#fff">2</td><td>—</td><td class="mono">VI</td><td class="r t12">Anzeigen</td></tr>
            <tr><td>Emma Fischer</td><td>0178123402</td><td style="color:#fff">315</td><td>2026-12-12 → 2026-12-13</td><td>Standard</td><td style="color:#fff">1</td><td>Gold</td><td class="mono">MC</td><td class="r t12">Anzeigen</td></tr>
            <tr><td>Jonas Weber</td><td>0178123403</td><td style="color:#fff">—</td><td>2026-12-12 → 2026-12-15</td><td>Corner</td><td style="color:#fff">2</td><td>—</td><td class="mono">VI</td><td class="r t12">Anzeigen</td></tr>
            <tr><td>Luca Bernasconi</td><td>0178123406</td><td style="color:#fff">412</td><td>2026-12-12 → 2026-12-13</td><td>Standard</td><td style="color:#fff">1</td><td>—</td><td class="mono">—</td><td class="r t12"><span data-pin="D" data-at="l">Anzeigen</span></td></tr>
          </tbody>
        </table>
        <div class="t12 mut" style="padding:10px 16px;border-top:1px solid var(--bd6)">4 Einträge · Sortiert nach Gast (aufsteigend)</div>
      </div>
    </div>
  </main>
</div>
---
A: Holt die Anreisen sofort aus EMMA.
B: Die Zahl in PrizeBern. Sie sollte gleich sein wie «Anreisen».
C: Sucht in der Liste, schon beim Tippen.
D: Öffnet die Reservierung.
E: Für diesen Gast ist der Arrival Check schon fertig.
```

> **Tipp:** Ein Klick auf eine Spaltenüberschrift sortiert die Liste danach. Ein zweiter Klick dreht die Reihenfolge um. Unter der Liste steht, wonach sortiert ist.

Unter «Weitere Kennzahlen» findest du noch «Pending», «Queue», «Check-in» und «Im Haus». Fährst du mit der Maus über «Check erledigt» (E), siehst du, wann der Arrival Check lief (siehe GST-02).

## Wer im Haus ist

Die Seite «Im Haus» zeigt alle eingecheckten Gäste mit Zimmer, wie die In-House-Liste in EMMA. Oben stehen fünf Zahlen:

| Zahl | Bedeutung |
| --- | --- |
| «In Liste» | So viele Gäste stehen in PrizeBern in der Liste. |
| «Im Haus (EMMA KPI)» | So viele Gäste meldet EMMA. Sie sollte gleich sein wie «In Liste». |
| «Heute eingecheckt» | Gäste, die heute angereist sind |
| «Abreise heute» | Gäste, die heute abreisen |
| «Restant» | Gäste, die bleiben |

Die Spalte «Typ» zeigt mit einem farbigen Zeichen, was bei einem Gast heute ansteht. Ein Gast kann zwei Zeichen haben, zum Beispiel «Anreise» und «Abreise», wenn er nur eine Nacht bleibt.

```screen
title: Die Gäste im Haus mit ihrem Typ
url: /r/in-house
width: 1100
height: 290
---
<div class="bd" style="padding:20px 24px">
  <div class="row g16 wrap t12 mut" data-pin="A" data-at="r" style="display:inline-flex;margin-bottom:16px">
    <span class="row g6"><span class="sc arr"><i data-i="arrow-right"></i></span>Anreise heute</span>
    <span class="row g6"><span class="sc rest"><i data-i="bed"></i></span>Restant</span>
    <span class="row g6"><span class="sc ausf"><i data-i="bed"></i></span>Ausführliche Restant (alle 5 Nächte)</span>
    <span class="row g6"><span class="sc dep"><i data-i="arrow-left"></i></span>Abreise heute</span>
    <span class="row g6"><span class="sc out"><i data-i="check"></i></span>Ausgecheckt</span>
  </div>
  <div class="card flush">
    <table class="tbl" style="font-size:13px">
      <thead><tr><th>Zimmer</th><th style="width:230px">Typ</th><th>Gast</th><th>Res.</th><th>An / Ab</th><th>Abreisezeit</th><th>Pax</th><th></th></tr></thead>
      <tbody>
        <tr><td>104</td><td><span class="row g6"><span class="sc rest"><i data-i="bed"></i></span><span class="t11 mut">Restant</span></span></td><td style="color:#fff">Sara Meier</td><td>0178123311</td><td>2026-12-10 → 2026-12-14</td><td>—</td><td style="color:#fff">2</td><td class="r"><span class="btn out sm" style="min-height:28px">Anzeigen</span></td></tr>
        <tr><td>208</td><td><span class="row g6" data-pin="B" data-at="r" style="display:inline-flex;padding-right:12px"><span class="sc arr"><i data-i="arrow-right"></i></span><span class="t11 mut">Anreise</span><span class="sc dep"><i data-i="arrow-left"></i></span><span class="t11 mut">Abreise</span></span></td><td style="color:#fff">Tom Huber</td><td>0178123355</td><td>2026-12-12 → 2026-12-13</td><td>11:00</td><td style="color:#fff">1</td><td class="r"><span class="btn out sm" style="min-height:28px">Anzeigen</span></td></tr>
        <tr><td>317</td><td><span class="row g6"><span class="sc out"><i data-i="check"></i></span><span class="t11 mut">CO</span></span></td><td style="color:#fff">Nina Graf</td><td>0178123290</td><td>2026-12-09 → 2026-12-12</td><td>10:30</td><td style="color:#fff">2</td><td class="r"><span class="btn out sm" style="min-height:28px">Anzeigen</span></td></tr>
      </tbody>
    </table>
  </div>
</div>
---
A: Die Legende erklärt die Zeichen.
B: Dieser Gast reist heute an und morgen wieder ab.
```

> **Tipp:** Weicht «In Liste» von «Im Haus (EMMA KPI)» ab, klicke oben rechts auf «Jetzt synchronisieren». Danach sollten beide Zahlen gleich sein.

## Eine Reservierung suchen

Die Seite «Reservierungen» durchsucht alle Reservierungen, die PrizeBern aus EMMA kennt, auch vergangene.

1. **Seite öffnen.** Klicke in der linken Leiste auf «Gäste» und dann auf «Reservierungen». Du siehst die neusten Reservierungen.
2. **Suchbegriff eingeben.** Tippe einen Namen, eine Reservierungsnummer, ein Zimmer, eine Gruppe oder einen Zimmertyp ins Suchfeld.
3. **Suche starten.** Drücke **Enter** oder klicke auf «Suchen». Diese Suche läuft erst auf Knopfdruck, nicht schon beim Tippen.
4. **Reservierung öffnen.** Klicke in der Zeile auf «Anzeigen».

Unter dem Suchfeld steht, wie viele Treffer es gibt. Die Liste zeigt höchstens 500 Reservierungen, die neusten zuerst. Mit «Zurücksetzen» siehst du wieder alle.

Die Spalte «Status» sagt, wo der Gast gerade steht:

| Status | Bedeutung |
| --- | --- |
| {blau} Anreise | Der Gast kommt noch. |
| {gelb} Queue | Der Gast steht in EMMA in der Check-in-Queue. |
| {grün} Im Haus | Der Gast ist eingecheckt. |
| {grau} Ausgecheckt | Der Gast ist abgereist. |

## Eine Reservierung im Detail

Die Detailseite trägt den Namen des Gastes als Titel. Oben links steht der Status, zum Beispiel „Anreise offen“ oder „Im Haus“. Der Link oben rechts bringt dich zurück zur Liste, von der du gekommen bist.

```screen
title: Die Reservierung von Anna Keller
url: /r/reservations/0178123401
width: 1100
height: 390
---
<div class="mn">
  <header class="hd">
    <div><div class="hd-t">Anna Keller</div><div class="hd-s">Res.-Nr. 0178123401</div></div>
    <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span><span class="t14 mut" style="padding:0 8px">← Anreisen</span></div>
  </header>
  <div class="bd" style="padding:20px 24px">
    <span style="display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:600;background:rgba(14,165,233,.15);color:#7dd3fc">Anreise offen</span>
    <div class="grid4 g12 mt16" data-pin="A" data-at="tr">
      <div class="card" style="padding:12px 16px"><div class="flbl">Anreise / Abreise</div><div class="t16 b white mt4">2026-12-12 → 2026-12-14</div><div class="t12 mut">2 Nächte</div></div>
      <div class="card" style="padding:12px 16px"><div class="flbl">Zimmer / Typ</div><div class="t16 b white mt4">208</div><div class="t12 mut">Standard</div></div>
      <div class="card" style="padding:12px 16px"><div class="flbl">Total offen</div><div class="t16 b white mt4">CHF 386.00</div></div>
      <div class="card" style="padding:12px 16px"><div class="flbl">EMMA Daten</div><div class="t13 mut mt8">Detail: <span style="color:#6ee7b7">✓ 12.12.2026, 07:41</span></div><div class="t13 mut">Folio: <span style="color:#6ee7b7">✓ 12.12.2026, 07:41</span></div></div>
    </div>
    <div class="card row g8 mt16" style="padding:12px 16px">
      <span class="btn out sm" data-pin="B" data-at="b">EMMA Detail laden</span>
      <span class="btn sm" data-pin="C" data-at="b" style="background:rgba(245,158,11,.15);border-color:rgba(245,158,11,.3);color:#fde68a">Folio laden</span>
    </div>
    <div class="tabs mt24" data-pin="D" data-at="r" style="display:inline-flex"><span class="on">Übersicht</span><span>Folio &amp; Charges</span><span>EMMA Detail</span><span>Gäste &amp; Zahlung</span></div>
  </div>
</div>
---
A: Aufenthalt, Zimmer, offener Betrag und wann die Daten aus EMMA geladen wurden.
B: Holt die vollständigen Angaben aus EMMA.
C: Holt das Folio aus EMMA.
D: Die Reiter mit allen Angaben.
```

Nicht alle Angaben speichert PrizeBern von selbst. Mit «EMMA Detail laden» (B) und «Folio laden» (C) holst du sie frisch aus EMMA. Unter «EMMA Daten» steht danach ein Häkchen mit der Uhrzeit.

| Reiter | Was du dort findest |
| --- | --- |
| «Übersicht» | Gast, Aufenthalt, Zimmer, Gruppe & Firma, Tarif & Quelle, Check-in-Status und Notizen |
| «Folio & Charges» | Alle Posten mit Betrag, ob «Bezahlt» oder «Offen», und die Summen |
| «EMMA Detail» | Alle Angaben, die EMMA zu dieser Reservierung kennt |
| «Gäste & Zahlung» | Alle Gäste der Reservierung, hinterlegte Karten und Vorautorisierungen |

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Ein Gast fehlt in den Anreisen. | Klicke auf «Jetzt synchronisieren». Fehlt er weiter, suche ihn unter «Reservierungen». Vielleicht reist er an einem anderen Tag an. |
| „Keine Anreisen in der Liste. Bitte erneut synchronisieren.“ | Leere das Suchfeld und klicke auf «Jetzt synchronisieren». |
| Die Detailseite zeigt „EMMA Detail noch nicht geladen“. | Klicke oben auf «EMMA Detail laden». |
| Beim Laden erscheint ein roter Kasten. | EMMA war kurz nicht erreichbar. Warte einen Moment und klicke noch einmal. |
| «Im Haus (EMMA KPI)» und «In Liste» sind verschieden. | Klicke auf «Jetzt synchronisieren». |

## Häufige Fragen

### Muss ich die Seite neu laden?

Nein. «Anreisen» und «Im Haus» holen sich jede Minute den neusten Stand aus PrizeBern. Willst du sicher sein, dass auch Buchungen von eben dabei sind, klicke auf «Jetzt synchronisieren».

### Ich finde eine alte Reservierung nicht.

PrizeBern kennt nur Reservierungen, die schon einmal aus EMMA geladen wurden. Ältere Reservierungen findest du nur in EMMA.

### Kann ich hier einchecken oder etwas ändern?

Nein. Einchecken, Zimmer zuweisen und Zahlungen machst du in EMMA.
