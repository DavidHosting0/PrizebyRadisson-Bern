---
code: ZIM-04
title: Zimmer inspizieren
subtitle: Ist ein Zimmer gereinigt, kontrollierst du es mit dem Handy. Mit einem Foto und einem Knopf meldest du, ob es bereit für den nächsten Gast ist.
topic: zimmer
audience: Housekeeping, Reinigung
where: Handy › «Zimmer» › «Inspektionen»
device: Handy
version: 1.0
updated: 2026-12-13
keywords: Inspektion, inspizieren, Kontrolle, Zimmer kontrollieren, Inspektionen, übernehmen, freigeben, Inspektionsfoto, Foto, bestanden, nicht bestanden, Inspeziert, Sauber, Bekannte Mängel, Schaden, nachreinigen, Inspektionsdienst, Handy
related: ZIM-03, ZIM-02, SRV-03, ZIM-01
---

Meldet eine Reinigungskraft ein Zimmer als sauber, erscheint es in der Liste «Inspektionen». Du übernimmst das Zimmer, kontrollierst es und machst ein Foto. Besteht das Zimmer, ist es für den nächsten Gast bereit.

## In Kürze

- Die Liste «Inspektionen» teilst du mit allen, die heute kontrollieren.
- Übernimm ein Zimmer, bevor du hingehst. So kontrolliert niemand doppelt.
- Ohne Foto kannst du keine Inspektion speichern.

## Bevor du startest

Den Abschnitt «Inspektionen» siehst du nur an Tagen, an denen du für die Kontrolle eingeteilt bist. Das legt die Leitung des Housekeepings jeden Morgen fest (siehe ZIM-02). Sie selbst sieht den Abschnitt immer.

## Die Liste der Inspektionen

Öffne auf dem Handy die Seite «Zimmer» und scrolle nach unten zu «Inspektionen». Die Zimmer, die am längsten warten, stehen oben.

```screen
title: Die Liste «Inspektionen» mit drei sauberen Zimmern
device: phone
url: /h
height: 760
---
<div class="ph-app">
  <div class="ph-hd"><div><div class="ph-logo">prize<small>BY RADISSON</small></div><div class="ph-user">Cleaner · Ana Pereira</div></div><div class="row g8"><span class="sq"><i data-i="IconBell"></i></span><span class="lang">DE</span></div></div>
  <div class="ph-bd" style="overflow:hidden;min-height:0">
    <div><div class="sh" style="display:inline-block" data-pin="A" data-at="r">Inspektionen</div><div class="t12 mut" style="margin-top:12px">Sauberes Zimmer übernehmen, dann inspizieren. Geteilt mit den anderen Inspektoren von heute.</div></div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b">Zimmer 214</div><div class="t12 mut">Etage 2</div></div><span class="bdg s-clean">Sauber</span></div>
      <div class="row mt12"><span class="btn xl" data-pin="B" data-at="r">Übernehmen</span></div>
    </div>
    <div class="card" style="padding-bottom:44px">
      <div class="row between top"><div><div class="t18 b">Zimmer 302</div><div class="t12 mut">Etage 3</div><div class="t12 mut mt4">Übernommen von Ana Pereira</div></div><span class="bdg s-clean">Sauber</span></div>
      <div class="row g8 mt12"><span class="btn xl" data-pin="C" data-at="b">Inspizieren</span><span class="btn ghost xl" data-pin="D" data-at="b">Freigeben</span></div>
    </div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b">Zimmer 305</div><div class="t12 mut">Etage 3</div><div class="t12 mut mt4" style="display:inline-block" data-pin="E" data-at="r">Übernommen von Luca Moser</div></div><span class="bdg s-clean">Sauber</span></div>
    </div>
  </div>
  <div class="tabbar"><div class="tb on"><i data-i="IconRooms"></i>Zimmer</div><div class="tb"><i data-i="IconRequests"></i>Anfragen</div><div class="tb"><i data-i="IconChat"></i>Chat</div></div>
</div>
---
A: Alle sauberen Zimmer, die auf eine Kontrolle warten.
B: Nimmt das Zimmer für dich.
C: Öffnet die Inspektion für dein Zimmer.
D: Gibt das Zimmer an die anderen zurück.
E: Dieses Zimmer kontrolliert schon jemand anderes.
```

Kannst du ein übernommenes Zimmer doch nicht kontrollieren, tippe auf «Freigeben». Dann können es die anderen übernehmen.

## Ein Zimmer inspizieren

1. **Übernehmen.** Tippe beim Zimmer auf «Übernehmen». Jetzt steht dein Name auf der Karte.
2. **Inspektion öffnen.** Tippe auf «Inspizieren» und dann unten auf «Inspektion öffnen».
3. **Mängel prüfen.** Siehst du oben «Bekannte Mängel» (A), melde diese Schäden nicht noch einmal.
4. **Foto machen.** Tippe auf «Inspektionsfoto aufnehmen» (E) und fotografiere das Zimmer (B). Notizen sind freiwillig (C).
5. **Ergebnis speichern.** Wähle «Inspektion bestanden» oder «Nicht bestanden» (D). Tippe dann auf «Inspektion speichern» (E).

```screen
title: Das Fenster «Zimmer inspizieren», das Foto fehlt noch
device: phone
url: /h/inspect/…
height: 800
---
<div class="ph-app">
  <div class="ph-hd"><div><div class="ph-logo">prize<small>BY RADISSON</small></div><div class="ph-user">Cleaner · Ana Pereira</div></div><div class="row g8"><span class="sq"><i data-i="IconBell"></i></span><span class="lang">DE</span></div></div>
  <div class="ph-bd" style="opacity:.35"><div class="t20 b">Inspektion 302</div></div>
  <div class="overlay sheet-o">
    <div class="modal sheet">
      <div class="mh row between top"><div><div class="mh-t">Zimmer inspizieren</div><div class="mh-s">Zimmer 302</div></div><span class="x" style="border:0"><i data-i="x"></i></span></div>
      <div class="col g16" style="padding:20px">
        <div class="card" style="background:rgba(255,255,255,.03)" data-pin="A" data-at="in">
          <div class="t14 m">Bekannte Mängel</div>
          <div class="t12 mut mt4" style="padding-right:40px">Offene Meldungen für dieses Zimmer — keine Duplikate erfassen.</div>
          <div class="t12 mut mt8">Keine offenen Schadensmeldungen.</div>
          <span class="btn out full mt12">Schaden melden</span>
        </div>
        <div>
          <div class="t14 m">Inspektionsfoto <span class="red-t">*</span></div>
          <div class="t12 mut mt4">Erforderlich, bevor die Inspektion gespeichert werden kann.</div>
          <div class="empty mt8" style="padding:18px 52px" data-pin="B" data-at="in">Erforderlich, bevor die Inspektion gespeichert werden kann.</div>
        </div>
        <div>
          <div class="t14 m">Notizen (optional)</div>
          <div class="mt8" style="border:1px solid var(--bd);border-radius:10px;padding:10px 12px;height:56px;color:var(--mu);font-size:13px" data-pin="C" data-at="in">Auffälligkeiten, Lob, Follow-up…</div>
        </div>
      </div>
      <div class="col g8" style="padding:12px 20px 20px;border-top:1px solid var(--bd)">
        <span class="btn ghost full" style="min-height:36px">Abbrechen</span>
        <div style="padding-right:40px" data-pin="D" data-at="in"><div class="grid2 g8"><span class="btn green lg" style="min-width:0;padding:0 6px;font-size:13px">Inspektion bestanden</span><span class="btn out mut lg" style="min-width:0;padding:0 6px;font-size:13px">Nicht bestanden</span></div></div>
        <div style="padding-right:40px" data-pin="E" data-at="in"><span class="btn lg full">Inspektionsfoto aufnehmen</span></div>
      </div>
    </div>
  </div>
</div>
---
A: Schäden, die schon gemeldet sind.
B: Hier erscheint dein Foto.
C: Platz für Hinweise an das Team.
D: Grün heisst bestanden, rot nicht bestanden.
E: Öffnet die Kamera. Mit Foto heisst der Knopf «Inspektion speichern».
```

> **Tipp:** Findest du einen neuen Schaden, tippe im Fenster auf «Schaden melden» (siehe SRV-03).

## Nach der Inspektion

Was danach passiert, hängt vom Ergebnis ab.

| Ergebnis | Was passiert |
| --- | --- |
| «Inspektion bestanden» | Das Zimmer wird {gruen} «Inspeziert» und verschwindet aus der Liste. Die Rezeption sieht sofort, dass es bereit ist. |
| «Nicht bestanden» | Das Zimmer bleibt {orange} «Sauber» und bleibt in deiner Liste. Dein Foto und deine Notizen werden gespeichert. |

### Wenn ein Zimmer nicht besteht

1. **Bescheid geben.** Sag der Reinigungskraft, was fehlt. Im Team-Chat geht das schnell (siehe GRU-03).
2. **Warten.** Die Reinigungskraft reinigt nach. Das Zimmer bleibt so lange in deiner Liste.
3. **Noch einmal kontrollieren.** Tippe wieder auf «Inspizieren» und speichere eine neue Inspektion.

> **Wichtig:** Setze ein Zimmer, das nicht bestanden hat, nicht auf «Schmutzig». Es verschwindet dann aus der Liste «Inspektionen» und kommt auch auf dem Handy der Reinigungskraft nicht zurück.

## Am Computer inspizieren

Wer das Housekeeping leitet, kann auch am Computer inspizieren.

1. **Zimmer öffnen.** Klicke auf dem Zuweisungsboard bei der Karte auf «Details öffnen». Oder klicke im Grundriss auf das Zimmer.
2. **Inspektion starten.** Klicke im Zimmerfenster auf «Zimmer inspizieren».
3. **Wie auf dem Handy.** Es öffnet sich dasselbe Fenster. Lade ein Foto hoch, wähle das Ergebnis und speichere.

Hat eine Kollegin das Zimmer schon übernommen, lässt sich deine Inspektion nicht speichern.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Der Abschnitt «Inspektionen» fehlt. | Du bist heute nicht für die Kontrolle eingeteilt. Frag die Leitung des Housekeepings. |
| Dort steht „Keine Zimmer warten auf Inspektion.“ | Es ist noch kein Zimmer sauber gemeldet. Lade die Seite später neu. |
| Du tippst auf «Übernehmen», aber nichts passiert. | Jemand war schneller. Lade die Seite neu. |
| «Inspektion öffnen» bleibt grau. | Übernimm das Zimmer zuerst in der Liste. |
| Unten steht nur «Inspektionsfoto aufnehmen». | Mach zuerst das Foto. Dann erscheint «Inspektion speichern». |

## Häufige Fragen

### Eine Kollegin hat ein Zimmer übernommen und ist nach Hause gegangen.

Nur sie kann es mit «Freigeben» zurückgeben. Erreichst du sie nicht, sag der Leitung des Housekeepings Bescheid.

### Brauche ich auch ein Foto, wenn das Zimmer nicht besteht?

Ja. Jede Inspektion braucht ein Foto. Es zeigt später, was gefehlt hat.

### Ein sauberes Zimmer fehlt in der Liste.

Meldet die Reinigungskraft ein Zimmer auf dem Handy sauber, erscheint es sofort. Hat jemand den Status am Computer auf «Sauber» gesetzt, erscheint es erst, wenn das Zuweisungsboard neu geladen wird. Bitte die Leitung des Housekeepings darum und lade dann deine Seite neu.

### Warum heisst der Status «Inspeziert»?

So schreibt es die App. Gemeint ist «Inspiziert», also kontrolliert und bereit für den nächsten Gast.
