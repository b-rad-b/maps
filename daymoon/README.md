# Daymoon

Personal sun and moon app: vitamin D window, a daily light plan, moon phases, dark-sky hours and eclipses.
Unlisted (noindex, not linked from the site hub). Live at `/daymoon/`.

Status: sky math, ZIP lookup, Today and Moon screens, profiles, sun session timer, vitamin D estimate, burn guard,
offline Home Screen install and lock screen reminders. The full log with supplements and CSV export is not built yet.

## Files

| File | Purpose |
| --- | --- |
| `sky.js` | Sun and moon math used by the app and the tests |
| `log.js` | CSV export and import and the IU to microgram conversion for Apple Health |
| `moon-320.jpg` | Full moon photo by Gregory H. Revera, CC BY-SA 3.0, from Wikimedia Commons (`File:FullMoon2010.jpg`), cropped to the disc and resized to 320 px. Shown with the unlit part shaded; libration and disc tilt are not drawn. |
| `dose.js` | Vitamin D estimate and burn guard; the formula and every assumption are in its header comment |
| `app.js`, `app.css`, `index.html` | The app |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Offline cache, Home Screen install, notification display. Bump `VERSION` in `sw.js` with each release |
| `push/` | Cloudflare Worker that delivers reminders; setup steps in `push/README.md` |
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
- Day browsing: other days are shown as of local noon (sun) and 9 PM (moon). Peak UV for days beyond the 2-day forecast is the clear-sky estimate and is labeled so.
- Moon details: distance is geocentric (center to center); apparent size is the geocentric angular diameter; constellation uses IAU boundaries; direction and height include standard refraction.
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
- Reminders: the app computes alert times for the next 14 days and sends only the alert text and times to the push
  service. Session warn and stop alerts are forecast predictions. After an update the app shows the new version on
  its second open, because the cached copy is served first.
- Log: supplements are entered by hand in IU and added to the day's total next to the sun estimate. The total mixes a label amount with an estimate, so it is a rough guide.
- CSV: one row per sun session or supplement, all people, times in UTC (ISO 8601). Import adds rows that are not already present, matches people by name (creating a person if needed), skips rows it cannot read and reports the count, and never deletes. Text that starts with =, +, - or @ is prefixed with an apostrophe on export so spreadsheets do not run it as a formula.
- Apple Health: a web app cannot use HealthKit. The Send to Apple Health button opens a shortcut the user makes once (`shortcuts://run-shortcut?name=...&input=text&text=<mcg>`) whose single action is Log Health Sample, type Vitamin D, unit mcg. Amount sent = IU / 40. Health stores it as Dietary Vitamin D at the time of the tap. One way only: the app cannot read Health or confirm the write. Not yet verified on a real iPhone.
- Guidance only, not medical advice.

## QA

`node tests/sky.test.js`: 440 checks against PyEphem (independent VSOP87 code) for Vail, Indianapolis, Seattle
and Miami on 8 dates across 2026 and 2027. Worst differences: sunrise, sunset, moonrise, moonset and
astronomical dusk 0.02 min; moon phase times 0.8 min; noon altitude 0.05 degrees; lit fraction 0.01 points; moon distance 12 km; moon direction under 0.01 degrees; moon height 0.08 degrees; constellation matched on all 32 rows.

`node tests/log.test.js`: 16 checks (CSV round trip with quotes, commas and line breaks, bad rows, foreign files, IU to mcg).

`node tests/dose.test.js`: 17 checks, including Holick's rule for each skin type and a second-source check against
McKenzie, Liley and Bjorn (2009): about 1 minute of full-body summer noon sun for about 1,000 IU, and skin damage
after about 15 minutes (the model gives 1.25 and 20 minutes at UV index 10 for type II).
