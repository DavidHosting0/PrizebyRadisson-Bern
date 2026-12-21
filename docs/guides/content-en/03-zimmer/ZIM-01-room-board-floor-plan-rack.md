---
code: ZIM-01
title: Room board, floor plan and rack
subtitle: Here you see at a glance which room is dirty, clean or inspected. With one click you change the status.
topic: zimmer
audience: Reception, Housekeeping, Maintenance
where: Left sidebar › «Rooms»
device: Computer, Phone
version: 1.0
updated: 2026-12-21
keywords: room board, rooms, room status, change status, dirty, clean, inspected, in progress, out of order, floor plan, floor, rack, phone, mobile view, occupancy, free, occupied, maintenance, Rooms, Occupancy, urgent, HK, grid, table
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
height: 640
cover: ja
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Guests</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra on"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Chat</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Shift</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sun, Dec 13 · Morning shift</div><div class="desk-c"><div><b>9</b><span>Arrivals</span></div><div><b>12</b><span>Departures</span></div><div><b>58</b><span>In house</span></div></div></div>
    <div class="pa-t">Rooms</div><div class="pa-s">Status, floor plan and damage</div>
    <div class="pl"><div class="pi on">Room board</div><div class="pi">Floor plan</div><div class="pi">Room management</div><div class="pi">Damage reports</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Rooms</div><div class="hd-s">Live status and housekeeper assignments</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">EN</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd" style="padding:20px 24px">
      <div class="row between" style="align-items:flex-end;margin-bottom:20px">
        <div class="row g12" style="align-items:flex-end;padding-right:44px" data-pin="A" data-at="in">
          <div class="field"><span class="flbl">Search</span><div class="inp sm ph" style="width:120px">Room #</div></div>
          <div class="field"><span class="flbl">Floor</span><div class="inp sm sel" style="width:100px">All</div></div>
          <div class="field"><span class="flbl">Status</span><div class="inp sm sel" style="width:120px">All</div></div>
          <div class="field"><span class="flbl">Group</span><div class="inp sm sel" style="width:130px">By floor</div></div>
        </div>
        <div class="seg sm" data-pin="B" data-at="l"><span class="on">Grid</span><span>Table</span></div>
      </div>
      <div class="sh" style="margin-bottom:12px">Floor 1</div>
      <div class="grid4" style="gap:12px">
        <div class="tile big t-dirty" data-pin="C" data-at="tl"><div class="row between"><span class="no">101</span><span class="bdg oncolor">Dirty</span></div><div class="gn" style="font-weight:500">Huber Marc · Checked out</div><div class="t12" style="opacity:.8">Floor 1</div><div class="t12 mt8" style="opacity:.85">HK: Cleaner · Ana Pereira</div></div>
        <div class="tile big t-clean"><div class="row between"><span class="no">102</span><span class="bdg oncolor">Clean</span></div><div class="gn" style="font-weight:500">Checked in today</div><div class="t12" style="opacity:.8">Floor 1</div><div class="t12 mt8" style="opacity:.85">HK: —</div></div>
        <div class="tile big t-insp"><div class="row between"><span class="no">103</span><span class="bdg oncolor">Inspected</span></div><div class="gn" style="font-weight:500">&nbsp;</div><div class="t12" style="opacity:.8">Floor 1</div><div class="t12 mt8" style="opacity:.85">HK: —</div></div>
        <div class="tile big t-dirty t-urgent"><div class="row between"><span class="no">104</span><span class="bdg oncolor">Dirty</span></div><div class="gn" style="font-weight:500">Keller Anna</div><div class="t12" style="opacity:.8">Floor 1</div><div class="row g8 mt8"><span class="t12" style="opacity:.85">HK: Cleaner · Luca Moser</span><span class="chip red" style="background:#c45c5c;color:#fff" data-pin="E" data-at="r">Urgent</span></div></div>
      </div>
      <div class="grid4" style="gap:12px;margin-top:12px">
        <div class="tile big t-prog"><div class="row between"><span class="no">105</span><span class="bdg" style="font-size:10px">In progress</span></div><div class="gn" style="font-weight:500">Restant</div><div class="t12" style="opacity:.8">Floor 1</div><div class="t12 mt8" style="opacity:.85">HK: Cleaner · Ana Pereira</div></div>
        <div class="tile big t-ooo"><div class="row between"><span class="no">106</span><span class="bdg oncolor">Out of order</span></div><div class="gn">&nbsp;</div><div class="t12" style="opacity:.8">Floor 1</div><div class="t12 mt8" style="opacity:.85">HK: —</div></div>
        <div class="tile big t-clean"><div class="row between"><span class="no">107</span><span class="bdg oncolor">Clean</span></div><div class="gn">&nbsp;</div><div class="t12" style="opacity:.8">Floor 1</div><div class="t12 mt8" style="opacity:.85" data-pin="D" data-at="r">HK: Cleaner · Bruno Costa</div></div>
      </div>
    </div>
  </main>
</div>
---
A: Searches for a room or filters by floor and status.
B: Switches between tiles and table.
C: One tile per room. A click opens the room.
D: Who cleans the room today.
E: There is an urgent service request for this room.
```

Under the guest you see what is going on with the room, for example “Checked out” or “Checked in today”. The colours mean:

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
width: 760
height: 600
---
<div style="height:600px;display:flex;justify-content:center;padding:16px 0">
<div style="width:448px;background:#1A2332;border:1px solid var(--bd);border-radius:12px;overflow:hidden">
  <div class="row between" style="padding:16px 20px;border-bottom:1px solid var(--bd6)">
    <div><div class="t20 b">Room 302 <span class="t14 mut" style="font-weight:400">· Floor 3</span></div><span class="bdg s-clean mt4" style="display:inline-block" data-pin="A" data-at="r">Clean</span></div>
    <span class="x" style="border:0"><i data-i="x"></i></span>
  </div>
  <div class="col g16" style="padding:20px">
    <div class="card" style="padding:14px">
      <div class="sh">Room status</div>
      <div class="t12 mut mt4">Changes status in PrizeBern and syncs to EMMA.</div>
      <div style="padding-right:40px" data-pin="B" data-at="in"><div class="grid3 g8 mt12"><span class="btn out sm">Dirty</span><span class="btn sm" style="background:#ea580c;opacity:.9">Clean</span><span class="btn out sm">Inspected</span></div></div>
    </div>
    <div>
      <div class="sh" style="display:inline-block" data-pin="C" data-at="r">Last cleaning</div>
      <div class="card" style="padding:10px 12px;margin-top:14px"><div class="t14 m">Cleaner · Ana Pereira</div><div class="t12 mut">Today, 10:42</div><div class="t12 mut mt4">Marked clean by housekeeper</div></div>
    </div>
    <div class="card" style="padding:14px">
      <div class="sh" style="display:inline-block" data-pin="D" data-at="r">Guest / occupancy</div>
      <div class="row between" style="margin-top:14px"><span class="t12 mut">Guest</span><span class="t14 m">Meier Sara</span></div>
      <div class="row between mt4"><span class="t12 mut">Departure</span><span class="t14">2026-12-15</span></div>
    </div>
    <div class="card" style="padding:14px">
      <div class="sh" style="display:inline-block" data-pin="E" data-at="r">Assigned to</div>
      <div class="t14 m" style="margin-top:14px">Cleaner · Ana Pereira</div>
    </div>
  </div>
</div>
</div>
---
A: The current status. It has the colour of the tile.
B: Changes the status. The current button is greyed out.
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
  <div class="ph-hd"><div><div class="ph-logo">prize<small>BY RADISSON</small></div><div class="ph-user">Supervisor · Sara Kunz</div></div><div class="row g8"><span class="btn out mut sm" style="font-size:11px">Desktop view</span></div></div>
  <div class="ph-bd" style="gap:10px">
    <div><div class="t20 b">Rack</div><div class="t12 mut mt4">All rooms by floor. Tap a room for actions.</div></div>
    <div class="row g4" style="flex-wrap:wrap;padding-right:40px" data-pin="A" data-at="in">
      <span class="chip" style="background:rgba(255,255,255,.04);border:1px solid var(--bd);color:#cbd5e1;text-transform:none;letter-spacing:0"><span style="width:9px;height:9px;border-radius:3px;background:#dc2626;display:inline-block"></span>Dirty <b style="color:#fff">14</b></span>
      <span class="chip" style="background:rgba(255,255,255,.04);border:1px solid var(--bd);color:#cbd5e1;text-transform:none;letter-spacing:0"><span style="width:9px;height:9px;border-radius:3px;background:#f97316;display:inline-block"></span>Clean <b style="color:#fff">9</b></span>
      <span class="chip" style="background:rgba(255,255,255,.04);border:1px solid var(--bd);color:#cbd5e1;text-transform:none;letter-spacing:0"><span style="width:9px;height:9px;border-radius:3px;background:#059669;display:inline-block"></span>Inspected <b style="color:#fff">31</b></span>
    </div>
    <div class="row between" style="border-bottom:1px solid var(--bd);padding-bottom:6px;margin-top:4px"><span class="b">Floor 1</span><span class="t12 mut" data-pin="B" data-at="l">12 rooms · 3 dirty</span></div>
    <div class="grid5" style="gap:8px">
      <div class="tile t-dirty" style="min-height:44px;align-items:center;justify-content:center"><span class="no">101</span></div>
      <div class="tile t-clean" style="min-height:44px;align-items:center;justify-content:center"><span class="no">102</span></div>
      <div class="tile t-insp" style="min-height:44px;align-items:center;justify-content:center"><span class="no">103</span></div>
      <div class="tile t-dirty" style="min-height:44px;align-items:center;justify-content:center;outline:2px solid #fff;outline-offset:2px" data-pin="C" data-at="b"><span class="no">104</span></div>
      <div class="tile t-insp" style="min-height:44px;align-items:center;justify-content:center"><span class="no">105</span></div>
    </div>
  </div>
  <div class="overlay sheet-o" style="background:rgba(0,0,0,.45)">
    <div class="modal sheet" style="padding:8px 16px 20px">
      <div style="width:36px;height:4px;border-radius:9px;background:var(--bd);margin:0 auto 10px"></div>
      <div class="row between top"><div><div class="t20 b">Room 104 <span class="t14 mut" style="font-weight:400">· Floor 1</span></div><span class="bdg s-dirty mt4" style="display:inline-block">Dirty</span></div><span class="x" style="border:0"><i data-i="x"></i></span></div>
      <div class="card mt12" style="padding:12px">
        <div class="sh">Room status</div>
        <div style="padding-right:40px" data-pin="D" data-at="in"><div class="grid3 g8 mt8"><span class="btn sm" style="background:#b91c1c;opacity:.9">Dirty</span><span class="btn out sm">Clean</span><span class="btn out sm">Inspected</span></div></div>
      </div>
      <div class="col g8 mt12" style="padding-right:40px" data-pin="E" data-at="in">
        <span class="btn out full" style="justify-content:flex-start">Report damage</span>
        <span class="btn out full" style="justify-content:flex-start">Report lost &amp; found</span>
      </div>
    </div>
  </div>
</div>
---
A: How many rooms have which status.
B: Rooms per floor and how many of them are dirty.
C: The room you tapped has a white frame.
D: Changes the status, like on the computer.
E: Reports damage or a lost item.
```

«Desktop view» takes you back to the normal view.

## The floor plan

In the floor plan, the rooms are placed the way they are in the building. In the left sidebar, click «Rooms» and then «Floor plan».

- **Choose a floor.** At the top, choose «All floors» or a single floor.
- **Read.** Each room shows its number, its status and the guest's last name. The colours are the same as on the room board.
- **Find your way.** “Elevator”, “Glass” and “Staff” are marked. The corridors have names like “Corridor 2.1”.
- **Open.** A click on a room opens the room window.

The floor plan reloads every 15 seconds. For housekeeping, the room window also has the button «Inspect room» (see ZIM-04).

## Occupancy for maintenance

Under «Rooms», maintenance only sees whether a room is free. The page is called «Rooms» and is always in English.

| Colour | Means |
| --- | --- |
| {green} Green «Free» | No guest is checked in. You can go into the room. |
| {red} Red «Occupied» | A guest is checked in. Knock or ask reception. |
| {grey} Grey «OOO» | The room is out of order. |

The colour only shows who is checked in now, not later bookings. With «Download occupancy list» you download a list of all rooms that you can open in your browser. Reload the page when you need the latest information.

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
