---
code: GRU-02
title: Room status and occupancy
subtitle: What the room colours mean and how you can see if a guest lives in the room, arrives or leaves. For everyone to look up.
topic: grundlagen
audience: all staff
where: «Room board», «Floor plan», Rack, «Board», Phone
device: Computer, Phone
version: 1.0
updated: 2026-12-21
keywords: room status, status, colour, colours, color, dirty, in progress, clean, inspected, out of order, OOO, occupancy, free, occupied, arrival, arrival today, checked in today, departure, departure today, checked out, guest still in room, restant, thorough restant, thorough, stayover, house today, inspect, Free, Occupied, EMMA
related: ZIM-01, ZIM-02, ZIM-03, ZIM-04, ZIM-08
---

Every room in PrizeBern has a status. Its colour shows everyone in the hotel if the room must be cleaned, if it has been checked and if reception can give it to a guest. Each room also shows if a guest is living in it right now, and if the guest arrives, stays or leaves today.

## In short

- Red means dirty, orange means clean, green means checked. The colours are the same everywhere in PrizeBern.
- A room turns red after the departure, orange after cleaning and green after the check.
- Small icons next to the room show if the guest arrives, stays or leaves today.

## The five statuses

Each room has exactly one of these statuses:

| Status | What it means |
| --- | --- |
| {red} Dirty | The room must be cleaned, for example after a departure. |
| {yellow} In progress | Cleaning has started but is not finished yet. |
| {orange} Clean | Cleaned. The room is waiting for the check. |
| {green} Inspected | Checked and ready for the next guest. |
| {purple} Out of order | The room is not given to guests, for example because of damage. |

## How to read a room tile

On the room board, each room is a tile. It shows the status, the guest and the occupancy.

```screen
title: Six rooms on the room board, with status, guest and icons
device: bare
url: /r/rooms
width: 820
height: 362
cover: yes
---
<div style="padding:16px 26px 20px">
  <div class="sh" style="margin-bottom:14px">Floor 2</div>
  <div class="grid3" style="gap:14px">
    <div class="tile big t-dirty"><div class="row between"><span class="no">201</span><span class="bdg oncolor" data-pin="A" data-at="l">Dirty</span></div><div><span class="gn" style="display:inline-block;font-size:12px;font-weight:500" data-pin="B" data-at="r">Steiner Paul · Checked out</span></div><div class="row" style="margin:6px 0 8px"><span data-pin="C" data-at="r" style="display:inline-flex;width:20px;height:20px;border-radius:6px;align-items:center;justify-content:center;background:rgba(110,231,183,.95);color:#022c22"><svg viewBox="0 0 24 24" width="13" height="13" fill="none"><path d="M6 12.5l4 4 8-9" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div><div class="t12" style="opacity:.8">Floor 2</div></div>
    <div class="tile big t-dirty"><div class="row between"><span class="no">202</span><span class="bdg oncolor">Dirty</span></div><div class="gn" style="font-size:12px;font-weight:500">Weber Lina · Guest still in room</div><div class="row"><span style="display:inline-flex;width:20px;height:20px;border-radius:6px;align-items:center;justify-content:center;background:#fcd34d;color:#451a03"><svg viewBox="0 0 24 24" width="13" height="13" fill="none"><rect x="3" y="5" width="9" height="15" rx="1.5" stroke="currentColor" stroke-width="2.25"/><path d="M14 12.5h6M18 12.5l2.5-2.5M18 12.5l2.5 2.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div><div class="t12" style="opacity:.8">Floor 2</div></div>
    <div class="tile big t-prog"><div class="row between"><span class="no">203</span><span class="bdg l s-prog" style="font-size:11px">In progress</span></div><div class="gn" style="font-size:12px;font-weight:500;color:#334155">Rossi Marco</div><div class="row"><span style="display:inline-flex;width:20px;height:20px;border-radius:6px;align-items:center;justify-content:center;background:#e0f2fe;color:#075985"><svg viewBox="0 0 24 24" width="13" height="13" fill="none"><path d="M4 16h16v3H4z" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M4 16V13a2.5 2.5 0 012.5-2.5H9a2.5 2.5 0 012.5 2.5v3" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M14 10.5h6v5.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/></svg></span></div><div class="t12" style="color:#475569">Floor 2</div></div>
    <div class="tile big t-clean"><div class="row between"><span class="no">204</span><span class="bdg oncolor">Clean</span></div><div class="gn" style="font-size:12px;font-weight:500">Meier Sara</div><div class="row"><span style="display:inline-flex;width:20px;height:20px;border-radius:6px;align-items:center;justify-content:center;background:rgba(165,180,252,.9);color:#1e1b4b"><svg viewBox="0 0 24 24" width="13" height="13" fill="none"><rect x="12" y="5" width="9" height="15" rx="1.5" stroke="currentColor" stroke-width="2.25"/><path d="M4 12.5h6M10 12.5l-2.5-2.5M10 12.5l-2.5 2.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div><div class="t12" style="opacity:.8">Floor 2</div></div>
    <div class="tile big t-insp"><div class="row between"><span class="no">205</span><span class="bdg oncolor">Inspected</span></div><div style="height:16px;width:90px" data-pin="D" data-at="r"></div><div style="height:20px"></div><div class="t12" style="opacity:.8">Floor 2</div></div>
    <div class="tile big t-ooo"><div class="row between"><span class="no">206</span><span class="bdg oncolor">Out of order</span></div><div style="height:16px"></div><div style="height:20px"></div><div class="t12" style="opacity:.8">Floor 2</div></div>
  </div>
</div>
---
A: The status of the room. The tile has its colour.
B: The guest in the room. On a departure day it also says if the guest has already left.
C: The occupancy icon, here: checked out.
D: No name, no icon: the room is free.
```

## How a room changes its status

1. **Departure.** After check-out, the room is {red} «Dirty».
2. **Assign.** The housekeeping supervisor gives it to a room attendant (see ZIM-02).
3. **Clean.** The room attendant marks it finished on the phone. It becomes {orange} «Clean» (see ZIM-03).
4. **Check.** Someone checks it with a photo. If it passes, it becomes {green} «Inspected» (see ZIM-04).
5. **Give to a guest.** Reception gives the room to the next guest.

If a room does not pass the check, it stays {orange} «Clean». On the computer and in the rack, you can also change the status by hand (see ZIM-01). Every change counts for everyone right away and also goes to EMMA.

## Occupancy: who lives in the room?

On the room board and on the floor plan, the guest's name is under the room number. Next to it, a small icon shows if the guest arrives, stays or leaves today. This is how the «In house» page explains the icons:

```screen
title: The occupancy icons
device: bare
url: /r/in-house
width: 820
height: 100
---
<div class="row" style="gap:30px;padding:50px 28px 20px;font-size:13px;color:#cbd5e1;flex-wrap:nowrap">
  <span class="row g8"><span data-pin="A" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#e0e7ff;color:#3730a3"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><rect x="12" y="5" width="9" height="15" rx="1.5" stroke="currentColor" stroke-width="2.25"/><path d="M4 12.5h6M10 12.5l-2.5-2.5M10 12.5l-2.5 2.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Arrival today</span>
  <span class="row g8"><span data-pin="B" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#e0f2fe;color:#075985"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><path d="M4 16h16v3H4z" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M4 16V13a2.5 2.5 0 012.5-2.5H9a2.5 2.5 0 012.5 2.5v3" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M14 10.5h6v5.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/></svg></span>Stayover</span>
  <span class="row g8"><span data-pin="C" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#fef3c7;color:#78350f"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><path d="M4 16h16v3H4z" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M4 16V13a2.5 2.5 0 012.5-2.5H9a2.5 2.5 0 012.5 2.5v3" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round"/><path d="M14 10.5h6v5.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/></svg></span>Thorough restant</span>
  <span class="row g8"><span data-pin="D" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#fef3c7;color:#78350f"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><rect x="3" y="5" width="9" height="15" rx="1.5" stroke="currentColor" stroke-width="2.25"/><path d="M14 12.5h6M18 12.5l2.5-2.5M18 12.5l2.5 2.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Departure today</span>
  <span class="row g8"><span data-pin="E" data-at="t" style="display:inline-flex;width:24px;height:24px;border-radius:6px;align-items:center;justify-content:center;background:#d1fae5;color:#065f46"><svg viewBox="0 0 24 24" width="15" height="15" fill="none"><path d="M6 12.5l4 4 8-9" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Checked out</span>
</div>
---
A: The guest arrived today.
B: The guest stays (a restant). The guest neither arrives nor leaves today.
C: The guest stays and has been here for at least 5 nights. The cleaning is more thorough.
D: The guest leaves today but has not checked out yet.
E: The guest left today. The room can be cleaned.
```

On the tiles, the icons have stronger colours, but the shape is the same. What is under the room number means:

| Under the number you see … | Meaning |
| --- | --- |
| nothing | The room is free. The room window says “No active guest in this room.” |
| the guest's name | The guest lives in the room. |
| “… · Checked out” | The guest leaves today and has already left. |
| “… · Guest still in room” | The guest leaves today but is still there. Knock first. |

## Where you see status and occupancy

| Where | What you see there |
| --- | --- |
| «Room board» and «Floor plan» | All rooms as coloured tiles with guest and icon. |
| «Rack» on the phone | All rooms as small tiles, with the number per status at the top. |
| «Board» in housekeeping | The rooms that are cleaned today, with their own card colours. |
| «My rooms» on the phone | Status and labels like «Departure today» for cleaning. |
| «House today» box on the left in housekeeping | How many rooms are dirty, «In progress» or waiting to «Inspect». |
| Maintenance «Rooms» page | Only «Free», «Occupied» or «OOO». |

The guides ZIM-01, ZIM-02 and ZIM-03 explain how to work there.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| The colour does not match EMMA. | Reload the page. If it still does not match, tell the admin. |
| A room stays orange even though it was checked. | It probably did not pass the check. Ask the housekeeping supervisor (see ZIM-04). |
| The buttons to change the status are missing. | The room is out of order (see ZIM-08). |
| A room is «In progress», but nobody is cleaning it. | Tell the housekeeping supervisor. They set the right status in the room window. |
| A guest who has checked in is missing on the room. | Reload the page. If the guest is still missing, ask reception if the guest is checked in in EMMA. |

## Frequently asked questions

### What does «Inspected» mean?

It means the room has been checked and is ready for the next guest.

### Can I set «In progress» myself?

No. PrizeBern sets this status by itself, for example when cleaning has started in EMMA. By hand you can only set «Dirty», «Clean» and «Inspected».

### Why does it say «Departure today» when the guest has already left?

The icon stays all day, so that housekeeping sees all departures until the check. The tick and the words «Checked out» show if the guest has already left.

### Does the status also change in EMMA?

Yes. If you change the status in PrizeBern, it goes to EMMA. If someone changes the status in EMMA, PrizeBern shows it shortly after.
