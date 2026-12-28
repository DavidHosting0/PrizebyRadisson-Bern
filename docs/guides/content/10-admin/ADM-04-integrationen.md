---
code: ADM-04
title: Integrationen
subtitle: Hier verbindest du PrizeBern mit EMMA, dem Schichtplan, BernTicket, der K.I. und den Datenquellen der Monitor Map. Und du siehst, was zu tun ist, wenn eine Verbindung hakt.
topic: admin
audience: Admins
where: Admin-Bereich › Linke Leiste › «Integrationen»
device: Computer
version: 1.0
updated: 2026-12-28
keywords: Integrationen, Verbindung, Zugangsdaten, EMMA, EMMA-Integration aktiv, Backup-Modus, Front Office, HTTP-Session erneuern, Session zurücksetzen, Zimmer jetzt synchronisieren, Fehlgeschlagene Pushes, Reservierungen synchronisieren, Mirus, Mirus NEO, Schichtplan, Sync aktiviert, Mitarbeiter zuordnen, Hängender Sync, BernTicket, Puma, API-Token, 2FA-Code, Verbindung testen, AI, AI Config, OpenAI, K.I., Übersetzung, Daten-Keys, API-Schlüssel, opentransportdata.swiss, OpenSky, Monitor Map, Event-Radar, Booking-Antworten
related: PUZ-05, GST-05, SCH-03, GST-04, PLN-02, ADM-02
---

PrizeBern holt viele Daten aus anderen Systemen: Zimmerstatus und Reservierungen aus EMMA, die Schichten aus Mirus NEO und die Tickets für den öffentlichen Verkehr aus BernTicket. Dafür braucht PrizeBern zu jedem System einen Zugang. Du trägst ihn einmal im Admin-Bereich ein, danach läuft alles von selbst.

## In Kürze

- Jede Verbindung hat in der linken Leiste unter «Integrationen» eine eigene Seite.
- Du trägst den Zugang einmal ein und speicherst. Passwörter und Schlüssel zeigt PrizeBern danach nie wieder an.
- Hakt eine Verbindung, zeigt ihre Seite ein rotes Schild oder einen roten Text. Dort fängst du an.

## Bevor du startest

Halte die Zugangsdaten des Kontos bereit, das PrizeBern benutzen soll, zum Beispiel das EMMA-Konto des Hotels. Ein Passwortfeld, das du leer lässt, behält den gespeicherten Wert. Zum Ersetzen trägst du einfach einen neuen ein.

## Die Seiten im Überblick

| Seite | Was sie verbindet |
| --- | --- |
| «EMMA» | Zimmerstatus und Reservierungen aus dem Hotelsystem. |
| «Integrationen» | Den Schichtplan aus Mirus NEO. |
| «Puzzle» | Die Puzzel-Tickets der Rezeption (siehe PUZ-05). |
| «BernTicket» | Die Tickets für den öffentlichen Verkehr (siehe GST-04). |
| «AI» | Den Schlüssel für alle K.I.-Funktionen. |
| «Booking-Antworten» | Stil und Hotel-Fakten für die Antwortvorschläge zu Booking-Bewertungen im PrizeBern Panel. |
| «Monitor Map», «Event-Radar» | Die Quellen für Nachrichten, Polizeimeldungen und Events (siehe PLN-02 und PLN-01). |
| «API-Schlüssel» | Die Schlüssel für ÖV-, Verkehrs- und Flugdaten der Monitor Map. Die Seite steht in der Gruppe «Daten-Keys». |

## EMMA verbinden

1. **Seite öffnen.** Klicke in der linken Leiste unter «Integrationen» auf «EMMA» (A).
2. **Zugang eintragen.** Fülle unter «Zugangsdaten» (D) die vier Stufen aus. Was wohin gehört, steht in der Tabelle unten.
3. **Speichern.** Klicke unter den Feldern auf «Speichern».
4. **Einschalten.** Schalte «EMMA-Integration aktiv» ein (B).
5. **Anmelden.** Klicke weiter unten auf «HTTP-Session erneuern». Nach etwa einer Minute steht dort „HTTP-Session gespeichert.“

```screen
title: Die Seite «EMMA» mit den beiden Schaltern
url: /a/emma
cover: ja
width: 1260
height: 640
---
<style>.scr-vp .asb{width:240px;flex:none;background:#1a2332;display:flex;flex-direction:column;border-right:1px solid rgba(45,58,79,.5)}.scr-vp .asb-h{padding:20px 16px;border-bottom:1px solid #2d3a4f}.scr-vp .asb-n{padding:16px 8px;display:flex;flex-direction:column;gap:20px}.scr-vp .asb-g{margin:0 0 8px;padding:0 12px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.12em;color:#94a3b8}.scr-vp .asb-i{position:relative;display:flex;align-items:center;gap:12px;padding:6px 12px;margin-bottom:2px;border-radius:8px;font-size:14px;font-weight:500;color:#94a3b8}.scr-vp .asb-i .bx{width:32px;height:32px;border-radius:6px;background:rgba(255,255,255,.05);display:inline-flex;align-items:center;justify-content:center}.scr-vp .asb-i.on{background:rgba(255,255,255,.08);color:#fff}.scr-vp .asb-i.on .bx{background:rgba(255,255,255,.15)}.scr-vp .asb-i.on::before{content:'';position:absolute;left:0;top:50%;margin-top:-10px;width:3px;height:20px;border-radius:0 3px 3px 0;background:rgba(255,255,255,.9)}.scr-vp .acard{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332;padding:20px}.scr-vp .ah2{font-size:18px;font-weight:600;color:#fff}.scr-vp .atg{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px;margin-top:16px;border-radius:12px;border:1px solid #2d3a4f;background:rgba(255,255,255,.05)}.scr-vp .asw{position:relative;width:44px;height:24px;border-radius:12px;background:rgba(255,255,255,.15);flex:none}.scr-vp .asw::before{content:'';position:absolute;top:2px;left:2px;width:20px;height:20px;border-radius:50%;background:#fff}.scr-vp .asw.on{background:#3d9a6a}.scr-vp .asw.on::before{left:22px}.scr-vp .aflbl{display:block;margin-bottom:4px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:#94a3b8}</style>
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
        <div class="asb-i on" data-pin="A" data-at="in"><span class="bx"><i data-i="IconMonitor"></i></span>EMMA</div>
        <div class="asb-i"><span class="bx"><i data-i="IconPuzzle"></i></span>Puzzle</div>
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
      <div><div class="hd-t">EMMA (SAP Fiori)</div><div class="hd-s">Zugangsdaten für die automatisierte Anmeldung am EMMA Launchpad. Nur Admins haben Zugriff auf diese Seite.</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div class="bd col" style="gap:32px">
      <div class="acard">
        <div class="ah2">EMMA-Integration</div>
        <div class="t14 mut mt4">Schaltet automatischen Zimmerstatus-Sync (Cron, Zimmerlisten, Housekeeping-Aktionen), manuellen Sync und HTTP-Login (Cookies) ab. Zugangsdaten bleiben gespeichert.</div>
        <div class="atg"><div><div class="m white">EMMA-Integration aktiv</div><div class="t14 mut" style="margin-top:2px">Sync und Session-Erneuerung sind erlaubt.</div></div><span class="asw on" data-pin="B" data-at="l"></span></div>
      </div>
      <div class="acard" style="border-color:rgba(251,113,133,.3);background:rgba(244,63,94,.1)">
        <div class="ah2">Front Office Backup-Modus</div>
        <div class="t14 mut mt4">Schaltet die EMMA-Backup-Übersicht für die Rezeption ein — unabhängig davon, ob EMMA erreichbar ist. Nützlich für Tests und manuelle Notfall-Vorbereitung.</div>
        <div class="atg" style="border-color:rgba(251,113,133,.3)"><div><div class="m white">Manueller Backup-Modus</div><div class="t14 mut" style="margin-top:2px">Backup nur bei EMMA-Ausfall (Push-Fehler oder Reservierungs-Sync).</div></div><span class="asw" data-pin="C" data-at="l"></span></div>
      </div>
      <div class="acard">
        <div class="ah2" data-pin="D" data-at="r" style="display:inline-block;padding-right:8px">Zugangsdaten</div>
        <div style="max-width:672px;margin-top:16px;padding:16px;border-radius:12px;border:1px solid #2d3a4f;background:rgba(255,255,255,.05)">
          <span class="aflbl">Stufe 1 · ADFS (Microsoft Sign-In)</span>
          <span class="aflbl" style="margin-top:12px">E-Mail (ADFS-Konto)</span>
          <div class="inp" style="min-height:38px;border-radius:8px">emma.konto@example.com</div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Die Seite «EMMA» in der Gruppe «Integrationen».
B: Erlaubt PrizeBern, sich bei EMMA anzumelden und abzugleichen.
C: Zeigt der Rezeption die Backup-Übersicht, auch wenn EMMA läuft. Nach einer Übung wieder ausschalten.
D: Hier trägst du den Zugang zu EMMA ein.
```

| Stufe | Was du einträgst |
| --- | --- |
| Stufe 1 · ADFS (Microsoft Sign-In) | E-Mail und Passwort des Microsoft-Kontos, mit dem man sich bei EMMA anmeldet. |
| Stufe 2 · MFA (TOTP) | Den geheimen Schlüssel für die Einmalcodes. Du bekommst ihn als QR-Code, wenn du für das Konto eine Authenticator-App einrichtest. |
| Stufe 3 · SAP-Logon | «SAP-Benutzer» und «SAP-Passwort». |
| Stufe 4 · Property-Modal | «Operator-Code» und «Operator-Passwort». Bei «Till (Folio / Rechnung)» den Text genau so, wie er in EMMA in der Auswahl „Tills“ steht. |
| Optional · Launchpad-URL überschreiben | Nichts. Leer nimmt PrizeBern die normale Adresse von EMMA. |

Weiter unten auf der Seite stehen die Knöpfe, mit denen du die Verbindung prüfst und sofort abgleichst:

| Knopf | Was er tut |
| --- | --- |
| «HTTP-Session erneuern» | Meldet PrizeBern neu bei EMMA an. Dauert etwa eine Minute. |
| «Zimmer jetzt synchronisieren» | Holt den Zimmerstatus sofort aus EMMA. |
| «Fehlgeschlagene Pushes jetzt senden» | Schickt Zimmerstatus, den EMMA abgelehnt hat, noch einmal. Die Zahl zeigt, wie viele warten. |
| «Reservierungen synchronisieren» | Holt Anreisen und Gäste im Haus sofort aus EMMA. |

## Den K.I.-Schlüssel hinterlegen

Auf der Seite «AI» (sie heisst «AI Config») fügst du den Schlüssel von OpenAI bei «OpenAI API Key» ein und klickst auf «Speichern». Bei «Modell» bleibt der vorgegebene Wert stehen.

Mit dem Schlüssel wertet PrizeBern die Puzzel-Tickets aus und bereitet Antworten vor, Nachrichten im Team-Chat und Notizen zu Serviceanfragen werden übersetzt, und das PrizeBern Panel schlägt Antworten auf Booking-Bewertungen vor. Ohne Schlüssel fehlen nur diese Funktionen. In den Puzzel-Tickets steht dann „Die automatische Auswertung ist nicht eingerichtet.“

## Schlüssel für die Monitor Map

Die Monitor Map braucht Schlüssel für ÖV-, Verkehrs- und Flugdaten (siehe PLN-02). Du fügst sie auf der Seite «API-Schlüssel» in der Gruppe «Daten-Keys» ein und klickst auf «Speichern». Mit «SIRI-SX prüfen», «GTFS-RT prüfen» oder «Anmeldung prüfen» siehst du, ob ein Schlüssel funktioniert.

> **Wichtig:** Widerrufe einen Schlüssel nie auf der Website von opentransportdata.swiss. Sonst lässt sich für dieselben Daten kein neuer mehr erstellen. In PrizeBern löschst du ihn mit «Entfernen».

## Den Schichtplan aus Mirus verbinden

Die Seite «Integrationen» holt den Schichtplan aus Mirus NEO. Die Schichten erscheinen danach in PrizeBern im Schichtplan (siehe SCH-03), aber nur für Personen, die du einem PrizeBern-Konto zugeordnet hast.

1. **Zugang eintragen.** Trage «Mirus Benutzername» und «Mirus Passwort» ein. Das Konto muss den Team-Schichtplan sehen und darf keine Zwei-Faktor-Anmeldung haben.
2. **Einschalten und speichern.** Setze das Häkchen bei «Sync aktiviert» (B) und klicke auf «Speichern».
3. **Einmal abgleichen.** Klicke auf «Jetzt synchronisieren» (C). Nach ein bis drei Minuten stehen die Mirus-Mitarbeitenden unten in der Liste.
4. **Personen zuordnen.** Wähle bei jedem Namen unter «Mitarbeiter zuordnen» das passende PrizeBern-Konto (D).
5. **Noch einmal abgleichen.** Klicke wieder auf «Jetzt synchronisieren». Erst jetzt kommen die Schichten in den Schichtplan.

```screen
title: Mirus ist verbunden, eine Person ist noch nicht zugeordnet
url: /a/integrations
width: 1260
height: 790
---
<style>.scr-vp .acard{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332;padding:20px}.scr-vp .ah2{font-size:18px;font-weight:600;color:#fff}.scr-vp .aflbl{display:block;margin-bottom:4px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:#94a3b8}.scr-vp .ainp{display:flex;align-items:center;min-height:38px;padding:0 12px;border-radius:8px;border:1px solid #2d3a4f;background:#1a2332;font-size:14px;color:#fff}.scr-vp .ainp.ph{color:#94a3b8}.scr-vp .abtn{display:inline-flex;align-items:center;min-height:36px;padding:0 16px;border-radius:8px;font-size:14px;font-weight:600;color:#fff}.scr-vp .ali{display:flex;align-items:center;gap:12px;padding:12px 0;font-size:14px;border-top:1px solid rgba(45,58,79,.4)}</style>
<div class="shell">
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Integrationen</div><div class="hd-s">Externe Datenquellen, die in den Schichtplan einfliessen.</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div class="bd col" style="gap:32px">
      <div class="acard">
        <div class="row between top">
          <div><div class="ah2">Schichtplan (Mirus NEO)</div><div class="t14 mut">Der Server meldet sich bei <span style="border-radius:4px;background:rgba(255,255,255,.1);padding:1px 4px">neo.mirus.ch</span> an und synchronisiert den Schichtplan automatisch alle 15 Minuten.</div></div>
          <div style="text-align:right" data-pin="A" data-at="l"><span style="display:inline-block;border-radius:999px;border:1px solid rgba(52,211,153,.3);background:rgba(52,211,153,.15);padding:4px 12px;font-size:12px;font-weight:600;color:#6ee7b7">OK · 312 Schichten</span><div class="t12 mut mt4">Letzter Lauf: 13.12.2026, 09:15:04</div></div>
        </div>
        <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:16px;border-radius:12px;border:1px solid #2d3a4f;background:rgba(255,255,255,.05)">
          <div class="row g12" style="grid-column:span 2;padding:10px 12px;border-radius:8px;border:1px solid #2d3a4f;background:#1a2332"><span class="chk on" data-pin="B" data-at="tl"></span><span class="m white">Sync aktiviert</span><span class="t12 mut ml-auto">Cron alle 15 Minuten · manueller Sync im Hintergrund (ca. 1–3 Min.)</span></div>
          <div><span class="aflbl">Mirus Benutzername</span><div class="ainp">schichtplan@example.com</div></div>
          <div><span class="aflbl">Mirus Passwort</span><div class="ainp ph">•••••••• (leer = unverändert)</div></div>
          <div><span class="aflbl">Basis-URL</span><div class="ainp">https://neo.mirus.ch</div></div>
          <div><span class="aflbl">Sync-Fenster (Tage)</span><div class="ainp">14</div></div>
          <div class="row g12" style="grid-column:span 2"><span class="abtn" style="background:#3b6fa0">Speichern</span><span class="abtn" data-pin="C" data-at="r" style="border:1px solid #2d3a4f">Jetzt synchronisieren</span></div>
        </div>
      </div>
      <div class="acard">
        <div class="ah2">Mitarbeiter zuordnen</div>
        <div class="t14 mut">Nur Mirus-Personen aus dem letzten Sync (alte Favur-Einträge werden entfernt). Nur verknüpfte Personen erscheinen nach dem nächsten Sync im Schichtplan. Verknüpft: 23 · offen: 1.</div>
        <div style="margin-top:16px">
          <div class="ali" style="border-top:0"><div class="grow"><div class="m white">Anna Keller</div><div class="t12 mut">Mirus-ID: 40211 · zuletzt 13.12.2026, 09:15:04</div></div><span class="av a2" style="width:28px;height:28px;font-size:11px">AK</span><span class="t12 white">Anna Keller</span><span class="ainp" style="min-height:34px;padding-right:30px">Anna Keller (anna.keller@example.com) ▾</span></div>
          <div class="ali"><div class="grow"><div class="m white">Lea Brunner</div><div class="t12 mut">Mirus-ID: 40237 · zuletzt 13.12.2026, 09:15:04</div></div><span class="ainp" data-pin="D" data-at="l" style="min-height:34px;padding-right:30px">— nicht verknüpft — ▾</span></div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Wie der letzte Abgleich gelaufen ist.
B: Schaltet den Abgleich mit Mirus ein.
C: Gleicht sofort ab, statt auf die nächsten 15 Minuten zu warten.
D: Hier wählst du das PrizeBern-Konto dieser Person.
```

## BernTicket verbinden

Mit diesem Zugang legen die Rezeption, der Arrival Check und das PrizeBern Panel die BernTickets an. PrizeBern meldet sich damit bei Puma an, der Ticket-Plattform von Bern.

```screen
title: Die Seite «BernTicket», die Verbindung steht
url: /a/bernticket
width: 1260
height: 640
---
<style>.scr-vp .acard{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332;padding:20px}.scr-vp .aflbl{display:block;margin-bottom:4px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:#94a3b8}.scr-vp .ainp{display:flex;align-items:center;min-height:38px;padding:0 12px;border-radius:8px;border:1px solid #2d3a4f;background:#1a2332;font-size:14px;color:#fff}.scr-vp .ainp.ph{color:#94a3b8}.scr-vp .abtn{display:inline-flex;align-items:center;min-height:36px;padding:0 16px;border-radius:8px;font-size:14px;color:#fff;border:1px solid #2d3a4f}.scr-vp .adl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;font-size:14px}.scr-vp .adl span:nth-child(odd){color:#94a3b8}.scr-vp .adl span:nth-child(even){color:#e2e8f0}.scr-vp .adot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#3d9a6a;margin-right:4px}</style>
<div class="shell">
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">BernTicket</div><div class="hd-s">Zugang zur Bern-Ticket-Plattform (Puma). Gilt für Tickets an der Rezeption, den Excel-Import, den Anreise-Check und das Panel.</div></div>
      <div class="row g8"><span class="abtn" style="min-height:32px;padding:0 12px">Zu den Tickets</span><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div class="bd" style="display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start">
      <div class="acard">
        <div class="m white mb16">Verbindung</div>
        <div class="adl">
          <span>Eingerichtet</span><span><span data-pin="A" data-at="r" style="display:inline-block;padding-right:80px"><span class="adot"></span> Ja</span></span>
          <span>Anmeldung</span><span>Benutzer + Passwort</span>
          <span>Server</span><span>https://api.bern.com</span>
          <span>Benutzer</span><span>rezeption@example.com</span>
          <span>Host-ID</span><span>wird beim Login ermittelt</span>
          <span>Sitzung</span><span><span class="adot"></span> gültig, noch 42 Min.</span>
          <span>TLS-Fingerprint</span><span>CycleTLS aktiv</span>
          <span>Status-Abgleich</span><span>13.12.2026, 09:30 · 18 geprüft, 2 aktualisiert</span>
        </div>
        <div class="row g8 mt16"><span class="abtn" data-pin="B" data-at="l">Verbindung testen</span><span class="abtn">Status jetzt abgleichen</span></div>
        <div class="t12 mut" style="margin-top:28px">Der Abgleich meldet sich nie selbst an (eine Anmeldung kann einen 2FA-Code per E-Mail auslösen). Ohne API-Token läuft er nur, solange eine Sitzung besteht.</div>
      </div>
      <div class="acard">
        <div class="m white mb16">Puma-Zugang</div>
        <div class="col" style="gap:16px">
          <div><span class="aflbl">Server</span><div class="ainp ph">https://api.bern.com</div></div>
          <div><span class="aflbl">API-Token</span><div class="ainp ph" data-pin="C" data-at="in">Optional</div><div class="t12 mut mt4">Mit API-Token ist kein Login und kein 2FA nötig.</div></div>
          <div class="grid2" style="gap:16px"><div><span class="aflbl">Benutzer (E-Mail)</span><div class="ainp">rezeption@example.com</div></div><div><span class="aflbl">Passwort</span><div class="ainp ph">Gespeichert – leer lassen</div></div></div>
          <div><span class="aflbl">Host-ID</span><div class="ainp ph">Leer = automatisch aus dem Login</div></div>
          <div><span class="abtn" data-pin="D" data-at="r" style="background:#3b6fa0;border-color:#3b6fa0;font-weight:600">Speichern</span></div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Steht hier «Ja», ist ein Zugang gespeichert.
B: Meldet PrizeBern bei Puma an und zeigt, ob es klappt.
C: Mit einem Token braucht es keine Anmeldung und keinen Code.
D: Speichert den Zugang.
```

1. **Zugang eintragen.** Trage unter «Puma-Zugang» «Benutzer (E-Mail)» und «Passwort» ein. Hast du ein Token, trage es bei «API-Token» ein (C).
2. **Speichern.** Klicke auf «Speichern» (D). Bei «Eingerichtet» steht jetzt «Ja» (A).
3. **Testen.** Klicke auf «Verbindung testen» (B). Steht darunter „Verbindung zu Puma steht.“, bist du fertig.
4. **Code eingeben, falls nötig.** Puma schickt manchmal einen Code per E-Mail oder in die Authenticator-App. Gib ihn im Fenster «Bern-Ticket-Anmeldung» ein und klicke auf «Bestätigen».

Die Felder «Server» und «Host-ID» lässt du leer. PrizeBern kennt die Adresse und holt die Host-ID bei der Anmeldung selbst.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Bei allen erscheint oben rechts der rote Kasten „EMMA DOWN — BACKUP SYSTEM“. | Steht darin «Manueller Backup-Modus», schalte den Backup-Modus aus. Sonst klicke auf der Seite «EMMA» auf «HTTP-Session erneuern» und danach auf «Zimmer jetzt synchronisieren». |
| Nach «HTTP-Session erneuern» steht „Session fehlgeschlagen.“ | Lies den roten Text darunter. Meist hat sich ein Passwort geändert: In der passenden Stufe neu eintragen, speichern und noch einmal erneuern. |
| Im Schichtplan fehlen Schichten. | Schau auf das Schild oben rechts auf der Seite «Integrationen». Bei «Fehler» steht der Grund darunter. Fehlt eine Person, steht bei ihr noch «— nicht verknüpft —». |
| «Sync läuft…» verschwindet nicht mehr. | Klicke auf «Hängenden Sync freigeben» und danach noch einmal auf «Jetzt synchronisieren». |
| Bei BernTicket steht bei «2FA» „Code ausstehend“. | Klicke auf «2FA-Code eingeben» und gib den Code ein, den Puma geschickt hat. Mit einem API-Token passiert das nicht mehr. |

## Häufige Fragen

### Kann ich ein gespeichertes Passwort nachsehen?

Nein. PrizeBern zeigt Passwörter, Codes und Schlüssel nach dem Speichern nie wieder an. Bei den API-Schlüsseln siehst du nur die letzten vier Zeichen. Weisst du nicht, was gespeichert ist, trag den Wert einfach neu ein.

### Was passiert, wenn ich die EMMA-Integration ausschalte?

PrizeBern meldet sich nicht mehr bei EMMA an und gleicht nichts mehr ab. Die Knöpfe zum Abgleichen sind dann grau. Die Zugangsdaten bleiben gespeichert, du kannst sie weiter ändern.

### Schaltet sich der Backup-Modus auch von selbst ein?

Ja. Nimmt EMMA keinen Zimmerstatus mehr an oder kommen keine Reservierungen mehr, sieht die Rezeption den roten Kasten auch ohne deinen Schalter. Während des Night Audits in der Nacht wartet PrizeBern damit etwas länger, weil EMMA dann kurz offline ist.

### Erfahre ich von einem Ausfall, wenn ich nicht im Haus bin?

Ja. Kommen zehn Minuten lang keine Reservierungen aus EMMA, bekommen alle Admins eine Nachricht aufs Handy. Läuft es wieder, kommt eine zweite. Während des Night Audits wartet PrizeBern etwas länger.

### Wie oft gleicht PrizeBern von selbst ab?

Den Zimmerstatus alle 5 Minuten, die Reservierungen alle paar Minuten, den Schichtplan alle 15 Minuten. Mit den Knöpfen zum Synchronisieren gleichst du sofort ab.
