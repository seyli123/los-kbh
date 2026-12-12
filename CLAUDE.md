# Missions

A personal, GTA-inspired errands app for Copenhagen, opened on an iPhone. Calendar
events, emails and reminders become missions on a dark city map. Finishing them earns
fake cash; overdue chores raise a wanted level.

- Live: https://seyli123.github.io/los-kbh/ (GitHub Pages, `main`, root folder)
- File overview and the mission JSON shape: `README.md`
- Setup steps for the owner: `SETUP.md`

## Status

| Phase | State |
| --- | --- |
| 1. App with sample data, on GitHub Pages | Built and live. The owner's test on a real iPhone is still to be reported |
| 2. Apps Script, its `SETUP.md` section, and the app's settings screen and fetch | **Next** |
| 3. iOS Shortcut guide and 8:00 notification guide | Not started |
| 4. Polish: animations, empty state, no location, offline | Not started |

Stop after each phase, say what to test on the phone, and wait for the owner.

## Rules

- **This repo is public.** Never commit secrets, the Apps Script URL, the key, real
  missions, or personal data (email addresses, home address, names from emails).
  Examples and sample data must be made up.
- **Commit with the GitHub noreply address.** Check `git config user.email` before the
  first commit in a new Codespace; it must end in `@users.noreply.github.com`.
- Free only. No paid services, no server, no build step, no npm dependencies in the app.
- Libraries come from a CDN with exact versions, plus an integrity hash where possible.
- Mission text will come from emails, so treat it as untrusted. Build markup with
  `html` from `js/html.js`, which escapes every value. Use `raw()` only for our own icons.
- Use relative URLs. The site is served from `/los-kbh/`, not the domain root.
- `source` is stored but never shown in the UI.

## What phase 1 built

- **Map:** MapLibre with our own small style on OpenFreeMap tiles, location arrow,
  icon blips, red pulse on overdue ones, dashed waypoint line, detail card.
- **Missions:** the day in chapters, with check, undo, and the same detail card.
- **Game:** cash, wanted stars and the "MISSION PASSED" banner. Progress is in
  `localStorage`.
- **Data:** ten made-up missions from `js/sample-data.js`, dated relative to today and
  given new ids each day.

`loadMissions()` in `js/missions.js` is the only place missions come from. Phase 2
replaces its body; the rest of the app shouldn't need to know.

There is no settings screen yet. It was left for phase 2, when there is a URL to enter.

## Decisions

- **MapLibre 5.24.1, not 6.x.** Version 6 is ESM-only with a separate worker file, which
  is fragile to load from a CDN on another origin. The library is loaded by `js/map.js`
  at runtime, so the Missions tab works even if the map can't load.
- **Two overdue samples** (laundry, kitchen), so the demo starts at 2 stars.
- **Completed missions** leave the map but stay in the list, crossed out, with undo.
  Undo takes the cash back.
- **Tapping MAP while on the map** recentres on the owner. This replaces a locate button,
  to keep the map clean.
- **Tapping a row** opens the card over the list. Switching to MAP then keeps the card
  open and shows the route.
- **Other blips dim** while one is selected, because they bunch up on long routes.
- **Heading** comes from GPS only, so the arrow turns only while moving. The compass would
  need an extra permission prompt on iOS.
- **No location:** no arrow and no line, and the card says "Location is off". We don't
  pretend the owner is somewhere they aren't.
- **Travel time** is straight-line distance × 1.3 at 15 km/h by bike. Under 500 m it
  becomes walking; past 90 minutes it shows km. Settings are in `js/config.js`.
- **The small (i) on the map** is the OpenStreetMap credit its licence requires. It folds
  away after 5 seconds. Don't remove it.
- **The app trusts the `overdue` flag** in the data and doesn't work it out itself.
- **Tab bar** is 84px including the iPhone's bottom safe area.

## Next: phase 2

Build:

1. `apps-script/Code.gs`: one file to paste into script.google.com, as described under
   "Data pipeline" in the brief.
2. A `SETUP.md` section: create the project, set the secret key in Script Properties,
   deploy as a web app, run the first authorisation, add the 30-minute trigger, test it.
3. In the app: a first-run settings screen for the URL and key (saved in `localStorage`),
   a way to reopen it, fetching missions, showing the cached result first, and JSONP if
   plain `fetch` fails. Keep the sample data as a demo mode.

Decide or check along the way:

- **Cash:** the owner's balance includes cash from sample missions. Suggest starting from
  $0 when real data is connected.
- **Overdue:** suggest counting only unfinished reminders and unpaid bills, not
  appointments whose time has passed.
- **Stable ids:** derive them from the Gmail, calendar or reminder id. If ids change
  between syncs, finished missions come back.
- **Duplicates:** the same appointment can be in both Gmail and the calendar.
- **Script Properties are small** (about 9 KB per value, 500 KB in total). Split or trim
  what's stored, and drop old entries.
- **Dates:** set the script's time zone to Europe/Copenhagen.
- **CORS:** Apps Script redirects to another Google domain. Test a plain GET from the live
  Pages site, with no custom headers, before relying on it.
- **Nominatim:** at most 1 request per second, cached, with an identifying User-Agent.
  Check that Apps Script really sends the one we set. Don't put the owner's email in it.
- **Redeploying:** edit the existing deployment and pick a new version. A new deployment
  gets a new URL.
- **Wrong or missing key:** reject in both `doGet` and `doPost`, and return no data.

For phase 3: the Shortcut opens the app in Safari. A web app added to the home screen
keeps separate storage from Safari, so the owner should stick to one of them.

## Testing

Run `python3 -m http.server 8000` and open port 8000. Phase 1 was checked with Playwright
in WebKit and Chromium, installed outside the repo, at 375×553, 393×659 and 440×800, with
a simulated location. Cases covered: location denied, being far from Copenhagen, the map
blocked, reload, undo, and HTML in mission text.

Pages can take up to 10 minutes to show a push, because browsers cache the files.

## Original brief

The owner's brief in full. Two personal details are made generic because the repo is
public: where the owner lives, and the name in the haircut example.

> You're building "Missions", a personal GTA-style errands app for me. I live in
> Copenhagen. It's a web app I open on my iPhone. My calendar events, emails and reminders
> become "missions" on a dark, stylised map of Copenhagen. I earn fake cash for finishing
> them, and I get a wanted level when chores are overdue.
>
> ### Hard constraints
> - 100% free. No paid services, no Apple developer account, no n8n, no servers of our own.
> - I'm working in GitHub Codespaces. Host the app on GitHub Pages from this repo.
> - Keep it simple: plain HTML, CSS and JS with ES modules, and no build step, so Pages
>   serves the repo as-is. Libraries only from a CDN, with exact versions.
> - Never commit secrets or my personal data. The repo may be public.
> - Build in phases (below). Stop after each phase, tell me what to test on my phone, and
>   wait for me.
>
> ### Look and feel (match this closely)
> - Dark night-city theme. Background #0d0a14, cards #18121f, borders #2e2540, text
>   #f5f0ff, muted text #b3a8c4.
> - Fonts (Google Fonts): Anton for big headings and numbers, Inter for everything else.
>   Don't use any Rockstar or GTA logos, fonts or assets. The style is original and only
>   inspired by them.
> - Cash in green #6dff9a (Anton), top right. Below it, 5 wanted stars: filled #ffd23d,
>   empty outline #4a3f5c.
> - Two tabs in a bottom bar (84px tall, frosted dark): MAP and MISSIONS. The active tab is
>   a pink #ff5c9d pill with dark text. MISSIONS has a small pink badge with the number of
>   missions left.
> - When I complete a mission, a centred "MISSION PASSED" banner shows for about 2 seconds:
>   Anton, orange #ffae6b, with the mission title and "+$350" in green.
> - Touch targets at least 44px. It should look and feel like a native app at phone width.
>
> #### MAP tab (home screen)
> - A full-screen dark vector map of Copenhagen. Use MapLibre GL JS with OpenFreeMap tiles
>   (free, no API key), and restyle it to match the theme: water #1a2a46, parks #17271f,
>   roads #2e2540, small muted uppercase district labels.
> - Top-left: "KØBENHAVN" (Anton, 32px) with the date below it in small orange caps.
>   Top-right: cash and stars. Add a dark gradient behind this header so it stays readable.
> - My real location shows as a white arrow, using navigator.geolocation (watchPosition)
>   and the heading when available. Centre the map on me when it opens.
> - Each mission that has a location is a round blip with an ICON for what the errand is,
>   not where it came from. The blip is 32px with a dark 16px stroke icon on a coloured
>   circle. Overdue blips pulse red.
> - No legend and no "tap a blip" hint. Keep it super clean.
> - Tap a blip: the blip grows with a white ring, a dashed purple (#b46bff) waypoint line
>   runs from me to it, and a popup card slides up above the tab bar with:
>   - icon + category name (e.g. BARBER) in its colour, the title (Anton 26px), and the
>     time/area line
>   - two boxes: COST (e.g. "≈ 350 kr", "Already paid", "Free") and GETTING THERE (e.g.
>     "6 min by bike", estimated from distance)
>   - the place name and a short useful tip (e.g. "Bring your health card", "Show the
>     pickup code from the email")
>   - a full-width "COMPLETE MISSION · +$350" button in the category colour, and a close
>     (X) button
>
> #### MISSIONS tab
> - Header "TODAY'S STORY" with the date and "N MISSIONS LEFT", plus cash and stars.
> - Don't group missions by source (never show calendar, email or reminders). Tell the day
>   as a story, in chapters:
>   - THE HEAT IS ON (overdue, red #ff8a8a)
>   - MORNING
>   - AFTERNOON
>   - EVENING
>   - ANYTIME (no time or place, like bills)
> - Each row: category icon in a coloured circle, title, time/place line (red if overdue),
>   reward in green, and a round check button to complete or undo. Tapping a row opens the
>   same detail card.
>
> #### Categories (icon + colour)
> - barber (scissors), dentist/doctor (tooth): pink #ff5c9d
> - clothes shop (shirt), supermarket (cart), parcel pickup (box): yellow #ffd23d
> - work (briefcase): orange #ffae6b
> - gym (dumbbell): teal #2de2c9
> - laundry (washing machine), home chores (house, called "SAFEHOUSE"): blue #7aa7ff
> - bill/payment (banknote): purple #b46bff
> - other (star): grey
>
> Make this an easy-to-extend config.
>
> #### Game rules
> - Each mission has a cash reward based on category and effort (roughly $150–$800).
> - The cash total and completed missions are saved in localStorage.
> - Wanted level = number of overdue, unfinished missions, capped at 5.
>
> ### Data pipeline (all free)
> 1. **Google Apps Script** (one file I paste into script.google.com, deployed as a web
>    app):
>    - doPost: receives my reminders and calendar events from an iOS Shortcut and stores
>      them in Script Properties.
>    - A time trigger, every 30 min: scans recent Gmail (last 14 days, skip promotions and
>      social) for errand-like emails, e.g. bookings, appointments, parcel pickups, bills,
>      orders. It must handle Danish and English, e.g. frisør/haircut, tandlæge/dentist,
>      pakke/afhentning/pickup, faktura/regning/bill.
>    - Turns everything into missions. Categorise with keyword rules. Pull out time,
>      place/address, cost (kr amounts) and useful details like pickup codes. Write a
>      short, game-like title and a tip. Example: an email from Alex about a haircut
>      becomes "Haircut at Alex" at the barber's address, with the price if mentioned.
>    - Geocodes addresses with Nominatim (OpenStreetMap). Respect 1 request per second and
>      a proper User-Agent, and cache results in Script Properties.
>    - doGet returns today's merged mission list as JSON.
>    - EVERY request must include a secret key (?key=...) or get rejected, because the web
>      app URL is technically public. The key lives in Script Properties, never in the repo.
>    - Leave a clear hook where an AI categoriser (e.g. the Gemini API free tier) could
>      replace the keyword rules later, but don't build it yet.
> 2. **iOS Shortcut** (I'll build it by hand, so write me a step-by-step guide): get
>    today's reminders and calendar events, including the location field, POST them as JSON
>    to the Apps Script URL with the key, then open the app URL. I'll put this Shortcut on
>    my home screen as the app icon, so it syncs every time I open it.
> 3. **The app**: fetches missions from the Apps Script doGet. Make sure CORS works for a
>    plain GET from GitHub Pages; fall back to JSONP if it doesn't. It caches the last
>    result in localStorage so it opens instantly. On first run, a small settings screen
>    asks for the Apps Script URL and key and stores them in localStorage.
> 4. **Morning notification**: a guide for a Shortcuts personal automation at 8:00 that
>    sends a notification like "4 missions today · 2 wanted stars". No server.
>
> Mission JSON shape (adjust if needed, but keep it documented):
> `{ id, title, category, chapter, time, area, place, lat, lng, cost, tip, reward, overdue, dueDate, source }`
> `source` is stored but never shown in the UI.
>
> ### Phases
> 1. The app with realistic sample data (Copenhagen errands: a haircut, the dentist, a
>    parcel pickup, groceries, a jacket, the gym, laundry and a kitchen cleaning that are
>    overdue, a team sync, an electricity bill), deployed to GitHub Pages. Walk me through
>    turning on Pages.
> 2. The Apps Script file + SETUP.md section on deploying it and setting the secret key.
> 3. The iOS Shortcut guide and the 8:00 notification guide in SETUP.md.
> 4. Polish: smooth animations, empty state ("No missions. Lay low."), and handling no
>    location permission and offline.
