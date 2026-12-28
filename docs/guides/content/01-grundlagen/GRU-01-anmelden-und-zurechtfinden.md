---
code: GRU-01
title: Anmelden und zurechtfinden
subtitle: So meldest du dich bei PrizeBern an und findest dich am Computer, auf dem Tablet und auf dem Handy zurecht.
topic: grundlagen
audience: Rezeption, Housekeeping, Küche, Technik
where: prizebern.com
device: Computer, Tablet, Handy
version: 1.0
updated: 2026-12-28
keywords: Anmelden, Login, Passwort, Benutzername, E-Mail, Abmelden, Seitenleiste, Bereiche, Navigation, Suche, Strg+K, Sprache, Benachrichtigungen, Glocke, Profilfoto, Profil & Einstellungen, Mobile view, Desktop-Ansicht, App installieren, Home-Bildschirm, Push
related: GRU-03, GST-01, GST-03
---

PrizeBern ist die Website des Hotels für Rezeption, Housekeeping, Küche und Technik. Du meldest dich mit deiner E-Mail-Adresse an und landest direkt in deinem Arbeitsbereich. Diese Anleitung zeigt, wie du dich anmeldest und wo du was findest.

## In Kürze

- Du meldest dich auf prizebern.com mit deiner E-Mail-Adresse und deinem Passwort an.
- Am Computer wählst du links in der Leiste einen Bereich und daneben die Seite.
- Auf Handy und Tablet wechselst du die Seiten mit der Leiste unten.

## Wo du PrizeBern benutzt

PrizeBern läuft im Browser. Du musst nichts installieren. Wie die Seiten aussehen, hängt vom Gerät ab:

| Gerät | Wer meistens damit arbeitet | So wechselst du die Seiten |
| --- | --- | --- |
| Computer | Rezeption, Supervisoren | Leiste am linken Rand |
| Tablet | Küche | Leiste unten in der Mitte |
| Handy | Housekeeping, Technik | Leiste unten |

## Anmelden

1. **Seite öffnen.** Öffne prizebern.com im Browser. Du siehst die Anmeldeseite.
2. **E-Mail-Adresse eingeben.** Tippe ins Feld «Benutzername» (A) deine E-Mail-Adresse.
3. **Passwort eingeben.** Tippe dein Passwort ins Feld «Passwort».
4. **Anmelden.** Klicke auf «Anmelden» (C). Du landest auf der ersten Seite deines Bereichs.

```screen
title: Die Anmeldeseite von PrizeBern
url: /login
width: 1100
height: 600
---
<div class="row" style="min-height:600px;align-items:stretch">
  <div style="width:44%;flex:none;padding:40px;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(0deg,#1a2332 0%,rgba(26,35,50,.8) 45%,rgba(26,35,50,.45) 100%),linear-gradient(135deg,#6b7f99 0%,#3c4e66 45%,#25344a 100%)">
    <div class="ph-logo">prize<small>BY RADISSON</small></div>
    <div><div style="font-size:32px;font-weight:600;line-height:1.2;color:#fff">Prize by Radisson Bern</div><div class="t16 mut mt16" style="max-width:340px;line-height:1.5">Mitarbeiter-Anmeldung für Housekeeping, Rezeption und Betrieb.</div></div>
    <div class="t12 mut">Sicherer Zugang nur für autorisiertes Personal.</div>
  </div>
  <div class="grow" style="background:var(--pn);display:flex;align-items:center;justify-content:center">
    <div style="width:400px">
      <div class="t13 b mut" style="letter-spacing:.14em;text-transform:uppercase">Beta Testversion</div>
      <div style="font-size:26px;font-weight:600;color:#fff;margin-top:24px">Anmelden</div>
      <div class="t14 mut mt8">Willkommen zurück</div>
      <div class="field" style="margin-top:32px"><span class="t14 mut">Benutzername</span><div class="inp" data-pin="A" data-at="in" style="min-height:48px;background:rgba(255,255,255,.05)">lea.beispiel@example.com</div></div>
      <div class="field" style="margin-top:20px"><span class="t14 mut">Passwort</span><div class="inp" style="min-height:48px;background:rgba(255,255,255,.05);letter-spacing:.2em">••••••••</div></div>
      <div class="row between" style="margin-top:20px"><span class="chk on mut" data-pin="B" data-at="r">Benutzername merken</span><span class="t14" style="color:rgba(148,163,184,.7)">Contact admin for access</span></div>
      <span class="btn full" data-pin="C" data-at="in" style="min-height:50px;margin-top:24px">Anmelden</span>
      <div class="t12 mut" style="margin-top:24px;text-decoration:underline">App auf dem Handy installieren</div>
    </div>
  </div>
</div>
---
A: Hier kommt deine E-Mail-Adresse hin.
B: Merkt sich deine E-Mail-Adresse auf diesem Gerät.
C: Meldet dich an.
```

> **Tipp:** Mit «Benutzername merken» (B) steht deine E-Mail-Adresse beim nächsten Mal schon im Feld. Das Passwort merkt sich PrizeBern nicht.

## Am Computer: die linke Leiste

Am Computer arbeiten die Rezeption und die Supervisoren mit der Leiste am linken Rand. Ganz links stehen die Bereiche, daneben die Seiten des Bereichs, den du gerade offen hast.

```screen
title: Die linke Leiste der Rezeption mit dem Bereich «Gäste»
url: /r/arrivals
cover: ja
width: 1200
height: 640
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra on" data-pin="A"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service<span class="rb">3</span></div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Postfach<span class="rb">2</span></div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
    <div class="rail-foot"><span class="sq"><i data-i="IconBell"></i></span><span class="sq"><i data-i="IconSettings"></i></span><span class="sq" style="background:none"><i data-i="IconChevronLeft"></i></span></div>
  </nav>
  <aside class="panel" style="position:relative">
    <div class="desk"><div class="desk-d">Sa., 12. Dez. · Frühschicht</div><div class="desk-c"><div><b>8</b><span>Anreisen</span></div><div><b>11</b><span>Abreisen</span></div><div><b>64</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Gäste</div><div class="pa-s">Anreise, Aufenthalt und Buchungen</div>
    <div class="pl" data-pin="C" data-at="r"><div class="pi on">Anreisen <span class="cnt">8</span></div><div class="pi">Zimmer-Vorschläge</div><div class="pi">Im Haus <span class="cnt">64</span></div><div class="pi">Reservierungen</div></div>
    <div class="pu"><div class="pu-n">Lea Beispiel</div><div class="pu-e">lea.beispiel@example.com</div><div class="pu-o"><span data-pin="E" data-at="r">Abmelden</span></div></div>
    <span data-pin="B" data-at="c" style="position:absolute;left:236px;top:46px"></span>
    <span data-pin="D" data-at="c" style="position:absolute;left:26px;top:520px"></span>
  </aside>
  <main class="mn">
    <header class="hd">
      <div style="padding-left:40px"><div class="hd-t">Anreisen</div><div class="hd-s">Zuletzt synchronisiert 07:42:10</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn out mut sm">Mobile view</span><span class="btn">Jetzt synchronisieren</span></div>
    </header>
    <div class="bd" style="padding-left:64px">
      <div class="row g12"><div class="card" style="min-width:120px;padding:12px 16px"><div class="flbl">Anreisen</div><div class="t24 b white mt4">8</div></div><div class="card" style="min-width:120px;padding:12px 16px"><div class="flbl">In Liste</div><div class="t24 b white mt4">8</div></div></div>
      <div class="card flush mt24">
        <div style="padding:12px 16px;border-bottom:1px solid var(--bd6)"><div class="inp ph" style="min-height:40px">Gast, Res.-Nr., Zimmer…</div></div>
        <table class="tbl">
          <thead><tr><th>Gast</th><th>Res.</th><th>Zimmer</th><th>An / Ab</th><th>Typ</th></tr></thead>
          <tbody>
            <tr><td>Anna Keller</td><td>0178123401</td><td style="color:#fff">208</td><td>2026-12-12 → 2026-12-14</td><td>Standard</td></tr>
            <tr><td>Emma Fischer</td><td>0178123402</td><td style="color:#fff">315</td><td>2026-12-12 → 2026-12-13</td><td>Standard</td></tr>
            <tr><td>Jonas Weber</td><td>0178123403</td><td style="color:#fff">—</td><td>2026-12-12 → 2026-12-15</td><td>Corner</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: Die Bereiche. Eine rote Zahl heisst: Hier wartet etwas.
B: Datum, Schicht und die Zahlen des Tages. Ein Klick auf eine Zahl öffnet die Liste.
C: Die Seiten des offenen Bereichs.
D: Benachrichtigungen und «Profil & Einstellungen».
E: Meldet dich ab.
```

So arbeitest du mit der Leiste:

- **Bereich wählen.** Klicke links auf einen Bereich (A). PrizeBern öffnet die Seite, die du dort zuletzt offen hattest.
- **Seite wählen.** Klicke daneben auf eine Seite (C). Die helle Zeile ist die Seite, die du gerade siehst.
- **Platz schaffen.** Der Pfeil ganz unten links klappt die Seitenliste ein und wieder aus.
- **Abmelden.** Klicke unten unter deinem Namen auf «Abmelden» (E).

Du siehst nur die Bereiche, die du für deine Arbeit brauchst. Bei der Rezeption sind das zum Beispiel:

| Bereich | Was du dort findest |
| --- | --- |
| «Start» | Tagesübersicht und Lage in Bern |
| «Gäste» | Anreisen, Gäste im Haus und Reservierungen (siehe GST-01) |
| «Arrival Check» | Reservierungen vor der Anreise prüfen (siehe GST-02) |
| «Service» | Wünsche und Anliegen der Gäste |
| «Zimmer» | Zustand der Zimmer, Grundriss und Schäden |
| «Postfach» | Team-Chat und Gäste-E-Mails |
| «Schicht» | Übergabe, Aufgaben, Schichtplan und Anleitungen |
| {orange} «Backup» | Erscheint nur, wenn EMMA ausfällt (siehe GST-05) |

Die Supervisoren haben dieselbe Leiste mit den Bereichen «Start», «Board», «Reinigung», «Zimmer», «Service», «Team» und «Vorgaben».

## Oben auf jeder Seite

Rechts oben stehen auf jeder Seite dieselben Knöpfe.

```screen
title: Die Knöpfe oben rechts
url: /r/arrivals
width: 1000
height: 124
---
<header class="hd" style="height:84px">
  <div><div class="hd-t">Anreisen</div><div class="hd-s">Zuletzt synchronisiert 07:42:10</div></div>
  <div class="row g16"><span class="btn out mut sm" data-pin="A" data-at="l"><i data-i="IconSearch"></i></span><span class="lang" data-pin="B" data-at="b">DE</span><span class="btn out mut sm" data-pin="C" data-at="b">Mobile view</span><span class="btn">Jetzt synchronisieren</span></div>
</header>
---
A: Sucht Gäste, Zimmer und Seiten.
B: Stellt die Sprache um.
C: Zeigt PrizeBern wie auf dem Handy.
```

- **Suche (A).** Findet Gäste, Zimmer und Seiten. Schneller geht es mit **Strg + K**.
- **Sprache (B).** Es gibt sieben Sprachen, darunter Deutsch und Englisch.
- **«Mobile view» (C).** Zeigt die Seiten wie auf dem Handy. «Desktop-Ansicht» bringt dich zurück.

Unten links in der Leiste stehen zwei weitere Knöpfe:

- **Glocke.** Deine Benachrichtigungen, zum Beispiel neue Anfragen oder Nachrichten im Chat.
- **Zahnrad.** Öffnet «Profil & Einstellungen» für dein Profilfoto und die Chrome-Erweiterung (siehe GST-03).

## Auf Handy und Tablet

Housekeeping, Technik und Küche arbeiten meistens auf dem Handy oder Tablet. Oben stehen dein Name, die Glocke und die Sprache. Unten wechselst du mit den Knöpfen zwischen den Seiten.

```screen
title: PrizeBern auf dem Handy im Housekeeping
device: phone
url: /h
---
<div class="ph-app">
  <div class="ph-hd"><div><div class="ph-logo">prize<small>BY RADISSON</small></div><div class="ph-user">Mira Muster</div></div><div class="row g8"><span class="sq" data-pin="A" data-at="l"><i data-i="IconBell"></i></span><span class="lang" data-pin="B" data-at="b">DE</span></div></div>
  <div class="ph-bd">
    <div class="sh">Meine Zimmer</div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b white">Zimmer 204</div><div class="t12 mut">Etage 2</div></div><span class="bdg s-dirty">Schmutzig</span></div>
      <div class="row g4 mt8"><span class="chip redd">Abreise heute</span><span class="chip green">Ausgecheckt</span></div>
      <div class="t14 mut mt12">Tippen zum Abschließen</div>
    </div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b white">Zimmer 207</div><div class="t12 mut">Etage 2</div></div><span class="bdg s-dirty">Schmutzig</span></div>
      <div class="t14 mut mt12">Tippen zum Abschließen</div>
    </div>
    <div class="sh mt8">Restanten</div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b white">Zimmer 311</div><div class="t12 mut">Etage 3</div></div><span class="btn xl">Fertig</span></div>
    </div>
  </div>
  <div class="tabbar"><div class="tb on" data-pin="C" data-at="t"><i data-i="IconRooms"></i>Zimmer</div><div class="tb"><i data-i="IconRequests"></i>Anfragen</div><div class="tb"><i data-i="IconChat"></i>Chat</div></div>
</div>
---
A: Deine Benachrichtigungen.
B: Stellt die Sprache um.
C: Die Seiten deines Bereichs.
```

Welche Knöpfe unten stehen, hängt von deiner Arbeit ab:

| Arbeit | Knöpfe unten |
| --- | --- |
| Housekeeping | «Zimmer», «Anfragen», «Chat» |
| Technik | «Wartung», «Zimmer», «Chat» |
| Küche | «Frühstück», «Forecast», «Chat». Die Leiste steht in der Mitte, weil die Küche mit dem Tablet arbeitet. |
| Rezeption mit «Mobile view» | «Anfragen», «Zimmer», «Chat», «Fundsachen». Oben steht «Desktop-Ansicht». |

## Die Glocke

Die Zahl an der Glocke zeigt, wie viele Benachrichtigungen du noch nicht gelesen hast. Ein Klick auf die Glocke öffnet die Liste.

- **«Aufgaben».** Anfragen, Schäden, Fundsachen und Ankündigungen.
- **«Chat».** Nachrichten aus dem Team-Chat.

Klickst du auf eine Benachrichtigung, springt PrizeBern direkt zum Eintrag und hebt ihn kurz hervor. Nach 30 Tagen verschwindet sie von selbst aus der Glocke.

## Als App aufs Handy holen

Auf dem Handy kannst du PrizeBern wie eine App auf den Startbildschirm legen. Dann öffnet es sich ohne Browserleiste, und du bekommst Benachrichtigungen mit Ton.

- **iPhone.** Öffne prizebern.com in Safari und melde dich an. Tippe auf «Teilen» (Quadrat mit Pfeil) und dann auf «Zum Home-Bildschirm».
- **Android.** Öffne prizebern.com in Chrome. Tippe im Banner auf «Jetzt installieren» oder im Menü ⋮ auf «App installieren».

Danach erscheint oben ein Banner mit «Benachrichtigungen aktivieren». Tippe darauf und erlaube die Benachrichtigungen. Mit ✕ schliesst du das Banner. Sind die Benachrichtigungen nach einer Woche noch aus, kommt es wieder.

> **Hinweis:** Auf dem iPhone kommen Töne nur, wenn du PrizeBern vom Home-Bildschirm aus öffnest und dort die Benachrichtigungen erlaubst.

Die Anleitung dazu findest du auch auf der Anmeldeseite unter «App auf dem Handy installieren».

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| „Anmeldung fehlgeschlagen. Benutzername und Passwort prüfen.“ | Prüfe die E-Mail-Adresse und ob die Feststelltaste an ist. Klappt es weiter nicht, bitte einen Admin um ein neues Passwort. |
| Eine Meldung, dass die API nicht erreichbar ist. | Prüfe die Internetverbindung und lade die Seite neu. Bleibt die Meldung, sag einem Admin Bescheid. |
| Die Seite zeigt lange nur „Laden…“. | Lade die Seite neu. Hilft das nicht, schliesse den Browser und öffne prizebern.com noch einmal. |
| Ein Bereich oder eine Seite fehlt. | Du siehst nur, was du für deine Arbeit brauchst. Fehlt dir etwas, frag deine Vorgesetzten oder einen Admin. |
| Auf dem Handy kommen keine Benachrichtigungen. | Lege PrizeBern als App auf den Startbildschirm und erlaube dort die Benachrichtigungen. Sind sie blockiert, steht oben im Banner, wo du sie erlaubst. |

## Häufige Fragen

### Ich habe mein Passwort vergessen. Was nun?

Ein Admin setzt dir ein neues Passwort. Selbst zurücksetzen kannst du es nicht.

### Ist mein Benutzername meine E-Mail-Adresse?

Ja. Ins Feld «Benutzername» kommt die E-Mail-Adresse, mit der dich der Admin angelegt hat.

### Darf ich «Benutzername merken» an einem gemeinsamen Computer anklicken?

Ja. PrizeBern merkt sich nur die E-Mail-Adresse, nicht das Passwort. Melde dich trotzdem ab, wenn du den Platz verlässt.

### Warum öffnet ein Klick auf «Gäste» nicht immer die erste Seite?

PrizeBern merkt sich pro Bereich, welche Seite du zuletzt offen hattest, und öffnet wieder diese.

### Wo stelle ich die Sprache um?

Am Computer oben rechts mit dem Sprachknopf, zum Beispiel «DE». Auf Handy und Tablet steht er oben rechts neben der Glocke.
