---
code: GST-03
title: PrizeBern Panel
subtitle: Die Erweiterung für Google Chrome. Chat, To-Do-Liste, Schichtübergabe und mehr am rechten Rand jeder Website, auch neben EMMA.
topic: gaeste
audience: Rezeption
where: Google Chrome › rechter Bildschirmrand
device: Computer mit Google Chrome
version: 1.3
updated: 2027-01-01
keywords: PrizeBern Panel, Extension, Erweiterung, Chrome, Browser-Erweiterung, Sidepanel, Installieren, ZIP, Entwicklermodus, Anmelden, Kategorien, Chat-Benachrichtigungen, Einstellungen, EMMA, Anzeige in EMMA, Schriftgrösse, Grösse, ausblenden, BernTicket, Zimmervorschlag
related: GST-04, GRU-01, ZIM-09
---

Das PrizeBern Panel ist eine Erweiterung für Google Chrome. Es legt den Team-Chat, die To-Do-Liste, die Schichtübergabe und weitere Werkzeuge an den rechten Rand jeder Website, auch neben EMMA. So musst du für eine kurze Notiz nicht das Fenster wechseln.

## In Kürze

- Du installierst das Panel einmal pro Computer. Danach ist es auf jeder Website da.
- Du meldest dich mit denselben Zugangsdaten an wie auf prizebern.com.
- In EMMA zeigt das Panel zusätzlich BernTicket-Codes und Zimmervorschläge.

## Bevor du startest

Du brauchst Google Chrome. In anderen Browsern funktioniert das Panel nicht.

## Was das Panel kann

Die Abläufe im Panel sind dieselben wie auf der Website. Es gibt diese Kategorien:

| Kategorie | Was du dort machst |
| --- | --- |
| «BernTicket» | Aktivierungscodes suchen, kopieren und Tickets erstellen (siehe GST-04) |
| «Chat» | Den Team-Chat lesen und schreiben |
| «To-Do-Liste» | Die Aufgaben der Schicht abhaken und an die nächste Schicht übergeben |
| «Schichtübergabe» | Notizen für die Schicht lesen, schreiben und abhaken |
| «Beschwerden» | Eine Beschwerde erfassen und sehen, welche Zimmer am meisten haben |
| «Frühstück-Sonderwünsche» | Einen Wunsch für ein Zimmer erfassen und erledigen |
| «Leihartikel» | Einen Artikel an ein Zimmer ausleihen und zurücknehmen |

## Das Panel installieren

1. **Installationsseite öffnen.** Öffne prizebern.com/extension-install. Du findest sie auch unter «Profil & Einstellungen» › «Installationsanleitung».
2. **ZIP herunterladen.** Klicke auf «Extension herunterladen (.zip)» (A).
3. **Entpacken.** Entpacke die Datei in einen Ordner, den du nicht wieder löschst.
4. **Erweiterungen öffnen.** Tippe in Chrome `chrome://extensions` in die Adresszeile. Schalte oben rechts den «Entwicklermodus» ein.
5. **Panel laden.** Klicke auf «Entpackte Erweiterung laden» und wähle den entpackten Ordner. Darin liegt die Datei `manifest.json`.

```screen
title: Die Installationsseite des Panels
url: /extension-install
theme: light
width: 900
height: 500
---
<div style="display:flex;justify-content:center;padding:36px 24px">
  <div style="width:512px" class="col g16">
    <div><div style="font-size:24px;font-weight:600;color:#1e293b">PrizeBern Panel installieren</div><div class="t14 mut mt8">Die Chrome Extension zeigt Schichtübergabe und weitere Funktionen als Sidepanel auf jeder Website.</div></div>
    <div class="card" style="padding:18px 20px"><div class="t14 b ink">Empfohlen: Chrome Web Store</div><div class="t14 mut mt8">Sobald die Extension im Chrome Web Store veröffentlicht ist, installierst du sie dort — Updates kommen dann automatisch.</div></div>
    <div class="card" style="padding:18px 20px">
      <div class="t14 b ink">Manuell (ZIP / Entwickler)</div>
      <div class="t14 mut mt8">Lade die ZIP-Datei herunter (auch im Profil unter „Chrome Extension herunterladen“).</div>
      <span class="btn mt12" data-pin="A" data-at="r" style="min-height:44px">Extension herunterladen (.zip)</span>
      <div class="t14 mut mt12" style="line-height:1.7">1. ZIP entpacken<br>2. Öffne <b class="ink">chrome://extensions</b><br>3. Aktiviere <b class="ink">Entwicklermodus</b></div>
    </div>
  </div>
</div>
---
A: Lädt das Panel als ZIP-Datei herunter.
```

> **Wichtig:** Chrome liest das Panel aus dem entpackten Ordner. Löschst oder verschiebst du ihn, verschwindet das Panel.

## Panel öffnen und anmelden

Nach der Installation steht auf jeder Website am rechten Rand ein kleiner dunkler Reiter mit dem Prize-Logo.

```screen
title: Der Reiter am rechten Rand einer Website
device: bare
width: 820
height: 300
---
<div style="background:#e5e7eb;padding:24px 56px 52px;display:flex;justify-content:center">
  <div style="width:700px;height:224px;background:#fff;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);overflow:hidden;position:relative">
    <div class="row g6" style="padding:10px 14px;background:#f1f5f9;border-bottom:1px solid #e2e8f0"><span class="dot" style="background:#cbd5e1"></span><span class="dot" style="background:#cbd5e1"></span><span class="dot" style="background:#cbd5e1"></span><span style="margin-left:12px;flex:1;max-width:300px;height:18px;border-radius:9px;background:#fff"></span></div>
    <div style="padding:22px 24px" class="col g12">
      <div style="height:14px;width:220px;border-radius:4px;background:#cbd5e1"></div>
      <div style="height:10px;width:420px;border-radius:4px;background:#e2e8f0"></div>
      <div style="height:10px;width:380px;border-radius:4px;background:#e2e8f0"></div>
      <div style="height:10px;width:400px;border-radius:4px;background:#e2e8f0"></div>
    </div>
    <div data-pin="A" data-at="l" style="position:absolute;right:0;top:94px;width:40px;height:72px;border-radius:12px 0 0 12px;background:linear-gradient(180deg,#1a2332 0%,#141c28 100%);border:1px solid #2d3a4f;border-right:0;display:flex;align-items:center;justify-content:center;box-shadow:-4px 0 20px rgba(26,35,50,.25)"><span style="font:italic 700 15px/1 Georgia,serif;color:#fff">p</span></div>
  </div>
</div>
---
A: Öffnet das PrizeBern Panel.
```

1. **Panel öffnen.** Klicke auf den Reiter (A). Das Panel klappt auf.
2. **E-Mail-Adresse eingeben.** Tippe ins Feld «E-Mail» deine E-Mail-Adresse.
3. **Passwort eingeben.** Tippe dein Passwort ins Feld «Passwort». Mit «Merken» steht deine E-Mail-Adresse beim nächsten Mal schon da.
4. **Anmelden.** Klicke auf «Anmelden». Du siehst die Kategorien.

Das Panel bleibt offen oder zu, auch wenn du die Website wechselst. Zuklappen kannst du es mit dem Pfeil oben rechts im Panel.

## Die Kategorien

Auf der Startseite stehen alle Kategorien, zuoberst der Chat. Jede zeigt, was heute ansteht.

```screen
title: Das Panel am rechten Rand, hier über einer Seite in EMMA
url: fip.hec.radissonhotels.com
width: 1100
height: 432
---
<div style="position:relative;height:432px;background:#f1f5f9;overflow:hidden">
  <div class="row between" style="padding:14px 24px;background:#fff;border-bottom:1px solid #e2e8f0"><div style="height:14px;width:160px;border-radius:4px;background:#cbd5e1"></div><div class="row g8"><div style="height:24px;width:80px;border-radius:6px;background:#e2e8f0"></div><div style="height:24px;width:80px;border-radius:6px;background:#e2e8f0"></div></div></div>
  <div style="padding:24px;width:700px" class="col g16">
    <div style="background:#fff;border-radius:10px;padding:18px;border:1px solid #e2e8f0" class="col g10"><div style="height:12px;width:240px;border-radius:4px;background:#cbd5e1"></div><div style="height:9px;width:520px;border-radius:4px;background:#e2e8f0"></div><div style="height:9px;width:480px;border-radius:4px;background:#e2e8f0"></div><div style="height:9px;width:500px;border-radius:4px;background:#e2e8f0"></div></div>
    <div style="background:#fff;border-radius:10px;padding:18px;border:1px solid #e2e8f0" class="col g10"><div style="height:12px;width:200px;border-radius:4px;background:#cbd5e1"></div><div style="height:9px;width:540px;border-radius:4px;background:#e2e8f0"></div><div style="height:9px;width:460px;border-radius:4px;background:#e2e8f0"></div></div>
    <div style="background:#fff;border-radius:10px;padding:18px;border:1px solid #e2e8f0" class="col g10"><div style="height:12px;width:220px;border-radius:4px;background:#cbd5e1"></div><div style="height:9px;width:500px;border-radius:4px;background:#e2e8f0"></div></div>
  </div>
  <div style="position:absolute;right:0;top:6px;width:300px;height:420px;border-radius:12px 0 0 12px;overflow:hidden;border:1px solid #2d3a4f;border-right:0;box-shadow:-4px 0 24px rgba(26,35,50,.22)">
<div style="background:#1A2332;height:420px;font-size:12px;overflow:hidden">
  <div class="row between" style="padding:11px 10px 11px 14px">
    <div style="font-size:14px;color:#94A3B8">Guten Morgen, <span style="color:#E8EDF4;font-weight:500">Lea</span></div>
    <div class="row g8" style="color:#94A3B8"><span class="av" data-pin="A" data-at="b" style="width:30px;height:30px;background:#3B6FA0;font-size:11px">LB</span><i data-i="chevron-right" class="s14"></i></div>
  </div>
  <div style="margin:0 10px;border:1px solid #2D3A4F;border-radius:12px;background:#1F2938;padding:12px">
    <div class="row g10"><span style="width:32px;height:32px;border-radius:9px;background:#22344A;display:inline-flex;align-items:center;justify-content:center;color:#9CC3E6"><i data-i="IconChat" class="s16"></i></span><div class="grow"><div style="font-size:13px;font-weight:600;color:#E8EDF4">Chat</div><div style="font-size:11px;color:#94A3B8">vor 4 Min. · 3 Nachrichten heute</div></div><i data-i="chevron-right" class="s14" style="color:#5E6F87"></i></div>
    <div style="margin-top:10px;color:#C9D3DF"><span style="color:#E8EDF4;font-weight:500">Marko:</span> Lift 2 läuft wieder.</div>
  </div>
  <div style="padding:8px 10px">
    <div class="row" style="gap:12px;padding:6px 8px"><span style="width:32px;height:32px;border-radius:9px;background:#212C3D;display:inline-flex;align-items:center;justify-content:center;color:#9FB0C4"><i data-i="IconTicket" class="s16"></i></span><div class="grow"><div style="font-size:12.5px;font-weight:500;color:#E8EDF4;white-space:nowrap">BernTicket</div><div style="font-size:11px;color:#94A3B8">Aktivierungscode suchen &amp; erstellen</div></div><i data-i="chevron-right" class="s14" style="color:#5E6F87"></i></div>
    <div class="row" style="gap:12px;padding:6px 8px"><span style="width:32px;height:32px;border-radius:9px;background:#212C3D;display:inline-flex;align-items:center;justify-content:center;color:#9FB0C4"><i data-i="IconClipboard" class="s16"></i></span><div class="grow"><div style="font-size:12.5px;font-weight:500;color:#E8EDF4;white-space:nowrap">To-Do-Liste</div><div data-pin="B" data-at="in" style="font-size:11px;color:#94A3B8">2 offen · Frühschicht</div></div><span style="border-radius:99px;padding:2px 8px;font-size:10.5px;background:#3A3222;color:#F2D49B">2</span><i data-i="chevron-right" class="s14" style="color:#5E6F87"></i></div>
    <div class="row" style="gap:12px;padding:6px 8px"><span style="width:32px;height:32px;border-radius:9px;background:#212C3D;display:inline-flex;align-items:center;justify-content:center;color:#9FB0C4"><i data-i="IconGuide" class="s16"></i></span><div class="grow"><div style="font-size:12.5px;font-weight:500;color:#E8EDF4;white-space:nowrap">Schichtübergabe</div><div style="font-size:11px;color:#94A3B8">1 offen</div></div><span style="border-radius:99px;padding:2px 8px;font-size:10.5px;background:#3A3222;color:#F2D49B">1</span><i data-i="chevron-right" class="s14" style="color:#5E6F87"></i></div>
    <div class="row" style="gap:12px;padding:6px 8px"><span style="opacity:.45;width:32px;height:32px;border-radius:9px;background:#212C3D;display:inline-flex;align-items:center;justify-content:center;color:#9FB0C4"><i data-i="alert" class="s16"></i></span><div class="grow"><div style="font-size:12.5px;font-weight:500;color:#77839A">Beschwerden</div><div data-pin="C" data-at="in" style="font-size:11px;color:#65718A">Keine Berechtigung</div></div><i data-i="chevron-right" class="s14" style="color:#5E6F87"></i></div>
    <div class="row" style="gap:12px;padding:6px 8px"><span style="width:32px;height:32px;border-radius:9px;background:#212C3D;display:inline-flex;align-items:center;justify-content:center;color:#9FB0C4"><i data-i="coffee" class="s16"></i></span><div class="grow"><div style="font-size:12.5px;font-weight:500;color:#E8EDF4;white-space:nowrap">Frühstück-Sonderwünsche</div><div style="font-size:11px;color:#94A3B8">1 Sonderwunsch heute</div></div><span style="border-radius:99px;padding:2px 8px;font-size:10.5px;background:#243044;color:#B9C6D6">1</span><i data-i="chevron-right" class="s14" style="color:#5E6F87"></i></div>
    <div class="row" style="gap:12px;padding:6px 8px"><span style="width:32px;height:32px;border-radius:9px;background:#212C3D;display:inline-flex;align-items:center;justify-content:center;color:#9FB0C4"><i data-i="box" class="s16"></i></span><div class="grow"><div style="font-size:12.5px;font-weight:500;color:#E8EDF4;white-space:nowrap">Leihartikel</div><div style="font-size:11px;color:#94A3B8">2 Ausleihen heute</div></div><span style="border-radius:99px;padding:2px 8px;font-size:10.5px;background:#243044;color:#B9C6D6">2</span><i data-i="chevron-right" class="s14" style="color:#5E6F87"></i></div>
  </div>
</div>
  </div>
</div>
---
A: Öffnet Einstellungen und «Abmelden».
B: Was heute ansteht.
C: Diese Kategorie ist für dich nicht freigeschaltet.
``````

Klicke auf eine Kategorie, um sie zu öffnen. Mit dem Pfeil oben links kommst du zurück zu den Kategorien.

## Neue Chat-Nachrichten

Kommt eine neue Nachricht im Team-Chat, erscheint unten links auf der Website eine kleine Meldung „Neue Nachricht von …“, und ein kurzer Ton spielt. Das passiert nicht, wenn du den Chat im Panel gerade offen hast.

So schaltest du die Meldungen aus oder wieder ein:

1. **Menü öffnen.** Klicke oben rechts im Panel auf dein Bild.
2. **Umschalten.** Klicke auf «Chat-Benachrichtigungen». Die Änderung gilt sofort.

## Das Panel in EMMA

Bist du im Panel angemeldet, zeigt es auch in EMMA selbst Hilfen an:

- **BernTicket-Code.** Beim Check-in, in der Reservierung und in der Check-in-Liste steht der Aktivierungscode des Gastes. Ein Klick kopiert ihn (siehe GST-04).
- **Zimmervorschlag.** Hat eine heutige Anreise noch kein Zimmer, schlägt das Panel eines vor und zeigt den Status. Erst dein Klick teilt es zu (siehe ZIM-09).

Bist du im Panel nicht angemeldet, steht dort nur ein Hinweis, dass du dich anmelden sollst.

## Anzeige in EMMA anpassen

Sind dir die Codes oder Vorschläge in EMMA zu klein? Oder brauchst du sie an einer Stelle nicht? Beides stellst du im Panel ein. Am Anfang ist alles eingeschaltet.

1. **Menü öffnen.** Klicke oben rechts im Panel auf dein Bild.
2. **Anzeige öffnen.** Klicke auf «Anzeige in EMMA».
3. **Ein- oder ausblenden.** Der Schalter (A) blendet die Codes oder Vorschläge an dieser Stelle ein oder aus.
4. **Grösse einstellen.** Ziehe den Regler (B) nach rechts für grösser oder nach links für kleiner. In der Vorschau (C) siehst du, wie es aussieht.

```screen
title: Die Einstellung «Anzeige in EMMA» im Panel
device: bare
width: 920
height: 510
---
<div style="background:#e5e7eb;height:510px;display:flex;justify-content:center;align-items:center">
<div style="width:300px;background:#1A2332;border-radius:16px;font-size:12px;padding-bottom:12px">
  <div class="row g8" style="padding:8px 12px;border-bottom:1px solid #243044;color:#94A3B8"><i data-i="chevron-left" class="s14"></i><div class="grow"><div style="font-size:13px;font-weight:600;color:#E8EDF4">Anzeige in EMMA</div><div style="font-size:10.5px">Nur in diesem Browser, sofort sichtbar</div></div><i data-i="chevron-right" class="s14"></i></div>
  <div data-pin="C" data-at="r" style="margin:12px 12px 0;border-radius:12px;background:#F3F5F7;padding:8px 12px 14px">
    <div style="font-size:10.5px;color:#6A7686">Vorschau · Check-in-Liste</div>
    <div class="row" style="justify-content:center;margin-top:8px"><span class="row g6" style="border:1px solid #F0D3D3;background:#FBEEEE;color:#9E2F2F;border-radius:7px;padding:2px 8px;font:600 15px/1.3 Consolas,Menlo,monospace;letter-spacing:.05em"><i data-i="IconTicket" class="s14"></i>K7M4QX</span></div>
  </div>
  <div style="padding:0 8px">
    <div style="padding:10px 8px 4px;font-size:11px;font-weight:500;color:#94A3B8">BernTicket-Codes</div>
    <div style="padding:6px 8px;border-radius:10px">
      <div class="row between"><div><div style="font-size:12.5px;color:#E8EDF4">Reservierung und Check-in</div></div><span data-pin="A" data-at="r" style="width:32px;height:18px;border-radius:99px;background:#3B6FA0;position:relative;display:inline-block"><span style="position:absolute;top:2px;right:2px;width:14px;height:14px;border-radius:99px;background:#fff"></span></span></div>
      <div class="row g8" style="margin-top:8px;color:#94A3B8"><span style="font-size:10px">A</span><span class="grow" style="height:4px;border-radius:99px;background:linear-gradient(to right,#5A8FC0 25%,#34435A 25%);position:relative"><span style="position:absolute;left:calc(25% - 7px);top:-5px;width:14px;height:14px;border-radius:99px;background:#E8EDF4"></span></span><span style="font-size:15px">A</span><span style="width:38px;text-align:right;font-size:11px">100 %</span></div>
    </div>
    <div style="padding:6px 8px;border-radius:10px;background:rgba(255,255,255,.04)">
      <div class="row between"><div><div style="font-size:12.5px;color:#E8EDF4">Check-in-Liste</div></div><span style="width:32px;height:18px;border-radius:99px;background:#3B6FA0;position:relative;display:inline-block"><span style="position:absolute;top:2px;right:2px;width:14px;height:14px;border-radius:99px;background:#fff"></span></span></div>
      <div class="row g8" style="margin-top:8px;color:#94A3B8"><span style="font-size:10px">A</span><span data-pin="B" data-at="b" class="grow" style="height:4px;border-radius:99px;background:linear-gradient(to right,#5A8FC0 63%,#34435A 63%);position:relative"><span style="position:absolute;left:calc(63% - 7px);top:-5px;width:14px;height:14px;border-radius:99px;background:#E8EDF4"></span></span><span style="font-size:15px">A</span><span style="width:38px;text-align:right;font-size:11px">130 %</span></div>
    </div>
    <div style="padding:6px 8px;border-radius:10px">
      <div class="row between"><div><div style="font-size:12.5px;color:#94A3B8">Zimmerstatus</div></div><span style="width:32px;height:18px;border-radius:99px;background:#3A4A62;position:relative;display:inline-block"><span style="position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:99px;background:#fff"></span></span></div>
    </div>
    <div style="padding:10px 8px 4px;font-size:11px;font-weight:500;color:#94A3B8">Zimmervorschläge</div>
    <div style="padding:6px 8px;border-radius:10px">
      <div class="row between"><div><div style="font-size:12.5px;color:#E8EDF4">Reservierung und Check-in</div></div><span style="width:32px;height:18px;border-radius:99px;background:#3B6FA0;position:relative;display:inline-block"><span style="position:absolute;top:2px;right:2px;width:14px;height:14px;border-radius:99px;background:#fff"></span></span></div>
      <div class="row g8" style="margin-top:8px;color:#94A3B8"><span style="font-size:10px">A</span><span class="grow" style="height:4px;border-radius:99px;background:linear-gradient(to right,#5A8FC0 25%,#34435A 25%);position:relative"><span style="position:absolute;left:calc(25% - 7px);top:-5px;width:14px;height:14px;border-radius:99px;background:#E8EDF4"></span></span><span style="font-size:15px">A</span><span style="width:38px;text-align:right;font-size:11px">100 %</span></div>
    </div>
    <div style="padding:6px 8px;border-radius:10px">
      <div class="row between"><div><div style="font-size:12.5px;color:#E8EDF4">Check-in-Liste</div><div style="font-size:11px;color:#94A3B8">Mit Knopf „Zuteilen“</div></div><span style="width:32px;height:18px;border-radius:99px;background:#3B6FA0;position:relative;display:inline-block"><span style="position:absolute;top:2px;right:2px;width:14px;height:14px;border-radius:99px;background:#fff"></span></span></div>
      <div class="row g8" style="margin-top:8px;color:#94A3B8"><span style="font-size:10px">A</span><span class="grow" style="height:4px;border-radius:99px;background:linear-gradient(to right,#5A8FC0 25%,#34435A 25%);position:relative"><span style="position:absolute;left:calc(25% - 7px);top:-5px;width:14px;height:14px;border-radius:99px;background:#E8EDF4"></span></span><span style="font-size:15px">A</span><span style="width:38px;text-align:right;font-size:11px">100 %</span></div>
    </div>
  </div>
</div>
</div>
---
A: Blendet diese Stelle in EMMA ein oder aus.
B: Macht die Anzeige kleiner oder grösser.
C: So sieht es in EMMA aus.
```

Du musst nichts speichern, EMMA passt sich sofort an. Die Einstellung gilt nur für den Browser, in dem du sie machst. Mit «Standard wiederherstellen» ganz unten ist alles wieder wie am Anfang.

> **Hinweis:** Blendest du die Zimmervorschläge in der Check-in-Liste aus, verschwinden dort auch das Auswahlfeld und der Knopf «Zuteilen».

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Am rechten Rand ist kein Reiter. | Lade die Seite neu. Prüfe in `chrome://extensions`, ob «PrizeBern Panel» eingeschaltet ist. Fehlt es dort, installiere es neu. |
| „Anmeldung fehlgeschlagen.“ | Prüfe E-Mail-Adresse und Passwort. Es sind dieselben wie auf prizebern.com. |
| „Server nicht erreichbar.“ | Prüfe die Internetverbindung. Bleibt die Meldung, sag einem Admin Bescheid. |
| Eine Kategorie zeigt «Keine Berechtigung». | Diese Kategorie ist für dich nicht freigeschaltet. Brauchst du sie, frag deine Vorgesetzten. |
| In EMMA erscheint kein Code oder kein Vorschlag. | Öffne das Panel und melde dich an. Prüfe dort unter «Anzeige in EMMA», ob die Stelle eingeschaltet ist. Lade danach EMMA neu. |

## Häufige Fragen

### Ich bin auf prizebern.com angemeldet. Muss ich mich im Panel trotzdem anmelden?

Ja. Das Panel hat eine eigene Anmeldung, getrennt von der Website. Die Zugangsdaten sind dieselben.

### Wie bekomme ich eine neue Version?

Lade die neue ZIP-Datei herunter und entpacke sie in denselben Ordner wie vorher. Klicke dann in `chrome://extensions` oben auf «Aktualisieren».

### Gibt es das Panel im Chrome Web Store?

Noch nicht. Sobald es dort ist, steht der Link auf der Installationsseite. Dann kommen neue Versionen von selbst.

### In welcher Sprache erscheint das Panel?

In der Sprache, die du auf prizebern.com eingestellt hast.
