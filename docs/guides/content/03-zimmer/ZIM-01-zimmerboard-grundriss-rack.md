---
code: ZIM-01
title: Zimmerboard, Grundriss und Rack
subtitle: Hier siehst du auf einen Blick, welches Zimmer schmutzig, sauber oder kontrolliert ist. Mit einem Klick änderst du den Status.
topic: zimmer
audience: Rezeption, Housekeeping, Technik
where: Linke Leiste › «Zimmer»
device: Computer, Handy
version: 1.0
updated: 2026-12-13
keywords: Zimmerboard, Zimmer, Zimmerstatus, Status ändern, Schmutzig, Sauber, Inspeziert, In Bearbeitung, Außer Betrieb, Grundriss, Etage, Rack, Handy, Mobile view, Belegung, frei, belegt, Technik, Rooms, Occupancy, Dringend, HK, Raster, Tabelle
related: GRU-02, ZIM-02, ZIM-04, ZIM-08, SRV-01
---

Das Zimmerboard zeigt jedes Zimmer als farbige Kachel. Die Farbe sagt dir sofort, ob ein Zimmer schmutzig, sauber oder schon kontrolliert ist. Den gleichen Stand siehst du im Grundriss und unterwegs auf dem Handy im Rack.

## In Kürze

- Die Farben bedeuten überall dasselbe: rot schmutzig, orange sauber, grün kontrolliert.
- Klicke auf ein Zimmer, um Details zu sehen und den Status zu ändern.
- Das Board aktualisiert sich selbst. Du musst die Seite nicht neu laden.

## Das Zimmerboard

Klicke in der linken Leiste auf «Zimmer» und dann auf «Zimmerboard».

```screen
title: Das Zimmerboard, nach Etage gruppiert
url: /r/rooms
width: 1240
height: 640
cover: ja
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra on"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Frühschicht</div><div class="desk-c"><div><b>9</b><span>Anreisen</span></div><div><b>12</b><span>Abreisen</span></div><div><b>58</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Zimmer</div><div class="pa-s">Zustand, Grundriss und Schäden</div>
    <div class="pl"><div class="pi on">Zimmerboard</div><div class="pi">Grundriss</div><div class="pi">Zimmerverwaltung</div><div class="pi">Schadensmeldungen</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Zimmer</div><div class="hd-s">Live-Status und Housekeeping-Zuweisungen</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd" style="padding:20px 24px">
      <div class="row between" style="align-items:flex-end;margin-bottom:20px">
        <div class="row g12" style="align-items:flex-end;padding-right:44px" data-pin="A" data-at="in">
          <div class="field"><span class="flbl">Suchen</span><div class="inp sm ph" style="width:120px">Zimmer #</div></div>
          <div class="field"><span class="flbl">Etage</span><div class="inp sm sel" style="width:100px">Alle</div></div>
          <div class="field"><span class="flbl">Status</span><div class="inp sm sel" style="width:120px">Alle</div></div>
          <div class="field"><span class="flbl">Gruppierung</span><div class="inp sm sel" style="width:130px">Nach Etage</div></div>
        </div>
        <div class="seg sm" data-pin="B" data-at="l"><span class="on">Raster</span><span>Tabelle</span></div>
      </div>
      <div class="sh" style="margin-bottom:12px">Etage 1</div>
      <div class="grid4" style="gap:12px">
        <div class="tile big t-dirty" data-pin="C" data-at="tl"><div class="row between"><span class="no">101</span><span class="bdg oncolor">Schmutzig</span></div><div class="gn" style="font-weight:500">Huber Marc · Ausgecheckt</div><div class="t12" style="opacity:.8">Etage 1</div><div class="t12 mt8" style="opacity:.85">HK: Cleaner · Ana Pereira</div></div>
        <div class="tile big t-clean"><div class="row between"><span class="no">102</span><span class="bdg oncolor">Sauber</span></div><div class="gn" style="font-weight:500">Heute eingecheckt</div><div class="t12" style="opacity:.8">Etage 1</div><div class="t12 mt8" style="opacity:.85">HK: —</div></div>
        <div class="tile big t-insp"><div class="row between"><span class="no">103</span><span class="bdg oncolor">Inspeziert</span></div><div class="gn" style="font-weight:500">&nbsp;</div><div class="t12" style="opacity:.8">Etage 1</div><div class="t12 mt8" style="opacity:.85">HK: —</div></div>
        <div class="tile big t-dirty t-urgent"><div class="row between"><span class="no">104</span><span class="bdg oncolor">Schmutzig</span></div><div class="gn" style="font-weight:500">Keller Anna</div><div class="t12" style="opacity:.8">Etage 1</div><div class="row g8 mt8"><span class="t12" style="opacity:.85">HK: Cleaner · Luca Moser</span><span class="chip red" style="background:#c45c5c;color:#fff" data-pin="E" data-at="r">Dringend</span></div></div>
      </div>
      <div class="grid4" style="gap:12px;margin-top:12px">
        <div class="tile big t-prog"><div class="row between"><span class="no">105</span><span class="bdg" style="font-size:10px">In Bearbeitung</span></div><div class="gn" style="font-weight:500">Restant</div><div class="t12" style="opacity:.8">Etage 1</div><div class="t12 mt8" style="opacity:.85">HK: Cleaner · Ana Pereira</div></div>
        <div class="tile big t-ooo"><div class="row between"><span class="no">106</span><span class="bdg oncolor">Außer Betrieb</span></div><div class="gn">&nbsp;</div><div class="t12" style="opacity:.8">Etage 1</div><div class="t12 mt8" style="opacity:.85">HK: —</div></div>
        <div class="tile big t-clean"><div class="row between"><span class="no">107</span><span class="bdg oncolor">Sauber</span></div><div class="gn">&nbsp;</div><div class="t12" style="opacity:.8">Etage 1</div><div class="t12 mt8" style="opacity:.85" data-pin="D" data-at="r">HK: Cleaner · Bruno Costa</div></div>
      </div>
    </div>
  </main>
</div>
---
A: Sucht ein Zimmer oder filtert nach Etage und Status.
B: Wechselt zwischen Kacheln und Tabelle.
C: Eine Kachel pro Zimmer. Ein Klick öffnet das Zimmer.
D: Wer das Zimmer heute reinigt.
E: Für dieses Zimmer gibt es eine dringende Serviceanfrage.
```

Unter dem Gast steht, was mit dem Zimmer los ist, zum Beispiel „Ausgecheckt“ oder „Heute eingecheckt“. Die Farben bedeuten:

| Farbe | Status | Was es heisst |
| --- | --- | --- |
| {rot} Rot | Schmutzig | Das Zimmer muss gereinigt werden. |
| {gelb} Gelb | In Bearbeitung | Das Zimmer wird gerade gereinigt. |
| {orange} Orange | Sauber | Gereinigt, aber noch nicht kontrolliert. |
| {gruen} Grün | Inspeziert | Kontrolliert und bereit für den nächsten Gast. |
| {lila} Violett | Außer Betrieb | Das Zimmer wird nicht vermietet (siehe ZIM-08). |

## Den Status eines Zimmers ändern

1. **Zimmer öffnen.** Klicke auf die Kachel. Rechts öffnet sich das Zimmerfenster. Oben steht der Status (A).
2. **Status wählen.** Klicke unter «Zimmerstatus» auf «Schmutzig», «Sauber» oder «Inspeziert» (B).
3. **Prüfen.** Unten erscheint kurz „Zimmer 302: Sauber“. Die Kachel hat jetzt die neue Farbe.

```screen
title: Das Zimmerfenster von Zimmer 302
device: bare
url: /r/rooms
width: 760
height: 600
---
<div style="height:600px;display:flex;justify-content:center;padding:16px 0">
<div style="width:448px;background:#1A2332;border:1px solid var(--bd);border-radius:12px;overflow:hidden">
  <div class="row between" style="padding:16px 20px;border-bottom:1px solid var(--bd6)">
    <div><div class="t20 b">Zimmer 302 <span class="t14 mut" style="font-weight:400">· Etage 3</span></div><span class="bdg s-clean mt4" style="display:inline-block" data-pin="A" data-at="r">Sauber</span></div>
    <span class="x" style="border:0"><i data-i="x"></i></span>
  </div>
  <div class="col g16" style="padding:20px">
    <div class="card" style="padding:14px">
      <div class="sh">Zimmerstatus</div>
      <div class="t12 mut mt4">Ändert den Status in PrizeBern und synchronisiert mit EMMA.</div>
      <div style="padding-right:40px" data-pin="B" data-at="in"><div class="grid3 g8 mt12"><span class="btn out sm">Schmutzig</span><span class="btn sm" style="background:#ea580c;opacity:.9">Sauber</span><span class="btn out sm">Inspeziert</span></div></div>
    </div>
    <div>
      <div class="sh" style="display:inline-block" data-pin="C" data-at="r">Letzte Reinigung</div>
      <div class="card" style="padding:10px 12px;margin-top:14px"><div class="t14 m">Cleaner · Ana Pereira</div><div class="t12 mut">Heute, 10:42</div><div class="t12 mut mt4">Von Housekeeping als sauber markiert</div></div>
    </div>
    <div class="card" style="padding:14px">
      <div class="sh" style="display:inline-block" data-pin="D" data-at="r">Gast / Belegung</div>
      <div class="row between" style="margin-top:14px"><span class="t12 mut">Gast</span><span class="t14 m">Meier Sara</span></div>
      <div class="row between mt4"><span class="t12 mut">Abreise</span><span class="t14">15.12.2026</span></div>
    </div>
    <div class="card" style="padding:14px">
      <div class="sh" style="display:inline-block" data-pin="E" data-at="r">Zugewiesen an</div>
      <div class="t14 m" style="margin-top:14px">Cleaner · Ana Pereira</div>
    </div>
  </div>
</div>
</div>
---
A: Der aktuelle Status. Er hat die Farbe der Kachel.
B: Ändert den Status. Der aktuelle Knopf ist ausgegraut.
C: Wer das Zimmer zuletzt sauber gemeldet hat, und wann.
D: Der Gast, der gerade im Zimmer wohnt.
E: Wer das Zimmer heute reinigt.
```

> **Wichtig:** Der neue Status gilt sofort für alle und geht auch an EMMA. Setzt du ein Zimmer auf «Schmutzig», fällt es aus der Liste der Kontrollen (siehe ZIM-04).

## Das Rack auf dem Handy

Für das Housekeeping gibt es das Rack: alle Zimmer als kleine Kacheln, passend für das Handy.

1. **Handy-Ansicht öffnen.** Öffne PrizeBern auf dem Handy und tippe oben auf «Mobile view». Das Handy merkt sich die Ansicht.
2. **Rack öffnen.** Tippe unten auf «Rack». Oben zählt die Legende die Zimmer pro Status (A).
3. **Zimmer antippen.** Tippe auf eine Kachel (C). Unten öffnet sich das Zimmer.
4. **Handeln.** Ändere den Status (D) oder melde einen Schaden oder eine Fundsache (E).

```screen
title: Das Rack mit offenem Zimmer 104
device: phone
url: /s/m/rack
height: 760
---
<div class="ph-app">
  <div class="ph-hd"><div><div class="ph-logo">prize<small>BY RADISSON</small></div><div class="ph-user">Supervisor · Sara Kunz</div></div><div class="row g8"><span class="btn out mut sm" style="font-size:11px">Desktop-Ansicht</span></div></div>
  <div class="ph-bd" style="gap:10px">
    <div><div class="t20 b">Rack</div><div class="t12 mut mt4">Alle Zimmer nach Etage. Zimmer antippen für Aktionen.</div></div>
    <div class="row g4" style="flex-wrap:wrap;padding-right:40px" data-pin="A" data-at="in">
      <span class="chip" style="background:rgba(255,255,255,.04);border:1px solid var(--bd);color:#cbd5e1;text-transform:none;letter-spacing:0"><span style="width:9px;height:9px;border-radius:3px;background:#dc2626;display:inline-block"></span>Schmutzig <b style="color:#fff">14</b></span>
      <span class="chip" style="background:rgba(255,255,255,.04);border:1px solid var(--bd);color:#cbd5e1;text-transform:none;letter-spacing:0"><span style="width:9px;height:9px;border-radius:3px;background:#f97316;display:inline-block"></span>Sauber <b style="color:#fff">9</b></span>
      <span class="chip" style="background:rgba(255,255,255,.04);border:1px solid var(--bd);color:#cbd5e1;text-transform:none;letter-spacing:0"><span style="width:9px;height:9px;border-radius:3px;background:#059669;display:inline-block"></span>Inspeziert <b style="color:#fff">31</b></span>
    </div>
    <div class="row between" style="border-bottom:1px solid var(--bd);padding-bottom:6px;margin-top:4px"><span class="b">Etage 1</span><span class="t12 mut" data-pin="B" data-at="l">12 Zimmer · 3 schmutzig</span></div>
    <div class="grid5" style="gap:8px">
      <div class="tile t-dirty" style="min-height:44px;align-items:center;justify-content:center"><span class="no">101</span></div>
      <div class="tile t-clean" style="min-height:44px;align-items:center;justify-content:center"><span class="no">102</span></div>
      <div class="tile t-insp" style="min-height:44px;align-items:center;justify-content:center"><span class="no">103</span></div>
      <div class="tile t-dirty" style="min-height:44px;align-items:center;justify-content:center;outline:2px solid #fff;outline-offset:2px" data-pin="C" data-at="b"><span class="no">104</span></div>
      <div class="tile t-insp" style="min-height:44px;align-items:center;justify-content:center"><span class="no">105</span></div>
    </div>
  </div>
  <div class="overlay sheet-o" style="background:rgba(0,0,0,.45)">
    <div class="modal sheet" style="padding:8px 16px 20px">
      <div style="width:36px;height:4px;border-radius:9px;background:var(--bd);margin:0 auto 10px"></div>
      <div class="row between top"><div><div class="t20 b">Zimmer 104 <span class="t14 mut" style="font-weight:400">· Etage 1</span></div><span class="bdg s-dirty mt4" style="display:inline-block">Schmutzig</span></div><span class="x" style="border:0"><i data-i="x"></i></span></div>
      <div class="card mt12" style="padding:12px">
        <div class="sh">Zimmerstatus</div>
        <div style="padding-right:40px" data-pin="D" data-at="in"><div class="grid3 g8 mt8"><span class="btn sm" style="background:#b91c1c;opacity:.9">Schmutzig</span><span class="btn out sm">Sauber</span><span class="btn out sm">Inspeziert</span></div></div>
      </div>
      <div class="col g8 mt12" style="padding-right:40px" data-pin="E" data-at="in">
        <span class="btn out full" style="justify-content:flex-start">Schaden melden</span>
        <span class="btn out full" style="justify-content:flex-start">Fundsache melden</span>
      </div>
    </div>
  </div>
</div>
---
A: Wie viele Zimmer welchen Status haben.
B: Zimmer pro Etage und wie viele davon schmutzig sind.
C: Das angetippte Zimmer hat einen weissen Rahmen.
D: Ändert den Status, wie am Computer.
E: Meldet einen Schaden oder eine Fundsache.
```

Mit «Desktop-Ansicht» kommst du zur normalen Ansicht zurück.

## Der Grundriss

Im Grundriss liegen die Zimmer so, wie sie im Haus angeordnet sind. Klicke in der linken Leiste auf «Zimmer» und dann auf «Grundriss».

- **Etage wählen.** Oben wählst du «Alle Etagen» oder eine einzelne Etage.
- **Lesen.** Jedes Zimmer zeigt Nummer, Status und den Nachnamen des Gastes. Die Farben sind dieselben wie im Zimmerboard.
- **Orientieren.** „Aufzug“, „Glas“ und „Personal“ sind eingezeichnet. Die Gänge heissen zum Beispiel „Korridor 2.1“.
- **Öffnen.** Ein Klick auf ein Zimmer öffnet das Zimmerfenster.

Der Grundriss lädt alle 15 Sekunden neu. Im Housekeeping hat das Zimmerfenster zusätzlich den Knopf «Zimmer inspizieren» (siehe ZIM-04).

## Belegung für die Technik

Die Technik sieht unter «Zimmer» nur, ob ein Zimmer frei ist. Die Seite heisst «Rooms» und ist auf Englisch.

| Farbe | Bedeutet |
| --- | --- |
| {gruen} Grün «Free» | Kein Gast eingecheckt. Du kannst ins Zimmer. |
| {rot} Rot «Occupied» | Ein Gast ist eingecheckt. Klopf an oder frag die Rezeption. |
| {grau} Grau «OOO» | Das Zimmer ist ausser Betrieb. |

Die Farbe zeigt nur, wer jetzt eingecheckt ist, nicht spätere Buchungen. Mit «Download occupancy list» lädst du eine Liste aller Zimmer herunter, die du im Browser öffnen kannst. Lade die Seite neu, wenn du den neusten Stand brauchst.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Ein Zimmer fehlt im Board. | Setze «Etage» und «Status» auf «Alle» und leere das Suchfeld. |
| Die Knöpfe unter «Zimmerstatus» fehlen. | Das Zimmer ist ausser Betrieb. Siehe Anleitung ZIM-08. |
| Nach dem Klick erscheint unten eine Fehlermeldung. | Lade die Seite neu und versuche es noch einmal. |
| Die Farbe stimmt nicht mit EMMA überein. | Lade die Seite neu. Stimmt es dann immer noch nicht, gib dem Admin Bescheid. |
| Im Grundriss steht «Nicht platziert». | Diese Zimmer haben noch keinen Platz im Plan. Gib dem Admin Bescheid. |

## Häufige Fragen

### Warum heisst der Status «Inspeziert»?

So schreibt es die App. Gemeint ist «Inspiziert», also kontrolliert und bereit für den nächsten Gast.

### Was heisst „HK: —“ auf der Kachel?

Das Zimmer ist heute niemandem zum Reinigen zugeteilt. Die Zimmer verteilt die Leitung des Housekeepings (siehe ZIM-02).

### Soll ich ein Zimmer selbst auf «Inspeziert» setzen?

Nur wenn du sicher bist, dass es kontrolliert ist. Normalerweise macht das die Kontrolle mit Foto auf dem Handy (siehe ZIM-04).
