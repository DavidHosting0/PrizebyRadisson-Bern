---
code: ADM-05
title: Aktivitätsprotokoll
subtitle: Zeigt, wer heute angemeldet ist, wer gerade arbeitet und wer wann was in PrizeBern gemacht hat. Ein Gerät kannst du hier auch abmelden.
topic: admin
audience: Admins
where: Admin-Bereich › «Statistiken» › «Aktivitätsprotokoll»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Aktivitätsprotokoll, Protokoll, Verlauf, Log, Audit, Wer hat, Nachvollziehen, Heute, Person, Anmeldung, Anmeldungen, Fehlversuche, Auffällige Anmeldeversuche, Gerade aktiv, Gerät, Sitzung, Abmelden, Geöffnet, Wichtig, Technisch, Fehlgeschlagen, Nur Fehler, Technisches anzeigen, Filter, Suche, Bereich
related: ADM-01, ADM-02
---

Ein Gast sagt, sein Zimmer sei nicht gereinigt worden. Eine Kollegin meldet, dass sie sich nicht anmelden kann. Im Aktivitätsprotokoll siehst du, wer wann was in PrizeBern gemacht hat, wer gerade angemeldet ist und auf welchem Gerät.

## In Kürze

- Der Reiter «Heute» zeigt, wer heute angemeldet ist, wer gerade aktiv ist und was Wichtiges passiert ist.
- Im Reiter «Verlauf» suchst du ältere Einträge nach Zeitraum, Person, Bereich oder Stichwort.
- Im Reiter «Person» siehst du alles zu einer Person und kannst eines ihrer Geräte abmelden.

## Bevor du startest

PrizeBern schreibt das Protokoll von selbst. Du musst nichts einschalten. Auf der Seite kannst du nur lesen. Etwas ändern kann nur der Knopf «Abmelden», mit dem du ein Gerät abmeldest.

## Was das Protokoll festhält

Jeder Eintrag ist ein kurzer Satz: wer was gemacht hat, mit Uhrzeit. Zum Beispiel „Lena Hofer hat Zimmer 214 als sauber gemeldet“.

- **Änderungen.** Alles, was jemand in PrizeBern ändert: ein Zimmer melden, eine Anfrage erfassen, eine Rolle bearbeiten, ein Puzzel-Ticket beantworten.
- **Geöffnete Gästedaten.** Wer die Details einer Reservierung, ein Folio oder ein PDF mit Gästedaten öffnet. Andere Seiten anschauen steht nicht im Protokoll.
- **An- und Abmeldungen.** Auch fehlgeschlagene Anmeldungen, mit der eingegebenen E-Mail-Adresse.
- **Technisches.** Kleinigkeiten im Hintergrund, etwa neu geladene Listen. Sie sind ausgeblendet, bis du «Technisches anzeigen» wählst.

Unter jedem Eintrag stehen der Bereich, das Gerät und manchmal eine Markierung:

| Markierung | Bedeutung |
| --- | --- |
| {#f59e0b} Wichtig | Anmeldungen, Konten, Rollen, Einstellungen und andere wichtige Änderungen. |
| {#38bdf8} Geöffnet | Jemand hat Gästedaten angesehen, aber nichts geändert. |
| {#94a3b8} Technisch | Eine Kleinigkeit im Hintergrund. |
| {#f87171} Fehlgeschlagen | Die Aktion hat nicht geklappt. Im Eintrag steht die Fehlermeldung. |

> **Beispiel:** Ein Gast in Zimmer 214 sagt, sein Zimmer sei nicht gereinigt worden. Wähle im Reiter «Verlauf» den Zeitraum «Heute», such nach „214“ und öffne den Eintrag „… hat Zimmer 214 als sauber gemeldet“. Dort steht, wer das Zimmer wann und mit welchem Gerät gemeldet hat.

## Sehen, wer heute da ist

Klicke im Admin-Bereich in der linken Leiste unter «Statistiken» auf «Aktivitätsprotokoll». Die Seite öffnet sich mit dem Reiter «Heute» (A).

```screen
title: Der Reiter «Heute» am Morgen
url: /a/activity-log
width: 1320
height: 820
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
.scr-vp .atb{padding:12px 20px;background:rgba(36,48,68,.4);background-color:#1d2737}
.scr-vp .tabsw{display:inline-flex;padding:2px;border-radius:10px;background:rgba(255,255,255,.04)}
.scr-vp .tabsw span{padding:6px 16px;border-radius:7px;font-size:14px;color:#94a3b8}
.scr-vp .tabsw span.on{background:rgba(255,255,255,.1);color:#fff;font-weight:500}
.scr-vp .dc{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .st{display:flex;align-items:baseline;justify-content:space-between;padding:0 4px;margin-bottom:8px}
.scr-vp .st b{font-size:14px;font-weight:500;color:#cbd5e1}
.scr-vp .st i{font-style:normal;font-size:12px;color:#94a3b8}
.scr-vp .pr{display:flex;gap:12px;padding:12px 16px;border-top:1px solid rgba(45,58,79,.4)}
.scr-vp .pr:first-child{border-top:0}
.scr-vp .od{display:inline-block;width:8px;height:8px;border-radius:50%;background:#34d399}
.scr-vp .od.off{background:rgba(255,255,255,.15)}
.scr-vp .dv{display:flex;align-items:center;gap:8px;font-size:12px;color:#94a3b8;margin-top:6px}
.scr-vp .dv .od{width:6px;height:6px}
.scr-vp .dv b{font-weight:400;color:#cbd5e1}
.scr-vp .abm{border-radius:6px;border:1px solid rgba(45,58,79,.8);padding:1px 6px;font-size:11px;color:#cbd5e1}
.scr-vp .ae{display:flex;align-items:flex-start;gap:12px;padding:12px 16px;border-top:1px solid rgba(45,58,79,.4)}
.scr-vp .ae:first-child{border-top:0}
.scr-vp .ae-s{font-size:15px;color:#e2e8f0;line-height:1.35}
.scr-vp .ae-s b{font-weight:500;color:#fff}
.scr-vp .ae-m{display:flex;align-items:center;gap:8px;margin-top:4px;font-size:12px;color:#94a3b8}
.scr-vp .pill{border-radius:999px;padding:1px 8px;font-size:11px}
.scr-vp .p-w{background:rgba(251,191,36,.1);color:rgba(253,230,138,.9)}
.scr-vp .p-o{background:rgba(56,189,248,.1);color:rgba(186,230,253,.9)}
.scr-vp .ae-t{margin-left:auto;font-size:12px;color:#94a3b8;padding-top:2px}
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
        <div class="asb-i"><span><i data-i="IconGuide"></i></span>Guides</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>To-Do-Vorlagen</div>
        <div class="asb-i"><span><i data-i="IconPackage"></i></span>Leihartikel</div>
      </div>
      <div><div class="asb-g">Statistiken</div>
        <div class="asb-i"><span><i data-i="IconReservations"></i></span>Reservierungen</div>
        <div class="asb-i"><span><i data-i="IconArrivalCheck"></i></span>Anreise-Check Vorschau</div>
        <div class="asb-i on"><span><i data-i="IconClipboard"></i></span>Aktivitätsprotokoll</div>
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Aktivitätsprotokoll</div><div class="hd-s">Wer war da, wer ist gerade aktiv, und wer hat was gemacht.</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div class="atb"><div class="tabsw" data-pin="A" data-at="r"><span class="on">Heute</span><span>Verlauf</span><span>Person</span></div></div>
    <div class="bd" style="padding:24px 72px">
      <div class="col" style="gap:28px;max-width:896px;margin:0 auto">
        <div class="dc" style="padding:12px 16px" data-pin="B" data-at="in">
          <div style="font-size:14px;font-weight:500;color:#cbd5e1">Fehlgeschlagene Anmeldungen heute</div>
          <div style="margin-top:6px;font-size:14px"><span class="m white">noah.frei@example.com</span><span style="color:#cbd5e1"> · 2 Fehlversuche · zuletzt 07:12</span></div>
        </div>
        <div>
          <div class="st"><b style="padding-right:8px" data-pin="C" data-at="r">Heute angemeldet</b><i>4 Personen · 2 gerade aktiv</i></div>
          <div class="dc">
            <div class="pr"><span class="av a3">LH</span><div class="grow"><div class="row g8"><span class="m white">Lena Hofer</span><span class="od"></span><span class="t12 mut">gerade aktiv · erste Anmeldung 06:52</span></div>
              <div class="dv"><span class="od"></span><b>iPhone · Safari</b><span>angemeldet 06:52</span><span>· zuletzt aktiv gerade eben</span><span class="abm" data-pin="D" data-at="r">Abmelden</span></div></div></div>
            <div class="pr"><span class="av a2">MG</span><div class="grow"><div class="row g8"><span class="m white">Marco Gerber</span><span class="od"></span><span class="t12 mut">gerade aktiv · erste Anmeldung 06:41</span></div>
              <div class="dv"><span class="od"></span><b>Windows-PC · Chrome</b><span>angemeldet 06:41</span><span>· zuletzt aktiv vor 2 Min.</span><span class="abm">Abmelden</span></div>
              <div class="dv"><span class="od off"></span><b>Chrome-Erweiterung · Windows-PC</b><span>angemeldet 06:43</span><span>· abgemeldet 07:30</span></div></div></div>
            <div class="pr"><span class="av a5">SB</span><div class="grow"><div class="row g8"><span class="m white">Sara Brunner</span><span class="od off"></span><span class="t12 mut">zuletzt aktiv um 07:05 · erste Anmeldung 06:30</span></div>
              <div class="dv"><span class="od off"></span><b>Android-Handy · Chrome</b><span>angemeldet 06:30</span><span>· abgemeldet 07:05</span></div></div></div>
          </div>
          <div class="t12 mut" style="margin-top:8px;padding:0 4px">„Gerade aktiv“ heisst: in den letzten 5 Minuten hat die App mit dem Server gesprochen. Das passiert auch, wenn die App nur offen ist.</div>
        </div>
        <div>
          <div class="st"><b style="padding-right:8px" data-pin="E" data-at="r">Wichtiges heute</b><i>ohne An- und Abmeldungen</i></div>
          <div class="dc">
            <div class="ae"><span class="av a2">MG</span><div><div class="ae-s"><b>Marco Gerber</b> hat eine Folio-Buchung von Reservierung 0178123401 verschoben</div><div class="ae-m"><span>Gäste &amp; Reservierungen</span><span>·</span><span>Windows-PC · Chrome</span><span class="pill p-w">Wichtig</span></div></div><span class="ae-t">07:48</span></div>
            <div class="ae"><span class="av a4">JW</span><div><div class="ae-s"><b>Julia Wyss</b> hat das Konto von Noah Frei bearbeitet</div><div class="ae-m"><span>Benutzer &amp; Rechte</span><span>·</span><span>Mac · Safari</span><span class="pill p-w">Wichtig</span></div></div><span class="ae-t">07:20</span></div>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Wechselt zwischen «Heute», «Verlauf» und «Person».
B: Fehlgeschlagene Anmeldungen von heute.
C: Wer sich heute angemeldet hat, mit jedem Gerät.
D: Meldet dieses Gerät ab.
E: Die wichtigen Änderungen von heute.
```

- **Fehlgeschlagene Anmeldungen (B).** Wer sich heute vertippt hat, mit E-Mail-Adresse und Zahl der Versuche. Gab es viele Fehlversuche in kurzer Zeit, wird der Kasten rot und heisst „Auffällige Anmeldeversuche heute“.
- **Heute angemeldet (C).** Jede Person mit ihren Geräten: wann sie sich angemeldet hat und wann sie zuletzt aktiv war. Der grüne Punkt heisst „gerade aktiv“, also in den letzten 5 Minuten, auch wenn die App nur offen ist.
- **Wichtiges heute (E).** Die wichtigen Änderungen des Tages, ohne An- und Abmeldungen. «Ganzen Verlauf ansehen →» darunter öffnet den Reiter «Verlauf».

## Einträge suchen

1. **Verlauf öffnen.** Klicke oben auf «Verlauf». Am Anfang siehst du die letzten 7 Tage, die neusten Einträge zuoberst.
2. **Zeitraum wählen.** Wähle «Heute», «Gestern», «7 Tage», «30 Tage» oder «Zeitraum» mit eigenem Von- und Bis-Datum (A).
3. **Eingrenzen.** Wähle eine Person, einen Bereich oder eine Art (B), zum Beispiel «Nur Änderungen» oder «Nur Geöffnetes».
4. **Suchen.** Tippe ins Feld «Suchen…» eine Zimmernummer, einen Namen oder eine Ticketnummer und klicke auf «Suchen» (C).
5. **Eintrag öffnen.** Klicke auf einen Eintrag (D). Er klappt auf und zeigt «Wer», «Wann», «Gerät» und «Betrifft».

```screen
title: Der Reiter «Verlauf» mit der Suche nach Zimmer 214
url: /a/activity-log?tab=verlauf
width: 1320
height: 800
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
.scr-vp .atb{padding:12px 20px;background-color:#1d2737}
.scr-vp .tabsw{display:inline-flex;padding:2px;border-radius:10px;background:rgba(255,255,255,.04)}
.scr-vp .tabsw span{padding:6px 16px;border-radius:7px;font-size:14px;color:#94a3b8}
.scr-vp .tabsw span.on{background:rgba(255,255,255,.1);color:#fff;font-weight:500}
.scr-vp .dc{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .ds{display:flex;align-items:center;min-height:38px;padding:0 34px 0 12px;border-radius:10px;border:1px solid #2d3a4f;background:#1a2332;font-size:14px;color:#fff;position:relative}
.scr-vp .ds.sel::before{content:'';position:absolute;right:14px;top:50%;width:7px;height:7px;margin-top:-6px;border-right:1.8px solid #94a3b8;border-bottom:1.8px solid #94a3b8;transform:rotate(45deg)}
.scr-vp .ae{display:flex;align-items:flex-start;gap:12px;padding:12px 16px;border-top:1px solid rgba(45,58,79,.4)}
.scr-vp .ae:first-child{border-top:0}
.scr-vp .ae-s{font-size:15px;color:#e2e8f0;line-height:1.35}
.scr-vp .ae-s b{font-weight:500;color:#fff}
.scr-vp .ae-m{display:flex;align-items:center;gap:8px;margin-top:4px;font-size:12px;color:#94a3b8}
.scr-vp .ae-t{margin-left:auto;font-size:12px;color:#94a3b8;padding-top:2px}
.scr-vp .dt{font-size:12px;color:#94a3b8}
.scr-vp .dd{font-size:14px;color:#e2e8f0;margin-top:2px}
.scr-vp .dh{padding:0 4px;margin-bottom:8px;font-size:14px;font-weight:500;color:#cbd5e1}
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
        <div class="asb-i"><span><i data-i="IconGuide"></i></span>Guides</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>To-Do-Vorlagen</div>
        <div class="asb-i"><span><i data-i="IconPackage"></i></span>Leihartikel</div>
      </div>
      <div><div class="asb-g">Statistiken</div>
        <div class="asb-i"><span><i data-i="IconReservations"></i></span>Reservierungen</div>
        <div class="asb-i"><span><i data-i="IconArrivalCheck"></i></span>Anreise-Check Vorschau</div>
        <div class="asb-i on"><span><i data-i="IconClipboard"></i></span>Aktivitätsprotokoll</div>
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Aktivitätsprotokoll</div><div class="hd-s">Wer war da, wer ist gerade aktiv, und wer hat was gemacht.</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div class="atb"><div class="tabsw"><span>Heute</span><span class="on">Verlauf</span><span>Person</span></div></div>
    <div class="bd" style="padding:24px 72px">
      <div class="col" style="gap:20px;max-width:896px;margin:0 auto">
        <div class="col" style="gap:12px">
          <div><div class="tabsw" data-pin="A" data-at="r"><span style="padding:6px 12px">Heute</span><span style="padding:6px 12px">Gestern</span><span class="on" style="padding:6px 12px;font-weight:400">7 Tage</span><span style="padding:6px 12px">30 Tage</span><span style="padding:6px 12px">Zeitraum</span></div></div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1.5fr;gap:8px">
            <div class="ds sel" data-pin="B" data-at="l">Alle Personen</div>
            <div class="ds sel">Alle Bereiche</div>
            <div class="ds sel">Alle Arten</div>
            <div class="row g8"><div class="ds grow" style="padding-right:12px">214</div><span class="ds none" style="padding:0 12px;color:#e2e8f0" data-pin="C" data-at="b">Suchen</span></div>
          </div>
          <div class="row" style="gap:24px;padding:0 4px"><span class="chk" style="color:#cbd5e1">Nur Fehler</span><span class="chk" style="color:#cbd5e1">Technisches anzeigen</span></div>
        </div>
        <div>
          <div class="dh">Heute · Sonntag, 13. Dezember</div>
          <div class="dc">
            <div style="background:rgba(255,255,255,.04)">
              <div class="ae" style="border-top:0"><span class="av a3">LH</span><div><div class="ae-s"><span style="padding-right:8px" data-pin="D" data-at="r"><b>Lena Hofer</b> hat Zimmer 214 als sauber gemeldet</span></div><div class="ae-m"><span>Zimmer &amp; Reinigung</span><span>·</span><span>iPhone · Safari</span></div></div><span class="ae-t">10:42</span></div>
              <div style="padding:0 16px 16px 60px">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px 24px">
                  <div><div class="dt">Wer</div><div class="dd"><span class="white" style="text-decoration:underline;text-decoration-color:rgba(255,255,255,.2);text-underline-offset:4px">Lena Hofer</span><span class="mut"> · lena.hofer@example.com</span></div></div>
                  <div><div class="dt">Wann</div><div class="dd">13.12.2026, 10:42</div></div>
                  <div><div class="dt">Gerät</div><div class="dd">iPhone · Safari</div></div>
                  <div><div class="dt">Betrifft</div><div class="dd">Zimmer 214 <span style="margin-left:8px;color:rgba(125,211,252,.9);text-decoration:underline;text-decoration-color:rgba(125,211,252,.3);text-underline-offset:4px;padding-right:8px" data-pin="E" data-at="r">Zimmerakte öffnen →</span></div></div>
                </div>
                <div class="t12 mut" style="margin-top:14px">▸ Technische Details</div>
              </div>
            </div>
            <div class="ae"><span class="av a2">MG</span><div><div class="ae-s"><b>Marco Gerber</b> hat den Service-Auftrag für Zimmer 214 übernommen</div><div class="ae-m"><span>Zimmer &amp; Reinigung</span><span>·</span><span>Windows-PC · Chrome</span></div></div><span class="ae-t">09:15</span></div>
          </div>
        </div>
        <div>
          <div class="dh">Gestern · Samstag, 12. Dezember</div>
          <div class="dc">
            <div class="ae"><span class="av a5">SB</span><div><div class="ae-s"><b>Sara Brunner</b> hat Zimmer 214 kontrolliert</div><div class="ae-m"><span>Zimmer &amp; Reinigung</span><span>·</span><span>Android-Handy · Chrome</span></div></div><span class="ae-t">14:31</span></div>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Der Zeitraum.
B: Filter nach Person, Bereich und Art.
C: Sucht nach dem Wort im Feld daneben.
D: Ein geöffneter Eintrag mit allen Angaben.
E: Springt direkt zum Zimmer.
```

Unter «Betrifft» führt ein Link direkt zum Objekt (E), etwa «Zimmerakte öffnen» oder «Reservierung öffnen». «Ältere Einträge laden» ganz unten zeigt weitere Einträge.

## Eine Person nachschlagen oder abmelden

1. **Person suchen.** Klicke oben auf «Person» und tippe den Namen ins Suchfeld. Oder klicke irgendwo im Protokoll auf einen Namen.
2. **Person öffnen.** Klicke auf die Person. Oben stehen Name, E-Mail-Adresse und ob sie gerade aktiv ist.
3. **Geräte prüfen.** Unter «Geräte und Anmeldungen der letzten 30 Tage» (A) steht jedes Gerät mit Anmeldung und letzter Aktivität oder wie die Sitzung geendet hat.
4. **Gerät abmelden.** Ist die Person noch auf einem Gerät angemeldet, das sie nicht mehr benutzt, klicke daneben auf «Abmelden» (B). Bestätige die Frage „Sitzung von … beenden?“.
5. **Verlauf lesen.** Darunter steht alles, was die Person gemacht hat (C). Die Filter sind dieselben wie im Reiter «Verlauf».

```screen
title: Eine Person im Reiter «Person»
url: /a/activity-log?tab=person
width: 1320
height: 560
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
.scr-vp .atb{padding:12px 20px;background-color:#1d2737}
.scr-vp .tabsw{display:inline-flex;padding:2px;border-radius:10px;background:rgba(255,255,255,.04)}
.scr-vp .tabsw span{padding:6px 16px;border-radius:7px;font-size:14px;color:#94a3b8}
.scr-vp .tabsw span.on{background:rgba(255,255,255,.1);color:#fff;font-weight:500}
.scr-vp .dc{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .od{display:inline-block;width:8px;height:8px;border-radius:50%;background:#34d399}
.scr-vp .od.off{background:rgba(255,255,255,.15)}
.scr-vp .dv{display:flex;align-items:center;gap:8px;font-size:12px;color:#94a3b8;margin-top:6px}
.scr-vp .dv:first-child{margin-top:0}
.scr-vp .dv .od{width:6px;height:6px}
.scr-vp .dv b{font-weight:400;color:#cbd5e1}
.scr-vp .abm{border-radius:6px;border:1px solid rgba(45,58,79,.8);padding:1px 6px;font-size:11px;color:#cbd5e1}
.scr-vp .dh{padding:0 4px;margin-bottom:8px;font-size:14px;font-weight:500;color:#cbd5e1}
.scr-vp .ds{display:flex;align-items:center;min-height:38px;padding:0 34px 0 12px;border-radius:10px;border:1px solid #2d3a4f;background:#1a2332;font-size:14px;color:#fff;position:relative}
.scr-vp .ds.sel::before{content:'';position:absolute;right:14px;top:50%;width:7px;height:7px;margin-top:-6px;border-right:1.8px solid #94a3b8;border-bottom:1.8px solid #94a3b8;transform:rotate(45deg)}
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
        <div class="asb-i"><span><i data-i="IconGuide"></i></span>Guides</div>
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>To-Do-Vorlagen</div>
        <div class="asb-i"><span><i data-i="IconPackage"></i></span>Leihartikel</div>
      </div>
      <div><div class="asb-g">Statistiken</div>
        <div class="asb-i"><span><i data-i="IconReservations"></i></span>Reservierungen</div>
        <div class="asb-i"><span><i data-i="IconArrivalCheck"></i></span>Anreise-Check Vorschau</div>
        <div class="asb-i on"><span><i data-i="IconClipboard"></i></span>Aktivitätsprotokoll</div>
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Aktivitätsprotokoll</div><div class="hd-s">Wer war da, wer ist gerade aktiv, und wer hat was gemacht.</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span></div>
    </header>
    <div class="atb"><div class="tabsw"><span>Heute</span><span>Verlauf</span><span class="on">Person</span></div></div>
    <div class="bd" style="padding:24px 72px">
      <div class="col" style="gap:24px;max-width:896px;margin:0 auto">
        <div class="t14 mut">← Alle Personen</div>
        <div class="row g16"><span class="av a2" style="width:52px;height:52px;font-size:16px">MG</span><div><div class="row g8"><span class="t18 b white">Marco Gerber</span><span class="od"></span></div><div class="t14 mut">marco.gerber@example.com · gerade aktiv</div></div></div>
        <div>
          <div class="dh"><span style="padding-right:8px" data-pin="A" data-at="r">Geräte und Anmeldungen der letzten 30 Tage</span></div>
          <div class="dc" style="padding:12px 16px">
            <div class="dv"><span class="od"></span><b>Windows-PC · Chrome</b><span>angemeldet 13.12., 06:41</span><span>· zuletzt aktiv vor 2 Min.</span><span class="abm" data-pin="B" data-at="tr">Abmelden</span></div>
            <div class="dv"><span class="od off"></span><b>Chrome-Erweiterung · Windows-PC</b><span>angemeldet 13.12., 06:43</span><span>· abgemeldet 13.12., 07:30</span></div>
            <div class="dv"><span class="od off"></span><b>iPhone · Safari</b><span>angemeldet 11.12., 14:02</span><span>· abgelaufen 12.12., 02:10</span></div>
            <div class="dv"><span class="od off"></span><b>Windows-PC · Edge</b><span>angemeldet 10.12., 15:20</span><span>· von Admin beendet 10.12., 23:05</span></div>
          </div>
        </div>
        <div>
          <div class="dh"><span style="padding-right:8px" data-pin="C" data-at="r">Verlauf</span></div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1.5fr;gap:8px">
            <div class="ds sel">Alle Bereiche</div><div class="ds sel">Alle Arten</div><div class="row g8"><div class="ds grow" style="color:#94a3b8;padding-right:12px">Suchen…</div><span class="ds" style="padding:0 12px;color:#e2e8f0">Suchen</span></div>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Alle Geräte der letzten 30 Tage.
B: Meldet dieses Gerät ab.
C: Alles, was diese Person gemacht hat.
```

> **Ergebnis:** Nach «Abmelden» wird das Gerät innerhalb einer Minute abgemeldet, und beim Gerät steht «von Admin beendet». Das Konto bleibt aktiv. Soll jemand gar nicht mehr hinein, deaktivierst du das Konto (siehe ADM-01).

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| „Für das Aktivitätsprotokoll fehlt die Berechtigung.“ | Dein Konto darf das Protokoll nicht sehen. Ein anderer Admin kann es dir über eine Rolle freigeben (siehe ADM-02). |
| „Keine Einträge für diese Auswahl.“ | Den Zeitraum vergrössern, die Filter auf «Alle …» stellen und das Suchfeld leeren. |
| Oben steht rot „Auffällige Anmeldeversuche in den letzten 24 Stunden“. | Frag die Person, ob sie es selbst war. Wenn nicht, setz ihr ein neues Passwort (siehe ADM-01). |
| „Die Sitzung konnte nicht beendet werden.“ | Die Seite neu laden und noch einmal auf «Abmelden» klicken. |
| „Das Protokoll konnte nicht geladen werden.“ | Die Seite neu laden. Bleibt die Meldung, ist PrizeBern vielleicht gerade nicht erreichbar. |

## Häufige Fragen

### Jemand ist gerade aktiv, obwohl er schon zu Hause ist. Wie geht das?

Die App ist auf einem seiner Geräte noch offen, zum Beispiel am Computer der Rezeption. Auch dann gilt er als aktiv. Melde das Gerät bei Bedarf ab.

### Sehe ich, wer welche Seite angeschaut hat?

Nur bei Gästedaten. Diese Einträge tragen «Geöffnet». Wer andere Seiten anschaut, steht nicht im Protokoll.

### Warum steht bei einem Gerät „Chrome-Erweiterung“?

Die Person hat über die Browser-Erweiterung gearbeitet (siehe GST-03).

### Wie finde ich technische Probleme?

Wähle im Reiter «Verlauf» «Nur Fehler». Viele Fehler bei derselben Aktion deuten auf ein technisches Problem hin. Die Angaben unter «Technische Details» im Eintrag helfen bei der Fehlersuche.

### Kann ich Einträge ändern oder löschen?

Nein. Auf der Seite kannst du Einträge nur lesen.
