---
code: VOR-00
title: So ist eine Anleitung aufgebaut
subtitle: Muster und Regeln für alle Anleitungen. Eine Anleitung erklärt immer eine Funktion, so einfach wie der Arrival Check.
topic: vorlage
audience: Autorinnen, Autoren
where: docs/guides/content
device: Computer
version: 2.1
updated: 2026-12-12
keywords: Vorlage, Muster, Aufbau, Schreibregeln, Bildschirm-Skizze, Legende, Bausteine
related: GST-02, GRU-01, SRV-01
---

Jede Anleitung erklärt **eine Funktion** der Software, zum Beispiel den Arrival Check, das Zuweisungsboard oder BernTicket. Sie richtet sich an die Leute, die diese Funktion im Alltag benutzen, und zeigt mit Bildschirm-Skizzen, wo genau man klicken muss. Das Vorbild für alle Anleitungen ist GST-02. Dieses Dokument zeigt jeden Baustein einmal.

## In Kürze

- Eine Anleitung = eine Funktion. Jedes Kapitel ist eine Aufgabe, zum Beispiel „Anreisen prüfen lassen“.
- Keine Technik: keine Rechte, Rollen, Server oder Regeln aus dem Code. Das gehört in Admin-Anleitungen.
- Wichtige Seiten bekommen eine Skizze mit höchstens 4 bis 5 Punkten (A, B, C …) und einer Legende.
- Nur Schritte haben Nummern, höchstens 5 pro Liste.

## Wer macht was

| Rolle | Aufgabe |
| --- | --- |
| Autorin, Autor | Schreibt die Anleitung nach diesem Muster |
| Fachperson | Prüft, ob Abläufe und Beschriftungen stimmen |

## Bevor du startest

Lies die Funktion im Code oder in der Software nach. Beschriftungen übernimmst du genau so, wie sie auf dem Bildschirm stehen, auch wenn sie englisch sind.

## Der Aufbau einer Anleitung

Jede Anleitung folgt derselben Reihenfolge. So finden sich alle schnell zurecht, egal welche Funktion sie gerade nachschlagen.

1. **Deckblatt.** Entsteht automatisch aus dem Kopf der Datei: Logo, Thema, Titel, Untertitel, „Für … · Stand …“ und die erste Skizze.
2. **Überblick.** Zwei, drei Sätze, wozu die Funktion da ist. Darunter „In Kürze“, bei Bedarf „Wer macht was“ und „Bevor du startest“.
3. **Kapitel.** Jede Überschrift `##` ist eine Aufgabe, in der Reihenfolge des Alltags.
4. **Wenn etwas nicht klappt.** Höchstens 5 Zeilen: Problem und was du tust.
5. **Häufige Fragen.** Sonderfälle wie Abbrechen oder mehrmals Starten.

> **Tipp:** Was nur Admins brauchen (Konten, Rechte, Einstellungen), kommt nicht in diese Anleitung, sondern in eine Admin-Anleitung.

## Bildschirm-Skizzen

Statt Screenshots zeichnen wir die Seiten der Software nach. Skizzen zeigen keine echten Gästedaten, sehen in allen Anleitungen gleich aus und lassen sich ändern, wenn sich die Software ändert. Die Buchstaben verweisen auf die Legende darunter. Im Text verweist du mit (A) auf Punkt A.

```screen
title: Die Seite «Serviceanfragen» an der Rezeption
url: /r/requests
width: 1120
height: 470
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i>Arrival Check</div>
    <div class="ra on" data-pin="A"><i data-i="AreaIconService"></i>Service<b class="rb">3</b></div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sa., 12. Dez. · Frühschicht</div><div class="desk-c"><div><b>38</b><span>Anreisen</span></div><div><b>41</b><span>Abreisen</span></div><div><b>112</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Service</div><div class="pa-s">Wünsche und Anliegen der Gäste</div>
    <div class="pl">
      <div class="pi on" data-pin="B" data-at="r">Serviceanfragen <span class="cnt blue">3</span></div>
      <div class="pi">Frühstück-Sonderwünsche</div>
      <div class="pi">Leihartikel</div>
      <div class="pi">Fundsachen <span class="cnt info">2</span></div>
      <div class="pi">Beschwerden</div>
    </div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Serviceanfragen</div><div class="hd-s">Gästeanfragen erstellen, verfolgen und verwalten</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch" class="s16"></i></span><span class="btn" data-pin="C"><i data-i="plus"></i>Neue Anfrage</span></div>
    </header>
    <div class="bd">
      <div class="card flush">
        <table class="tbl">
          <thead><tr><th>Zimmer</th><th>Typ</th><th>Priorität</th><th>Status</th><th>Zugewiesen</th><th class="r">Aktionen</th></tr></thead>
          <tbody>
            <tr><td>Zimmer 412</td><td>Extra Kissen</td><td><span class="bdg urgent">Dringend</span></td><td>Übernommen</td><td>Maria L.</td><td class="r"><span class="btn txt">Abbrechen</span></td></tr>
            <tr><td>Zimmer 208</td><td>Babybett</td><td><span class="bdg normal">Normal</span></td><td>Offen</td><td>—</td><td class="r"><span class="row g8 end"><span class="btn out sm" data-pin="D">Eskalieren</span><span class="btn txt">Abbrechen</span></span></td></tr>
            <tr><td>Zimmer 315</td><td>Handtücher</td><td><span class="bdg normal">Normal</span></td><td>In Bearbeitung</td><td>Ana P.</td><td class="r"><span class="btn txt">Abbrechen</span></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: Der Bereich «Service» in der linken Leiste. Die rote Zahl zeigt offene Anfragen.
B: Die Seite «Serviceanfragen» im Bereich. Die blaue Zahl zählt, was Aufmerksamkeit braucht.
C: «Neue Anfrage» öffnet das Formular für eine neue Anfrage.
D: «Eskalieren» macht aus einer normalen Anfrage eine dringende.
```

Für Handy-Seiten steht die Legende neben dem Gerät. So bleibt die Skizze gross genug, und man sieht Erklärung und Bild auf einen Blick.

```screen
title: «Meine Zimmer» auf dem Handy der Reinigungskraft
device: phone
url: /h
---
<div class="ph-app">
  <div class="ph-hd"><div><div class="ph-logo">prize<small>BY RADISSON</small></div><div class="ph-user">Maria Lopez</div></div><div class="row g8"><span class="sq"><i data-i="IconBell"></i></span><span class="lang">DE</span></div></div>
  <div class="ph-bd">
    <div class="sh">Meine Zimmer</div>
    <div class="card" data-pin="A" data-at="tl">
      <div class="row between top"><div><div class="t18 b">Zimmer 204</div><div class="t12 mut">Etage 2</div></div><span class="bdg s-dirty" data-pin="B">Schmutzig</span></div>
      <div class="row g4 mt8"><span class="chip redd">Abreise heute</span><span class="chip green">Ausgecheckt</span></div>
      <div class="t14 mut mt12">Tippen zum Abschließen</div>
    </div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b">Zimmer 207</div><div class="t12 mut">Etage 2</div></div><span class="bdg s-prog">In Bearbeitung</span></div>
      <div class="t14 mut mt12">Tippen zum Abschließen</div>
    </div>
    <div class="sh mt8">Restanten</div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b">Zimmer 311</div><div class="t12 mut">Etage 3</div></div><span class="btn xl">Fertig</span></div>
      <span class="btn out full mt12">Keine Reinigung gewünscht</span>
    </div>
  </div>
  <div class="tabbar"><div class="tb on" data-pin="C"><i data-i="IconRooms"></i>Zimmer</div><div class="tb"><i data-i="IconRequests"></i>Anfragen</div><div class="tb"><i data-i="IconChat"></i>Chat</div></div>
</div>
---
A: Jede Karte ist ein Zimmer. Antippen öffnet das Zimmer.
B: Der Status des Zimmers in Farbe.
C: Die Reiter unten wechseln zwischen Zimmern, Anfragen und Chat.
```

### So schreibst du eine Skizze

Eine Skizze ist ein Block mit drei Teilen, getrennt durch `---`: oben die Angaben, in der Mitte die Seite als HTML mit den Bausteinen aus `template/screens.css`, unten die Legende. Ein Punkt entsteht mit `data-pin="A"` an einem Element, die Lage steuerst du mit `data-at` (`tl`, `tr`, `bl`, `br`, `l`, `r`, `t`, `b`, `c`, `in`). Setz Punkte in freien Platz, nie auf Text.

| Angabe | Bedeutung |
| --- | --- |
| `title` | Bildunterschrift |
| `url` | Adresse in der Browserleiste, zum Beispiel `/r/requests` |
| `device` | `desktop` (Standard), `tablet`, `phone`, `panel` oder `bare` |
| `height` | Höhe in Bildpunkten der App. Was darunter liegt, wird abgeschnitten |
| `width` | Breite in Bildpunkten, falls die Seite schmaler oder breiter ist |
| `theme` | `light` für helle Seiten, zum Beispiel in der Inventur |
| `cover` | `ja` nimmt diese Skizze aufs Deckblatt, `nein` nie |

> **Wichtig:** Skizzen zeigen nur erfundene Namen und Zimmernummern. Übernimm nie echte Gästedaten aus EMMA oder Puzzel.

## Schritte, Hinweise und Tabellen

Ein Ablauf ist eine nummerierte Liste mit höchstens 5 Schritten. Jeder Schritt beginnt mit einem fetten Satz, der mit einem Punkt endet. Darunter steht ein Handgriff.

1. **Formular öffnen.** Klicke oben rechts auf «Neue Anfrage» (C).
2. **Zimmer und Typ wählen.** Such das Zimmer über «Zimmernummer suchen…» und wähle den «Anfragetyp».
3. **Speichern.** Klicke auf «Anfrage erstellen».

> **Ergebnis:** Die Anfrage steht in der Liste, und die Reinigungskräfte sehen sie unter «Anfragen» auf dem Handy.

Es gibt fünf Hinweis-Kästen. Jeder hat eine feste Bedeutung:

> **Wichtig:** Etwas geht verloren oder passiert sofort und lässt sich nicht rückgängig machen.

> **Tipp:** Ein schnellerer Weg oder eine gute Gewohnheit.

> **Hinweis:** Hintergrund, der hilft, die Funktion zu verstehen.

> **Beispiel:** Ein konkreter Fall aus dem Alltag, etwa „Gast in Zimmer 208 möchte ein Babybett“.

Status zeigen wir mit Farbfeld und dem Namen aus der Software:

| Status | Bedeutung |
| --- | --- |
| {rot} Schmutzig | Muss gereinigt werden |
| {gelb} In Bearbeitung | Jemand reinigt gerade |
| {orange} Sauber | Gereinigt, wartet auf die Kontrolle |
| {grün} Inspeziert | Kontrolliert und bereit für den Gast |
| {lila} Außer Betrieb | Wird nicht vermietet |

## Schreibregeln

- **Du-Form**, kurze Sätze, höchstens drei Sätze pro Absatz. Schweizer Rechtschreibung mit „ss“.
- **Keine Technik.** Keine Rechte, Rollen, Server, Schnittstellen oder Regeln aus dem Code.
- **Beschriftungen** genau wie in der Software, in der Datei mit `«…»`. Im PDF werden sie fett gedruckt. Menüwege mit «Service» › «Serviceanfragen».
- **Verweise** auf andere Anleitungen mit Code, in der Datei etwa `siehe GST-04`. Im PDF steht dann der Titel der Anleitung.
- **Andere Zitate**, etwa Meldungen der Software, in „…“.
- **Keine Abkürzungen** ohne Erklärung. „OOO“ heisst beim ersten Mal „Außer Betrieb (OOO)“.
- **Nichts erfinden.** Was nicht im Code oder in der Software steht, kommt nicht in die Anleitung.

Bevor du eine Anleitung abgibst:

- [x] Titel nennt die Funktion, Kapitel nennen Aufgaben
- [x] Jede wichtige Seite hat eine Skizze mit höchstens 5 Punkten
- [ ] Eine Fachperson hat die Anleitung geprüft

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Die Skizze ist unten abgeschnitten. | `height` erhöhen oder weglassen. |
| Ein Punkt fehlt oder ist halb abgeschnitten. | `data-at` ändern, oder den Punkt an ein Element ausserhalb einer `card` setzen. |
| Ein Punkt liegt auf Text. | Mit `data-at` in freien Platz schieben, etwa `b` unter das Element. |
| Der Build meldet ein unbekanntes Icon. | Den Namen aus `tools/icons.mjs` oder den App-Icons nehmen. |

## Häufige Fragen

### Wie lang soll eine Anleitung sein?

So lang wie nötig, damit jemand die Funktion ohne Hilfe benutzen kann. Der Arrival Check hat sieben Seiten. Wird es deutlich mehr, steckt vermutlich Technik oder eine zweite Funktion drin.

### Was mache ich, wenn sich die Software ändert?

Passe Text und Skizze an, erhöhe `version` und setze `updated` auf das heutige Datum. Dann baust du die PDFs neu.
