---
code: GST-03
title: PrizeBern Panel
subtitle: Die Erweiterung für Google Chrome. Chat, To-Do-Liste, Schichtübergabe und mehr am rechten Rand jeder Website, auch neben EMMA.
topic: gaeste
audience: Rezeption
where: Google Chrome › rechter Bildschirmrand
device: Computer mit Google Chrome
version: 1.0
updated: 2026-12-13
keywords: PrizeBern Panel, Extension, Erweiterung, Chrome, Browser-Erweiterung, Sidepanel, Installieren, ZIP, Entwicklermodus, Anmelden, Kategorien, Chat-Benachrichtigungen, Einstellungen, EMMA, BernTicket, Zimmervorschlag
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

| Kachel | Was du dort machst |
| --- | --- |
| «BernTicket» | Aktivierungscodes suchen, kopieren und Tickets erstellen (siehe GST-04) |
| «Chat» | Den Team-Chat lesen und schreiben |
| «To-Do-Liste» | Die Aufgaben der Schicht abhaken und an die nächste Schicht übergeben |
| «Schichtübergabe» | Notizen für die Schicht lesen, schreiben und abhaken |
| «Beschwerden» | Eine Beschwerde erfassen und erledigen |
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

Auf der Startseite des Panels stehen die Kategorien als Kacheln. Jede Kachel zeigt, was heute ansteht.

```screen
title: Das Panel am rechten Rand, hier über einer Seite in EMMA
url: fip.hec.radissonhotels.com
width: 1100
height: 560
---
<div style="position:relative;height:560px;background:#f1f5f9;overflow:hidden">
  <div class="row between" style="padding:14px 24px;background:#fff;border-bottom:1px solid #e2e8f0"><div style="height:14px;width:160px;border-radius:4px;background:#cbd5e1"></div><div class="row g8"><div style="height:24px;width:80px;border-radius:6px;background:#e2e8f0"></div><div style="height:24px;width:80px;border-radius:6px;background:#e2e8f0"></div></div></div>
  <div style="padding:24px;width:700px" class="col g16">
    <div style="background:#fff;border-radius:10px;padding:18px;border:1px solid #e2e8f0" class="col g10"><div style="height:12px;width:240px;border-radius:4px;background:#cbd5e1"></div><div style="height:9px;width:520px;border-radius:4px;background:#e2e8f0"></div><div style="height:9px;width:480px;border-radius:4px;background:#e2e8f0"></div><div style="height:9px;width:500px;border-radius:4px;background:#e2e8f0"></div></div>
    <div style="background:#fff;border-radius:10px;padding:18px;border:1px solid #e2e8f0" class="col g10"><div style="height:12px;width:200px;border-radius:4px;background:#cbd5e1"></div><div style="height:9px;width:540px;border-radius:4px;background:#e2e8f0"></div><div style="height:9px;width:460px;border-radius:4px;background:#e2e8f0"></div></div>
    <div style="background:#fff;border-radius:10px;padding:18px;border:1px solid #e2e8f0" class="col g10"><div style="height:12px;width:220px;border-radius:4px;background:#cbd5e1"></div><div style="height:9px;width:500px;border-radius:4px;background:#e2e8f0"></div></div>
  </div>
  <div style="position:absolute;right:0;top:30px;width:300px;height:500px;border-radius:12px 0 0 12px;overflow:hidden;border:1px solid #2d3a4f;border-right:0;box-shadow:-4px 0 24px rgba(26,35,50,.22)">
<div style="background:#1A2332;height:500px;font-size:12px;overflow:hidden">
  <div class="row between" style="padding:10px;border-bottom:1px solid #2D3A4F">
    <div class="row g8"><span class="av" style="width:34px;height:34px;background:#3B6FA0">LB</span><div><div style="font-size:13px;font-weight:600;color:#fff">Lea Beispiel</div><div style="font-size:10px;color:#94A3B8">lea.beispiel@example.com</div></div></div>
    <div class="row g2" data-pin="A" data-at="b" style="color:#94A3B8"><span style="width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center"><i data-i="IconSettings" class="s14"></i></span><span style="width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center"><i data-i="logout" class="s14"></i></span><span style="width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center"><i data-i="chevron-right" class="s14"></i></span></div>
  </div>
  <div style="padding:10px 12px;border-bottom:1px solid rgba(45,58,79,.8)"><div style="font:italic 700 18px/1 Georgia,serif;color:#fff;opacity:.9">prize</div><div style="margin-top:6px;font-size:10px;font-weight:500;letter-spacing:.14em;text-transform:uppercase;color:#94A3B8">Kategorien</div></div>
  <div class="col g8" style="padding:10px">
    <div class="row g12" style="padding:12px;border-radius:16px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"><span style="width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,rgba(255,255,255,.15),rgba(255,255,255,.05));display:inline-flex;align-items:center;justify-content:center;color:#fff"><i data-i="IconTicket" class="s16"></i></span><div class="grow"><div style="font-size:13px;font-weight:600;color:#fff">BernTicket</div><div style="font-size:11px;font-weight:500;color:rgba(186,230,253,.9);margin-top:2px">Aktivierungscode suchen &amp; erstellen</div></div><i data-i="chevron-right" class="s14" style="color:#94A3B8"></i></div>
    <div class="row g12" style="padding:12px;border-radius:16px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"><span style="width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,rgba(255,255,255,.15),rgba(255,255,255,.05));display:inline-flex;align-items:center;justify-content:center;color:#fff"><i data-i="IconChat" class="s16"></i></span><div class="grow"><div style="font-size:13px;font-weight:600;color:#fff">Chat</div><div style="font-size:11px;font-weight:500;color:rgba(186,230,253,.9);margin-top:2px">3 Nachrichten heute</div></div><i data-i="chevron-right" class="s14" style="color:#94A3B8"></i></div>
    <div class="row g12" style="padding:12px;border-radius:16px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"><span style="width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,rgba(255,255,255,.15),rgba(255,255,255,.05));display:inline-flex;align-items:center;justify-content:center;color:#fff"><i data-i="IconClipboard" class="s16"></i></span><div class="grow"><div style="font-size:13px;font-weight:600;color:#fff">To-Do-Liste</div><div data-pin="B" data-at="in" style="font-size:11px;font-weight:500;color:rgba(186,230,253,.9);margin-top:2px">2 offen · Frühschicht</div></div><i data-i="chevron-right" class="s14" style="color:#94A3B8"></i></div>
    <div class="row g12" style="padding:12px;border-radius:16px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"><span style="width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,rgba(255,255,255,.15),rgba(255,255,255,.05));display:inline-flex;align-items:center;justify-content:center;color:#fff"><i data-i="IconGuide" class="s16"></i></span><div class="grow"><div style="font-size:13px;font-weight:600;color:#fff">Schichtübergabe</div><div style="font-size:11px;font-weight:500;color:rgba(186,230,253,.9);margin-top:2px">1 offen</div></div><i data-i="chevron-right" class="s14" style="color:#94A3B8"></i></div>
    <div style="position:relative"><div class="row g12" style="padding:12px;border-radius:16px;background:rgba(255,255,255,.03);opacity:.4"><span style="width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,rgba(255,255,255,.15),rgba(255,255,255,.05));display:inline-flex;align-items:center;justify-content:center;color:#fff"><i data-i="alert" class="s16"></i></span><div class="grow"><div style="font-size:13px;font-weight:600;color:#fff">Beschwerden</div><div style="font-size:11px;font-weight:500;color:#94A3B8;margin-top:2px">Keine Berechtigung</div></div></div><span data-pin="C" data-at="c" style="position:absolute;right:30px;top:30px"></span></div>
    <div class="row g12" style="padding:12px;border-radius:16px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"><span style="width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,rgba(255,255,255,.15),rgba(255,255,255,.05));display:inline-flex;align-items:center;justify-content:center;color:#fff"><i data-i="coffee" class="s16"></i></span><div class="grow"><div style="font-size:13px;font-weight:600;color:#fff">Frühstück-Sonderwünsche</div><div style="font-size:11px;font-weight:500;color:rgba(186,230,253,.9);margin-top:2px">1 Sonderwunsch heute</div></div><i data-i="chevron-right" class="s14" style="color:#94A3B8"></i></div>
  </div>
</div>
  </div>
</div>
---
A: Einstellungen, Abmelden und Panel einklappen.
B: Was heute ansteht.
C: Diese Kategorie ist für dich nicht freigeschaltet.
``````

Klicke auf eine Kachel, um sie zu öffnen. Mit dem Pfeil oben links kommst du zurück zu den Kategorien.

## Neue Chat-Nachrichten

Kommt eine neue Nachricht im Team-Chat, erscheint unten links auf der Website eine kleine Meldung „Neue Nachricht von …“, und ein kurzer Ton spielt. Das passiert nicht, wenn du den Chat im Panel gerade offen hast.

So schaltest du die Meldungen aus oder wieder ein:

1. **Einstellungen öffnen.** Klicke oben rechts im Panel auf das Zahnrad.
2. **Umschalten.** Setze oder entferne das Häkchen bei «Chat-Benachrichtigungen».
3. **Speichern.** Klicke auf «Speichern».

Das Feld «API-URL» darunter lässt du, wie es ist.

## Das Panel in EMMA

Bist du im Panel angemeldet, zeigt es auch in EMMA selbst Hilfen an:

- **BernTicket-Code.** Beim Check-in, in der Reservierung und in der Check-in-Liste steht der Aktivierungscode des Gastes. Ein Klick kopiert ihn (siehe GST-04).
- **Zimmervorschlag.** Hat eine heutige Anreise noch kein Zimmer, schlägt das Panel eines vor. Zugewiesen wird es erst, wenn du auf «Vorschlag annehmen» klickst (siehe ZIM-09).

Bist du im Panel nicht angemeldet, steht in EMMA an diesen Stellen ein Hinweis, dass du dich anmelden sollst.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Am rechten Rand ist kein Reiter. | Lade die Seite neu. Prüfe in `chrome://extensions`, ob «PrizeBern Panel» eingeschaltet ist. Fehlt es dort, installiere es neu. |
| „Anmeldung fehlgeschlagen.“ | Prüfe E-Mail-Adresse und Passwort. Es sind dieselben wie auf prizebern.com. |
| „Server nicht erreichbar.“ | Prüfe die Internetverbindung. Bleibt die Meldung, sag einem Admin Bescheid. |
| Eine Kachel zeigt «Keine Berechtigung». | Diese Kategorie ist für dich nicht freigeschaltet. Brauchst du sie, frag deine Vorgesetzten. |
| In EMMA erscheint kein Code und kein Vorschlag. | Öffne das Panel und melde dich an. Lade danach die Seite in EMMA neu. |

## Häufige Fragen

### Ich bin auf prizebern.com angemeldet. Muss ich mich im Panel trotzdem anmelden?

Ja. Das Panel hat eine eigene Anmeldung, getrennt von der Website. Die Zugangsdaten sind dieselben.

### Wie bekomme ich eine neue Version?

Lade die neue ZIP-Datei herunter und entpacke sie in denselben Ordner wie vorher. Klicke dann in `chrome://extensions` oben auf «Aktualisieren».

### Gibt es das Panel im Chrome Web Store?

Noch nicht. Sobald es dort ist, steht der Link auf der Installationsseite. Dann kommen neue Versionen von selbst.

### In welcher Sprache erscheint das Panel?

In der Sprache, die du auf prizebern.com eingestellt hast.
