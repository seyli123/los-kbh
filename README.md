# Missions

A personal errands app for Copenhagen. Errands become missions on a dark city map:
finish them for (fake) cash, and collect wanted stars when chores are overdue.

Plain HTML, CSS and JavaScript modules. No build step, no server, no paid services.
Setup steps are in [SETUP.md](SETUP.md).

## Run it locally

```
python3 -m http.server 8000
```

Open port 8000. Location needs `https` or `localhost`.

## Files

| File | What it does |
| --- | --- |
| `js/config.js` | Categories, colours, rewards, chapters, map colours. **Tweak things here.** |
| `js/app.js` | The screens: header, tabs, mission list, detail card, banner |
| `js/missions.js` | Loads missions and works out chapters, wanted level and time text |
| `js/map.js`, `js/map-style.js` | The map, blips, waypoint line, and the map's look |
| `js/geo.js` | My position and travel time estimates |
| `js/store.js` | Cash and finished missions, saved in `localStorage` |
| `js/html.js` | Templates that escape every value (mission text will come from emails) |
| `js/icons.js` | Icons |
| `js/sample-data.js` | Made-up missions for the demo |

To add a category, add a line to `CATEGORIES` in `js/config.js`.

## Mission JSON

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Must stay the same between syncs; progress is saved against it |
| `title` | string | Short and game-like, e.g. `Grab the parcel` |
| `category` | string | A key in `CATEGORIES`: `barber` `health` `clothes` `groceries` `parcel` `work` `gym` `laundry` `home` `bill` `other`. Unknown ones become `other` |
| `chapter` | string | `morning` `afternoon` `evening` `anytime`. Overdue missions always go in `heat` |
| `time` | string or null | `"HH:MM"`, 24-hour, Copenhagen time |
| `area` | string or null | District, e.g. `Nørrebro` |
| `place` | string or null | Name and/or address |
| `lat`, `lng` | number or null | Without both, the mission has no blip on the map |
| `cost` | string or null | `"≈ 350 kr"`, `"Already paid"`, `"Free"` |
| `tip` | string or null | One short, useful sentence |
| `reward` | number | Whole dollars, about 150–800. Falls back to the category's default |
| `overdue` | boolean | Each unfinished overdue mission is one wanted star, up to 5 |
| `dueDate` | string or null | `"YYYY-MM-DD"` |
| `source` | string | `calendar` `email` `reminder`. Stored, never shown |

## Privacy

This repo holds only code and made-up sample data. Never commit real missions, the
Apps Script URL or the secret key.

## Credits

Map: [MapLibre GL JS](https://maplibre.org), [OpenFreeMap](https://openfreemap.org),
© [OpenMapTiles](https://openmaptiles.org), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
Icons: [Lucide](https://lucide.dev) (ISC). Fonts: Anton and Inter (OFL).
