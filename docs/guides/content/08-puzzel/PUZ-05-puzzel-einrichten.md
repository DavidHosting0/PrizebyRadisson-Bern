---
code: PUZ-05
title: Puzzel einrichten
subtitle: Hier verbindest du PrizeBern mit dem Puzzel-Konto des Hotels, wählst die Teams und entscheidest, ob die Rezeption aus PrizeBern Tickets ändern und Antworten senden darf.
topic: puzzel
audience: Admins
where: Admin-Bereich › Linke Leiste › «Integrationen» › «Puzzle»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Puzzel, Puzzle, einrichten, Admin, Zugangsdaten ändern, Puzzel-Konto, 2FA-Schlüssel, Verbindung testen, Sitzung, Fehlversuche, Anmeldung pausiert, Teams, Aktionen, Aktionen in Puzzel erlauben, Senden ausschalten, Status ändern, Übernehmen, Wer was darf, See Puzzel, Open Puzzel tickets, Handle Puzzel tickets, Rollen, Synchronisation, Jetzt synchronisieren, Letzte Läufe, Auswertung, OpenAI-Schlüssel
related: PUZ-01, PUZ-02, PUZ-03, PUZ-04, ADM-04, ADM-02
---

Die Rezeption sieht die Puzzel-Tickets in PrizeBern, weil sich PrizeBern mit einem gemeinsamen Puzzel-Konto bei Puzzel anmeldet. Auf der Seite «Puzzel» hinterlegst du dieses Konto, wählst die Teams und schaltest Änderungen aus PrizeBern ein oder aus. Wie die Rezeption mit den Tickets arbeitet, steht in PUZ-01 bis PUZ-04.

## In Kürze

- Du trägst das Puzzel-Konto einmal ein und wählst die Teams. Danach holt PrizeBern die Tickets alle 15 Minuten von selbst.
- Ein Schalter entscheidet, ob die Rezeption aus PrizeBern Tickets übernehmen, den Status ändern und Antworten senden kann.
- Ist er aus, können alle weiter lesen. Geändert und geantwortet wird dann direkt in Puzzel.

## Bevor du startest

Halte E-Mail und Passwort des Puzzel-Kontos bereit, das PrizeBern benutzen soll. Hat das Konto eine Zwei-Faktor-Anmeldung, brauchst du auch den geheimen Schlüssel dazu. Du bekommst ihn als QR-Code, wenn du für das Konto eine Authenticator-App einrichtest.

## Was auf der Seite steht

Die Seite «Puzzel» hat vier Teile, von oben nach unten:

- **Verbindung.** Das Puzzel-Konto, mit dem sich PrizeBern anmeldet, und ob die Anmeldung klappt.
- **Teams.** Welche Puzzel-Teams die Rezeption in PrizeBern sieht.
- **Aktionen.** Ob die Rezeption aus PrizeBern Tickets ändern und Antworten senden darf, und wer welches Recht hat.
- **Synchronisation.** Wie oft PrizeBern die Tickets holt und wie die letzten Abgleiche gelaufen sind.

## Puzzel verbinden

1. **Seite öffnen.** Klicke in der linken Leiste unter «Integrationen» auf «Puzzle» (A). Die Seite heisst «Puzzel».
2. **Zugang eintragen.** Klicke bei «Verbindung» auf «Zugangsdaten ändern». Trage «E-Mail des Puzzel-Kontos», «Passwort» und, falls nötig, den «2FA-Schlüssel (Base32, optional)» ein.
3. **Speichern.** Klicke auf «Speichern». Passwort und Schlüssel zeigt PrizeBern danach nie wieder an.
4. **Testen.** Klicke auf «Verbindung testen» (B). Nach höchstens einer Minute steht daneben „Anmeldung erfolgreich.“
5. **Ersten Abgleich starten.** Klicke oben rechts auf «Jetzt synchronisieren» (E). Danach stehen unter «Teams» die Teams aus Puzzel.

```screen
title: Die Seite «Puzzel» mit Verbindung, Teams und dem Schalter für Aktionen
url: /a/puzzle
cover: ja
width: 1260
height: 690
---
<style>.scr-vp .asb{width:240px;flex:none;background:#1a2332;display:flex;flex-direction:column;border-right:1px solid rgba(45,58,79,.5)}.scr-vp .asb-h{padding:20px 16px;border-bottom:1px solid #2d3a4f}.scr-vp .asb-n{padding:16px 8px;display:flex;flex-direction:column;gap:20px}.scr-vp .asb-g{margin:0 0 8px;padding:0 12px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.12em;color:#94a3b8}.scr-vp .asb-i{position:relative;display:flex;align-items:center;gap:12px;padding:6px 12px;margin-bottom:2px;border-radius:8px;font-size:14px;font-weight:500;color:#94a3b8}.scr-vp .asb-i .bx{width:32px;height:32px;border-radius:6px;background:rgba(255,255,255,.05);display:inline-flex;align-items:center;justify-content:center}.scr-vp .asb-i.on{background:rgba(255,255,255,.08);color:#fff}.scr-vp .asb-i.on .bx{background:rgba(255,255,255,.15)}.scr-vp .asb-i.on::before{content:'';position:absolute;left:0;top:50%;margin-top:-10px;width:3px;height:20px;border-radius:0 3px 3px 0;background:rgba(255,255,255,.9)}.scr-vp .srow{display:grid;grid-template-columns:208px minmax(0,1fr);gap:16px;padding:24px 0;border-bottom:1px solid #2d3a4f}.scr-vp .srow h2{margin:0;font-size:14px;font-weight:500;color:#fff}.scr-vp .shint{margin-top:4px;font-size:12px;line-height:1.6;color:#94a3b8}.scr-vp .kv{display:grid;grid-template-columns:144px minmax(0,1fr);gap:12px;padding:4px 0;font-size:14px}.scr-vp .kv span:first-child{color:#94a3b8}.scr-vp .kv span:last-child{color:#e2e8f0}.scr-vp .pbtn{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:10px;border:1px solid #2d3a4f;font-size:14px;color:#fff}.scr-vp .pchk{display:inline-flex;align-items:center;gap:10px;padding:4px 0;font-size:14px}.scr-vp .pchk::before{content:'';width:16px;height:16px;border-radius:3px;border:1.5px solid #94a3b8;flex:none}.scr-vp .pchk.on::before{border-color:#3b6fa0;background:#3b6fa0 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.5l2.6 2.5L12 5.5' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 100% no-repeat}.scr-vp .gdot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:#3d9a6a}</style>
<div class="shell">
  <aside class="asb">
    <div class="asb-h"><div class="ph-logo">prize<small>BY RADISSON</small></div></div>
    <div class="asb-n">
      <section><p class="asb-g">Statistiken</p>
        <div class="asb-i"><span class="bx"><i data-i="IconReservations"></i></span>Reservierungen</div>
        <div class="asb-i"><span class="bx"><i data-i="IconArrivalCheck"></i></span>Anreise-Check Vorschau</div>
        <div class="asb-i"><span class="bx"><i data-i="IconClipboard"></i></span>Aktivitätsprotokoll</div>
      </section>
      <section><p class="asb-g">Integrationen</p>
        <div class="asb-i"><span class="bx"><i data-i="IconPuzzle"></i></span>Integrationen</div>
        <div class="asb-i"><span class="bx"><i data-i="IconMonitor"></i></span>EMMA</div>
        <div class="asb-i on" data-pin="A" data-at="in"><span class="bx"><i data-i="IconPuzzle"></i></span>Puzzle</div>
        <div class="asb-i"><span class="bx"><i data-i="IconTicket"></i></span>BernTicket</div>
        <div class="asb-i"><span class="bx"><i data-i="IconPerformance"></i></span>AI</div>
        <div class="asb-i"><span class="bx"><i data-i="IconReviewAnalyzer"></i></span>Booking-Antworten</div>
        <div class="asb-i"><span class="bx"><i data-i="IconMonitor"></i></span>Monitor Map</div>
        <div class="asb-i"><span class="bx"><i data-i="IconEventRadar"></i></span>Event-Radar</div>
      </section>
    </div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Puzzel</div><div class="hd-s">Anbindung an Puzzel Case Management: Zugang, Teams, Synchronisation und Aktionen.</div></div>
      <div class="row g8"><span class="pbtn" data-pin="E" data-at="b">Jetzt synchronisieren</span><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div style="padding:0 24px">
      <div class="srow">
        <div><h2>Verbindung</h2><div class="shint">Puzzel-Konto, mit dem sich der Server anmeldet. Passwort und 2FA-Schlüssel werden verschlüsselt gespeichert und nie angezeigt.</div></div>
        <div>
          <div class="kv"><span>Konto</span><span>puzzel.konto@example.com</span></div>
          <div class="kv"><span>Passwort</span><span>gespeichert</span></div>
          <div class="kv"><span>2FA-Schlüssel</span><span>gespeichert</span></div>
          <div class="kv"><span>Sitzung</span><span><span class="gdot"></span>aktiv, letzte Anmeldung 13.12.2026, 08:45</span></div>
          <div class="kv"><span>Fehlversuche</span><span>0</span></div>
          <div class="row g8" style="margin-top:16px"><span class="pbtn">Zugangsdaten ändern</span><span class="pbtn" data-pin="B" data-at="r">Verbindung testen</span></div>
        </div>
      </div>
      <div class="srow">
        <div><h2>Teams</h2><div class="shint">Tickets dieser Puzzel-Teams werden geladen und in der Rezeption angezeigt.</div></div>
        <div class="col" style="gap:4px">
          <span class="pchk on" data-pin="C" data-at="r" style="color:#f1f5f9;align-self:flex-start;padding-right:10px">Billing Bern</span>
          <span class="pchk" style="color:#94a3b8">Groups Bern</span>
          <span class="pchk" style="color:#94a3b8">Reservations Bern</span>
        </div>
      </div>
      <div class="srow" style="border-bottom:0">
        <div><h2>Aktionen</h2><div class="shint">Übernehmen, Status ändern und Antworten direkt aus PrizeBern. Alles läuft über das gemeinsame Puzzel-Konto oben; PrizeBern merkt sich, wer geklickt hat.</div></div>
        <div>
          <span class="pchk" data-pin="D" data-at="r" style="color:#f1f5f9;padding-right:10px;margin-bottom:6px">Aktionen in Puzzel erlauben</span>
          <div class="t12 mut mt4"><span class="gdot" style="background:#94a3b8"></span>ausgeschaltet: PrizeBern verändert in Puzzel nichts.</div>
          <div class="t12 mut" style="margin-top:20px">Wer was darf</div>
          <div class="t14" style="margin-top:4px;color:#cbd5e1">Das steuerst du unter <span style="color:#85b7eb">Rollen</span> in der Gruppe „Puzzel tickets“ oder einzeln beim Benutzer:</div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Die Seite «Puzzle» in der Gruppe «Integrationen».
B: Meldet PrizeBern einmal bei Puzzel an und zeigt, ob es klappt.
C: Die Tickets dieses Teams sieht die Rezeption.
D: Erlaubt Änderungen und Antworten aus PrizeBern.
E: Holt die Tickets sofort, statt auf den nächsten Abgleich zu warten.
```

## Teams wählen

Unter «Teams» setzt du ein Häkchen bei jedem Team, dessen Tickets die Rezeption sehen soll (C). PrizeBern lädt nur die Tickets dieser Teams. Nur sie lassen sich aus PrizeBern ändern.

> **Hinweis:** Beim allerersten Abgleich schaltet PrizeBern das voreingestellte Team des Hotels selbst ein. Weitere Teams schaltest du bei Bedarf dazu.

## Aktionen ein- und ausschalten

Der Schalter «Aktionen in Puzzel erlauben» (D) gilt für alles, was PrizeBern in Puzzel verändert: Tickets übernehmen, den Status ändern und Antworten senden. Neu eingerichtet ist er aus. Dann steht darunter „ausgeschaltet: PrizeBern verändert in Puzzel nichts.“

1. **Einschalten.** Setze das Häkchen bei «Aktionen in Puzzel erlauben». Darunter steht jetzt „eingeschaltet: Berechtigte können Tickets in Puzzel ändern und Antworten senden.“
2. **Ausschalten.** Nimm das Häkchen weg. Ab sofort lehnt PrizeBern jede Änderung und jede Antwort ab.

> **Wichtig:** Schalte die Aktionen erst ein, wenn «Verbindung testen» klappt und die richtigen Personen die Rechte haben. Stimmt etwas nicht, stoppst du mit diesem Schalter sofort alle Aktionen.

Unter «Wer was darf» stehen die drei Rechte für Puzzel. Du vergibst sie unter «Rollen» oder einzeln beim Benutzer (siehe ADM-02). Admins dürfen immer alles. Alle anderen sehen Puzzel erst, wenn sie die Rechte bekommen.

| Recht | Was es erlaubt |
| --- | --- |
| «See Puzzel» | Den Eintrag «Puzzel-Tickets» und die Ticketliste sehen. |
| «Open Puzzel tickets» | Tickets öffnen, E-Mails, Auswertung und vorbereitete Antwort lesen. |
| «Handle Puzzel tickets» | Übernehmen, Status ändern und antworten. Nur wenn die Aktionen eingeschaltet sind. |

## Was die Rezeption sieht, wenn etwas aus ist

| Wenn … | sieht die Rezeption … |
| --- | --- |
| kein Puzzel-Konto eingetragen ist | in der Ticketliste den Hinweis „Puzzel ist noch nicht verbunden. …“ |
| kein Team eingeschaltet ist | den Hinweis „Es ist kein Puzzel-Team eingeschaltet. …“ |
| die Aktionen aus sind | im Ticket keinen Kasten «In Puzzel». Bei der vorbereiteten Antwort steht „Senden ist ausgeschaltet …“, und «Geprüft – senden» fehlt. «Kopieren» geht weiter. |
| jemand das Recht zum Bearbeiten nicht hat | im Kasten «In Puzzel» „Keine Berechtigung, Tickets in Puzzel zu ändern. …“ |
| der letzte Abgleich fehlgeschlagen ist | über der Liste „Die letzte Synchronisation … ist fehlgeschlagen.“ Die Liste zeigt den letzten guten Stand. |

## Die Synchronisation überwachen

Ganz unten auf der Seite steht, wie der Abgleich mit Puzzel läuft. Er liest Tickets und E-Mails nur. In Puzzel verändert er nichts.

```screen
title: Die letzten Abgleiche mit Puzzel
url: /a/puzzle
width: 1260
height: 540
---
<style>.scr-vp .srow{display:grid;grid-template-columns:208px minmax(0,1fr);gap:16px;padding:24px 0}.scr-vp .srow h2{margin:0;font-size:14px;font-weight:500;color:#fff}.scr-vp .shint{margin-top:4px;font-size:12px;line-height:1.6;color:#94a3b8}.scr-vp .kv{display:grid;grid-template-columns:144px minmax(0,1fr);gap:12px;padding:4px 0;font-size:14px}.scr-vp .kv span:first-child{color:#94a3b8}.scr-vp .kv span:last-child{color:#e2e8f0}.scr-vp .pbtn{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:10px;border:1px solid #2d3a4f;font-size:14px;color:#fff}.scr-vp .rt{width:100%;border-collapse:collapse;font-size:14px;border:0;margin:0;border-radius:0;background:transparent}.scr-vp .rt th{border:0;border-radius:0;padding:8px 12px;background:#1a2332;border-bottom:1px solid #2d3a4f;font-size:12px;font-weight:400;color:#94a3b8;text-align:left;white-space:nowrap}.scr-vp .rt td{border:0;border-radius:0;padding:8px 12px;border-bottom:1px solid #222d3d;color:#cbd5e1;vertical-align:top}.scr-vp .rt tr:last-child td{border-bottom:0}.scr-vp .rt .n{text-align:right}.scr-vp .rd{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}</style>
<div class="shell">
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Puzzel</div><div class="hd-s">Anbindung an Puzzel Case Management: Zugang, Teams, Synchronisation und Aktionen.</div></div>
      <div class="row g8"><span class="pbtn">Jetzt synchronisieren</span><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div style="padding:0 24px">
      <div class="srow">
        <div><h2>Synchronisation</h2><div class="shint">Liest Tickets und E-Mails aus Puzzel. In Puzzel wird dabei nichts verändert; der gespeicherte Listenfilter des Kontos wird danach wiederhergestellt.</div></div>
        <div>
          <div class="kv"><span>Automatisch</span><span><span data-pin="A" data-at="r" style="display:inline-block;padding-right:10px">alle 15 Minuten</span></span></div>
          <div class="kv"><span>Erledigte Tickets</span><span>letzte 14 Tage</span></div>
          <div class="kv"><span>Zeitzone</span><span>Europe/Zurich</span></div>
          <div class="kv"><span>Auswertung</span><span><span data-pin="B" data-at="r" style="display:inline-block;padding-right:10px">eingerichtet</span></span></div>
          <div class="t12 mut" style="margin:24px 0 8px">Letzte Läufe</div>
          <div style="border:1px solid #2d3a4f;border-radius:8px;overflow:hidden">
            <table class="rt">
              <thead><tr><th>Start</th><th>Auslöser</th><th><span data-pin="C" data-at="r" style="display:inline-block;padding-right:10px">Ergebnis</span></th><th class="n">Dauer</th><th class="n">Tickets</th><th class="n">Geändert</th><th class="n">E-Mails</th><th>Hinweis</th></tr></thead>
              <tbody>
                <tr><td style="white-space:nowrap">13.12.2026, 10:00</td><td>Zeitplan</td><td style="white-space:nowrap"><span class="rd" style="background:#3b6fa0"></span>läuft</td><td class="n">–</td><td class="n">0</td><td class="n">0</td><td class="n">0</td><td class="t12 mut">–</td></tr>
                <tr><td style="white-space:nowrap">13.12.2026, 09:45</td><td>Zeitplan</td><td style="white-space:nowrap"><span class="rd" style="background:#3d9a6a"></span>OK</td><td class="n">48 s</td><td class="n">61</td><td class="n">3</td><td class="n">7</td><td class="t12 mut">–</td></tr>
                <tr><td style="white-space:nowrap">13.12.2026, 09:30</td><td>Zeitplan</td><td style="white-space:nowrap"><span class="rd" style="background:#c98a32"></span>mit Hinweisen</td><td class="n">1 min 12 s</td><td class="n">61</td><td class="n">9</td><td class="n">40</td><td class="t12 mut" style="max-width:260px"><span data-pin="D" data-at="t" style="display:inline-block">52 Tickets mit neuen E-Mails; 40 werden pro Lauf geladen.</span></td></tr>
                <tr><td style="white-space:nowrap">13.12.2026, 09:12</td><td>manuell</td><td style="white-space:nowrap"><span class="rd" style="background:#c45c5c"></span>Fehler</td><td class="n">2 s</td><td class="n">0</td><td class="n">0</td><td class="n">0</td><td class="t12 mut" style="max-width:260px">Keine Puzzel-Zugangsdaten hinterlegt (Admin → Puzzle).</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Wie oft PrizeBern von selbst abgleicht.
B: Ob die K.I. die Tickets auswertet.
C: Wie der Lauf ausgegangen ist.
D: Was bei diesem Lauf nicht ganz geklappt hat.
```

Bei «Fehler» hat PrizeBern nichts geladen, die Rezeption sieht den letzten guten Stand. Bei «mit Hinweisen» fehlt noch ein Teil, der meist beim nächsten Lauf kommt.

Steht bei «Automatisch» «aus», ist der Abgleich auf dem Server abgeschaltet. Dann holt nur «Jetzt synchronisieren» neue Tickets. Steht bei «Auswertung» «nicht eingerichtet», fehlt der Schlüssel für die K.I. (siehe ADM-04).

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Bei «Fehlversuche» steht „automatische Anmeldung pausiert bis …“. | Nach drei fehlgeschlagenen Anmeldungen in Folge macht PrizeBern eine Pause, damit Puzzel das Konto nicht sperrt. Prüfe die Zugangsdaten und klicke auf «Verbindung testen». Klappt es, ist die Pause vorbei. |
| Nach «Verbindung testen» steht „Anmeldung fehlgeschlagen: …“. | Lies den Text danach. Meist stimmt das Passwort nicht mehr, oder der 2FA-Schlüssel fehlt. Neu eintragen, speichern, noch einmal testen. |
| Unter «Teams» steht „Die Teams erscheinen nach der ersten Synchronisation.“ | Klicke oben rechts auf «Jetzt synchronisieren» und warte, bis der Lauf fertig ist. |
| In «Letzte Läufe» steht mehrmals hintereinander «Fehler». | Lies den Hinweis in der letzten Spalte. Geht es um die Anmeldung, teste die Verbindung wie oben. |
| Bei «Auswertung» steht «nicht eingerichtet». | Klicke auf «OpenAI-Schlüssel hinterlegen» und trage den Schlüssel ein. |

## Häufige Fragen

### Wie stoppe ich sofort alle Antworten aus PrizeBern?

Nimm das Häkchen bei «Aktionen in Puzzel erlauben» weg. Ab dann lehnt PrizeBern jede Änderung und jede Antwort ab. Lesen geht weiter.

### Unter wessen Namen gehen die Antworten an den Gast?

Alles läuft über das gemeinsame Puzzel-Konto. PrizeBern merkt sich aber, wer geklickt hat, und unterschreibt die Antwort mit dem Namen dieser Person (siehe PUZ-03).

### Eine Kollegin sieht Puzzel nicht. Warum?

Die Rechte für Puzzel sind in keiner Standardrolle enthalten, auch nicht in „Reception — Full“. Gib ihr eine Rolle mit «See Puzzel» und je nach Aufgabe «Open Puzzel tickets» und «Handle Puzzel tickets».

### Ein Ticket ist alt und hat keine Auswertung. Ist das ein Fehler?

Nein. PrizeBern wertet bei jedem Abgleich nur eine begrenzte Zahl neuer Tickets aus. Die übrigen kommen dran, sobald jemand sie öffnet.
