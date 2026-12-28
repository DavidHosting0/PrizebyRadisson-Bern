---
code: SRV-03
title: Damage reports
subtitle: If something in a room is broken, you report it with a photo. Maintenance sees the report right away, acknowledges it and reports when the damage is fixed.
topic: service
audience: Room attendants, Maintenance, Reception, Housekeeping
where: Phone, in the room › «Report damage»; Maintenance: «Maintenance»; Reception: Left sidebar › «Rooms» › «Damage reports»
device: Phone for room attendants and maintenance, Computer for reception
version: 1.0
updated: 2026-12-29
keywords: damage, damage report, report damage, broken, defect, faulty, repair, maintenance, maintenance report, technician, furniture, curtains, bathroom, electrical, window, door, floor, wall, photo, translation, translated, show original, Reported, Acknowledged, Resolved, team chat
related: SRV-02, ZIM-03, ZIM-08, GRU-03
---

If something in a room is broken, you report the damage with a photo. Maintenance sees the report right away on their phones and in the team chat. They acknowledge the report and set it to «Resolved» when everything is repaired.

## In short

- Room attendants and housekeeping supervisors report damage right in the room, on their phones.
- Reception reports damage through the team chat.
- Everyone reads the description in their own language. PrizeBern translates it.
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
2. **Choose the type.** Tap the «Type of damage» (A), for example «Bathroom» or «Furniture».
3. **Describe.** Write in your language what is broken and where (B).
4. **Take a photo.** Tap «Take photo» (C). If you already took one, use «Choose photo».
5. **Send.** Tap «Submit report» (D). “Maintenance report created” appears.

```screen
title: «Report damage» on a room attendant's phone
device: phone
url: /h/room/214
height: 840
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">ML</span><div>Maria Lopez<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="ph-bd" style="gap:24px">
    <div class="row g12"><span class="back"><i data-i="chevron-left"></i></span><div><div class="t24 b">Room 214</div><span class="bdg s-dirty mt4">Dirty</span></div></div>
    <div class="col g12">
      <span class="btn red full xl">Report lost &amp; found</span>
      <span class="btn wine full xl">Report damage</span>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab"><i data-i="DuoService"></i>Requests</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
  <div class="overlay sheet-o">
    <div class="modal sheet" style="border-radius:22px 22px 0 0">
      <div class="mh row g12" style="padding:14px 18px 13px"><span class="mh-badge"><i data-i="DuoWrench"></i></span><div class="grow"><div class="mh-t">Report damage</div><div class="mh-s">Room 214</div></div><span class="t18 mut"><i data-i="x"></i></span></div>
      <div class="mb" style="padding:16px 18px 20px">
        <div class="field"><div class="lbl" data-pin="A" data-at="in">Type of damage</div><div class="picks tiles"><span><i data-i="DuoArmchair"></i>Furniture</span><span><i data-i="DuoCurtains"></i>Curtains</span><span><i data-i="DuoHanger"></i>Fixtures &amp; fittings</span><span><i data-i="DuoWall"></i>Wall / ceiling</span><span><i data-i="DuoRug"></i>Floor</span><span><i data-i="DuoDoor"></i>Window / door</span><span class="on"><i data-i="DuoBathtub"></i>Bathroom</span><span><i data-i="DuoPlug"></i>Electrical / appliance</span><span><i data-i="DuoDots"></i>Other</span></div></div>
        <div class="field"><div class="lbl">Description</div><div class="inp ta" data-pin="B" data-at="in">Shower head drips, the holder is loose</div></div>
        <div class="field"><div class="lbl">Photo (optional)</div><div class="picks two"><span class="dash g8" style="padding-right:20px" data-pin="C" data-at="tr"><i data-i="DuoCamera"></i>Take photo</span><span class="dash g8"><i data-i="DuoImage"></i>Choose photo</span></div></div>
      </div>
      <div class="mf sticky" style="padding:12px 18px 14px;background:none"><span class="btn out xl">Cancel</span><span class="btn xl" style="flex:1" data-pin="D" data-at="tr">Submit report</span></div>
    </div>
  </div>
</div>
---
A: What is broken. Tap a tile.
B: What exactly is broken, and where.
C: Opens the camera.
D: Sends the report to maintenance.
```

> **Tip:** In the photo, show the damage and a little of what is around it. Then maintenance sees right away where to go.

## Reporting damage at reception

If a guest tells you about damage, you enter it through the team chat:

1. **Open the chat.** In the left sidebar, click «Chat».
2. **Open the report form.** At the bottom, next to the message field, click the wrench icon. «Maintenance report» opens.
3. **Choose the room.** Type the room number (A). Or click the floor (B) and then the room.
4. **Fill in and send.** Choose the «Type of damage» (C), describe the damage and click «Submit report» (D).

```screen
title: A maintenance report from the team chat
url: /r/chat
width: 1040
height: 772
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Guests</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra on"><i data-i="IconChat"></i>Chat</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Shift</div>
  </nav>
  <main class="mn"><header class="hd"><div><div class="hd-t">Chat</div></div></header><div class="bd"></div></main>
  <div class="overlay" style="align-items:flex-start;padding-top:16px">
    <div class="modal" style="width:470px">
      <div class="mh row g12" style="padding:14px 20px 13px"><span class="mh-badge"><i data-i="DuoWrench"></i></span><div class="grow"><div class="mh-t">Maintenance report</div><div class="mh-s">Goes to the technicians and the chat</div></div><span class="t18 mut"><i data-i="x"></i></span></div>
      <div class="mb" style="gap:12px">
        <div class="field"><div class="lbl">Room</div><div class="inp focus" data-pin="A" data-at="in">305</div><div data-pin="B" data-at="r"><div class="floors"><i>Floor</i><span>−1</span><span>0</span><span>1</span><span>2</span><span class="on">3</span><span>4</span><span>5</span><span>6</span><span>7</span></div></div></div>
        <div class="field"><div class="lbl" data-pin="C" data-at="in">Type of damage</div><div class="picks tiles"><span><i data-i="DuoArmchair"></i>Furniture</span><span class="on"><i data-i="DuoCurtains"></i>Curtains</span><span><i data-i="DuoHanger"></i>Fixtures &amp; fittings</span><span><i data-i="DuoWall"></i>Wall / ceiling</span><span><i data-i="DuoRug"></i>Floor</span><span><i data-i="DuoDoor"></i>Window / door</span><span><i data-i="DuoBathtub"></i>Bathroom</span><span><i data-i="DuoPlug"></i>Electrical / appliance</span><span><i data-i="DuoDots"></i>Other</span></div></div>
        <div class="field"><div class="lbl">Description</div><div class="inp ta" style="min-height:64px">Guest reports: left curtain rail is hanging down</div></div>
        <div class="field"><div class="lbl">Photo (optional)</div><div class="picks" style="display:block"><span class="dash g8"><i data-i="DuoImage"></i>Choose a photo or drop it here</span></div></div>
      </div>
      <div class="mf sticky"><span class="btn out">Cancel</span><span class="btn" style="flex:1" data-pin="D" data-at="tr">Submit report</span></div>
    </div>
  </div>
</div>
---
A: Type the room number here.
B: Shows all rooms on one floor.
C: What is broken.
D: Sends the report to maintenance and to the chat.
```

> **Tip:** A green check mark appears behind the room number as soon as the room is found.

## Viewing reports at reception

Under «Rooms» › «Damage reports» you see all reports with their photos. The number in the left sidebar counts the open ones. With «Filter by status» you only see reports with one status, for example only «Reported». You can also change the status here yourself, for example when a guest says that something works again.

## Reading reports in your language

If someone writes in another language, PrizeBern translates the description by itself. Below it you then see “Translated by AI”. With «Show original» you see what the person wrote.

This is the case for new reports, in the team chat and in the lists. Older reports stay the way they were written.

## Handling reports

For maintenance: «Maintenance» lists all open reports, newest first.

1. **Open the list.** Tap «Maintenance» at the bottom.
2. **Acknowledge.** When you have seen a report, set it to «Acknowledged» (B). Then everyone knows that someone is taking care of it.
3. **Resolve.** When the damage is fixed, set the report to «Resolved». It disappears from the list.

```screen
title: The «Maintenance» page on a technician's phone
device: phone
url: /t/maintenance
height: 840
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">LM</span><div>Luca Meier<small>Technician</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="ph-bd" style="gap:14px">
    <div><div class="t20 b">Maintenance</div><div class="t14 mut mt4">Open damage reports from housekeeping, supervisors, and reception — newest first.</div></div>
    <div class="field"><div class="flbl">Status</div><div class="inp sel" data-pin="A" data-at="in">Open</div></div>
    <div class="card" style="padding:0;overflow:hidden">
      <div style="height:110px;background:linear-gradient(135deg,#3a4556,#1f2937)"></div>
      <div style="padding:12px">
        <div class="flbl">Bathroom</div>
        <div class="t14 m mt4">Shower head drips, the holder is loose</div>
        <div class="t12 mut mt8">Room 214 · Cleaner · Maria Lopez · 13/12/2026, 10:58:00</div>
        <div class="inp sel mt12" data-pin="B" data-at="in">Reported</div>
      </div>
    </div>
    <div class="card" style="padding:0;overflow:hidden">
      <div style="padding:12px">
        <div class="flbl">Curtains</div>
        <div class="t14 m mt4">Left curtain rail torn out of the ceiling</div>
        <div class="t12 mut mt8">Room 305 · Cleaner · Ana Petrovic · 13/12/2026, 09:31:00</div>
        <div class="inp sel mt12">Reported</div>
      </div>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab on"><i data-i="DuoWrench"></i>Maintenance</div><div class="fo-tab"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab"><i data-i="DuoRack"></i>Rack</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: Shows «Open», «Resolved» or «All» reports.
B: The status of the report. You change it here.
```

In the team chat, each damage report appears as a card. There you see how far it has got, and move it on with «Acknowledge» and then «Mark done».

## If something goes wrong

| Problem | What you do |
| --- | --- |
| There is a red message in the form. | Something is still missing there, for example the «Type of damage». Fill it in and send again. |
| The description is not in your language. | Wait a moment, the translation takes a few seconds. |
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
