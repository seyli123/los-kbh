# Missions

A personal errands app for Copenhagen. Errands become missions on a dark city map:
finish them for (fake) cash, and collect wanted stars when chores are overdue.

Plain HTML, CSS and JavaScript modules, plus a Google Apps Script that turns emails,
reminders and calendar events into missions. No build step, no server, no paid services.
Setup steps are in [SETUP.md](SETUP.md).

## Run it locally

```
python3 -m http.server 8000
```

Open port 8000. Location needs `https` or `localhost`.

Test the Apps Script, with stand-ins for Google's services (needs only Node):

```
node --test tests/*.test.mjs
```

## Files

| File | What it does |
| --- | --- |
| `js/config.js` | Categories, colours, rewards, chapters, map colours. **Tweak things here.** |
| `js/app.js` | The screens: header, tabs, mission list, detail card, banner |
| `js/missions.js` | Loads missions and works out chapters, wanted level and time text |
| `js/map.js`, `js/map-style.js` | The map, blips, waypoint line, and the map's look |
| `js/geo.js` | My position and travel time estimates |
| `js/sync.js` | The connection to the Apps Script: address, key, fetching, last result |
| `js/settings-screen.js` | The screen for that connection, or the demo |
| `js/store.js` | Cash and finished missions, separate for the demo and real life |
| `js/storage.js` | `localStorage` as JSON |
| `js/html.js` | Templates that escape every value (mission text will come from emails) |
| `js/icons.js` | Icons |
| `js/sample-data.js` | Made-up missions for the demo |
| `apps-script/Code.gs` | The mission server, pasted into script.google.com. **Email rules are at the top** |
| `tests/code.test.mjs` | Tests for the Apps Script |

To add a category, add a line to `CATEGORIES` in `js/config.js`, and its keywords to
`CATEGORY_RULES` in `apps-script/Code.gs`.

## Mission JSON

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Must stay the same between syncs; progress is saved against it |
| `aliases` | string[] | Optional. Other ids for the same errand, e.g. its email when the calendar has it too |
| `title` | string | Short and game-like, e.g. `Grab the parcel` |
| `category` | string | A key in `CATEGORIES`: `barber` `health` `clothes` `groceries` `parcel` `work` `gym` `laundry` `home` `bill` `other`. Unknown ones become `other` |
| `chapter` | string | `morning` `afternoon` `evening` `anytime`. Overdue missions always go in `heat` |
| `time` | string or null | `"HH:MM"`, 24-hour, Copenhagen time |
| `area` | string or null | District, e.g. `Nørrebro` |
| `place` | string or null | Name and/or address |
| `lat`, `lng` | number or null | Without both, the mission has no blip on the map |
| `cost` | string or null | `"≈ 350 kr"`, `"Already paid"`, `"Free"` |
| `tip` | string or null | One short, useful sentence |
| `reward` | number or null | Whole dollars, about 150–800. Null means the category's default plus `bonus`. The Apps Script always sends null, so rewards are set in `js/config.js` |
| `bonus` | number | Optional. Extra dollars for effort, e.g. a long appointment |
| `overdue` | boolean | Only reminders and unpaid bills from before today. Each unfinished overdue mission is one wanted star, up to 5 |
| `dueDate` | string or null | `"YYYY-MM-DD"` |
| `source` | string | `calendar` `email` `reminder`. Stored, never shown |

## Apps Script API

Every request needs `?key=...`. Without the right one, the answer is
`{"ok":false,"error":"unauthorized"}`. Errors come with status 200, because Apps Script
can't set another one.

- **GET** returns `{ ok, date, generatedAt, missions }`. Add `&callback=name` for JSONP.
- **POST** takes `{ "reminders": [...], "events": [...] }` and returns `{ ok, missions }`,
  where `missions` is how many there are today. Each list replaces the one sent before;
  a list that's left out is kept.
  - Reminder: `title`, `due`, `created`, `notes`, `location`, `completed`
  - Event: `title`, `start`, `end`, `allDay`, `notes`, `location`
  - Only `title` (and `start` for events) is required. Dates are ISO 8601.

## Privacy

This repo holds only code and made-up sample data. Never commit real missions, the
Apps Script URL or the secret key.

## Credits

Map: [MapLibre GL JS](https://maplibre.org), [OpenFreeMap](https://openfreemap.org),
© [OpenMapTiles](https://openmaptiles.org), address search by [Photon](https://photon.komoot.io), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
Icons: [Lucide](https://lucide.dev) (ISC). Fonts: Anton and Inter (OFL).
