# Ritmo (phone app)

Ritmo is the phone side of the heart rate trainer. The live session page (`pulse/index.html`) reads the heart rate strap over Web Bluetooth on a Chromebook or PC. This app shows what those sessions add up to: morning readiness, weekly minutes, trends, a log and a CSV export. It installs to the iPhone Home Screen and works offline. It has no Bluetooth, because iOS does not offer Web Bluetooth to web apps.

Unlisted and marked `noindex`. No account and no analytics. Nothing leaves the phone unless sync is turned on, and then the app only downloads. Not a medical device.

## Status

Sessions arrive in one of two ways: automatic encrypted sync from the live session page (see `sync/README.md`, which needs a one-time Cloudflare setup), or importing the JSON backup file from the live session page (Trends, Download backup). Send to Apple Health is built (see Method and limits). An optional morning reminder is planned and not built.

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
- **Apple Health**: a web app cannot use HealthKit. With the buttons turned on in Settings, a session in the Log gets a Send to Apple Health button that opens a shortcut the user makes once (`shortcuts://run-shortcut?name=<name>&input=text&text=<number>`), the same hand-off Daymoon uses. Four shortcuts, one number each: `Ritmo Walk` (Log Workout, Walking, minutes) for MAF walks, `Ritmo Intervals` (Log Workout, High Intensity Interval Training, minutes) for 4x4, `Ritmo Mindful` (Adjust Date, then Log Health Sample, Mindful Minutes, starting that many minutes ago) for coherence breathing, and `Ritmo Resting HR` (Log Health Sample, Resting Heart Rate) for morning readings. Limits: one way only, the app cannot confirm the write; entries are dated at the time of the tap, not the session; only the summary number is sent; HRV is never sent, because Health's HRV type is SDNN and this app measures RMSSD; the morning heart rate is a two-minute seated reading, not Apple's own resting heart rate calculation; noisy readings, sample sessions and heart rates outside 30 to 120 are not offered. Log Workout needs 0 typed into both Calories and Distance; with those left empty it fails with a generic "There was a problem running the shortcut". Verified on a real iPhone on 2026-12-25: `Ritmo Walk` builds a one-minute Walking workout from the test button. `Ritmo Mindful` was also verified that day: on that iPhone the Mindful Minutes action has a Start Date and no end date, and the entry ends when the shortcut runs. Health stored the start with its seconds dropped (a one-minute test tapped at 10:46:58 was stored as 10:45:00 to 10:46:58), so the app sends one minute less when the tap falls in the second half of a clock minute, which keeps the stored length within 30 seconds of the session (`mindfulMinutes` in `store.js`). `Ritmo Intervals` and `Ritmo Resting HR` come from third-party descriptions and are not yet verified in the Health app.

## Morning reminder (optional, off by default)

Settings, Morning reminder schedules one lock screen alert a day at a chosen time, as a prompt to take the two minute readiness reading on the computer. It reuses the push service in `daymoon/push` unchanged: paste the same workers.dev address Daymoon uses. Ritmo registers as its own device with that service, so the two apps' alerts do not affect each other.

- The service receives the alert text and its times, plus the phone's push subscription. It never receives a session, a heart rate or a name.
- The schedule covers the next 14 days and renews each time Ritmo opens, so it lapses if the app is not opened for two weeks.
- A day is skipped once a morning reading dated that day has synced to the phone before the alert time (`nudgeTimes` in `store.js`).
- On iPhone, notifications work only when Ritmo is opened from its Home Screen icon.
- Checked in headless Chromium against a stand-in service that applies the real service's input rules (`daymoon/push/src/rules.js`), with the browser's push subscription faked. Not yet delivered to a real iPhone.
