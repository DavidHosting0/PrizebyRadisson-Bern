---
code: ZIM-08
title: Rooms out of order (OOO)
subtitle: If something in a room is broken, you take the room out of order. Then nobody cleans it, and everyone sees why it is blocked and until when.
topic: zimmer
audience: Housekeeping supervisors, Maintenance, Reception
where: Room window › «Maintenance (out of order)»
device: Computer
version: 1.0
updated: 2026-12-21
keywords: out of order, OOO, blocked, block, block room, release, release room, maintenance, repair, reason, Expected back in service, OOO until, Save maintenance details, Mark room out of order, room window, floor plan, damage report, Rooms, EMMA, purple
related: ZIM-01, SRV-03, ZIM-02, ZIM-06
---

If something in a room is broken, the room must not get a guest until it is repaired. Then the room is «Out of order», OOO for short. Nobody cleans it, its status cannot be changed, and the room window shows why it is blocked.

## In short

- Whether a room is out of order comes from EMMA. PrizeBern then shows it as «Out of order» by itself.
- In the room window, you enter why the room is blocked and until when. Everyone who opens the room sees this.
- A damage report does not block a room, and a resolved report does not release it.

## Before you start

First block the room in EMMA, or ask reception to do it. If the room is not out of order in EMMA, PrizeBern removes your tick again after a short time, together with the reason and the date.

## Taking a room out of order

1. **Block it in EMMA.** Set the room to out of order in EMMA. Shortly after, it is purple in PrizeBern and shows «Out of order» at the top (E).
2. **Open the room window.** In the left sidebar, click «Rooms» › «Floor plan» and then the room. The room window opens on the right.
3. **Check the tick.** Scroll all the way down to «Maintenance (out of order)». «Mark room out of order» is ticked (A). If the tick is missing, set it. It counts right away.
4. **Enter the reason and date.** Under «Reason», write what is broken (B). Below it, choose the date (C).
5. **Save.** Click «Save maintenance details» (D). Only now are the reason and date saved.

```screen
title: Room 315 is out of order, the reason and date are filled in
device: bare
url: /s/floor-plan
cover: yes
width: 820
height: 430
---
<div style="height:430px;display:flex;justify-content:center;padding:16px 0 0">
<div style="width:448px;background:#1A2332;border:1px solid var(--bd);border-radius:12px;overflow:hidden">
  <div class="row between" style="padding:16px 20px;border-bottom:1px solid var(--bd6)">
    <div><div class="t20 b">Room 315 <span class="t14 mut" style="font-weight:400">· Floor 3</span></div><span class="bdg s-ooo mt4" style="display:inline-block" data-pin="E" data-at="r">Out of order</span></div>
    <span class="x" style="border:0"><i data-i="x"></i></span>
  </div>
  <div class="col g16" style="padding:16px 20px 20px">
    <div class="card" style="padding:14px">
      <div class="sh">Maintenance (out of order)</div>
      <div style="margin-top:14px;padding-right:40px" data-pin="A" data-at="in"><span class="chk on">Mark room out of order</span></div>
      <div class="t12 mut" style="margin-top:14px">Reason</div>
      <div style="padding-right:40px;margin-top:4px" data-pin="B" data-at="in"><div class="inp">Water damage in the bathroom</div></div>
      <div class="t12 mut" style="margin-top:12px">Expected back in service</div>
      <div style="padding-right:40px;margin-top:4px" data-pin="C" data-at="in"><div class="inp" style="width:240px">18/12/2026, 12:00</div></div>
      <div style="padding-right:40px;margin-top:12px" data-pin="D" data-at="in"><span class="btn out">Save maintenance details</span></div>
    </div>
    <div class="card" style="padding:14px">
      <div class="sh">Cleaning</div>
      <div class="t12 mut mt8">No per-room checklist — attendants mark the room clean when finished.</div>
    </div>
  </div>
</div>
</div>
---
A: The room is out of order. The tick counts right away.
B: What is broken, in a few words.
C: When the room will probably be free again.
D: Saves the reason and the date.
E: The status of the room, purple.
```

## What the others see

As soon as a room is out of order, you can see it everywhere in PrizeBern:

| Where | What you see |
| --- | --- |
| Room board and floor plan | The tile is purple and shows «Out of order» (see ZIM-01). |
| Room window at reception | A yellow note “Out of order — status can only be changed after release.” The buttons under «Room status» are missing. |
| Cleaning | The room is not added to the assignment board again. If it was already assigned today, tell the room attendant. |
| Rack on the phone | “This room is out of order. Its status can't be changed here.” |
| Maintenance, «Rooms» page | The tile is grey and shows «OOO». At the top, «Out of order» counts how many rooms are blocked. |

In the room window, «Maintenance & housekeeping notes» shows if the room is out of order, why and until when. Reception can read this but cannot change it.

```screen
title: The room window at reception for room 315
device: bare
url: /r/rooms
width: 820
height: 412
---
<div style="height:412px;display:flex;justify-content:center;padding:16px 0 0">
<div style="width:448px;background:#1A2332;border:1px solid var(--bd);border-radius:12px;overflow:hidden">
  <div class="row between" style="padding:16px 20px;border-bottom:1px solid var(--bd6)">
    <div><div class="t20 b">Room 315 <span class="t14 mut" style="font-weight:400">· Floor 3</span></div><span class="bdg s-ooo mt4" style="display:inline-block">Out of order</span></div>
    <span class="x" style="border:0"><i data-i="x"></i></span>
  </div>
  <div class="col g16" style="padding:20px">
    <div style="padding-right:40px" data-pin="A" data-at="in"><div class="warnbox" style="padding:8px 12px">Out of order — status can only be changed after release.</div></div>
    <div>
      <div class="sh">Last cleaning</div>
      <div class="t12 mut" style="margin-top:6px">Cleaner · Nina Graf · 10 Dec 2026, 11:20</div>
    </div>
    <div>
      <div class="sh" style="display:inline-block" data-pin="B" data-at="r">Maintenance &amp; housekeeping notes</div>
      <div style="margin-top:8px;border:1px solid rgba(45,58,79,.6);background:var(--sb, #141c28);border-radius:8px;padding:8px 12px;font-size:14px">
        <div><span class="mut">Out of order:</span> <span class="m white">Yes</span></div>
        <div class="white" style="margin-top:8px"><span class="mut">Reason:</span> Water damage in the bathroom</div>
        <div class="white" style="margin-top:4px"><span class="mut">OOO until:</span> <span style="display:inline-block" data-pin="C" data-at="r">18 Dec 2026, 12:00</span></div>
      </div>
    </div>
  </div>
</div>
</div>
---
A: You cannot change the status while the room is blocked.
B: Shows if, why and until when the room is blocked.
C: The date from «Expected back in service».
```

## Releasing a room again

1. **Look at the room.** Check yourself that the repair is finished and the room can be given to guests again.
2. **Release it in EMMA.** Remove the block in EMMA, or ask reception to do it.
3. **Check.** Shortly after, the tick in PrizeBern is gone. The reason and date are deleted.
4. **Set the status.** The room shows its status from EMMA again, for example «Dirty». If it is wrong, change it under «Room status» (see ZIM-01).

If the room is dirty, it goes back into cleaning by itself. You find it on the assignment board with the rooms that nobody has yet (see ZIM-02).

> **Important:** If you only remove the tick in PrizeBern, the room is out of order again shortly after, as long as it is blocked in EMMA.

## Damage and out of order

A damage report and a block are two separate things (see SRV-03):

- **A report does not block.** If someone reports damage, the room stays as it is. The housekeeping supervisor decides if it is blocked.
- **Resolved does not release.** If maintenance sets the report to «Resolved», the room stays blocked. You release it yourself after you have looked at the room.
- **Reason for maintenance.** On their «Rooms» page, maintenance only sees «OOO», not the reason. So describe the damage in a damage report.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| The tick is gone shortly after you set it, and so are the reason and date. | The room is not out of order in EMMA. Block it there first and enter the reason and date again. |
| You remove the tick, but it comes back. | The room is still blocked in EMMA. Release it there first. |
| The buttons under «Room status» are missing. | The room is out of order. You can only change the status after it is released. |
| «Reason» shows “—”. | The room was only blocked in EMMA. Add the reason in the room window. |
| After saving, a message appears at the bottom. | Reload the page and try again. |

## Frequently asked questions

### Does PrizeBern release the room on the date I entered?

No. The date under «Expected back in service» is only information for the team. The room stays blocked until someone releases it in EMMA.

### Who can block a room?

In PrizeBern, this only works in the housekeeping room window. Reception sees the reason and date but cannot change them. Maintenance only sees that the room is blocked.

### Why does it sometimes say «Out of order» and sometimes «OOO»?

Both mean the same. «OOO» is short for “Out of order”. You see it on the maintenance page and in the room window next to «OOO until».
