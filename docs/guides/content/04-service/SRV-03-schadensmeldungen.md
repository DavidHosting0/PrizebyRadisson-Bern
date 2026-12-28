---
code: SRV-03
title: Schadensmeldungen
subtitle: Ist im Zimmer etwas kaputt, meldest du es mit Foto. Die Technik sieht die Meldung sofort, bestätigt sie und meldet, wenn der Schaden behoben ist.
topic: service
audience: Reinigung, Technik, Rezeption, Housekeeping
where: Handy im Zimmer › «Schaden melden»; Technik: «Wartung»; Rezeption: Linke Leiste › «Zimmer» › «Schadensmeldungen»
device: Handy für Reinigung und Technik, Computer für die Rezeption
version: 1.0
updated: 2026-12-29
keywords: Schaden, Schadensmeldung, Schaden melden, kaputt, defekt, Reparatur, Technik, Wartung, Wartungsmeldung, Möbel, Vorhänge, Bad, Elektrik, Fenster, Tür, Boden, Wand, Foto, Übersetzung, übersetzt, Original anzeigen, Gemeldet, Bestätigt, Erledigt, Team-Chat
related: SRV-02, ZIM-03, ZIM-08, GRU-03
---

Ist im Zimmer etwas kaputt, meldest du den Schaden mit einem Foto. Die Technik sieht die Meldung sofort auf ihrem Handy und im Team-Chat. Sie bestätigt die Meldung und stellt sie auf «Erledigt», wenn alles repariert ist.

## In Kürze

- Die Reinigung und die Housekeeping-Leitung melden Schäden direkt im Zimmer auf dem Handy.
- Die Rezeption meldet Schäden über den Team-Chat.
- Jeder liest die Beschreibung in seiner Sprache. PrizeBern übersetzt sie.
- Jede Meldung ist «Gemeldet», «Bestätigt» oder «Erledigt». So sieht jeder, wie weit sie ist.

## So läuft eine Schadensmeldung

| Status | Bedeutung |
| --- | --- |
| Gemeldet | Die Meldung ist neu und wartet auf die Technik. |
| Bestätigt | Die Technik hat sie gesehen und kümmert sich. |
| Erledigt | Der Schaden ist behoben. Die Meldung verschwindet aus der Liste der offenen Meldungen. |

> **Hinweis:** Die Technik bekommt jede neue Meldung sofort als Nachricht aufs Handy. Bei der Rezeption und im Team-Chat erscheint sie auch, dort aber ohne Nachricht.

## Einen Schaden auf dem Handy melden

Für die Reinigung und die Housekeeping-Leitung:

1. **Zimmer öffnen.** Tippe auf das Zimmer und dann auf «Schaden melden».
2. **Art wählen.** Tippe auf die «Art des Schadens» (A), zum Beispiel «Bad» oder «Möbel».
3. **Beschreiben.** Schreib in deiner Sprache, was kaputt ist und wo (B).
4. **Foto machen.** Tippe auf «Foto aufnehmen» (C). Hast du schon eines gemacht, nimm «Foto wählen».
5. **Absenden.** Tippe auf «Meldung absenden» (D). Es erscheint „Wartungsmeldung erstellt“.

```screen
title: «Schaden melden» auf dem Handy der Reinigung
device: phone
url: /h/room/214
height: 840
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">ML</span><div>Maria Lopez<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag de"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="ph-bd" style="gap:24px">
    <div class="row g12"><span class="back"><i data-i="chevron-left"></i></span><div><div class="t24 b">Zimmer 214</div><span class="bdg s-dirty mt4">Schmutzig</span></div></div>
    <div class="col g12">
      <span class="btn red full xl">Fundsache melden</span>
      <span class="btn wine full xl">Schaden melden</span>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab"><i data-i="DuoRooms"></i>Zimmer</div><div class="fo-tab"><i data-i="DuoService"></i>Anfragen</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
  <div class="overlay sheet-o">
    <div class="modal sheet" style="border-radius:22px 22px 0 0">
      <div class="mh row g12" style="padding:14px 18px 13px"><span class="mh-badge"><i data-i="DuoWrench"></i></span><div class="grow"><div class="mh-t">Schaden melden</div><div class="mh-s">Zimmer 214</div></div><span class="t18 mut"><i data-i="x"></i></span></div>
      <div class="mb" style="padding:16px 18px 20px">
        <div class="field"><div class="lbl" data-pin="A" data-at="in">Art des Schadens</div><div class="picks tiles"><span><i data-i="DuoArmchair"></i>Möbel</span><span><i data-i="DuoCurtains"></i>Vorhänge</span><span><i data-i="DuoHanger"></i>Einrichtung &amp; Zubehör</span><span><i data-i="DuoWall"></i>Wand / Decke</span><span><i data-i="DuoRug"></i>Boden</span><span><i data-i="DuoDoor"></i>Fenster / Tür</span><span class="on"><i data-i="DuoBathtub"></i>Bad</span><span><i data-i="DuoPlug"></i>Elektrik / Gerät</span><span><i data-i="DuoDots"></i>Sonstiges</span></div></div>
        <div class="field"><div class="lbl">Beschreibung</div><div class="inp ta" data-pin="B" data-at="in">Duschkopf tropft, Halterung ist locker</div></div>
        <div class="field"><div class="lbl">Foto (optional)</div><div class="picks two"><span class="dash g8" style="padding-right:20px" data-pin="C" data-at="tr"><i data-i="DuoCamera"></i>Foto aufnehmen</span><span class="dash g8"><i data-i="DuoImage"></i>Foto wählen</span></div></div>
      </div>
      <div class="mf sticky" style="padding:12px 18px 14px;background:none"><span class="btn out xl">Abbrechen</span><span class="btn xl" style="flex:1" data-pin="D" data-at="tr">Meldung absenden</span></div>
    </div>
  </div>
</div>
---
A: Was kaputt ist. Tippe auf eine Kachel.
B: Was genau kaputt ist und wo.
C: Öffnet die Kamera.
D: Schickt die Meldung an die Technik.
```

> **Tipp:** Halte auf dem Foto den Schaden und etwas Umgebung fest. So erkennt die Technik sofort, wo sie hinmuss.

## Einen Schaden an der Rezeption melden

Meldet dir ein Gast einen Schaden, erfasst du ihn über den Team-Chat:

1. **Chat öffnen.** Klicke in der linken Leiste auf «Chat».
2. **Meldung öffnen.** Klicke unten beim Eingabefeld auf das Schraubenschlüssel-Symbol. Es öffnet sich «Wartungsmeldung».
3. **Zimmer wählen.** Tippe die Zimmernummer ein (A). Oder klicke auf die Etage (B) und dann auf das Zimmer.
4. **Ausfüllen und absenden.** Wähle die «Art des Schadens» (C), beschreibe den Schaden und klicke auf «Meldung absenden» (D).

```screen
title: Eine Wartungsmeldung aus dem Team-Chat
url: /r/chat
width: 1040
height: 772
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Start</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Gäste</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Zimmer</div>
    <div class="ra on"><i data-i="IconChat"></i>Chat</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Schicht</div>
  </nav>
  <main class="mn"><header class="hd"><div><div class="hd-t">Chat</div></div></header><div class="bd"></div></main>
  <div class="overlay" style="align-items:flex-start;padding-top:16px">
    <div class="modal" style="width:470px">
      <div class="mh row g12" style="padding:14px 20px 13px"><span class="mh-badge"><i data-i="DuoWrench"></i></span><div class="grow"><div class="mh-t">Wartungsmeldung</div><div class="mh-s">Geht an die Technik und in den Chat</div></div><span class="t18 mut"><i data-i="x"></i></span></div>
      <div class="mb" style="gap:12px">
        <div class="field"><div class="lbl">Zimmer</div><div class="inp focus" data-pin="A" data-at="in">305</div><div data-pin="B" data-at="r"><div class="floors"><i>Etage</i><span>−1</span><span>0</span><span>1</span><span>2</span><span class="on">3</span><span>4</span><span>5</span><span>6</span><span>7</span></div></div></div>
        <div class="field"><div class="lbl" data-pin="C" data-at="in">Art des Schadens</div><div class="picks tiles"><span><i data-i="DuoArmchair"></i>Möbel</span><span class="on"><i data-i="DuoCurtains"></i>Vorhänge</span><span><i data-i="DuoHanger"></i>Einrichtung &amp; Zubehör</span><span><i data-i="DuoWall"></i>Wand / Decke</span><span><i data-i="DuoRug"></i>Boden</span><span><i data-i="DuoDoor"></i>Fenster / Tür</span><span><i data-i="DuoBathtub"></i>Bad</span><span><i data-i="DuoPlug"></i>Elektrik / Gerät</span><span><i data-i="DuoDots"></i>Sonstiges</span></div></div>
        <div class="field"><div class="lbl">Beschreibung</div><div class="inp ta" style="min-height:64px">Gast meldet: Vorhangschiene links hängt herunter</div></div>
        <div class="field"><div class="lbl">Foto (optional)</div><div class="picks" style="display:block"><span class="dash g8"><i data-i="DuoImage"></i>Foto wählen oder hierher ziehen</span></div></div>
      </div>
      <div class="mf sticky"><span class="btn out">Abbrechen</span><span class="btn" style="flex:1" data-pin="D" data-at="tr">Meldung absenden</span></div>
    </div>
  </div>
</div>
---
A: Hier tippst du die Zimmernummer ein.
B: Zeigt alle Zimmer einer Etage.
C: Was kaputt ist.
D: Schickt die Meldung an die Technik und in den Chat.
```

> **Tipp:** Hinter der Zimmernummer erscheint ein grünes Häkchen, sobald das Zimmer gefunden ist.

## Meldungen an der Rezeption ansehen

Unter «Zimmer» › «Schadensmeldungen» siehst du alle Meldungen mit Foto. Die Zahl in der linken Leiste zählt die offenen. Mit «Nach Status filtern» siehst du nur Meldungen mit einem Status, zum Beispiel nur «Gemeldet». Den Status kannst du hier auch selbst umstellen, etwa wenn ein Gast meldet, dass etwas wieder funktioniert.

## Meldungen in deiner Sprache lesen

Schreibt jemand in einer anderen Sprache, übersetzt PrizeBern die Beschreibung von selbst. Darunter steht dann „Von KI übersetzt“. Mit «Original anzeigen» siehst du, was die Person geschrieben hat.

Das gilt für neue Meldungen, im Team-Chat genauso wie in den Listen. Ältere Meldungen bleiben so, wie sie geschrieben wurden.

## Meldungen bearbeiten

Für die Technik: Unter «Wartung» stehen alle offenen Meldungen, die neuste zuerst.

1. **Liste öffnen.** Tippe unten auf «Wartung».
2. **Bestätigen.** Hast du eine Meldung gesehen, stell sie auf «Bestätigt» (B). So wissen alle, dass sich jemand kümmert.
3. **Erledigen.** Ist der Schaden behoben, stell sie auf «Erledigt». Sie verschwindet aus der Liste.

```screen
title: Die Seite «Wartung» auf dem Handy der Technik
device: phone
url: /t/maintenance
height: 840
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">LM</span><div>Luca Meier<small>Technician</small></div></div><span class="fo-tool"><span class="flag de"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="ph-bd" style="gap:14px">
    <div><div class="t20 b">Wartung</div><div class="t14 mut mt4">Offene Schadensmeldungen von Housekeeping, Supervisors und Rezeption — neueste zuerst.</div></div>
    <div class="field"><div class="flbl">Status</div><div class="inp sel" data-pin="A" data-at="in">Offen</div></div>
    <div class="card" style="padding:0;overflow:hidden">
      <div style="height:110px;background:linear-gradient(135deg,#3a4556,#1f2937)"></div>
      <div style="padding:12px">
        <div class="flbl">Bad</div>
        <div class="t14 m mt4">Duschkopf tropft, Halterung ist locker</div>
        <div class="t12 mut mt8">Zimmer 214 · Cleaner · Maria Lopez · 13.12.2026, 10:58:00</div>
        <div class="inp sel mt12" data-pin="B" data-at="in">Gemeldet</div>
      </div>
    </div>
    <div class="card" style="padding:0;overflow:hidden">
      <div style="padding:12px">
        <div class="flbl">Vorhänge</div>
        <div class="t14 m mt4">Vorhangschiene links aus der Decke gerissen</div>
        <div class="t12 mut mt8">Zimmer 305 · Cleaner · Ana Petrovic · 13.12.2026, 09:31:00</div>
        <div class="inp sel mt12">Gemeldet</div>
      </div>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab on"><i data-i="DuoWrench"></i>Wartung</div><div class="fo-tab"><i data-i="DuoRooms"></i>Zimmer</div><div class="fo-tab"><i data-i="DuoRack"></i>Rack</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: Zeigt «Offen», «Erledigt» oder «Alle» Meldungen.
B: Der Status der Meldung. Hier stellst du ihn um.
```

Im Team-Chat steht jede Schadensmeldung als Karte. Dort siehst du, wie weit sie ist, und stellst sie mit «Bestätigen» und danach mit «Erledigt markieren» weiter.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Im Formular steht ein roter Hinweis. | Dort fehlt noch etwas, zum Beispiel die «Art des Schadens». Ergänze es und sende noch einmal. |
| Die Beschreibung ist nicht in deiner Sprache. | Warte kurz, die Übersetzung braucht ein paar Sekunden. |
| Im Zimmer fehlt der Knopf «Schaden melden». | Sag der Housekeeping-Leitung Bescheid. Sie meldet den Schaden für dich. |
| Das Foto fehlt in der Meldung. | Ein Foto lässt sich nicht nachreichen. Mach eine neue Meldung mit Foto und stell die alte auf «Erledigt». |
| Eine Meldung wurde aus Versehen auf «Erledigt» gestellt. | Stell sie wieder auf «Bestätigt». Sie erscheint wieder in der Liste. |

## Häufige Fragen

### Wird das Zimmer gesperrt, wenn ich einen Schaden melde?

Nein. Die Meldung ändert nichts am Zimmer. Muss das Zimmer gesperrt werden, sag der Housekeeping-Leitung Bescheid (siehe ZIM-08).

### Kann ich eine Meldung ändern oder löschen?

Nein. Ist etwas falsch, schreib eine neue Meldung und stell die alte auf «Erledigt».

### Sieht der Gast die Meldung?

Nein. Schadensmeldungen sieht nur das Team.
