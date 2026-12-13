---
code: KUE-01
title: Frühstücksboard
subtitle: Die Liste der Frühstücke von heute am Tablet. Du tippst die Zimmernummer ein, sobald Gäste kommen, und siehst jederzeit, wer noch fehlt.
topic: kueche
audience: Küche
where: Untere Leiste › «Frühstück»
device: Tablet
version: 1.0
updated: 2026-12-13
keywords: Frühstück, Frühstücksboard, Breakfast, Tablet, Zimmernummer, Ziffernfeld, Ankunft, Gast ist da, Alle da, Rückgängig, Ankunft zurücksetzen, nicht gebucht, buchen, Personen, Allergie, Sonderwunsch, Offen, Da, Alle, Bildschirm an, Große Schrift, Keine Verbindung
related: KUE-02, KUE-03, GRU-01
---

Am Eingang zum Frühstücksraum steht das Tablet mit dem Frühstücksboard. Kommen Gäste, tippst du ihre Zimmernummer ein und meldest sie als da. So weisst du jederzeit, wie viele Gäste noch kommen und welche Zimmer einen Sonderwunsch haben.

## In Kürze

- Kommen Gäste, tippe die Zimmernummer ein und dann auf den blauen Knopf «Alle … da».
- Rot umrandete Zimmer haben eine Allergie. Lies den Hinweis, bevor du servierst.
- Kommt ein Zimmer ohne Buchung, buchst du das Frühstück direkt am Tablet.

## Bevor du startest

Melde dich am Tablet mit deinem Konto an (siehe GRU-01). Das Board öffnet sich von selbst. Unten in der Mitte wechselst du zwischen «Frühstück», «Forecast» und «Chat».

Tippe oben rechts auf den Knopf mit der Sonne, bis der Schalter gelb leuchtet. Dann geht der Bildschirm während des Services nicht aus. Fehlt der Knopf, kann dein Tablet das nicht.

## Was oben steht

Die Leiste oben fasst den Service zusammen. Sie zählt mit, sobald du Gäste als da meldest.

| Feld | Bedeutung |
| --- | --- |
| «Gäste da» | Wie viele der gebuchten Gäste schon da sind, mit Balken und Prozent. |
| «Gäste offen» und «Zimmer offen» | Wer noch nicht da ist. |
| «Allergien» | Offene Zimmer mit einer Allergie. Rot, solange es mindestens eines gibt. |
| «Ankünfte je 15 Min» | Wie viele Gäste in den letzten zwei Stunden kamen. Der hellste Balken ist die laufende Viertelstunde. |
| «Morgen» | Wie viele Gäste für morgen gebucht sind (siehe KUE-02). |

Mit den drei Knöpfen über den Kacheln wählst du, welche Zimmer du siehst: «Offen» zeigt, wer noch kommt, «Da» wer schon da ist, und «Alle» alle Zimmer von heute. Die Zahl im Knopf sagt, wie viele Zimmer es sind.

## Gäste ankommen lassen

Links stehen die Zimmer, die heute Frühstück haben. Beim Öffnen siehst du nur die Zimmer, deren Gäste noch nicht da sind.

```screen
title: Zimmer 214 ist gewählt, die Gäste stehen am Eingang
url: /k/breakfast
device: tablet
width: 1180
height: 800
---
<div style="display:flex;flex-direction:column;height:800px;background:var(--pg)">
  <div class="row between" style="padding:12px 20px;border-bottom:1px solid var(--bd);background:var(--pn)">
    <div><div style="font-family:Georgia,serif;font-style:italic;font-size:22px;line-height:1;color:#fff">prize</div><div style="margin-top:3px;font-size:12px;font-weight:500;color:var(--mu)">Kitchen · Mia Keller</div></div>
    <div class="row g8"><span class="sq" style="width:40px;height:40px;border-radius:10px"><i data-i="IconBell" class="s20"></i></span><span class="lang" style="padding:10px 12px">DE</span></div>
  </div>
  <div class="col g12" style="flex:1;min-height:0;padding:12px 20px 12px">
    <div class="row g8" style="align-items:stretch">
      <div data-pin="A" data-at="bl" style="flex:1;min-width:0;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:10px 16px;display:flex;flex-direction:column;justify-content:center;gap:10px">
        <div class="row between" style="align-items:baseline"><span style="font-size:15px;color:var(--mu)"><b style="font-size:24px;font-weight:700;color:#fff">14</b> / 38 Gäste da</span><span style="font-size:15px;font-weight:700;color:#6ee7b7">37 %</span></div>
        <div style="height:10px;border-radius:999px;background:rgba(255,255,255,.08)"><div style="width:37%;height:100%;border-radius:999px;background:#34d399"></div></div>
      </div>
      <div class="row g8" style="width:156px;flex:none;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:10px 12px"><span style="width:32px;height:32px;border-radius:9px;background:rgba(125,179,232,.14);color:#9cc0e4;display:flex;align-items:center;justify-content:center;flex:none"><i data-i="users" class="s20"></i></span><span><span style="display:block;font-size:12px;color:var(--mu)">Gäste offen</span><span style="display:block;font-size:22px;font-weight:700;line-height:1.2;color:#fff">24</span></span></div>
      <div class="row g8" style="width:156px;flex:none;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:10px 12px"><span style="width:32px;height:32px;border-radius:9px;background:rgba(125,179,232,.14);color:#9cc0e4;display:flex;align-items:center;justify-content:center;flex:none"><i data-i="IconRooms" class="s20"></i></span><span><span style="display:block;font-size:12px;color:var(--mu)">Zimmer offen</span><span style="display:block;font-size:22px;font-weight:700;line-height:1.2;color:#fff">12</span></span></div>
      <div class="row g8" style="width:156px;flex:none;border-radius:16px;border:1px solid rgba(248,113,113,.35);background:rgba(239,68,68,.1);padding:10px 12px"><span style="width:32px;height:32px;border-radius:9px;background:rgba(239,68,68,.2);color:#fca5a5;display:flex;align-items:center;justify-content:center;flex:none"><i data-i="wichtig" class="s20"></i></span><span><span style="display:block;font-size:12px;color:#fca5a5">Allergien</span><span style="display:block;font-size:22px;font-weight:700;line-height:1.2;color:#fecaca">1</span></span></div>
      <div style="width:176px;flex:none;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:10px 12px;display:flex;flex-direction:column;justify-content:space-between">
        <span style="font-size:12px;color:var(--mu)">Ankünfte je 15 Min</span>
        <div class="row" style="height:28px;align-items:flex-end;gap:4px;margin-top:6px"><b style="flex:1;height:3px;background:rgba(255,255,255,.1);border-radius:2px"></b><b style="flex:1;height:30%;background:rgba(125,179,232,.55);border-radius:3px 3px 1px 1px"></b><b style="flex:1;height:55%;background:rgba(125,179,232,.55);border-radius:3px 3px 1px 1px"></b><b style="flex:1;height:40%;background:rgba(125,179,232,.55);border-radius:3px 3px 1px 1px"></b><b style="flex:1;height:100%;background:rgba(125,179,232,.55);border-radius:3px 3px 1px 1px"></b><b style="flex:1;height:70%;background:rgba(125,179,232,.55);border-radius:3px 3px 1px 1px"></b><b style="flex:1;height:85%;background:rgba(125,179,232,.55);border-radius:3px 3px 1px 1px"></b><b style="flex:1;height:45%;background:#7db3e8;border-radius:3px 3px 1px 1px"></b></div>
        <div class="row between" style="margin-top:4px;font-size:10px;color:var(--mu)"><span>06:15</span><span>08:00</span></div>
      </div>
      <div class="row g8" style="width:168px;flex:none;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:10px 12px"><span style="width:32px;height:32px;border-radius:9px;background:rgba(125,179,232,.14);color:#9cc0e4;display:flex;align-items:center;justify-content:center;flex:none"><i data-i="calendar" class="s20"></i></span><span><span style="display:block;font-size:12px;color:var(--mu)">Morgen</span><span style="display:block;font-size:15px;font-weight:600;color:var(--mu)"><b style="font-size:22px;font-weight:700;color:#fff">41</b> Gäste</span></span></div>
    </div>
    <div class="row g16" style="flex:1;min-height:0;gap:20px;align-items:stretch">
      <div class="col g12" style="flex:1;min-width:0;justify-content:flex-start">
        <div class="row between">
          <div class="row g4" data-pin="B" data-at="r" style="border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:4px">
            <span class="row g8" style="min-height:44px;padding:0 12px 0 16px;border-radius:10px;background:var(--act);font-size:15px;font-weight:600;color:#fff">Offen <span style="border-radius:999px;background:rgba(255,255,255,.22);padding:2px 8px;font-size:12px;font-weight:700">12</span></span>
            <span class="row g8" style="min-height:44px;padding:0 12px 0 16px;border-radius:10px;font-size:15px;font-weight:600;color:#cbd5e1">Da <span style="border-radius:999px;background:rgba(255,255,255,.08);padding:2px 8px;font-size:12px;font-weight:700">9</span></span>
            <span class="row g8" style="min-height:44px;padding:0 12px 0 16px;border-radius:10px;font-size:15px;font-weight:600;color:#cbd5e1">Alle <span style="border-radius:999px;background:rgba(255,255,255,.08);padding:2px 8px;font-size:12px;font-weight:700">21</span></span>
          </div>
          <div class="row g12"><span class="row g8" style="color:#fff"><i data-i="clock" class="s16" style="color:var(--mu)"></i><span style="font-size:22px;font-weight:700">08:07</span></span><span style="width:1px;height:32px;background:var(--bd)"></span><span class="row g6"><span class="row g8" style="min-height:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(252,211,77,.4);background:rgba(251,191,36,.12);color:#fef3c7"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><span style="position:relative;width:36px;height:20px;border-radius:999px;background:rgba(251,191,36,.8)"><span style="position:absolute;top:2px;left:18px;width:16px;height:16px;border-radius:50%;background:#fff"></span></span></span><span style="width:44px;height:44px;border-radius:12px;border:1px solid var(--bd);display:flex;align-items:center;justify-content:center;color:#cbd5e1;font-weight:700;font-size:13px">A<span style="font-size:18px">A</span></span></span></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">102</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">2 Personen</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">108</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">1 Person</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">115</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">2 Personen</span></span><span class="row g4"><span style="border-radius:999px;border:1px solid rgba(251,191,36,.3);background:rgba(245,158,11,.15);padding:2px 8px;font-size:12px;font-weight:600;color:#fde68a">Vegan</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">203</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">2 Personen</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">207</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">3 Personen</span></span></div>
          <div data-pin="C" style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px;outline:3px solid #7db3e8;outline-offset:2px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">214</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">2 Personen</span></span><span class="row g4"><span style="border-radius:999px;border:1px solid rgba(251,191,36,.3);background:rgba(245,158,11,.15);padding:2px 8px;font-size:12px;font-weight:600;color:#fde68a">Glutenfrei</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">221</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">2 Personen</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid rgba(248,113,113,.55);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">306</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">1 Person</span></span><span class="row g4"><span class="row g4" style="border-radius:999px;border:1px solid rgba(248,113,113,.5);background:rgba(239,68,68,.2);padding:2px 8px 2px 6px;font-size:12px;font-weight:600;color:#fecaca"><i data-i="wichtig" class="s12"></i>Allergie</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">310</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">2 Personen</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">318</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">2 Personen</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">402</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">3 Personen</span></span><span class="row g4"><span style="border-radius:999px;border:1px solid rgba(251,191,36,.3);background:rgba(245,158,11,.15);padding:2px 8px;font-size:12px;font-weight:600;color:#fde68a">Laktosefrei</span></span></div>
          <div style="min-height:116px;border-radius:16px;border:1px solid var(--bd);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">415</span><span class="row g8"><span class="row g4"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">2 Personen</span></span></div>
        </div>
      </div>
      <div class="col" style="width:380px;flex:none;gap:10px">
        <div class="row between" style="height:64px;flex:none;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.25);padding:0 16px"><span class="col g4"><span style="font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--mu)">Zimmer</span><span style="border-radius:999px;background:rgba(255,255,255,.08);padding:2px 8px;font-size:11px;font-weight:600;color:#cbd5e1">manuell gebucht</span></span><span style="font-size:40px;font-weight:700;letter-spacing:.14em;color:#fff">214</span></div>
        <div class="col g8" style="flex:1;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:12px 14px">
          <div class="row between"><span class="row g8" style="font-size:16px;font-weight:600;color:#e2e8f0"><i data-i="users" class="s16" style="color:var(--mu)"></i>2 Personen gebucht</span><span class="row g4"><span style="width:14px;height:14px;border-radius:50%;border:2px solid #64748b"></span><span style="width:14px;height:14px;border-radius:50%;border:2px solid #64748b"></span></span></div>
          <div class="col g6" style="border-radius:12px;border:1px solid rgba(251,191,36,.25);background:rgba(245,158,11,.08);padding:8px 10px"><span class="row"><span style="border-radius:999px;border:1px solid rgba(251,191,36,.3);background:rgba(245,158,11,.15);padding:4px 10px;font-size:13px;font-weight:700;color:#fde68a">Glutenfrei</span></span><span style="font-size:14px;color:#fde68a">Glutenfreies Brot bitte separat toasten.</span></div>
          <span data-pin="E" data-at="in" class="row g8" style="margin-top:auto;min-height:60px;justify-content:center;border-radius:16px;background:var(--act);font-size:19px;font-weight:700;color:#fff;box-shadow:0 6px 18px rgba(59,111,160,.35)"><i data-i="check" class="s22"></i>Alle 2 da</span>
        </div>
        <div data-pin="D" data-at="b" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;flex:none">
          <span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">1</span><span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">2</span><span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">3</span>
          <span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">4</span><span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">5</span><span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">6</span>
          <span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">7</span><span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">8</span><span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">9</span>
          <span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;color:var(--mu)">C</span><span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;color:#fff">0</span><span style="height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);display:flex;align-items:center;justify-content:center;font-size:22px;color:var(--mu)">⌫</span>
        </div>
      </div>
    </div>
  </div>
  <div style="flex:none;border-top:1px solid var(--bd);background:var(--pn);padding-top:4px;display:flex;justify-content:center">
    <div class="row g4" style="width:448px;padding:0 12px 6px">
      <span class="col" style="flex:1;min-height:60px;align-items:center;justify-content:center;gap:4px;border-radius:16px;background:rgba(255,255,255,.1);font-size:14px;font-weight:600;color:#fff"><i data-i="IconBreakfast" class="s22"></i>Frühstück</span>
      <span class="col" style="flex:1;min-height:60px;align-items:center;justify-content:center;gap:4px;font-size:14px;font-weight:600;color:var(--mu)"><i data-i="IconForecast" class="s22"></i>Forecast</span>
      <span class="col" style="flex:1;min-height:60px;align-items:center;justify-content:center;gap:4px;font-size:14px;font-weight:600;color:var(--mu)"><i data-i="IconMessageCircle" class="s22"></i>Chat</span>
    </div>
  </div>
</div>
---
A: Wie viele Gäste schon da sind.
B: Wählt, welche Zimmer du siehst.
C: Ein Zimmer. Antippen wählt es.
D: Ziffernfeld für die Zimmernummer.
E: Meldet alle Gäste des Zimmers als da.
```

1. **Zimmernummer tippen.** Tippe die Nummer ins Ziffernfeld (D) oder tippe auf die Kachel des Zimmers (C). Oben rechts steht die Nummer jetzt gross.
2. **Lesen.** Darunter siehst du, für wie viele Personen gebucht ist und ob es einen Sonderwunsch gibt.
3. **Ankunft melden.** Tippe auf «Alle 2 da» (E). Bei einer Person heisst der Knopf «Gast ist da».
4. **Bei Bedarf zurück.** Unten erscheint kurz „Zimmer 214 · 2 Gäste da“. Falsches Zimmer? Tippe sofort auf «Rückgängig».

> **Ergebnis:** Die Kachel wird grün und wandert von «Offen» nach «Da». Die Zahlen oben zählen mit.

## Ein Zimmer ohne Buchung

Kommt ein Gast, dessen Zimmer nicht auf der Liste steht, buchst du das Frühstück gleich am Tablet.

```screen
title: Zimmer 118 hat noch kein Frühstück
url: /k/breakfast
device: bare
width: 960
height: 330
---
<div style="background:var(--pg);padding:20px 0 52px;display:flex;justify-content:center">
  <div class="col" style="width:380px;gap:10px">
    <div class="row between" style="height:64px;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.25);padding:0 16px"><span style="font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--mu)">Zimmer</span><span style="font-size:40px;font-weight:700;letter-spacing:.14em;color:#fff">118</span></div>
    <div class="col g8" style="min-height:190px;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:12px 14px">
      <span class="row g8" style="font-size:16px;font-weight:700;color:#fcd34d"><i data-i="hinweis" class="s16"></i>Zimmer 118 ist nicht gebucht</span>
      <div class="row between" data-pin="A" data-at="r" style="margin-top:4px"><span style="width:52px;height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;color:#fff"><i data-i="minus" class="s22"></i></span><span style="font-size:18px;font-weight:600;color:#fff">2 Personen</span><span style="width:52px;height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.08);display:flex;align-items:center;justify-content:center;color:#fff"><i data-i="plus" class="s22"></i></span></div>
      <span data-pin="B" data-at="b" style="margin-top:auto;min-height:58px;border-radius:14px;background:var(--act);display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:700;color:#fff">Für 2 Personen buchen</span>
    </div>
  </div>
</div>
---
A: Stellt die Zahl der Personen ein.
B: Bucht das Frühstück für dieses Zimmer.
```

1. **Zimmernummer tippen.** Steht das Zimmer nicht auf der Liste, erscheint „Zimmer 118 ist nicht gebucht“.
2. **Personen einstellen.** Mit «−» und «+» stellst du ein, wie viele Personen frühstücken (A). Vorgegeben sind 2.
3. **Buchen.** Tippe auf «Für 2 Personen buchen» (B). Jetzt steht das Zimmer auf der Liste.
4. **Ankunft melden.** Tippe auf «Alle 2 da», wie bei jedem anderen Zimmer.


## Eine Ankunft zurücksetzen

Hast du ein Zimmer zu früh oder falsch als da gemeldet und «Rückgängig» ist schon weg:

1. **Zimmer wählen.** Tippe auf «Da» und dann auf die grüne Kachel, oder tippe die Zimmernummer ein.
2. **Zurücksetzen.** Rechts steht, seit wann die Gäste da sind und wer sie gemeldet hat. Tippe auf «Ankunft zurücksetzen».

Das Zimmer steht danach wieder unter «Offen».

## Sonderwünsche und Allergien

Sonderwünsche erfasst die Rezeption (siehe KUE-03). Auf dem Board siehst du sie als farbige Schilder auf der Kachel, zum Beispiel «Glutenfrei», «Vegan» oder «Laktosefrei».

```screen
title: Zimmer 306 hat eine Allergie
url: /k/breakfast
device: bare
width: 820
height: 300
---
<div style="background:var(--pg);padding:24px 56px 30px;display:flex;justify-content:center;gap:24px;align-items:flex-start">
  <div data-pin="A" data-at="b" style="width:190px;min-height:116px;border-radius:16px;border:1px solid rgba(248,113,113,.55);background:var(--pn);padding:12px 14px" class="col g8"><span style="font-size:30px;font-weight:700;line-height:1;color:#fff">306</span><span class="row g8"><span style="width:10px;height:10px;border-radius:50%;border:2px solid #64748b"></span><span style="font-size:14px;font-weight:500;color:#cbd5e1">1 Person</span></span><span class="row g4"><span class="row g4" style="border-radius:999px;border:1px solid rgba(248,113,113,.5);background:rgba(239,68,68,.2);padding:2px 8px 2px 6px;font-size:12px;font-weight:600;color:#fecaca"><i data-i="wichtig" class="s12"></i>Allergie</span></span></div>
  <div class="col g8" style="width:380px;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:12px 14px">
    <div class="row between"><span class="row g8" style="font-size:16px;font-weight:600;color:#e2e8f0"><i data-i="users" class="s16" style="color:var(--mu)"></i>1 Person gebucht</span><span style="width:14px;height:14px;border-radius:50%;border:2px solid #64748b"></span></div>
    <div class="col g6" data-pin="B" data-at="r" style="border-radius:12px;border:1px solid rgba(248,113,113,.4);background:rgba(239,68,68,.1);padding:8px 10px"><span class="row"><span class="row g4" style="border-radius:999px;border:1px solid rgba(248,113,113,.5);background:rgba(239,68,68,.2);padding:4px 10px 4px 8px;font-size:13px;font-weight:700;color:#fecaca"><i data-i="wichtig" class="s14"></i>Allergie</span></span><span style="font-size:14px;font-weight:600;color:#fecaca">Nussallergie: kein Müsli mit Nüssen, Brot ohne Kerne.</span></div>
    <span class="row g8" style="margin-top:6px;min-height:60px;justify-content:center;border-radius:16px;background:var(--act);font-size:19px;font-weight:700;color:#fff"><i data-i="check" class="s22"></i>Gast ist da</span>
  </div>
</div>
---
A: Rot umrandet: offene Allergie.
B: Was die Rezeption dazu notiert hat.
```

- **Rot umrandete Kachel:** Das Zimmer hat eine Allergie, und die Gäste sind noch nicht da (A). Sind sie da, wird die Kachel grün wie alle anderen.
- **Notiz lesen:** Tippe das Zimmer an. Im Feld rechts steht, was die Rezeption notiert hat (B).

> **Wichtig:** Lies bei einer Allergie immer die Notiz, bevor du servierst. Ist etwas unklar, frag bei der Rezeption nach.

## Wenn etwas nicht klappt

| Problem | Was du tust |
| --- | --- |
| Oben steht gelb „Keine Verbindung – Stand 08:07“. | Das Tablet hat kein Internet. Das WLAN prüfen. Bis dahin zeigt das Board den Stand von dieser Uhrzeit. |
| „Die Frühstücksliste konnte nicht geladen werden.“ | Auf «Erneut versuchen» tippen. Hilft das nicht, das WLAN prüfen. |
| „Zimmer 1234 gibt es nicht.“ | Die Nummer ist falsch getippt. Mit «C» löschen und neu tippen. |
| „Zimmer 214 konnte nicht gespeichert werden.“ | Die Meldung ging nicht durch. Das Zimmer noch einmal als da melden. |
| Es gibt keinen Knopf zum Melden, unten steht „Nur Ansicht“. | Am Tablet ist das falsche Konto angemeldet. Mit deinem eigenen Konto neu anmelden. |

## Häufige Fragen

### Ein Gast sagt, sie seien drei statt zwei Personen. Was nun?

Bei gebuchten Zimmern kannst du die Zahl am Board nicht ändern. Melde das Zimmer trotzdem als da und gib der Rezeption Bescheid.

### Was heisst «manuell gebucht» über der Zimmernummer?

Das Frühstück wurde am Board gebucht. Kommt eine Buchung aus EMMA, steht dort «aus EMMA».

### Kann ich die Schrift grösser machen?

Ja. Tippe oben rechts auf den Knopf mit den zwei A. Die Zimmernummern auf den Kacheln werden grösser. Noch einmal tippen macht sie wieder normal.

### Geht es auch mit einer Zahlentastatur?

Ja. Hängt am Tablet eine Zahlentastatur, kannst du dort tippen. Die Eingabetaste meldet das gewählte Zimmer als da, «Esc» löscht die Eingabe.

### Ich weiss die Zimmernummer nicht ganz. Was tun?

Tippe die ersten Ziffern. Das Board schlägt passende Zimmer vor, bei „31“ zum Beispiel 310 und 318. Tippe auf das richtige.

### Gilt das Board immer für heute?

Ja. Es zeigt immer die Frühstücke des heutigen Tages und holt neue Zimmer alle 20 Sekunden von selbst.
