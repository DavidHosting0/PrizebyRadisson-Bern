---
code: ZIM-01
title: Room board, floor plan and rack
subtitle: Here you see at a glance which room is dirty, clean or inspected. With one click you change the status.
topic: zimmer
audience: Reception, Housekeeping, Maintenance
where: Left sidebar › «Rooms»
device: Computer, Phone
version: 2.0
updated: 2026-12-29
keywords: room board, rooms, room status, change status, dirty, clean, inspected, in progress, out of order, floor plan, floor, rack, phone, mobile view, due out, departed, stayover, occupancy, occupancy list, free, occupied, vacant, maintenance, urgent, HK, grid, table
related: GRU-02, ZIM-02, ZIM-04, ZIM-08, SRV-01
---

The room board shows every room as a coloured tile. The colour tells you right away whether a room is dirty, clean or already inspected. You see the same in the floor plan, and on the go on your phone in the rack.

## In short

- The colours mean the same everywhere: red is dirty, orange is clean, green is inspected.
- Click a room to see details and change the status.
- The board updates by itself. You do not need to reload the page.

## The room board

In the left sidebar, click «Rooms» and then «Room board».

```screen
title: The room board, grouped by floor
url: /r/rooms
width: 1240
height: 704
cover: ja
---
<div class="fo-shell">
<aside class="fo-side"><div class="fo-brand"><span class="fo-logo"></span><span class="fo-ghost"><i data-i="DuoSidebar"></i></span></div><div class="fo-list"><div class="fo-area"><span class="fo-tile"><i data-i="DuoStart"></i></span><span class="fo-label">Home</span><i data-i="CaretRight" class="fo-caret"></i></div><div class="fo-area"><span class="fo-tile"><i data-i="DuoChat"></i></span><span class="fo-label">Chat</span></div><div class="fo-area"><span class="fo-tile"><i data-i="AreaIconForecast"></i></span><span class="fo-label">Forecast</span></div><div class="fo-gap"></div><div class="fo-area"><span class="fo-tile"><i data-i="DuoGuests"></i></span><span class="fo-label">Guests</span><i data-i="CaretRight" class="fo-caret"></i></div><div class="fo-area"><span class="fo-tile"><i data-i="DuoArrivalCheck"></i></span><span class="fo-label">Arrival Check</span></div><div class="fo-gap"></div><div class="fo-area"><span class="fo-tile"><i data-i="DuoService"></i></span><span class="fo-label">Service</span><span class=fo-count>2</span><i data-i="CaretRight" class="fo-caret"></i></div><div class="fo-area is-here is-open"><span class="fo-tile"><i data-i="DuoRooms"></i></span><span class="fo-label">Rooms</span><i data-i="CaretRight" class="fo-caret"></i></div><div class="fo-pages"><div class="fo-page on">Room board</div><div class="fo-page">Floor plan</div><div class="fo-page">Keep rooms free</div><div class="fo-page">Room management</div><div class="fo-page">Damage reports</div></div><div class="fo-area"><span class="fo-tile"><i data-i="DuoShift"></i></span><span class="fo-label">Shift</span><i data-i="CaretRight" class="fo-caret"></i></div><div class="fo-gap"></div><div class="fo-area"><span class="fo-tile"><i data-i="DuoGuides"></i></span><span class="fo-label">Guides</span></div></div><div class="fo-foot"><div class="fo-desk"><p>Sun, 13 Dec · Early shift</p><div><span><b>9</b>Arrivals</span><span><b>12</b>Departures</span><span><b>58</b>In house</span></div></div><div class="fo-user"><span class="fo-photo">MK</span><span class="fo-label">Marco Keller<small>Reception</small></span><span class="fo-ghost"><i data-i="DuoSettings"></i></span><span class="fo-ghost"><i data-i="DuoSignOut"></i></span></div></div></aside>
<main class="mn">
<div class="fo-bar"><div class="fo-bar-title"><span class="fo-tile is-here"><i data-i="DuoRooms"></i></span><div style="min-width:0"><b>Rooms</b><small style="overflow:hidden;text-overflow:ellipsis">Live status and housekeeping assignments</small></div></div><span class="fo-tool fo-search" style="width:260px"><i data-i="DuoSearch"></i><span class="fo-label">Search guest, room, or page…</span></span><span class="fo-tool lang2"><span class="flag en"></span>EN<i data-i="CaretRight" class="fo-caret"></i></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoPhone"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
<div style="padding:16px 24px">
<div class="row between" style="align-items:flex-end;margin-bottom:18px">
<div class="row g12" style="align-items:flex-end;padding-right:44px" data-pin="A" data-at="in"><div class="field"><span class="flbl">Search</span><div class="inp sm ph" style="width:120px;white-space:nowrap">Room #</div></div><div class="field"><span class="flbl">Floor</span><div class="inp sm sel" style="width:100px;white-space:nowrap">All</div></div><div class="field"><span class="flbl">Status</span><div class="inp sm sel" style="width:120px;white-space:nowrap">All</div></div><div class="field"><span class="flbl">Group</span><div class="inp sm sel" style="width:130px;white-space:nowrap">By floor</div></div></div>
<div class="seg sm" data-pin="B" data-at="l"><span class="on">Grid</span><span>Table</span></div>
</div>
<div class="sh" style="margin-bottom:18px">Floor 1</div>
<div class="grid4" style="gap:12px;grid-template-columns:repeat(4,minmax(0,1fr))"><div class="tile big t-dirty" data-pin="C" data-at="tl"><div class="row between"><span class="no">101</span><span class="bdg oncolor">Dirty</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">Huber Marc · Checked out</div><div class="row g6" style="min-height:18px"><span class="ra-chip is-free"><i data-i="IconCheckedOut"></i></span><span class="t12" style="opacity:.8">Floor 1</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: Cleaner · Ana Pereira</span></div></div><div class="tile big t-clean"><div class="row between"><span class="no">102</span><span class="bdg oncolor">Clean</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">Weber Tim · Checked out</div><div class="row g6" style="min-height:18px"><span class="ra-chip is-free"><i data-i="IconCheckedOut"></i></span><span class="t12" style="opacity:.8">Floor 1</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: Cleaner · Ana Pereira</span></div></div><div class="tile big t-insp"><div class="row between"><span class="no">103</span><span class="bdg oncolor">Inspected</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">&nbsp;</div><div class="row g6" style="min-height:18px"><span class="t12" style="opacity:.8">Floor 1</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: —</span></div></div><div class="tile big t-dirty t-urgent"><div class="row between"><span class="no">104</span><span class="bdg oncolor">Dirty</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">Keller Anna · Guest still in r…</div><div class="row g6" style="min-height:18px"><span class="ra-chip is-guest"><i data-i="IconDeparture"></i></span><span class="t12" style="opacity:.8">Floor 1</span></div><div class="row between mt8"><span class="t12" style="opacity:.85;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">HK: Cleaner · Luca Moser</span><span class="chip red" style="background:#c45c5c;color:#fff" data-pin="E" data-at="r">Urgent</span></div></div><div class="tile big t-prog"><div class="row between"><span class="no">105</span><span class="bdg" style="font-size:10px">In progress</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">Frei Paula · Stayover</div><div class="row g6" style="min-height:18px"><span class="ra-chip is-restant"><i data-i="IconRestant"></i></span><span class="t12" style="opacity:.8">Floor 1</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: Cleaner · Ana Pereira</span></div></div><div class="tile big t-ooo"><div class="row between"><span class="no">106</span><span class="bdg oncolor">Out of order</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">&nbsp;</div><div class="row g6" style="min-height:18px"><span class="t12" style="opacity:.8">Floor 1</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: —</span></div></div><div class="tile big t-clean"><div class="row between"><span class="no">107</span><span class="bdg oncolor">Clean</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">&nbsp;</div><div class="row g6" style="min-height:18px"><span class="t12" style="opacity:.8">Floor 1</span></div><div class="row between mt8"><span class="t12" style="opacity:.85" data-pin="D" data-at="r">HK: Cleaner · Bruno Costa</span></div></div><div class="tile big t-insp"><div class="row between"><span class="no">108</span><span class="bdg oncolor">Inspected</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">Rossi Luca · Checked in tod…</div><div class="row g6" style="min-height:18px"><span class="ra-chip is-restant"><i data-i="IconRestant"></i></span><span class="t12" style="opacity:.8">Floor 1</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: Cleaner · Bruno Costa</span></div></div></div>
<div class="sh" style="margin:20px 0 14px">Floor 2</div>
<div class="grid4" style="gap:12px;grid-template-columns:repeat(4,minmax(0,1fr))"><div class="tile big t-insp"><div class="row between"><span class="no">201</span><span class="bdg oncolor">Inspected</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">&nbsp;</div><div class="row g6" style="min-height:18px"><span class="t12" style="opacity:.8">Floor 2</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: —</span></div></div><div class="tile big t-dirty"><div class="row between"><span class="no">202</span><span class="bdg oncolor">Dirty</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">Graf Nina · Checked out</div><div class="row g6" style="min-height:18px"><span class="ra-chip is-free"><i data-i="IconCheckedOut"></i></span><span class="t12" style="opacity:.8">Floor 2</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: Cleaner · Olha Koval</span></div></div><div class="tile big t-clean"><div class="row between"><span class="no">203</span><span class="bdg oncolor">Clean</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">Roth Jan · Checked out</div><div class="row g6" style="min-height:18px"><span class="ra-chip is-free"><i data-i="IconCheckedOut"></i></span><span class="t12" style="opacity:.8">Floor 2</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: Cleaner · Olha Koval</span></div></div><div class="tile big t-insp"><div class="row between"><span class="no">204</span><span class="bdg oncolor">Inspected</span></div><div class="t12 m" style="min-height:17px;white-space:nowrap">&nbsp;</div><div class="row g6" style="min-height:18px"><span class="t12" style="opacity:.8">Floor 2</span></div><div class="row between mt8"><span class="t12" style="opacity:.85">HK: —</span></div></div></div>
</div></main></div>
---
A: Searches for a room or filters by floor and status.
B: Switches between tiles and table.
C: One tile per room. A click opens the room.
D: Who cleans the room today.
E: There is an urgent service request for this room.
```

Next to the guest you see what is going on with the room, for example “Checked out” or “Guest still in room”. The colours mean:

| Colour | Status | What it means |
| --- | --- | --- |
| {red} Red | Dirty | The room must be cleaned. |
| {yellow} Yellow | In progress | The room is being cleaned right now. |
| {orange} Orange | Clean | Cleaned, but not inspected yet. |
| {green} Green | Inspected | Checked and ready for the next guest. |
| {purple} Purple | Out of order | The room is not rented out (see ZIM-08). |

## Changing the status of a room

1. **Open the room.** Click the tile. The room window opens on the right. The status is at the top (A).
2. **Choose the status.** Under «Room status», click «Dirty», «Clean» or «Inspected» (B).
3. **Check.** At the bottom you briefly see “Room 302: Clean”. The tile now has the new colour.

```screen
title: The room window for room 302
device: bare
url: /r/rooms
width: 960
height: 632
---
<div style="display:flex;justify-content:center;padding:18px 0">
<div style="width:448px;background:#1A2332;border:1px solid var(--bd);border-radius:12px">
  <div class="row between" style="padding:16px 20px;border-bottom:1px solid var(--bd6)">
    <div><div class="t20 b">Room 302 <span class="t14 mut" style="font-weight:400">· Floor 3</span></div><span class="bdg s-clean mt4" style="display:inline-block" data-pin="A" data-at="r">Clean</span></div>
    <span class="x" style="border:0"><i data-i="IconX"></i></span>
  </div>
  <div class="col g16" style="padding:18px 20px 20px">
    <div class="card" style="padding:14px" data-pin="B" data-at="r">
      <div class="sh">Room status</div>
      <div class="t12 mut mt4">Changes status in PrizeBern and syncs to EMMA.</div>
      <div class="grid3 g8 mt12"><span class="btn out sm">Dirty</span><span class="btn out sm" style="background:rgba(249,115,22,.25);border-color:rgba(251,146,60,.5);color:#ffedd5">Clean</span><span class="btn out sm">Inspected</span></div>
    </div>
    <div><div class="sh"><span data-pin="C" data-at="r">Last cleaning</span></div>
      <div class="card" style="padding:10px 12px;margin-top:12px"><div class="t14 m">Cleaner · Ana Pereira</div><div class="t12 mut">Today, 10:42</div><div class="t12 mut mt4">Marked clean by housekeeper</div></div>
    </div>
    <div class="card" style="padding:14px"><div class="sh"><span data-pin="D" data-at="r">Guest / occupancy</span></div>
      <div class="t11 mut m" style="margin-top:8px;text-transform:uppercase;letter-spacing:.03em">Guest</div><div class="t14">Meier Sara</div><div class="t11 mut m" style="margin-top:8px;text-transform:uppercase;letter-spacing:.03em">Departure</div><div class="t14">2026-12-15</div>
    </div>
    <div class="card" style="padding:14px"><div class="sh"><span data-pin="E" data-at="r">Assigned to</span></div>
      <div class="t14 m" style="margin-top:12px">Cleaner · Ana Pereira</div>
    </div>
  </div>
</div></div>
---
A: The current status. It has the colour of the tile.
B: Changes the status. The current button is coloured.
C: Who last marked the room clean, and when.
D: The guest who is staying in the room now.
E: Who cleans the room today.
```

> **Important:** The new status is valid for everyone right away and also goes to EMMA. If you set a room to «Dirty», it drops out of the inspection list (see ZIM-04).

## The rack on the phone

For housekeeping there is the rack: all rooms as small tiles, made for the phone.

1. **Open the phone view.** Open PrizeBern on your phone and tap «Mobile view» at the top. The phone remembers this view.
2. **Open the rack.** Tap «Rack» at the bottom. At the top, the legend counts the rooms per status (A).
3. **Tap a room.** Tap a tile (C). The room opens at the bottom.
4. **Take action.** Change the status (D) or report damage or a lost item (E).

```screen
title: The rack with room 104 open
device: phone
url: /s/m/rack
height: 760
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-tool"><i data-i="IconMenu"></i></span><div class="fo-top-user" style="font-size:18px;padding-left:4px">Rack</div><span class="fo-tool"><i data-i="DuoSearch"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div style="padding:8px 16px">
    <div class="row wrap g8"><span class="rk-chip"><i style="background:#dc2626"></i>Dirty <b>14</b></span><span class="rk-chip"><i style="background:#f97316"></i>Clean <b>9</b></span><span class="rk-chip"><i style="background:#059669"></i>Inspected <b>31</b></span><span class="rk-chip" data-pin="A" data-at="r"><i style="background:#7c3aed"></i>Out of order <b>1</b></span></div>
    <div class="row g8" style="margin-top:8px"><span class="t12 mut">Today:</span><span class="rk-chip"><span class="rk-tag">Due out</span> <b>6</b></span><span class="rk-chip"><span class="rk-tag">Departed</span> <b>11</b></span><span class="rk-chip"><span class="rk-tag is-dark">Stayover</span> <b>4</b></span></div>
    <div class="row between" style="border-bottom:1px solid var(--bd);padding:14px 0 8px;margin-bottom:12px"><span class="b">Floor 1</span><span class="t12 mut" data-pin="B" data-at="l">12 rooms · 3 dirty · 4 departures</span></div>
    <div class="grid5" style="gap:8px;grid-template-columns:repeat(5,minmax(0,1fr))"><div class="tile t-insp rk-tile"><span class="no">101</span><span class="rk-tag">Departed</span></div><div class="tile t-clean rk-tile"><span class="no">102</span><span class="rk-tag">Departed</span></div><div class="tile t-insp rk-tile"><span class="no">103</span><span class="rk-tag">Due out</span></div><div class="tile t-dirty rk-tile" data-pin="C" data-at="b" style="outline:2px solid #fff;outline-offset:2px"><span class="no">104</span><span class="rk-tag">Departed</span></div><div class="tile t-dirty rk-tile"><span class="no">105</span><span class="rk-tag is-dark">Stayover</span></div></div>
  </div>
  <div class="overlay sheet-o" style="background:rgba(0,0,0,.45)">
    <div class="modal sheet" style="padding:8px 16px 20px;border-radius:20px 20px 0 0">
      <div style="width:36px;height:4px;border-radius:9px;background:var(--bd);margin:0 auto 12px"></div>
      <div class="row between top"><div><div class="t20 b">Room 104 <span class="t14 mut" style="font-weight:400">· Floor 1</span></div><span class="bdg s-dirty mt4" style="display:inline-block">Dirty</span><div class="row g6 mt8 t12"><span class="rk-tag">Departed</span>Checked out</div></div><span class="x" style="border:0;border-radius:50%;background:var(--hv)"><i data-i="IconX"></i></span></div>
      <div class="card mt12" style="padding:12px"><div class="sh"><span data-pin="D" data-at="r">Room status</span></div><div class="grid3 g8 mt12"><span class="btn out sm" style="background:rgba(239,68,68,.25);border-color:rgba(248,113,113,.5);color:#fee2e2">Dirty</span><span class="btn out sm">Clean</span><span class="btn out sm">Inspected</span></div></div>
      <div class="col g8 mt12" style="padding-right:42px" data-pin="E" data-at="in"><span class="btn out full" style="justify-content:flex-start;gap:12px;min-height:50px"><i style="display:inline-flex;color:#f3a3a3"><i data-i="DuoWrench"></i></i><span class="grow" style="text-align:left">Report damage</span><i data-i="CaretRight"></i></span><span class="btn out full" style="justify-content:flex-start;gap:12px;min-height:50px"><i style="display:inline-flex;color:#7dd3fc"><i data-i="DuoLost"></i></i><span class="grow" style="text-align:left">Report lost & found</span><i data-i="CaretRight"></i></span></div>
    </div>
  </div>
</div>
---
A: How many rooms have which status.
B: Rooms per floor, how many are dirty and how many guests leave today.
C: The room you tapped has a white frame.
D: Changes the status, like on the computer.
E: Reports damage or a lost item.
```

The small label on the tile says what happens with the guest today:

- «Due out»: The guest leaves today and is still here.
- «Departed»: The guest has left. The room can be cleaned.
- «Stayover»: The guest stays.

To go back to the normal view, choose «Desktop» in the menu at the top left.

## The floor plan

In the floor plan, the rooms are placed the way they are in the building. In the left sidebar, click «Rooms» and then «Floor plan».

- **Choose a floor.** At the top, choose «All floors» or a single floor.
- **Read.** Each room shows its number, its status and the guest's last name. The colours are the same as on the room board.
- **Find your way.** “Elevator”, “Glass” and “Staff” are marked. The corridors have names like “Corridor 2.1”.
- **Open.** A click on a room opens the room window.

The floor plan reloads every 15 seconds. For housekeeping, the room window also has the button «Inspect room» (see ZIM-04).

## Occupancy for maintenance

Maintenance has two pages about the rooms on the phone. On «Rooms» you see right away whether a guest is checked in.

```screen
title: The «Rooms» page for maintenance
device: phone
url: /t/rooms
height: 496
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">MW</span><div>Marco Wyss<small>Technician</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div style="padding:14px 16px">
    <div class="t20 b">Rooms</div>
    <div class="t14 mut m" style="padding:14px 0 16px"><span data-pin="A" data-at="r">Download occupancy list</span></div>
    <div class="row g8"><span class="chip" style="background:#22c55e;color:#fff;text-transform:none;letter-spacing:0;font-size:13px;padding:5px 11px">Free · 23</span><span class="chip" style="background:#ef4444;color:#fff;text-transform:none;letter-spacing:0;font-size:13px;padding:5px 11px">Occupied · 24</span></div>
    <div class="t12 mut b" style="margin:16px 0 10px">FLOOR 1</div>
    <div class="grid3" style="gap:8px"><div class="tile" style="min-height:52px;align-items:center;justify-content:center;gap:1px;background:#22c55e"><span class="no" style="font-size:16px">101</span><span style="font-size:10px;font-weight:600;text-transform:uppercase">Free</span></div><div class="tile" style="min-height:52px;align-items:center;justify-content:center;gap:1px;background:#ef4444"><span class="no" style="font-size:16px">102</span><span style="font-size:10px;font-weight:600;text-transform:uppercase">Occupied</span></div><div class="tile" style="min-height:52px;align-items:center;justify-content:center;gap:1px;background:#22c55e" data-pin="B" data-at="tr"><span class="no" style="font-size:16px">103</span><span style="font-size:10px;font-weight:600;text-transform:uppercase">Free</span></div><div class="tile" style="min-height:52px;align-items:center;justify-content:center;gap:1px;background:#22c55e"><span class="no" style="font-size:16px">104</span><span style="font-size:10px;font-weight:600;text-transform:uppercase">Free</span></div><div class="tile" style="min-height:52px;align-items:center;justify-content:center;gap:1px;background:#ef4444" data-pin="C" data-at="b"><span class="no" style="font-size:16px">105</span><span style="font-size:10px;font-weight:600;text-transform:uppercase">Occupied</span></div><div class="tile" style="min-height:52px;align-items:center;justify-content:center;gap:1px;background:#22c55e"><span class="no" style="font-size:16px">106</span><span style="font-size:10px;font-weight:600;text-transform:uppercase">Free</span></div></div>
  </div>
  <div class="fo-tabs"><div class="fo-tab"><i data-i="DuoWrench"></i>Maintenance</div><div class="fo-tab on"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab"><i data-i="DuoRack"></i>Rack</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: Downloads a list of all rooms.
B: No guest is checked in. You can go into the room.
C: A guest is checked in. Knock or ask reception.
```

«Rack» also shows whether the room is dirty or clean, and the name of the guest. If it says «Vacant», nobody is checked in.

> **Note:** Both pages only show who is checked in now, not later bookings. «OOO» means: the room is out of order.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| A room is missing from the board. | Set «Floor» and «Status» to «All» and clear the search field. |
| The buttons under «Room status» are missing. | The room is out of order. See the guide ZIM-08. |
| After the click, an error message appears at the bottom. | Reload the page and try again. |
| The colour does not match EMMA. | Reload the page. If it is still wrong, tell the admin. |
| The floor plan shows «Unplaced». | These rooms do not have a place in the plan yet. Tell the admin. |

## Frequently asked questions

### What does «Inspected» mean?

The room has been checked and is ready for the next guest.

### What does “HK: —” on the tile mean?

Nobody is assigned to clean the room today. The housekeeping supervisor hands out the rooms (see ZIM-02).

### Should I set a room to «Inspected» myself?

Only if you are sure it has been checked. Usually this happens through the inspection with a photo on the phone (see ZIM-04).
