---
code: ADM-03
title: Grundriss-Editor
subtitle: Im Grundriss-Editor zeichnest du den Plan jeder Etage mit Zimmern, Gängen, Lift, Glasflächen und Personalräumen. Rezeption und Supervisor sehen ihn danach im Grundriss.
topic: admin
audience: Admins
where: Admin-Bereich › «Floor plans»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Grundriss, Grundriss-Editor, Floor plans, Floor plan builder, Etagenplan, Plan zeichnen, Etage, Floor, Lobby, Rooftop Bar, Zimmer platzieren, corridor, Gang, Korridor, elevator, Lift, Aufzug, staff, Personalraum, glass, Glas, Save floor plan, Reload saved, Copy from floor, Use this floor's layout, Elements, Delete, Individuelles Admin-Layout, Custom admin layout
related: ZIM-01, ZIM-07, ADM-02
---

Im Grundriss sehen Rezeption und Supervisor jede Etage so, wie sie wirklich aussieht, mit dem Zustand jedes Zimmers. Diesen Plan zeichnest du im Grundriss-Editor. Die Seite heisst «Floor plan builder» und ist auf Englisch.

## In Kürze

- Du wählst eine Etage und ziehst Zimmer, Gänge und Räume mit der Maus auf die Fläche.
- Erst «Save floor plan» speichert. Wechselst du vorher die Etage, ist deine Arbeit weg.
- Alle anderen sehen den neuen Plan kurz darauf im Grundriss.

## Bevor du startest

Arbeite am Computer mit einer Maus. Auf Tablet oder Handy klappt das Ziehen nicht. Leg dir einen Plan der Etage bereit, zum Beispiel den Fluchtplan. So stimmen Reihenfolge und Abstände der Zimmer.

## Die Seite Floor plan builder

Klicke in der linken Leiste auf «Floor plans». Oben wählst du die Etage und speicherst. Darunter liegen die Bausteine, ganz unten die Zeichenfläche.

```screen
title: Etage 2 im Grundriss-Editor, Zimmer 208 ist gerade neu
url: /a/floor-plans
width: 1240
height: 970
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
.scr-vp .dcard{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332;padding:24px}
.scr-vp .lbl{font-size:12px;font-weight:500;color:#94a3b8}
.scr-vp .fnav{display:flex;gap:4px;border-radius:12px;border:1px solid #2d3a4f;background:#1a2332;padding:4px}
.scr-vp .fnav span{display:inline-flex;align-items:center;white-space:nowrap;min-height:40px;padding:0 11px;border-radius:8px;font-size:14px;font-weight:500;color:#94a3b8}
.scr-vp .fnav span.on{background:#3b6fa0;color:#fff;box-shadow:0 4px 8px rgba(0,0,0,.25)}
.scr-vp .dbtn{display:inline-flex;align-items:center;min-height:40px;padding:0 16px;border-radius:8px;border:1px solid #2d3a4f;font-size:14px;font-weight:500;color:#fff}
.scr-vp .dsel{display:flex;align-items:center;justify-content:space-between;gap:24px;min-height:40px;margin-top:4px;padding:0 12px;border-radius:8px;border:1px solid #2d3a4f;background:#121a26;font-size:14px;color:#fff}
.scr-vp .tool{display:inline-flex;padding:8px 12px;border-radius:8px;border:1px solid #2d3a4f;background:#1a2332;font-size:14px;font-weight:500;color:#fff}
.scr-vp .chips{display:flex;flex-wrap:wrap;gap:8px;padding:8px;border-radius:8px;border:1px solid #2d3a4f;background:#1a2332}
.scr-vp .chips span{padding:4px 8px;border-radius:8px;border:1px solid #2d3a4f;background:rgba(255,255,255,.1);font-size:14px;font-weight:600;color:#fff}
.scr-vp .pill{display:inline-flex;align-items:center;padding:4px 12px;border-radius:99px;border:1px solid #2d3a4f;background:rgba(255,255,255,.1);font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8}
.scr-vp .cv{position:relative;border-radius:16px;border:1px solid rgba(184,179,168,.6);background:linear-gradient(165deg,#f4f2ec 0%,#e9e6df 48%,#ded9d0 100%);overflow:hidden}
.scr-vp .cv-g{position:absolute;inset:0;opacity:.55;background-image:linear-gradient(rgba(43,43,43,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(43,43,43,.07) 1px,transparent 1px);background-size:28px 28px}
.scr-vp .el{position:absolute;border-radius:6px;background-image:linear-gradient(rgba(255,255,255,.92),rgba(255,255,255,.92)),linear-gradient(rgba(30,41,59,.25),rgba(30,41,59,.25));background-size:11px 11px,12px 12px;background-position:right bottom,right bottom;background-repeat:no-repeat;text-align:center;font-size:12px;line-height:18px}
.scr-vp .el.rm{border:2px solid rgba(30,41,59,.15);background-color:rgba(255,255,255,.7);font-size:14px;font-weight:600;line-height:20px;color:#1e293b;box-shadow:0 1px 2px rgba(0,0,0,.06)}
.scr-vp .el.co{border:1px solid rgba(30,41,59,.1);background-color:rgba(255,255,255,.4);box-shadow:inset 0 2px 4px rgba(0,0,0,.05)}
.scr-vp .el.gl{border:1px solid rgba(6,182,212,.35);background-color:rgba(236,254,255,.5);font-weight:600;color:#164e63}
.scr-vp .el.ev{border:1px dashed rgba(30,41,59,.2);background-color:rgba(255,255,255,.5);font-weight:500;color:#64748b}
.scr-vp .el.st{border:1px solid rgba(30,41,59,.12);background-color:rgba(255,255,255,.45);font-weight:600;color:#64748b}
.scr-vp .el.sel{box-shadow:0 0 0 2px #3b6fa0}
.scr-vp .hdl{position:absolute;right:0;bottom:0;width:12px;height:12px;border-radius:3px 0 0 0;border:1px solid rgba(30,41,59,.2);background:rgba(255,255,255,.9)}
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
        <div class="asb-i on"><span><i data-i="IconBuilding"></i></span>Floor plans</div>
        <div class="asb-i"><span><i data-i="IconGuide"></i></span>Guides</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>To-Do-Vorlagen</div>
        <div class="asb-i"><span><i data-i="IconPackage"></i></span>Leihartikel</div>
      </div>
      <div><div class="asb-g">Statistiken</div>
        <div class="asb-i"><span><i data-i="IconReservations"></i></span>Reservierungen</div>
        <div class="asb-i"><span><i data-i="IconArrivalCheck"></i></span>Anreise-Check Vorschau</div>
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Floor plan builder</div><div class="hd-s">Admin category to create custom floor plans (rooms, corridors, elevators, staff areas).</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div style="padding:24px;background:#121a26;display:flex;flex-direction:column;gap:24px">
      <div class="dcard">
        <div class="lbl" style="margin-bottom:6px">Floor</div>
        <div class="fnav"><span>Lobby</span><span>Floor -1</span><span>Floor 0</span><span>Floor 1</span><span class="on" data-pin="A" data-at="t">Floor 2</span><span>Floor 3</span><span>Floor 4</span><span>Floor 5</span><span>Floor 6</span><span>Floor 7</span><span>Rooftop Bar</span></div>
        <div style="display:flex;align-items:flex-end;gap:12px;margin-top:12px">
          <span class="dbtn">Reload saved</span>
          <div class="lbl">Copy from floor<div class="dsel"><span>Floor 3</span><span style="color:#94a3b8">▾</span></div></div>
          <span class="dbtn">Use this floor's layout</span>
          <span class="btn" style="min-height:40px" data-pin="E" data-at="r">Save floor plan</span>
        </div>
        <div class="lbl" style="font-weight:400;margin-top:16px">Drag elements from the toolbox and drop them on the floor plan. Move elements by dragging; resize with the bottom-right handle.</div>
        <div style="display:flex;gap:8px;margin-top:12px"><span class="tool">corridor</span><span class="tool">elevator</span><span class="tool">staff</span><span class="tool" data-pin="B" data-at="r">glass</span></div>
        <div class="lbl" style="margin:12px 0 8px">Rooms (drag into plan)</div>
        <div class="chips"><span>201</span><span>202</span><span>203</span><span>204</span><span>205</span><span>206</span><span>207</span><span data-pin="C" data-at="t">208</span><span>209</span><span>210</span><span>211</span><span>212</span></div>
      </div>
      <div class="dcard">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px"><span style="font-size:16px;font-weight:600;color:#fff">Preview — Floor 2</span><span class="pill">Custom admin layout</span></div>
        <div class="cv" style="height:366px">
          <div class="cv-g"></div>
          <div class="el rm" style="left:30px;top:26px;width:90px;height:78px">201</div>
          <div class="el rm" style="left:120px;top:26px;width:90px;height:78px">202</div>
          <div class="el rm" style="left:210px;top:26px;width:90px;height:78px">203</div>
          <div class="el rm" style="left:300px;top:26px;width:90px;height:78px">204</div>
          <div class="el ev" style="left:390px;top:26px;width:60px;height:78px">Elevator</div>
          <div class="el st" style="left:450px;top:26px;width:90px;height:78px">Staff</div>
          <div class="el rm" style="left:540px;top:26px;width:90px;height:78px">205</div>
          <div class="el rm" style="left:630px;top:26px;width:90px;height:78px">206</div>
          <div class="el rm" style="left:720px;top:26px;width:90px;height:78px">207</div>
          <div class="el co" style="left:30px;top:104px;width:810px;height:52px"></div>
          <div class="el rm" style="left:30px;top:156px;width:90px;height:78px">212</div>
          <div class="el rm" style="left:120px;top:156px;width:90px;height:78px">211</div>
          <div class="el rm" style="left:210px;top:156px;width:90px;height:78px">210</div>
          <div class="el rm" style="left:300px;top:156px;width:90px;height:78px">209</div>
          <div class="el gl" style="left:390px;top:156px;width:120px;height:26px;line-height:24px">Glass</div>
          <div class="el rm sel" style="left:540px;top:156px;width:60px;height:26px;line-height:22px">208<div class="hdl" data-pin="D" data-at="r"></div></div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Die Etage, die du gerade zeichnest.
B: Bausteine für Gang, Lift, Personalraum und Glas.
C: Die Zimmer dieser Etage. Zieh sie auf die Fläche.
D: Mit dieser Ecke machst du ein Element grösser oder kleiner.
E: Speichert den Plan dieser Etage.
```

Die Bausteine heissen im Editor anders als später im Grundriss:

| Baustein | Was es ist | Im Grundriss |
| --- | --- | --- |
| «corridor» | ein Gang | „Korridor 2.1“, „Korridor 2.2“ und so weiter |
| «elevator» | der Lift | „Aufzug“ |
| «staff» | ein Personalraum, zum Beispiel ein Office | „Personal“ |
| «glass» | eine Glasfläche, zum Beispiel ein Glasgang | „Glas“ |
| Zimmernummer | ein Zimmer aus der Liste | das Zimmer mit seiner Farbe und seinem Zustand |

## Eine Etage zeichnen

1. **Etage wählen.** Klicke oben auf die Etage (A). Hat sie schon einen Plan, siehst du ihn auf der Fläche.
2. **Gänge und Räume setzen.** Zieh einen Baustein (B) mit gedrückter Maustaste auf die Fläche und lass ihn los.
3. **Zimmer setzen.** Zieh jede Zimmernummer (C) an ihren Platz. Jedes Zimmer gehört genau einmal auf den Plan.
4. **Ausrichten.** Zieh ein Element an die richtige Stelle. Mit der Ecke unten rechts (D) änderst du seine Grösse. Alles rastet in einem Raster ein.
5. **Speichern.** Klicke auf «Save floor plan» (E). Darunter erscheint grün „Saved Floor 2 layout.“

> **Wichtig:** Wechselst du vor dem Speichern die Etage oder klickst du auf «Reload saved», ist alles Ungespeicherte weg. «Reload saved» holt den zuletzt gespeicherten Plan zurück.

## Ein Element ändern oder löschen

Unter der Zeichenfläche steht jedes Element in der Liste «Elements», Zimmer mit ihrer Nummer. Dort korrigierst du eine falsch geschriebene Zimmernummer. Mit «Delete» nimmst du ein Element von der Fläche. Klicke danach auf «Save floor plan».

## Eine andere Etage als Vorlage nehmen

1. **Vorlage wählen.** Klicke oben auf die neue Etage. Wähle unter «Copy from floor» eine Etage, die schon einen Plan hat.
2. **Übernehmen.** Klicke auf «Use this floor's layout». Der Plan ersetzt alles auf der Fläche. Die Zimmernummern passen sich an: Aus 205 auf Floor 2 wird 305 auf Floor 3.
3. **Prüfen und speichern.** Schieb zurecht, was anders ist, und klicke auf «Save floor plan».

## Was die anderen sehen

Rezeption und Supervisor öffnen den Plan im Grundriss (siehe ZIM-01). Sie sehen ihn, sobald du gespeichert hast. Der Grundriss holt sich alle 15 Sekunden den neuen Stand. Sonst hilft Neuladen.

```screen
title: So sieht die Rezeption Floor 2 im Grundriss
device: bare
url: /r/floor-plan
width: 820
height: 450
---
<style>
.scr-vp .pill{display:inline-flex;align-items:center;padding:4px 12px;border-radius:99px;border:1px solid rgba(45,58,79,.6);background:rgba(255,255,255,.05);font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8}
.scr-vp .cv{position:relative;border-radius:16px;border:1px solid rgba(184,179,168,.6);background:linear-gradient(165deg,#f4f2ec 0%,#e9e6df 48%,#ded9d0 100%);overflow:hidden}
.scr-vp .cv-g{position:absolute;inset:0;opacity:.55;background-image:linear-gradient(rgba(43,43,43,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(43,43,43,.07) 1px,transparent 1px);background-size:28px 28px}
.scr-vp .bx{position:absolute;padding:4px}
.scr-vp .tl{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:8px;border:2px solid rgba(0,0,0,.25);color:#fff;font-size:14px;font-weight:700;box-shadow:0 3px 6px rgba(0,0,0,.15)}
.scr-vp .tl i{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-style:normal;border-radius:4px;background:rgba(0,0,0,.25);padding:0 4px;font-size:8px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;line-height:12px}
.scr-vp .tl em{font-style:normal;font-size:8px;font-weight:400;line-height:10px}
.scr-vp .r{background:linear-gradient(#dc2626,#b91c1c)}
.scr-vp .o{background:linear-gradient(#f97316,#ea580c)}
.scr-vp .g{background:linear-gradient(#059669,#047857)}
.scr-vp .y{background:linear-gradient(#fbbf24,#f59e0b);color:#1e293b}
.scr-vp .zo{position:absolute;display:flex;align-items:center;justify-content:center;border-radius:8px;border:1px solid rgba(111,106,99,.35);background:linear-gradient(135deg,rgba(216,211,203,.95),rgba(192,187,179,.9));font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#2d2a26}
.scr-vp .zx{position:absolute;display:flex;align-items:center;justify-content:center;border-radius:8px;font-size:11px;font-weight:600}
</style>
<div style="padding:20px;background:#121a26">
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px"><span style="font-size:16px;font-weight:600;color:#fff">Floor 2</span><span class="pill" data-pin="A" data-at="l">Individuelles Admin-Layout</span></div>
  <div class="cv" style="height:366px">
    <div class="cv-g"></div>
    <div class="bx" style="left:26px;top:26px;width:78px;height:78px"><div class="tl g">201<i>Inspiziert</i></div></div>
    <div class="bx" style="left:104px;top:26px;width:78px;height:78px"><div class="tl r">202<i>Schmutzig</i><em>Keller</em></div></div>
    <div class="bx" style="left:182px;top:26px;width:78px;height:78px"><div class="tl o">203<i>Sauber</i></div></div>
    <div class="bx" style="left:260px;top:26px;width:78px;height:78px"><div class="tl y">204<i>In Bearbeitung</i></div></div>
    <div class="zx" style="left:338px;top:26px;width:52px;height:78px;border:1px dashed rgba(92,88,82,.5);background:rgba(234,230,222,.9);color:#4a4640">Aufzug</div>
    <div class="zx" style="left:390px;top:26px;width:78px;height:78px;border:1px solid rgba(111,106,99,.3);background:linear-gradient(135deg,#e4e1da,#d3cfc7);color:#4a4640">Personal</div>
    <div class="bx" style="left:468px;top:26px;width:78px;height:78px"><div class="tl g">205<i>Inspiziert</i></div></div>
    <div class="bx" style="left:546px;top:26px;width:78px;height:78px"><div class="tl r">206<i>Schmutzig</i><em>Brunner</em></div></div>
    <div class="bx" style="left:624px;top:26px;width:78px;height:78px"><div class="tl o">207<i>Sauber</i></div></div>
    <div class="zo" style="left:26px;top:104px;width:702px;height:52px"><span data-pin="B" data-at="r">Korridor 2.1</span></div>
    <div class="bx" style="left:26px;top:156px;width:78px;height:78px"><div class="tl g">212<i>Inspiziert</i></div></div>
    <div class="bx" style="left:104px;top:156px;width:78px;height:78px"><div class="tl r">211<i>Schmutzig</i></div></div>
    <div class="bx" style="left:182px;top:156px;width:78px;height:78px"><div class="tl o">210<i>Sauber</i><em>Abreise</em></div></div>
    <div class="bx" style="left:260px;top:156px;width:78px;height:78px"><div class="tl g">209<i>Inspiziert</i></div></div>
    <div class="zx" style="left:338px;top:156px;width:104px;height:26px;border:1px solid rgba(8,145,178,.4);background:linear-gradient(135deg,rgba(207,250,254,.9),rgba(165,243,252,.7));color:#164e63">Glas</div>
    <div class="bx" style="left:468px;top:156px;width:78px;height:78px" data-pin="C" data-at="r"><div class="tl o">208<i>Sauber</i></div></div>
  </div>
</div>
---
A: Zeigt, dass diese Etage deinen gezeichneten Plan hat.
B: Gänge werden pro Etage durchnummeriert.
C: Zimmer 208, nachdem es grösser gezogen wurde.
```

- **Zimmer zeigen ihren Zustand.** Jedes Zimmer hat die Farbe seines Zustands. Ein Klick öffnet das Zimmer.
- **Was nicht auf dem Plan ist, fehlt.** Ein Zimmer, das du nicht platziert hast, zeigt der Grundriss auf dieser Etage nicht. Setz deshalb alle Zimmer.
- **Etagen ohne Plan bleiben wie bisher.** Dort sehen die anderen weiter das eingebaute Layout.
- **Öffentliche Bereiche.** Aus Gängen, Lift, Glas und Personalräumen kann der Supervisor öffentliche Bereiche für die Reinigung machen (siehe ZIM-07).

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Ein Zimmer fehlt in der Liste «Rooms». | Das Zimmer gehört in PrizeBern zu einer anderen Etage. Schau dort nach. |
| Ein Zimmer fehlt im Grundriss. | Es ist nicht auf dem Plan, oder die Nummer ist falsch. Prüf die Nummer in der Liste «Elements». |
| Ein Zimmer steht doppelt auf dem Plan. | Du hast es zweimal hingezogen. Lösch eine Zeile in der Liste «Elements» und speichere. |
| «Use this floor's layout» ist grau. | Die Etage unter «Copy from floor» hat noch keinen gespeicherten Plan. Wähl eine andere. |
| Nach dem Speichern erscheint roter Text. | Das Speichern hat nicht geklappt. Bleib auf der Seite und klicke nochmal auf «Save floor plan». |
| Kollegen sehen noch den alten Plan. | Sie sollen den Grundriss neu laden. |

## Häufige Fragen

**Sieht jemand meinen Plan, bevor ich speichere?**
Nein. Bis du auf «Save floor plan» klickst, siehst nur du die Änderungen.

**Für welche Etagen kann ich einen Plan zeichnen?**
Für alle in der Leiste oben: «Lobby», «Floor -1» bis «Floor 7» und «Rooftop Bar».

**Was passiert, wenn ich alle Elemente lösche und speichere?**
Dann hat die Etage keinen eigenen Plan mehr. Der Grundriss zeigt wieder das eingebaute Layout.

**Ich habe aus Versehen viel verschoben. Wie komme ich zurück?**
Klicke auf «Reload saved», solange du noch nicht gespeichert hast. Dann ist der letzte gespeicherte Plan wieder da.
