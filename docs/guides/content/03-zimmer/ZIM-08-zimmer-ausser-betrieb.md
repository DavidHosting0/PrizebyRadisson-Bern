---
code: ZIM-08
title: Zimmer ausser Betrieb (OOO)
subtitle: Ist in einem Zimmer etwas kaputt, nimmst du es aus dem Betrieb. Dann reinigt es niemand, und alle sehen, warum es gesperrt ist und bis wann.
topic: zimmer
audience: Housekeeping-Leitung, Technik, Rezeption
where: Zimmerfenster › «Wartung (außer Betrieb)»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Außer Betrieb, ausser Betrieb, OOO, Out of Order, Out of order, gesperrt, sperren, Zimmer sperren, freigeben, Freigabe, Wartung, Reparatur, Grund, Voraussichtlich wieder verfügbar, OOO bis, Wartungsdetails speichern, Zimmerfenster, Grundriss, Schadensmeldung, Technik, Rooms, EMMA, violett
related: ZIM-01, SRV-03, ZIM-02, ZIM-06
---

Ist in einem Zimmer etwas kaputt, darf es keinen Gast bekommen, bis es repariert ist. Dann steht das Zimmer auf «Außer Betrieb», kurz OOO. Niemand reinigt es, sein Status lässt sich nicht ändern, und im Zimmerfenster steht, warum es gesperrt ist.

## In Kürze

- Ob ein Zimmer ausser Betrieb ist, kommt aus EMMA. PrizeBern zeigt es danach von selbst als «Außer Betrieb».
- Im Zimmerfenster trägst du ein, warum das Zimmer gesperrt ist und bis wann. Das sehen alle, die das Zimmer öffnen.
- Eine Schadensmeldung sperrt kein Zimmer, und eine erledigte Meldung gibt es nicht frei.

## Bevor du startest

Sperre das Zimmer zuerst in EMMA, oder bitte die Rezeption darum. Steht es in EMMA nicht ausser Betrieb, nimmt PrizeBern dein Häkchen nach kurzer Zeit wieder weg, mitsamt Grund und Datum.

## Ein Zimmer ausser Betrieb nehmen

1. **In EMMA sperren.** Setze das Zimmer in EMMA ausser Betrieb. Kurz danach ist es in PrizeBern violett und zeigt oben «Außer Betrieb» (E).
2. **Zimmerfenster öffnen.** Klicke in der linken Leiste auf «Zimmer» › «Grundriss» und dann auf das Zimmer. Rechts öffnet sich das Zimmerfenster.
3. **Häkchen prüfen.** Scrolle ganz nach unten zu «Wartung (außer Betrieb)». Bei «Zimmer als außer Betrieb markieren» ist das Häkchen gesetzt (A). Fehlt es noch, setze es. Es gilt sofort.
4. **Grund und Datum eintragen.** Schreib bei «Grund», was kaputt ist (B). Wähle darunter das Datum (C).
5. **Speichern.** Klicke auf «Wartungsdetails speichern» (D). Erst jetzt sind Grund und Datum gespeichert.

```screen
title: Zimmer 315 ist ausser Betrieb, Grund und Datum sind eingetragen
device: bare
url: /s/floor-plan
cover: ja
width: 820
height: 430
---
<div style="height:430px;display:flex;justify-content:center;padding:16px 0 0">
<div style="width:448px;background:#1A2332;border:1px solid var(--bd);border-radius:12px;overflow:hidden">
  <div class="row between" style="padding:16px 20px;border-bottom:1px solid var(--bd6)">
    <div><div class="t20 b">Zimmer 315 <span class="t14 mut" style="font-weight:400">· Etage 3</span></div><span class="bdg s-ooo mt4" style="display:inline-block" data-pin="E" data-at="r">Außer Betrieb</span></div>
    <span class="x" style="border:0"><i data-i="x"></i></span>
  </div>
  <div class="col g16" style="padding:16px 20px 20px">
    <div class="card" style="padding:14px">
      <div class="sh">Wartung (außer Betrieb)</div>
      <div style="margin-top:14px;padding-right:40px" data-pin="A" data-at="in"><span class="chk on">Zimmer als außer Betrieb markieren</span></div>
      <div class="t12 mut" style="margin-top:14px">Grund</div>
      <div style="padding-right:40px;margin-top:4px" data-pin="B" data-at="in"><div class="inp">Wasserschaden im Bad</div></div>
      <div class="t12 mut" style="margin-top:12px">Voraussichtlich wieder verfügbar</div>
      <div style="padding-right:40px;margin-top:4px" data-pin="C" data-at="in"><div class="inp" style="width:240px">18.12.2026, 12:00</div></div>
      <div style="padding-right:40px;margin-top:12px" data-pin="D" data-at="in"><span class="btn out">Wartungsdetails speichern</span></div>
    </div>
    <div class="card" style="padding:14px">
      <div class="sh">Reinigung</div>
      <div class="t12 mut mt8">Keine Zimmer-Checkliste — Mitarbeitende markieren das Zimmer als sauber, wenn fertig.</div>
    </div>
  </div>
</div>
</div>
---
A: Das Zimmer ist ausser Betrieb. Das Häkchen gilt sofort.
B: Was kaputt ist, in ein paar Worten.
C: Wann das Zimmer voraussichtlich wieder frei ist.
D: Speichert Grund und Datum.
E: Der Status des Zimmers, violett.
```

## Was die anderen sehen

Sobald ein Zimmer ausser Betrieb ist, sieht man das überall in PrizeBern:

| Wo | Was du siehst |
| --- | --- |
| Zimmerboard und Grundriss | Die Kachel ist violett und zeigt «Außer Betrieb» (siehe ZIM-01). |
| Zimmerfenster an der Rezeption | Ein gelber Hinweis „Außer Betrieb — Status kann erst nach Freigabe geändert werden.“ Die Knöpfe unter «Zimmerstatus» fehlen. |
| Reinigung | Das Zimmer kommt nicht neu auf das Zuweisungsboard. War es heute schon zugeteilt, sag der Reinigungskraft Bescheid. |
| Rack auf dem Handy | „Zimmer ist außer Betrieb. Der Status lässt sich hier nicht ändern.“ |
| Technik, Seite «Rooms» | Die Kachel ist grau und zeigt «OOO». Oben zählt «Out of order», wie viele Zimmer gesperrt sind. |

Im Zimmerfenster steht unter «Wartung & Housekeeping-Notizen», ob das Zimmer ausser Betrieb ist, warum und bis wann. Die Rezeption kann diese Angaben lesen, aber nicht ändern.

```screen
title: Das Zimmerfenster an der Rezeption für Zimmer 315
device: bare
url: /r/rooms
width: 820
height: 412
---
<div style="height:412px;display:flex;justify-content:center;padding:16px 0 0">
<div style="width:448px;background:#1A2332;border:1px solid var(--bd);border-radius:12px;overflow:hidden">
  <div class="row between" style="padding:16px 20px;border-bottom:1px solid var(--bd6)">
    <div><div class="t20 b">Zimmer 315 <span class="t14 mut" style="font-weight:400">· Etage 3</span></div><span class="bdg s-ooo mt4" style="display:inline-block">Außer Betrieb</span></div>
    <span class="x" style="border:0"><i data-i="x"></i></span>
  </div>
  <div class="col g16" style="padding:20px">
    <div style="padding-right:40px" data-pin="A" data-at="in"><div class="warnbox" style="padding:8px 12px">Außer Betrieb — Status kann erst nach Freigabe geändert werden.</div></div>
    <div>
      <div class="sh">Letzte Reinigung</div>
      <div class="t12 mut" style="margin-top:6px">Cleaner · Nina Graf · 10.12.2026, 11:20</div>
    </div>
    <div>
      <div class="sh" style="display:inline-block" data-pin="B" data-at="r">Wartung &amp; Housekeeping-Notizen</div>
      <div style="margin-top:8px;border:1px solid rgba(45,58,79,.6);background:var(--sb, #141c28);border-radius:8px;padding:8px 12px;font-size:14px">
        <div><span class="mut">Außer Betrieb:</span> <span class="m white">Ja</span></div>
        <div class="white" style="margin-top:8px"><span class="mut">Grund:</span> Wasserschaden im Bad</div>
        <div class="white" style="margin-top:4px"><span class="mut">OOO bis:</span> <span style="display:inline-block" data-pin="C" data-at="r">18.12.2026, 12:00</span></div>
      </div>
    </div>
  </div>
</div>
</div>
---
A: Der Status lässt sich nicht ändern, solange das Zimmer gesperrt ist.
B: Hier steht, ob, warum und bis wann das Zimmer gesperrt ist.
C: Das Datum aus «Voraussichtlich wieder verfügbar».
```

## Ein Zimmer wieder freigeben

1. **Zimmer ansehen.** Prüfe selbst, ob die Reparatur fertig ist und das Zimmer wieder vermietet werden kann.
2. **In EMMA freigeben.** Hebe die Sperre in EMMA auf, oder bitte die Rezeption darum.
3. **Prüfen.** Kurz danach ist das Häkchen in PrizeBern weg. Grund und Datum sind gelöscht.
4. **Status setzen.** Das Zimmer zeigt wieder seinen Status aus EMMA, zum Beispiel «Schmutzig». Stimmt er nicht, änderst du ihn unter «Zimmerstatus» (siehe ZIM-01).

Ist das Zimmer schmutzig, kommt es von selbst wieder in die Reinigung. Du findest es auf dem Zuweisungsboard bei den Zimmern, die noch niemand hat (siehe ZIM-02).

> **Wichtig:** Entfernst du nur das Häkchen in PrizeBern, ist das Zimmer kurz danach wieder ausser Betrieb, solange es in EMMA gesperrt ist.

## Schäden und ausser Betrieb

Eine Schadensmeldung und eine Sperre sind zwei getrennte Dinge (siehe SRV-03):

- **Meldung sperrt nicht.** Meldet jemand einen Schaden, bleibt das Zimmer, wie es ist. Ob es gesperrt wird, entscheidet die Housekeeping-Leitung.
- **Erledigt gibt nicht frei.** Stellt die Technik die Meldung auf «Erledigt», bleibt das Zimmer gesperrt. Die Freigabe machst du selbst, nachdem du das Zimmer angesehen hast.
- **Grund für die Technik.** Auf ihrer Seite «Rooms» sieht die Technik nur «OOO», nicht den Grund. Beschreib den Schaden deshalb in einer Schadensmeldung.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Das Häkchen ist kurz nach dem Setzen wieder weg, Grund und Datum auch. | In EMMA ist das Zimmer nicht ausser Betrieb. Sperre es zuerst dort und trag Grund und Datum noch einmal ein. |
| Du entfernst das Häkchen, aber es kommt wieder. | In EMMA ist das Zimmer noch gesperrt. Gib es zuerst dort frei. |
| Die Knöpfe unter «Zimmerstatus» fehlen. | Das Zimmer ist ausser Betrieb. Den Status änderst du erst nach der Freigabe. |
| Bei «Grund» steht „—“. | Das Zimmer wurde nur in EMMA gesperrt. Trag den Grund im Zimmerfenster nach. |
| Nach dem Speichern erscheint unten eine Meldung. | Lade die Seite neu und versuche es noch einmal. |

## Häufige Fragen

### Gibt PrizeBern das Zimmer am eingetragenen Datum frei?

Nein. Das Datum bei «Voraussichtlich wieder verfügbar» ist nur eine Information für das Team. Das Zimmer bleibt gesperrt, bis jemand es in EMMA freigibt.

### Wer kann ein Zimmer sperren?

In PrizeBern geht das nur im Zimmerfenster des Housekeepings. Die Rezeption sieht Grund und Datum, kann sie aber nicht ändern. Die Technik sieht nur, dass das Zimmer gesperrt ist.

### Warum heisst es mal «Außer Betrieb» und mal «OOO»?

Beides heisst dasselbe. «OOO» ist die Abkürzung für das englische „Out of order“. So steht es auf der Seite der Technik und im Zimmerfenster bei «OOO bis».
