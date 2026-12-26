# Ritmo (phone app)

Ritmo is the phone side of the heart rate trainer. The live session page (`pulse/index.html`) reads the heart rate strap over Web Bluetooth on a Chromebook or PC. This app shows what those sessions add up to: morning readiness, weekly minutes, trends, a log and a CSV export. It installs to the iPhone Home Screen and works offline. It has no Bluetooth, because iOS does not offer Web Bluetooth to web apps.

Unlisted and marked `noindex`. No account and no analytics. Nothing leaves the phone unless sync is turned on, and then the app only downloads. Not a medical device.

## Status

Sessions arrive in one of two ways: automatic encrypted sync from the live session page (see `sync/README.md`, which needs a one-time Cloudflare setup), or importing the JSON backup file from the live session page (Trends, Download backup). Send to Apple Health and an optional morning reminder are planned and not built.

Not yet tested on a real iPhone or with real strap data. Checked in headless Chromium at iPhone 13 size with generated sample data, a hand-made backup file, and a sync round trip against a local copy of the sync service.

## Files

| File | Purpose |
| --- | --- |
| `store.js` | Pure logic: backup import, de-duplication, weekly minutes, readiness baseline and verdict, trend series, zones, CSV |
| `app.js` | Screens and local storage (`ritmo.v1`) |
| `link.js` | Sync client: sync code, key derivation, encryption, upload and download. Also loaded by the live session page |
| `sync/` | The Cloudflare Worker that stores the encrypted history |
| `sw.js`, `manifest.webmanifest`, icons | Offline shell and Home Screen install |
| `tests/store.test.js` | `node ritmo/tests/store.test.js` |

## Method and limits

- **Readiness** uses the same rule as the live session page: today's RMSSD against the mean and standard deviation of ln RMSSD over the previous 30 days, with at least 5 readings. Below minus 1 SD reads "go easy", above plus 1.5 SD reads "higher than usual". Readings flagged noisy are left out of the baseline. It is a personal trend guide and says nothing about health.
- **Weekly minutes**: easy minutes are total MAF walk time. Hard minutes are time inside the 4x4 work zone. Hard minutes count double toward 150, following the WHO 2020 guideline (150 to 300 moderate minutes or 75 to 150 vigorous minutes a week, or a mix). Coherence breathing and morning readings do not count. The week starts Monday, local time. Whether a MAF walk is truly "moderate" depends on the person; for the default zone it sits near 70 to 75% of estimated maximum heart rate.
- **MAF test trend** plots logged treadmill speed for walks at the incline logged most often, because speed at different inclines is not comparable. It relies on the speed and incline being typed in after each walk.
- **Zones** on the Settings screen are for reference. MAF is 180 minus age plus an adjustment (Maffetone). Maximum heart rate is estimated as 208 minus 0.7 times age (Tanaka et al. 2001), which can miss an individual by 10 beats or more; a measured maximum can be entered instead.
- **Coherence** scores come from the live session page's re-creation of the published HeartMath formula and will not match an Inner Balance sensor exactly.
- **Storage** is the browser's local storage on the phone. Clearing website data erases it; the CSV export and the backup file on the computer are the copies.
