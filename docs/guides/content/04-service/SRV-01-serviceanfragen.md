---
code: SRV-01
title: Serviceanfragen
subtitle: Ein Gast wünscht Handtücher, ein Kissen oder ein Babybett. Du legst die Anfrage an, die Reinigung bekommt sie aufs Handy und meldet, wenn sie erledigt ist.
topic: service
audience: Rezeption, Reinigung, Housekeeping
where: Linke Leiste › «Service» › «Serviceanfragen»
device: Computer, Handy für die Reinigung
version: 1.0
updated: 2026-12-29
keywords: Serviceanfrage, Anfrage, Gästewunsch, Extra Kissen, Extra Handtücher, Decke, Babybett, Zimmerreinigung, Priorität, Dringend, Eskalieren, Abbrechen, Übernehmen, Als erledigt markieren, Reinigung, Handy, Benachrichtigung
related: GRU-01, ZIM-03, SRV-05
---

Wünscht ein Gast etwas fürs Zimmer, legst du eine Serviceanfrage an. Alle Reinigungskräfte und die Housekeeping-Leitung bekommen sie sofort aufs Handy. In der Liste siehst du, wer sie übernommen hat und ob sie schon erledigt ist.

## In Kürze

- Eine Anfrage braucht nur ein Zimmer, den Wunsch und die Priorität.
- Die Reinigung übernimmt sie auf dem Handy und markiert sie als erledigt.
- Erledigte und abgebrochene Anfragen verschwinden aus deiner Liste.

## So läuft eine Anfrage

- **Du legst sie an.** Zimmer, Wunsch und Priorität, mehr braucht es nicht.
- **Die Reinigung wird benachrichtigt.** Alle Reinigungskräfte und die Housekeeping-Leitung bekommen eine Nachricht aufs Handy, auch wer heute frei hat.
- **Jemand übernimmt.** Ab dann siehst du in der Liste, wer sich kümmert. Übernimmt bei «Dringend» niemand, wird die Housekeeping-Leitung nach fünf Minuten erinnert.
- **Sie wird erledigt.** Die Reinigungskraft markiert sie als erledigt. Du bekommst eine Nachricht, und die Anfrage verschwindet aus deiner Liste.

## Eine Anfrage anlegen

1. **Formular öffnen.** Klicke oben rechts auf «+ Neue Anfrage».
2. **Zimmer wählen.** Tippe die Zimmernummer ein (A). Oder klicke auf die Etage und dann auf das Zimmer.
3. **Wunsch und Priorität wählen.** Klicke unter «Was wird gebraucht?» auf den Wunsch (B). «Dringend» (C) nimmst du nur, wenn es sofort sein muss.
4. **Erstellen.** Schreib bei Bedarf eine Notiz und klicke auf «Anfrage erstellen» (D).

```screen
title: Eine neue Anfrage für Zimmer 208
url: /r/requests
width: 1120
height: 700
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i>Arrival Check</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service<b class="rb">3</b></div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Frühschicht</div><div class="desk-c"><div><b>38</b><span>Anreisen</span></div><div><b>41</b><span>Abreisen</span></div><div><b>112</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Service</div><div class="pa-s">Wünsche und Anliegen der Gäste</div>
    <div class="pl">
      <div class="pi on">Serviceanfragen <span class="cnt blue">3</span></div>
      <div class="pi">Frühstück-Sonderwünsche</div>
      <div class="pi">Leihartikel</div>
      <div class="pi">Fundsachen</div>
      <div class="pi">Beschwerden</div>
    </div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Serviceanfragen</div><div class="hd-s">Gästeanfragen erstellen, verfolgen und verwalten</div></div>
      <span class="btn">+ Neue Anfrage</span>
    </header>
    <div class="bd"><div class="card" style="height:300px"></div></div>
  </main>
  <div class="overlay" style="align-items:flex-start;padding-top:24px">
    <div class="modal" style="width:500px">
      <div class="mh"><div class="mh-t">Neue Serviceanfrage</div><div class="mh-s">Geht ans Housekeeping und in den Chat</div></div>
      <div class="mb">
        <div class="field"><div class="lbl">Zimmer</div><div class="inp focus" data-pin="A" data-at="in">208</div><div class="floors"><i>Etage</i><span>−1</span><span>0</span><span>1</span><span class="on">2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span></div></div>
        <div class="field"><div class="lbl">Was wird gebraucht?</div><div class="picks free" data-pin="B" data-at="r"><span>Extra Decke</span><span class="on">Extra Kissen</span><span>Extra Handtücher</span><span>Zimmerreinigung</span><span>Sonstiges</span></div></div>
        <div class="field"><div class="lbl">Priorität</div><div class="picks two" data-pin="C" data-at="r"><span class="on">Normal</span><span>Dringend</span></div></div>
        <div class="field"><div class="lbl">Notizen (optional)</div><div class="inp ta">Zwei Kissen, bitte bis 18 Uhr</div></div>
      </div>
      <div class="mf"><span class="btn out">Abbrechen</span><span class="btn" style="flex:1" data-pin="D" data-at="r">Anfrage erstellen</span></div>
    </div>
  </div>
</div>
---
A: Hier tippst du die Zimmernummer ein.
B: Was der Gast wünscht.
C: «Dringend» für alles, was sofort sein muss.
D: Legt die Anfrage an.
```

> **Tipp:** Hinter der Zimmernummer erscheint ein grünes Häkchen, sobald das Zimmer gefunden ist.

Danach erscheint „Anfrage erstellt“, und alle Reinigungskräfte bekommen eine Benachrichtigung. Deine Notiz steht gleich mit drin. PrizeBern übersetzt sie, so liest sie jeder in der eigenen Sprache.

## Anfragen verfolgen

In der Liste stehen alle Anfragen, die noch nicht erledigt sind. Die Zahl neben «Serviceanfragen» in der linken Leiste zählt sie. Ist eine davon dringend, wird die Zahl rot.

```screen
title: Drei offene Anfragen, eine davon dringend
url: /r/requests
width: 1240
height: 440
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i>Arrival Check</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service<b class="rb">3</b></div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Frühschicht</div><div class="desk-c"><div><b>38</b><span>Anreisen</span></div><div><b>41</b><span>Abreisen</span></div><div><b>112</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Service</div><div class="pa-s">Wünsche und Anliegen der Gäste</div>
    <div class="pl">
      <div class="pi on">Serviceanfragen <span class="cnt red">3</span></div>
      <div class="pi">Frühstück-Sonderwünsche</div>
      <div class="pi">Leihartikel</div>
      <div class="pi">Fundsachen</div>
      <div class="pi">Beschwerden</div>
    </div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Serviceanfragen</div><div class="hd-s">Gästeanfragen erstellen, verfolgen und verwalten</div></div>
      <span class="btn">+ Neue Anfrage</span>
    </header>
    <div class="bd">
      <div class="card flush">
        <table class="tbl">
          <thead><tr><th>Zimmer</th><th>Typ</th><th>Priorität</th><th>Status</th><th>Zugewiesen</th><th class="r">Aktionen</th></tr></thead>
          <tbody>
            <tr><td>Zimmer 412</td><td>Extra Handtücher</td><td><span class="bdg urgent dk">Dringend</span></td><td>Übernommen</td><td data-pin="B" data-at="in">Maria L.</td><td class="r"><span class="btn txt" data-pin="D" data-at="l">Abbrechen</span></td></tr>
            <tr><td>Zimmer 208</td><td>Extra Kissen<div style="width:fit-content;margin-top:8px;padding:6px 10px;border-radius:8px;background:rgba(255,255,255,.05);color:#E2E8F0;font-size:12px">Zwei Kissen, bitte bis 18 Uhr</div></td><td><span class="bdg normal dk">Normal</span></td><td data-pin="A" data-at="in">Offen</td><td>—</td><td class="r"><span class="row g8 end"><span class="btn out sm" data-pin="C" data-at="b">Eskalieren</span><span class="btn txt">Abbrechen</span></span></td></tr>
            <tr><td>Zimmer 315</td><td>Zimmerreinigung</td><td><span class="bdg normal dk">Normal</span></td><td>In Bearbeitung</td><td>Ana P.</td><td class="r"><span class="btn txt">Abbrechen</span></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: Wie weit die Anfrage ist.
B: Wer sie übernommen hat.
C: Macht eine normale Anfrage dringend.
D: Bricht die Anfrage ab.
```

| Status | Bedeutung |
| --- | --- |
| Offen | Noch niemand hat die Anfrage übernommen. |
| Übernommen | Eine Reinigungskraft kümmert sich darum. |
| In Bearbeitung | Die Housekeeping-Leitung hat sie als begonnen markiert. |

> **Wichtig:** «Abbrechen» fragt nicht nach. Die Anfrage verschwindet sofort aus der Liste und vom Handy der Reinigung. Wer sie schon übernommen hatte, bekommt eine Nachricht.

## Eine Anfrage auf dem Handy erledigen

Für die Reinigung: Neue Anfragen kommen als Benachrichtigung aufs Handy und stehen unter «Anfragen». Tippst du auf die Benachrichtigung, springt PrizeBern direkt zur Anfrage und umrandet sie kurz.

1. **Anfrage öffnen.** Tippe auf die Benachrichtigung oder unten auf «Anfragen».
2. **Übernehmen.** Tippe bei der Anfrage auf «Übernehmen» (A). Sie steht jetzt unter «Meine aktiven Aufgaben».
3. **Erledigen.** Bring dem Gast, was er wünscht, und tippe dann auf «Als erledigt markieren» (B).

```screen
title: Die Seite «Anfragen» auf dem Handy der Reinigung
device: phone
url: /h/requests
height: 680
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">ML</span><div>Maria Lopez<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag de"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="hk-lists">
    <div><div class="t20 b">Anfragen</div><div class="t14 mut mt4">Offene Arbeit übernehmen oder begonnene erledigen.</div></div>
    <div>
      <div class="hk-h">Offen<span class="hk-count">1</span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoService"></i></span><div><div class="hk-title">Zimmer 208</div><div class="hk-line">Extra Kissen</div></div><span class="hk-button is-main" data-pin="A" data-at="l">Übernehmen</span><div class="hk-note">Zwei Kissen, bitte bis 18 Uhr</div></div>
      </div>
    </div>
    <div>
      <div class="hk-h">Meine aktiven Aufgaben<span class="hk-count">1</span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile is-red"><i data-i="DuoService"></i></span><div><div class="hk-title">Zimmer 412</div><div class="hk-line">Extra Handtücher</div><div class="hk-labels"><span class="hk-label is-red">Dringend</span></div></div><div class="hk-actions"><span class="hk-button is-main" data-pin="B" data-at="in">Als erledigt markieren</span></div></div>
      </div>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab"><i data-i="DuoRooms"></i>Zimmer</div><div class="fo-tab on"><i data-i="DuoService"></i>Anfragen</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: Du übernimmst die Anfrage. Die anderen sehen sie dann nicht mehr als offen.
B: Meldet der Rezeption, dass alles erledigt ist.
```

Übernimmt eine Kollegin die Anfrage vor dir, ist sie für dich nicht mehr offen.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Im Formular steht ein roter Hinweis. | Dort fehlt noch das Zimmer oder der Wunsch. Ergänze es und klicke noch einmal auf «Anfrage erstellen». |
| Unter «Was wird gebraucht?» steht „Keine Anfragetypen“. | Sag einem Admin Bescheid. Er legt die Anfragetypen an. |
| Beim Übernehmen erscheint eine Warnung. | Eine Kollegin war schneller. Lade die Seite neu. |
| Die Reinigung hat keine Benachrichtigung bekommen. | Sag der Person direkt Bescheid. Auf ihrem Handy müssen die Benachrichtigungen erlaubt sein (siehe GRU-01). |
| Die Anfrage hat das falsche Zimmer. | Klicke auf «Abbrechen» und lege sie neu an. |

## Häufige Fragen

### Kann ich eine Anfrage nachträglich ändern?

Nur die Priorität, mit «Eskalieren». Für alles andere brichst du sie ab und legst sie neu an.

### Wo sehe ich erledigte Anfragen?

In deiner Liste nicht mehr. Die Housekeeping-Leitung sieht alle Anfragen, auch erledigte, auf ihrer Seite «Anfragen».

### Kann die Rezeption eine Anfrage selbst übernehmen?

Nein. Übernehmen und erledigen können nur die Reinigung und die Housekeeping-Leitung.
