---
code: KUE-02
title: Frühstück-Forecast
subtitle: Wie viele Gäste in den nächsten Tagen zum Frühstück gebucht sind. Du siehst es am Küchen-Tablet, Tag für Tag.
topic: kueche
audience: Küche
where: Untere Leiste › «Forecast»
device: Tablet
version: 1.0
updated: 2026-12-13
keywords: Forecast, Frühstück-Forecast, Breakfast Forecast, Vorschau, Prognose, nächste Tage, morgen, Gäste, Personen, Zimmer, Einkauf, Vorbereitung, Bestellung, Tablet, Küche, Morgen, EMMA-Sync folgt später, Noch keine Forecast-Einträge
related: KUE-01, KUE-03, GRU-01
---

Für den Einkauf und die Vorbereitung willst du wissen, wie viele Gäste in den nächsten Tagen frühstücken. Der Forecast zählt dafür die gebuchten Frühstücke zusammen: pro Tag die Zahl der Zimmer und die Zahl der Gäste.

## In Kürze

- Tippe am Tablet in der unteren Leiste auf «Forecast».
- Jede Zeile ist ein Tag. Rechts steht gross, wie viele Gäste zum Frühstück gebucht sind.
- Der Forecast zeigt nur, was schon gebucht ist. Gäste, die spontan dazukommen, fehlen.

## Bevor du startest

Melde dich am Tablet mit deinem Konto an (siehe GRU-01). Den Forecast gibt es nur in der Küchen-Ansicht, also am Tablet im Frühstücksraum. Auf der Website der Rezeption gibt es ihn nicht.

## Den Forecast öffnen

1. **Tablet ansehen.** Nach dem Anmelden siehst du das Frühstücksboard (siehe KUE-01).
2. **Forecast öffnen.** Tippe in der unteren Leiste in der Mitte auf «Forecast» (D).
3. **Lesen.** Die oberste Zeile ist heute, darunter folgen die nächsten Tage.

```screen
title: Der Forecast am Tablet, heute ist der 13. Dezember
url: /k/forecast
device: tablet
width: 1180
height: 800
---
<div style="display:flex;flex-direction:column;height:800px;background:var(--pg)">
  <div class="row between" style="padding:12px 20px;border-bottom:1px solid var(--bd);background:var(--pn)">
    <div><div style="font-family:Georgia,serif;font-style:italic;font-size:22px;line-height:1;color:#fff">prize</div><div style="margin-top:3px;font-size:12px;font-weight:500;color:var(--mu)">Kitchen · Mia Keller</div></div>
    <div class="row g8"><span class="sq" style="width:40px;height:40px;border-radius:10px"><i data-i="IconBell" class="s20"></i></span><span class="lang" style="padding:10px 12px">DE</span></div>
  </div>
  <div class="col" style="flex:1;min-height:0;padding:24px;gap:16px">
    <div>
      <div style="font-size:20px;font-weight:600;color:#fff">Breakfast Forecast</div>
      <div style="margin-top:4px;font-size:14px;color:var(--mu)"><span data-pin="E" data-at="r">Gebuchte Frühstücke für die kommenden Tage. EMMA-Sync folgt später.</span></div>
    </div>
    <div style="flex:1;border-radius:16px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);overflow:hidden">
      <div class="row between" style="padding:16px">
        <div><div style="font-size:16px;font-weight:600;color:#fff"><span data-pin="A" data-at="r">2026-12-13</span></div><div style="font-size:14px;color:var(--mu)">21 Zimmer</div></div>
        <div style="font-size:24px;font-weight:600;color:#fff">38</div>
      </div>
      <div class="row between" style="padding:16px;border-top:1px solid rgba(255,255,255,.05)">
        <div><div style="font-size:16px;font-weight:600;color:#fff">2026-12-14</div><div style="font-size:14px;color:var(--mu)"><span data-pin="B" data-at="r" style="display:inline-block;padding-right:34px">23 Zimmer</span></div></div>
        <div style="font-size:24px;font-weight:600;color:#fff"><span data-pin="C" data-at="l">41</span></div>
      </div>
      <div class="row between" style="padding:16px;border-top:1px solid rgba(255,255,255,.05)">
        <div><div style="font-size:16px;font-weight:600;color:#fff">2026-12-15</div><div style="font-size:14px;color:var(--mu)">18 Zimmer</div></div>
        <div style="font-size:24px;font-weight:600;color:#fff">31</div>
      </div>
      <div class="row between" style="padding:16px;border-top:1px solid rgba(255,255,255,.05)">
        <div><div style="font-size:16px;font-weight:600;color:#fff">2026-12-17</div><div style="font-size:14px;color:var(--mu)">9 Zimmer</div></div>
        <div style="font-size:24px;font-weight:600;color:#fff">15</div>
      </div>
      <div class="row between" style="padding:16px;border-top:1px solid rgba(255,255,255,.05)">
        <div><div style="font-size:16px;font-weight:600;color:#fff">2026-12-19</div><div style="font-size:14px;color:var(--mu)">4 Zimmer</div></div>
        <div style="font-size:24px;font-weight:600;color:#fff">7</div>
      </div>
    </div>
  </div>
  <div style="flex:none;border-top:1px solid var(--bd);background:var(--pn);padding-top:4px;display:flex;justify-content:center">
    <div class="row g4" style="width:448px;padding:0 12px 6px">
      <span class="col" style="flex:1;min-height:60px;align-items:center;justify-content:center;gap:4px;font-size:14px;font-weight:600;color:var(--mu)"><i data-i="IconBreakfast" class="s22"></i>Frühstück</span>
      <span class="col" data-pin="D" data-at="tr" style="flex:1;min-height:60px;align-items:center;justify-content:center;gap:4px;border-radius:16px;background:rgba(255,255,255,.1);font-size:14px;font-weight:600;color:#fff"><i data-i="IconForecast" class="s22"></i>Forecast</span>
      <span class="col" style="flex:1;min-height:60px;align-items:center;justify-content:center;gap:4px;font-size:14px;font-weight:600;color:var(--mu)"><i data-i="IconMessageCircle" class="s22"></i>Chat</span>
    </div>
  </div>
</div>
---
A: Der Tag, als Jahr-Monat-Tag.
B: So viele Zimmer haben Frühstück gebucht.
C: So viele Gäste frühstücken an diesem Tag.
D: Öffnet den Forecast.
E: Buchungen aus EMMA kommen später dazu.
```

> **Tipp:** Du musst die Seite nicht neu laden. Der Forecast holt jede Minute den neuesten Stand.

## So liest du die Zahlen

Jede Zeile steht für einen Tag. Sie zeigt drei Dinge:

| Anzeige | Bedeutung |
| --- | --- |
| Datum, zum Beispiel „2026-12-14“ | Der Tag, geschrieben als Jahr-Monat-Tag. „2026-12-14“ ist der 14. Dezember. |
| „23 Zimmer“ | So viele Zimmer haben für diesen Tag Frühstück gebucht. |
| Die grosse Zahl rechts | So viele Gäste sind für diesen Tag zum Frühstück gebucht. Mit dieser Zahl planst du. |

Die Liste reicht von heute bis zwei Wochen voraus. Tage, für die noch niemand Frühstück gebucht hat, stehen nicht in der Liste.

> **Beispiel:** In der Zeile „2026-12-15 · 18 Zimmer · 31“ sind für den 15. Dezember 31 Gäste aus 18 Zimmern gebucht. Für den 16. Dezember fehlt eine Zeile: Dafür ist noch nichts gebucht.

## Morgen auf einen Blick

Die Zahl für morgen siehst du auch ohne den Forecast. Sie steht auf dem Frühstücksboard oben rechts in der Kachel «Morgen».

```screen
title: Die Kachel «Morgen» auf dem Frühstücksboard
url: /k/breakfast
device: bare
width: 820
height: 170
---
<div style="background:var(--pg);padding:36px 0 50px;display:flex;justify-content:center;gap:12px">
  <div class="row g8" style="width:156px;flex:none;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:10px 12px"><span style="width:32px;height:32px;border-radius:9px;background:rgba(125,179,232,.14);color:#9cc0e4;display:flex;align-items:center;justify-content:center;flex:none"><i data-i="users" class="s20"></i></span><span><span style="display:block;font-size:12px;color:var(--mu)">Gäste offen</span><span style="display:block;font-size:22px;font-weight:700;line-height:1.2;color:#fff">24</span></span></div>
  <div class="row g8" style="width:156px;flex:none;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:10px 12px"><span style="width:32px;height:32px;border-radius:9px;background:rgba(125,179,232,.14);color:#9cc0e4;display:flex;align-items:center;justify-content:center;flex:none"><i data-i="IconRooms" class="s20"></i></span><span><span style="display:block;font-size:12px;color:var(--mu)">Zimmer offen</span><span style="display:block;font-size:22px;font-weight:700;line-height:1.2;color:#fff">12</span></span></div>
  <div class="row g8" data-pin="A" data-at="r" style="width:168px;flex:none;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:10px 12px"><span style="width:32px;height:32px;border-radius:9px;background:rgba(125,179,232,.14);color:#9cc0e4;display:flex;align-items:center;justify-content:center;flex:none"><i data-i="calendar" class="s20"></i></span><span><span style="display:block;font-size:12px;color:var(--mu)">Morgen</span><span style="display:block;font-size:15px;font-weight:600;color:var(--mu)"><b style="font-size:22px;font-weight:700;color:#fff">41</b> Gäste</span></span></div>
</div>
---
A: So viele Gäste sind für morgen gebucht, dieselbe Zahl wie im Forecast.
```

Die Kachel zeigt dieselbe Zahl wie die Zeile für morgen im Forecast. Ist für morgen noch nichts gebucht, steht dort eine 0.

## Was der Forecast nicht weiss

Der Forecast zählt Buchungen. Was nicht gebucht ist, kann er nicht kennen.

- **Spontane Gäste.** Wer ohne Buchung zum Frühstück kommt, fehlt im Forecast. Am Tag selbst buchst du solche Zimmer am Board (siehe KUE-01).
- **Buchungen aus EMMA.** Solange oben „EMMA-Sync folgt später“ steht, kennt der Forecast nur die Frühstücke, die schon in PrizeBern gebucht sind. Frühstücke, die nur in EMMA stehen, fehlen noch.
- **Sonderwünsche.** Allergien und Wünsche wie «Glutenfrei» siehst du nicht im Forecast, sondern am Frühstücksboard (siehe KUE-03).

> **Wichtig:** Plane den Einkauf nicht allein mit dem Forecast, solange die Verbindung zu EMMA fehlt. Frag bei grossen Tagen bei der Rezeption nach, wie viele Gäste Frühstück gebucht haben.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Es steht nur „Noch keine Forecast-Einträge.“ | Für heute und die nächsten zwei Wochen ist noch nichts gebucht. Frag bei der Rezeption nach. |
| Unten fehlt der Knopf «Forecast». | Am Tablet ist ein Konto ohne Forecast angemeldet. Melde dich mit deinem eigenen Konto neu an. |
| Die Zahlen ändern sich nicht. | Prüfe das WLAN des Tablets. Der Forecast holt den neuen Stand jede Minute, sobald das Tablet wieder Internet hat. |
| Die Zahl für heute ist höher als die Gäste am Board. | Der Forecast zählt alle Gebuchten, auch die, die schon da waren. Das Board zeigt unter «Offen» nur, wer noch kommt. |

## Häufige Fragen

### Kann die Rezeption den Forecast auch sehen?

Nein, den Forecast gibt es nur in der Küchen-Ansicht. Die Rezeption kann am Tablet nachschauen oder dich fragen.

### Warum fehlt ein Tag in der Liste?

Für diesen Tag ist noch kein Frühstück gebucht. Sobald jemand bucht, erscheint der Tag in der Liste.

### Zählt die grosse Zahl Gäste oder Zimmer?

Gäste. Die Zahl der Zimmer steht klein unter dem Datum.

### Kann ich im Forecast etwas ändern?

Nein, der Forecast ist nur zum Lesen. Frühstücke für heute buchst du am Frühstücksboard (siehe KUE-01).
