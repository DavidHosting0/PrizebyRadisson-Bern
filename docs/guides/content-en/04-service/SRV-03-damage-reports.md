---
code: SRV-03
title: Damage reports
subtitle: If something in a room is broken, you report it with a photo. Maintenance sees the report right away, acknowledges it and reports when the damage is fixed.
topic: service
audience: Room attendants, Maintenance, Reception, Housekeeping
where: Phone, in the room › «Report damage»; Maintenance: «Maintenance»; Reception: Left sidebar › «Rooms» › «Damage reports»
device: Phone for room attendants and maintenance, Computer for reception
version: 1.0
updated: 2026-12-28
keywords: damage, damage report, report damage, broken, defect, faulty, repair, maintenance, maintenance report, technician, furniture, curtains, bathroom, electrical, window, door, floor, wall, photo, Reported, Acknowledged, Resolved, team chat
related: SRV-02, ZIM-03, ZIM-08, GRU-03
---

If something in a room is broken, you report the damage with a photo. Maintenance sees the report right away on their phones and in the team chat. They acknowledge the report and set it to «Resolved» when everything is repaired.

## In short

- Room attendants and housekeeping supervisors report damage right in the room, on their phones.
- Reception reports damage through the team chat.
- Each report is «Reported», «Acknowledged» or «Resolved». That way, everyone sees how far it has got.

## How a damage report works

| Status | Meaning |
| --- | --- |
| Reported | The report is new and waiting for maintenance. |
| Acknowledged | Maintenance has seen it and is taking care of it. |
| Resolved | The damage is fixed. The report disappears from the list of open reports. |

> **Note:** Maintenance gets every new report as a message on the phone right away. It also appears at reception and in the team chat, but without a message.

## Reporting damage on the phone

For room attendants and housekeeping supervisors:

1. **Open the room.** Tap the room, then tap «Report damage».
2. **Choose the type.** Choose the «Type of damage» (A), for example «Bathroom» or «Furniture».
3. **Describe.** Write what is broken and where (B).
4. **Take a photo.** Tap «Take or choose photo» (C).
5. **Send.** Tap «Submit report» (D). “Maintenance report created” appears.

```screen
title: «Report damage» on a room attendant's phone
device: phone
url: /h/room/214
---
<div class="ph-app" style="position:relative">
  <div class="ph-hd"><div><div class="ph-logo">prize<small>BY RADISSON</small></div><div class="ph-user">Maria Lopez</div></div><div class="row g8"><span class="sq"><i data-i="IconBell"></i></span><span class="lang">EN</span></div></div>
  <div class="ph-bd">
    <div class="row g12"><span class="sq" style="border-radius:50%">‹</span><div><div class="t24 b">Room 214</div><span class="bdg s-dirty mt4">Dirty</span></div></div>
    <span class="btn red full xl">Report lost &amp; found</span>
    <span class="btn red full xl" style="background:#991b1b">Report damage</span>
  </div>
  <div class="tabbar"><div class="tb on"><i data-i="IconRooms"></i>Rooms</div><div class="tb"><i data-i="IconRequests"></i>Requests</div><div class="tb"><i data-i="IconChat"></i>Chat</div></div>
  <div class="overlay sheet-o">
    <div class="modal sheet">
      <div class="mh row between top"><div><div class="mh-t">Report damage</div><div class="mh-s">Room 214</div></div><span class="t18 mut"><i data-i="x"></i></span></div>
      <div class="mb">
        <div class="field"><div class="lbl">Type of damage *</div><div class="inp sel" data-pin="A" data-at="in">Bathroom</div></div>
        <div class="field"><div class="lbl">Description *</div><div class="inp ta" data-pin="B" data-at="in">Shower head drips, the holder is loose</div></div>
        <div class="field"><div class="lbl">Photo (optional)</div><div class="row"><span class="btn out" data-pin="C" data-at="r">Take or choose photo</span></div><div class="t12 mut">A photo is optional, but helps maintenance assess the damage.</div></div>
      </div>
      <div class="mf sticky"><span class="btn xl" data-pin="D" data-at="r">Submit report</span><span class="btn out" style="margin-left:28px">Cancel</span></div>
    </div>
  </div>
</div>
---
A: Where the damage is, for example bathroom, furniture or electrical.
B: What is broken, and exactly where.
C: Opens the camera.
D: Sends the report to maintenance.
```

> **Tip:** In the photo, show the damage and a little of what is around it. Then maintenance sees right away where to go.

## Reporting damage at reception

If a guest tells you about damage, you enter it through the team chat:

1. **Open the chat.** In the left sidebar, click «Chat».
2. **Open the report form.** At the bottom, next to the message field, click the pencil icon. «Maintenance report» opens.
3. **Choose the room.** Type the room number in the search field (A) and check the room in the field below.
4. **Fill in and send.** Choose the «Type of damage» (B), describe the damage and click «Submit report» (C).

```screen
title: A maintenance report from the team chat
url: /r/chat
width: 1040
height: 600
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Guests</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra on"><i data-i="AreaIconInbox"></i>Chat</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Shift</div>
  </nav>
  <main class="mn"><header class="hd"><div><div class="hd-t">Chat</div></div></header><div class="bd"></div></main>
  <div class="overlay" style="align-items:flex-start;padding-top:16px">
    <div class="modal" style="width:470px">
      <div class="mh row between top"><div><div class="mh-t">Maintenance report</div><div class="mh-s">Room, type, description and photo — shows for technicians and in chat.</div></div><span class="t18 mut"><i data-i="x"></i></span></div>
      <div class="mb" style="gap:12px">
        <div class="field"><div class="lbl">Room</div><div class="inp focus" data-pin="A" data-at="in">305</div><div class="inp sel">305</div></div>
        <div class="field"><div class="lbl">Type of damage *</div><div class="inp sel" data-pin="B" data-at="in">Curtains</div></div>
        <div class="field"><div class="lbl">Description *</div><div class="inp ta" style="min-height:64px">Guest reports: left curtain rail is hanging down</div></div>
        <div class="field"><div class="lbl">Photo (optional)</div><div class="row"><span class="btn out">Take or choose photo</span></div></div>
      </div>
      <div class="mf sticky"><span class="btn" data-pin="C" data-at="r">Submit report</span><span class="btn out" style="margin-left:28px">Cancel</span></div>
    </div>
  </div>
</div>
---
A: Search for the room here.
B: Where the damage is.
C: Sends the report to maintenance and to the chat.
```

> **Important:** Here too, a room is already in the field when the form opens. Check it before you send the report.

## Viewing reports at reception

Under «Rooms» › «Damage reports» you see all reports with their photos. The number in the left sidebar counts the open ones. With «Filter by status» you only see reports with one status, for example only «Reported». You can also change the status here yourself, for example when a guest says that something works again.

## Handling reports

For maintenance: «Maintenance» lists all open reports, newest first.

1. **Open the list.** Tap «Maintenance» at the bottom.
2. **Acknowledge.** When you have seen a report, set it to «Acknowledged» (B). Then everyone knows that someone is taking care of it.
3. **Resolve.** When the damage is fixed, set the report to «Resolved». It disappears from the list.

```screen
title: The «Maintenance» page on a technician's phone
device: phone
url: /t/maintenance
---
<div class="ph-app">
  <div class="ph-hd"><div><div class="ph-logo">prize<small>BY RADISSON</small></div><div class="ph-user">Luca Meier</div></div><div class="row g8"><span class="sq"><i data-i="IconBell"></i></span><span class="lang">EN</span></div></div>
  <div class="ph-bd">
    <div><div class="t20 b">Maintenance</div><div class="t14 mut mt4">Open damage reports from housekeeping, supervisors, and reception — newest first.</div></div>
    <div class="field"><div class="flbl">Status</div><div class="inp sel" data-pin="A" data-at="in">Open</div></div>
    <div class="card" style="padding:0;overflow:hidden">
      <div style="height:120px;background:linear-gradient(135deg,#3a4556,#1f2937)"></div>
      <div style="padding:12px">
        <div class="flbl">Bathroom</div>
        <div class="t14 b mt4">Shower head drips, the holder is loose</div>
        <div class="t12 mut mt8">Room 214 · Maria Lopez · 13/12/2026, 10:58</div>
        <div class="inp sel mt12" data-pin="B" data-at="in">Reported</div>
      </div>
    </div>
    <div class="card" style="padding:12px">
      <div class="flbl">Curtains</div>
      <div class="t14 b mt4">Left curtain rail torn out of the ceiling</div>
      <div class="t12 mut mt8">Room 305 · Ana Petrovic · 13/12/2026, 09:31</div>
    </div>
  </div>
  <div class="tabbar"><div class="tb on"><i data-i="IconMaintenance"></i>Maintenance</div><div class="tb"><i data-i="IconRooms"></i>Rooms</div><div class="tb"><i data-i="IconChat"></i>Chat</div></div>
</div>
---
A: Shows «Open», «Resolved» or «All» reports.
B: The status of the report. You change it here.
```

In the team chat, each damage report appears as a card. There you find the same three buttons «Reported», «Acknowledged» and «Resolved», so you can change the status there too.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| A red message appears below the form. | Check that the «Description» is filled in. If that does not help, tell your supervisor. |
| The «Report damage» button is missing in the room. | Tell your supervisor. They report the damage for you. |
| The photo is missing in the report. | You cannot add a photo later. Make a new report with a photo and set the old one to «Resolved». |
| A report was set to «Resolved» by mistake. | Set it back to «Acknowledged». It appears in the list again. |

## Frequently asked questions

### Is the room blocked when I report damage?

No. The report does not change anything about the room. If the room must be blocked, tell your supervisor (see ZIM-08).

### Can I change or delete a report?

No. If something is wrong, write a new report and set the old one to «Resolved».

### Does the guest see the report?

No. Only the team sees damage reports.
