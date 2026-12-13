---
code: GRU-02
title: Zimmerstatus und Belegung
subtitle: Was die Farben der Zimmer bedeuten und woran du siehst, ob ein Gast im Zimmer wohnt, anreist oder abreist. Zum Nachschlagen für alle.
topic: grundlagen
audience: alle Mitarbeitenden
where: «Zimmerboard», «Grundriss», Rack, «Board», Handy
device: Computer, Handy
version: 1.0
updated: 2026-12-13
keywords: Zimmerstatus, Status, Farbe, Farben, Schmutzig, In Bearbeitung, Sauber, Inspeziert, Inspiziert, Außer Betrieb, ausser Betrieb, OOO, Out of Order, Belegung, frei, belegt, Belegt, Anreise, Anreise heute, Heute eingecheckt, Abreise, Abreise heute, Ausgecheckt, Gast noch im Zimmer, Restant, Ausführliche Restant, Ausführlich, Stayover, Bleibegast, Haus heute, In Arbeit, Kontrolle, Free, Occupied, EMMA
related: ZIM-01, ZIM-02, ZIM-03, ZIM-04, ZIM-08
---

Jedes Zimmer hat in PrizeBern einen Status. Seine Farbe zeigt allen im Haus, ob das Zimmer gereinigt werden muss, ob es kontrolliert ist und ob die Rezeption es vergeben kann. Dazu zeigt jedes Zimmer, ob gerade ein Gast darin wohnt und ob er heute anreist, bleibt oder abreist.

## In Kürze

- Rot heisst schmutzig, orange sauber, grün kontrolliert. Die Farben sind überall in PrizeBern gleich.
- Ein Zimmer wird nach der Abreise rot, nach der Reinigung orange und nach der Kontrolle grün.
- Kleine Zeichen beim Zimmer zeigen, ob der Gast heute anreist, bleibt oder abreist.

## Die fünf Status

Jedes Zimmer hat genau einen dieser Status:

| Status | Was es heisst |
| --- | --- |
| {rot} Schmutzig | Das Zimmer muss gereinigt werden, zum Beispiel nach einer Abreise. |
| {gelb} In Bearbeitung | Die Reinigung hat begonnen, ist aber noch nicht fertig. |
| {orange} Sauber | Gereinigt. Das Zimmer wartet auf die Kontrolle. |
| {gruen} Inspeziert | Kontrolliert und bereit für den nächsten Gast. |
| {lila} Außer Betrieb | Das Zimmer wird nicht vermietet, zum Beispiel wegen eines Schadens. |

## So liest du eine Zimmerkachel

Auf dem Zimmerboard ist jedes Zimmer eine Kachel. Sie zeigt den Status, den Gast und die Belegung.

```screen
title: Sechs Zimmer auf dem Zimmerboard, mit Status, Gast und Zeichen
device: bare
url: /r/rooms
width: 820
height: 362
cover: ja
---
<div style="padding:16px 26px 20px">
  <div class="sh" style="margin-bottom:14px">Etage 2</div>
  <div class="grid3" style="gap:14px">
    <div class="tile big t-dirty"><div class="row between"><span class="no">201</span><span class="bdg oncolor" data-pin="A" data-at="l">Schmutzig</span></div><div><span class="gn" style="display:inline-block;font-size:12px;font-weight:500" data-pin="B" data-at="r">Steiner Paul · Ausgecheckt</span></div><div class="row" style="margin:6px 0 8px"><span data-pin="C" data-at="r" style="display:inline-flex;width:20px;height:20px;border-radius:6px;align-items:center;justify-content:center;background:rgba(110,231,183,.95);color:#022c22"><svg viewBox="0 0 24 24" width="13" height="13" fill="none"><path d="M6 12.5l4 4 8-9" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div><div class="t12" style="opacity:.8">Etage 2</div></div>
    <div class="tile big t-dirty"><div class="row between"><span class="no">202</span><span class="bdg oncolor">Schmutzig</span></div><div class="gn" style="font-size:12px;font-weight:500">Weber Lina · Gast noch im Zimmer</div><div class="row"><span style="display:inline-flex;width:20px;height:20px;border-radius:6px;align-items:center;justify-content:center;background:#fcd34d;color:#451a03"><svg viewBox="0 0 24 24" width="13" height="13" fill="none"><rect x="3" y="5" width="9" height="15" rx="1.5" stroke="currentColor" stroke-width="2.25"/><path d="M14 12.5h6M18 12.5l2.5-2.5M18 12.5l2.5 2.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div><div class="t12" style="opacity:.8">Etage 2</div></div>
    <div class="tile big t-prog"><div class="row between"><span class="no">203</span><span class="bdg l s-prog" style="font-size:11px">In Bearbeitung</span></div><div class="gn" style="font-size:12px;font-weight:500;color:#334155">Rossi Marco</div><div class="row"><span style="display:inline-flex;width:20px;height:20px;border-radius:6px;align-items:center;justify-content:center;background:#e0f2fe;color:#075985"><svg viewBox="0 0 24 24" width="13" height="13" fill="none"><path d="M4 16h16v3H4z" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M4 16V13a2.5 2.5 0 012.5-2.5H9a2.5 2.5 0 012.5 2.5v3" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M14 10.5h6v5.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/></svg></span></div><div class="t12" style="color:#475569">Etage 2</div></div>
    <div class="tile big t-clean"><div class="row between"><span class="no">204</span><span class="bdg oncolor">Sauber</span></div><div class="gn" style="font-size:12px;font-weight:500">Meier Sara</div><div class="row"><span style="display:inline-flex;width:20px;height:20px;border-radius:6px;align-items:center;justify-content:center;background:rgba(165,180,252,.9);color:#1e1b4b"><svg viewBox="0 0 24 24" width="13" height="13" fill="none"><rect x="12" y="5" width="9" height="15" rx="1.5" stroke="currentColor" stroke-width="2.25"/><path d="M4 12.5h6M10 12.5l-2.5-2.5M10 12.5l-2.5 2.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div><div class="t12" style="opacity:.8">Etage 2</div></div>
    <div class="tile big t-insp"><div class="row between"><span class="no">205</span><span class="bdg oncolor">Inspeziert</span></div><div style="height:16px;width:90px" data-pin="D" data-at="r"></div><div style="height:20px"></div><div class="t12" style="opacity:.8">Etage 2</div></div>
    <div class="tile big t-ooo"><div class="row between"><span class="no">206</span><span class="bdg oncolor">Außer Betrieb</span></div><div style="height:16px"></div><div style="height:20px"></div><div class="t12" style="opacity:.8">Etage 2</div></div>
  </div>
</div>
---
A: Der Status des Zimmers. Die Kachel hat seine Farbe.
B: Der Gast im Zimmer. Bei einer Abreise steht dahinter, ob er schon weg ist.
C: Das Zeichen für die Belegung, hier: ausgecheckt.
D: Kein Name, kein Zeichen: Das Zimmer ist frei.
```

## So wechselt ein Zimmer seinen Status

1. **Abreise.** Nach dem Check-out steht das Zimmer auf {rot} «Schmutzig».
2. **Zuteilen.** Die Housekeeping-Leitung gibt es einer Reinigungskraft (siehe ZIM-02).
3. **Reinigen.** Die Reinigungskraft meldet es auf dem Handy fertig. Es wird {orange} «Sauber» (siehe ZIM-03).
4. **Kontrollieren.** Jemand kontrolliert es mit Foto. Besteht es, wird es {gruen} «Inspeziert» (siehe ZIM-04).
5. **Vergeben.** Die Rezeption gibt das Zimmer dem nächsten Gast.

Besteht ein Zimmer die Kontrolle nicht, bleibt es {orange} «Sauber». Am Computer und im Rack lässt sich der Status auch von Hand ändern (siehe ZIM-01). Jede Änderung gilt sofort für alle und geht auch an EMMA.

## Belegung: Wer wohnt im Zimmer?

Auf dem Zimmerboard und im Grundriss steht unter der Nummer der Name des Gastes. Daneben zeigt ein kleines Zeichen, ob er heute anreist, bleibt oder abreist. So erklärt die Seite «Im Haus» die Zeichen:

```screen
title: Die Zeichen für die Belegung
device: bare
url: /r/in-house
width: 820
height: 100
---
<div class="row" style="gap:30px;padding:50px 28px 20px;font-size:13px;color:#cbd5e1;flex-wrap:nowrap">
  <span class="row g8"><span data-pin="A" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#e0e7ff;color:#3730a3"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><rect x="12" y="5" width="9" height="15" rx="1.5" stroke="currentColor" stroke-width="2.25"/><path d="M4 12.5h6M10 12.5l-2.5-2.5M10 12.5l-2.5 2.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Anreise heute</span>
  <span class="row g8"><span data-pin="B" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#e0f2fe;color:#075985"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><path d="M4 16h16v3H4z" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M4 16V13a2.5 2.5 0 012.5-2.5H9a2.5 2.5 0 012.5 2.5v3" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M14 10.5h6v5.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/></svg></span>Restant</span>
  <span class="row g8"><span data-pin="C" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#fef3c7;color:#78350f"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><path d="M4 16h16v3H4z" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M4 16V13a2.5 2.5 0 012.5-2.5H9a2.5 2.5 0 012.5 2.5v3" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M14 10.5h6v5.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/></svg></span>Ausführliche Restant</span>
  <span class="row g8"><span data-pin="D" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#fef3c7;color:#78350f"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><rect x="3" y="5" width="9" height="15" rx="1.5" stroke="currentColor" stroke-width="2.25"/><path d="M14 12.5h6M18 12.5l2.5-2.5M18 12.5l2.5 2.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Abreise heute</span>
  <span class="row g8"><span data-pin="E" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#d1fae5;color:#065f46"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><path d="M6 12.5l4 4 8-9" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Ausgecheckt</span>
</div>
---
A: Der Gast ist heute angereist.
B: Der Gast bleibt. Er reist heute weder an noch ab.
C: Der Gast bleibt und wohnt schon seit mindestens 5 Nächten hier. Die Reinigung ist gründlicher.
D: Der Gast reist heute ab, ist aber noch nicht ausgecheckt.
E: Der Gast ist heute abgereist. Das Zimmer kann gereinigt werden.
```

Auf den Kacheln haben die Zeichen kräftigere Farben, die Form ist dieselbe. Was unter der Nummer steht, heisst:

| Unter der Nummer steht … | Bedeutung |
| --- | --- |
| nichts | Das Zimmer ist frei. Im Zimmerfenster steht „Kein aktiver Gast in diesem Zimmer.“ |
| der Name des Gastes | Der Gast wohnt im Zimmer. |
| „… · Ausgecheckt“ | Der Gast reist heute ab und ist schon weg. |
| „… · Gast noch im Zimmer“ | Der Gast reist heute ab, ist aber noch da. Zuerst anklopfen. |

## Wo du Status und Belegung siehst

| Wo | Was du dort siehst |
| --- | --- |
| «Zimmerboard» und «Grundriss» | Alle Zimmer als farbige Kacheln mit Gast und Zeichen. |
| «Rack» auf dem Handy | Alle Zimmer als kleine Kacheln, oben die Zahl pro Status. |
| «Board» im Housekeeping | Die Zimmer, die heute gereinigt werden, mit eigenen Kartenfarben. |
| «Meine Zimmer» auf dem Handy | Status und Hinweise wie «Abreise heute» für die Reinigung. |
| Kasten «Haus heute» links im Housekeeping | Wie viele Zimmer schmutzig, «In Arbeit» oder zur «Kontrolle» sind. |
| Seite «Rooms» der Technik | Nur «Free», «Occupied» oder «OOO». |

Wie du dort arbeitest, steht in den Anleitungen ZIM-01, ZIM-02 und ZIM-03.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Die Farbe stimmt nicht mit EMMA überein. | Lade die Seite neu. Stimmt es dann immer noch nicht, gib dem Admin Bescheid. |
| Ein Zimmer bleibt orange, obwohl es kontrolliert wurde. | Es hat die Kontrolle wohl nicht bestanden. Frag die Housekeeping-Leitung (siehe ZIM-04). |
| Die Knöpfe zum Ändern des Status fehlen. | Das Zimmer ist ausser Betrieb (siehe ZIM-08). |
| Ein Zimmer steht auf «In Bearbeitung», aber niemand reinigt es. | Sag es der Housekeeping-Leitung. Sie setzt den richtigen Status im Zimmerfenster. |
| Beim Zimmer fehlt ein Gast, der eingecheckt ist. | Lade die Seite neu. Fehlt er dann immer noch, frag die Rezeption, ob er in EMMA eingecheckt ist. |

## Häufige Fragen

### Warum heisst der Status «Inspeziert»?

So schreibt es die App. Gemeint ist inspiziert, also kontrolliert und bereit für den nächsten Gast.

### Kann ich «In Bearbeitung» selbst setzen?

Nein. Diesen Status setzt PrizeBern von selbst, zum Beispiel wenn die Reinigung in EMMA begonnen hat. Von Hand gibt es nur «Schmutzig», «Sauber» und «Inspeziert».

### Warum steht «Abreise heute», obwohl der Gast schon weg ist?

Das Zeichen bleibt den ganzen Tag, damit das Housekeeping alle Abreisen bis zur Kontrolle sieht. Ob der Gast schon weg ist, zeigt der Haken und das Wort «Ausgecheckt».

### Ändert sich der Status auch in EMMA?

Ja. Änderst du den Status in PrizeBern, geht er an EMMA. Ändert jemand den Status in EMMA, zeigt PrizeBern ihn kurz darauf auch.
