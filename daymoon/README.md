# Daymoon

Personal sun and moon app: vitamin D window, a daily light plan, moon phases, dark-sky hours and eclipses.
Unlisted (noindex, not linked from the site hub). Live at `/daymoon/`.

Status: pieces 1 and 2 of 6 (sky math, ZIP lookup, Today and Moon screens). Timed sun sessions, the vitamin D
estimate, the log, offline install and reminders are not built yet.

## Files

| File | Purpose |
| --- | --- |
| `sky.js` | Sun and moon math used by the app and the tests |
| `app.js`, `app.css`, `index.html` | The app |
| `vendor/astronomy.browser.min.js` | Astronomy Engine 2.1.19 by Don Cross, MIT license |
| `data/zcta.txt` | ZIP, latitude, longitude (one per line) |
| `tests/make_reference.py` | Builds `tests/reference.json` with PyEphem |
| `tests/sky.test.js` | `node tests/sky.test.js` |

## Data notes

- **Coordinates:** WGS84 latitude and longitude in decimal degrees. Times are shown in the place's IANA time zone.
- **ZIP codes:** US Census Bureau 2024 Gazetteer, ZIP Code Tabulation Areas (33,791 rows, file dated Aug 2024).
  Each ZIP uses the Census internal point, rounded to 4 decimals (about 11 m). ZCTAs approximate USPS ZIPs.
  PO box and single-building ZIPs are missing. No place names are in the table, so places are labeled by ZIP or by a name you type.
- **Time zone:** estimated offline from simple boundary lines in `sky.js` (`guessTz`), then replaced by the zone
  Open-Meteo returns. The estimate can be wrong within a county or two of a zone line and on the Navajo Nation.
- **UV index:** Open-Meteo hourly `uv_index` (CC BY 4.0, free for non-commercial use), cached for one hour.
  Offline it falls back to a clear-sky formula, UVI = 12.5 x cos(zenith)^2.42 at 300 DU ozone (Madronich 2007),
  plus 6% per km of elevation. The fallback ignores cloud, haze and snow and is labeled in the app.
- **Sun and moon:** Astronomy Engine. Rise and set use the standard 34' refraction and a flat sea-level horizon,
  so mountains delay what you actually see.

## Method and limits

- Vitamin D window = sun 30 degrees or more above the horizon. This is a rule of thumb, not a measurement.
- Light plan thresholds: sunrise to 10 degrees (sunrise light), above 10 degrees (UVA), above 30 degrees (UVB).
  The 10 degree UVA line is a working value. Rows from Jack Kruse are labeled limited evidence.
- Dark-sky hours = sun 18 degrees or more below the horizon and the moon below the horizon, sampled every 2 minutes.
- Lunar eclipses are "visible" when the moon is above the horizon at some point of the penumbral phase.
- Moon drawing is not rotated for the observer's sky orientation.
- Guidance only, not medical advice.

## QA

`node tests/sky.test.js`: 326 checks against PyEphem (independent VSOP87 code) for Vail, Indianapolis, Seattle
and Miami on 8 dates across 2026 and 2027. Worst differences: sunrise, sunset, moonrise, moonset and
astronomical dusk 0.02 min; moon phase times 0.8 min; noon altitude 0.05 degrees; lit fraction 0.01 points.
