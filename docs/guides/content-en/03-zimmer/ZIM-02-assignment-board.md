---
code: ZIM-02
title: Assignment board and daily planning
subtitle: Every morning you decide here who cleans today and share out the rooms. As soon as you save, everyone sees their rooms on their phone.
topic: zimmer
audience: Housekeeping
where: Left sidebar › «Board»
device: Computer
version: 2.1
updated: 2026-12-21
keywords: assignment board, board, room assignment, assign rooms, daily plan, plan the day, crew, who works today, roster, restant, restants, thorough, late shift, public areas, public, inspection, who inspects today, colour, drag, right-click, unassigned, tomorrow, leave for tomorrow, overdue, save for today, restart day, save anyway, not everything is assigned
related: ZIM-03, ZIM-04, ZIM-07, ZIM-01, SCH-03
---

Every morning you share out the dirty rooms, the restants and the public areas among the room attendants. You do this in the «Room assignment» window. After that, the plan is on the assignment board, and you change it there all day.

## In short

- Plan the day in the «Room assignment» window: first who works today, then who gets which rooms.
- Room attendants only see their rooms on their phones once you save.
- If something changes during the day, move it straight on the board.

## The board at a glance

In the left sidebar, click «Board». On the left are the rooms that nobody has yet. Then there is one column per person, and the column for tomorrow is on the far right.

```screen
title: The assignment board, the day is not saved yet
url: /s/board
width: 1400
height: 700
cover: ja
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra on"><i data-i="AreaIconBoard"></i>Board<b class="rb" style="background:#3b6fa0">2</b></div>
    <div class="ra"><i data-i="AreaIconCleaning"></i>Cleaning</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Team</div>
  </nav>
  <main class="mn">
    <header class="hd" style="padding:18px 20px">
      <div class="grow">
        <div class="row g12"><span class="hd-t nowrap">Room assignment</span><span class="t12 m amber-t nowrap" data-pin="A" data-at="r">Unsaved room assignment</span></div>
        <div class="hd-s">9 dirty · 1 in progress · 3 to inspect</div>
      </div>
      <div class="row g8 none">
        <span class="btn out mut" style="padding:0 12px"><i data-i="IconSearch"></i></span>
        <span class="btn soft" style="padding:0 12px;font-size:12px">EN</span>
        <span class="btn out mut" style="padding:0 12px;font-size:12px">Mobile view</span>
        <span class="btn navy" style="padding:0 12px;font-size:13px">Public areas</span>
        <span class="btn navy" style="padding:0 12px;font-size:13px">Departures</span>
        <span class="btn soft" style="padding:0 14px;font-size:13px" data-pin="B" data-at="b">Save for today</span>
        <span class="btn rose" style="padding:0 12px;font-size:12px">Restart day</span>
        <span class="btn" style="padding:0 14px;font-size:13px" data-pin="C" data-at="b">Room assignment</span>
      </div>
    </header>
    <div class="tool row g12" style="align-items:flex-end">
      <div class="col g4"><span class="t10 b up mut">Floor</span><span class="inp sel sm" style="min-width:120px;min-height:40px">All</span></div>
      <div class="col g4"><span class="t10 b up mut">Status</span><span class="inp sel sm" style="min-width:160px;min-height:40px">All (cleaning)</span></div>
    </div>
    <div class="bd canvas" style="padding:16px;overflow:hidden">
      <div class="bcols" style="gap:16px">
        <div class="bcol">
          <div class="bcol-h plain" style="padding-right:48px" data-pin="D" data-at="in"><span class="t12 b mut" style="text-transform:uppercase;letter-spacing:.14em">Unassigned</span><span class="bcol-m">Dirty / in progress only · drop here to unassign</span></div>
          <div class="bcol-b">
            <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">107</span><span class="bdg l s-dirty">Dirty</span></div>
              <div class="row g6"><span class="chip red">Overdue 1d</span></div>
              <span class="lk">Open details</span>
            </div></div></div>
            <div class="bc dep"><div class="row top g8"><span class="grip" style="align-self:center;color:#fecaca">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">210</span><span class="bdg oncolor">Dirty</span></div>
              <div class="row g6"><span class="chip dark">Depart</span><span class="chip amber">Guest in room</span></div>
              <span class="t12 m">Keller Anna · Guest still in room</span>
              <span class="t11 m" style="color:#fef3c7">Guest still in room — knock first</span>
              <span class="lk">Open details</span>
            </div></div></div>
            <span class="t10 b up mut" style="margin-top:4px">Public (unassigned)</span>
            <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
              <div class="row between top"><div class="col g2" style="align-items:flex-start"><span class="t14 b">Lift A</span><span class="t11" style="color:#99d5cf">Floor 1</span><span class="chip dark" style="margin-top:4px">Public</span></div><span class="t12 m" style="color:#ccfbf1;padding:8px">Done</span></div>
              <div class="inp sel sm mt8" style="min-height:36px;font-size:12px;background:rgba(4,47,46,.45);border-color:rgba(4,47,46,.6);color:#f0fdfa">— Reassign —</div>
            </div>
          </div>
        </div>
        <div class="bcol">
          <div class="bcol-h" data-pin="E" data-at="in"><span class="av lg">AP</span><div><div class="bcol-n">Cleaner · Ana Pereira</div><div class="bcol-m">2 rooms</div></div></div>
          <div class="bcol-b">
            <div class="bc dep"><div class="row top g8"><span class="grip" style="align-self:center;color:#fecaca">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">102</span><span class="bdg oncolor">Dirty</span></div>
              <div class="row g6"><span class="chip dark">Depart</span><span class="chip green" style="color:#022c22">Checked out</span></div>
              <span class="t12 m">Huber Marc · Checked out</span>
              <span class="lk">Open details</span>
            </div></div></div>
            <div class="bc ausf"><div class="row top g8"><span class="grip" style="align-self:center;color:#fed7aa">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">318</span><span class="bdg oncolor">Dirty</span></div>
              <div class="row g6"><span class="chip dark">Thorough</span></div>
              <span class="t12 m">Weber Lisa</span>
              <span class="lk" style="color:#ffedd5">Open details</span>
            </div></div></div>
          </div>
          <div class="col g8" style="padding:8px 12px 12px;border-top:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2)">
            <span class="t10 b up mut">Public areas</span>
            <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
              <div class="row between top"><div class="col g2" style="align-items:flex-start"><span class="t14 b">Corridor West</span><span class="t11" style="color:#99d5cf">Floor 3</span><span class="chip dark" style="margin-top:4px">Public</span></div><span class="t12 m" style="color:#ccfbf1;padding:8px">Done</span></div>
              <div class="inp sel sm mt8" style="min-height:36px;font-size:12px;background:rgba(4,47,46,.45);border-color:rgba(4,47,46,.6);color:#f0fdfa">Cleaner · Ana Pereira</div>
            </div>
          </div>
        </div>
        <div class="bcol">
          <div class="bcol-h"><span class="av lg">BC</span><div><div class="bcol-n">Cleaner · Bruno Costa</div><div class="bcol-m">3 rooms</div></div></div>
          <div class="bcol-b">
            <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">201</span><span class="bdg l s-prog">In progress</span></div>
              <span class="lk">Open details</span>
            </div></div></div>
            <div class="bc rest"><div class="row top g8"><span class="grip" style="align-self:center;color:rgba(69,26,3,.55)">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">203</span><span class="bdg l s-dirty">Dirty</span></div>
              <div class="row g6"><span class="chip" style="background:rgba(69,26,3,.15);color:#451a03">Restant</span></div>
              <span class="t12 m" style="color:#5b4a1c">Brunner Peter</span>
              <span class="lk">Open details</span>
            </div></div></div>
            <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">205</span><span class="bdg l s-dirty">Dirty</span></div>
              <span class="lk">Open details</span>
            </div></div></div>
          </div>
        </div>
        <div class="bcol">
          <div class="bcol-h"><span class="av lg">LM</span><div><div class="bcol-n">Cleaner · Luca Moser</div><div class="bcol-m">1 room</div></div></div>
          <div class="bcol-b">
            <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
              <div class="row between top"><span class="no">302</span><span class="bdg l s-dirty">Dirty</span></div>
              <span class="lk">Open details</span>
            </div></div></div>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Yellow means: not saved yet. After saving, it says “Saved” in green.
B: Saves the plan as it is on the board.
C: Opens the daily planning.
D: Rooms and public areas that nobody has yet.
E: One column per person. «Tomorrow» follows on the far right.
```

Below the title you see how much is still to do in the whole hotel, for example “9 dirty · 1 in progress · 3 to inspect”. «Public areas» opens the public areas (see ZIM-07), «Departures» opens today's departures (see ZIM-05).

## Planning the day: who works today

In the «Room assignment» window you plan in two steps. Nothing is saved until the end.

1. **Open the window.** At the top right, click «Room assignment». At the top you see how much there is to do today (A).
2. **Choose the crew.** Under «Who works today», tick everyone who cleans today (B). People who work according to the roster are already ticked.
3. **Share out the tasks.** Scroll down. Choose who does the restants, who has the late shift, who gets the public areas and who inspects today (see ZIM-04).
4. **Continue.** At the bottom, click «Start Room assignment».

```screen
title: Step 1: Who works today
url: /s/board
height: 470
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra on"><i data-i="AreaIconBoard"></i>Board</div>
    <div class="ra"><i data-i="AreaIconCleaning"></i>Cleaning</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
  </nav>
  <main class="mn"><header class="hd"><div><div class="hd-t">Room assignment</div><div class="hd-s">12 dirty · 0 in progress · 2 to inspect</div></div></header><div class="bd canvas"></div></main>
  <div class="overlay" style="align-items:flex-start;padding-top:16px">
    <div class="modal" style="width:672px">
      <div class="mh row between top" style="padding:16px 20px"><div><div class="mh-t">Room assignment</div><div class="mh-s">Set today's crew, then paint rooms and public tasks.</div></div><span class="x" style="border:0"><i data-i="x"></i></span></div>
      <div class="col g16" style="padding:16px 20px 20px">
        <div class="grid3" style="gap:8px" data-pin="A" data-at="r">
          <div style="border:1px solid rgba(45,58,79,.6);background:rgba(26,35,50,.6);border-radius:10px;padding:10px;text-align:center"><div class="t10 b up mut">Dirty rooms</div><div class="t20 b mt4">12</div></div>
          <div style="border:1px solid rgba(45,58,79,.6);background:rgba(26,35,50,.6);border-radius:10px;padding:10px;text-align:center"><div class="t10 b up mut">Restants</div><div class="t20 b mt4">4</div></div>
          <div style="border:1px solid rgba(45,58,79,.6);background:rgba(26,35,50,.6);border-radius:10px;padding:10px;text-align:center"><div class="t10 b up mut">Public</div><div class="t20 b mt4">3</div></div>
        </div>
        <div style="border:1px solid rgba(45,58,79,.6);background:rgba(255,255,255,.03);border-radius:12px;padding:16px">
          <div class="row between top g12"><div><div class="row g8"><span class="t12 b mut" style="text-transform:uppercase;letter-spacing:.05em">Who works today</span><span class="t10 b" style="border:1px solid rgba(45,58,79,.8);background:#1a2332;border-radius:4px;padding:2px 6px;color:#e2e8f0">4 selected</span></div><div class="t12 mut mt4">Cleaners and HSK supervisors. Shift-plan staff are pre-selected.</div></div>
          <div class="row g6 none" data-pin="C" data-at="t"><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">On shift</span><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">All</span><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">Clear</span></div></div>
          <div class="grid2 mt12" style="gap:6px">
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)" data-pin="B" data-at="l"><span class="chk on"></span><span class="grow t14 m nowrap">Ana Pereira</span><span style="border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);border-radius:4px;padding:2px 6px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:#94a3b8">shift</span></div>
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)"><span class="chk on"></span><span class="grow t14 m nowrap">Bruno Costa</span><span style="border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);border-radius:4px;padding:2px 6px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:#94a3b8">shift</span></div>
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)"><span class="chk on"></span><span class="grow t14 m nowrap">Luca Moser</span><span style="border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);border-radius:4px;padding:2px 6px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:#94a3b8">shift</span></div>
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)"><span class="chk on"></span><span class="grow t14 m nowrap">Sara Keller</span><span style="border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);border-radius:4px;padding:2px 6px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:#94a3b8">supervisor</span></div>
          </div>
        </div>
        <div style="border:1px solid rgba(45,58,79,.6);background:rgba(255,255,255,.03);border-radius:12px;padding:16px">
          <div class="row between top g12"><div><div class="row g8"><span class="t12 b mut" style="text-transform:uppercase;letter-spacing:.05em">Restant cleaning</span><span class="t10 b" style="border:1px solid rgba(45,58,79,.8);background:#1a2332;border-radius:4px;padding:2px 6px;color:#e2e8f0">1 selected</span></div><div class="t12 mut mt4">Who handles restants today (shown as a badge and used to seed the paint board). Leave empty to start blank.</div></div>
          <div class="row g6 none"><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">All</span><span class="t11 m" style="border:1px solid rgba(45,58,79,.8);background:rgba(36,48,68,.4);border-radius:10px;padding:4px 8px;color:#e2e8f0">Clear</span></div></div>
          <div class="grid2 mt12" style="gap:6px">
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(59,111,160,.5);background:rgba(59,111,160,.15)"><span class="chk on"></span><span class="grow t14 m">Ana Pereira</span></div>
            <div class="row g12" style="padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);color:#e2e8f0"><span class="chk"></span><span class="grow t14 m">Bruno Costa</span></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
---
A: Today's work.
B: Ticked means: works today. People marked «shift» are on duty in the roster.
C: Ticks everyone on shift, everyone or nobody.
```

> **Important:** In the other sections, only choose people who are ticked under «Who works today». Otherwise they are missing in the next step, and their rooms look as if nobody has them.

## Assigning rooms

In the second step, every person has their own colour. The restants and the public areas are already shared out. You share out the dirty rooms yourself.

1. **Choose a person.** At the top, click a person's card (A). The chosen card has a light border.
2. **Click a room.** Click an open room with a dashed border (B). It takes on the person's colour (C).
3. **Correct.** If you click the room again, it is open again. A room in another colour moves to the chosen person.
4. **Keep going.** Choose the next person and carry on until the bar at the bottom is full (D).

```screen
title: Step 2: Ana Pereira is chosen, room 107 is still open
url: /s/board
width: 1240
height: 520
---
<div class="col g0" style="height:520px;background:radial-gradient(1200px 500px at 10% -10%, rgba(59,111,160,.22), transparent 55%), radial-gradient(900px 420px at 90% 0%, rgba(42,157,143,.12), transparent 50%), #0c121a">
  <div class="row between" style="padding:10px 24px;border-bottom:1px solid rgba(255,255,255,.1);background:rgba(17,25,35,.8)">
    <div><div class="t10 b mut" style="text-transform:uppercase;letter-spacing:.14em">Paint board</div><div class="t20 b" style="margin-top:2px">Room assignment</div></div>
    <span class="x" style="background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.1)"><i data-i="x"></i></span>
  </div>
  <div class="row top" style="gap:10px;padding:10px 24px;border-bottom:1px solid rgba(255,255,255,.1);background:rgba(20,28,40,.75)">
    <div class="row g0" style="min-width:168px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:#1a2332;box-shadow:0 0 0 2px rgba(255,255,255,.18);align-items:stretch" data-pin="A" data-at="br"><span style="width:6px;background:#3b6fa0;border-radius:11px 0 0 11px"></span><div class="col grow" style="gap:6px;padding:10px 12px"><div class="row between top"><span class="t14 b">Ana Pereira</span><span class="dot" style="width:10px;height:10px;background:#3b6fa0"></span></div><span class="t11 m" style="color:#cbd5e1">7 rooms</span><div class="row g4"><span style="border-radius:4px;padding:2px 6px;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;background:rgba(255,255,255,.1);color:#cbd5e1">Restants</span></div></div></div>
    <div class="row g0" style="min-width:168px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(26,35,50,.8);overflow:hidden;align-items:stretch"><span style="width:6px;background:#c45c26"></span><div class="col grow" style="gap:6px;padding:10px 12px"><div class="row between top"><span class="t14 b">Bruno Costa</span><span class="dot" style="width:10px;height:10px;background:#c45c26;opacity:.8"></span></div><span class="t11 m" style="color:#cbd5e1">4 rooms</span></div></div>
    <div class="row g0" style="min-width:168px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(26,35,50,.8);overflow:hidden;align-items:stretch"><span style="width:6px;background:#2a9d8f"></span><div class="col grow" style="gap:6px;padding:10px 12px"><div class="row between top"><span class="t14 b">Luca Moser</span><span class="dot" style="width:10px;height:10px;background:#2a9d8f;opacity:.8"></span></div><span class="t11 m" style="color:#cbd5e1">1 room</span><div class="row g4"><span style="border-radius:4px;padding:2px 6px;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;background:rgba(251,191,36,.15);color:#fde68a">late</span></div></div></div>
    <div class="row g0" style="min-width:168px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(26,35,50,.8);overflow:hidden;align-items:stretch"><span style="width:6px;background:#9b5de5"></span><div class="col grow" style="gap:6px;padding:10px 12px"><div class="row between top"><span class="t14 b">Sara Keller</span><span class="dot" style="width:10px;height:10px;background:#9b5de5;opacity:.8"></span></div><span class="t11 m" style="color:#cbd5e1">0 rooms</span><div class="row g4"><span style="border-radius:4px;padding:2px 6px;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;background:rgba(52,211,153,.15);color:#a7f3d0">inspect</span></div></div></div>
  </div>
  <div class="col grow" style="gap:10px;padding:12px 24px;overflow:hidden">
    <div style="border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(26,35,50,.55);padding:10px 18px">
      <div class="row g8 mb8"><span class="t12 b mut" style="text-transform:uppercase;letter-spacing:.14em">Dirty rooms</span><span class="t10 b" style="border-radius:999px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);padding:2px 8px;color:#cbd5e1">12</span></div>
      <div class="row g8 mb8"><span class="t11 b" style="text-transform:uppercase;letter-spacing:.12em;color:#94a3b8">Floor 1</span><span class="grow" style="height:1px;background:rgba(255,255,255,.08)"></span><span class="t10 mut">4</span></div>
      <div class="row g8 wrap mb8">
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#3b6fa0">101</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#3b6fa0">102</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#3b6fa0" data-pin="C" data-at="t">104</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;border:1px dashed rgba(255,255,255,.2);background:rgba(255,255,255,.03);color:#e2e8f0;box-shadow:inset 0 0 0 1px rgba(59,111,160,.33);margin-left:14px" data-pin="B" data-at="t">107</span>
      </div>
      <div class="row g8 mb8"><span class="t11 b" style="text-transform:uppercase;letter-spacing:.12em;color:#94a3b8">Floor 2</span><span class="grow" style="height:1px;background:rgba(255,255,255,.08)"></span><span class="t10 mut">5</span></div>
      <div class="row g8 wrap mb8">
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#c45c26">201</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#c45c26">203</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#c45c26">205</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#c45c26">206</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;border:1px dashed rgba(255,255,255,.2);background:rgba(255,255,255,.03);color:#e2e8f0;box-shadow:inset 0 0 0 1px rgba(59,111,160,.33)">210</span>
      </div>
      <div class="row g8 mb8"><span class="t11 b" style="text-transform:uppercase;letter-spacing:.12em;color:#94a3b8">Floor 3</span><span class="grow" style="height:1px;background:rgba(255,255,255,.08)"></span><span class="t10 mut">3</span></div>
      <div class="row g8 wrap">
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;background:#2a9d8f">302</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;border:1px dashed rgba(255,255,255,.2);background:rgba(255,255,255,.03);color:#e2e8f0;box-shadow:inset 0 0 0 1px rgba(59,111,160,.33)">305</span>
        <span class="t14 b" style="min-width:56px;padding:6px 10px;border-radius:8px;border:1px dashed rgba(255,255,255,.2);background:rgba(255,255,255,.03);color:#e2e8f0;box-shadow:inset 0 0 0 1px rgba(59,111,160,.33)">309</span>
      </div>
    </div>
  </div>
  <div class="col g8" style="padding:10px 24px;border-top:1px solid rgba(255,255,255,.1);background:rgba(17,25,35,.95)">
    <div class="row g12"><div class="grow" style="height:6px;border-radius:999px;background:rgba(255,255,255,.1)" data-pin="D" data-at="c"><div style="width:75%;height:100%;background:#3b6fa0;border-radius:999px"></div></div><span class="t12 mut">12/16 rooms</span></div>
    <div class="row between"><span class="t12 mut">4 rooms · 1 public unassigned</span><div class="row g8"><span class="btn out">Cancel</span><span class="btn" data-pin="E" data-at="t">Save room assignment</span></div></div>
  </div>
</div>
---
A: The chosen person, with their colour and number of rooms.
B: An open room.
C: A room in the chosen person's colour.
D: How many rooms are already assigned.
E: Saves the plan (next chapter).
```

> **Important:** If you open «Room assignment» again later in the day, all dirty rooms are open again. Anything you do not assign again disappears from the phones after saving. For small changes, use the board.

## Saving the plan

1. **Save.** At the bottom right, click «Save room assignment».
2. **Read the warning.** If something is still open, “Not everything is assigned” appears with the number (A).
3. **Decide.** «Cancel» takes you back to assigning. You can only click «Save anyway» (C) after five seconds (B).

```screen
title: The warning when rooms are still open
device: bare
width: 820
height: 260
---
<div class="row center" style="height:260px;background:#06090d">
  <div style="width:448px;text-align:left;border-radius:12px;border:1px solid rgba(251,191,36,.4);background:#1a2332;padding:20px;box-shadow:0 8px 32px rgba(0,0,0,.35)">
    <div class="t16 b" style="color:#fef3c7">Not everything is assigned</div>
    <div class="col g8 mt12 t14" style="color:#e2e8f0;align-items:flex-start"><span data-pin="A" data-at="r">4 rooms are still unassigned</span><span>1 public area is still unassigned</span></div>
    <div class="t12 mut mt12"><span data-pin="B" data-at="r">You can confirm in 3s…</span></div>
    <div class="row end g8 mt16"><span class="btn out">Cancel</span><span data-pin="C" data-at="b"><span class="btn off">Save anyway</span></span></div>
  </div>
</div>
---
A: What nobody has yet.
B: The countdown runs for five seconds.
C: Saves even with open rooms.
```

> **Result:** At the top of the board it says “Saved” with the date and time. The room attendants now see their rooms on their phones (see ZIM-03).

Anything still open is then in «Unassigned» on the board. If you moved something on the board without using room assignment, click «Save for today» at the top.

## What the cards show

Each room is a card. The colour tells you which cleaning is due.

```screen
title: The types of card on the board
device: bare
width: 900
height: 330
---
<div style="display:grid;grid-template-columns:repeat(3,236px);column-gap:48px;row-gap:16px;align-items:start;padding:16px 48px 16px 48px;background:#121a26;height:330px">
  <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center" data-pin="A" data-at="l">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">107</span><span class="bdg l s-dirty">Dirty</span></div>
    <div class="row g6"><span class="chip red" data-pin="B" data-at="r">Overdue 1d</span></div>
    <span class="lk">Open details</span>
  </div></div></div>
  <div class="bc dep"><div class="row top g8"><span class="grip" style="align-self:center;color:#fecaca">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">210</span><span class="bdg oncolor">Dirty</span></div>
    <div class="row g6"><span class="chip dark">Depart</span><span class="chip amber" data-pin="C" data-at="r">Guest in room</span></div>
    <span class="t12 m">Keller Anna · Guest still in room</span>
    <span class="lk">Open details</span>
  </div></div></div>
  <div class="bc dep"><div class="row top g8"><span class="grip" style="align-self:center;color:#fecaca">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">102</span><span class="bdg oncolor">Dirty</span></div>
    <div class="row g6"><span class="chip dark">Depart</span><span class="chip green" style="color:#022c22" data-pin="D" data-at="r">Checked out</span></div>
    <span class="t12 m">Huber Marc · Checked out</span>
    <span class="lk">Open details</span>
  </div></div></div>
  <div class="bc rest"><div class="row top g8"><span class="grip" style="align-self:center;color:rgba(69,26,3,.55)">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">203</span><span class="bdg l s-dirty">Dirty</span></div>
    <div class="row g6"><span class="chip" style="background:rgba(69,26,3,.15);color:#451a03">Restant</span></div>
    <span class="t12 m" style="color:#5b4a1c">Brunner Peter</span>
    <span class="lk">Open details</span>
  </div></div></div>
  <div class="bc ausf"><div class="row top g8"><span class="grip" style="align-self:center;color:#fed7aa">⋮⋮</span><div class="grow col" style="gap:6px">
    <div class="row between top"><span class="no">318</span><span class="bdg oncolor">Dirty</span></div>
    <div class="row g6"><span class="chip dark">Thorough</span></div>
    <span class="t12 m">Weber Lisa</span>
    <span class="lk" style="color:#ffedd5">Open details</span>
  </div></div></div>
  <div class="card" style="background:#0d5c63;border-color:rgba(4,47,46,.4);padding:12px;color:#f0fdfa">
    <div class="row between top"><div class="col g2" style="align-items:flex-start"><span class="t14 b">Corridor West</span><span class="t11" style="color:#99d5cf">Floor 3</span><span class="chip dark" style="margin-top:4px">Public</span></div><span class="t12 m" style="color:#ccfbf1;padding:8px" data-pin="E" data-at="l">Done</span></div>
    <div class="inp sel sm mt8" style="min-height:36px;font-size:12px;background:rgba(4,47,46,.45);border-color:rgba(4,47,46,.6);color:#f0fdfa">Cleaner · Ana Pereira</div>
  </div>
</div>
---
A: Grab the card here to drag it.
B: How many days the room has already been put off.
C: The guest leaves today but is still in the room. Knock first.
D: The guest has left. The room can be cleaned right away.
E: Marks the public area done.
```

| Colour | Meaning |
| --- | --- |
| {white} White | Dirty room with no departure and no guest staying. |
| {#6B2424} Dark red | Departure: the guest leaves today. |
| {#C9B56A} Khaki | Restant: the guest stays. |
| {#B45309} Orange | Thorough restant: the guest has stayed at least 5 nights. |
| {#0D5C63} Dark teal | Public area that is due today. |

Click a card to open the room window on the right. There you change the status, write notes or put the room out of order (see ZIM-08).

## Moving rooms on the board

You can change the plan on the board at any time. Once the day is saved, the room attendants see the change on their phones right away.

1. **Grab the card.** Press the mouse button on a card and hold it.
2. **Drag.** Drag the card to another column. The target column gets a blue frame.
3. **Let go.** Release the mouse button. The card is now in the new column.

| Target | What happens |
| --- | --- |
| A person's column | The room now belongs to this person. |
| «Unassigned» | The room no longer belongs to anyone. |
| «Tomorrow» | The room is not cleaned today (next chapter). |

To give a public area to someone else, choose another person at the bottom of its card.

> **Note:** Phones only show dirty rooms. If a clean room has to be cleaned again, first set it to «Dirty» in the room window.

### With the right mouse button

If the person's column is far to the right, the right mouse button is quicker.

1. **Open the menu.** Right-click the card. The menu shows the room number (A).
2. **Choose a person.** Click a name (B). The room now belongs to this person.
3. **Or leave it for tomorrow.** Click «Leave for tomorrow» (C). The room then goes to «Tomorrow» (D).

```screen
title: The right-click menu for room 302
device: bare
width: 980
height: 330
---
<div style="position:relative;height:330px;background:radial-gradient(ellipse at top, rgba(59,111,160,.14), transparent 60%), #121a26;padding:16px">
  <div class="bcols" style="gap:16px">
    <div class="bcol" style="min-height:0">
      <div class="bcol-h"><span class="av lg">LM</span><div><div class="bcol-n">Cleaner · Luca Moser</div><div class="bcol-m">1 room</div></div></div>
      <div class="bcol-b">
        <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
          <div class="row between top"><span class="no">302</span><span class="bdg l s-dirty">Dirty</span></div>
          <span class="lk">Open details</span>
        </div></div></div>
      </div>
    </div>
    <div class="bcol" style="min-height:0">
      <div class="bcol-h"><span class="av lg">SK</span><div style="min-width:0"><div class="bcol-n nowrap" style="overflow:hidden;text-overflow:ellipsis">Housekeeping Supervisor · Sara Keller</div><div class="bcol-m">0 rooms</div></div></div>
      <div style="padding:12px"><div class="empty" style="padding:24px 16px;font-size:14px">Drop rooms here</div></div>
    </div>
    <div style="min-width:0">
      <div class="bcol" style="min-height:0;border-color:rgba(120,53,15,.4)">
        <div class="bcol-h plain" style="background:rgba(69,26,3,.3);border-bottom-color:rgba(245,158,11,.2);padding-right:48px" data-pin="D" data-at="in"><span class="t12 b" style="text-transform:uppercase;letter-spacing:.14em;color:rgba(253,230,138,.9)">Tomorrow</span><span class="bcol-m">Leave for next day · not in today's assignment</span></div>
        <div class="bcol-b">
          <div class="bc"><div class="row top g8"><span class="grip" style="align-self:center">⋮⋮</span><div class="grow col" style="gap:6px">
            <div class="row between top"><span class="no">220</span><span class="bdg l s-dirty">Dirty</span></div>
            <div class="row g6"><span class="chip red">Overdue 1d</span></div>
            <span class="lk">Open details</span>
          </div></div></div>
        </div>
      </div>
    </div>
  </div>
  <div style="position:absolute;left:196px;top:104px;width:236px;border-radius:12px;border:1px solid #2d3a4f;background:#1a2332;box-shadow:0 16px 40px rgba(0,0,0,.55);z-index:5">
    <div style="padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.1)"><span class="t10 b mut" style="text-transform:uppercase;letter-spacing:.04em" data-pin="A" data-at="r">Assign room 302</span></div>
    <div class="col g0" style="padding:4px 0">
      <span class="t14" style="padding:8px 12px;color:#f1f5f9">Cleaner · Ana Pereira</span>
      <span class="t14" style="padding:8px 12px;color:#f1f5f9;background:rgba(59,111,160,.25)" data-pin="B" data-at="in">Cleaner · Bruno Costa</span>
      <span class="t14" style="padding:8px 12px;color:#f1f5f9">Cleaner · Luca Moser</span>
    </div>
    <div style="border-top:1px solid rgba(255,255,255,.1);padding:4px 0"><span class="t14" style="display:block;padding:8px 12px;color:#fde68a" data-pin="C" data-at="in">Leave for tomorrow</span></div>
  </div>
</div>
---
A: The menu shows the room number.
B: Gives the room to this person.
C: Moves the room to tomorrow.
D: The «Tomorrow» column, on the far right of the board.
```

The menu shows all room attendants and housekeeping supervisors, not just today's crew.

## Leaving rooms for tomorrow

If there is not enough time for a room today, you move it to tomorrow.

1. **Move.** Drag the card to the «Tomorrow» column, or right-click and choose «Leave for tomorrow».
2. **Check.** The room is in «Tomorrow». It has disappeared from the room attendant's phone.

The next day, the room is back in the plan by itself, with a red label like “Overdue 1d”. The phone also shows how long it has been waiting. As soon as the room is clean, the count starts again.

> **Example:** Room 220 is left on Monday. On Tuesday it is in «Unassigned» with “Overdue 1d”. If you move it again, on Wednesday it says “Overdue 2d”.

If you want the room cleaned today after all, drag it from «Tomorrow» to a person.

## Starting the day again

If the planning is a complete mess, «Restart day» resets today. Then you plan again with «Room assignment».

1. **Press the button.** At the top right, click «Restart day».
2. **Confirm.** The browser asks “Restart today?”. Click «OK».
3. **Check the message.** “Day restarted …” appears at the bottom.

«Restart day» clears all of today's assignments, the crew and the rooms in «Tomorrow». It does not change the status of the rooms.

> **Important:** Until you save again, room attendants see no rooms. Restants and public areas that were already done today count as open again.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| The phones say “No dirty rooms assigned right now.” | The plan is not saved. At the top of the board, click «Save for today». |
| «Start Room assignment» stays grey. | Tick at least one person under «Who works today». |
| A yellow box “No shifts found …” appears at the top of the window. | Today's roster is missing. Tick the crew by hand. |
| A room is missing from «Unassigned». | Set the filters «Floor» and «Status» to «All» and «All (cleaning)». Also look in «Tomorrow». |
| A red message appears when you save. | Nothing is lost. Try again. If it still does not work, tell the admin. |

## Frequently asked questions

### The room attendants see no rooms. What is wrong?

Almost always, the plan is not saved. If the board says «Unsaved room assignment» at the top, click «Save for today». Otherwise, ask the person to reload the app.

### Do room attendants get a message when I move something?

No. Their list updates when they open or reload the app. So tell them about changes in the team chat (see GRU-03).

### Why is a person missing from the list?

You can only choose active room attendants and housekeeping supervisors. If someone is missing, tell the admin.

### What is the difference between a restant and a thorough restant?

With a restant, the guest stays. If the guest has already stayed at least 5 nights, it is a thorough restant with the label «Thorough». There is usually more to do, so it comes first in the lists.
