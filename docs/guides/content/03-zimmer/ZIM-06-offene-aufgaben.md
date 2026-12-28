---
code: ZIM-06
title: Offene Aufgaben
subtitle: Zeigt dir, welche Zimmer heute noch gereinigt werden müssen, geordnet nach Reinigungskraft. Ist ein Zimmer fertig, verschwindet es von selbst.
topic: zimmer
audience: Housekeeping-Leitung
where: Linke Leiste › «Reinigung» › «Offene Aufgaben»
device: Computer, Handy
version: 1.0
updated: 2026-12-29
keywords: Offene Aufgaben, Open tasks, offene Zimmer, Abreisen, Restant, Restants, Bleibegast, Stayover, Ausführlich, ausführlicher Restant, überfällig, T. überfällig, Nicht zugewiesen, Reinigungskraft, erledigt, Fertig, Keine Reinigung gewünscht, umverteilen, Zimmerverwaltung, Handy-Ansicht, Mobile view
related: ZIM-02, ZIM-05, ZIM-03, ZIM-08
---

Über den Tag willst du wissen, was noch offen ist und bei wem es sich staut. Die Seite «Offene Aufgaben» zeigt alle Zimmer, die heute noch gereinigt werden müssen, für jede Reinigungskraft auf einer eigenen Karte. Meldet jemand ein Zimmer fertig, verschwindet es aus der Liste.

## In Kürze

- Der Reiter «Abreisen» zeigt die schmutzigen Zimmer, der Reiter «Restant» die Zimmer, deren Gäste bleiben.
- Erledigt meldet die Reinigungskraft auf ihrem Handy. Hier musst du nichts abhaken.
- Staut es sich bei jemandem, verteilst du die Zimmer auf dem Zuweisungsboard neu.

## Bevor du startest

Die Liste zeigt den Reinigungsplan von heute. Erst wenn du die Zimmer am Morgen verteilt hast (siehe ZIM-02), stehen sie bei den Reinigungskräften. Vorher steht alles auf der Karte «Nicht zugewiesen».

## Offene Zimmer ansehen

1. **Seite öffnen.** Klicke in der linken Leiste auf «Reinigung» und dann auf «Offene Aufgaben». Die Seite heisst oben «Open tasks».
2. **Reiter wählen.** Klicke auf «Abreisen» oder «Restant» (A). Darunter steht, wie viele Zimmer offen sind (B).
3. **Karten lesen.** Jede Karte gehört einer Reinigungskraft (C). Oben rechts steht, wie viele Zimmer sie noch hat.
4. **Lücken finden.** Zimmer auf der Karte «Nicht zugewiesen» (E) hat noch niemand. Diese Karte steht immer zuletzt.

```screen
title: Sieben offene Abreisen, zwei davon hat noch niemand
url: /s/open-tasks
cover: ja
width: 1240
height: 450
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconBoard"></i>Board<b class="rb" style="background:#3b6fa0">2</b></div>
    <div class="ra on"><i data-i="AreaIconCleaning"></i>Reinigung</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Team</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Haus heute</div><div class="desk-c" style="justify-content:space-between;gap:6px"><div><b>11</b><span>Schmutzig</span></div><div><b>2</b><span style="white-space:nowrap">In Arbeit</span></div><div class="warn"><b>4</b><span>Kontrolle</span></div></div><div class="bar"><i style="width:66%"></i></div><div class="desk-cap">42 von 64 Zimmern fertig</div></div>
    <div class="pa-t">Reinigung</div><div class="pa-s">Offene Zimmer und Abreisen von heute</div>
    <div class="pl"><div class="pi on">Offene Aufgaben <span class="cnt info">13</span></div><div class="pi">Abreisen <span class="cnt info">12</span></div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Open tasks</div><div class="hd-s">Open departures and restants per cleaner for today.</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd" style="padding:18px 20px">
      <div class="row" style="max-width:448px;gap:0;padding:4px;border-radius:10px;border:1px solid var(--bd);background:#1a2332" data-pin="A" data-at="r">
        <span style="flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:#3b6fa0;color:#fff;font-size:14px;font-weight:500">Abreisen</span>
        <span style="flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:14px;font-weight:500">Restant</span>
      </div>
      <div class="t12 mut" style="margin-top:12px;display:inline-block" data-pin="B" data-at="r">7 offene Abreisen</div>
      <div class="grid3" style="gap:12px;margin-top:12px;align-items:stretch">
        <div class="card" data-pin="C" data-at="tr">
          <div class="row between" style="align-items:baseline"><span class="b white">Cleaner · Nina Graf</span><span class="t12 mut" style="padding-right:26px">3</span></div>
          <div class="col" style="gap:8px;margin-top:12px">
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 203</span><span class="t12 mut">Etage 2</span></div>
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 207</span><span class="t12 mut">Etage 2</span></div>
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 219</span><span class="t12 mut">Etage 2</span></div>
          </div>
        </div>
        <div class="card">
          <div class="row between" style="align-items:baseline"><span class="b white">Cleaner · Tomás Silva</span><span class="t12 mut">2</span></div>
          <div class="col" style="gap:8px;margin-top:12px">
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 302</span><span class="t12 mut">Etage 3</span></div>
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 305</span><span class="t12 mut" style="display:inline-block" data-pin="D" data-at="b">Etage 3 · 1 T. überfällig</span></div>
          </div>
        </div>
        <div class="card" data-pin="E" data-at="tr">
          <div class="row between" style="align-items:baseline"><span class="b white">Nicht zugewiesen</span><span class="t12 mut" style="padding-right:26px">2</span></div>
          <div class="col" style="gap:8px;margin-top:12px">
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 214</span><span class="t12 mut">Etage 2</span></div>
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 402</span><span class="t12 mut">Etage 4</span></div>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Wechselt zwischen Abreisen und Restants.
B: So viele Zimmer sind in diesem Reiter noch offen.
C: Eine Karte pro Reinigungskraft, oben rechts ihre offenen Zimmer.
D: Dieses Zimmer wartet schon seit gestern.
E: Diese Zimmer hat noch niemand.
```

Die Seite lädt sich alle 30 Sekunden von selbst neu. Ein Klick auf ein Zimmer öffnet seine Seite (siehe unten).

## Wann ein Zimmer aus der Liste verschwindet

Du hakst auf dieser Seite nichts ab. Ein Zimmer verschwindet von selbst, sobald es erledigt ist:

| Reiter | Erledigt, wenn … |
| --- | --- |
| «Abreisen» | die Reinigungskraft das Zimmer auf dem Handy sauber meldet. |
| «Restant» | die Reinigungskraft «Fertig» oder «Keine Reinigung gewünscht» tippt. |

Auch Zimmer, die du auf morgen schiebst, verschwinden. Zimmer ausser Betrieb kommen nicht neu dazu.

## Die Restants im Blick behalten

Im Reiter «Restant» stehen die Zimmer, deren Gäste heute weder anreisen noch abreisen. Sie werden gereinigt, aber ihr Zimmerstatus ändert sich dabei nicht.

```screen
title: Der Reiter «Restant» mit einem ausführlichen Restant
device: bare
url: /s/open-tasks
width: 820
height: 330
---
<div style="padding:20px 24px">
  <div class="row" style="max-width:448px;gap:0;padding:4px;border-radius:10px;border:1px solid var(--bd);background:#1a2332">
    <span style="flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:14px;font-weight:500">Abreisen</span>
    <span style="flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:#3b6fa0;color:#fff;font-size:14px;font-weight:500">Restant</span>
  </div>
  <div class="t12 mut" style="margin-top:12px">4 offene Restants</div>
  <div class="grid2" style="gap:12px;margin-top:12px">
    <div class="card">
      <div class="row between" style="align-items:baseline"><span class="b white">Cleaner · Petra Lang</span><span class="t12 mut">3</span></div>
      <div class="col" style="gap:8px;margin-top:12px">
        <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px;box-shadow:inset 0 0 0 1px rgba(251,146,60,.7)" data-pin="A" data-at="l"><span><span class="m" style="display:block;color:#f1f5f9">Zimmer 116</span><span style="display:block;margin-top:2px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;color:#fdba74">Ausführlich</span></span><span class="t12 mut">Etage 1</span></div>
        <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 104</span><span class="t12 mut">Etage 1</span></div>
        <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 122</span><span class="t12 mut">Etage 1</span></div>
      </div>
    </div>
    <div class="card" style="align-self:flex-start">
      <div class="row between" style="align-items:baseline"><span class="b white">Nicht zugewiesen</span><span class="t12 mut">1</span></div>
      <div class="col" style="gap:8px;margin-top:12px">
        <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Zimmer 309</span><span class="t12 mut" data-pin="B" data-at="l" style="display:inline-block">Etage 3</span></div>
      </div>
    </div>
  </div>
</div>
---
A: Ausführlicher Restant mit orangem Rahmen. Er steht auf der Karte zuoberst.
B: Ein Restant, den noch niemand reinigt.
```

Was die Hinweise an den Zimmern bedeuten:

| Hinweis | Bedeutung |
| --- | --- |
| «Ausführlich» mit orangem Rahmen | Dieses Zimmer bekommt heute eine gründliche Reinigung und braucht mehr Zeit. Das ist alle 5 Nächte so. |
| „1 T. überfällig“ | Das Zimmer wurde auf dem Zuweisungsboard auf morgen verschoben. Die Zahl sagt, seit wie vielen Tagen es wartet. |
| „Etage 2“ | Auf welcher Etage das Zimmer liegt. |

## Wenn sich die Zimmer stauen

1. **Karten vergleichen.** Die Zahl oben rechts auf jeder Karte zeigt, wie viel jemand noch vor sich hat.
2. **Umverteilen.** Öffne in der linken Leiste das «Board» und zieh Zimmer zu jemandem mit weniger Arbeit (siehe ZIM-02).
3. **Auf morgen schieben.** Was heute nicht mehr reicht, legst du auf dem Board auf die Karte «Für morgen». Nach spätestens einer halben Minute zeigt «Offene Aufgaben» die neue Verteilung.

## Ein Zimmer genauer ansehen

Ein Klick auf ein Zimmer öffnet seine Seite in der «Zimmerverwaltung». Oben rechts steht der Status des Zimmers. Darunter wählst du einen Reiter:

- **«Übersicht».** Der aktuelle Gast und die letzte Reinigung.
- **«Reinigung & Inspektion».** Wer das Zimmer wann sauber gemeldet und kontrolliert hat.
- **«Fotos», «Schäden», «Fundsachen».** Was es zu diesem Zimmer schon gibt.

> **Tipp:** «Zurück zur Zimmerliste» führt zur Zimmerverwaltung, nicht zurück zu den offenen Aufgaben. Klicke dafür in der linken Leiste wieder auf «Offene Aufgaben».

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| „Reinigungsplan für heute konnte nicht geladen werden.“ | Lade die Seite neu. Hilft das nicht, gib dem Admin Bescheid. |
| Alle Zimmer stehen auf «Nicht zugewiesen». | Die Zimmer für heute sind noch nicht verteilt. Verteile sie auf dem Zuweisungsboard (siehe ZIM-02). |
| Ein Zimmer fehlt in der Liste. | Es ist schon sauber, auf morgen verschoben oder ausser Betrieb. Schau auf dem Board auch bei «Für morgen» nach. |
| Ein Restant ist gereinigt, steht aber noch da. | Die Reinigungskraft hat noch nicht auf «Fertig» getippt. Erinnere sie daran. |
| Dort steht „Derzeit keine offenen Abreisen.“ | Im Moment ist alles erledigt. Schau auch im Reiter «Restant» nach. |

## Häufige Fragen

### Kann ich hier ein Zimmer als erledigt markieren?

Nein. Die Seite zeigt nur den Stand. Fertig meldet die Reinigungskraft auf ihrem Handy.

### Warum ist die Zahl in der linken Leiste grösser als die Liste?

Die Zahl neben «Offene Aufgaben» zählt alle Zimmer im Haus, die schmutzig sind oder gerade gereinigt werden, auch Restants und Zimmer für morgen. Die Liste zeigt nur den Reiter, den du gewählt hast, und nur den Plan von heute.

### Gibt es die Liste auch auf dem Handy?

Ja. Tippe oben auf «Mobile view». In der Handy-Ansicht findest du dieselbe Liste unten unter «Offene Aufgaben».
