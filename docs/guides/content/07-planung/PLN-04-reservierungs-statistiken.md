---
code: PLN-04
title: Reservierungs-Statistiken
subtitle: Zeigt dir für jeden Tag, wie die Check-ins verlaufen sind, wann an der Rezeption am meisten los war und wie sich die Anreisen zusammensetzen.
topic: planung
audience: Admins
where: Admin-Bereich › «Statistiken» › «Reservierungen»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Reservierungs-Statistiken, Statistik, Statistiken, Auswertung, Kennzahlen, Check-in, Check-in-Verlauf, Check-in-Peaks, Stärkstes Check-in-Fenster, Check-in-Pipeline, 14-Tage-Vergleich, Business-Tag, Offene Check-ins, In Queue, Pending, Im Haus, Abreisen, Pax, Nächte, Zimmerkategorie, Verpflegung, Tier, Arrival Check, Personalplanung
related: GST-01, GST-02
---

Wann kommen die meisten Gäste an die Rezeption? Wie viele Check-ins sind noch offen? Die Seite «Reservierungs-Statistiken» beantwortet das für jeden Tag, mit Kennzahlen und Diagrammen aus EMMA. So siehst du zum Beispiel, ab wann am Nachmittag eine zweite Person an die Rezeption gehört.

## In Kürze

- Öffne die Seite, wenn du sehen willst, wie ein Tag an der Rezeption läuft oder gelaufen ist.
- Du wählst nur den Tag. Alle Zahlen und Diagramme rechnet die Seite selbst aus den Daten von EMMA.
- Für heute aktualisiert sie sich jede Minute von selbst.

## Bevor du startest

Die Seite zeigt nur Zahlen. Du kannst hier nichts ändern, weder in EMMA noch in PrizeBern. Die Seite gibt es nur im Admin-Bereich.

## Einen Tag auswählen

1. **Seite öffnen.** Klicke im Admin-Bereich in der linken Leiste unter «Statistiken» auf «Reservierungen».
2. **Tag wählen.** Wähle oben rechts im Datumsfeld (A) den Tag. Am Anfang steht dort heute.
3. **Lesen.** Oben stehen die Kennzahlen (B) und das stärkste Check-in-Fenster (C).

```screen
title: Die Reservierungs-Statistiken von heute, am Nachmittag
url: /a/reservations-stats
width: 1320
height: 470
---
<style>
.scr-vp .asb{width:240px;flex:none;background:#1a2332;display:flex;flex-direction:column;border-right:1px solid rgba(45,58,79,.5)}
.scr-vp .asb-h{height:89px;padding:0 16px;border-bottom:1px solid #2d3a4f;display:flex;align-items:center}
.scr-vp .asb-n{padding:16px 8px;display:flex;flex-direction:column;gap:20px}
.scr-vp .asb-g{padding:0 12px 8px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.12em;color:#94a3b8}
.scr-vp .asb-i{position:relative;display:flex;align-items:center;gap:12px;padding:5px 12px;margin-bottom:2px;border-radius:8px;font-size:14px;font-weight:500;color:#94a3b8}
.scr-vp .asb-i > span{width:32px;height:32px;border-radius:6px;background:rgba(255,255,255,.05);display:inline-flex;align-items:center;justify-content:center}
.scr-vp .asb-i.on{background:rgba(255,255,255,.08);color:#fff}
.scr-vp .asb-i.on > span{background:rgba(255,255,255,.15)}
.scr-vp .asb-i.on::before{content:'';position:absolute;left:0;top:50%;margin-top:-10px;width:3px;height:20px;border-radius:0 3px 3px 0;background:rgba(255,255,255,.9)}
.scr-vp .ahd{display:flex;align-items:center;justify-content:space-between;gap:12px;height:89px;padding:0 20px;background:#1a2332;border-bottom:1px solid #2d3a4f}
.scr-vp .kpi{min-height:108px;padding:20px;border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .kl{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8;line-height:1.3}
.scr-vp .kv{margin-top:8px;font-family:'Cascadia Mono',Consolas,monospace;font-size:30px;font-weight:600;color:#fff;line-height:1.1}
.scr-vp .lc{border-radius:16px;border:1px solid #e2e8f0;background:#fafaf9;padding:20px;color:#1e293b}
.scr-vp .lc-t{font-size:14px;font-weight:600;color:#1e293b}
.scr-vp .lc-s{font-size:12px;color:#64748b;margin-top:4px}
</style>
<div class="shell">
  <aside class="asb">
    <div class="asb-h"><div class="ph-logo">prize<small>BY RADISSON</small></div></div>
    <div class="asb-n">
      <div><div class="asb-g">People</div>
        <div class="asb-i"><span><i data-i="IconDash"></i></span>Benutzer</div>
        <div class="asb-i"><span><i data-i="IconBuilding"></i></span>Rollen</div>
      </div>
      <div><div class="asb-g">Property</div>
        <div class="asb-i"><span><i data-i="IconBuilding"></i></span>Floor plans</div>
        <div class="asb-i"><span><i data-i="IconGuide"></i></span>Guides</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>To-Do-Vorlagen</div>
        <div class="asb-i"><span><i data-i="IconPackage"></i></span>Leihartikel</div>
      </div>
      <div><div class="asb-g">Statistiken</div>
        <div class="asb-i on"><span><i data-i="IconReservations"></i></span>Reservierungen</div>
        <div class="asb-i"><span><i data-i="IconArrivalCheck"></i></span>Anreise-Check Vorschau</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>Aktivitätsprotokoll</div>
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Reservierungs-Statistiken</div><div class="hd-s">Check-in-Verlauf, Peaks und Aufschlüsselungen aus EMMA-Sync-Daten</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="inp sm" data-pin="A" data-at="b" style="min-width:150px"><i data-i="calendar" class="s16"></i>13.12.2026</span></div>
    </header>
    <div class="bd col" style="gap:24px">
      <div><span class="t12 mut" style="display:inline-block;padding-right:8px" data-pin="D" data-at="r">Sync-Daten ab 13.12.2026, 00:02:41 (318 Messpunkte)</span></div>
      <div>
        <div class="sh" style="display:inline-block;padding-right:8px" data-pin="B" data-at="r">Kennzahlen</div>
        <div class="grid6 mt16" style="gap:16px">
          <div class="kpi"><div class="kl">Anreisen</div><div class="kv">42</div></div>
          <div class="kpi"><div class="kl">Offene Check-ins</div><div class="kv">17</div></div>
          <div class="kpi"><div class="kl">In Queue</div><div class="kv">5</div></div>
          <div class="kpi"><div class="kl">Check-in erledigt</div><div class="kv">25</div></div>
          <div class="kpi"><div class="kl">Im Haus</div><div class="kv">88</div></div>
          <div class="kpi"><div class="kl">Abreisen</div><div class="kv">39</div></div>
        </div>
      </div>
      <div data-pin="C" data-at="in" style="border-radius:16px;border:1px solid rgba(59,111,160,.3);background:rgba(59,111,160,.1);padding:16px 20px;font-size:14px;color:#fff"><span class="m">Stärkstes Check-in-Fenster:</span> 15:00–15:15 (7 Check-ins)</div>
      <div class="lc" style="height:140px"><div class="lc-t">Check-in-Verlauf</div><div class="lc-s">Offene Check-ins (sinkend) und erledigte Check-ins (steigend) über den Tag</div></div>
    </div>
  </main>
</div>
---
A: Hier wählst du den Tag.
B: Der Stand des gewählten Tages.
C: Die Viertelstunde mit den meisten Check-ins.
D: Seit wann es für diesen Tag Daten gibt.
```

## Die Kennzahlen lesen

Die sechs Kacheln zeigen den letzten Stand, den PrizeBern für diesen Tag aus EMMA geholt hat. «Offene Check-ins» und «Check-in erledigt» ergeben zusammen die Anreisen.

| Kennzahl | Was sie zählt |
| --- | --- |
| «Anreisen» | Alle Gäste, die an diesem Tag anreisen. |
| «Offene Check-ins» | Anreisen, die noch nicht eingecheckt sind. Die Gäste «In Queue» zählen mit. |
| «In Queue» | Anreisen in der Check-in-Queue von EMMA. |
| «Check-in erledigt» | Anreisen, die schon eingecheckt sind. |
| «Im Haus» | Was EMMA als „im Haus“ meldet. |
| «Abreisen» | Die Abreisen dieses Tages laut EMMA. |

## Die Diagramme lesen

Unter den Kennzahlen folgen vier Diagramme. Fährst du mit der Maus über ein Diagramm, siehst du die genauen Zahlen zu dieser Uhrzeit oder diesem Tag.

```screen
title: Die ersten zwei Diagramme: Check-in-Verlauf und Check-in-Peaks
url: /a/reservations-stats
width: 1320
height: 730
---
<style>
.scr-vp .asb{width:240px;flex:none;background:#1a2332;display:flex;flex-direction:column;border-right:1px solid rgba(45,58,79,.5)}
.scr-vp .asb-h{height:89px;padding:0 16px;border-bottom:1px solid #2d3a4f;display:flex;align-items:center}
.scr-vp .asb-n{padding:16px 8px;display:flex;flex-direction:column;gap:20px}
.scr-vp .asb-g{padding:0 12px 8px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.12em;color:#94a3b8}
.scr-vp .asb-i{position:relative;display:flex;align-items:center;gap:12px;padding:5px 12px;margin-bottom:2px;border-radius:8px;font-size:14px;font-weight:500;color:#94a3b8}
.scr-vp .asb-i > span{width:32px;height:32px;border-radius:6px;background:rgba(255,255,255,.05);display:inline-flex;align-items:center;justify-content:center}
.scr-vp .asb-i.on{background:rgba(255,255,255,.08);color:#fff}
.scr-vp .asb-i.on > span{background:rgba(255,255,255,.15)}
.scr-vp .asb-i.on::before{content:'';position:absolute;left:0;top:50%;margin-top:-10px;width:3px;height:20px;border-radius:0 3px 3px 0;background:rgba(255,255,255,.9)}
.scr-vp .ahd{display:flex;align-items:center;justify-content:space-between;gap:12px;height:89px;padding:0 20px;background:#1a2332;border-bottom:1px solid #2d3a4f}
.scr-vp .lc{border-radius:16px;border:1px solid #e2e8f0;background:#fafaf9;padding:20px;color:#1e293b}
.scr-vp .lc-t{font-size:14px;font-weight:600;color:#1e293b}
.scr-vp .lc-s{font-size:12px;color:#64748b;margin-top:4px}
.scr-vp .ax{font:11px 'Inter',sans-serif;fill:#64748b}
</style>
<div class="shell">
  <aside class="asb">
    <div class="asb-h"><div class="ph-logo">prize<small>BY RADISSON</small></div></div>
    <div class="asb-n">
      <div><div class="asb-g">People</div>
        <div class="asb-i"><span><i data-i="IconDash"></i></span>Benutzer</div>
        <div class="asb-i"><span><i data-i="IconBuilding"></i></span>Rollen</div>
      </div>
      <div><div class="asb-g">Property</div>
        <div class="asb-i"><span><i data-i="IconBuilding"></i></span>Floor plans</div>
        <div class="asb-i"><span><i data-i="IconGuide"></i></span>Guides</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>To-Do-Vorlagen</div>
        <div class="asb-i"><span><i data-i="IconPackage"></i></span>Leihartikel</div>
      </div>
      <div><div class="asb-g">Statistiken</div>
        <div class="asb-i on"><span><i data-i="IconReservations"></i></span>Reservierungen</div>
        <div class="asb-i"><span><i data-i="IconArrivalCheck"></i></span>Anreise-Check Vorschau</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>Aktivitätsprotokoll</div>
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Reservierungs-Statistiken</div><div class="hd-s">Check-in-Verlauf, Peaks und Aufschlüsselungen aus EMMA-Sync-Daten</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="inp sm" style="min-width:150px"><i data-i="calendar" class="s16"></i>13.12.2026</span></div>
    </header>
    <div class="bd col" style="gap:32px">
      <div class="lc">
        <div class="lc-t">Check-in-Verlauf</div><div class="lc-s">Offene Check-ins (sinkend) und erledigte Check-ins (steigend) über den Tag</div>
        <svg viewBox="0 0 960 168" style="width:100%;display:block;margin-top:16px">
          <g stroke="#E2E8F0" stroke-dasharray="3 3"><line x1="40" y1="23.3" x2="960" y2="23.3"/><line x1="40" y1="52.5" x2="960" y2="52.5"/><line x1="40" y1="81.7" x2="960" y2="81.7"/><line x1="40" y1="110.9" x2="960" y2="110.9"/><line x1="263" y1="16" x2="263" y2="140.1"/><line x1="486" y1="16" x2="486" y2="140.1"/><line x1="709" y1="16" x2="709" y2="140.1"/><line x1="932" y1="16" x2="932" y2="140.1"/></g>
          <line x1="40" y1="140.1" x2="960" y2="140.1" stroke="#cbd5e1"/>
          <g class="ax" text-anchor="end"><text x="32" y="143.6">0</text><text x="32" y="114.4">10</text><text x="32" y="85.2">20</text><text x="32" y="56">30</text><text x="32" y="26.8">40</text></g>
          <g class="ax" text-anchor="middle"><text x="40" y="158">00:00</text><text x="263" y="158">04:00</text><text x="486" y="158">08:00</text><text x="709" y="158">12:00</text><text x="932" y="158">16:00</text></g>
          <polyline fill="none" stroke="#3B6FA0" stroke-width="2.5" stroke-linejoin="round" points="40,29.1 486,23.3 653,23.3 709,23.3 765,29.1 820,43.7 876,58.3 890,78.8 932,87.5 960,90.5"/>
          <polyline fill="none" stroke="#3D9A6A" stroke-width="2.5" stroke-linejoin="round" points="40,140.1 486,140.1 597,134.3 709,134.3 765,128.4 820,113.8 876,99.2 890,78.8 932,70 960,67.1"/>
        </svg>
        <div class="row center" style="gap:64px;margin-top:6px;font-size:12px">
          <span data-pin="A" data-at="r" style="color:#3B6FA0;padding-right:8px"><b style="display:inline-block;width:14px;height:3px;background:#3B6FA0;vertical-align:middle;margin-right:6px"></b>Offene Check-ins</span>
          <span data-pin="B" data-at="r" style="color:#3D9A6A;padding-right:8px"><b style="display:inline-block;width:14px;height:3px;background:#3D9A6A;vertical-align:middle;margin-right:6px"></b>Check-ins erledigt</span>
        </div>
      </div>
      <div class="lc">
        <div class="lc-t">Check-in-Peaks</div><div class="lc-s">Anzahl abgeschlossener Check-ins pro 15-Minuten-Intervall (aus Sync-Deltas)</div>
        <div style="position:relative;margin-top:16px">
          <svg viewBox="0 0 960 168" style="width:100%;display:block">
            <g stroke="#E2E8F0" stroke-dasharray="3 3"><line x1="40" y1="17.5" x2="960" y2="17.5"/><line x1="40" y1="48.1" x2="960" y2="48.1"/><line x1="40" y1="78.8" x2="960" y2="78.8"/><line x1="40" y1="109.4" x2="960" y2="109.4"/></g>
            <line x1="40" y1="140.1" x2="960" y2="140.1" stroke="#cbd5e1"/>
            <g class="ax" text-anchor="end"><text x="32" y="143.6">0</text><text x="32" y="112.9">2</text><text x="32" y="82.3">4</text><text x="32" y="51.6">6</text><text x="32" y="21">8</text></g>
            <g fill="#3B6FA0">
              <rect x="50" y="124.8" width="40" height="15.3" rx="4"/><rect x="111" y="124.8" width="40" height="15.3" rx="4"/><rect x="172" y="124.8" width="40" height="15.3" rx="4"/><rect x="232" y="124.8" width="40" height="15.3" rx="4"/><rect x="293" y="109.4" width="40" height="30.7" rx="4"/><rect x="354" y="124.8" width="40" height="15.3" rx="4"/><rect x="414" y="109.4" width="40" height="30.7" rx="4"/><rect x="475" y="124.8" width="40" height="15.3" rx="4"/><rect x="536" y="109.4" width="40" height="30.7" rx="4"/><rect x="596" y="124.8" width="40" height="15.3" rx="4"/><rect x="657" y="124.8" width="40" height="15.3" rx="4"/><rect x="718" y="32.8" width="40" height="107.3" rx="4"/><rect x="778" y="109.4" width="40" height="30.7" rx="4"/><rect x="839" y="124.8" width="40" height="15.3" rx="4"/><rect x="900" y="124.8" width="40" height="15.3" rx="4"/>
            </g>
            <g class="ax" text-anchor="middle"><text x="70" y="158">09:45</text><text x="192" y="158">12:30</text><text x="313" y="158">13:15</text><text x="434" y="158">13:45</text><text x="556" y="158">14:15</text><text x="677" y="158">14:45</text><text x="798" y="158">15:15</text><text x="920" y="158">15:45</text></g>
          </svg>
          <div data-pin="C" data-at="tr" style="position:absolute;left:74.8%;top:19.5%;width:4.2%;height:63.9%"></div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Gäste, die noch nicht eingecheckt sind. Die Linie sinkt im Lauf des Tages.
B: Gäste, die schon eingecheckt sind. Die Linie steigt.
C: Der höchste Balken ist das stärkste Check-in-Fenster.
```

Was die vier Diagramme zeigen:

| Diagramm | Was du siehst |
| --- | --- |
| «Check-in-Verlauf» | Zwei Linien über den Tag: offene Check-ins und erledigte Check-ins. Wo die blaue Linie steil fällt, war an der Rezeption viel los. |
| «Check-in-Peaks» | Ein Balken pro Viertelstunde mit der Zahl der Check-ins. Viertelstunden ohne Check-in fehlen. |
| «Check-in-Pipeline» | Drei Flächen übereinander: «Pending» (noch nicht in der Queue), «Queue» und «Check-in erledigt». Die grüne Fläche wächst im Lauf des Tages. |
| «14-Tage-Vergleich» | Der gewählte Tag und die 13 Tage davor. Die Balken sind die Anreisen, die grüne Linie die erledigten Check-ins. |

> **Beispiel:** An den letzten drei Freitagen lag das stärkste Check-in-Fenster jedes Mal zwischen 15:00 und 16:00. Plane für den nächsten Freitag in dieser Stunde eine zweite Person an der Rezeption ein. Um Tage zu vergleichen, wählst du sie nacheinander im Datumsfeld.

## Die Anreisen aufschlüsseln

Ganz unten zeigt die Seite, wer an diesem Tag anreist: wie viele Personen, wie lange sie bleiben und wie weit der Arrival Check ist (siehe GST-02).

```screen
title: Die Aufschlüsselung der Anreisen am Ende der Seite
url: /a/reservations-stats
width: 1320
height: 560
---
<style>
.scr-vp .asb{width:240px;flex:none;background:#1a2332;display:flex;flex-direction:column;border-right:1px solid rgba(45,58,79,.5)}
.scr-vp .asb-h{height:89px;padding:0 16px;border-bottom:1px solid #2d3a4f;display:flex;align-items:center}
.scr-vp .asb-n{padding:16px 8px;display:flex;flex-direction:column;gap:20px}
.scr-vp .asb-g{padding:0 12px 8px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.12em;color:#94a3b8}
.scr-vp .asb-i{position:relative;display:flex;align-items:center;gap:12px;padding:5px 12px;margin-bottom:2px;border-radius:8px;font-size:14px;font-weight:500;color:#94a3b8}
.scr-vp .asb-i > span{width:32px;height:32px;border-radius:6px;background:rgba(255,255,255,.05);display:inline-flex;align-items:center;justify-content:center}
.scr-vp .asb-i.on{background:rgba(255,255,255,.08);color:#fff}
.scr-vp .asb-i.on > span{background:rgba(255,255,255,.15)}
.scr-vp .asb-i.on::before{content:'';position:absolute;left:0;top:50%;margin-top:-10px;width:3px;height:20px;border-radius:0 3px 3px 0;background:rgba(255,255,255,.9)}
.scr-vp .ahd{display:flex;align-items:center;justify-content:space-between;gap:12px;height:89px;padding:0 20px;background:#1a2332;border-bottom:1px solid #2d3a4f}
.scr-vp .kpi{min-height:108px;padding:20px;border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .kl{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8;line-height:1.3}
.scr-vp .kv{margin-top:8px;font-family:'Cascadia Mono',Consolas,monospace;font-size:30px;font-weight:600;color:#fff;line-height:1.1}
.scr-vp .lc{border-radius:16px;border:1px solid #e2e8f0;background:#fafaf9;padding:20px;color:#1e293b}
.scr-vp .lc-t{font-size:14px;font-weight:600;color:#1e293b}
.scr-vp .bt{width:100%;border-collapse:collapse;margin-top:16px;font-size:14px}
.scr-vp .bt th{padding:0 16px 8px 0;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#64748b;text-align:left;border-bottom:1px solid #e2e8f0}
.scr-vp .bt td{padding:8px 16px 8px 0;color:#1e293b;border-bottom:1px solid rgba(226,232,240,.6)}
.scr-vp .bt tr:last-child td{border-bottom:0}
.scr-vp .bt .n{text-align:right}
.scr-vp .bt td.p{text-align:right;color:#64748b;padding-right:0}
.scr-vp .bt th.p{text-align:right;padding-right:0}
</style>
<div class="shell">
  <aside class="asb">
    <div class="asb-h"><div class="ph-logo">prize<small>BY RADISSON</small></div></div>
    <div class="asb-n">
      <div><div class="asb-g">People</div>
        <div class="asb-i"><span><i data-i="IconDash"></i></span>Benutzer</div>
        <div class="asb-i"><span><i data-i="IconBuilding"></i></span>Rollen</div>
      </div>
      <div><div class="asb-g">Property</div>
        <div class="asb-i"><span><i data-i="IconBuilding"></i></span>Floor plans</div>
        <div class="asb-i"><span><i data-i="IconGuide"></i></span>Guides</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>To-Do-Vorlagen</div>
        <div class="asb-i"><span><i data-i="IconPackage"></i></span>Leihartikel</div>
      </div>
      <div><div class="asb-g">Statistiken</div>
        <div class="asb-i on"><span><i data-i="IconReservations"></i></span>Reservierungen</div>
        <div class="asb-i"><span><i data-i="IconArrivalCheck"></i></span>Anreise-Check Vorschau</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>Aktivitätsprotokoll</div>
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Reservierungs-Statistiken</div><div class="hd-s">Check-in-Verlauf, Peaks und Aufschlüsselungen aus EMMA-Sync-Daten</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="inp sm" style="min-width:150px"><i data-i="calendar" class="s16"></i>13.12.2026</span></div>
    </header>
    <div class="bd col" style="gap:16px">
      <div class="grid4" style="gap:16px">
        <div class="kpi" data-pin="A" data-at="in"><div class="kl">Pax gesamt</div><div class="kv">71</div></div>
        <div class="kpi"><div class="kl">Ø Nächte</div><div class="kv">2.3</div></div>
        <div class="kpi"><div class="kl">Arrival Check erledigt</div><div class="kv">38</div></div>
        <div class="kpi" data-pin="B" data-at="in"><div class="kl">Arrival Check offen</div><div class="kv">4</div></div>
      </div>
      <div class="grid3" style="gap:16px">
        <div class="lc"><div class="lc-t" style="display:inline-block;padding-right:8px" data-pin="C" data-at="r">Nach Zimmerkategorie</div>
          <table class="bt"><tr><th>Kategorie</th><th class="n">Anzahl</th><th class="p">Pax</th></tr><tr><td>Standard</td><td class="n">24</td><td class="p">38</td></tr><tr><td>Corner</td><td class="n">11</td><td class="p">20</td></tr><tr><td>View</td><td class="n">7</td><td class="p">13</td></tr></table></div>
        <div class="lc"><div class="lc-t">Nach Verpflegung</div>
          <table class="bt"><tr><th>Kategorie</th><th class="n">Anzahl</th><th class="p">Pax</th></tr><tr><td>BB</td><td class="n">30</td><td class="p">52</td></tr><tr><td>RO</td><td class="n">12</td><td class="p">19</td></tr></table></div>
        <div class="lc"><div class="lc-t">Nach Tier</div>
          <table class="bt"><tr><th>Kategorie</th><th class="n">Anzahl</th><th class="p">Pax</th></tr><tr><td>—</td><td class="n">31</td><td class="p">50</td></tr><tr><td>Gold</td><td class="n">7</td><td class="p">13</td></tr><tr><td>Silver</td><td class="n">4</td><td class="p">8</td></tr></table></div>
      </div>
      <div class="mt8"><span class="t12 mut" style="display:inline-block;padding-right:8px" data-pin="D" data-at="r">Check-in-Zeiten werden aus EMMA-Sync-Snapshots abgeleitet (~3 Min. Auflösung). Kein exakter Check-in-Zeitstempel pro Gast.</span></div>
    </div>
  </main>
</div>
---
A: So viele Personen reisen an diesem Tag an.
B: Anreisen, bei denen der Arrival Check noch nicht fertig ist.
C: Die Anreisen nach Zimmerkategorie, mit Anzahl und Personen.
D: Der Hinweis zur Genauigkeit der Check-in-Zeiten.
```

- **«Pax gesamt».** Alle Personen dieser Anreisen zusammen.
- **«Ø Nächte».** Wie viele Nächte die Gäste dieses Tages im Durchschnitt bleiben.
- **«Arrival Check erledigt» und «Arrival Check offen».** Bei wie vielen Anreisen der Arrival Check fertig ist und bei wie vielen nicht.
- **Die drei Tabellen.** Die Anreisen nach Zimmerkategorie, nach Verpflegung und nach Tier, so wie EMMA sie schreibt. «Anzahl» zählt die Reservierungen, «Pax» die Personen. Ein Strich „—“ heisst: In EMMA steht dazu nichts.

> **Tipp:** Ist «Arrival Check offen» am Nachmittag noch hoch, schau auf der Seite «Arrival Check» nach. Vielleicht ist der Check heute noch nicht gelaufen, oder Gäste warten darauf, von Hand erledigt zu werden.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Ein Diagramm zeigt „Keine Sync-Daten für diesen Tag.“ | Für diesen Tag hat PrizeBern keine Daten aus EMMA, zum Beispiel weil EMMA nicht erreichbar war oder der Tag noch kommt. Wähle einen anderen Tag. |
| Bei «Check-in-Peaks» steht „Zu wenig Daten für Check-in-Peaks (mind. 2 Sync-Punkte nötig).“ | Der Tag hat gerade erst angefangen. Schau in ein paar Minuten wieder. |
| Alle Kennzahlen stehen auf 0. | Für diesen Tag gibt es keine Daten. Prüfe das Datum oben rechts. |
| Das stärkste Check-in-Fenster fehlt. | An diesem Tag wurde noch niemand eingecheckt, oder es fehlen Daten. |
| Im «14-Tage-Vergleich» fehlen einzelne Tage. | An diesen Tagen gab es keine Daten. Die Seite lässt sie weg. |

## Häufige Fragen

### Warum weicht eine Zahl ein wenig von EMMA ab?

Die Seite zeigt den letzten Stand, den PrizeBern aus EMMA geholt hat. Der kann ein paar Minuten alt sein. Für heute lädt die Seite jede Minute neu.

### Wie genau sind die Check-in-Zeiten?

PrizeBern holt den Stand aus EMMA etwa alle drei Minuten. Die Seite weiss deshalb nicht genau, wann ein einzelner Gast eingecheckt hat, sondern nur, in welchen Minuten die Zahl gestiegen ist. Für die Planung reicht das gut.

### Was ist der Unterschied zwischen «Pending» und «Queue»?

Beide sind noch nicht eingecheckt. «Queue» sind die Gäste in der Check-in-Queue von EMMA, «Pending» alle übrigen offenen Anreisen. Zusammen ergeben sie die «Offenen Check-ins».

### Ändert sich ein vergangener Tag noch?

Nein. Nur die Zahlen von heute laden von selbst neu. Ein vergangener Tag zeigt immer den Stand vom Ende dieses Tages.

### Kann das Team an der Rezeption diese Seite sehen?

Nein, sie steht nur im Admin-Bereich. Die Anreisen des Tages sieht das Team auf den Seiten «Anreisen» und «Im Haus» (siehe GST-01).
