---
code: ADM-01
title: Benutzer anlegen und verwalten
subtitle: Jede Person, die mit PrizeBern arbeitet, hat ein eigenes Konto. Du legst es an, setzt bei Bedarf ein neues Passwort und sperrst es, wenn jemand geht.
topic: admin
audience: Admins
where: Admin-Bereich › «Benutzer»
device: Computer
version: 1.0
updated: 2026-12-13
keywords: Benutzer, Mitarbeiter, Mitarbeitende, Konto, Account, User, Members, Add user, Add member, Edit member, anlegen, bearbeiten, Passwort, Passwort vergessen, Passwort zurücksetzen, deaktivieren, sperren, Disabled, löschen, App area, Startbereich, Chat role, Rollen, Anmeldung
related: ADM-02, GRU-01, GRU-03
---

Damit jemand mit PrizeBern arbeiten kann, braucht die Person ein eigenes Konto. So sieht sie genau die Seiten, die sie für ihre Arbeit braucht, und im Chat und in den Listen steht ihr Name. Die Seite für die Konten heisst «Members» und ist auf Englisch beschriftet.

## In Kürze

- Lege für jede neue Person ein eigenes Konto mit ihrer E-Mail-Adresse an.
- Der Bereich bestimmt, wo die Person nach dem Anmelden landet. Was sie dort sehen und tun darf, bestimmen ihre Rollen.
- Verlässt jemand das Hotel, deaktivierst du das Konto, statt es zu löschen.

## Bevor du startest

Frag die neue Person nach ihrem vollen Namen und ihrer E-Mail-Adresse. Kläre mit der Abteilung, in welchem Bereich sie arbeitet und welche Rollen sie braucht (siehe ADM-02).

## Die Seite Members

Als Admin landest du nach dem Anmelden direkt auf dieser Seite. Sonst klickst du in der linken Leiste unter «People» auf «Benutzer». Jede Karte ist ein Konto.

```screen
title: Die Seite «Members» mit allen Konten
url: /a
width: 1240
height: 680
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
.scr-vp .ucard{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px;border-radius:12px;border:1px solid rgba(45,58,79,.6);background:#1a2332}
.scr-vp .rbdg{display:inline-flex;align-items:center;gap:6px;border-radius:6px;padding:2px 6px;font-size:10px;font-weight:500}
.scr-vp .rbdg::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}
</style>
<div class="shell">
  <aside class="asb">
    <div class="asb-h"><div class="ph-logo">prize<small>BY RADISSON</small></div></div>
    <div class="asb-n">
      <div><div class="asb-g">People</div>
        <div class="asb-i on"><span><i data-i="IconDash"></i></span>Benutzer</div>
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
        <div class="asb-i"><span><i data-i="IconClipboard"></i></span>Aktivitätsprotokoll</div>
      </div>
    </div>
  </aside>
  <main class="mn">
    <header class="ahd">
      <div><div class="hd-t">Members</div><div class="hd-s">Assign roles to grant permissions. Title prefix picks the app area (Reception, Housekeeping, etc.).</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">DE</span><span class="btn" data-pin="A" data-at="b">+ Add user</span></div>
    </header>
    <div class="bd col" style="gap:12px">
      <div class="ucard">
        <div class="row g12 top"><span class="av a3" style="width:44px;height:44px">EM</span><div><div class="b white">Elena Marti</div><div class="t14 mut">elena.marti@example.com</div><div class="t12 mut mt4"><span style="color:rgba(255,255,255,.9);font-weight:500">Cleaner</span> · Housekeeper account</div><div class="mt8"><span class="rbdg" style="color:#95a5a6;background:#95a5a622;border:1px solid #95a5a644">Housekeeper</span></div></div></div>
        <div class="row g8"><span class="btn out" style="padding:0 12px">Edit</span><span class="btn danger" style="padding:0 12px">Delete</span></div>
      </div>
      <div class="ucard">
        <div class="row g12 top"><span class="av a1" style="width:44px;height:44px">LS</span><div><div class="b white">Laura Steiner</div><div class="t14 mut">laura.steiner@example.com</div><div class="t12 mut mt4"><span style="color:rgba(255,255,255,.9);font-weight:500">Reception</span> · Reception account</div><div class="mt8 row g6" data-pin="B" data-at="r" style="display:inline-flex"><span class="rbdg" style="color:#5865f2;background:#5865f222;border:1px solid #5865f244">Reception — Full</span><span class="rbdg" style="color:#e91e63;background:#e91e6322;border:1px solid #e91e6344">Puzzel Rezeption</span></div></div></div>
        <div class="row g8"><span class="btn out" style="padding:0 12px" data-pin="C" data-at="t">Edit</span><span class="btn danger" style="padding:0 12px">Delete</span></div>
      </div>
      <div class="ucard">
        <div class="row g12 top"><span class="av a2" style="width:44px;height:44px">NB</span><div><div class="b white">Nico Baumann</div><div class="t14 mut">nico.baumann@example.com</div><div class="t12 mut mt4"><span style="color:rgba(255,255,255,.9);font-weight:500">Housekeeping Supervisor</span> · Supervisor account</div><div class="mt8"><span class="rbdg" style="color:#e67e22;background:#e67e2222;border:1px solid #e67e2244">Supervisor</span></div></div></div>
        <div class="row g8"><span class="btn out" style="padding:0 12px">Edit</span><span class="btn danger" style="padding:0 12px">Delete</span></div>
      </div>
      <div class="ucard">
        <div class="row g12 top"><span class="av a4" style="width:44px;height:44px">PW</span><div><div class="b white">Paul Wyss</div><div class="t14 mut">paul.wyss@example.com</div><div class="t12 mut mt4"><span style="color:rgba(255,255,255,.9);font-weight:500">Cleaner</span> · Housekeeper account <span data-pin="D" data-at="b" style="display:inline-block;margin-left:8px;font-weight:500;color:#f87171">· Disabled</span></div><div class="mt8"><span class="rbdg" style="color:#95a5a6;background:#95a5a622;border:1px solid #95a5a644">Housekeeper</span></div></div></div>
        <div class="row g8"><span class="btn out" style="padding:0 12px">Edit</span><span class="btn danger" style="padding:0 12px">Delete</span></div>
      </div>
    </div>
  </main>
</div>
---
A: Legt ein neues Konto an.
B: Die Rollen der Person.
C: Öffnet das Konto zum Ändern.
D: Dieses Konto ist deaktiviert.
```

Unter dem Namen steht der Bereich der Person, zum Beispiel «Reception». Steht dort rot «No roles assigned», hat die Person keine Rolle und sieht fast nichts.

## Welcher Bereich wohin führt

Der Bereich unter «App area (title prefix)» legt fest, welche Seiten sich nach dem Anmelden öffnen. Rechte gibt er keine: Die kommen aus den Rollen.

| Bereich | Öffnet nach dem Anmelden |
| --- | --- |
| «Cleaner», «HTC in Training», «HTC» | Housekeeping auf dem Handy |
| «Housekeeping Supervisor» | Supervisor-Bereich |
| «Reception» | Rezeption |
| «Technician» | Technik |
| «Kitchen» | Küche auf dem Tablet |
| «Admin» | Admin-Bereich. Ein Admin darf alles und braucht keine Rolle. |

## Einen Benutzer anlegen

1. **Fenster öffnen.** Klicke oben rechts auf «+ Add user». Das Fenster «Add member» öffnet sich.
2. **Person eintragen.** Fülle «Email» und «Full name» aus. Die E-Mail-Adresse ist später der Benutzername.
3. **Bereich wählen.** Wähle unter «App area (title prefix)» den Bereich, in dem die Person arbeitet (A).
4. **Startpasswort setzen.** Trag unter «Password» ein Passwort mit mindestens 8 Zeichen ein (B).
5. **Rollen wählen und speichern.** Klicke unter «Roles» die passenden Rollen an (C) und dann auf «Create user» (D). Die Person kann sich sofort anmelden.

```screen
title: Das Fenster «Add member» für eine neue Rezeptionistin
url: /a
width: 1240
height: 990
---
<style>
.scr-vp .asb{width:240px;flex:none;background:#1a2332;display:flex;flex-direction:column;border-right:1px solid rgba(45,58,79,.5)}
.scr-vp .ahd{display:flex;align-items:center;justify-content:space-between;gap:12px;height:89px;padding:0 20px;background:#1a2332;border-bottom:1px solid #2d3a4f}
.scr-vp .lm{width:672px;border-radius:16px;border:1px solid #e2e8f0;background:#fafaf9;padding:20px;color:#1e293b;box-shadow:0 8px 32px rgba(0,0,0,.35)}
.scr-vp .lm-l{display:block;font-size:14px;font-weight:500;color:#1e293b}
.scr-vp .lm-h{font-size:12px;color:#64748b;margin-top:2px}
.scr-vp .lm-i{display:flex;align-items:center;min-height:40px;margin-top:4px;padding:0 12px;border-radius:10px;border:1px solid #e2e8f0;background:#fafaf9;font-size:14px;color:#1e293b;box-shadow:0 1px 2px rgba(26,35,50,.05)}
.scr-vp .lm-i.sel{position:relative}
.scr-vp .lm-i.sel::after{content:'';position:absolute;right:16px;top:50%;width:7px;height:7px;margin-top:-6px;border-right:1.8px solid #64748b;border-bottom:1.8px solid #64748b;transform:rotate(45deg)}
.scr-vp .rbdg{display:inline-flex;align-items:center;gap:6px;border-radius:6px;padding:2px 8px;font-size:12px;font-weight:500}
.scr-vp .rbdg::before{content:'';width:8px;height:8px;border-radius:50%;background:currentColor}
</style>
<div class="shell" style="height:990px">
  <aside class="asb"></aside>
  <main class="mn"><header class="ahd"><div><div class="hd-t">Members</div></div></header><div class="bd"></div></main>
  <div class="overlay" style="background:rgba(15,20,30,.62)">
    <div class="lm">
      <div style="font-size:18px;font-weight:600">Add member</div>
      <div class="t14" style="color:#64748b;margin-top:4px">Pick roles for permissions and a title prefix for the app area. Password min. 8 characters.</div>
      <div class="t12" style="margin-top:8px;padding:8px 12px;border-radius:8px;background:rgba(244,244,242,.6);color:#64748b">Effective access: <b style="font-weight:500;color:#1e293b">1 role</b></div>
      <div class="col" style="gap:13px;margin-top:14px">
        <div><span class="lm-l">Email</span><div class="lm-i">jana.moser@example.com</div></div>
        <div><span class="lm-l">Full name</span><div class="lm-i">Jana Moser</div></div>
        <div><span class="lm-l">Phone (optional)</span><div class="lm-i"></div></div>
        <div><span class="lm-l">App area (title prefix)</span><div class="lm-h">Controls which section opens after login — not what they can do. Grant access via roles below.</div><div data-pin="A" data-at="l"><div class="lm-i sel">Reception</div></div></div>
        <div><span class="lm-l">Chat role</span><div class="lm-h">Shown next to their name in team chat. Default uses the app area above.</div><div class="lm-i sel">Default (app area: Reception)</div></div>
        <div><span class="lm-l">Password</span><div class="lm-i" data-pin="B" data-at="l" style="letter-spacing:3px">••••••••••</div><div class="lm-h" style="margin-top:4px">At least 8 characters.</div></div>
        <div style="border-radius:8px;border:1px solid #e2e8f0;background:rgba(30,41,59,.03);padding:12px">
          <div class="row between"><div><div class="b t14">Roles</div><div class="lm-h">Primary way to grant permissions. <span style="font-weight:500;text-decoration:underline;color:#1e293b">Manage roles</span></div></div><span class="t12" style="border-radius:999px;background:#fafaf9;padding:2px 8px;font-weight:500;color:#64748b">1/9</span></div>
          <div class="row wrap" style="gap:8px;margin-top:12px" data-pin="C" data-at="l">
            <span class="rbdg" style="color:#e91e63;background:#e91e6322;border:1px solid #e91e6344;opacity:.7">Puzzel Rezeption</span>
            <span class="rbdg" style="color:#5865f2;background:#5865f222;border:1px solid #5865f244;box-shadow:0 0 0 2px rgba(30,41,59,.2)">Reception — Full</span>
            <span class="rbdg" style="color:#e67e22;background:#e67e2222;border:1px solid #e67e2244;opacity:.7">Supervisor</span>
            <span class="rbdg" style="color:#2ecc71;background:#2ecc7122;border:1px solid #2ecc7144;opacity:.7">Housekeeper — HTC</span>
            <span class="rbdg" style="color:#1abc9c;background:#1abc9c22;border:1px solid #1abc9c44;opacity:.7">Housekeeper — Deputy</span>
            <span class="rbdg" style="color:#7f8c8d;background:#95a5a622;border:1px solid #95a5a644;opacity:.7">Housekeeper</span>
            <span class="rbdg" style="color:#3498db;background:#3498db22;border:1px solid #3498db44;opacity:.7">Technician</span>
            <span class="rbdg" style="color:#e74c3c;background:#e74c3c22;border:1px solid #e74c3c44;opacity:.7">Kitchen</span>
            <span class="rbdg" style="color:#9b59b6;background:#9b59b622;border:1px solid #9b59b644;opacity:.7">Arrival Check</span>
          </div>
        </div>
        <div style="border-radius:8px;border:1px solid #e2e8f0;background:rgba(244,244,242,.4);padding:12px;font-size:14px;font-weight:500">▸ Advanced — permission overrides</div>
        <div class="row end" style="gap:8px;padding-top:8px">
          <span class="btn" style="min-height:44px;background:#fafaf9;color:#1e293b;border-color:#e2e8f0">Cancel</span>
          <span class="btn" style="min-height:44px" data-pin="D" data-at="r">Create user</span>
        </div>
      </div>
    </div>
  </div>
</div>
---
A: Wo die Person nach dem Anmelden landet.
B: Das Startpasswort, mindestens 8 Zeichen.
C: Die Rollen. Gewählte Rollen sind umrandet.
D: Legt das Konto an.
```

Wählst du keine Rolle, bekommt die Person automatisch die Grundrolle ihres Bereichs, zum Beispiel «Reception — Full» für «Reception». «Chat role» kannst du auf «Default» lassen. Dann steht im Team-Chat der Bereich neben dem Namen.

> **Wichtig:** Gib das Startpasswort der Person persönlich weiter. Selbst ändern kann sie es nicht.

## Ein Konto ändern oder ein Passwort neu setzen

1. **Konto öffnen.** Klicke in der Karte der Person auf «Edit». Das Fenster «Edit member» öffnet sich.
2. **Ändern.** Name, Telefon, Bereich, «Chat role» und Rollen kannst du ändern. Die E-Mail-Adresse nicht.
3. **Neues Passwort, falls nötig.** Trag es unter «New password (optional)» ein, mindestens 8 Zeichen. Lässt du das Feld leer, bleibt das alte Passwort.
4. **Speichern.** Klicke auf «Save changes».

## Ein Konto deaktivieren

Verlässt jemand das Hotel, sperrst du das Konto. Alles, was die Person bisher gemacht hat, bleibt mit ihrem Namen erhalten.

1. **Konto öffnen.** Klicke in der Karte der Person auf «Edit».
2. **Häkchen entfernen.** Klicke auf «Account active (can sign in)», damit das Häkchen verschwindet.
3. **Speichern.** Klicke auf «Save changes». In der Karte steht jetzt rot «· Disabled».

> **Tipp:** Kommt die Person zurück, setzt du das Häkchen einfach wieder. Ihr Konto und ihre Rollen sind noch da.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Die Meldung „Email already registered“ erscheint. | Für diese Adresse gibt es schon ein Konto. Such es in der Liste. Ist es deaktiviert, aktiviere es wieder. |
| Die Meldung „New password must be at least 8 characters, or leave blank.“ erscheint. | Gib ein längeres Passwort ein oder lass das Feld leer. |
| In der Karte steht rot «No roles assigned». | Klicke auf «Edit», wähle mindestens eine Rolle und speichere. |
| Die Person sieht eine Seite nicht, die sie braucht. | Prüf ihre Rollen (siehe ADM-02). Danach soll sie die Seite neu laden. |
| Die Meldung „Cannot disable the last active admin account“ erscheint. | Es muss immer ein aktiver Admin bleiben. Gib zuerst einer anderen Person den Bereich «Admin». |

## Häufige Fragen

### Eine Mitarbeiterin hat ihr Passwort vergessen. Was tun?

Klicke bei ihr auf «Edit», trag unter «New password (optional)» ein neues Passwort ein und speichere. Gib es ihr persönlich. Selbst zurücksetzen kann sie es nicht.

### Die E-Mail-Adresse einer Person hat sich geändert.

Die E-Mail-Adresse lässt sich nicht ändern. Lege ein neues Konto mit der neuen Adresse an und deaktiviere das alte.

### Kann ich ein Konto löschen?

Mit «Delete» und einer Rückfrage schon. Hat die Person aber schon in PrizeBern gearbeitet, verhindert die Software das Löschen mit der Meldung „This user is linked to operational history“. Deaktiviere das Konto dann. Dein eigenes Konto kannst du nicht löschen.

### Was heisst «+1 override» in einer Karte?

Die Person hat zusätzlich zu ihren Rollen ein einzelnes Recht bekommen. Das stellst du im Fenster unter «Advanced — permission overrides» ein. Nutze das nur für Ausnahmen. Für mehrere Personen ist eine eigene Rolle übersichtlicher (siehe ADM-02).
