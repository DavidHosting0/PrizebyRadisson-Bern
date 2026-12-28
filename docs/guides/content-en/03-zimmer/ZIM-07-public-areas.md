---
code: ZIM-07
title: Public areas
subtitle: Corridors, glass surfaces, lifts and staff rooms are cleaned on a fixed schedule. Every day, the areas that are due go into the room assignment by themselves.
topic: zimmer
audience: Housekeeping supervisors, Room attendants
where: Left sidebar › «Standards» › «Public areas» · Phone › «Rooms»
device: Computer, Phone
version: 1.0
updated: 2026-12-29
keywords: public areas, public cleaning, public, corridor, hallway, glass, lift, elevator, staff room, staff, custom, schedule, interval, Every day, Every 2 days, Every 3 days, Every week, due, due today, Sync from floor plans, floor plan, Add public area, Deactivate, Activate, Delete, inactive, mark done, Done, Completed, Reassign, room assignment, Board
related: ZIM-02, ZIM-03, ADM-03
---

Besides the rooms, the hotel has places that must be cleaned regularly: corridors, glass surfaces, lifts and staff rooms. In PrizeBern they are called public areas. Each area has a schedule. When it is due, it appears in the room assignment and on the phone of the room attendant who gets it.

## In short

- Housekeeping supervisors set up the areas once and decide how often they are due.
- Every morning you hand out the due areas together with the rooms.
- After cleaning, the room attendant taps «Mark done». Then the schedule starts again.

## Before you start

The «Public areas» page is only available in English. Its buttons are called «Add» and «Delete», for example. On the room attendants' phones, the app shows the language each person has chosen.

## When an area is due

Each area has a schedule: «Every day», «Every 2 days», «Every 3 days» or «Every week». An area is due if it has never been marked done, or if that many days have passed since it was last marked done.

> **Example:** Corridor 3.1 is due every 2 days. If it is done on Monday, it is due again on Wednesday. If nobody cleans it on Wednesday, it is in the list again on Thursday.

Each area also shows its type: corridor, glass (glass surface), elevator (lift), staff (staff room) or custom (any other area).

## Setting up areas and their schedule

1. **Open the page.** On the computer, click «Standards» at the bottom of the left sidebar, then «Public areas».
2. **Get the areas from the floor plan.** Click «Sync from floor plans» (A). Every corridor, glass surface, lift and staff room in the floor plan becomes an area.
3. **Add your own area.** Under «Add public area», enter the name, type, floor and schedule, then click «Add» (B).
4. **Change the schedule.** Choose a different schedule next to the area (C). It applies right away.

```screen
title: The public areas page with three areas
url: /s/public-areas
width: 1240
height: 580
cover: ja
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconBoard"></i>Board</div>
    <div class="ra"><i data-i="AreaIconCleaning"></i>Cleaning</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Team</div>
    <div class="rail-foot"><div class="ra on"><i data-i="AreaIconSetup"></i>Standards</div></div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sun, Dec 13 · House today</div><div class="desk-c"><div><b>14</b><span>Dirty</span></div><div><b>2</b><span>In progress</span></div><div class="warn"><b>5</b><span>Inspect</span></div></div><div class="bar"><i style="width:58%"></i></div><div class="desk-cap">31 of 53 rooms done</div></div>
    <div class="pa-t">Standards</div><div class="pa-s">Checklists and cleaning intervals</div>
    <div class="pl"><div class="pi">Room task lists</div><div class="pi on">Public areas</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Public areas</div><div class="hd-s" style="max-width:560px">Set how often corridors, glass, elevators, and staff areas must be cleaned. Due items are included in today's room assignment.</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">EN</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd col" style="gap:16px;max-width:820px;width:100%;margin:0 auto;padding:22px 24px">
      <div class="row g12"><span class="btn out" data-pin="A" data-at="r">Sync from floor plans</span></div>
      <div class="card" style="padding:18px 20px">
        <div class="b white t14">Add public area</div>
        <div class="row g8 mt12" style="padding-right:50px" data-pin="B" data-at="in">
          <div class="inp ph grow" style="min-height:44px">Name</div>
          <div class="inp sel" style="min-height:44px;width:120px">corridor</div>
          <div class="inp ph" style="min-height:44px;width:80px">Floor</div>
          <div class="inp sel" style="min-height:44px;width:130px">Every day</div>
          <span class="btn off" style="min-height:44px">Add</span>
        </div>
      </div>
      <div class="card row g12" style="padding:12px 16px"><div class="grow"><div class="b white">Corridor 3.1</div><div class="t12 mut">corridor · Floor 3 · <span data-pin="D" data-at="r" style="display:inline-block;padding-right:6px">due today</span></div></div><div class="inp sel" style="min-height:40px;width:140px" data-pin="C" data-at="l">Every 2 days</div><span class="btn ghost sm">Deactivate</span><span class="btn ghost sm">Delete</span></div>
      <div class="card row g12" style="padding:12px 16px"><div class="grow"><div class="b white">Lift East</div><div class="t12 mut">elevator · due today</div></div><div class="inp sel" style="min-height:40px;width:140px">Every day</div><span class="btn ghost sm">Deactivate</span><span class="btn ghost sm">Delete</span></div>
      <div class="card row g12" style="padding:12px 16px"><div class="grow"><div class="b white">Staff room</div><div class="t12 mut">staff · Floor -1 · inactive</div></div><div class="inp sel" style="min-height:40px;width:140px">Every 3 days</div><div class="row g8" data-pin="E" data-at="r"><span class="btn ghost sm">Activate</span><span class="btn ghost sm">Delete</span></div></div>
    </div>
  </main>
</div>
---
A: Gets the areas from the floor plan. Existing areas stay as they are.
B: Adds your own area.
C: How often the area is cleaned.
D: The area is due today.
E: Pauses an area or brings it back. «Delete» removes it.
```

New areas from the floor plan are set to every day at first. Check their schedule afterwards. «Deactivate» pauses an area: it then shows “inactive”, and it no longer goes into the room assignment until you click «Activate».

> **Important:** «Delete» removes the area at once, without asking, together with its schedule. If you only want to stop cleaning it for a while, use «Deactivate».

## Handing out the due areas

In the morning you hand out the due areas together with the rooms in the «Room assignment» window. The guide ZIM-02 explains how the window works.

- **Who gets them.** In the first step, choose under «Public cleaning» who gets the public areas. «Use late shift» takes the people from the late shift.
- **One by one.** In the second step, the areas are listed under «Public cleaning». Choose a person at the top and click the area, just like a room.
- **On the board.** After saving, each area is at the bottom of the person's column under «Public areas». Areas nobody has are under «Public (unassigned)».

```screen
title: Public areas at the bottom of a column on the board
url: /s/board
width: 820
height: 300
---
<div style="padding:26px 30px;height:100%;display:flex;gap:24px;align-items:flex-start">
  <div class="bcol" style="min-height:0;width:360px;overflow:visible">
    <div class="bcol-h"><span class="av lg">NG</span><div><div class="bcol-n">Cleaner · Nina Graf</div><div class="bcol-m">4 rooms</div></div></div>
    <div class="col g8" style="padding:10px 12px 12px;background:rgba(0,0,0,.2)">
      <span class="t10 b up mut" style="align-self:flex-start;padding-right:8px" data-pin="A" data-at="r">Public areas</span>
      <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
        <div class="row between top"><div class="col g2" style="align-items:flex-start"><span class="t14 b">Corridor 3.1</span><span class="t11" style="color:#99d5cf">Floor 3</span><span class="chip dark" style="margin-top:4px">Public</span></div><span class="t12 m" style="color:#ccfbf1;padding:8px" data-pin="B" data-at="l">Done</span></div>
        <div class="inp sel sm mt8" style="width:230px;min-height:36px;font-size:12px;background:rgba(4,47,46,.45);border-color:rgba(4,47,46,.6);color:#f0fdfa" data-pin="C" data-at="r">Cleaner · Nina Graf</div>
      </div>
    </div>
  </div>
  <div class="bcol" style="min-height:0;width:360px;overflow:visible">
    <div class="bcol-h"><span class="av lg a3">TK</span><div><div class="bcol-n">Cleaner · Tom Keller</div><div class="bcol-m">3 rooms</div></div></div>
    <div class="col g8" style="padding:10px 12px 12px;background:rgba(0,0,0,.2)">
      <span class="t10 b up mut">Public areas</span>
      <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
        <div class="col g2" style="align-items:flex-start"><span class="t14 b">Lift East</span><span class="chip dark" style="margin-top:4px">Public</span></div>
        <div class="mt8"><span class="t11" style="display:inline-block;color:#a7f3d0;padding-right:8px" data-pin="D" data-at="r">Completed</span></div>
      </div>
    </div>
  </div>
</div>
---
A: This person's areas.
B: Marks the area done.
C: Choose another person here.
D: This area is already done today.
```

On the board, you give an area to someone else by choosing another person at the bottom of its card. With «Done» you mark it done yourself. The «Public areas» button at the top of the board opens the page with the areas.

## Finishing an area on the phone

The room attendant does this as soon as today's plan is saved. The guide ZIM-03 explains the rooms on the same page.

1. **Find the areas.** On your phone, open «Rooms» and scroll to «Public areas» (A).
2. **Clean.** Clean the area as usual.
3. **Finish.** Tap «Mark done» next to the area (B). It disappears from your list.

```screen
title: Two public areas on the «Rooms» page
device: phone
url: /h
height: 400
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">NG</span><div>Nina Graf<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="hk-lists">
    <div>
      <div class="hk-h">Public areas<span class="hk-count">2</span><span data-pin="A" data-at="r" style="top:-8px"></span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoBuildings"></i></span><div><div class="hk-title">Corridor 3.1</div><div class="hk-line">Floor 3</div></div><span class="hk-button is-main" data-pin="B" data-at="l">Mark done</span></div>
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoBuildings"></i></span><div><div class="hk-title">Lift East</div></div><span class="hk-button is-main">Mark done</span></div>
      </div>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab on"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab"><i data-i="DuoService"></i>Requests</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: The areas you clean today.
B: Marks the area done.
```

> **Important:** Tap «Mark done» only when the area is really clean. You cannot undo it on the phone, and the area only comes back when its schedule says so.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| An area is missing in the room assignment. | It is not due today, or it is paused. Check on the page whether it shows “due today” or “inactive”. |
| The page says “No public areas yet”. | Click «Sync from floor plans» or add the areas with «Add». |
| After the sync it says “Created 0”. | All areas from the floor plan already exist. A new corridor must first be drawn in the floor plan (see ADM-03). |
| The room attendant sees no public areas. | Check that today's plan is saved and that the area is assigned to them (see ZIM-02). |
| “Could not load public areas.” | Reload the page. |

## Frequently asked questions

### What happens if an area is not cleaned today?

It stays due and is in the room assignment again tomorrow. You do not need to move anything.

### When does the schedule start counting?

From the day someone taps «Mark done» or «Done». It does not matter when the area was last due.

### Can a housekeeping supervisor finish an area for someone else?

Yes, on the board with «Done». Room attendants only see and finish their own areas.

### What is the difference between «Deactivate» and «Delete»?

«Deactivate» pauses the area. It stays in the list with its schedule and comes back with «Activate». «Delete» removes it completely. If you get it from the floor plan again later, it is new and due every day.
