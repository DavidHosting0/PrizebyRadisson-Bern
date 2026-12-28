---
code: GRU-01
title: Signing in and finding your way
subtitle: How to sign in to PrizeBern and find your way around on the computer, the tablet and the phone.
topic: grundlagen
audience: Reception, Housekeeping, Kitchen, Maintenance
where: prizebern.com
device: Computer, Tablet, Phone
version: 1.0
updated: 2026-12-28
keywords: sign in, log in, login, password, username, e-mail, sign out, log out, sidebar, areas, navigation, search, Ctrl+K, language, English, notifications, bell, profile photo, Profile & settings, Mobile view, Desktop view, light view, dark view, light mode, dark mode, install app, home screen, push
related: GRU-03, GST-01, GST-03
---

PrizeBern is the hotel's website for reception, housekeeping, kitchen and maintenance. You sign in with your e-mail address and go straight to your work area. This guide shows how to sign in and where to find things.

## In short

- You sign in on prizebern.com with your e-mail address and your password.
- On the computer, you open an area in the left sidebar and choose a page below it.
- On the phone and the tablet, you change pages with the bar at the bottom.
- The bell with your notifications is always at the top right.

## Where you use PrizeBern

PrizeBern runs in the browser. You do not need to install anything. How the pages look depends on the device:

| Device | Who mostly works with it | How you change pages |
| --- | --- | --- |
| Computer | Reception, supervisors | Left sidebar |
| Tablet | Kitchen | Bar at the bottom, in the middle |
| Phone | Housekeeping, maintenance | Bar at the bottom |

## Signing in

1. **Open the page.** Open prizebern.com in the browser. You see the sign-in page.
2. **Enter your e-mail address.** Type your e-mail address in the «Username» field (A).
3. **Enter your password.** Type your password in the «Password» field.
4. **Sign in.** Click «Sign in» (C). You land on the first page of your area.

```screen
title: The PrizeBern sign-in page
url: /login
width: 1100
height: 600
---
<div class="row" style="min-height:600px;align-items:stretch">
  <div style="width:44%;flex:none;padding:40px;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(0deg,#1a2332 0%,rgba(26,35,50,.8) 45%,rgba(26,35,50,.45) 100%),linear-gradient(135deg,#6b7f99 0%,#3c4e66 45%,#25344a 100%)">
    <div class="ph-logo">prize<small>BY RADISSON</small></div>
    <div><div style="font-size:32px;font-weight:600;line-height:1.2;color:#fff">Prize by Radisson Bern</div><div class="t16 mut mt16" style="max-width:340px;line-height:1.5">Staff sign-in for housekeeping, reception, and operations.</div></div>
    <div class="t12 mut">Secure access for authorized personnel only.</div>
  </div>
  <div class="grow" style="background:var(--pn);display:flex;align-items:center;justify-content:center">
    <div style="width:400px">
      <div class="t13 b mut" style="letter-spacing:.14em;text-transform:uppercase">Beta</div>
      <div style="font-size:26px;font-weight:600;color:#fff;margin-top:24px">Sign in</div>
      <div class="t14 mut mt8">Welcome back</div>
      <div class="field" style="margin-top:32px"><span class="t14 mut">Username</span><div class="inp" data-pin="A" data-at="in" style="min-height:48px;background:rgba(255,255,255,.05)">lea.beispiel@example.com</div></div>
      <div class="field" style="margin-top:20px"><span class="t14 mut">Password</span><div class="inp" style="min-height:48px;background:rgba(255,255,255,.05);letter-spacing:.2em">••••••••</div></div>
      <div class="row between" style="margin-top:20px"><span class="chk on mut" data-pin="B" data-at="l">Remember username</span><span class="t14" style="color:rgba(148,163,184,.7)">Contact admin for access</span></div>
      <span class="btn full" data-pin="C" data-at="in" style="min-height:50px;margin-top:24px">Sign in</span>
      <div class="t12 mut" style="margin-top:24px;text-decoration:underline">Install the app on your phone</div>
    </div>
  </div>
</div>
---
A: Your e-mail address goes here.
B: Remembers your e-mail address on this device.
C: Signs you in.
```

> **Tip:** With «Remember username» (B), your e-mail address is already in the field next time. PrizeBern does not remember your password.

## On the computer: the left sidebar

On the computer, reception and the supervisors work with the left sidebar. It lists all areas one below the other. The pages of an area open directly below it.

```screen
title: The reception sidebar with the «Guests» area open
url: /r/arrivals
cover: yes
width: 1200
height: 700
---
<div class="fo-shell">
  <aside class="fo-side">
    <div class="fo-brand"><span class="fo-logo"></span><span class="fo-ghost" data-pin="C" data-at="r"><i data-i="DuoSidebar"></i></span></div>
    <div class="fo-list">
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoStart"></i></span><span class="fo-label">Home</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoChat"></i></span><span class="fo-label">Chat</span></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="AreaIconForecast"></i></span><span class="fo-label">Forecast</span></div>
      <div class="fo-gap"></div>
      <div class="fo-area is-here is-open" data-pin="A" data-at="r"><span class="fo-tile"><i data-i="DuoGuests"></i></span><span class="fo-label">Guests</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-pages" data-pin="B" data-at="r"><div class="fo-page on"><span class="fo-label">Arrivals</span><span class="fo-count is-info">8</span></div><div class="fo-page">Room suggestions</div><div class="fo-page"><span class="fo-label">In house</span><span class="fo-count is-info">64</span></div><div class="fo-page">Reservations</div></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoArrivalCheck"></i></span><span class="fo-label">Arrival Check</span></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoTicket"></i></span><span class="fo-label">BernTicket</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-gap"></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoService"></i></span><span class="fo-label">Service</span><span class="fo-count is-urgent">3</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoRooms"></i></span><span class="fo-label">Rooms</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoShift"></i></span><span class="fo-label">Shift</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-gap"></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoGuides"></i></span><span class="fo-label">Guides</span></div>
    </div>
    <div class="fo-foot">
      <div class="fo-desk" data-pin="D" data-at="r"><p>Mon, Dec 28 · Morning shift</p><div><span><b>8</b>Arrivals</span><span><b>11</b>Departures</span><span><b>64</b>In house</span></div></div>
      <div class="fo-user" data-pin="E" data-at="r"><span class="fo-photo">LB</span><span class="fo-label">Lea Beispiel<small>Reception</small></span><span class="fo-ghost"><i data-i="DuoSettings"></i></span><span class="fo-ghost"><i data-i="DuoSignOut"></i></span></div>
    </div>
  </aside>
  <main class="mn">
    <div class="fo-bar" style="padding:26px 24px 2px 56px"><div class="fo-bar-title"><span class="fo-tile is-here"><i data-i="DuoGuests"></i></span><div><b>Arrivals</b><small>Last synced 07:42:10</small></div></div><span class="fo-tool fo-search" style="width:190px"><i data-i="DuoSearch"></i><span class="fo-label">Search guest, room, or page…</span></span><span class="fo-tool lang2"><span class="flag en"></span>EN<i data-i="CaretRight" class="fo-caret"></i></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoPhone"></i></span><span class="fo-tool"><i data-i="DuoBell"></i><span class="fo-count">4</span></span><span class="btn">Sync now</span></div>
    <div class="bd" style="padding-left:56px">
      <div class="row g12"><div class="card" style="min-width:112px;padding:12px 16px"><div class="flbl">Arrivals</div><div class="t24 b white mt4">8</div></div><div class="card" style="min-width:112px;padding:12px 16px"><div class="flbl">In list</div><div class="t24 b white mt4">8</div></div></div>
      <div class="card flush mt24">
        <div style="padding:12px 16px;border-bottom:1px solid var(--bd6)"><div class="inp ph" style="min-height:40px">Guest, res. no., room…</div></div>
        <table class="tbl">
          <thead><tr><th>Guest</th><th>Res.</th><th>Room</th><th>Arr. / Dep.</th><th>Type</th></tr></thead>
          <tbody>
            <tr><td>Anna Keller</td><td>0178123401</td><td style="color:#fff">208</td><td>2026-12-28 → 2026-12-30</td><td>Standard</td></tr>
            <tr><td>Emma Fischer</td><td>0178123402</td><td style="color:#fff">315</td><td>2026-12-28 → 2026-12-29</td><td>Standard</td></tr>
            <tr><td>Jonas Weber</td><td>0178123403</td><td style="color:#fff">—</td><td>2026-12-28 → 2026-12-31</td><td>Corner</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: The areas. A red number means: something urgent is open here.
B: The pages of the open area.
C: Folds the sidebar and opens it again.
D: Date, shift and today's numbers. Click «Arrivals» or «In house» to open the list.
E: The gear for «Profile & settings» and, on the far right, «Sign out».
```

How to work with the sidebar:

- **Open an area.** Click an area (A). Its pages open below it. If an area has no arrow, for example «Chat», its page opens straight away.
- **Choose a page.** Click a page (B). The highlighted row is the page you are looking at.
- **Make more space.** The button at the top next to the logo (C) folds the sidebar. Then you only see the icons of the areas.
- **Open your profile.** The gear next to your name (E) opens «Profile & settings» for your profile photo and the Chrome extension (see GST-03).
- **Sign out.** Click the icon with the arrow at the bottom right of the sidebar (E).

You only see the areas you need for your work. Reception has these:

| Area | What you find there |
| --- | --- |
| «Home» | Today's overview and what is happening in Bern |
| «Chat» | Messages within the team |
| «Forecast» | Rooms and guests for the coming weeks |
| «Guests» | Arrivals, guests in house and reservations (see GST-01) |
| «Arrival Check» | Checking reservations before arrival (see GST-02) |
| «BernTicket» | Tickets for guests |
| «Service» | Guest wishes and concerns |
| «Rooms» | Room status, floor plan and damage |
| «Puzzel» | Guest e-mails from Puzzel |
| «Shift» | Handover, tasks and roster |
| «Guides» | Guides like this one |
| «Reviews» | What guests write about the hotel |
| {orange} «Backup» | At the very bottom, only appears when EMMA is down (see GST-05) |

The supervisors have the same sidebar with the areas «Home», «Chat», «Forecast», «Board», «Cleaning», «Rooms», «Service» and «Team». «Standards» is at the very bottom. On the board, the sidebar folds by itself to give you more space.

## At the top of every page

On the computer, you find the same buttons at the top of every page.

```screen
title: The buttons at the top of the page
url: /r/arrivals
width: 1000
height: 114
---
<div class="fo-bar"><div class="fo-bar-title"><span class="fo-tile is-here"><i data-i="DuoGuests"></i></span><div><b>Arrivals</b><small>Last synced 07:42:10</small></div></div><span class="fo-tool fo-search" style="width:278px" data-pin="A" data-at="b"><i data-i="DuoSearch"></i><span class="fo-label">Search guest, room, or page…</span></span><span class="fo-tool lang2" data-pin="B" data-at="b"><span class="flag en"></span>EN<i data-i="CaretRight" class="fo-caret"></i></span><span class="fo-tool" data-pin="C" data-at="b"><i data-i="DuoSun"></i></span><span class="fo-tool" data-pin="D" data-at="b"><i data-i="DuoPhone"></i></span><span class="fo-tool" data-pin="E" data-at="b"><i data-i="DuoBell"></i><span class="fo-count">4</span></span><span class="btn">Sync now</span></div>
---
A: Searches for guests, rooms and pages.
B: Changes the language.
C: Switches between light and dark view.
D: Shows PrizeBern like on the phone.
E: Your notifications.
```

- **Search (A).** Finds guests, rooms and pages. It is faster with **Ctrl + K**.
- **Language (B).** There are seven languages, including German and English.
- **Light or dark (C).** The sun switches to the light view, the moon back to the dark view.
- **«Mobile view» (D).** Shows the pages like on the phone. «Desktop» in the menu takes you back (see “Reception and supervisors on the phone”).
- **Bell (E).** Shows you, for example, new requests or messages in the chat (see “The bell”).

## On the phone and the tablet

Housekeeping, maintenance and kitchen mostly work on the phone or the tablet. At the top you see your photo and your name, the language, the light or dark view and the bell. At the bottom you change pages with the buttons.

```screen
title: PrizeBern on the phone in housekeeping
device: phone
url: /h
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user" data-pin="A" data-at="b"><span class="fo-photo">MM</span><div>Mira Muster<small>Cleaner</small></div></div><span class="fo-tool" data-pin="B" data-at="b"><span class="flag en"></span></span><span class="fo-tool" data-pin="C" data-at="b"><i data-i="DuoSun"></i></span><span class="fo-tool" data-pin="D" data-at="b"><i data-i="DuoBell"></i></span></div>
  <div class="hk-lists" style="padding-top:44px">
    <div>
      <div class="hk-h">My rooms<span class="hk-count">2</span></div>
      <div class="hk-hint">Tap to finish cleaning</div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile is-red"><i data-i="DuoRooms"></i></span><div><div class="hk-title">Room 204</div><div class="hk-line">Floor 2 · Anna Keller</div><div class="hk-labels"><span class="hk-label">Departure today</span><span class="hk-label is-green">Checked out</span></div></div><i data-i="CaretRight" class="hk-caret"></i></div>
        <div class="hk-row"><span class="hk-tile is-red"><i data-i="DuoRooms"></i></span><div><div class="hk-title">Room 207</div><div class="hk-line">Floor 2 · Jonas Weber</div><div class="hk-labels"><span class="hk-label">Departure today</span><span class="hk-label is-amber">Guest still in room</span></div></div><i data-i="CaretRight" class="hk-caret"></i></div>
      </div>
    </div>
    <div>
      <div class="hk-h">Restants<span class="hk-count">1</span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoCleaning"></i></span><div><div class="hk-title">Room 311</div><div class="hk-line">Floor 3 · Stayover / restant</div></div><div class="hk-actions"><span class="hk-button">No cleaning requested</span><span class="hk-button is-main">Done</span></div></div>
      </div>
    </div>
  </div>
  <div class="fo-tabs" data-pin="E" data-at="t"><div class="fo-tab on"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab"><i data-i="DuoService"></i>Requests</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: Your profile and «Sign out».
B: Changes the language.
C: Switches between light and dark view.
D: Your notifications.
E: The pages of your area.
```

How to sign out:

1. **Open your profile.** Tap your photo or your name (A) at the top. If you have no photo, you see your initials there.
2. **Sign out.** Tap «Sign out» at the bottom of the window.

Which buttons you see at the bottom depends on your work:

| Work | Buttons at the bottom |
| --- | --- |
| Housekeeping | «Rooms», «Requests», «Chat» |
| Maintenance | «Maintenance», «Rooms», «Rack», «Chat» |
| Kitchen | «Breakfast», «Forecast», «Chat» |
| Reception | «Requests», «Rooms», «Chat», «Lost & found» |
| Supervisors | «Rooms», «Tasks», «Rack», «Chat» |

## Reception and supervisors on the phone

On the phone you can reach all the pages you know from the computer. The most important ones are in the bar at the bottom, all others are in the menu.

1. **Turn on the phone view.** Tap «Mobile view» at the top. For reception, this is a phone icon. The phone remembers the view.
2. **Open the menu.** Tap the three lines at the top left.
3. **Choose a page.** Tap an area (A) and then the page.

```screen
title: The open reception menu on the phone
device: phone
url: /r/m/requests
---
<div style="position:relative;display:flex;background:#0d131c">
  <div class="fo-menu">
    <div class="fo-brand"><span class="fo-logo"></span><span class="fo-ghost"><i data-i="IconX"></i></span></div>
    <div class="fo-list">
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoStart"></i></span><span class="fo-label">Home</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoChat"></i></span><span class="fo-label">Chat</span></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="AreaIconForecast"></i></span><span class="fo-label">Forecast</span></div>
      <div class="fo-gap"></div>
      <div class="fo-area" data-pin="A" data-at="r"><span class="fo-tile"><i data-i="DuoGuests"></i></span><span class="fo-label">Guests</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoArrivalCheck"></i></span><span class="fo-label">Arrival Check</span></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoTicket"></i></span><span class="fo-label">BernTicket</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-gap"></div>
      <div class="fo-area is-here"><span class="fo-tile"><i data-i="DuoService"></i></span><span class="fo-label">Service</span><span class="fo-count is-urgent">3</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoRooms"></i></span><span class="fo-label">Rooms</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoShift"></i></span><span class="fo-label">Shift</span><i data-i="CaretRight" class="fo-caret"></i></div>
      <div class="fo-gap"></div>
      <div class="fo-area"><span class="fo-tile"><i data-i="DuoGuides"></i></span><span class="fo-label">Guides</span></div>
      <div class="fo-desk"><p>Mon, Dec 28 · Morning shift</p><div><span><b>8</b>Arrivals</span><span><b>11</b>Departures</span><span><b>64</b>In house</span></div></div>
    </div>
    <div class="fo-foot">
      <div class="fo-menu-tools" data-pin="B" data-at="r"><span class="fo-tool"><i data-i="DuoSun"></i>Light</span><span class="fo-tool"><span class="flag en"></span>English</span><span class="fo-tool"><i data-i="DuoDesktop"></i>Desktop</span></div>
      <div class="fo-user" data-pin="C" data-at="r"><span class="fo-photo">LB</span><span class="fo-label">Lea Beispiel<small>Reception</small></span><span class="fo-ghost"><i data-i="DuoSettings"></i></span><span class="fo-ghost"><i data-i="DuoSignOut"></i></span></div>
    </div>
  </div>
  <div class="fo-top" style="position:absolute;top:0;right:0;opacity:.45"><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
</div>
---
A: The same areas as on the computer.
B: Light or dark view, the language and «Desktop» for the view like on the computer.
C: Your profile and «Sign out».
```

## The bell

The number on the bell shows how many notifications you have not read yet. Click the bell to open the list.

- **«Tasks».** Requests, damage reports, found items and announcements.
- **«Chat».** Messages from the team chat.

Click a notification and PrizeBern jumps straight to the entry and highlights it for a moment. After 30 days, a notification disappears from the bell by itself.

## Getting the app on your phone

On the phone you can put PrizeBern on the home screen like an app. Then it opens without the browser bar, and you get notifications with sound.

- **iPhone.** Open prizebern.com in Safari and sign in. Tap «Share» (square with an arrow) and then «Add to Home Screen».
- **Android.** Open prizebern.com in Chrome. Tap «Install now» in the banner, or «Install app» in the ⋮ menu.

After that, a banner with «Enable notifications» appears at the top. Tap it and allow the notifications. Use ✕ to close the banner. If notifications are still off after a week, it comes back.

> **Note:** On the iPhone, sounds only come if you open PrizeBern from the home screen and allow the notifications there.

You can also find these steps on the sign-in page under «Install the app on your phone».

## If something goes wrong

| Problem | What you do |
| --- | --- |
| “Login failed. Check username and password.” | Check the e-mail address and whether Caps Lock is on. If it still does not work, ask an admin for a new password. |
| A message that the API cannot be reached. | Check the internet connection and reload the page. If the message stays, tell an admin. |
| The page shows only “Loading…” for a long time. | Reload the page. If that does not help, close the browser and open prizebern.com again. |
| An area or a page is missing. | You only see what you need for your work. If something is missing, ask your manager or an admin. |
| You get no notifications on the phone. | Put PrizeBern on the home screen as an app and allow the notifications there. If they are blocked, the banner at the top tells you where to allow them. |

## Frequently asked questions

### I forgot my password. What now?

An admin sets a new password for you. You cannot reset it yourself.

### Is my username my e-mail address?

Yes. In the «Username» field you type the e-mail address the admin used to create your account.

### Can I tick «Remember username» on a shared computer?

Yes. PrizeBern only remembers the e-mail address, not the password. Still, sign out when you leave the computer.

### The left sidebar only shows icons. What now?

Click the button below the logo at the top of the sidebar. Then it opens again.

### Do the others also see the light view when I turn it on?

No. Everyone chooses for themselves, even on a shared computer. PrizeBern remembers your choice on this device.

### Where do I change the language?

On the computer, use the language button at the top, for example «EN». On the phone and the tablet, tap the flag at the top right. For reception and supervisors on the phone, the language is at the bottom of the menu.
