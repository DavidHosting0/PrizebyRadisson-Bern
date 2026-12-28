---
code: ZIM-04
title: Inspecting rooms
subtitle: When a room has been cleaned, you check it with your phone. With a photo and one button you report whether it is ready for the next guest.
topic: zimmer
audience: Housekeeping, Room attendants
where: Phone › «Rooms» › «Inspections»
device: Phone
version: 1.0
updated: 2026-12-29
keywords: inspection, inspect, check, check room, inspections, claim, release, inspection photo, photo, passed, failed, passed inspection, inspected, clean, known damage, damage, clean again, inspection duty, phone
related: ZIM-03, ZIM-02, SRV-03, ZIM-01
---

When a room attendant marks a room clean, it appears in the «Inspections» list. You claim the room, check it and take a photo. If the room passes, it is ready for the next guest.

## In short

- You share the «Inspections» list with everyone who inspects rooms today.
- Claim a room before you go there. That way nobody checks it twice.
- You cannot save an inspection without a photo.

## Before you start

You only see the «Inspections» section on days when you are planned for inspections. The housekeeping supervisor decides this every morning (see ZIM-02). The supervisor always sees the section.

## The inspections list

On your phone, open the «Rooms» page and scroll down to «Inspections». The rooms that have waited the longest are at the top.

```screen
title: The «Inspections» list with three clean rooms
device: phone
url: /h
height: 560
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">AP</span><div>Ana Pereira<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="hk-lists">
    <div>
      <div class="hk-h">Inspections<span class="hk-count">3</span><span data-pin="A" data-at="r" style="top:-8px"></span></div>
      <div class="hk-hint">Claim a cleaned room, then inspect. Shared with today’s other inspectors.</div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoCheck"></i></span><div><div class="hk-title">Room 214</div><div class="hk-line">Floor 2</div></div><span class="hk-button is-main" data-pin="B" data-at="l">Claim</span></div>
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoCheck"></i></span><div><div class="hk-title">Room 302</div><div class="hk-line">Floor 3 · Claimed by Ana Pereira</div></div><div class="hk-actions"><span class="hk-button" data-pin="C" data-at="bl">Release</span><span class="hk-button is-main" data-pin="D" data-at="br">Inspect</span></div></div>
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoCheck"></i></span><div><div class="hk-title">Room 305<span data-pin="E" data-at="r" style="top:-11px"></span></div><div class="hk-line"><span class="nowrap">Floor 3 · Claimed by Luca Moser</span></div></div></div>
      </div>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab on"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab"><i data-i="DuoService"></i>Requests</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: All clean rooms that are waiting to be inspected.
B: Takes the room for you.
C: Gives the room back to the others.
D: Opens the inspection for your room.
E: Someone else is already checking this room.
```

If you cannot inspect a room you claimed after all, tap «Release». Then the others can claim it.

## Inspecting a room

1. **Claim.** Next to the room, tap «Claim». Now your name is shown under the room.
2. **Open the inspection.** Tap «Inspect» and then «Open inspection» at the bottom.
3. **Check for damage.** If you see «Known damage» at the top (A), do not report this damage again.
4. **Take a photo.** Tap «Take inspection photo» (E) and take a photo of the room (B). Notes are optional (C).
5. **Save the result.** Choose «Passed inspection» or «Failed» (D). Then tap «Save inspection» (E).

```screen
title: The «Inspect room» window, the photo is still missing
device: phone
url: /h/inspect/…
height: 800
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">AP</span><div>Ana Pereira<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="ph-bd"><div class="row g8"><span class="back"><i data-i="chevron-left"></i></span><div><div class="t20 b">Inspect 302</div><div class="t12 mut">Floor 3</div></div></div></div>
  <div class="overlay sheet-o">
    <div class="modal sheet">
      <div class="mh row between top"><div><div class="mh-t">Inspect room</div><div class="mh-s">Room 302</div></div><span class="x" style="border:0"><i data-i="x"></i></span></div>
      <div class="col g16" style="padding:20px">
        <div class="card" style="background:rgba(255,255,255,.03)" data-pin="A" data-at="in">
          <div class="t14 m">Known damage</div>
          <div class="t12 mut mt4" style="padding-right:40px">Open reports for this room — avoid filing duplicates.</div>
          <div class="t12 mut mt8">No open damage reports.</div>
          <span class="btn out full mt12">Report damage</span>
        </div>
        <div>
          <div class="t14 m">Inspection photo <span class="red-t">*</span></div>
          <div class="t12 mut mt4">Required before you can save the inspection.</div>
          <div class="empty mt8" style="padding:18px 52px" data-pin="B" data-at="in">Required before you can save the inspection.</div>
        </div>
        <div>
          <div class="t14 m">Notes (optional)</div>
          <div class="mt8" style="border:1px solid var(--bd);border-radius:10px;padding:10px 12px;height:56px;color:var(--mu);font-size:13px" data-pin="C" data-at="in">Issues, praise, follow-up…</div>
        </div>
      </div>
      <div class="col g8" style="padding:12px 20px 20px;border-top:1px solid var(--bd)">
        <span class="btn ghost full" style="min-height:36px">Cancel</span>
        <div style="padding-right:40px" data-pin="D" data-at="in"><div class="grid2 g8"><span class="btn green lg" style="min-width:0;padding:0 6px;font-size:13px">Passed inspection</span><span class="btn out mut lg" style="min-width:0;padding:0 6px;font-size:13px">Failed</span></div></div>
        <div style="padding-right:40px" data-pin="E" data-at="in"><span class="btn lg full">Take inspection photo</span></div>
      </div>
    </div>
  </div>
</div>
---
A: Damage that has already been reported.
B: Your photo appears here.
C: Space for notes to the team.
D: Green means passed, red means failed.
E: Opens the camera. With a photo, the button says «Save inspection».
```

> **Tip:** If you find new damage, tap «Report damage» in the window (see SRV-03).

## After the inspection

What happens next depends on the result.

| Result | What happens |
| --- | --- |
| «Passed inspection» | The room becomes {green} «Inspected» and disappears from the list. Reception sees right away that it is ready. |
| «Failed» | The room stays {orange} «Clean» and stays in your list. Your photo and notes are saved. |

### If a room fails

1. **Tell them.** Tell the room attendant what is missing. The team chat is quick for this (see GRU-03).
2. **Wait.** The room attendant cleans the room again. Until then, the room stays in your list.
3. **Check again.** Tap «Inspect» again and save a new inspection.

> **Important:** Do not set a room that failed to «Dirty». It then disappears from the «Inspections» list, and it does not come back on the room attendant's phone either.

## Inspecting on the computer

If you run housekeeping, you can also inspect on the computer.

1. **Open the room.** On the assignment board, click the room and then «Details». Or click the room in the floor plan.
2. **Start the inspection.** In the room window, click «Inspect room».
3. **Same as on the phone.** The same window opens. Upload a photo, choose the result and save.

If a colleague has already claimed the room, you cannot save your inspection.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| The «Inspections» section is missing. | You are not planned for inspections today. Ask the housekeeping supervisor. |
| It says “No rooms waiting for inspection.” | No room has been marked clean yet. Reload the page later. |
| You tap «Claim», but nothing happens. | Someone was faster. Reload the page. |
| «Open inspection» stays grey. | Claim the room in the list first. |
| At the bottom you only see «Take inspection photo». | Take the photo first. Then «Save inspection» appears. |

## Frequently asked questions

### A colleague claimed a room and went home.

Only this colleague can give it back with «Release». If you cannot reach them, tell the housekeeping supervisor.

### Do I also need a photo if the room fails?

Yes. Every inspection needs a photo. Later it shows what was missing.

### A clean room is missing from the list.

When a room attendant marks a room clean on the phone, it appears right away. If someone set the status to «Clean» on the computer, it only appears when the assignment board is reloaded. Ask the housekeeping supervisor to do this, then reload your page.

### What does «Inspected» mean?

The room has been checked and is ready for the next guest.
