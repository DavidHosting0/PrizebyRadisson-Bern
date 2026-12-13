---
code: ADM-02
title: Rollen und Berechtigungen
subtitle: Rollen legen fest, was jemand in PrizeBern sehen und tun darf. Du gibst Personen die passenden Rollen und legst für besondere Aufgaben eigene Rollen an.
topic: admin
audience: Admins
where: Admin-Bereich › «Rollen»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Rolle, Rollen, Roles, Berechtigung, Berechtigungen, Rechte, Permissions, Zugriff, freischalten, Systemrolle, system, Reception — Full, Supervisor, Housekeeper, Technician, Kitchen, eigene Rolle, Create role, Members, Mitglieder, Puzzel freischalten
related: ADM-01, PUZ-05, GRU-01
---

PrizeBern zeigt jeder Person nur die Seiten und Knöpfe, die sie für ihre Arbeit braucht. Was das ist, bestimmen ihre Rollen. Eine Rolle ist ein Paket von Rechten, zum Beispiel alles, was die Rezeption braucht. Die Seite «Roles» und die Namen der Rechte sind auf Englisch.

## In Kürze

- Jede Person hat eine oder mehrere Rollen. Sie darf alles, was mindestens eine ihrer Rollen erlaubt.
- Die eingebauten Rollen passen für den Alltag. Für Sonderaufgaben wie Puzzel legst du eine eigene Rolle an.
- Rollen gibst du im Reiter «Members» einer Rolle oder direkt im Konto der Person.

## Bevor du startest

Überleg dir, welche Seiten die Person braucht, und schau, ob eine bestehende Rolle passt. Eine eigene Rolle lohnt sich, wenn jemand etwas zusätzlich braucht, das in keiner eingebauten Rolle steckt.

## So wirken Rollen

- **Rollen bringen Rechte.** Jedes Recht schaltet etwas frei, zum Beispiel eine Seite oder einen Knopf. Die Rechte heissen etwa «See Puzzel» oder «Assign rooms».
- **Rollen zählen zusammen.** Hat eine Person zwei Rollen, darf sie alles aus beiden. Eine Rolle kann nichts wegnehmen.
- **Der Bereich kommt zuerst.** Rezeptionsseiten sieht nur, wer im Bereich «Reception» arbeitet, Supervisor-Seiten nur der Bereich «Housekeeping Supervisor». Die Rollen schalten darin die einzelnen Seiten frei (siehe ADM-01).
- **Admins dürfen alles.** Ein Konto im Bereich «Admin» braucht keine Rolle.

## Die eingebauten Rollen

Diese Rollen sind schon da. In der Liste steht bei ihnen «system». Ein neues Konto ohne Rolle bekommt automatisch die passende eingebaute Rolle seines Bereichs.

| Rolle | Für wen und was |
| --- | --- |
| «Reception — Full» | Rezeption: Zimmer, Anfragen, Fundsachen, Schäden, Reservierungen, Arrival Check, BernTicket, Event-Radar, Chat und mehr. Puzzel gehört nicht dazu. |
| «Supervisor» | Housekeeping Supervisor: Zimmer bearbeiten, zuweisen, inspizieren, öffentliche Bereiche, Auswertungen. |
| «Housekeeper — HTC» | HTC: wie «Housekeeper — Deputy», dazu die automatische Zuweisung. |
| «Housekeeper — Deputy» | HTC in Training: wie «Housekeeper», dazu zuweisen und inspizieren. |
| «Housekeeper» | Reinigung auf dem Handy: Zimmer, Checklisten, Anfragen, Fundsachen und Schäden melden, Chat. |
| «Technician» | Technik: Zimmer, Schadensmeldungen, Anfragen ansehen, Chat. |
| «Kitchen» | Küche: Frühstücksboard, Frühstückswünsche, Chat. |
| «Arrival Check» | Nur der Arrival Check. |

> **Wichtig:** PrizeBern stellt die Rechte der eingebauten Rollen bei jedem Neustart wieder her, zum Beispiel nach einem Update. Änderst du dort etwas, ist es danach wieder weg. Leg für Abweichungen immer eine eigene Rolle an.

## Eine eigene Rolle anlegen

1. **Rolle anlegen.** Klicke in der linken Leiste auf «Rollen» und oben rechts auf «+ Create role» (A). Oben in der Liste erscheint eine neue Rolle.
2. **Benennen.** Trag im Reiter «Display» (B) unter «Role name» einen Namen ein und wähle unter «Role color» eine Farbe. Klicke auf «Save changes».
3. **Rechte suchen.** Öffne den Reiter «Permissions». Tippe ins Suchfeld (C) ein Stichwort, zum Beispiel „Puzzel“.
4. **Rechte einschalten.** Klicke auf jedes Recht, das die Rolle bekommen soll. Der Schalter wird grün (D).
5. **Speichern.** Klicke auf «Save» (E). Erst jetzt hat die Rolle diese Rechte.

```screen
title: Die neue Rolle „Puzzel Rezeption“ bekommt ihre Rechte
url: /a/roles
width: 1240
height: 640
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
.scr-vp .dcard{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .rl{display:flex;align-items:center;gap:12px;padding:10px 12px}
.scr-vp .rl i.d{width:14px;height:14px;border-radius:50%;flex:none;box-shadow:0 0 0 2px #1a2332}
.scr-vp .rl b{display:block;font-size:14px;font-weight:600;color:#fff}
.scr-vp .rl small{display:flex;gap:6px;align-items:center;margin-top:2px;font-size:11px;color:#94a3b8}
.scr-vp .rl small em{font-style:normal;border-radius:4px;background:rgba(255,255,255,.1);padding:1px 6px}
.scr-vp .ptab{display:inline-flex;border-radius:8px;border:1px solid #2d3a4f;background:rgba(255,255,255,.05);padding:2px}
.scr-vp .ptab span{border-radius:6px;padding:6px 12px;font-size:12px;font-weight:500;color:#94a3b8}
.scr-vp .ptab span.on{background:rgba(255,255,255,.1);color:#fff}
.scr-vp .prow{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px}
.scr-vp .prow b{display:block;font-weight:500;color:#fff}
.scr-vp .prow small{display:block;margin-top:2px;font-size:14px;color:#94a3b8}
</style>
<div class="shell">
  <aside class="asb">
    <div class="asb-h"><div class="ph-logo">prize<small>BY RADISSON</small></div></div>
    <div class="asb-n">
      <div><div class="asb-g">People</div>
        <div class="asb-i"><span><i data-i="IconDash"></i></span>Benutzer</div>
        <div class="asb-i on"><span><i data-i="IconBuilding"></i></span>Rollen</div>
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
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Roles</div><div class="hd-s">Account type controls which app area a member sees. Roles grant the actual permissions.</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn" data-pin="A" data-at="b">+ Create role</span></div>
    </header>
    <div class="bd" style="display:grid;grid-template-columns:280px minmax(0,1fr);gap:16px;align-items:start">
      <div class="dcard">
        <div style="padding:10px 12px;background:rgba(255,255,255,.05);border-bottom:1px solid rgba(45,58,79,.6);font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:#94a3b8">Roles — 9</div>
        <div style="padding:4px 0">
          <div class="rl" style="background:rgba(255,255,255,.1)"><i class="d" style="background:#e91e63"></i><div><b>@Puzzel Rezeption</b><small><em>0</em>0 perms</small></div></div>
          <div class="rl"><i class="d" style="background:#5865f2"></i><div><b>@Reception — Full</b><small><em>14</em>37 perms <span style="opacity:.7">system</span></small></div></div>
          <div class="rl"><i class="d" style="background:#e67e22"></i><div><b>@Supervisor</b><small><em>3</em>36 perms <span style="opacity:.7">system</span></small></div></div>
          <div class="rl"><i class="d" style="background:#2ecc71"></i><div><b>@Housekeeper — HTC</b><small><em>2</em>28 perms <span style="opacity:.7">system</span></small></div></div>
          <div class="rl"><i class="d" style="background:#1abc9c"></i><div><b>@Housekeeper — Deputy</b><small><em>2</em>26 perms <span style="opacity:.7">system</span></small></div></div>
          <div class="rl"><i class="d" style="background:#95a5a6"></i><div><b>@Housekeeper</b><small><em>18</em>11 perms <span style="opacity:.7">system</span></small></div></div>
          <div class="rl"><i class="d" style="background:#3498db"></i><div><b>@Technician</b><small><em>2</em>6 perms <span style="opacity:.7">system</span></small></div></div>
        </div>
      </div>
      <div class="dcard">
        <div class="row between" style="padding:12px 16px;border-bottom:1px solid rgba(45,58,79,.6)">
          <div class="row g12"><i style="width:16px;height:16px;border-radius:50%;background:#e91e63"></i><div><div class="t16 b white">@Puzzel Rezeption</div><div class="t12 mut">0 members · 0 permissions</div></div></div>
          <div class="ptab" data-pin="B" data-at="l"><span>Display</span><span class="on">Permissions</span><span>Members</span></div>
        </div>
        <div class="row g12" style="padding:12px 20px;border-bottom:1px solid rgba(45,58,79,.6)">
          <div class="grow" data-pin="C" data-at="in"><div class="inp" style="min-height:36px;background:#1a2332">puzzel</div></div>
          <span class="t12 mut">3 selected</span>
          <span class="btn out sm" style="min-height:36px;font-size:12px">Reset</span>
          <span class="btn sm" style="min-height:36px;font-size:12px" data-pin="E" data-at="r">Save</span>
        </div>
        <div style="padding:16px 20px">
          <div style="border-radius:8px;border:1px solid rgba(45,58,79,.6);background:rgba(255,255,255,.05);overflow:hidden">
            <div class="row between" style="padding:12px 16px"><div class="row g8"><span class="t12 mut">▼</span><span class="t14 b white">Puzzel tickets</span></div><span class="t11 m mut" style="border-radius:999px;background:rgba(255,255,255,.1);padding:2px 8px">3/3</span></div>
            <div style="border-top:1px solid rgba(45,58,79,.4);background:#1a2332;padding:0 4px 4px">
              <div class="prow"><div><b>See Puzzel</b><small>Show the Puzzel section in the menu and the ticket list. Not included in Reception Full — grant explicitly.</small></div><span data-pin="D" data-at="l" style="display:inline-flex;align-items:center;justify-content:flex-end;flex:none;width:44px;height:26px;padding:3px;border-radius:13px;background:#3d9a6a"><span style="width:20px;height:20px;border-radius:50%;background:#fff"></span></span></div>
              <div class="prow"><div><b>Open Puzzel tickets</b><small>Read the emails of a ticket, the assessment and the suggested reply.</small></div><span style="display:inline-flex;align-items:center;justify-content:flex-end;flex:none;width:44px;height:26px;padding:3px;border-radius:13px;background:#3d9a6a"><span style="width:20px;height:20px;border-radius:50%;background:#fff"></span></span></div>
              <div class="prow"><div><b>Handle Puzzel tickets</b><small>Take over, change the status and reply in Puzzel. Only while actions are switched on under Admin → Puzzel.</small></div><span style="display:inline-flex;align-items:center;justify-content:flex-end;flex:none;width:44px;height:26px;padding:3px;border-radius:13px;background:#3d9a6a"><span style="width:20px;height:20px;border-radius:50%;background:#fff"></span></span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Legt eine neue Rolle an.
B: Die Reiter der Rolle: Name und Farbe, Rechte, Personen.
C: Sucht in den Rechten.
D: Grün heisst: Die Rolle hat dieses Recht.
E: Speichert die Rechte.
```

> **Beispiel:** Drei Rezeptionistinnen sollen Puzzel-Tickets beantworten. Du legst die Rolle „Puzzel Rezeption“ mit «See Puzzel», «Open Puzzel tickets» und «Handle Puzzel tickets» an und fügst die drei hinzu. Ihre Rolle «Reception — Full» behalten sie.

## Personen in eine Rolle aufnehmen

1. **Reiter öffnen.** Wähle links die Rolle und öffne oben den Reiter «Members».
2. **Person suchen.** Tippe einen Namen oder eine E-Mail-Adresse ins Feld «Add a member by name or email» (A).
3. **Hinzufügen.** Klicke die Person in der Liste darunter an (B). Sie gehört sofort zur Rolle, ohne Speichern.

```screen
title: Laura Steiner kommt in die Rolle „Puzzel Rezeption“
device: bare
width: 820
---
<style>
.scr-vp .dcard2{border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .ptab{display:inline-flex;border-radius:8px;border:1px solid #2d3a4f;background:rgba(255,255,255,.05);padding:2px}
.scr-vp .ptab span{border-radius:6px;padding:6px 12px;font-size:12px;font-weight:500;color:#94a3b8}
.scr-vp .ptab span.on{background:rgba(255,255,255,.1);color:#fff}
.scr-vp .mrow{display:flex;align-items:center;gap:12px;padding:12px 20px;border-top:1px solid rgba(45,58,79,.4)}
</style>
<div style="padding:24px;background:#121a26">
  <div class="dcard2">
    <div class="row between" style="padding:12px 16px;border-bottom:1px solid rgba(45,58,79,.6)">
      <div class="row g12"><i style="width:16px;height:16px;border-radius:50%;background:#e91e63"></i><div><div class="t16 b white">@Puzzel Rezeption</div><div class="t12 mut">3 members · 3 permissions</div></div></div>
      <div class="ptab"><span>Display</span><span>Permissions</span><span class="on">Members</span></div>
    </div>
    <div style="position:relative;padding:12px 20px;border-bottom:1px solid rgba(45,58,79,.6)">
      <div data-pin="A" data-at="in"><div class="inp" style="min-height:40px;background:#1a2332">lau</div></div>
      <div style="position:absolute;left:14px;right:14px;top:58px;z-index:5;border-radius:12px;border:1px solid #2d3a4f;background:#1a2332;box-shadow:0 8px 32px rgba(0,0,0,.45);padding:4px 0">
        <div class="row g12" style="padding:8px 12px;background:rgba(255,255,255,.1)" data-pin="B" data-at="in"><span class="av a1" style="width:28px;height:28px;font-size:11px">LS</span><div class="grow"><div class="t14 m white">Reception · Laura Steiner</div><div class="t12 mut">laura.steiner@example.com</div></div><span class="t12 mut" style="margin-right:40px">RECEPTION</span></div>
        <div class="row g12" style="padding:8px 12px"><span class="av a5" style="width:28px;height:28px;font-size:11px">LG</span><div class="grow"><div class="t14 m white">Cleaner · Laurin Gerber</div><div class="t12 mut">laurin.gerber@example.com</div></div><span class="t12 mut">HOUSEKEEPER</span></div>
      </div>
    </div>
    <div class="mrow" style="border-top:0"><span class="av a3" style="width:36px;height:36px">JM</span><div class="grow"><div class="t14 m white">Reception · Jana Moser</div><div class="t12 mut">jana.moser@example.com</div></div><span class="t12 mut">RECEPTION</span><span class="t12 m" style="padding:8px 12px;color:#f87171">Remove</span></div>
    <div class="mrow"><span class="av a6" style="width:36px;height:36px">MF</span><div class="grow"><div class="t14 m white">Reception · Marc Frei</div><div class="t12 mut">marc.frei@example.com</div></div><span class="t12 mut">RECEPTION</span><span class="t12 m" style="padding:8px 12px;color:#f87171">Remove</span></div>
    <div class="mrow"><span class="av a2" style="width:36px;height:36px">SB</span><div class="grow"><div class="t14 m white">Reception · Sara Bühler</div><div class="t12 mut">sara.buehler@example.com</div></div><span class="t12 mut">RECEPTION</span><span class="t12 m" style="padding:8px 12px;color:#f87171" data-pin="C" data-at="b">Remove</span></div>
  </div>
</div>
---
A: Name oder E-Mail-Adresse eintippen.
B: Ein Klick nimmt die Person in die Rolle auf.
C: Nimmt die Person sofort aus der Rolle.
```

Mit «Remove» (C) nimmst du jemanden wieder heraus. Auch das wirkt sofort und ohne Rückfrage. Du kannst Rollen auch im Konto der Person vergeben, mit einem Klick auf die Rolle im Fenster «Edit member» (siehe ADM-01).

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Die Meldung „A role with that name already exists“ erscheint. | Wähle einen anderen Namen. |
| «Delete role» ist grau. | Es ist eine eingebaute Rolle. Die lässt sich nicht löschen. |
| «Save» ist grau. | Du hast noch nichts geändert. Schalte zuerst ein Recht ein oder aus. |
| Ein Recht in einer eingebauten Rolle ist wieder weg. | Leg eine eigene Rolle mit dem Recht an und gib sie der Person zusätzlich. |
| Jemand sieht eine Seite trotz Rolle nicht. | Die Person soll die Seite neu laden. Prüf auch ihren Bereich (siehe ADM-01). |

## Häufige Fragen

### Wie nehme ich jemandem ein einzelnes Recht weg?

Rechte lassen sich nicht abziehen. Nimm die Person aus der Rolle, die das Recht bringt, und gib ihr eine Rolle ohne dieses Recht.

### Was passiert, wenn ich eine Rolle lösche?

Klicke im Reiter «Display» auf «Delete role» und bestätige. Alle Personen verlieren die Rechte, die sie nur über diese Rolle hatten. Rückgängig machen kannst du das nicht.

### Welche Rechte stecken in keiner eingebauten Rolle?

Zum Beispiel «Manage members», «Manage settings», «View activity log», «Manage guides», «Manage To-Do templates», «Manage loan catalog», alle Puzzel-Rechte, «View Monitor Map», «Front Office backup» und «Review Analyzer». Wer so etwas braucht, bekommt eine eigene Rolle.

### Wozu sind die Pfeile in der Rollenliste?

Fährst du mit der Maus über eine Rolle, erscheinen ▲ und ▼. Damit ordnest du die Liste. Neue Rollen stehen zuerst ganz oben.
