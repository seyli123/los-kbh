# Missions

A personal errands app for Copenhagen. Errands become missions on a dark city map:
finish them for (fake) cash, and collect wanted stars for late payments and ignored chores. Your character gets
fitter with every week of good habits.

Plain HTML, CSS and JavaScript modules, plus a Google Apps Script that turns emails,
reminders and calendar events into missions. No build step, no server, no paid services.
Setup steps are in [SETUP.md](SETUP.md).

## Run it locally

```
python3 -m http.server 8000
```

Open port 8000. Location needs `https` or `localhost`.

Test the Apps Script, syncing and the address lookup, with stand-ins for the services they use
(needs only Node):

```
node --test tests/*.test.mjs
```

After changing `index.html`, `css/` or `js/`, also run this and commit `sw.js`. Without it,
phones keep the old version:

```
node tools/stamp.mjs
```

## Files

| File | What it does |
| --- | --- |
| `js/config.js` | Categories, colours, stats, chapters, map colours. **Tweak things here.** |
| `js/app.js` | The screens: header, tabs, mission list, detail card, banner |
| `js/missions.js` | Loads missions and works out chapters, wanted level and time text |
| `js/character.js` | From what happened each day to the five stats, and the line under each of today's moves |
| `js/character-screen.js` | The Character tab: the portrait, the five stats as rings, and "Today's moves" |
| `js/money.js` | My real cash: what is left until payday, the savings, the monthly payments. Only sums |
| `js/coming.js` | "Free after bills": what still comes off that cash before the next payday |
| `js/wallet.js` | That cash in this browser: the script's log, with my own changes on top |
| `js/cash-screen.js` | The cash under my name, the Cash screen, and the prompt for an amount |
| `js/queue.js` | What shows when I open the app: one screen at a time, in one order, and SKIP ALL |
| `js/every.js` | A timer that only runs while the app is in front |
| `js/effects.js` | The counting number, "−86 kr" that rises from it, PAYDAY, the dial of the safe, and every sound effect, one at a time |
| `js/cleared.js` | The "Payments cleared" card, once, for the payments that cleared while I was away |
| `js/invites.js` | Invites: plans from messages, as job offers. What I decided, when one is due, clashes and chips |
| `js/offers.js` | The job offer screen: one card at a time, PASS, MAYBE or I'M IN, swiping, and Undo |
| `js/recap.js` | The weekly recap: the six objectives, the medal, Respect and what I spent, and when it shows |
| `js/recap-screen.js` | The "Mission passed" screen of the weekly recap, with the sheet behind each row |
| `js/sunset.js` | The sunset, striped sun, skyline and palms of the job offers, the weekly recap, the daily boss, the safehouse and the heists, and the loan sharks' sea with the fin |
| `js/boss.js` | The daily boss: whether it's beaten, the time left, why it's the boss, the month and the streak |
| `js/boss-screen.js` | The boss card at the top of the list and as a sheet from the map, and BOSS DEFEATED |
| `js/heist.js` | Heists, my big savings goals: the take, the suggested cut, on track or behind, and which big moment to show |
| `js/heist-screen.js` | The heist board, its card on the Cash screen, the strip on the Character tab, and TARGET HIT, HEIST COMPLETE and HEIST OVER |
| `js/shark.js` | Loan sharks, debts that I beat: what is left, the plan, the instalments, the payday question, and which big moment to show |
| `js/shark-screen.js` | A loan shark's card and board, DIRECT HIT and DEBT FREE |
| `js/spotify.js` | My Spotify from the phone: the login with PKCE, the tokens, and the Web API |
| `js/radio.js` | The radio: my playlists as stations, what's on, and the controls |
| `js/radio-screen.js` | The radio card on the Character tab, and the wheel of stations |
| `js/safehouse.js` | The safehouse's rules: the evening, the wake window and when the alarm rings, which day a night counts for, the morning's objectives and medal |
| `js/safehouse-screen.js` | The card on the Character tab, Save & sleep, night mode, the alarm and the morning |
| `js/night.js` | The night: the microphone, the noise gate, the tapes with the seconds before each sound, the alarm, gaps |
| `js/noise-gate.js` | Decides when a sound starts and ends, from the level of the room |
| `js/night-db.js` | The nights and their tapes in IndexedDB, on this phone only |
| `js/tones.js` | The sleep sounds and the four wake-up tones, made with Web Audio, the iPhone's audio session, and the alarm's muted `<audio>` backup |
| `js/tapes-screen.js` | Night tapes: playing, sharing and deleting the tapes of a night |
| `js/arrival.js` | Which mission I'm at, so it finishes by itself |
| `js/images.js` | The character, skyline and name images: IndexedDB, and sharing them through the script and Google Drive |
| `js/cutout.js` | Cuts the character out of a plain dark background |
| `js/silhouettes.js`, `js/skies.js` | The five bodies and the four skylines, until there are images |
| `js/sun.js` | Sunrise and sunset in Copenhagen, and which skyline that makes it |
| `js/wanted.js`, `js/wanted-screen.js` | The wanted level in words; the police lights, the WANTED card and BUSTED |
| `js/map.js`, `js/map-style.js` | The map, blips, waypoint line, and the map's look |
| `js/next.js`, `js/next-card.js` | The next mission: which ones and in what order, and the card at the bottom of the map |
| `js/search.js`, `js/search-screen.js` | Searching a place with Photon, my own places and the last 5 I chose |
| `js/routes.js`, `js/route-screen.js` | A route by bike, on foot or by car: the demo's own, a kept one or a new one, and the sheet to choose it |
| `js/routing.js` | Asking openrouteservice for a route, with my key, and what went wrong |
| `js/gps.js`, `js/gps-screen.js` | The GPS: where I am on the route, the next turn, off route, stops, arriving, going on after a restart; and its screen |
| `js/made.js`, `js/made-screen.js` | "Make it a mission": a mission I make from a place |
| `js/demo-route.js` | The demo's ready-made route |
| `js/places.js` | From an address to a spot on the map, with Photon and Nominatim |
| `js/abroad.js` | The rules for a place on a trip: the city, French and American addresses, and which answer counts |
| `js/geo.js` | My position and travel time estimates |
| `js/ways.js` | How I get around: at home, on a trip and for one mission, and when to leave with it |
| `js/sync.js` | The connection to the Apps Script: address, key, fetching, last result, and the shared game |
| `js/settings-screen.js`, `js/settings-menu.js` | The settings: the pause menu, sliding pages, Save and "Save changes?"; and the words of the menu's rows |
| `js/settings-me.js`, `-cash`, `-heists`, `-map`, `-radio`, `-safehouse`, `-looks`, `-connection` | One page each. `js/settings-parts.js` says how a page looks |
| `js/settings-first.js` | "Get connected", the first time the app opens |
| `js/store.js` | Finished missions in this browser, separate for the demo and real life, and what each counts for |
| `js/status.js` | What the pill under the header and the notice above the list say |
| `js/update.js`, `sw.js` | Opening without internet, and switching to a new version |
| `js/swipe.js` | Pulling the card down to close it, and swiping a page away from the left edge |
| `js/storage.js` | `localStorage` as JSON |
| `js/html.js` | Templates that escape every value (mission text will come from emails) |
| `js/icons.js` | Icons |
| `js/sample-data.js` | Made-up missions for the demo |
| `apps-script/Code.gs` | The mission server, pasted into script.google.com. **Email rules are at the top** |
| `sounds/register.wav` | The cash register of PAYDAY, made for this app |
| `images/titles/` | The fixed headings and chapters as lettering: white letters with a black outline, made by the owner |
| `js/titles.js` | The `<img>` for those headings, with their sizes |
| `tools/stamp.mjs` | Writes the files' hashes into `sw.js` |
| `tests/` | Tests for the Apps Script, the security, the character, my cash, arriving at a mission, the sun and the cut-out, syncing, the address lookup, the wanted level, the messages, the next mission, the search, the routes, the GPS, the missions I make, the safehouse and its noise gate, the screens on opening, and `sw.js`. `together.test.mjs` runs the app and the script together, `server.mjs` is the stand-in for Google |

To add a category, add a line to `CATEGORIES` in `js/config.js`, and its keywords to
`CATEGORY_RULES` in `apps-script/Code.gs`. If it has `stars`, add those to `STARS` there too.

## Mission JSON

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Must stay the same between syncs; progress is saved against it |
| `aliases` | string[] | Optional. Other ids for the same errand, e.g. its email when the calendar has it too |
| `title` | string | Short and game-like, e.g. `Grab the parcel` |
| `category` | string | A key in `CATEGORIES`: `barber` `health` `clothes` `groceries` `parcel` `work` `gym` `laundry` `home` `bill` `subscription` `bike` `travel` `appointment` `plans` `meal` `debt` `other`. Unknown ones become `other` |
| `chapter` | string | `morning` `afternoon` `evening` `anytime`. Overdue missions always go in `heat`, or in `cold` if they are cold cases |
| `time` | string or null | `"HH:MM"`, 24-hour, Copenhagen time |
| `area` | string or null | Optional. District, e.g. `Nørrebro`. If missing, the app takes it from the address |
| `place` | string or null | Name and/or address. Without one, and without `address`, the app puts the mission in the safehouse. Only what is really done at home or on the phone (`DONE_AT_HOME`, payments and replies) then says "At home" |
| `address` | string or null | Optional. What the app looks up for the map, e.g. `Jægersborggade 20, 2200 København N` |
| `lat`, `lng` | number or null | Optional. The Apps Script only fills them in for a known place, such as the airport. The app finds the others from `address`. Without either, the mission has no blip |
| `travel` | object or null | Only for a flight, train or bus, see below |
| `cost` | string or null | `"≈ 350 kr"`, `"Already paid"`, `"Free"` |
| `tip` | string or null | One short, useful sentence |
| `reward` | number or null | The game's old $, no longer shown. Still sent with `&done=`, so an older script keeps working |
| `bonus` | number | Optional. Extra for effort, e.g. a long appointment. Not shown either |
| `payment` | boolean | A bill, debt, subscription or failed payment that can clear by itself. Finishing it counts as `pay`, or `paylate` when it was overdue |
| `amount` | number or null | The amount in kroner, when it's known. For the daily boss: the bigger one wins a tie |
| `since` | string or null | `"YYYY-MM-DD"`, when the email came or the reminder was made. For the daily boss: how long I avoided it |
| `overdue` | boolean | Only reminders, and unpaid bills, debts and failed payments from before today. What that does to the stars is in "The wanted level" |
| `cold` | boolean | A reminder more than 14 days overdue. Only debts still count for the stars then, and it can be dropped |
| `dueDate` | string or null | `"YYYY-MM-DD"` |
| `activeFrom` | string or null | The day it stops being upcoming: `dueDate`, or 3 days before for what can be paid early. Null: right away |
| `series` | string or null | The same for everything that repeats: same title, same place. Of those, the app only shows the next one as upcoming |
| `shift` | object or null | Only for "Clock in": `{ from: "09:00", to: "17:00" }`. It can't be finished before `to`, and the app decides whether it's at home or at the office |
| `heist` | string or null | The name of the heist that this mission prepares |
| `friend` | object or null | `{ amount, name }` when it's about paying a person. Finishing it asks whether that still has to come off my cash |
| `source` | string | `calendar` `email` `reminder` `work` `money` `chat` `heist` `made` (from a place on the map). Stored, never shown |
| `via` | string or null | "WhatsApp · Robin" for a mission from a message, the app and the sender ("Message · Robin" without the app), shown under the time on the card |

`travel` is `{ mode, departs, number, to }`:

- `mode` is `flight`, `train` or `bus`, and decides the icon.
- `departs` is true for the journey itself. Without it, it's something to do about one, like
  "Book a flight", and the rest is left out.
- `number` is the flight number, and `to` the destination. Both can be null.

For a flight, `time` is the departure. The app turns it into when to leave home: 2 hours before,
minus the way to the airport, which can be the evening before. Change that in `FLIGHT` and
`TRAVEL` in `js/config.js`.

## Places it knows

"Copenhagen → Rome", "CPH", "Kastrup" or only a flight number mean Copenhagen Airport, also
without an address. The list is `KNOWN_PLACES` at the top of `apps-script/Code.gs`, with the
airport, København H, Nørreport, the bus terminal and Malmö C. Copy a line to add one.

## Trips

An all-day event like "In Lisbon", "Trip to Lisbon" or "Ferie i Lissabon" isn't a mission. It's a
grey strip above the list: "TRIP · Lisbon · 4–7 Mar". On the map it's in the line under the title, while the trip is on:
"TUE 4 MAR · TRIP TO THE 7TH". During the trip, what can only be done in
Copenhagen and has no appointment or last day before you're back says "After your trip".

A mission on a day of the trip is looked up in and around the trip's city, in that country. Every other day, and a
flight, a train or a hotel, is looked up as at home.

| On a trip | What counts |
| --- | --- |
| The city | The best known one with that name, in any language, from Nominatim |
| Names | Without accents, capitals and small words. A town hall is found by its other names too, like "Mairie" and "Rathaus" |
| Addresses | "12 rue Exemple, 69001 Lyon" and "20 W 34th St, New York, NY 10001". "av.", "bd", "St" and "Fifth" are understood |
| Another town | Only when the address names it, and at most 40 km away |
| Another postcode than the map's | Fine when the text names the city and it's the same street and number, or the exact name: a business in France can have its own. The postcode chooses between two. Without a city, or with a street that is only almost the same, it has to be right |
| Two answers more than 1 km apart | None: nobody knows which one |
| A whole Danish address, with a number and a postcode | Also looked up in Denmark, when the city doesn't have it |

When nothing is found, the services are asked once more without the postcode. Each city has its own answers on the phone, so something that wasn't found from Copenhagen is asked again on the trip.

## The character

The script only keeps facts per day, and `js/character.js` turns them into stats from 5 to 100. They
all start at 50. The numbers are in `CHARACTER` in `js/config.js`.

| Stat | Up | Down |
| --- | --- | --- |
| Fitness | 1.5 for each gym day, up to 4 a week | 1 for each day under 4, on Sunday night. Not in a week with 3 or more days of a trip, or the week it began |
| Energy | Only about today. 50 at midnight, then 25 + 25 for each meal: breakfast before 11:00, lunch until 15:00, dinner until 22:00 | 25 from 11:00 without breakfast. A later meal, or a second one in the same slot, doesn't count |
| Sleep | 7 to 9 hours is 100. A night in the safehouse wins from Apple Health, and both from a tap | It's only about last night |
| Hustle | 2 for "Clock in", 1 for another work mission | 1 for a missed weekday. Not on trips, public holidays and days off |
| Respect | 6 for each finished plan, 3 for each payment, 5 for an overdue one, 12 for the daily boss instead of its own | 0.5 a day, after 14 days without a plan |

Behind the character is the skyline of the moment, by the real sun in Copenhagen: sunrise and sunset
from an hour before to an hour after, day in between, and night.

Fitness decides the body: skinny, lean from 20, normal from 40, fit from 60, buff from 80. Perfect
weeks in a row give a badge and a glow at 2, 4 and 8.

## What shows when I open the app

One screen at a time, each after the one before is closed, and only what is due:

1. **PAYDAY:** the question for my salary, then the banner, then "Hit <loan shark> with 800 kr?"
2. **Payments cleared**
3. **BUSTED,** once a day at 5 stars
4. **Mission passed,** the weekly recap, once a week
5. **DIRECT HIT** and **DEBT FREE**
6. **TARGET HIT, HEIST COMPLETE** or **HEIST OVER**
7. **Job offers**

With 3 or more there is a **SKIP ALL**. What I skip comes back the next time I open the app, and BUSTED the next day.
BOSS DEFEATED and MISSION COMPLETE wait until these are gone. The code is in `js/queue.js`.

## The wanted level

From 0 to 5 stars. `heatOf` in `js/missions.js` has the rules for the app and `stars_` in `Code.gs` the same ones for the
notification, the recap and the boss; the numbers are in `WANTED` and `CATEGORIES`. A test compares the two.

| What | Stars |
| --- | --- |
| A payment, bill or subscription past its date | 1 |
| A debt past its date | 2 |
| One of those, 7 days or more past it | 1 more |
| A chore that is 8 days or more past its date | 1 |
| An instalment of a loan shark, not paid the day after it's due | 2, and 1 more after 7 days |
| A payday hit I said yes to and didn't make within 3 days | 1 |
| Just owing a loan shark | 0 |
| A cold case | 0, unless it's a debt |
| Plans, invites, meals, the gym, sleep, "Clock in", appointments, a missed boss, anything without a date | 0 |

Finishing a mission takes its stars off at once. Beating the boss takes off one more, for that day. From 3 stars there are
police lights over the whole app, and the Character tab has the WANTED card. With 5, BUSTED also shows once a day when I
open the app.

## The daily boss

At 07:00 (`BOSS_FROM`), or at the first sync after it, the script picks one mission for the day (`pickBoss_`). The first
rule that finds one wins:

1. Overdue money: a payment mission past its date. The oldest first.
2. A deadline today or tomorrow: a chore with a date, without a time, not from the calendar.
3. The chore I avoided longest: overdue since its date, or waiting since it came.

A tie goes to the bigger `amount`, then to the one in "The heat is on". Never plans, meals, the gym, "Clock in", an
appointment, a cold case, or yesterday's boss. Nothing left: no boss, and "Quiet streets" at the top of the list. It's
kept as `boss:<day>`, so it's the same in every browser and on every sync, also when its mission goes away.

Finished before 22:00 (`BOSS_UNTIL`) that day, by any route, it's beaten: +12 Respect instead of what the mission gives,
and one wanted star less for the rest of that day. Not beaten: nothing is lost, and it's a normal mission again. The
log has `boss` for each day, for the weekly recap ("Bosses beaten 4 / 6") and BOSS DEFEATED ("5 bosses down this month ·
3-day streak"; a day without a boss doesn't break the streak).

## The safehouse

The sleep recorder, on the Character tab from 20:00 to 04:00 (`SAFEHOUSE` in `js/config.js`). SAVE & SLEEP starts the
night: the microphone listens, and only the moments with noise are kept as tapes, with a few seconds before each, for 30
days. Nothing of it leaves the phone. The screen stays on but black, so the iPhone has to stay plugged in with the app
open.

The alarm rings at the first sound once the wake window has opened, or at its end, until I'M AWAKE. The time from SAVE &
SLEEP to I'M AWAKE (or End night) is the time asleep, and from an hour it is the Sleep stat of the day it ended. The
morning shows three objectives: 7 hours, awake inside the window, and a quiet night (5 sounds or fewer). 3 is gold, 2
silver, 1 bronze. Under an hour it's NIGHT CANCELLED: no medal, no points, and the sleep of that day stays as it was. Its
tapes stay too.

## Cash

My real money, in kroner. It's the only cash in the app: missions give stats, not money. The script keeps a log,
and `js/money.js` adds it up.

- **Spendable** is the last salary or the last look at my account, minus every purchase and payment after it.
- **Free after bills** (`js/coming.js`) is spendable minus what still comes off it before the next payday: monthly payments
  that aren't taken or paid yet, also a late one that I pay myself, and the heist's cut of this payday (automatic, or while
  it can be funded). Each is known by the id of its entry in the log, so nothing counts twice. "A day left" is this ÷ the
  days, and below zero it's "X kr short before payday". Not on payday until the salary is in. Low cash is about spendable.
- **Payday** is the 25th, or the last business day before it: not a weekend or a Danish bank closing day.
  `paydayIn_` in `Code.gs` and `paydayIn` in `js/money.js` work it out the same way, and a test compares them.
- A **salary** counts from the start of payday, so what I spent that day before entering it comes off too.
- The **vault** is the last number I typed.
- **A monthly payment** with a day comes off by itself. Without one it's a `bill` mission with the id
  `pay-<payment>-<payday>`, and finishing it does both: Respect, and the amount off my cash.
- **A purchase that is a monthly payment** (`matchBills_`) counts once. The purchase counts, and has the payment's `fix-…` id as
  its `bill`; that `fix` then takes nothing (`once` in `js/money.js`). It doesn't matter which comes first:

  | Within 5 days of its day, and | Then |
  | --- | --- |
  | within 1 kr, and the store has the payment's name or was confirmed for it before | once, by itself |
  | the same, up to 14 days after its day, when the purchase cleared a mission from an email: the first try had failed | once, by itself |
  | within 1 kr, at another store | the app asks: "Was this your Bike payment?" Yes remembers the store, no keeps both |
  | paid in another currency, up to 3% (or 2 kr) apart | the app asks, also with a known store |

  One purchase for each payment a month. **Undo** on its row makes both count again, forgets the store, and isn't asked again.
- **A payment that clears itself** (`clear-<mission id>`): a mission from an email about money, cleared by an Apple
  Pay purchase at the same store (`clearByPurchase_`) or a receipt (`recordClears_`). Only a receipt that no
  purchase paid has `charge`, and only then does it come off. The script makes these; the app can only undo them.
  A receipt from another address than the bill's needs the same store and amount (`isFrom_`). For the missions of new
  emails, the scan also looks at the purchases since that email (`clearPaidMail_`).
- **A failed payment under more than one name.** Two such emails within 24 hours are one mission when the company is the
  same without its country and legal form (`companyOf_`), and the amounts match when both have one. The shortest name
  stays. When no mission has the purchase's store name, one with exactly its amount and currency counts, within 3 days
  after the email (`isFailedBuy_`). When more than one does, the app asks: "Was this your Lydbog or Filmklub payment?"
- **A purchase** comes from Wallet (Missions Purchase) or a Revolut notification (Missions Revolut). When both tell
  about one, it's one entry with Revolut's name, `via: "both"` and the other's id in `twin` (`saveBuy_`).
- **"Payment updated from A to B"** (Revolut, `updateBuy_`) changes the purchase of A at that store from the last 3 days, and
  otherwise adds one of B. `amount` is then B, and `updates` has when it changed and by how much. With a balance or a salary
  in between, only that difference counts after it (`outgoingIn` in `js/money.js`).
- **The Revolut balances** from its last notifications are lines on the Cash screen, one per currency, only to compare.
  "Correct it" can fill in their sum in kroner (`revolutTotal`).
- **Money from and to friends** is in the same log ("Friends" in `Code.gs`): `got` adds to spendable, `sent` comes off.
  - `got` is from a MobilePay notification (`saveMobilePay_`, `via: "mobilepay"`) or entered by hand. The same amount and name within
    3 minutes is one. `readFriend_` decides what a notification is, in Danish and English: money in, a request, something that
    never counts, or not understood. A word that forbids it always wins, and then it's counted for `checkSetup`.
  - **A request** is a `bill` for today with the source `chat`, "Pay Robin 140 kr". The same one within an hour is one, and so is a reminder
    of it within 14 days.
  - **A mission about paying a person** has `friend: { amount, name }` (`friendOf_`): the title begins with pay, send, betal and the like,
    has one amount in kroner, and a name, "back", "loan" or "mom". Not from an email, a monthly payment, a heist, a bill, or a
    store I paid before. Finishing it asks "Take 140 kr off your cash?" (`js/friends.js`), kept on the phone until I
    answer. Yes makes `sent-<mission id>`, so it can only come off once.
  - **A reminder about money I'm waiting for** (`EXPECTS`) is finished by a `got` of exactly its amount (`finishArrived_`), up to 14 days
    later, on every sync. Not one made after the day the money came. One `got` finishes one reminder: its `mission`.
- **Undo** marks an entry and doesn't delete it.

## Heists

Big savings goals, as "The Rome Job". Made in Settings → Heists, kept in the script as `heist:<id>`. One is active, the
others are queued in the order I made them, and one that is over stays in the archive.

- **The take** is the sum of the heist's entries in my cash's log. Progress is the take ÷ the target.

  | Entry | In the take | Off spendable |
  | --- | --- | --- |
  | `cut`, once per payday (`cut-<heist>-<payday>`) | yes | yes |
  | `extra`, from "+ Add to the take" | yes | yes |
  | `correction`, from "Correct it": the difference | yes, also below 0 | only with `cash`: the app asks "Put X kr back in spendable?" or "Take X kr from spendable?" |
  | `prep`, what a prep step cost (`prep-<mission id>`) | yes | no, its purchase did that |
  | `prep` with `pocket`: paid from the savings | no, it was in it | no. When a purchase took it off, it comes back (`back`) |

- **The suggested cut** is (target − take) ÷ the paydays left before the deadline, rounded up. The payday of today, and
  one on the deadline, don't count.
- **With an automatic cut,** the script adds it at the start of every payday after I turned that on (`noteHeists_`).
  Without it, the PAYDAY banner and the board have "Fund the heist", until 20 days after payday.
- **On track:** the take is at least the cut × the paydays that passed. Payday itself counts from the next day. Before the
  heist's first payday, with nothing in the take, the board says when it starts instead.
- **A prep step** is a mission, `heist-<heist>-<step>`, from 3 days before its day, or right away without one. It
  finishes by hand, or with a cost by itself: by a purchase or a receipt whose store is in the title of the step, within
  25% of my estimate (`stepFits_`, `STEP_PART`). Then what I really paid counts, and by hand the estimate.
- **The end:** with the target in, complete on the deadline, or when a trip over that day begins. Without it, over the
  day after. Nothing is lost, and the money stays where it is.

## Loan sharks

A debt that I beat like a boss, the opposite of a heist: what I pay is gone, and what I owe goes down. Made in Settings → Heists, kept in
the script as `shark:<id>`, at most 4 that aren't at 0. `js/shark.js` and "Loan sharks" in `Code.gs` have the same sums, and a test compares them.

- **What is left** is what I owed at first, plus the corrections, minus the hits:

  | Entry | Off what I owe | Off spendable |
  | --- | --- | --- |
  | `hit`, from HIT HIM (`money-…`) or my payday promise (`hit-<shark>-<payday>`) | yes, never more than is left | yes |
  | `buy` at his name, from Wallet or Revolut (it gets `shark`) | yes | yes |
  | `inst`, the monthly instalment (`inst-<shark>-<month>`) | `amount` | `amount` + `fee` |
  | `owe`, from "Correct it": the difference | up or down | no |

- **The fee** is a percentage of what is left, in whole kroner. It comes with the instalment, and is never a hit.
- **One payment, counted once:** a purchase at his name for the same amount as a hit that I logged by hand, within 3 days in either order, is
  that hit. So is the purchase of his instalment, with or without the fee. Another name with the same amount is a question. A monthly payment
  in Settings → Cash that is his instalment too (about the same day, with his name or exactly the amount) only counts as his.
- **Undo** gives back the money and his health, also when two reports were one hit.
- **The instalment** goes out by itself on its day, unless that is turned off. "It failed" on the board, or an email that says so, makes it a
  mission that I have to pay. Paying it later clears its stars at once.
- **Payday:** "Hit him with 800 kr?", with Yes, Another amount and Not this month. Yes only plans it (`promises`), and is a mission until any hit since
  that payday. "Not this month" shows what it does to the end: "MARCH → APRIL".
- **While one is alive** his card has the heist's place on the Character tab, and the heist is paused: no cut, no "Fund the heist", never behind.
  Its prep steps stay. The paydays that he took (`skipped`) never count as missed.
- **DIRECT HIT** shows once per browser, one screen for all the new hits of one shark. Then **DEBT FREE** at 0, with the fees that I saved:
  what they would have been with only the instalments, minus what they were.
- **Respect:** +5 for a day with a hit, however many, and +25 at 0 (`hit` and `free` in the log).
- **Free after bills** takes off the instalment and the fee before the next payday, not the extra hit.
- **Undoing the last hit** brings him back, up to 30 days after he was at 0.

## The map: next mission, search and GPS

- **Next mission:** today's open missions by time ("Clock in" by the end of work), then the
  boss, then the rest. Nothing left: LAY LOW, with the next upcoming one. A small card of 88 px, with one round button:
  START GPS when the place is known, a lock when it can't be done yet, and otherwise a check for Done.
- **Time to leave:** from 30 minutes before I have to leave (the time minus the way there) until it starts, that mission goes
  first and its card grows, with "LEAVE IN 12 MIN". Its route is drawn when I have one already. Nothing is asked for it.
- **How I get around:** by bike at home. On a trip the card asks once, "How do you get around in Lisbon?", and until I answer it's on foot under
  2 km and by car above that. A tap on the line under the time ("4 km · 12 min by car") changes it for that mission or for the whole trip. It's kept
  on this phone. The numbers are in `ROUTES.modes` and `TRAVEL` (`js/config.js`):

  | Way | Estimate, over 1.3 × the straight line | I leave this much earlier |
  | --- | --- | --- |
  | Bike | 15 km/h, up to 90 minutes | |
  | Walk | 5 km/h, up to 90 minutes. Always under 500 m, unless I chose something for that mission | |
  | Car | 30 km/h, and 70 km/h after 10 km, up to 4 hours | 5 minutes, to park |
  | Metro and bus | "about": 25 km/h plus 10 minutes, up to 90 minutes. Never a route | 10 minutes |

  A route I have for that way counts instead of the estimate, while I'm within 150 m of where it begins and the app stays open. Flights, trains and buses
  go by metro and bus from home, and a flight has no 10 minutes extra: it has 2 hours of room already.
- **A tap** on the card, or on a blip, opens the mission's own card, the same as on the Missions tab.
- **Find the place:** on the card of a mission that nobody can find, or that has no place. It opens the search with the name filled in, and what I choose
  is that mission's place, on this phone. Not for what is done at home, on the phone or online.
- **Done** is a quiet button until 30 minutes before a mission with a time.
- **Before there is a position, on a trip:** the map opens where I was in the trip's city, or on the city. Never at home.
- **The first view, and a tap on MAP while I'm on it:** me and the next mission. When it's more than 15 km away or has no place, my neighbourhood.
  A second tap zooms in on me, and a third one goes back. Moving the map starts that over.
- **A long title** on the small card gets smaller, then two lines, and only then it's cut off. On a trip it leaves out "in Lisbon" at the end.
- **The line under the title:** the date, and how many missions are left, or until when the trip is.
- **The GPS chip** only shows when something is wrong, or a mission is close:

  | It says | When |
  | --- | --- |
  | GPS off | The location is off |
  | GPS not precise | Worse than 100 m |
  | Weak GPS signal | Worse than 35 m |
  | 240 m away | A mission of today within 300 m |

- **Search:** Photon, from 3 letters and 300 ms after the last key. It gets the letters and my position in 2 decimals
  (about a kilometre).
- **Routes:** openrouteservice, only when I open the sheet, leave the route, or pass near a mission. How I get around there is asked first. Metro and bus is an
  estimate there too, with a button to the times in Apple Maps.
  A route is used again for 5 minutes when I've moved less than 60 m.
- **GPS** (`GPS` in `js/config.js`):

  | What | When |
  | --- | --- |
  | A position counts | Exact to 35 m |
  | Off route, so a new one | More than 40 m from the line, 3 good positions in a row, at most every 15 seconds |
  | "Add stop" | A mission of today within 400 m of what is left of the route. One request each, at most 3 on a trip |
  | A mission completes | Within 100 m, but only the one I'm going to or a stop I added |
  | YOU'RE THERE, for another place | Within 40 m |
  | "Go on with your trip?" | iOS closed the app less than 60 minutes ago |

- **The demo** has one ready-made route, from the safehouse to the haircut. It rides by itself, 3 times as fast as I would.
- **Real times for metro and bus:** `transit` in `ROUTES.modes` has no `profile`, so it's never asked. `getRoute` in `js/routes.js` is where it would ask Rejseplanen.

## Which emails become missions

Only emails that need something done. Receipts, newsletters and plain notifications don't.

| Email | Mission | Shows |
| --- | --- | --- |
| Failed or declined payment | Fix your Musik payment | Right away, or 3 days before the deadline |
| Trial ending, renewal, price increase | Decide on Musik before 20 Dec | 3 days before |
| Reminder, final notice, debt collection | Settle your Musik debt | 3 days before the deadline, then overdue (2 stars, 3 after a week) |
| Unpaid bill | Pay Musik | 3 days before the due date, then overdue |
| Parcel or order ready for pickup | Grab the Musik parcel | Right away, until the last pickup day |
| Booking | Haircut at Salon Saks | On the day |
| Meeting with a company | Meeting with Nordlys Pension | On the day |
| Bike repair, swap, return or pickup | Bike repair at Swapfiets | On the day |
| Ticket for a flight, train or bus | Flight to Rome | On the day, at the time to leave home |
| A friend about meeting up | Julefrokost with Alex | On the day |
| Anything else that asks for an answer in its subject | The subject | On the deadline |

Reminders and calendar events get their category from the same rules, with less to prove: "Log in at Lowell: 450
kr" is a debt, without a deadline or the word inkasso. They keep their own title and day. Only
when nothing matches, also not the extra words in `NOTE_RULES`, they are a side job with the plain
star.

Everything with a date, from any source, shows greyed out in the 7 days before. It can't be finished
yet and isn't counted. Of what repeats, only the next one shows. Bills, debts and subscriptions become
normal missions 3 days before, because they can be paid early.

A calendar event is only `work` when it's about my own job: my employer, my work email or my office in
it, an invitation from my work email, a word like "standup", or a plain "Meeting" during working hours.
A meeting with a bank, a pension fund, a lawyer and so on (`OUTSIDE` in `Code.gs`) is an `appointment`.

A conversation has one mission at a time, and later emails update it. A receipt, pickup or
cancellation closes it, also from another conversation with the same sender. Without a date,
a mission disappears 7 days after the last email about it, except a debt.

## Apps Script API

Every request needs `?key=...`. Without the right one, the answer is
`{"ok":false,"error":"unauthorized"}`. Errors come with status 200, because Apps Script
can't set another one, and always as JSON:

| `error` | When |
| --- | --- |
| `unauthorized` | No key, or a wrong one |
| `busy` | More than 60 requests in a minute |
| `refused` | A POST that is too big (2 MB, or 15 MB for an image), isn't JSON, or has something else than a list. `reason` says which. Nothing was changed |
| `failed` | Something went wrong in the script |

After `newKey`, the old key works for 7 more days. Answers to it also have `oldKey: "2026-12-21"`, the
last day.

- **GET** returns `{ ok, date, generatedAt, missions, upcoming, invites, trips, done, cash, log, weeks, boss, images, shifts,
  home, office, name, job, costs, money, heists, sharks, drive, left, stars, text }`.
  - `upcoming` has everything else of the next 7 days, with the same fields as `missions`. The app
    treats them as normal missions from their `activeFrom`, and only shows the next of each `series`.
  - `invites` are the plans from messages that I haven't decided on: `{ id, title, from, app, via, date, time, place,
    address, lat, lng, area, cost, amount, tip, at, received, status, askAt }`. `status` is `new` or `maybe`, and a maybe
    has `askAt`, the next day at 10:00. One that I'm in on is a plans mission with the same id, in `missions` or
    `upcoming`. One that is still new or maybe after its day, or 7 days after it came without one, is gone.
  - `&invite=chat-1a.in.1765500000,chat-2b.maybe` says what I decided: `in`, `maybe` or `pass`, and the time in
    seconds. `new` takes it back. At most 20, only for invites the script has. Sending one twice is fine.
  - `trips` is `[{ place, from, to }]`, with the first and the last day. The trip you're on, and the
    ones that begin in the next 7 days.
  - `&home=...` saves the home address, and an empty one deletes it. `home` is the saved one. The same
    for `office`, `name` and `job` (my employer and the domain of my work email, with a comma).
  - `log` is `{ since, date, days }`, with what counts for the character:
    `{ "2026-12-14": { gym, meal, work, shift, plans, pay, paylate, missions, meals, sleep, off, boss, bossKind } }`. The
    first eight are how many (`missions`: every mission I finished, but not the gym and meal buttons or a dropped one),
    `meals` which meals I logged by their time (`breakfast`, `lunch`, `dinner`), `sleep` is in hours, `off` is `trip`,
    `free` or `holiday`, and `boss` is `beaten`, `missed` or `picked`, with the kind of the mission that beat it.
  - `weeks` is `{ "2026-12-14": { start, end, overdue } }`, for the weekly recap: the wanted level when the week began,
    and on Sunday at 20:00 with how many payments were overdue then. The last 10 weeks.
  - `boss` is today's: `{ date, id, ids, rule, days, status }`, or `{ date, id: null }` on a quiet day, or null before
    07:00. `rule` is `overdue`, `deadline` or `avoided`, `days` how many (overdue, until the deadline, or waiting), and
    `status` `picked`, `beaten` (with `at` and `kind`) or `missed`. See "The daily boss".
  - `money` is `{ entries, paydays, revolut }`. An entry is `{ id, at, kind, amount, name, from, undone }`, see "My cash"
    in `Code.gs` for the kinds. A `buy` can have `via` (`revolut` or `both`) and `twin`. A `buy` or `clear` in another
    currency has `original`, `currency` and `rate`; `amount` is always kroner. `needsRate` is one still without a rate. A `clear` also has `mission`,
    `via` (`purchase`, `revolut` or `receipt`), `late` and `charge`. `paydays` has the last one and the next three.
    `revolut` is `[{ currency, balance, at, kr }]`, the latest balance of each currency, kroner first. `kr` is what that is in
    kroner, and isn't there without a rate. A `buy` that Revolut changed has `updates`: `[{ at, from, to, more }]`, with `more` in kroner.
  - A `got` is money from a friend, a `sent` money to one, with the friend as `name`. `mission` is the reminder that a `got` finished, or the
    mission that a `sent` was for. `friends: true` in `money` says that this script keeps those.
  - `&money=[...]` adds or undoes entries, as JSON, at most 40. Sending one twice is fine.
  - `sharks` is `[{ id, name, owed, fee, instalment, day, auto, extra, created, since, promises, over, cost }]`. `owed` is what I owed at
    first, `since` the day after which instalments count, `promises` what I said per payday (0 is "Not this month"), and `cost` the monthly
    payment that is his instalment too. A mission about one has `shark: { id, kind: "inst" or "hit", … }`.
  - `heists` is `[{ id, name, target, deadline, cut, autoCut, autoSince, steps, created, started, over }]`. `steps` is
    `[{ id, title, due, estimate, pocket }]`, and `over` is `{ kind, day, take, steps, of, onTime, cuts }` with `complete` or
    `over`. The entries of a heist in `money` have `heist`, and a `prep` also `mission`, `pocket` and `back`. A `correction` with `cash` also moved spendable; `movesCash` in `money` says that this script keeps that.
    A `buy` can have `bill`, the `fix` it was, or `no`; `asks` in `money` is what the app has to ask: `[{ id, bills: [{ id, name }] }]`.
  - `&heist={...}` saves one heist, and `{ id, gone: true }` removes it. `started`, `autoSince` and `over` are the script's.
  - `&make={...}` is one mission I made of a place: `{ id, title, date, time, name, address, area, category, lat, lng }`. The id
    begins with `made-`, and sending one twice is fine. `made` in the answer has the ids the script knows, so the app stops sending them.
  - `costs` is a text with JSON: `[{ id, name, amount, day, since }]`, the monthly payments. `day` is null for
    one that I pay myself. `&costs=...` replaces them, and an empty one deletes them.
  - `shifts` is `{ from: "09:00", to: "17:00", days: ["2026-12-14", ...] }`: the next 10 working days, without
    holidays, trips and days off.
  - `&sleep=2026-12-14.7.5` saves the hours of sleep that were tapped in the app. Apple Health wins.
  - `images` has a hash for each character, skyline and name image (`skinny` `lean` `normal` `fit` `buff`
    `sunrise` `day` `sunset` `night` `name`). `&image=fit` returns only `{ ok, image: { stage, hash, data } }`,
    with the file in base64. `drive: true` says that the script keeps them in Google Drive.
  - `&done=mail-1a.350.1765500000` says a mission was finished: its id, the reward and the
    time in seconds. A fourth part says what it counts for: `gym`, `meal`, `work`, `shift`,
    `plans`, `pay` or `paylate`. `&undone=mail-1a` says it was undone. Both take up to 100, with commas
    in between. Sending them twice is fine. `drop` as the reward (`reminder-1a.drop.1765500000`)
    drops a cold case: it pays nothing, and it's left out of `missions` from then on.
  - `cash` is the total of everything finished. `done` is `{ id: { at, reward, kind } }`, only for
    the missions in this answer, and for everything of today that counts for the character.
  - `missions` still has the finished ones, because the app shows them for the rest of the
    day. `left`, `stars` and `text` don't count them.
  - `text` is the 7:00 notification: `4 missions today · 2 wanted stars`.
- **POST** takes `{ "reminders": [...], "events": [...] }` and returns
  `{ ok, missions, completeReminders, left, stars, text }`, where `missions` is how many there
  are today, finished or not. Each list replaces the one sent before; a list that's left out
  is kept.
  - `completeReminders` is `[{ title, created }]`: the reminders in this POST that were finished or
    dropped in the app, exactly as they were sent. The Shortcut completes them in Apple Reminders,
    and then doesn't send them any more.
  - Reminder: `title`, `due`, `created`, `notes`, `location`, `completed`
  - Event: `title`, `start`, `end`, `allDay`, `notes`, `location`, and if you like `organizer` and `calendar`
  - Only `title` (and `start` for events) is required. Dates are ISO 8601.
  - `{ "sleep": [{ start, end, value }] }` has the samples from Apple Health, and returns
    `{ ok, sleep, samples }`: the hours asleep last night, or null, and how many samples came in.
  - `{ "store": "Netto", "amount": "86,00 kr.", "time": "2026-12-14T12:30" }` is a purchase, at most 2,000
    characters. `amount` can be a whole text; the first amount counts, in kroner or another currency ("€12.50",
    "12,50 €", "$8.40", "SEK 100"). That is converted to whole kroner at the day's rate, see "Other currencies" in
    `Code.gs`. Without a time that makes sense, it's now. It returns `{ ok, store, amount, isNew }`, and
    `original` and `currency` for another currency, with `needsRate: true` and `amount: 0` while it has no rate. `isNew` is false when the same
    store, amount and minute was there already. `cleared` is the store of the payment mission it finished, if any.
  - `{ "title": "Shop", "body": "⚒ Paid 12,50 kr. at Shop\n⚠️ DKK Balance: 345,67 kr.", "time": "2026-12-14T12:30" }` is a
    Revolut notification, at most 2,000 characters. A line with "Paid <amount> at <store>" or "You spent <amount>" (with
    or without "at <store>") is a purchase, with the title as the store when the line has none. "Payment updated from
    <amount> to <amount>" changes the earlier one, and the answer has `updated: true`. It returns what a purchase does, and `merged: true` when it's the same
    one as a Wallet purchase (the same amount within 15 minutes with a name that fits, or within 3 minutes). Anything
    else returns `{ ok, ignored: true }`. Another currency counts, like a purchase. The balance of each currency ("EUR balance: 96,30 €") is
    kept with its time, and the GET has them in `money.revolut`. The body is never kept.
  - The same with `"app": "MobilePay"` is a MobilePay notification. Money in returns `{ ok, got, isNew }`, with `finished` when it finished a
    reminder about it. A request returns `{ ok, mission, isNew }`, and anything else `{ ok, ignored: true }`. The body is never kept.
  - `{ "from": "Robin", "verdict": "MISSION | plans | Friday at 7 | mine | Dinner", "time": "2026-12-14T12:30", "app": "WhatsApp" }` is a
    message, as Apple's model on the iPhone saw it, at most 1,000 characters (`from` 80, `verdict` 300, `app` 30 and optional).
    `verdict` is `MISSION | type | when | where | title` with type `plans`, `errand`, `payment` or `reply`, or `NONE`,
    which is answered and forgotten. It returns `{ ok, mission, isNew }`: the title, or null for NONE. The same sender,
    title and day within an hour is one mission. Anything else is `refused`. `plans` is an invite, not a mission, and
    the answer has `invite: true`. Two about one plan (the same sender and day, and a title with the same words) are
    one invite; the second can add the time and the place.
  - `{ "image": { stage, hash, data } }` saves a character or skyline image (JPEG, PNG or WebP, at most 15 MB), or deletes it without `data`. The app
    sends this one.

## Privacy and security

`index.html` has a Content-Security-Policy with every address the app may use. A new library or service
has to be added there too. `CLAUDE.md` has the rules, under "Security".

This repo holds only code and made-up sample data. Never commit real missions, the
Apps Script URL, the secret key, my employer's name, my monthly payments or the images.

My position never goes to the script. Photon gets it rounded to about a kilometre, and openrouteservice gets where a route
begins. My openrouteservice key stays in this browser's `localStorage`.

Recordings of the night stay in IndexedDB on the phone. They are never sent to the script, never synced and never
committed. Sharing a tape is something I do by hand, as a file.

## Credits

Map: [MapLibre GL JS](https://maplibre.org), [OpenFreeMap](https://openfreemap.org),
© [OpenMapTiles](https://openmaptiles.org), address search by [Photon](https://photon.komoot.io) and [Nominatim](https://nominatim.org), routes by [openrouteservice](https://openrouteservice.org) (HeiGIT), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
Icons: [Lucide](https://lucide.dev) (ISC). Fonts: Anton, Inter and VT323 (OFL).
The wake-up tones and sleep sounds are made with Web Audio for this app.
