---
code: ZIM-02
title: Zuweisungsboard und Tagesplanung
subtitle: Hier legst du jeden Morgen fest, wer heute reinigt, und verteilst die Zimmer. Sobald du speicherst, sehen alle ihre Zimmer auf dem Handy.
topic: zimmer
audience: Housekeeping
where: Linke Leiste › «Board»
device: Computer
version: 2.1
updated: 2026-12-13
keywords: Zuweisungsboard, Board, Room assignment, Zimmerzuweisung, Tagesplanung, Tagesplan, Crew, Wer arbeitet heute, Schichtplan, Restant, Restants, Ausführlich, Spätschicht, öffentliche Bereiche, Public, Inspektion, Wer inspiziert heute, Zimmer zuteilen, Farbe, ziehen, Rechtsklick, Unassigned, Tomorrow, auf morgen, überfällig, Save for today, Restart day, Trotzdem speichern, Nicht alles ist zugewiesen
related: ZIM-03, ZIM-04, ZIM-07, ZIM-01, SCH-03
---

Jeden Morgen verteilst du die schmutzigen Zimmer, die Restants und die öffentlichen Bereiche auf die Reinigungskräfte. Das machst du im Fenster «Zimmerzuweisung». Danach steht der Plan auf dem Zuweisungsboard, und dort änderst du ihn den ganzen Tag.

## In Kürze

- Plane den Tag im Fenster «Zimmerzuweisung»: zuerst, wer heute arbeitet, dann, wer welche Zimmer bekommt.
- Erst wenn du speicherst, sehen die Reinigungskräfte ihre Zimmer auf dem Handy.
- Was sich im Lauf des Tages ändert, verschiebst du direkt auf dem Board.

## Das Board auf einen Blick

Klicke in der linken Leiste auf «Board». Links stehen die Zimmer, die noch niemand hat. Dann folgt eine Spalte pro Person, ganz rechts die Spalte für morgen.

```screen
title: Das Zuweisungsboard, der Tag ist noch nicht gespeichert
url: /s/board
width: 1400
height: 700
cover: ja
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra on"><i data-i="AreaIconBoard"></i>Board<b class="rb" style="background:#3b6fa0">2</b></div>
    <div class="ra"><i data-i="AreaIconCleaning"></i>Reinigung</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Team</div>
  </nav>
  <main class="mn">
    <header class="hd" style="padding:18px 20px">
      <div class="grow">
        <div class="row g12"><span class="hd-t nowrap">Room assignment</span><span class="t12 m amber-t nowrap" data-pin="A" data-at="r">Ungespeicherte Zimmerzuweisung</span></div>
        <div class="hd-s">9 schmutzig · 1 in Arbeit · 3 zur Kontrolle</div>
      </div>
      <div class="row g8 none">
        <span class="btn out mut" style="padding:0 12px"><i data-i="IconSearch"></i></span>
        <span class="btn soft" style="padding:0 12px;font-size:12px">DE</span>
        <span class="btn out mut" style="padding:0 12px;font-size:12px">Mobile view</span>
        <span class="btn navy" style="padding:0 12px;font-size:13px">Public areas</span>
        <span class="btn navy" style="padding:0 12px;font-size:13px">Departures</span>
        <span class="btn soft" style="padding:0 14px;font-size:13px" data-pin="B" data-at="b">Save for today</span>
        <span class="btn rose" style="padding:0 12px;font-size:12px">Restart day</span>
        <span class="btn" style="padding:0 14px;font-size:13px" data-pin="C" data-at="b">Zimmerzuweisung</span>
      </div>
    </header>
    <div class="tool row g12" style="align-items:flex-end">
      <div class="col g4"><span class="t10 b up mut">Floor</span><span class="inp sel sm" style="min-width:120px;min-height:40px">All</span></div>
      <div class="col g4"><span class="t10 b up mut">Status</span><span class="inp sel sm" style="min-width:160px;min-height:40px">All (cleaning)</span></div>
    </div>
    <div class="bd canvas" style="padding:16px;overflow:hidden">
      <div class="bcols" style="gap:16px">
        <div class="bcol">
          <div class="bcol-h plain" style="padding-right:48px" data-pin="D" data-at="in"><span class="t12 b mut" style="text-transform:uppercase;letter-spacing:.14em">Unassigned</span><span class="bcol-m">Dirty / in progress only · drop here to unassign</span></div>
          <div class="bcol-b">
            <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">107</span><span class="bdg l s-dirty">Schmutzig</span></div>
              <div class="row g6"><span class="chip red">1 T. überfällig</span></div>
              <span class="lk">Details öffnen</span>
            </div></div></div>
            <div class="bc dep"><div class="row top g8"><span class="grip" style="align-self:center;color:#fecaca">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">210</span><span class="bdg oncolor">Schmutzig</span></div>
              <div class="row g6"><span class="chip dark">Abreise</span><span class="chip amber">Gast im Zimmer</span></div>
              <span class="t12 m">Keller Anna · Gast noch im Zimmer</span>
              <span class="t11 m" style="color:#fef3c7">Gast noch im Zimmer — zuerst anklopfen</span>
              <span class="lk">Details öffnen</span>
            </div></div></div>
            <span class="t10 b up mut" style="margin-top:4px">Public (unassigned)</span>
            <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
              <div class="row between top"><div class="col g2" style="align-items:flex-start"><span class="t14 b">Lift A</span><span class="t11" style="color:#99d5cf">Floor 1</span><span class="chip dark" style="margin-top:4px">Public</span></div><span class="t12 m" style="color:#ccfbf1;padding:8px">Done</span></div>
              <div class="inp sel sm mt8" style="min-height:36px;font-size:12px;background:rgba(4,47,46,.45);border-color:rgba(4,47,46,.6);color:#f0fdfa">— Reassign —</div>
            </div>
          </div>
        </div>
        <div class="bcol">
          <div class="bcol-h" data-pin="E" data-at="in"><span class="av lg">AP</span><div><div class="bcol-n">Cleaner · Ana Pereira</div><div class="bcol-m">2 rooms</div></div></div>
          <div class="bcol-b">
            <div class="bc dep"><div class="row top g8"><span class="grip" style="align-self:center;color:#fecaca">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">102</span><span class="bdg oncolor">Schmutzig</span></div>
              <div class="row g6"><span class="chip dark">Abreise</span><span class="chip green" style="color:#022c22">Ausgecheckt</span></div>
              <span class="t12 m">Huber Marc · Ausgecheckt</span>
              <span class="lk">Details öffnen</span>
            </div></div></div>
            <div class="bc ausf"><div class="row top g8"><span class="grip" style="align-self:center;color:#fed7aa">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">318</span><span class="bdg oncolor">Schmutzig</span></div>
              <div class="row g6"><span class="chip dark">Ausführlich</span></div>
              <span class="t12 m">Weber Lisa</span>
              <span class="lk" style="color:#ffedd5">Details öffnen</span>
            </div></div></div>
          </div>
          <div class="col g8" style="padding:8px 12px 12px;border-top:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2)">
            <span class="t10 b up mut">Public areas</span>
            <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
              <div class="row between top"><div class="col g2" style="align-items:flex-start"><span class="t14 b">Korridor West</span><span class="t11" style="color:#99d5cf">Floor 3</span><span class="chip dark" style="margin-top:4px">Public</span></div><span class="t12 m" style="color:#ccfbf1;padding:8px">Done</span></div>
              <div class="inp sel sm mt8" style="min-height:36px;font-size:12px;background:rgba(4,47,46,.45);border-color:rgba(4,47,46,.6);color:#f0fdfa">Cleaner · Ana Pereira</div>
            </div>
          </div>
        </div>
        <div class="bcol">
          <div class="bcol-h"><span class="av lg">BC</span><div><div class="bcol-n">Cleaner · Bruno Costa</div><div class="bcol-m">3 rooms</div></div></div>
          <div class="bcol-b">
            <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">201</span><span class="bdg l s-prog">In Bearbeitung</span></div>
              <span class="lk">Details öffnen</span>
            </div></div></div>
            <div class="bc rest"><div class="row top g8"><span class="grip" style="align-self:center;color:rgba(69,26,3,.55)">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">203</span><span class="bdg l s-dirty">Schmutzig</span></div>
              <div class="row g6"><span class="chip" style="background:rgba(69,26,3,.15);color:#451a03">Restant</span></div>
              <span class="t12 m" style="color:#5b4a1c">Brunner Peter</span>
              <span class="lk">Details öffnen</span>
            </div></div></div>
            <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">205</span><span class="bdg l s-dirty">Schmutzig</span></div>
              <span class="lk">Details öffnen</span>
            </div></div></div>
          </div>
        </div>
        <div class="bcol">
          <div class="bcol-h"><span class="av lg">LM</span><div><div class="bcol-n">Cleaner · Luca Moser</div><div class="bcol-m">1 room</div></div></div>
          <div class="bcol-b">
            <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">302</span><span class="bdg l s-dirty">Schmutzig</span></div>
              <span class="lk">Details öffnen</span>
            </div></div></div>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Gelb heisst: noch nicht gespeichert. Danach steht hier „Saved“ in Grün.
B: Speichert den Plan so, wie er auf dem Board steht.
C: Öffnet die Tagesplanung.
D: Zimmer und öffentliche Bereiche, die noch niemand hat.
E: Eine Spalte pro Person. Ganz rechts folgt «Tomorrow».
```

Unter dem Titel steht, wie viel im ganzen Haus noch zu tun ist, zum Beispiel „9 schmutzig · 1 in Arbeit · 3 zur Kontrolle“. «Public areas» öffnet die öffentlichen Bereiche (siehe ZIM-07), «Departures» die Abreisen von heute (siehe ZIM-05).

## Den Tag planen: wer arbeitet heute

Im Fenster «Zimmerzuweisung» planst du in zwei Schritten. Gespeichert wird erst am Ende.

1. **Fenster öffnen.** Klicke oben rechts auf «Zimmerzuweisung». Oben siehst du, wie viel heute zu tun ist (A).
2. **Crew wählen.** Hake unter «Wer arbeitet heute» alle an, die heute reinigen (B). Wer laut Schichtplan arbeitet, ist schon angehakt.
3. **Aufgaben verteilen.** Scrolle nach unten. Wähle, wer die Restants macht, wer Spätschicht hat, wer die öffentlichen Bereiche bekommt und wer heute inspiziert (siehe ZIM-04).
4. **Weiter.** Klicke unten auf «Zimmerzuweisung starten».

```screen
title: Schritt 1: Wer arbeitet heute
url: /s/board
height: 470
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra on"><i data-i="AreaIconBoard"></i>Board</div>
    <div class="ra"><i data-i="AreaIconCleaning"></i>Reinigung</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
  </nav>
  <main class="mn"><header class="hd"><div><div class="hd-t">Room assignment</div><div class="hd-s">12 schmutzig · 0 in Arbeit · 2 zur Kontrolle</div></div></header><div class="bd canvas"></div></main>
  <div class="overlay" style="align-items:flex-start;padding-top:16px">
    <div class="modal" style="width:672px">
      <div class="mh row between top" style="padding:16px 20px"><div><div class="mh-t">Zimmerzuweisung</div><div class="mh-s">Heutige Crew festlegen, dann Zimmer und Public-Aufgaben zuweisen.</div></div><span class="x" style="border:0"><i data-i="x"></i></span></div>
      <div class="col g16" style="padding:16px 20px 20px">
        <div class="grid3" style="gap:8px" data-pin="A" data-at="r">
          <div style="border:1px solid rgba(45,58,79,.6);background:rgba(26,35,50,.6);border-radius:10px;padding:10px;text-align:center"><div class="t10 b up mut">Schmutzige Zimmer</div><div class="t20 b mt4">12</div></div>
          <div style="border:1px solid rgba(45,58,79,.6);background:rgba(26,35,50,.6);border-radius:10px;padding:10px;text-align:center"><div class="t10 b up mut">Restants</div><div class="t20 b mt4">4</div></div>
          <div style="border:1px solid rgba(45,58,79,.6);background:rgba(26,35,50,.6);border-radius:10px;padding:10px;text-align:center"><div class="t10 b up mut">Public</div><div class="t20 b mt4">3</div></div>
        </div>
        <div style="border:1px solid rgba(45,58,79,.6);background:rgba(255,255,255,.03);border-radius:12px;padding:16px">
          <div class="row between top g12"><div><div class="row g8"><span class="t12 b mut" style="text-transform:uppercase;letter-spacing:.05em">Wer arbeitet heute</span><span class="t10 b" style="border:1px solid rgba(45,58,79,.8);background:#1a2332;border-radius:4px;padding:2px 6px;color:#e2e8f0">4 ausgewählt</span></div><div class="t12 mut mt4">Reinigungskräfte und HSK-Supervisoren. Schichtplan-Personal ist vorausgewählt.</div></div>
          <div class="row g6 none" data-pin="C" data-at="t"><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">In Schicht</span><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">Alle</span><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">Leeren</span></div></div>
          <div class="grid2 mt12" style="gap:6px">
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)" data-pin="B" data-at="l"><span class="chk on"></span><span class="grow t14 m nowrap">Ana Pereira</span><span style="border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);border-radius:4px;padding:2px 6px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:#94a3b8">Schicht</span></div>
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)"><span class="chk on"></span><span class="grow t14 m nowrap">Bruno Costa</span><span style="border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);border-radius:4px;padding:2px 6px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:#94a3b8">Schicht</span></div>
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)"><span class="chk on"></span><span class="grow t14 m nowrap">Luca Moser</span><span style="border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);border-radius:4px;padding:2px 6px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:#94a3b8">Schicht</span></div>
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)"><span class="chk on"></span><span class="grow t14 m nowrap">Sara Keller</span><span style="border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);border-radius:4px;padding:2px 6px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:#94a3b8">Supervisor</span></div>
          </div>
        </div>
        <div style="border:1px solid rgba(45,58,79,.6);background:rgba(255,255,255,.03);border-radius:12px;padding:16px">
          <div class="row between top g12"><div><div class="row g8"><span class="t12 b mut" style="text-transform:uppercase;letter-spacing:.05em">Restant-Reinigung</span><span class="t10 b" style="border:1px solid rgba(45,58,79,.8);background:#1a2332;border-radius:4px;padding:2px 6px;color:#e2e8f0">1 ausgewählt</span></div><div class="t12 mut mt4">Wer Restants macht (Badge und Startverteilung). Leer lassen für leeren Start.</div></div>
          <div class="row g6 none"><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">Alle</span><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">Leeren</span></div></div>
          <div class="grid2 mt12" style="gap:6px">
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)"><span class="chk on"></span><span class="grow t14 m">Ana Pereira</span></div>
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);color:#e2e8f0"><span class="chk"></span><span class="grow t14 m">Bruno Costa</span></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
---
A: Die Arbeit für heute.
B: Angehakt heisst: arbeitet heute. «Schicht» steht laut Schichtplan im Dienst.
C: Alle mit Schicht, alle oder niemand anhaken.
```

> **Wichtig:** Wähle in den anderen Abschnitten nur Personen, die unter «Wer arbeitet heute» angehakt sind. Sonst fehlen sie im nächsten Schritt, und ihre Zimmer sehen aus, als hätte sie niemand.

## Zimmer zuteilen

Im zweiten Schritt hat jede Person eine eigene Farbe. Die Restants und die öffentlichen Bereiche sind schon verteilt. Die schmutzigen Zimmer verteilst du selbst.

1. **Person wählen.** Klicke oben auf die Karte einer Person (A). Die gewählte Karte ist hell umrandet.
2. **Zimmer anklicken.** Klicke auf ein offenes Zimmer mit gestricheltem Rand (B). Es bekommt die Farbe der Person (C).
3. **Korrigieren.** Klickst du das Zimmer noch einmal an, ist es wieder offen. Ein Zimmer in einer anderen Farbe wechselt zur gewählten Person.
4. **Weiter verteilen.** Wähle die nächste Person und fahre fort, bis der Balken unten voll ist (D).

```screen
title: Schritt 2: Ana Pereira ist gewählt, Zimmer 107 ist noch offen
url: /s/board
width: 1240
height: 520
---
<div class="col g0" style="height:520px;background:radial-gradient(1200px 500px at 10% -10%, rgba(59,111,160,.22), transparent 55%), radial-gradient(900px 420px at 90% 0%, rgba(42,157,143,.12), transparent 50%), #0c121a">
  <div class="row between" style="padding:10px 24px;border-bottom:1px solid rgba(255,255,255,.1);background:rgba(17,25,35,.8)">
    <div><div class="t10 b mut" style="text-transform:uppercase;letter-spacing:.14em">Zuweisung</div><div class="t20 b" style="margin-top:2px">Zimmerzuweisung</div></div>
    <span class="x" style="background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.1)"><i data-i="x"></i></span>
  </div>
  <div class="row top" style="gap:10px;padding:10px 24px;border-bottom:1px solid rgba(255,255,255,.1);background:rgba(20,28,40,.75)">
    <div class="row g0" style="min-width:168px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:#1a2332;box-shadow:0 0 0 2px rgba(255,255,255,.18);align-items:stretch" data-pin="A" data-at="br"><span style="width:6px;background:#3b6fa0;border-radius:11px 0 0 11px"></span><div class="col grow" style="gap:6px;padding:10px 12px"><div class="row between top"><span class="t14 b">Ana Pereira</span><span class="dot" style="width:10px;height:10px;background:#3b6fa0"></span></div><span class="t11 m" style="color:#cbd5e1">7 Zimmer</span><div class="row g4"><span style="border-radius:4px;padding:2px 6px;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;background:rgba(255,255,255,.1);color:#cbd5e1">Restants</span></div></div></div>
    <div class="row g0" style="min-width:168px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(26,35,50,.8);overflow:hidden;align-items:stretch"><span style="width:6px;background:#c45c26"></span><div class="col grow" style="gap:6px;padding:10px 12px"><div class="row between top"><span class="t14 b">Bruno Costa</span><span class="dot" style="width:10px;height:10px;background:#c45c26;opacity:.8"></span></div><span class="t11 m" style="color:#cbd5e1">4 Zimmer</span></div></div>
    <div class="row g0" style="min-width:168px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(26,35,50,.8);overflow:hidden;align-items:stretch"><span style="width:6px;background:#2a9d8f"></span><div class="col grow" style="gap:6px;padding:10px 12px"><div class="row between top"><span class="t14 b">Luca Moser</span><span class="dot" style="width:10px;height:10px;background:#2a9d8f;opacity:.8"></span></div><span class="t11 m" style="color:#cbd5e1">1 Zimmer</span><div class="row g4"><span style="border-radius:4px;padding:2px 6px;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;background:rgba(251,191,36,.15);color:#fde68a">spät</span></div></div></div>
    <div class="row g0" style="min-width:168px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(26,35,50,.8);overflow:hidden;align-items:stretch"><span style="width:6px;background:#9b5de5"></span><div class="col grow" style="gap:6px;padding:10px 12px"><div class="row between top"><span class="t14 b">Sara Keller</span><span class="dot" style="width:10px;height:10px;background:#9b5de5;opacity:.8"></span></div><span class="t11 m" style="color:#cbd5e1">0 Zimmer</span><div class="row g4"><span style="border-radius:4px;padding:2px 6px;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;background:rgba(52,211,153,.15);color:#a7f3d0">Inspektion</span></div></div></div>
  </div>
  <div class="col grow" style="gap:10px;padding:12px 24px;overflow:hidden">
    <div style="border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(26,35,50,.55);padding:10px 18px">
      <div class="row g8 mb8"><span class="t12 b mut" style="text-transform:uppercase;letter-spacing:.14em">Dirty-Zimmer</span><span class="t10 b" style="border-radius:999px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);padding:2px 8px;color:#cbd5e1">12</span></div>
      <div class="row g8 mb8"><span class="t11 b" style="text-transform:uppercase;letter-spacing:.12em;color:#94a3b8">Floor 1</span><span class="grow" style="height:1px;background:rgba(255,255,255,.08)"></span><span class="t10 mut">4</span></div>
      <div class="row g8 wrap mb8">
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#3b6fa0">101</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#3b6fa0">102</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#3b6fa0" data-pin="C" data-at="t">104</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;border:1px dashed rgba(255,255,255,.2);background:rgba(255,255,255,.03);color:#e2e8f0;box-shadow:inset 0 0 0 1px rgba(59,111,160,.33);margin-left:14px" data-pin="B" data-at="t">107</span>
      </div>
      <div class="row g8 mb8"><span class="t11 b" style="text-transform:uppercase;letter-spacing:.12em;color:#94a3b8">Floor 2</span><span class="grow" style="height:1px;background:rgba(255,255,255,.08)"></span><span class="t10 mut">5</span></div>
      <div class="row g8 wrap mb8">
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#c45c26">201</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#c45c26">203</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#c45c26">205</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#c45c26">206</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;border:1px dashed rgba(255,255,255,.2);background:rgba(255,255,255,.03);color:#e2e8f0;box-shadow:inset 0 0 0 1px rgba(59,111,160,.33)">210</span>
      </div>
      <div class="row g8 mb8"><span class="t11 b" style="text-transform:uppercase;letter-spacing:.12em;color:#94a3b8">Floor 3</span><span class="grow" style="height:1px;background:rgba(255,255,255,.08)"></span><span class="t10 mut">3</span></div>
      <div class="row g8 wrap">
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#2a9d8f">302</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;border:1px dashed rgba(255,255,255,.2);background:rgba(255,255,255,.03);color:#e2e8f0;box-shadow:inset 0 0 0 1px rgba(59,111,160,.33)">305</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;border:1px dashed rgba(255,255,255,.2);background:rgba(255,255,255,.03);color:#e2e8f0;box-shadow:inset 0 0 0 1px rgba(59,111,160,.33)">309</span>
      </div>
    </div>
  </div>
  <div class="col g8" style="padding:10px 24px;border-top:1px solid rgba(255,255,255,.1);background:rgba(17,25,35,.95)">
    <div class="row g12"><div class="grow" style="height:6px;border-radius:999px;background:rgba(255,255,255,.1)" data-pin="D" data-at="c"><div style="width:75%;height:100%;background:#3b6fa0;border-radius:999px"></div></div><span class="t12 mut">12/16 Zimmer</span></div>
    <div class="row between"><span class="t12 mut">4 Zimmer · 1 Public offen</span><div class="row g8"><span class="btn out">Abbrechen</span><span class="btn" data-pin="E" data-at="t">Zimmerzuweisung speichern</span></div></div>
  </div>
</div>
---
A: Die gewählte Person, mit ihrer Farbe und der Zahl ihrer Zimmer.
B: Ein offenes Zimmer.
C: Ein Zimmer in der Farbe der gewählten Person.
D: So viele Zimmer sind schon verteilt.
E: Speichert den Plan (nächstes Kapitel).
```

> **Wichtig:** Öffnest du die Zimmerzuweisung später am Tag noch einmal, sind alle schmutzigen Zimmer wieder offen. Was du dann nicht neu verteilst, verschwindet nach dem Speichern von den Handys. Für kleine Änderungen nimm das Board.

## Den Plan speichern

1. **Speichern.** Klicke unten rechts auf «Zimmerzuweisung speichern».
2. **Warnung lesen.** Ist noch etwas offen, erscheint „Nicht alles ist zugewiesen“ mit der Anzahl (A).
3. **Entscheiden.** «Abbrechen» bringt dich zurück zur Zuteilung. «Trotzdem speichern» (C) kannst du erst nach fünf Sekunden anklicken (B).

```screen
title: Die Warnung, wenn noch Zimmer offen sind
device: bare
width: 820
height: 260
---
<div class="row center" style="height:260px;background:#06090d">
  <div style="width:448px;text-align:left;border-radius:12px;border:1px solid rgba(251,191,36,.4);background:#1a2332;padding:20px;box-shadow:0 8px 32px rgba(0,0,0,.35)">
    <div class="t16 b" style="color:#fef3c7">Nicht alles ist zugewiesen</div>
    <div class="col g8 mt12 t14" style="color:#e2e8f0;align-items:flex-start"><span data-pin="A" data-at="r">4 Zimmer sind noch nicht zugewiesen</span><span>1 Public-Bereich ist noch nicht zugewiesen</span></div>
    <div class="t12 mut mt12"><span data-pin="B" data-at="r">Bestätigung in 3s möglich…</span></div>
    <div class="row end g8 mt16"><span class="btn out">Abbrechen</span><span data-pin="C" data-at="b"><span class="btn off">Trotzdem speichern</span></span></div>
  </div>
</div>
---
A: Was noch niemand hat.
B: Der Countdown läuft fünf Sekunden.
C: Speichert auch mit offenen Zimmern.
```

> **Ergebnis:** Oben auf dem Board steht „Saved“ mit Datum und Uhrzeit. Die Reinigungskräfte sehen ihre Zimmer jetzt auf dem Handy (siehe ZIM-03).

Was offen bleibt, steht danach auf dem Board in «Unassigned». Hast du am Board etwas verschoben, ohne die Zimmerzuweisung zu benutzen, klicke oben auf «Save for today».

## Was die Karten zeigen

Jedes Zimmer ist eine Karte. Die Farbe sagt, welche Reinigung ansteht.

```screen
title: Die Kartenarten auf dem Board
device: bare
width: 900
height: 330
---
<div style="display:grid;grid-template-columns:repeat(3,236px);column-gap:48px;row-gap:16px;align-items:start;padding:16px 48px 16px 48px;background:#121a26;height:330px">
  <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center" data-pin="A" data-at="l">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">107</span><span class="bdg l s-dirty">Schmutzig</span></div>
    <div class="row g6"><span class="chip red" data-pin="B" data-at="r">1 T. überfällig</span></div>
    <span class="lk">Details öffnen</span>
  </div></div></div>
  <div class="bc dep"><div class="row top g8"><span class="grip" style="align-self:center;color:#fecaca">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">210</span><span class="bdg oncolor">Schmutzig</span></div>
    <div class="row g6"><span class="chip dark">Abreise</span><span class="chip amber" data-pin="C" data-at="r">Gast im Zimmer</span></div>
    <span class="t12 m">Keller Anna · Gast noch im Zimmer</span>
    <span class="lk">Details öffnen</span>
  </div></div></div>
  <div class="bc dep"><div class="row top g8"><span class="grip" style="align-self:center;color:#fecaca">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">102</span><span class="bdg oncolor">Schmutzig</span></div>
    <div class="row g6"><span class="chip dark">Abreise</span><span class="chip green" style="color:#022c22" data-pin="D" data-at="r">Ausgecheckt</span></div>
    <span class="t12 m">Huber Marc · Ausgecheckt</span>
    <span class="lk">Details öffnen</span>
  </div></div></div>
  <div class="bc rest"><div class="row top g8"><span class="grip" style="align-self:center;color:rgba(69,26,3,.55)">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">203</span><span class="bdg l s-dirty">Schmutzig</span></div>
    <div class="row g6"><span class="chip" style="background:rgba(69,26,3,.15);color:#451a03">Restant</span></div>
    <span class="t12 m" style="color:#5b4a1c">Brunner Peter</span>
    <span class="lk">Details öffnen</span>
  </div></div></div>
  <div class="bc ausf"><div class="row top g8"><span class="grip" style="align-self:center;color:#fed7aa">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">318</span><span class="bdg oncolor">Schmutzig</span></div>
    <div class="row g6"><span class="chip dark">Ausführlich</span></div>
    <span class="t12 m">Weber Lisa</span>
    <span class="lk" style="color:#ffedd5">Details öffnen</span>
  </div></div></div>
  <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
    <div class="row between top"><div class="col g2" style="align-items:flex-start"><span class="t14 b">Korridor West</span><span class="t11" style="color:#99d5cf">Floor 3</span><span class="chip dark" style="margin-top:4px">Public</span></div><span class="t12 m" style="color:#ccfbf1;padding:8px" data-pin="E" data-at="l">Done</span></div>
    <div class="inp sel sm mt8" style="min-height:36px;font-size:12px;background:rgba(4,47,46,.45);border-color:rgba(4,47,46,.6);color:#f0fdfa">Cleaner · Ana Pereira</div>
  </div>
</div>
---
A: Hier fasst du die Karte zum Ziehen an.
B: So viele Tage wurde das Zimmer schon verschoben.
C: Der Gast reist heute ab, ist aber noch im Zimmer. Zuerst anklopfen.
D: Der Gast ist weg. Das Zimmer kann sofort gereinigt werden.
E: Meldet den öffentlichen Bereich erledigt.
```

| Farbe | Bedeutung |
| --- | --- |
| {weiss} Weiss | Schmutziges Zimmer ohne Abreise und ohne bleibenden Gast. |
| {#6B2424} Dunkelrot | Abreise: Der Gast reist heute ab. |
| {#C9B56A} Khaki | Restant: Der Gast bleibt. |
| {#B45309} Orange | Ausführlicher Restant: Der Gast wohnt seit mindestens 5 Nächten hier. |
| {#0D5C63} Petrol | Öffentlicher Bereich, der heute fällig ist. |

Ein Klick auf eine Karte öffnet rechts das Zimmerfenster. Dort änderst du den Status, schreibst Notizen oder meldest das Zimmer ausser Betrieb (siehe ZIM-08).

## Zimmer am Board verschieben

Am Board änderst du den Plan jederzeit. Ist der Tag gespeichert, sehen die Reinigungskräfte die Änderung sofort auf dem Handy.

1. **Karte anfassen.** Drücke die Maustaste auf einer Karte und halte sie gedrückt.
2. **Ziehen.** Zieh die Karte auf eine andere Spalte. Die Zielspalte bekommt einen blauen Rahmen.
3. **Loslassen.** Lass die Maustaste los. Die Karte steht jetzt in der neuen Spalte.

| Ziel | Was passiert |
| --- | --- |
| Spalte einer Person | Das Zimmer gehört jetzt dieser Person. |
| «Unassigned» | Das Zimmer gehört niemandem mehr. |
| «Tomorrow» | Das Zimmer wird heute nicht gereinigt (nächstes Kapitel). |

Einen öffentlichen Bereich gibst du jemand anderem, indem du auf seiner Karte unten eine andere Person wählst.

> **Hinweis:** Auf den Handys erscheinen nur schmutzige Zimmer. Muss ein sauberes Zimmer noch einmal gereinigt werden, setze es zuerst im Zimmerfenster auf «Schmutzig».

### Mit der rechten Maustaste

Liegt die Spalte der Person weit rechts, geht es mit der rechten Maustaste schneller.

1. **Menü öffnen.** Klicke mit der rechten Maustaste auf die Karte. Das Menü nennt die Zimmernummer (A).
2. **Person wählen.** Klicke auf einen Namen (B). Das Zimmer gehört jetzt dieser Person.
3. **Oder auf morgen.** Klicke auf «Leave for tomorrow» (C). Das Zimmer steht dann in «Tomorrow» (D).

```screen
title: Das Menü der rechten Maustaste bei Zimmer 302
device: bare
width: 980
height: 330
---
<div style="position:relative;height:330px;background:radial-gradient(ellipse at top, rgba(59,111,160,.14), transparent 60%), #121a26;padding:16px">
  <div class="bcols" style="gap:16px">
    <div class="bcol" style="min-height:0">
      <div class="bcol-h"><span class="av lg">LM</span><div><div class="bcol-n">Cleaner · Luca Moser</div><div class="bcol-m">1 room</div></div></div>
      <div class="bcol-b">
        <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
          <div class="row between top"><span class="no">302</span><span class="bdg l s-dirty">Schmutzig</span></div>
          <span class="lk">Details öffnen</span>
        </div></div></div>
      </div>
    </div>
    <div class="bcol" style="min-height:0">
      <div class="bcol-h"><span class="av lg">SK</span><div style="min-width:0"><div class="bcol-n nowrap" style="overflow:hidden;text-overflow:ellipsis">Housekeeping Supervisor · Sara Keller</div><div class="bcol-m">0 rooms</div></div></div>
      <div style="padding:12px"><div class="empty" style="padding:24px 16px;font-size:14px">Drop rooms here</div></div>
    </div>
    <div style="min-width:0">
      <div class="bcol" style="min-height:0;border-color:rgba(120,53,15,.4)">
        <div class="bcol-h plain" style="background:rgba(69,26,3,.3);border-bottom-color:rgba(245,158,11,.2);padding-right:48px" data-pin="D" data-at="in"><span class="t12 b" style="text-transform:uppercase;letter-spacing:.14em;color:rgba(253,230,138,.9)">Tomorrow</span><span class="bcol-m">Leave for next day · not in today's assignment</span></div>
        <div class="bcol-b">
          <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
            <div class="row between top"><span class="no">220</span><span class="bdg l s-dirty">Schmutzig</span></div>
            <div class="row g6"><span class="chip red">1 T. überfällig</span></div>
            <span class="lk">Details öffnen</span>
          </div></div></div>
        </div>
      </div>
    </div>
  </div>
  <div style="position:absolute;left:196px;top:104px;width:236px;border-radius:12px;border:1px solid #2d3a4f;background:#1a2332;box-shadow:0 16px 40px rgba(0,0,0,.55);z-index:5">
    <div style="padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.1)"><span class="t10 b mut" style="text-transform:uppercase;letter-spacing:.04em" data-pin="A" data-at="r">Assign room 302</span></div>
    <div class="col g0" style="padding:4px 0">
      <span class="t14" style="padding:8px 12px;color:#f1f5f9">Cleaner · Ana Pereira</span>
      <span class="t14" style="padding:8px 12px;color:#f1f5f9;background:rgba(59,111,160,.25)" data-pin="B" data-at="in">Cleaner · Bruno Costa</span>
      <span class="t14" style="padding:8px 12px;color:#f1f5f9">Cleaner · Luca Moser</span>
    </div>
    <div style="border-top:1px solid rgba(255,255,255,.1);padding:4px 0"><span class="t14" style="display:block;padding:8px 12px;color:#fde68a" data-pin="C" data-at="in">Leave for tomorrow</span></div>
  </div>
</div>
---
A: Das Menü nennt die Zimmernummer.
B: Gibt das Zimmer dieser Person.
C: Schiebt das Zimmer auf morgen.
D: Die Spalte «Tomorrow», ganz rechts auf dem Board.
```

Das Menü zeigt alle Reinigungskräfte und Housekeeping-Supervisoren, nicht nur die Crew von heute.

## Zimmer auf morgen verschieben

Reicht die Zeit heute nicht für ein Zimmer, schiebst du es auf morgen.

1. **Verschieben.** Zieh die Karte in die Spalte «Tomorrow», oder wähle mit der rechten Maustaste «Leave for tomorrow».
2. **Prüfen.** Das Zimmer steht in «Tomorrow». Vom Handy der Reinigungskraft ist es verschwunden.

Am nächsten Tag ist das Zimmer von selbst wieder im Plan, mit einem roten Etikett wie „1 T. überfällig“. Auch auf dem Handy steht, wie lange es schon wartet. Sobald das Zimmer sauber ist, beginnt die Zählung von vorn.

> **Beispiel:** Zimmer 220 bleibt am Montag liegen. Am Dienstag steht es in «Unassigned» mit „1 T. überfällig“. Schiebst du es noch einmal, steht am Mittwoch „2 T. überfällig“.

Willst du das Zimmer doch heute reinigen lassen, zieh es aus «Tomorrow» zu einer Person.

## Den Tag neu beginnen

Ist die Planung völlig durcheinander, setzt «Restart day» den heutigen Tag zurück. Danach planst du mit «Zimmerzuweisung» neu.

1. **Knopf drücken.** Klicke oben rechts auf «Restart day».
2. **Bestätigen.** Der Browser fragt auf Englisch „Restart today?“. Klicke auf «OK».
3. **Meldung prüfen.** Unten erscheint „Day restarted …“.

«Restart day» löscht für heute alle Zuteilungen, die Crew und die Zimmer in «Tomorrow». Den Status der Zimmer ändert es nicht.

> **Wichtig:** Bis du neu speicherst, sehen die Reinigungskräfte keine Zimmer. Was heute schon an Restants und öffentlichen Bereichen erledigt war, gilt danach wieder als offen.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Auf den Handys steht „Derzeit keine schmutzigen Zimmer zugewiesen.“ | Der Plan ist nicht gespeichert. Klicke oben auf dem Board auf «Save for today». |
| «Zimmerzuweisung starten» bleibt grau. | Hake unter «Wer arbeitet heute» mindestens eine Person an. |
| Oben im Fenster steht ein gelber Kasten „No shifts found …“. | Für heute fehlt der Schichtplan. Hake die Crew von Hand an. |
| Ein Zimmer fehlt in «Unassigned». | Stell die Filter «Floor» und «Status» auf «All» und «All (cleaning)». Schau auch in «Tomorrow» nach. |
| Beim Speichern erscheint eine rote Meldung. | Nichts ist verloren. Versuche es noch einmal. Klappt es nicht, gib dem Admin Bescheid. |

## Häufige Fragen

### Die Reinigungskräfte sehen keine Zimmer. Was ist los?

Fast immer ist der Plan nicht gespeichert. Steht oben auf dem Board «Ungespeicherte Zimmerzuweisung», klicke auf «Save for today». Sonst lass die Person die App neu laden.

### Bekommen die Reinigungskräfte eine Mitteilung, wenn ich etwas verschiebe?

Nein. Ihre Liste aktualisiert sich, wenn sie die App neu öffnen oder neu laden. Sag Änderungen deshalb kurz im Team-Chat (siehe GRU-03).

### Warum fehlt eine Person in der Liste?

Zur Auswahl stehen nur aktive Reinigungskräfte und Housekeeping-Supervisoren. Fehlt jemand, gib dem Admin Bescheid.

### Was ist der Unterschied zwischen Restant und ausführlichem Restant?

Bei einem Restant bleibt der Gast. Wohnt er schon seit mindestens 5 Nächten hier, ist es ein ausführlicher Restant mit dem Etikett «Ausführlich». Dort gibt es meist mehr zu tun, deshalb steht er in den Listen zuerst.
