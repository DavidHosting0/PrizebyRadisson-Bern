---
code: PUZ-02
title: Ein Ticket lesen
subtitle: Alle E-Mails eines Tickets an einem Ort. Daneben steht, was der Gast will und wie du seine Reservierung findest.
topic: puzzel
audience: Rezeption
where: Linke Leiste › «Postfach» › «Puzzel-Tickets» › ein Ticket
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Puzzel, Ticket, Ticket öffnen, Verlauf, E-Mail, E-Mails neu laden, Original anzeigen, Früheren Verlauf anzeigen, Anhang, Aufgabe, Zusammenfassung, Dringlichkeit, Es fehlt noch, Reservierung finden, Reservierungsnummer, Rechnungsnummer, Buchungsnummer, kopieren, Neu auswerten, Übernehmen, Zuständig, In Puzzel öffnen
related: PUZ-01, PUZ-03, PUZ-04
---

Klickst du in der Ticketliste auf ein Ticket, öffnet sich der ganze Verlauf: links die E-Mails, rechts eine Zusammenfassung. So siehst du schnell, worum es geht und welche Reservierung gemeint ist, ohne Puzzel zu öffnen.

## In Kürze

- Links stehen die E-Mails, die älteste oben, die neueste unten.
- Rechts steht, was der Gast will und welche Angaben zur Reservierung in den E-Mails stehen.
- Die Zusammenfassung schreibt die K.I. Prüfe Nummern und Daten immer in der E-Mail selbst.

## So ist ein Ticket aufgebaut

```screen
title: Ein Gast möchte seine Rechnung auf die Firma ausgestellt haben
url: /r/puzzle/…
cover: ja
width: 1360
height: 680
---
<style>.scr-vp .pk-card{border:1px solid #2d3a4f;background:#1a2332;border-radius:8px}.scr-vp .pk-h{display:flex;justify-content:space-between;align-items:center;padding:12px 16px 4px;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8}.scr-vp .pk-b{padding:4px 16px 16px;font-size:14px}.scr-vp .pk-chip{display:inline-block;border-radius:4px;padding:2px 6px;font-size:12px;background:rgba(255,255,255,.08);color:#e2e8f0}.scr-vp .pk-rows{display:grid;grid-template-columns:108px 1fr;gap:8px 12px;font-size:14px}.scr-vp .pk-rows .l{color:#94a3b8}.scr-vp .pk-rows .v{color:#e2e8f0}.scr-vp .pk-link{color:#85b7eb;font-size:14px}.scr-vp .pk-btn{display:inline-flex;align-items:center;gap:6px;border:1px solid #2d3a4f;border-radius:8px;padding:6px 12px;font-size:14px;color:#fff;white-space:nowrap}.scr-vp .pk-mail{border:1px solid #2c4767;background:#17243a;border-radius:8px}.scr-vp .pk-mail.h{border-color:#2d3a4f;background:#151e2b}.scr-vp .pk-tag{display:inline-block;border-radius:4px;padding:1px 6px;font-size:11px;font-weight:500;text-transform:uppercase;letter-spacing:.04em;background:rgba(43,90,140,.4);color:#9cc5f0}.scr-vp .pk-tag.h{background:rgba(255,255,255,.07);color:#94a3b8}.scr-vp .pk-fold{display:flex;align-items:center;gap:12px;padding:10px 16px;font-size:14px}.scr-vp .pk-fold .n{width:150px;flex:none;color:#e2e8f0;font-weight:500}.scr-vp .pk-fold .sn{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:#94a3b8}.scr-vp .pk-fold .d{flex:none;font-size:12px;color:#94a3b8}.scr-vp .pk-step{display:grid;grid-template-columns:20px 120px 1fr;gap:8px;padding:8px 16px;font-size:14px;border-top:1px solid rgba(45,58,79,.6)}.scr-vp .pk-dot{display:inline-block;width:8px;height:8px;border-radius:50%}</style>
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra on"><i data-i="AreaIconInbox"></i>Postfach<b class="rb" style="background:#3b6fa0">4</b></div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">So., 13. Dez. · Frühschicht</div><div class="desk-c"><div><b>9</b><span>Anreisen</span></div><div><b>12</b><span>Abreisen</span></div><div><b>61</b><span>Im Haus</span></div></div></div>
    <div class="pa-t">Postfach</div><div class="pa-s">Team-Chat und Gäste-E-Mails</div>
    <div class="pl"><div class="pi">Chat</div><div class="pi on">Puzzel-Tickets<span class="cnt blue">4</span></div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Rechnung auf Firma, bitte</div><div class="hd-s">#2904183 · Offen · Rechnungen</div></div>
      <div class="row g8"><span class="btn out sm"><i data-i="chevron-left"></i>Tickets</span><span class="btn out sm">In Puzzel öffnen ↗</span><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div class="row top" style="flex:1;align-items:stretch">
      <section class="col" style="flex:1;min-width:0;padding:24px;gap:10px">
        <div class="row between"><span data-pin="A" data-at="r" style="display:inline-block;font-size:14px;font-weight:500;color:#f1f5f9">Verlauf<span style="font-weight:400;color:#94a3b8;margin-left:8px">3 E-Mails</span></span><span class="pk-link">E-Mails neu laden</span></div>
        <div class="pk-mail pk-fold"><span class="pk-tag">Gast</span><span class="n">Martin Huber</span><span class="sn">Guten Tag, könnten Sie mir bitte die Rechnung für meinen Aufenthalt vom 8. bis 10. Dezember senden? …</span><span class="d">09.12.2026, 11:05</span></div>
        <div class="pk-mail h pk-fold"><span class="pk-tag h">Hotel</span><span class="n">Rezeption</span><span class="sn">Guten Tag Herr Huber, gerne senden wir Ihnen die Rechnung im Anhang. Freundliche Grüsse …</span><span class="d">10.12.2026, 08:40</span></div>
        <div class="pk-mail" style="padding:16px 20px">
          <div class="row between top"><div class="row g8"><span class="pk-tag">Gast</span><span style="font-weight:500;color:#f1f5f9">Martin Huber</span><span class="mut">m.huber@example.com</span></div><span style="font-size:12px;color:#94a3b8">12.12.2026, 16:20</span></div>
          <div class="col" style="gap:10px;margin-top:12px;font-size:14.5px;line-height:1.55;color:#f1f5f9">
            <div>Guten Tag</div>
            <div>Vielen Dank für die Rechnung. Könnten Sie sie bitte auf unsere Firma ausstellen?<br>Muster AG, Bahnhofstrasse 1, 3011 Bern</div>
            <div>Meine Reservierung war 0178123488.</div>
            <div>Freundliche Grüsse<br>Martin Huber</div>
          </div>
          <div style="margin-top:14px"><span style="display:inline-block;border:1px solid #2d3a4f;border-radius:6px;padding:1px 8px;font-size:12px;color:#94a3b8">••• Früheren Verlauf anzeigen</span></div>
          <div style="margin-top:12px"><span class="pk-link">Original anzeigen</span></div>
        </div>
        <div style="border:1px solid #2c4767;background:#141e2d;border-radius:8px">
          <div class="row between" style="padding:10px 16px"><div class="row g8"><span data-pin="B" data-at="l" style="display:inline-block;font-weight:500;color:#f1f5f9">Vorbereitete Antwort</span><span style="border-radius:4px;padding:2px 6px;font-size:12px;font-weight:500;background:rgba(201,138,50,.15);color:#f3d19b">Rechnung fehlt</span><span style="font-size:12px;color:#94a3b8">Mit Rechnung · Deutsch</span></div><span style="font-size:12px;color:#94a3b8">wird nicht automatisch gesendet</span></div>
          <div class="pk-step"><span style="color:#5dcaa5">✓</span><span class="mut">Anfrage</span><span style="color:#e2e8f0">Rechnung auf Muster AG ausstellen</span></div>
          <div class="pk-step"><span style="color:#5dcaa5">✓</span><span class="mut">Reservierung</span><span style="color:#e2e8f0">Eindeutig über Reservierungsnummer</span></div>
        </div>
      </section>
      <aside class="col" style="width:352px;flex:none;background:#141c28;border-left:1px solid #2d3a4f;padding:20px;gap:12px">
        <div class="pk-card">
          <div class="pk-h"><span data-pin="C" data-at="t" style="display:inline-block">In Puzzel</span></div>
          <div class="pk-b col" style="gap:12px">
            <div class="row g8"><span class="pk-btn">Übernehmen</span><span class="pk-btn">Antworten</span></div>
            <div class="row g8"><span class="inp" style="flex:1;min-height:34px;border-radius:8px;font-size:14px;justify-content:space-between">Offen<span class="mut">▾</span></span><span class="pk-btn">Ändern</span></div>
          </div>
        </div>
        <div class="pk-card">
          <div class="pk-h"><span data-pin="D" data-at="t" style="display:inline-block">Aufgabe</span></div>
          <div class="pk-b">
            <div style="font-size:15px;font-weight:500;color:#f1f5f9">Rechnung auf Firma ausstellen</div>
            <div class="row g8" style="margin-top:8px;gap:6px"><span class="pk-chip">Rechnungskorrektur</span><span class="pk-chip">Dringlichkeit: Normal</span></div>
            <div style="margin-top:12px;color:#cbd5e1;line-height:1.55">Martin Huber möchte die Rechnung für seinen Aufenthalt vom 8. bis 10.12. auf die Muster AG ausgestellt haben.</div>
            <div style="margin-top:12px;padding-top:8px;border-top:1px solid #2d3a4f;font-size:12px;color:#94a3b8">Automatisch ausgewertet, 12.12., 16:24 · <span style="color:#85b7eb">Neu auswerten</span></div>
          </div>
        </div>
        <div class="pk-card">
          <div class="pk-h"><span data-pin="E" data-at="t" style="display:inline-block">Reservierung finden</span></div>
          <div class="pk-b">
            <div class="row g8" style="margin-bottom:10px;color:#f1f5f9"><span class="pk-dot" style="background:#5dcaa5"></span>Eindeutig über Reservierungsnummer</div>
            <div class="pk-rows"><span class="l">Gast</span><span class="v" style="font-weight:500;color:#f1f5f9">Martin Huber</span><span class="l">Reservierung</span><span class="v" style="font-family:monospace">0178123488 <span class="mut"><i data-i="IconClipboard" class="s12"></i></span></span><span class="l">Aufenthalt</span><span class="v">08.12. – 10.12.2026 <span class="mut">· 2 Nächte</span></span></div>
          </div>
        </div>
      </aside>
    </div>
  </main>
</div>
---
A: Die E-Mails des Tickets, die neueste unten.
B: Die Antwort, die die K.I. vorbereitet hat (siehe PUZ-03).
C: Übernehmen, antworten und den Status ändern.
D: Was der Gast will und was zu tun ist.
E: Die Angaben, mit denen du die Reservierung findest.
```

## Die E-Mails lesen

E-Mails des Gastes haben einen blauen Rahmen und das Schild **Gast**. Antworten des Hotels sind grau und tragen das Schild **Hotel**. Die neueste E-Mail und die neueste E-Mail des Gastes sind aufgeklappt. Ältere E-Mails zeigen nur eine Zeile.

| Was du anklickst | Was passiert |
| --- | --- |
| Eine zugeklappte E-Mail | Sie klappt auf. Der Pfeil oben rechts klappt sie wieder zu. |
| «Ganzen Text anzeigen» | Eine lange E-Mail erscheint ganz. |
| «Früheren Verlauf anzeigen» | Der ältere Text erscheint, den der Gast unter seine E-Mail zitiert hat. |
| «Original anzeigen» | Die E-Mail erscheint so, wie sie gesendet wurde. Bilder und Links bleiben gesperrt. |
| «E-Mails neu laden» | PrizeBern holt die E-Mails dieses Tickets noch einmal aus Puzzel. |
| «In Puzzel öffnen» oben rechts | Dasselbe Ticket öffnet sich in Puzzel, in einem neuen Tab. Dort siehst du auch die Anhänge des Gastes. |

## Was der Gast will

Die K.I. liest alle E-Mails und schreibt im Kasten **Aufgabe** auf, was zu tun ist. Im Kasten **Reservierung finden** sammelt sie alles, womit du die Buchung in EMMA findest.

```screen
title: Ein Gast braucht die Rechnung seiner Booking.com-Buchung auf seine Firma
device: bare
width: 820
height: 392
---
<style>.scr-vp .pk-card{border:1px solid #2d3a4f;background:#1a2332;border-radius:8px}.scr-vp .pk-h{display:flex;justify-content:space-between;align-items:center;padding:12px 16px 4px;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8}.scr-vp .pk-b{padding:4px 16px 16px;font-size:14px}.scr-vp .pk-chip{display:inline-block;border-radius:4px;padding:2px 6px;font-size:12px;background:rgba(255,255,255,.08);color:#e2e8f0}.scr-vp .pk-rows{display:grid;grid-template-columns:108px 1fr;gap:8px 12px;font-size:14px}.scr-vp .pk-rows .l{color:#94a3b8}.scr-vp .pk-rows .v{color:#e2e8f0}.scr-vp .pk-dot{display:inline-block;width:8px;height:8px;border-radius:50%;flex:none}</style>
<div class="row top" style="background:#141c28;padding:24px 28px 28px;gap:20px;align-items:flex-start">
  <div class="pk-card" style="width:352px;flex:none">
    <div class="pk-h">Aufgabe</div>
    <div class="pk-b">
      <div><span data-pin="A" data-at="r" style="display:inline-block;font-size:15px;font-weight:500;color:#f1f5f9">Rechnung auf Firma ausstellen</span></div>
      <div class="row" style="margin-top:8px;gap:6px"><span class="pk-chip">Rechnungskorrektur</span><span class="pk-chip" data-pin="B" data-at="r" style="background:rgba(201,138,50,.15);color:#f3d19b">Dringlichkeit: Hoch</span></div>
      <div style="margin-top:12px;color:#cbd5e1;line-height:1.55">Lukas Meier braucht die Rechnung seiner Buchung über Booking.com auf seine Firma. Er fragt zum zweiten Mal nach.</div>
      <div style="margin-top:12px;padding-top:12px;border-top:1px solid #2d3a4f">
        <div style="font-weight:500;color:#f1f5f9">Rechnung auf Alpen Consulting GmbH</div>
        <div style="font-size:12px;color:#94a3b8">Rechnung korrigieren</div>
        <div style="margin-top:6px"><span class="mut">Firma: </span><span style="color:#f1f5f9">Alpen Consulting GmbH</span></div>
      </div>
      <div data-pin="C" data-at="r" style="margin-top:12px;border:1px solid rgba(201,138,50,.3);background:rgba(201,138,50,.1);border-radius:6px;padding:8px 12px">
        <div style="font-size:12px;font-weight:500;color:#f3d19b">Es fehlt noch</div>
        <div style="margin-top:2px;color:#e2e8f0">• Vollständige Firmenadresse</div>
      </div>
    </div>
  </div>
  <div class="pk-card" style="width:352px;flex:none">
    <div class="pk-h">Reservierung finden</div>
    <div class="pk-b">
      <div class="row top g8" style="margin-bottom:10px;color:#f1f5f9"><span class="pk-dot" style="background:#85b7eb;margin-top:6px"></span><span data-pin="D" data-at="r" style="display:inline-block">Sehr wahrscheinlich über<br>Buchungsnummer der Plattform</span></div>
      <div class="pk-rows"><span class="l">Gast</span><span class="v" style="font-weight:500;color:#f1f5f9">Lukas Meier</span><span class="l">Buchungsnr.</span><span class="v"><span style="font-family:monospace">4821736590</span> <span data-pin="E" data-at="r" style="display:inline-block;color:#94a3b8"><i data-i="IconClipboard" class="s12"></i></span><span style="display:block;font-size:12px;color:#94a3b8">Booking.com</span></span><span class="l">Aufenthalt</span><span class="v">05.12. – 07.12.2026 <span class="mut">· 2 Nächte</span></span><span class="l">Firma</span><span class="v">Alpen Consulting GmbH</span></div>
    </div>
  </div>
</div>
---
A: Was zu tun ist, in einer Zeile.
B: Wie eilig es ist.
C: Was in den E-Mails noch fehlt.
D: Wie sicher die Angaben zur Reservierung führen.
E: Kopiert die Nummer.
```

## Die Reservierung finden

1. **Zeile mit dem Punkt lesen.** Sie steht oben im Kasten «Reservierung finden» und sagt, wie sicher die Angaben zur Reservierung führen.
2. **Nummer kopieren.** Klicke auf das kleine Symbol neben der Reservierungs-, Rechnungs- oder Buchungsnummer.
3. **In EMMA suchen.** Füge die Nummer in EMMA ein und öffne die Reservierung.
4. **Vergleichen.** Prüfe Name und Aufenthalt mit den Angaben im Ticket.

| Punkt | Bedeutung |
| --- | --- |
| {#5DCAA5} Eindeutig über … | Reservierungs- oder Rechnungsnummer. Sie führt genau zu einer Reservierung. |
| {#85B7EB} Sehr wahrscheinlich über … | Buchungsnummer der Plattform, oder Name bzw. Zimmer mit dem Datum der Anreise. |
| {#F3D19B} Nicht eindeutig, nur über … | Nur der Name oder die Firma. Es kommen mehrere Reservierungen in Frage, du wählst selbst. |

## Zeigen, dass du dran bist

Damit niemand dasselbe Ticket gleichzeitig bearbeitet, übernimmst du es, bevor du anfängst.

1. **Übernehmen.** Klicke im Kasten «In Puzzel» auf «Übernehmen».
2. **Warten.** Darunter erscheint ein Eintrag „Übernehmen“, erst mit «Wartet», nach ein paar Sekunden mit «Ausgeführt».
3. **Prüfen.** Im Kasten «Ticket» steht jetzt bei «Zuständig» das Puzzel-Konto des Hotels und darunter „übernommen von“ mit deinem Namen.

Im Kasten «Ticket» siehst du auch die Fristen aus Puzzel. Ist «Antwort bis» abgelaufen, steht die Zeit rot mit **überfällig** da.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Oben steht „In Puzzel gibt es neuere Aktivität.“ | Klicke daneben auf «E-Mails neu laden». |
| Oben steht „Ältere E-Mails sind nur in Puzzel sichtbar.“ | Klicke daneben auf «In Puzzel öffnen» und lies sie dort. |
| Bei «Aufgabe» steht „Noch nicht ausgewertet.“ | Klicke darunter auf «Auswerten». Kurz darauf steht die Zusammenfassung da. |
| Der Kasten «In Puzzel» fehlt. | Änderungen aus PrizeBern sind gerade ausgeschaltet. Übernimm und beantworte das Ticket direkt in Puzzel. |
| Die Zusammenfassung passt nicht zur E-Mail. | Die E-Mail gilt. Klicke bei «Aufgabe» auf «Neu auswerten». |

## Häufige Fragen

### Wann liest die K.I. ein Ticket?

Neue Tickets liest sie, sobald PrizeBern sie aus Puzzel holt. Ältere Tickets liest sie, wenn jemand sie öffnet. Kommt eine neue E-Mail dazu, liest sie das Ticket noch einmal.

### Kann sich die K.I. irren?

Ja. Sie kann eine Zahl oder einen Namen falsch zuordnen. Prüfe Reservierungs- und Rechnungsnummern immer in der E-Mail und in EMMA, bevor du etwas änderst.

### Was bedeutet «Dringlichkeit»?

Die K.I. schätzt, wie eilig es ist. **Kritisch** heisst zum Beispiel: heute nötig, der Gast ist noch im Haus oder es gibt eine rechtliche Frist. **Hoch** heisst: eine enge Frist oder der Gast fragt schon wieder nach.

### Warum steht bei «Zuständig» nicht mein Name?

PrizeBern arbeitet in Puzzel mit einem gemeinsamen Konto des Hotels. Wer das Ticket in PrizeBern übernommen hat, steht darunter bei „übernommen von“.
