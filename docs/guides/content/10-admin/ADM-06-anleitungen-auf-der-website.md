---
code: ADM-06
title: Anleitungen auf der Website
subtitle: Eigene Anleitungen für das Team schreiben, ordnen, veröffentlichen und löschen. Dazu, woher die gedruckten Anleitungen auf der Seite kommen.
topic: admin
audience: Admins
where: Admin-Bereich › «Property» › «Guides»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Anleitungen, Guides, Anleitung schreiben, Editor, New guide, Title, Category, Kategorie, Summary, Kurztext, Body, Markdown, Vorschau, Published, veröffentlichen, Draft, Entwurf, Sort order, Reihenfolge, Save guide, Delete, löschen, verstecken, PDF, gedruckte Anleitungen, PDF öffnen, Weitere Anleitungen, Zugriff, Sichtbarkeit, Rollen
related: GRU-01, ADM-02
---

Auf der Seite «Anleitungen» findet das Team zwei Arten von Anleitungen: die gedruckten Anleitungen als PDF, wie diese hier, und kurze Anleitungen, die ein Admin direkt auf der Website schreibt. Hier erfährst du, wie du eigene Anleitungen schreibst, ordnest, veröffentlichst und löschst.

## In Kürze

- Eigene Anleitungen schreibst du im Admin-Bereich unter «Guides». Der Editor ist englisch beschriftet.
- Das Team sieht eine Anleitung erst, wenn bei «Published» ein Häkchen ist und du gespeichert hast.
- Die gedruckten PDF-Anleitungen kommen mit den Updates der App. Hochladen oder ändern kannst du sie auf der Website nicht.

## Bevor du startest

Überleg dir eine kurze Kategorie, zum Beispiel „Nachtschicht“. Jede Kategorie wird auf der Seite «Anleitungen» zu einem Filter. Nimmst du den Namen eines Themas der PDF-Anleitungen, etwa „Gäste & Anreise“, stehen deine Anleitung und die PDFs unter demselben Filter.

## Was das Team auf der Seite sieht

Die Seite steht im Bereich der Rezeption, in der linken Leiste unter «Schicht» › «Anleitungen».

```screen
title: Die Seite «Anleitungen», gefiltert auf «Gäste & Anreise»
url: /r/guides
width: 1320
height: 850
---
<style>
.scr-vp .gc{display:flex;flex-direction:column;padding:20px;border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .gc-t{font-size:18px;font-weight:600;color:#fff;line-height:1.3}
.scr-vp .gc-s{margin-top:8px;font-size:14px;color:#94a3b8;line-height:1.45;flex:1}
.scr-vp .gc-f{display:flex;align-items:center;gap:8px;margin-top:16px;font-size:12px;color:#94a3b8}
.scr-vp .gc-f .op{margin-left:auto;font-weight:500;color:#3b6fa0}
.scr-vp .chip2{border-radius:999px;padding:6px 12px;font-size:14px;font-weight:500;background:rgba(255,255,255,.05);color:#94a3b8;white-space:nowrap}
.scr-vp .chip2.on{background:#3b6fa0;color:#fff}
</style>
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach</div>
    <div class="ra on"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Frühschicht</div><div class="desk-c"><div><b>9</b><span>Anreisen</span></div><div><b>12</b><span>Abreisen</span></div><div><b>58</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Schicht</div><div class="pa-s">Übergabe, Aufgaben und Schichtplan</div>
    <div class="pl"><div class="pi">Schichtübergabe</div><div class="pi">To-Do-Liste</div><div class="pi">Schichtplan</div><div class="pi on">Anleitungen</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Anleitungen</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd col" style="padding:40px 56px;gap:28px">
      <div><div class="t24 b white">Anleitungen</div><div class="t14 mut mt4">Verfahren, Referenzen und Anleitungen für die Rezeption.</div></div>
      <div class="row between top g16">
        <div class="inp ph" style="width:400px;flex:none" data-pin="A" data-at="b">Anleitungen suchen…</div>
        <div class="row wrap end" style="gap:8px;max-width:470px">
          <span class="chip2">Alle</span><span class="chip2">Administration</span><span class="chip2 on" data-pin="B" data-at="t">Gäste &amp; Anreise</span><span class="chip2">Grundlagen</span><span class="chip2">Nachtschicht</span><span class="chip2">Puzzel</span><span class="chip2">Schicht &amp; Team</span><span class="chip2">Zimmer &amp; Reinigung</span>
        </div>
      </div>
      <div class="col" style="gap:12px">
        <div class="row g8" style="font-size:14px;font-weight:600;color:#fff"><span class="dot" style="width:10px;height:10px;background:#0E7490"></span>Gäste &amp; Anreise</div>
        <div class="grid3" style="gap:16px">
          <div class="gc"><div class="gc-t">Anreisen, Im Haus und Reservierungen</div><div class="gc-s">Wer heute anreist, wer im Haus ist und alle Reservierungen aus EMMA, ohne dass du EMMA öffnen musst.</div><div class="gc-f"><span>Für Rezeption</span><span>·</span><span>6 Seiten</span><span class="op">PDF öffnen</span></div></div>
          <div class="gc"><div class="gc-t">Arrival Check</div><div class="gc-s">Bereitet die Anreisen des Tages in EMMA vor. Du startest ihn, er arbeitet alle Gäste ab, und du erledigst nur noch, was er nicht selbst lösen kann.</div><div class="gc-f"><span>Für Rezeption</span><span>·</span><span>7 Seiten</span><span class="op" data-pin="C" data-at="b">PDF öffnen</span></div></div>
          <div class="gc"><div class="gc-t">BernTicket</div><div class="gc-s">Jeder Gast bekommt ein Ticket für den öffentlichen Verkehr in Bern. Meist legt es der Arrival Check an.</div><div class="gc-f"><span>Für Rezeption</span><span>·</span><span>6 Seiten</span><span class="op">PDF öffnen</span></div></div>
        </div>
      </div>
      <div class="col" style="gap:16px">
        <div><span style="display:inline-block;font-size:14px;font-weight:600;color:#fff;padding-right:8px" data-pin="D" data-at="r">Weitere Anleitungen</span></div>
        <div class="grid3" style="gap:16px">
          <div class="gc"><span style="align-self:flex-start;margin-bottom:12px;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:500;background:rgba(59,111,160,.15);color:#3b6fa0">Gäste &amp; Anreise</span><div class="gc-t">Schlüsselkarten für Gruppen</div><div class="gc-s">So bereitest du die Schlüsselkarten für eine Gruppe am Vortag vor.</div><div class="gc-f"><span>Vor 3 Tagen aktualisiert</span></div></div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Sucht in allen Anleitungen.
B: Zeigt nur ein Thema oder eine Kategorie.
C: Öffnet die gedruckte Anleitung als PDF.
D: Die Anleitungen, die Admins auf der Website schreiben.
```

- **Suchen und filtern.** Die Suche (A) findet Titel, Kurztexte und Kategorien, bei den PDFs auch Kapitel und Stichwörter. Die Filter (B) zeigen nur ein Thema oder eine Kategorie.
- **Gedruckte Anleitungen.** Sie stehen oben, nach Thema geordnet. «PDF öffnen» (C) öffnet die Anleitung in einem neuen Tab.
- **Weitere Anleitungen.** Darunter stehen die Anleitungen von der Website (D). Ein Klick öffnet sie zum Lesen.

## Eine Anleitung schreiben

1. **Editor öffnen.** Klicke im Admin-Bereich in der linken Leiste unter «Property» auf «Guides».
2. **Neu beginnen.** Klicke oben rechts auf «New guide» (A).
3. **Titel und Kategorie.** Trag bei «Title» den Titel ein (B). Bei «Category» schlägt der Editor die Kategorien vor, die es schon gibt. Unter «Summary» schreibst du einen Kurztext für die Karte, höchstens 200 Zeichen.
4. **Text schreiben.** Schreib den Text links unter «Body (Markdown)» (D). Rechts siehst du sofort, wie er aussieht.
5. **Speichern.** Klicke auf «Save guide» (E). Die Meldung „Guide saved“ bestätigt es.

```screen
title: Der Editor «Guides» mit einer neuen Anleitung
url: /a/guides
width: 1320
height: 770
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
.scr-vp .dc{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .fl{font-size:12px;font-weight:500;text-transform:uppercase;letter-spacing:.06em;color:#94a3b8}
.scr-vp .fi{margin-top:4px;min-height:40px;display:flex;align-items:center;padding:0 12px;border-radius:10px;border:1px solid #2d3a4f;background:#1a2332;font-size:14px;color:#fff}
.scr-vp .gl{padding:12px 16px;border-bottom:1px solid rgba(45,58,79,.4)}
.scr-vp .gl b{font-size:14px;font-weight:500;color:#fff}
.scr-vp .gl i{display:block;font-style:normal;margin-top:4px;font-size:12px;color:#94a3b8}
.scr-vp .md{font-family:'Cascadia Mono',Consolas,monospace;font-size:13px;line-height:1.6;color:#fff;white-space:pre}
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
        <div class="asb-i"><span><i data-i="IconBuilding"></i></span>Floor plans</div>
        <div class="asb-i on"><span><i data-i="IconGuide"></i></span>Guides</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>To-Do-Vorlagen</div>
        <div class="asb-i"><span><i data-i="IconPackage"></i></span>Leihartikel</div>
      </div>
      <div><div class="asb-g">Statistiken</div>
        <div class="asb-i"><span><i data-i="IconReservations"></i></span>Reservierungen</div>
        <div class="asb-i"><span><i data-i="IconArrivalCheck"></i></span>Anreise-Check Vorschau</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>Aktivitätsprotokoll</div>
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Guides</div><div class="hd-s">Create and publish markdown guides for the reception desk.</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn" data-pin="A" data-at="b">New guide</span></div>
    </header>
    <div class="bd" style="display:grid;grid-template-columns:280px 1fr;gap:24px;align-items:start">
      <div class="dc">
        <div style="padding:12px 16px;border-bottom:1px solid rgba(45,58,79,.6)"><span class="fl" style="font-weight:600">All guides</span></div>
        <div class="gl"><b>Checkliste Nachtschicht</b><i>Nachtschicht</i></div>
        <div class="gl" style="background:rgba(59,111,160,.2)"><div class="row between top"><b>Schlüsselkarten für Gruppen</b><span style="border-radius:999px;padding:2px 8px;font-size:10px;font-weight:600;text-transform:uppercase;background:rgba(251,191,36,.15);color:#fcd34d">Draft</span></div><i>Gäste &amp; Anreise</i></div>
        <div class="gl" style="border-bottom:0"><b>Taxi bestellen</b><i>Rezeption</i></div>
      </div>
      <div class="col" style="gap:16px">
        <div class="dc col" style="padding:20px;gap:16px">
          <div class="grid2" style="gap:16px">
            <div><div class="fl">Title</div><div class="fi" data-pin="B" data-at="in">Schlüsselkarten für Gruppen</div></div>
            <div><div class="fl">Category</div><div class="fi">Gäste &amp; Anreise</div></div>
          </div>
          <div><div class="fl">Summary</div><div class="fi" style="min-height:58px;align-items:flex-start;padding-top:9px">So bereitest du die Schlüsselkarten für eine Gruppe am Vortag vor.</div></div>
          <div class="row" style="gap:24px"><span class="chk white" data-pin="C" data-at="b" style="font-size:14px">Published</span><span class="row g8 t14"><span class="mut">Sort order</span><span class="fi" style="margin:0;min-height:30px;width:80px">20</span></span></div>
        </div>
        <div class="dc">
          <div style="padding:12px 16px;border-bottom:1px solid rgba(45,58,79,.6)"><span class="fl" style="font-weight:600;padding-right:8px;display:inline-block" data-pin="D" data-at="r">Body (Markdown)</span></div>
          <div class="grid2" style="gap:0;min-height:230px">
            <div class="md" style="padding:12px 16px;border-right:1px solid rgba(45,58,79,.6)">## Am Vortag
- Zimmerliste der Gruppe in EMMA prüfen
- Karten codieren und beschriften

## Bei der Ankunft
1. Umschläge an die Reiseleitung geben
2. **Frühstückszeiten** erklären</div>
            <div style="padding:12px 16px;background:#fafaf9;color:#1e293b;border-radius:0 0 12px 0;font-size:14px;line-height:1.5">
              <div style="font-size:18px;font-weight:600;margin-bottom:6px">Am Vortag</div>
              <ul style="margin:0 0 10px;padding-left:22px"><li>Zimmerliste der Gruppe in EMMA prüfen</li><li>Karten codieren und beschriften</li></ul>
              <div style="font-size:18px;font-weight:600;margin-bottom:6px">Bei der Ankunft</div>
              <ol style="margin:0;padding-left:22px"><li>Umschläge an die Reiseleitung geben</li><li><b>Frühstückszeiten</b> erklären</li></ol>
            </div>
          </div>
        </div>
        <div class="row g12"><span class="btn" data-pin="E" data-at="l">Save guide</span><span class="btn out">Delete</span><span class="t14" style="color:#fcd34d">Unsaved changes</span></div>
      </div>
    </div>
  </main>
</div>
---
A: Beginnt eine neue Anleitung.
B: Der Titel. Ohne Titel kannst du nicht speichern.
C: Mit Häkchen sieht das Team die Anleitung.
D: Links schreibst du, rechts siehst du das Ergebnis.
E: Speichert die Anleitung.
```

Ohne Häkchen bei «Published» (C) ist die Anleitung ein Entwurf. In der Liste steht dann «Draft», und das Team sieht sie nicht. Setz das Häkchen, wenn sie fertig ist, und speichere noch einmal.

## Den Text gestalten

Unter «Body (Markdown)» gestaltest du den Text mit ein paar einfachen Zeichen. Die Vorschau rechts zeigt sofort, wie es aussieht.

| Du schreibst | Das Team sieht |
| --- | --- |
| `## Am Vortag` | Einen Zwischentitel. Beim Lesen steht er auch rechts unter «Auf dieser Seite». |
| `**wichtig**` | Das Wort fett gedruckt. |
| `- Karten codieren` | Einen Punkt in einer Aufzählung. |
| `1. Umschläge verteilen` | Einen Schritt in einer nummerierten Liste. |

## Anleitungen ordnen und veröffentlichen

- **Reihenfolge.** «Sort order» bestimmt, wo die Anleitung steht: kleinere Zahl zuerst. Bei gleicher Zahl ordnet PrizeBern nach dem Titel.
- **Veröffentlichen.** Setz das Häkchen bei «Published» und klicke auf «Save guide». Das «Draft» in der Liste verschwindet.
- **Verstecken.** Entferne das Häkchen und speichere. Die Anleitung bleibt erhalten, das Team sieht sie aber nicht mehr.

> **Tipp:** Nummeriere in Zehnerschritten, also 10, 20, 30. Dann kannst du später eine Anleitung dazwischen schieben, ohne alle anderen zu ändern.

## Eine Anleitung ändern oder löschen

Zum Ändern klickst du links unter «All guides» auf die Anleitung, änderst Felder oder Text und klickst auf «Save guide». Solange du nicht gespeichert hast, steht neben den Knöpfen „Unsaved changes“.

1. **Löschen beginnen.** Wähle die Anleitung und klicke unten auf «Delete».
2. **Lesen.** Ein roter Kasten fragt „Delete this guide?“ und warnt „This cannot be undone.“
3. **Bestätigen.** Klicke im Kasten auf «Delete». Mit «Cancel» brichst du ab.

> **Wichtig:** Eine gelöschte Anleitung ist weg und lässt sich nicht zurückholen. Willst du sie nur verstecken, entferne das Häkchen bei «Published».

## Die gedruckten Anleitungen

Die PDF-Anleitungen oben auf der Seite entstehen zusammen mit der App. Neue und geänderte PDFs kommen mit dem nächsten Update der App auf die Seite.

- **Nicht hochladen.** Auf der Website kannst du PDFs weder hochladen noch ändern oder löschen. Im Editor «Guides» erscheinen sie nicht.
- **Änderung wünschen.** Fehlt eine Anleitung oder ist sie veraltet, sag es der Person, die die App betreut. Nach dem nächsten Update steht die neue Fassung auf der Seite.
- **Was die Karte zeigt.** Titel, Kurztext, für wen die Anleitung ist und wie viele Seiten sie hat.

## Festlegen, wer welche PDF sieht

Admins sehen immer alle PDF-Anleitungen. Für alle anderen legst du fest, welche Rolle welche Anleitung sieht. Anleitungen für Admins sind zu Beginn nur für Admins sichtbar.

1. **Seite öffnen.** Klicke in der linken Leiste auf «Anleitungen: Zugriff». Jede Zeile ist eine Anleitung, jede Spalte eine Rolle.
2. **Häkchen setzen.** Ein Häkchen heisst: Diese Rolle sieht die Anleitung. «Alle» heisst: jede Person, auch in Rollen, die später dazukommen. Das Häkchen in der Zeile eines Themas ändert alle Anleitungen dieses Themas auf einmal.
3. **Speichern.** Klicke oben rechts auf «Speichern». Mit «Standard» setzt du eine Anleitung auf den Anfangszustand zurück.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| «Save guide» lässt sich nicht anklicken. | Das Feld «Title» ist leer. Trag einen Titel ein. |
| Das Team sieht deine Anleitung nicht. | Setz das Häkchen bei «Published» und klicke auf «Save guide». In der Liste darf kein «Draft» mehr stehen. |
| Die Frage „You have unsaved changes. Discard them?“ erscheint. | Du hast noch nicht gespeichert. Willst du die Änderungen behalten, brich ab und klicke zuerst auf «Save guide». |
| „Die Anleitung konnte nicht geöffnet werden. Bitte versuche es noch einmal.“ | Noch einmal auf die Karte klicken. Klappt es weiter nicht, die Seite neu laden. |
| Eine PDF-Anleitung fehlt oder ist veraltet. | Sag es der Person, die die App betreut. Hochladen kannst du sie nicht. |
| Jemand sieht eine PDF-Anleitung nicht. | Prüfe unter «Anleitungen: Zugriff», ob eine Rolle der Person ein Häkchen hat. |

## Häufige Fragen

### Kann ich eine eigene PDF auf die Seite stellen?

Nein. Schreib den Inhalt als Anleitung im Editor, oder gib die PDF der Person, die die App betreut.

### Wer sieht meine Anleitung?

Alle, die die Seite «Anleitungen» öffnen können, sobald die Anleitung veröffentlicht ist. Entwürfe siehst nur du und andere Admins im Editor.

### Wird meine Anleitung gefunden, wenn jemand sucht?

Ja. Die Suche auf der Seite «Anleitungen» findet Titel, Kurztext und Kategorie. Den Text selbst durchsucht sie nicht. Schreib die wichtigsten Wörter deshalb in den Titel oder den Kurztext.
