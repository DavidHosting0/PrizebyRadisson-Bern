---
code: SRV-04
title: Beschwerden
subtitle: Beschwert sich ein Gast, hältst du es fest. Die nächste Schicht sieht, was noch offen ist, und die Heatmap zeigt, in welchen Zimmern sich Beschwerden häufen.
topic: service
audience: Rezeption
where: Linke Leiste › «Service» › «Beschwerden»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Beschwerde, Beschwerden, Gästebeschwerde, Reklamation, Gast unzufrieden, Zimmer, Sonstiges, Erledigen, Offen, Erledigt, Heatmap, Grundriss, Häufigkeit
related: SRV-01, SRV-03
---

Beschwert sich ein Gast, erfasst du die Beschwerde hier. Sie bleibt offen, bis jemand sie erledigt, und jede Schicht sieht sie. Die Heatmap färbt die Zimmer im Grundriss danach, wie oft es dort Beschwerden gab.

## In Kürze

- Eine Beschwerde gehört zu einem Zimmer oder zu «Sonstiges».
- Sie bleibt in der Liste, bis jemand auf «Erledigen» klickt.
- Die Zahl neben «Beschwerden» in der linken Leiste zählt die offenen.

## Beschwerde, Anfrage oder Schaden?

| Der Gast … | Du erfasst … |
| --- | --- |
| wünscht etwas fürs Zimmer, zum Beispiel Handtücher. | eine Serviceanfrage (siehe SRV-01). |
| meldet, dass etwas kaputt ist. | eine Schadensmeldung (siehe SRV-03). |
| ist unzufrieden, zum Beispiel wegen Lärm oder Sauberkeit. | eine Beschwerde. |

Ärgert sich ein Gast über etwas Kaputtes, erfasst du beides: die Schadensmeldung für die Technik und die Beschwerde für das Team.

## Eine Beschwerde erfassen

1. **Formular öffnen.** Klicke oben rechts auf «Neue Beschwerde».
2. **Art wählen.** Wähle «Zimmer» oder «Sonstiges» (A). «Sonstiges» ist für alles, was nicht zu einem Zimmer gehört, zum Beispiel das Frühstück.
3. **Zimmer wählen.** Wähle bei «Zimmer» die Zimmernummer (B).
4. **Beschreiben.** Schreib in eigenen Worten, worüber sich der Gast beschwert (C).
5. **Speichern.** Klicke auf «Speichern» (D). Die Beschwerde steht jetzt in der Liste.

```screen
title: Eine neue Beschwerde für Zimmer 412
url: /r/beschwerden
width: 1180
height: 620
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i>Arrival Check</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Spätschicht</div><div class="desk-c"><div><b>38</b><span>Anreisen</span></div><div><b>41</b><span>Abreisen</span></div><div><b>112</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Service</div><div class="pa-s">Wünsche und Anliegen der Gäste</div>
    <div class="pl">
      <div class="pi">Serviceanfragen</div>
      <div class="pi">Frühstück-Sonderwünsche</div>
      <div class="pi">Leihartikel</div>
      <div class="pi">Fundsachen</div>
      <div class="pi on">Beschwerden <span class="cnt blue">1</span></div>
    </div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Beschwerden</div><div class="hd-s">Gästebeschwerden erfassen und Häufigkeit im Grundriss sehen.</div></div>
      <span class="btn">Abbrechen</span>
    </header>
    <div class="bd">
      <div class="row g8"><span class="btn sm">Liste</span><span class="btn out mut sm">Heatmap</span></div>
      <div class="card mt16" style="padding:20px">
        <div class="row g8" data-pin="A" data-at="r" style="width:max-content"><span class="btn sm">Zimmer</span><span class="btn out mut sm">Sonstiges</span></div>
        <div class="field mt16"><div class="lbl">Zimmer</div><div class="inp sel" data-pin="B" data-at="in">412</div></div>
        <div class="field mt16"><div class="lbl">Beschreibung</div><div class="inp ta" data-pin="C" data-at="in">Gast beschwert sich über Lärm aus dem Nachbarzimmer in der Nacht. Möchte ein ruhigeres Zimmer.</div></div>
        <div class="row mt16"><span class="btn" data-pin="D" data-at="r">Speichern</span></div>
      </div>
    </div>
  </main>
</div>
---
A: Gehört die Beschwerde zu einem Zimmer oder nicht?
B: Das Zimmer des Gastes.
C: Worüber sich der Gast beschwert.
D: Speichert die Beschwerde.
```

> **Tipp:** Schreib auch auf, was du dem Gast schon angeboten hast. So muss die nächste Schicht nicht nachfragen.

## Beschwerden erledigen

1. **Offene ansehen.** Unter «Liste» siehst du zuerst nur die offenen Beschwerden. Mit (A) zeigst du auch erledigte.
2. **Erledigen.** Ist das Anliegen geklärt, klicke auf «Erledigen» (B). Das geht ohne Rückfrage und lässt sich nicht rückgängig machen.

```screen
title: Zwei offene Beschwerden
url: /r/beschwerden
width: 1040
height: 445
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
  </nav>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Beschwerden</div><div class="hd-s">Gästebeschwerden erfassen und Häufigkeit im Grundriss sehen.</div></div>
      <span class="btn">Neue Beschwerde</span>
    </header>
    <div class="bd">
      <div class="row g8"><span class="btn sm">Liste</span><span class="btn out mut sm">Heatmap</span></div>
      <div class="row g4 mt16" data-pin="A" data-at="r" style="width:max-content"><span class="t12 b" style="padding:6px 12px;border-radius:8px;background:rgba(255,255,255,.1)">Offen</span><span class="t12 mut" style="padding:6px 12px">Erledigt</span><span class="t12 mut" style="padding:6px 12px">Alle</span></div>
      <div class="card mt12" style="padding:18px">
        <div class="row between top"><div><div class="t14 b">Zimmer 412 · Offen</div><div class="t12 mut mt4">Sara Keller · 13.12.2026, 21:40</div></div><span class="btn out sm" data-pin="B" data-at="l">Erledigen</span></div>
        <div class="t14 mt12">Gast beschwert sich über Lärm aus dem Nachbarzimmer in der Nacht. Möchte ein ruhigeres Zimmer.</div>
      </div>
      <div class="card mt12" style="padding:18px">
        <div class="row between top"><div><div class="t14 b">Sonstiges · Offen</div><div class="t12 mut mt4">Sara Keller · 13.12.2026, 08:15</div></div><span class="btn out sm">Erledigen</span></div>
        <div class="t14 mt12">Frühstück: Kein laktosefreier Joghurt mehr ab 9 Uhr.</div>
      </div>
    </div>
  </main>
</div>
---
A: Zeigt offene, erledigte oder alle Beschwerden.
B: Schliesst die Beschwerde ab.
```

## Die Heatmap lesen

Unter «Heatmap» (A) zeigt jedes Zimmer, wie viele Beschwerden es dort gab. Je dunkler, desto mehr.

```screen
title: Die Heatmap auf einer Etage
url: /r/beschwerden
width: 1040
height: 405
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
  </nav>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Beschwerden</div><div class="hd-s">Gästebeschwerden erfassen und Häufigkeit im Grundriss sehen.</div></div>
      <span class="btn">Neue Beschwerde</span>
    </header>
    <div class="bd">
      <div class="row g8"><span class="btn out mut sm">Liste</span><span class="btn sm" data-pin="A" data-at="r">Heatmap</span></div>
      <div class="card mt16" style="padding:16px">
        <div class="row g4" style="padding:4px;border:1px solid var(--bd);border-radius:12px;width:max-content"><span class="t14 mut" style="padding:8px 14px">Alle Etagen</span><span class="t14 mut" style="padding:8px 14px">Floor 3</span><span class="t14 b" style="padding:8px 14px;border-radius:8px;background:var(--act);color:#fff">Floor 4</span><span class="t14 mut" style="padding:8px 14px">Floor 5</span></div>
        <div class="row g8 mt16">
          <div style="width:70px;padding:8px 0;border-radius:12px;text-align:center;background:linear-gradient(#f1f5f9,#e2e8f0);color:#334155"><div class="t14 b">401</div><div class="t12">0</div></div>
          <div style="width:70px;padding:8px 0;border-radius:12px;text-align:center;background:linear-gradient(#fcd34d,#fbbf24);color:#1e293b"><div class="t14 b">402</div><div class="t12">1</div></div>
          <div style="width:70px;padding:8px 0;border-radius:12px;text-align:center;background:linear-gradient(#f1f5f9,#e2e8f0);color:#334155"><div class="t14 b">403</div><div class="t12">0</div></div>
          <div style="width:70px;padding:8px 0;border-radius:12px;text-align:center;background:linear-gradient(#f97316,#ea580c);color:#fff"><div class="t14 b">404</div><div class="t12">2</div></div>
          <div style="width:70px;padding:8px 0;border-radius:12px;text-align:center;background:linear-gradient(#f1f5f9,#e2e8f0);color:#334155"><div class="t14 b">405</div><div class="t12">0</div></div>
          <div style="width:70px;padding:8px 0;border-radius:12px;text-align:center;background:linear-gradient(#f1f5f9,#e2e8f0);color:#334155"><div class="t14 b">410</div><div class="t12">0</div></div>
          <div data-pin="B" data-at="b" style="width:70px;padding:8px 0;border-radius:12px;text-align:center;background:linear-gradient(#991b1b,#450a0a);color:#fff"><div class="t14 b">412</div><div class="t12">5</div></div>
          <div style="width:70px;padding:8px 0;border-radius:12px;text-align:center;background:linear-gradient(#f1f5f9,#e2e8f0);color:#334155"><div class="t14 b">414</div><div class="t12">0</div></div>
        </div>
      </div>
      <div class="row g16 mt16 t12 mut" style="padding:10px 16px;border:1px solid var(--bd);border-radius:12px;width:max-content" data-pin="C" data-at="r">
        <span class="b" style="color:#fff">Beschwerden</span>
        <span class="row g8"><i style="width:28px;height:14px;border-radius:4px;background:#e2e8f0"></i>0</span>
        <span class="row g8"><i style="width:28px;height:14px;border-radius:4px;background:#fbbf24"></i>1</span>
        <span class="row g8"><i style="width:28px;height:14px;border-radius:4px;background:#ea580c"></i>2</span>
        <span class="row g8"><i style="width:28px;height:14px;border-radius:4px;background:#b91c1c"></i>3–4</span>
        <span class="row g8"><i style="width:28px;height:14px;border-radius:4px;background:#7f1d1d"></i>5+</span>
      </div>
    </div>
  </main>
</div>
---
A: Wechselt zwischen Liste und Grundriss.
B: In Zimmer 412 gab es schon fünf Beschwerden.
C: Welche Farbe für wie viele Beschwerden steht.
```

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| «Speichern» tut nichts oder zeigt einen Hinweis. | Wähle ein Zimmer oder stell auf «Sonstiges» um. Füll die «Beschreibung» aus. |
| Der Knopf «Neue Beschwerde» fehlt. | Sag einem Admin Bescheid. |
| Eine Beschwerde wurde zu früh erledigt. | Erfasse sie neu und schreib dazu, dass sie noch offen ist. |

## Häufige Fragen

### Kann ich eine Beschwerde nachträglich ändern?

Nein. Fehlt etwas Wichtiges, erfasse eine neue Beschwerde und verweise auf die alte.

### Zeigt die Heatmap nur offene Beschwerden?

Nein. Sie zählt alle Beschwerden eines Zimmers, auch erledigte. Beschwerden unter «Sonstiges» zählt sie nicht.

### Ein Zimmer ist dunkelrot. Was nun?

Schau in der Liste unter «Alle» nach, worum es ging. Wiederholt sich dasselbe Problem, gib es an die Housekeeping-Leitung oder die Technik weiter.

### Erfährt der Gast etwas von der Beschwerde?

Nein. Beschwerden sieht nur das Team. Mit dem Gast sprichst du selbst.
