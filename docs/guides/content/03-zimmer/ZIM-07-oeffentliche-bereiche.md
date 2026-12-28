---
code: ZIM-07
title: Öffentliche Bereiche
subtitle: Korridore, Glasflächen, Lifte und Personalräume werden in einem festen Rhythmus gereinigt. Die fälligen Bereiche kommen jeden Tag von selbst in die Zimmerzuweisung.
topic: zimmer
audience: Housekeeping-Leitung, Reinigung
where: Linke Leiste › «Vorgaben» › «Öffentliche Bereiche» · Handy › «Zimmer»
device: Computer, Handy
version: 1.0
updated: 2026-12-29
keywords: Öffentliche Bereiche, Public areas, Public, Public-Reinigung, Korridor, Gang, corridor, Glas, glass, Lift, Aufzug, elevator, Personalraum, staff, custom, Rhythmus, Intervall, Every day, Every 2 days, Every 3 days, Every week, fällig, due today, Sync from floor plans, Grundriss, Add public area, Deactivate, Activate, Delete, inactive, Erledigt, Done, Completed, Reassign, Zimmerzuweisung, Board
related: ZIM-02, ZIM-03, ADM-03
---

Neben den Zimmern gibt es im Hotel Orte, die regelmässig gereinigt werden müssen: Korridore, Glasflächen, Lifte und Personalräume. In PrizeBern heissen sie öffentliche Bereiche. Jeder Bereich hat einen Rhythmus. Ist er fällig, steht er in der Zimmerzuweisung und auf dem Handy der Reinigungskraft, die ihn bekommt.

## In Kürze

- Die Housekeeping-Leitung legt die Bereiche einmal an und bestimmt, wie oft sie dran sind.
- Fällige Bereiche verteilst du jeden Morgen mit den Zimmern.
- Die Reinigungskraft tippt nach der Reinigung auf «Erledigt». Dann zählt der Rhythmus neu.

## Bevor du startest

Die Seite «Öffentliche Bereiche» ist auf Englisch. Ihr Titel lautet «Public areas», die Knöpfe heissen zum Beispiel «Add» und «Delete». Auf dem Handy der Reinigung ist alles auf Deutsch.

## Wann ein Bereich fällig ist

Jeder Bereich hat einen Rhythmus: «Every day» (jeden Tag), «Every 2 days», «Every 3 days» oder «Every week». Ein Bereich ist fällig, wenn er noch nie erledigt wurde oder wenn seit dem letzten «Erledigt» so viele Tage vergangen sind.

> **Beispiel:** Der Korridor 3.1 ist alle 2 Tage dran. Wird er am Montag erledigt, ist er am Mittwoch wieder fällig. Bleibt er am Mittwoch liegen, steht er am Donnerstag wieder in der Liste.

Hinter jedem Bereich steht seine Art: corridor (Korridor), glass (Glasfläche), elevator (Lift), staff (Personalraum) oder custom (ein anderer Bereich).

## Bereiche anlegen und den Rhythmus festlegen

1. **Seite öffnen.** Klicke am Computer in der linken Leiste unten auf «Vorgaben» und dann auf «Öffentliche Bereiche».
2. **Bereiche aus dem Grundriss holen.** Klicke auf «Sync from floor plans» (A). Jeder Korridor, jede Glasfläche, jeder Lift und jeder Personalraum aus dem Grundriss wird ein Bereich.
3. **Eigenen Bereich anlegen.** Gib unter «Add public area» Name, Art, Etage und Rhythmus ein und klicke auf «Add» (B).
4. **Rhythmus ändern.** Wähle beim Bereich einen anderen Rhythmus (C). Er gilt sofort.

```screen
title: Die Seite der öffentlichen Bereiche mit drei Bereichen
url: /s/public-areas
width: 1240
height: 580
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
    <div class="ra"><i data-i="AreaIconGuests"></i>Team</div>
    <div class="rail-foot"><div class="ra on"><i data-i="AreaIconSetup"></i>Vorgaben</div></div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Haus heute</div><div class="desk-c"><div><b>14</b><span>Schmutzig</span></div><div><b>2</b><span>In Arbeit</span></div><div class="warn"><b>5</b><span>Kontrolle</span></div></div><div class="bar"><i style="width:58%"></i></div><div class="desk-cap">31 von 53 Zimmern fertig</div></div>
    <div class="pa-t">Vorgaben</div><div class="pa-s">Checklisten und Reinigungsintervalle</div>
    <div class="pl"><div class="pi">Zimmer-Checklisten</div><div class="pi on">Öffentliche Bereiche</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Public areas</div><div class="hd-s" style="max-width:560px">Set how often corridors, glass, elevators, and staff areas must be cleaned. Due items are included in today's room assignment.</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd col" style="gap:16px;max-width:820px;width:100%;margin:0 auto;padding:22px 24px">
      <div class="row g12"><span class="btn out" data-pin="A" data-at="r">Sync from floor plans</span></div>
      <div class="card" style="padding:18px 20px">
        <div class="b white t14">Add public area</div>
        <div class="row g8 mt12" style="padding-right:50px" data-pin="B" data-at="in">
          <div class="inp ph grow" style="min-height:44px">Name</div>
          <div class="inp sel" style="min-height:44px;width:120px">corridor</div>
          <div class="inp ph" style="min-height:44px;width:80px">Floor</div>
          <div class="inp sel" style="min-height:44px;width:130px">Every day</div>
          <span class="btn off" style="min-height:44px">Add</span>
        </div>
      </div>
      <div class="card row g12" style="padding:12px 16px"><div class="grow"><div class="b white">Korridor 3.1</div><div class="t12 mut">corridor · Floor 3 · <span data-pin="D" data-at="r" style="display:inline-block;padding-right:6px">due today</span></div></div><div class="inp sel" style="min-height:40px;width:140px" data-pin="C" data-at="l">Every 2 days</div><span class="btn ghost sm">Deactivate</span><span class="btn ghost sm">Delete</span></div>
      <div class="card row g12" style="padding:12px 16px"><div class="grow"><div class="b white">Lift Ost</div><div class="t12 mut">elevator · due today</div></div><div class="inp sel" style="min-height:40px;width:140px">Every day</div><span class="btn ghost sm">Deactivate</span><span class="btn ghost sm">Delete</span></div>
      <div class="card row g12" style="padding:12px 16px"><div class="grow"><div class="b white">Personalraum</div><div class="t12 mut">staff · Floor -1 · inactive</div></div><div class="inp sel" style="min-height:40px;width:140px">Every 3 days</div><div class="row g8" data-pin="E" data-at="r"><span class="btn ghost sm">Activate</span><span class="btn ghost sm">Delete</span></div></div>
    </div>
  </main>
</div>
---
A: Holt die Bereiche aus dem Grundriss. Vorhandene bleiben, wie sie sind.
B: Legt einen eigenen Bereich an.
C: Wie oft der Bereich gereinigt wird.
D: Der Bereich ist heute fällig.
E: Pausiert einen Bereich oder holt ihn zurück. «Delete» löscht ihn.
```

Neue Bereiche aus dem Grundriss sind zuerst jeden Tag dran. Prüfe danach ihren Rhythmus. Mit «Deactivate» pausierst du einen Bereich: Dahinter steht „inactive“, und er kommt nicht mehr in die Zimmerzuweisung, bis du auf «Activate» klickst.

> **Wichtig:** «Delete» löscht den Bereich sofort und ohne Rückfrage, mit seinem Rhythmus. Willst du ihn nur eine Zeit lang nicht reinigen lassen, nimm «Deactivate».

## Fällige Bereiche verteilen

Die fälligen Bereiche verteilst du am Morgen zusammen mit den Zimmern im Fenster «Zimmerzuweisung». Wie das Fenster funktioniert, steht in der Anleitung ZIM-02.

- **Wer bekommt sie.** Im ersten Schritt wählst du unter «Public-Reinigung», wer die öffentlichen Bereiche bekommt. Mit «Spätschicht verwenden» übernimmst du die Leute der Spätschicht.
- **Einzeln zuteilen.** Im zweiten Schritt stehen die Bereiche unter «Public-Reinigung». Wähle oben eine Person und klicke auf den Bereich, wie bei einem Zimmer.
- **Auf dem Board.** Nach dem Speichern steht jeder Bereich unten in der Spalte der Person unter «Public areas». Nicht verteilte stehen unter «Public (unassigned)».

```screen
title: Öffentliche Bereiche unten in einer Spalte auf dem Board
url: /s/board
width: 820
height: 300
---
<div style="padding:26px 30px;height:100%;display:flex;gap:24px;align-items:flex-start">
  <div class="bcol" style="min-height:0;width:360px;overflow:visible">
    <div class="bcol-h"><span class="av lg">NG</span><div><div class="bcol-n">Cleaner · Nina Graf</div><div class="bcol-m">4 rooms</div></div></div>
    <div class="col g8" style="padding:10px 12px 12px;background:rgba(0,0,0,.2)">
      <span class="t10 b up mut" style="align-self:flex-start;padding-right:8px" data-pin="A" data-at="r">Public areas</span>
      <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
        <div class="row between top"><div class="col g2" style="align-items:flex-start"><span class="t14 b">Korridor 3.1</span><span class="t11" style="color:#99d5cf">Floor 3</span><span class="chip dark" style="margin-top:4px">Public</span></div><span class="t12 m" style="color:#ccfbf1;padding:8px" data-pin="B" data-at="l">Done</span></div>
        <div class="inp sel sm mt8" style="width:230px;min-height:36px;font-size:12px;background:rgba(4,47,46,.45);border-color:rgba(4,47,46,.6);color:#f0fdfa" data-pin="C" data-at="r">Cleaner · Nina Graf</div>
      </div>
    </div>
  </div>
  <div class="bcol" style="min-height:0;width:360px;overflow:visible">
    <div class="bcol-h"><span class="av lg a3">TK</span><div><div class="bcol-n">Cleaner · Tom Keller</div><div class="bcol-m">3 rooms</div></div></div>
    <div class="col g8" style="padding:10px 12px 12px;background:rgba(0,0,0,.2)">
      <span class="t10 b up mut">Public areas</span>
      <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
        <div class="col g2" style="align-items:flex-start"><span class="t14 b">Lift Ost</span><span class="chip dark" style="margin-top:4px">Public</span></div>
        <div class="mt8"><span class="t11" style="display:inline-block;color:#a7f3d0;padding-right:8px" data-pin="D" data-at="r">Completed</span></div>
      </div>
    </div>
  </div>
</div>
---
A: Die Bereiche dieser Person.
B: Meldet den Bereich erledigt.
C: Hier wählst du eine andere Person.
D: Dieser Bereich ist heute schon erledigt.
```

Auf dem Board gibst du einen Bereich jemand anderem, indem du auf seiner Karte unten eine andere Person wählst. Mit «Done» meldest du ihn selbst erledigt. Der Knopf «Public areas» oben auf dem Board öffnet die Seite mit den Bereichen.

## Einen Bereich auf dem Handy abschliessen

Das macht die Reinigungskraft, sobald der Tagesplan gespeichert ist. Die Zimmer auf derselben Seite erklärt die Anleitung ZIM-03.

1. **Bereiche finden.** Öffne auf dem Handy «Zimmer» und scrolle zu «Öffentliche Bereiche» (A).
2. **Reinigen.** Reinige den Bereich wie gewohnt.
3. **Abschliessen.** Tippe beim Bereich auf «Erledigt» (B). Er verschwindet aus deiner Liste.

```screen
title: Zwei öffentliche Bereiche auf der Seite «Zimmer»
device: phone
url: /h
height: 400
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">NG</span><div>Nina Graf<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag de"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="hk-lists">
    <div>
      <div class="hk-h">Öffentliche Bereiche<span class="hk-count">2</span><span data-pin="A" data-at="r" style="top:-8px"></span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoBuildings"></i></span><div><div class="hk-title">Korridor 3.1</div><div class="hk-line">Etage 3</div></div><span class="hk-button is-main" data-pin="B" data-at="l">Erledigt</span></div>
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoBuildings"></i></span><div><div class="hk-title">Lift Ost</div></div><span class="hk-button is-main">Erledigt</span></div>
      </div>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab on"><i data-i="DuoRooms"></i>Zimmer</div><div class="fo-tab"><i data-i="DuoService"></i>Anfragen</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: Die Bereiche, die du heute reinigst.
B: Meldet den Bereich erledigt.
```

> **Wichtig:** Tippe auf «Erledigt» erst, wenn der Bereich wirklich sauber ist. Auf dem Handy kannst du es nicht zurücknehmen, und der Bereich kommt erst nach seinem Rhythmus wieder.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Ein Bereich fehlt in der Zimmerzuweisung. | Er ist heute nicht fällig oder pausiert. Prüfe auf der Seite, ob „due today“ oder „inactive“ dahinter steht. |
| Auf der Seite steht „No public areas yet“. | Klicke auf «Sync from floor plans» oder lege die Bereiche mit «Add» an. |
| Nach dem Sync steht „Created 0“. | Alle Bereiche aus dem Grundriss gibt es schon. Ein neuer Gang muss zuerst im Grundriss eingezeichnet werden (siehe ADM-03). |
| Die Reinigungskraft sieht keine öffentlichen Bereiche. | Prüfe, ob der Tagesplan gespeichert ist und ob ihr der Bereich gehört (siehe ZIM-02). |
| „Could not load public areas.“ | Lade die Seite neu. |

## Häufige Fragen

### Was passiert, wenn ein Bereich heute nicht gereinigt wird?

Er bleibt fällig und steht morgen wieder in der Zimmerzuweisung. Du musst nichts verschieben.

### Ab wann zählt der Rhythmus?

Ab dem Tag, an dem jemand auf «Erledigt» oder «Done» tippt. Wann der Bereich zuletzt fällig war, spielt keine Rolle.

### Kann die Housekeeping-Leitung einen Bereich für jemand anderen abschliessen?

Ja, auf dem Board mit «Done». Die Reinigungskraft selbst sieht und schliesst nur ihre eigenen Bereiche.

### Was ist der Unterschied zwischen «Deactivate» und «Delete»?

«Deactivate» pausiert den Bereich. Er bleibt mit seinem Rhythmus in der Liste und kommt mit «Activate» zurück. «Delete» löscht ihn ganz. Holst du ihn später wieder aus dem Grundriss, ist er neu und jeden Tag dran.
