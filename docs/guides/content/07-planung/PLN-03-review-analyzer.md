---
code: PLN-03
title: Review Analyzer
subtitle: Sammelt die Bewertungen von Booking.com, erkennt, ob ein Gast zufrieden war, und zeigt, was Gäste loben und was sie stört.
topic: planung
audience: Rezeption
where: Linke Leiste › «Bewertung»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Review Analyzer, Bewertungen, Reviews, Booking.com, Gästebewertung, Note, Average score, Stimmung, Sentiment, Positive, Negative, Mixed, Probleme, Problems, Stärken, Strengths, Trends, Berichte, Reports, Warnungen, Alerts, Acknowledge, Export, CSV, Excel, PDF, Run import, KI-Zusammenfassung
related: GST-03, PLN-01
---

Was Gäste auf Booking.com über das Hotel schreiben, landet im Review Analyzer. Er liest jede Bewertung, erkennt, ob der Gast zufrieden war, und fasst zusammen, was gelobt und was kritisiert wird. So siehst du schnell, was gut läuft und wo es hakt.

## In Kürze

- Die «Übersicht» zeigt die Durchschnittsnote, die neuen Bewertungen und die häufigsten Stärken und Probleme.
- Unter «Bewertungen» liest du jede Bewertung mit Zusammenfassung und Übersetzung.
- Du musst nichts pflegen. Neue Bewertungen kommen von selbst dazu.

## Bevor du startest

Die Seiten des Review Analyzers sind englisch beschriftet. In dieser Anleitung stehen die Beschriftungen so, wie du sie auf dem Bildschirm siehst. Die Bewertungen selbst stehen in der Sprache des Gastes.

## Was der Review Analyzer für dich erledigt

- **Bewertungen holen.** Neue Bewertungen von Booking.com kommen von selbst dazu.
- **Stimmung erkennen.** Jede Bewertung bekommt eine Stimmung: positiv, neutral, negativ oder gemischt.
- **Zusammenfassen und übersetzen.** Eine KI fasst jede Bewertung auf Englisch zusammen und übersetzt andere Sprachen ins Englische.
- **Themen sammeln.** Was Gäste loben, steht unter «Stärken», was sie stört, unter «Probleme».
- **Warnen.** Fällt die Note plötzlich oder häufen sich Klagen zu einem Thema, erscheint eine Warnung.

## Die Übersicht lesen

Klicke in der linken Leiste auf «Bewertung». Du landest auf der «Übersicht».

```screen
title: Die Übersicht des Review Analyzers
url: /r/review-analyzer
width: 1320
height: 700
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
    <div class="ra on"><i data-i="AreaIconReviews"></i>Bewertung</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Frühschicht</div><div class="desk-c"><div><b>42</b><span>Anreisen</span></div><div><b>57</b><span>Abreisen</span></div><div><b>96</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Bewertung</div><div class="pa-s">Was Gäste über uns schreiben</div>
    <div class="pl"><div class="pi on">Übersicht</div><div class="pi">Bewertungen</div><div class="pi">Probleme</div><div class="pi">Stärken</div><div class="pi">Trends</div><div class="pi">Berichte</div><div class="pi">Warnungen</div><div class="pi">Einstellungen</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div class="hd-t">Review Analyzer</div>
      <div class="row g8"><span class="btn navy">Run import</span><span class="btn navy">CSV</span><span class="btn navy" data-pin="E" data-at="b">Excel</span><span class="btn navy">PDF</span><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd col" style="gap:16px">
      <div class="grid5" style="margin-top:14px">
        <div style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.4);padding:12px 16px"><div data-pin="A" data-at="r" style="display:inline-block;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--mu)">Average score</div><div style="margin-top:4px;font-size:24px;font-weight:600;color:#fff">8.4</div></div>
        <div style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.4);padding:12px 16px"><div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--mu)">Reviews</div><div style="margin-top:4px;font-size:24px;font-weight:600;color:#fff">1284</div></div>
        <div style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.4);padding:12px 16px"><div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--mu)">Positive %</div><div style="margin-top:4px;font-size:24px;font-weight:600;color:#fff">78%</div></div>
        <div style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.4);padding:12px 16px"><div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--mu)">Negative %</div><div style="margin-top:4px;font-size:24px;font-weight:600;color:#fff">9%</div></div>
        <div style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.4);padding:12px 16px"><div data-pin="B" data-at="r" style="display:inline-block;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--mu)">Open alerts</div><div style="margin-top:4px;font-size:24px;font-weight:600;color:#fff">2</div><div style="margin-top:4px;font-size:12px;color:var(--mu)">See Alerts page</div></div>
      </div>
      <div class="grid3">
        <div style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.4);padding:12px 16px"><div data-pin="C" data-at="r" style="display:inline-block;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--mu)">Last 24h</div><div style="margin-top:4px;font-size:24px;font-weight:600;color:#fff">3</div></div>
        <div style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.4);padding:12px 16px"><div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--mu)">Last 7 days</div><div style="margin-top:4px;font-size:24px;font-weight:600;color:#fff">21</div></div>
        <div style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.4);padding:12px 16px"><div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--mu)">This month</div><div style="margin-top:4px;font-size:24px;font-weight:600;color:#fff">46</div></div>
      </div>
      <div style="font-size:12px;color:var(--mu)">Last import: SUCCESS · +3 / skipped 0</div>
      <section style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.3)">
        <div style="padding:12px 16px;border-bottom:1px solid rgba(45,58,79,.5)"><span data-pin="D" data-at="r" style="display:inline-block;font-size:14px;font-weight:600;color:#fff">Score trend (daily)</span></div>
        <div style="padding:16px">
          <svg viewBox="0 0 900 220" style="width:100%;height:220px;display:block">
            <g stroke="rgba(255,255,255,0.08)"><line x1="40" x2="900" y1="10" y2="10"/><line x1="40" x2="900" y1="60" y2="60"/><line x1="40" x2="900" y1="110" y2="110"/><line x1="40" x2="900" y1="160" y2="160"/><line x1="40" x2="900" y1="200" y2="200"/></g>
            <g fill="#94a3b8" font-size="11" text-anchor="end"><text x="32" y="14">10.0</text><text x="32" y="64">7.5</text><text x="32" y="114">5.0</text><text x="32" y="164">2.5</text><text x="32" y="204">0.0</text></g>
            <polyline fill="none" stroke="#38bdf8" stroke-width="2" points="40,46 70,40 100,50 130,38 160,44 190,36 220,42 250,48 280,40 310,34 340,44 370,52 400,46 430,38 460,42 490,36 520,40 550,58 580,64 610,50 640,44 670,40 700,46 730,38 760,42 790,36 820,44 850,40 880,38"/>
            <g fill="#94a3b8" font-size="11" text-anchor="middle"><text x="40" y="218">11-14</text><text x="250" y="218">11-21</text><text x="460" y="218">11-28</text><text x="670" y="218">12-05</text><text x="880" y="218">12-12</text></g>
          </svg>
        </div>
      </section>
    </div>
  </main>
</div>
---
A: Die Durchschnittsnote aller Bewertungen, von 10.
B: Warnungen, die noch niemand bestätigt hat.
C: Neue Bewertungen in den letzten 24 Stunden, 7 Tagen und diesem Monat.
D: Wie sich die Note Tag für Tag entwickelt.
E: Lädt die Daten als Datei herunter.
```

Weiter unten stehen «Top strengths» und «Top problems», die Themen, die Gäste am häufigsten loben oder kritisieren, mit der Zahl der Nennungen. Darunter zeigt «Review volume», wie viele Bewertungen pro Tag hereingekommen sind.

Oben rechts lädst du die Daten herunter (E):

- «CSV» und «Excel» laden eine Tabelle mit allen Bewertungen: Datum, Note, Stimmung, Sprache, Land und Zusammenfassung.
- «PDF» lädt den neuesten Bericht.

> **Tipp:** Mit «Run import» holst du neue Bewertungen sofort, statt zu warten. Darunter steht, wie viele neu dazugekommen sind.

## Bewertungen lesen und filtern

1. **Seite öffnen.** Klicke in der Leiste «Bewertung» auf «Bewertungen». Du siehst alle Bewertungen, die neuesten zuerst.
2. **Suchen.** Tippe ein Wort in «Search reviews…» (A), zum Beispiel „breakfast“ oder „Frühstück“.
3. **Filtern.** Wähle im Feld «All sentiments» (B) eine Stimmung. Mit den beiden Datumsfeldern grenzt du den Zeitraum ein.
4. **Bewertung öffnen.** Klicke auf eine Bewertung (C). Rechts unter «Review detail» erscheint der ganze Text.

```screen
title: Eine gemischte Bewertung mit KI-Zusammenfassung
url: /r/review-analyzer/reviews
width: 1320
height: 660
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
    <div class="ra on"><i data-i="AreaIconReviews"></i>Bewertung</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Frühschicht</div><div class="desk-c"><div><b>42</b><span>Anreisen</span></div><div><b>57</b><span>Abreisen</span></div><div><b>96</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Bewertung</div><div class="pa-s">Was Gäste über uns schreiben</div>
    <div class="pl"><div class="pi">Übersicht</div><div class="pi on">Bewertungen</div><div class="pi">Probleme</div><div class="pi">Stärken</div><div class="pi">Trends</div><div class="pi">Berichte</div><div class="pi">Warnungen</div><div class="pi">Einstellungen</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div class="hd-t">Bewertungen</div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd" style="display:grid;grid-template-columns:1fr 360px;gap:16px;align-items:start">
      <div class="col" style="gap:12px">
        <div class="row g8">
          <span data-pin="A" data-at="b" class="inp ph sm grow" style="min-height:38px;background:transparent">Search reviews…</span>
          <span data-pin="B" data-at="b" class="inp sel sm" style="min-height:38px;background:transparent">All sentiments</span>
          <span class="inp ph sm" style="min-height:38px;background:transparent">tt.mm.jjjj</span>
          <span class="inp ph sm" style="min-height:38px;background:transparent">tt.mm.jjjj</span>
          <span class="btn navy">Refresh</span>
        </div>
        <div style="font-size:12px;color:var(--mu)">128 reviews</div>
        <div style="border-radius:12px;border:1px solid var(--bd6)">
          <div style="padding:12px"><div class="row between"><span style="font-weight:600;color:#fff">9.0</span><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(16,185,129,.15);color:#6ee7b7">POSITIVE</span></div><div style="margin-top:4px;font-size:12px;color:var(--mu)">Sehr freundliches Personal an der Rezeption, das Zimmer war ruhig und sauber. Das Frühstück war top.</div><div style="margin-top:4px;font-size:11px;color:var(--mu)">12.12.2026 · Switzerland · de</div></div>
          <div style="padding:12px;background:rgba(255,255,255,.1);border-top:1px solid rgba(45,58,79,.4)"><div class="row between"><span style="font-weight:600;color:#fff">6.0</span><span data-pin="C" data-at="l" style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(245,158,11,.15);color:#fcd34d">MIXED</span></div><div style="margin-top:4px;max-width:70%;font-size:12px;color:var(--mu)">Great location and friendly staff, but the room was quite warm and the air conditioning was noisy.</div><div style="margin-top:4px;font-size:11px;color:var(--mu)">11.12.2026 · United Kingdom · en</div></div>
          <div style="padding:12px;border-top:1px solid rgba(45,58,79,.4)"><div class="row between"><span style="font-weight:600;color:#fff">4.0</span><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(244,63,94,.15);color:#fda4af">NEGATIVE</span></div><div style="margin-top:4px;font-size:12px;color:var(--mu)">Lange Wartezeit beim Check-in, und das Zimmer war bei der Ankunft noch nicht fertig.</div><div style="margin-top:4px;font-size:11px;color:var(--mu)">10.12.2026 · Germany · de</div></div>
          <div style="padding:12px;border-top:1px solid rgba(45,58,79,.4)"><div class="row between"><span style="font-weight:600;color:#fff">8.0</span><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(16,185,129,.15);color:#6ee7b7">POSITIVE</span></div><div style="margin-top:4px;font-size:12px;color:var(--mu)">Très bon petit-déjeuner et chambre confortable. Le tram est juste devant l'hôtel.</div><div style="margin-top:4px;font-size:11px;color:var(--mu)">10.12.2026 · France · fr</div></div>
          <div style="padding:12px;border-top:1px solid rgba(45,58,79,.4)"><div class="row between"><span style="font-weight:600;color:#fff">7.0</span><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(255,255,255,.1);color:var(--mu)">NEUTRAL</span></div><div style="margin-top:4px;font-size:12px;color:var(--mu)">Gutes Hotel für eine Nacht. Nichts Besonderes, aber alles in Ordnung.</div><div style="margin-top:4px;font-size:11px;color:var(--mu)">09.12.2026 · Switzerland · de</div></div>
        </div>
      </div>
      <section style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.3)">
        <div style="padding:12px 16px;border-bottom:1px solid rgba(45,58,79,.5)"><span data-pin="D" data-at="r" style="display:inline-block;font-weight:600;color:#fff">Review detail</span></div>
        <div class="col" style="padding:16px;gap:12px">
          <div class="row g8"><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(255,255,255,.1);color:var(--mu)">6.0/10</span><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(245,158,11,.15);color:#fcd34d">MIXED</span><span style="font-size:12px;color:var(--mu)">11.12.2026</span></div>
          <div style="font-size:12px;color:var(--mu)"><b style="color:rgba(255,255,255,.7)">Guest:</b> Oliver Brandt · United Kingdom<br><b style="color:rgba(255,255,255,.7)">Stay:</b> Couple · Superior Double Room · en</div>
          <div><div style="font-size:12px;font-weight:600;text-transform:uppercase;color:rgba(52,211,153,.8)">Positive</div><div style="margin-top:4px;color:var(--mu)">Great location and friendly staff.</div></div>
          <div><div style="font-size:12px;font-weight:600;text-transform:uppercase;color:rgba(251,113,133,.8)">Negative</div><div style="margin-top:4px;color:var(--mu)">The room was quite warm and the air conditioning was noisy.</div></div>
          <div><span style="font-size:12px;font-weight:600;text-transform:uppercase;color:var(--mu)">AI summary</span><div style="margin-top:4px;color:#fff">Guest liked the location and the staff but found the room too warm and the air conditioning noisy.</div></div>
          <div><div style="font-size:12px;font-weight:600;text-transform:uppercase;color:var(--mu)">Positives</div><div style="margin-top:4px;color:#6ee7b7">• Location<br>• Friendly staff</div></div>
          <div><div style="font-size:12px;font-weight:600;text-transform:uppercase;color:var(--mu)">Negatives</div><div style="margin-top:4px;color:#fda4af">• Room temperature<br>• Noisy air conditioning</div></div>
        </div>
      </section>
    </div>
  </main>
</div>
---
A: Sucht in allen Bewertungstexten.
B: Zeigt nur Bewertungen mit dieser Stimmung.
C: Eine Bewertung mit Note, Stimmung, Datum, Land und Sprache.
D: Die ganze Bewertung, mit Zusammenfassung und den wichtigsten Punkten.
```

Die Stimmung steht als farbiges Schild bei jeder Bewertung: grün «POSITIVE» heisst zufrieden, gelb «MIXED» Lob und Kritik, grau «NEUTRAL» weder noch, rot «NEGATIVE» unzufrieden.

Im «Review detail» stehen zuerst die Felder, die der Gast selbst ausgefüllt hat: «Positive», «Negative» und «Full text». Danach kommt, was die KI daraus macht: «AI summary», bei fremden Sprachen «Translation (EN)», und die Listen «Positives» und «Negatives». Ganz unten zeigen «Category scores» die Teilnoten, zum Beispiel für Sauberkeit oder Personal, und «Topics» die erkannten Themen.

## Probleme und Stärken ansehen

Unter «Probleme» fasst der Review Analyzer ähnliche Klagen zu einem Problem zusammen, zum Beispiel alle Bewertungen über zu warme Zimmer. «Stärken» funktioniert gleich, nur mit den Themen, die Gäste loben.

1. **Seite öffnen.** Klicke in der Leiste «Bewertung» auf «Probleme».
2. **Zeitraum wählen.** Klicke unter «Period» (A) auf einen Zeitraum, zum Beispiel «This month».
3. **Problem öffnen.** Klicke auf eine Zeile, zum Beispiel «Room too warm». Rechts stehen die passenden Bewertungen (B).
4. **Bewertung lesen.** Klicke bei einer Bewertung auf «Open full review →». «Back to linked reviews» bringt dich zurück.

```screen
title: Das Problem «Room too warm» im Dezember
url: /r/review-analyzer/problems
width: 1320
height: 620
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
    <div class="ra on"><i data-i="AreaIconReviews"></i>Bewertung</div>
  </nav>
  <main class="mn">
    <header class="hd">
      <div class="hd-t">Probleme</div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd col" style="gap:16px">
      <section style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.3)">
        <div class="row between" style="padding:12px 16px;border-bottom:1px solid rgba(45,58,79,.5)"><span data-pin="A" data-at="r" style="display:inline-block;font-size:14px;font-weight:600;color:#fff">Period</span><span style="font-size:12px;color:var(--mu)">This month · 2026-12-01 → 2026-12-13</span></div>
        <div style="padding:16px">
          <div class="row g8"><span style="border-radius:10px;border:1px solid var(--bd);padding:6px 12px;font-size:12px;font-weight:500;color:var(--mu)">This week</span><span style="border-radius:10px;border:1px solid rgba(56,189,248,.6);background:rgba(14,165,233,.2);padding:6px 12px;font-size:12px;font-weight:500;color:#e0f2fe">This month</span><span style="border-radius:10px;border:1px solid var(--bd);padding:6px 12px;font-size:12px;font-weight:500;color:var(--mu)">This year</span><span style="border-radius:10px;border:1px solid var(--bd);padding:6px 12px;font-size:12px;font-weight:500;color:var(--mu)">Last 30 days</span><span style="border-radius:10px;border:1px solid var(--bd);padding:6px 12px;font-size:12px;font-weight:500;color:var(--mu)">Last 90 days</span><span style="border-radius:10px;border:1px solid var(--bd);padding:6px 12px;font-size:12px;font-weight:500;color:var(--mu)">All time</span></div>
          <div style="margin-top:12px;font-size:12px;line-height:1.6;color:var(--mu)"><b style="color:rgba(255,255,255,.8)">Of neg. reviews</b> = share of all negative reviews in this period that mention this problem (e.g. 20% means 1 in 5 negative reviews raised it). <b style="color:rgba(255,255,255,.8)">Trend</b> = change in linked negative-review count vs the previous equal period. Currently <b style="color:rgba(255,255,255,.8)">12</b> negative reviews in range.</div>
        </div>
      </section>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start">
        <div style="border-radius:12px;border:1px solid var(--bd6);overflow:hidden">
          <table class="tbl" style="font-size:13px">
            <thead><tr><th>Problem</th><th>Reviews</th><th>Mentions</th><th>Of neg.</th><th>Trend</th><th>Priority</th></tr></thead>
            <tbody>
              <tr style="background:rgba(255,255,255,.1)"><td><span style="padding-left:22px">Room too warm</span></td><td style="color:#fff">5</td><td style="color:#fff">7</td><td style="color:#fff">42%</td><td style="color:#fff">↑ 67%</td><td><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(244,63,94,.15);color:#fda4af">HIGH</span></td></tr>
              <tr><td><span style="padding-left:22px">Slow check-in</span></td><td style="color:#fff">3</td><td style="color:#fff">3</td><td style="color:#fff">25%</td><td style="color:#fff">→ 0%</td><td><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(245,158,11,.15);color:#fcd34d">MEDIUM</span></td></tr>
              <tr><td><span style="padding-left:22px">Street noise at night</span></td><td style="color:#fff">2</td><td style="color:#fff">2</td><td style="color:#fff">17%</td><td style="color:#fff">↓ 50%</td><td><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(245,158,11,.15);color:#fcd34d">MEDIUM</span></td></tr>
              <tr><td><span style="padding-left:22px">Breakfast variety</span></td><td style="color:#fff">1</td><td style="color:#fff">1</td><td style="color:#fff">8%</td><td style="color:#fff">—</td><td><span style="border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500;background:rgba(255,255,255,.1);color:var(--mu)">LOW</span></td></tr>
            </tbody>
          </table>
        </div>
        <section style="border-radius:12px;border:1px solid var(--bd6);background:rgba(26,35,50,.3)">
          <div style="padding:12px 16px;border-bottom:1px solid rgba(45,58,79,.5)"><span data-pin="B" data-at="r" style="display:inline-block;font-size:14px;font-weight:600;color:#fff">Linked reviews</span></div>
          <div class="col" style="padding:16px;gap:12px">
            <div style="border-radius:8px;border:1px solid rgba(45,58,79,.4);background:rgba(255,255,255,.05);padding:12px;font-size:12px;color:var(--mu)"><span style="color:rgba(255,255,255,.8)">5</span> of <span style="color:rgba(255,255,255,.8)">12</span> negative reviews (42%) mention this in This month. Mentions: 7. Trend: ↑ 67%.<div style="margin-top:8px">Rooms on the sunny side heat up and the air conditioning is set too low.</div><div style="margin-top:4px">Check the air conditioning settings in the affected rooms.</div></div>
            <div style="border-radius:8px;border:1px solid rgba(45,58,79,.4);padding:12px"><div class="row between"><span style="font-weight:600;color:#fff">6.0</span><span style="font-size:12px;color:var(--mu)">11.12.2026</span></div><div style="margin-top:4px;color:var(--mu)">Great location and friendly staff, but the room was quite warm and the air conditioning was noisy.</div><div style="margin-top:4px;font-size:11px;color:rgba(125,211,252,.8)">Open full review →</div></div>
          </div>
        </section>
      </div>
    </div>
  </main>
</div>
---
A: Hier wählst du den Zeitraum für alle Zahlen.
B: Die Bewertungen zum gewählten Problem, mit Erklärung und Vorschlag.
```

So liest du die Spalten:

| Spalte | Bedeutung |
| --- | --- |
| «Reviews» | So viele negative Bewertungen nennen das Problem. |
| «Mentions» | So oft kommt das Thema insgesamt vor. |
| «Of neg.» | Der Anteil an allen negativen Bewertungen im Zeitraum. |
| «Trend» | Mehr (↑) oder weniger (↓) als im Zeitraum davor. |
| «Priority» | Wie dringend das Problem ist: «CRITICAL», «HIGH», «MEDIUM» oder «LOW». |

## Trends, Berichte und Warnungen

- **Trends.** Wähle unter «Period» ein Datum bei «From» und «To» und klicke auf «Apply», oder nimm «This year», «90 days» oder «30 days». Die Kurven zeigen die Note und die Anteile positiver und negativer Bewertungen.
- **Berichte.** Hier steht jeden Tag und jede Woche eine kurze Zusammenfassung auf Englisch, zum Beispiel „Daily Guest Experience Summary“.
- **Warnungen.** Hier erscheint eine Warnung, wenn die Note an einem Tag stark fällt, ungewöhnlich viele Bewertungen negativ sind, ein Problem stark zunimmt oder eine Bewertung etwas Kritisches meldet.

Hast du eine Warnung gelesen und an deine Leitung weitergegeben, klicke auf «Acknowledge». Danach steht dort «Acknowledged», und sie zählt nicht mehr bei «Open alerts».

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Die Liste zeigt «No reviews found». | Leere das Suchfeld, wähle «All sentiments» und lösche die Datumsfelder. |
| Im «Review detail» steht «Not analyzed yet». | Die KI hat diese Bewertung noch nicht gelesen. Schau später noch einmal. |
| Auf der «Übersicht» steht «Import status: FAILED» mit einer Meldung. | Klicke später noch einmal auf «Run import». Bleibt der Fehler, gib einer Admin-Person Bescheid. |
| Eine Seite zeigt nur roten Text oder bleibt bei «Loading…». | Lade die Seite neu. Hilft das nicht, gib einer Admin-Person Bescheid. |
| «Einstellungen» lässt sich nicht öffnen. | Diese Seite ist nur für Admins. |

## Häufige Fragen

### Woher kommen die Bewertungen?

Von Booking.com. Neue Bewertungen kommen von selbst dazu. Mit «Run import» holst du sie sofort.

### Kann ich hier auf eine Bewertung antworten?

Nein, hier liest du die Bewertungen nur. Antworten schreibst du direkt bei Booking.com. Ist es für dich eingerichtet, zeigt dir das PrizeBern Panel dort unter dem Antwortfeld den Knopf «Antwort vorschlagen». Den Vorschlag prüfst du und sendest ihn selbst (siehe GST-03).

### Warum sind die Zusammenfassungen auf Englisch?

Die KI schreibt Zusammenfassungen und Übersetzungen immer auf Englisch. Den Text des Gastes in seiner Sprache findest du unter «Full text».

### Was bedeutet die Priorität bei einem Thema?

Wie dringend sich jemand darum kümmern sollte. «CRITICAL» ist rot und erzeugt auch eine Warnung.
