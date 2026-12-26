# Daymoon

Personal sun and moon app: vitamin D window, a daily light plan, moon phases, dark-sky hours and eclipses.
Unlisted (noindex, not linked from the site hub). Live at `/daymoon/`.

Status: pieces 1 to 3 of 6 (sky math, ZIP lookup, Today and Moon screens, profiles, sun session timer, vitamin D
estimate and burn guard). The full log with supplements, offline install and reminders are not built yet.

## Files

| File | Purpose |
| --- | --- |
| `sky.js` | Sun and moon math used by the app and the tests |
| `dose.js` | Vitamin D estimate and burn guard; the formula and every assumption are in its header comment |
| `app.js`, `app.css`, `index.html` | The app |
| `vendor/astronomy.browser.min.js` | Astronomy Engine 2.1.19 by Don Cross, MIT license |
| `data/zcta.txt` | ZIP, latitude, longitude (one per line) |
| `tests/make_reference.py` | Builds `tests/reference.json` with PyEphem |
| `tests/sky.test.js` | `node tests/sky.test.js` |
| `tests/dose.test.js` | `node tests/dose.test.js` |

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
- Vitamin D estimate (`dose.js`): IU = 16,000 x (erythemal dose / MED) x skin fraction x age factor x low-sun factor.
  Holick's rule sets the 16,000. MED midpoints for Fitzpatrick types I to VI are 2, 3, 4, 5, 8 and 11 SED.
  The age factor falls from 1.0 at 20 to 0.5 at 80 (MacLaughlin and Holick 1985). The low-sun factor is 0 at 25 degrees
  and 1 at 50 degrees; it is this app's own approximation, not fitted to spectral data. Sunscreen on counts no IU.
- Burn guard: share of one MED received today, warning at 50% and stop at 75%. Credit stops at the stop line.
  Alerts sound only while the app is open. Sessions are computed from clock time, so a locked phone does not lose time.
- Sessions, profiles and places are stored only in this browser (localStorage).
- Guidance only, not medical advice.

## QA

`node tests/sky.test.js`: 326 checks against PyEphem (independent VSOP87 code) for Vail, Indianapolis, Seattle
and Miami on 8 dates across 2026 and 2027. Worst differences: sunrise, sunset, moonrise, moonset and
astronomical dusk 0.02 min; moon phase times 0.8 min; noon altitude 0.05 degrees; lit fraction 0.01 points.

`node tests/dose.test.js`: 17 checks, including Holick's rule for each skin type and a second-source check against
McKenzie, Liley and Bjorn (2009): about 1 minute of full-body summer noon sun for about 1,000 IU, and skin damage
after about 15 minutes (the model gives 1.25 and 20 minutes at UV index 10 for type II).
