---
code: SRV-05
title: Leihartikel
subtitle: Leihst du einem Gast etwas aus, hältst du fest, welches Zimmer es hat und welche Kaution gilt. Bringt der Gast es zurück, schliesst du die Ausleihe ab.
topic: service
audience: Rezeption
where: Linke Leiste › «Service» › «Leihartikel»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Leihartikel, Ausleihe, ausleihen, verleihen, Kaution, Depot, Bügeleisen, Ladekabel, Adapter, Zurückgeben, Rückgabe, Zimmer, Check-out
related: SRV-01, SRV-02
---

Leihst du einem Gast etwas aus, zum Beispiel ein Bügeleisen oder ein Ladekabel, erfasst du es hier. Die Liste zeigt jederzeit, welches Zimmer was hat und welche Kaution dafür gilt. Bringt der Gast den Artikel zurück, schliesst du die Ausleihe mit einem Klick ab.

## In Kürze

- Jede Ausleihe gehört zu einem Zimmer. Die Kaution kommt automatisch aus der Artikelliste.
- Die Liste zeigt nur, was gerade ausgeliehen ist.
- Bringt der Gast den Artikel zurück, klickst du auf «Zurückgeben».

## Bevor du startest

Die App bucht und kassiert keine Kaution. Sie hält nur fest, welcher Betrag gilt. Die Kaution nimmst du selbst entgegen, so wie ihr es an der Rezeption gewohnt seid.

## Einen Artikel verleihen

1. **Formular öffnen.** Klicke oben rechts auf «Verleihen».
2. **Zimmer wählen.** Wähle das Zimmer des Gastes (A).
3. **Artikel wählen.** Wähle den Artikel (B). Darunter steht die Kaution (C).
4. **Speichern.** Klicke auf «Speichern» (D). Die Ausleihe steht jetzt in der Liste.

```screen
title: Ein Bügeleisen für Zimmer 208
url: /r/leihartikel
width: 1180
height: 600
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
      <div class="pi on">Leihartikel <span class="cnt info">1</span></div>
      <div class="pi">Fundsachen</div>
      <div class="pi">Beschwerden</div>
    </div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Leihartikel</div><div class="hd-s">Aktive Ausleihen an Zimmer — Kaution aus Katalog.</div></div>
      <span class="btn">Abbrechen</span>
    </header>
    <div class="bd">
      <div class="card" style="padding:20px">
        <div class="field"><div class="lbl">Zimmer</div><div class="inp sel" data-pin="A" data-at="in">208</div></div>
        <div class="field mt16"><div class="lbl">Artikel</div><div class="inp sel" data-pin="B" data-at="in">Bügeleisen (CHF 20.00)</div></div>
        <div class="row mt16"><span class="t14 mut" data-pin="C" data-at="r">Kaution: CHF 20.00</span></div>
        <div class="row mt16"><span class="btn" data-pin="D" data-at="r">Speichern</span></div>
      </div>
      <div class="card mt16" style="padding:18px">
        <div class="row between top"><div><div class="t14 b">Zimmer 315 · Ladekabel USB-C</div><div class="t12 mut mt4">Kaution CHF 10.00 · seit 13.12.2026, 18:05 · Sara Keller</div></div><span class="btn out sm">Zurückgeben</span></div>
      </div>
    </div>
  </main>
</div>
---
A: Das Zimmer des Gastes.
B: Was du ausleihst. In Klammern steht die Kaution.
C: Die Kaution für diese Ausleihe.
D: Speichert die Ausleihe.
```

> **Tipp:** Ein Zimmer kann mehrere Artikel gleichzeitig haben. Erfasse jeden Artikel einzeln.

## Einen Artikel zurücknehmen

1. **Ausleihe finden.** Such in der Liste das Zimmer des Gastes. Neue Ausleihen stehen oben.
2. **Prüfen.** Unter dem Artikel siehst du die Kaution, seit wann er ausgeliehen ist und wer ihn ausgegeben hat (A).
3. **Zurückgeben.** Klicke auf «Zurückgeben» (B). Die Ausleihe verschwindet aus der Liste.

```screen
title: Zwei aktive Ausleihen
url: /r/leihartikel
width: 1040
height: 360
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
  </nav>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Leihartikel</div><div class="hd-s">Aktive Ausleihen an Zimmer — Kaution aus Katalog.</div></div>
      <span class="btn">Verleihen</span>
    </header>
    <div class="bd">
      <div class="card" style="padding:18px">
        <div class="row between top"><div><div class="t14 b">Zimmer 208 · Bügeleisen</div><div class="t12 mut mt4" data-pin="A" data-at="r" style="width:max-content">Kaution CHF 20.00 · seit 13.12.2026, 19:20 · Sara Keller</div></div><span class="btn out sm" data-pin="B" data-at="l">Zurückgeben</span></div>
      </div>
      <div class="card mt12" style="padding:18px">
        <div class="row between top"><div><div class="t14 b">Zimmer 315 · Ladekabel USB-C</div><div class="t12 mut mt4">Kaution CHF 10.00 · seit 13.12.2026, 18:05 · Sara Keller</div></div><span class="btn out sm">Zurückgeben</span></div>
      </div>
    </div>
  </main>
</div>
---
A: Kaution, seit wann und wer den Artikel ausgegeben hat.
B: Schliesst die Ausleihe ab.
```

> **Wichtig:** «Zurückgeben» fragt nicht nach und lässt sich nicht rückgängig machen. Klicke erst, wenn der Artikel wirklich da ist.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| «Speichern» tut nichts oder zeigt einen Hinweis. | Wähle ein Zimmer und einen Artikel aus. |
| Der Artikel fehlt in der Auswahl. | Sag einem Admin Bescheid. Er pflegt die Artikel und ihre Kautionen. |
| Die Kaution stimmt nicht. | Sag einem Admin Bescheid. Bereits erfasste Ausleihen behalten ihren Betrag. |
| Du hast aus Versehen auf «Zurückgeben» geklickt. | Erfasse die Ausleihe neu. |
| Der Knopf «Verleihen» fehlt. | Sag einem Admin Bescheid. |

## Häufige Fragen

### Wo sehe ich zurückgegebene Artikel?

Nicht auf dieser Seite. Sie zeigt nur, was gerade ausgeliehen ist.

### Erinnert mich die App beim Check-out an offene Ausleihen?

Nein. Schau vor dem Check-out selbst in die Liste. Die Zahl neben «Leihartikel» in der linken Leiste zeigt, wie viele Artikel gerade draussen sind.

### Was ist, wenn ein Gast den Artikel nicht zurückbringt?

Lass die Ausleihe offen und kläre mit deiner Leitung, wie es weitergeht. Die Kaution in der Liste zeigt dir, welcher Betrag gilt.
