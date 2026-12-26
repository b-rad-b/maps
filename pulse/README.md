# Ritmo live session (formerly Heart Coherence Trainer)

Restyled on 2026-12-26 to share the Ritmo phone app's dark palette (`../ritmo/app.css`). The change is CSS, the page title and one sentence of copy. No session logic changed, and the restyle was checked in demo mode only, not with a real strap.

A single-file, unlisted training tool. It reads any standard Bluetooth heart rate strap (Heart Rate Service 0x180D with RR intervals, for example a Polar H10) through Web Bluetooth and runs entirely in the browser.

- Coherence breathing with a pacer, optional background tone and session history
- Resonance rate finder, morning readiness check, MAF walk, 4x4 intervals, breath log and trends
- No account, no analytics. History is kept in the browser's local storage, with a JSON backup and restore on the Trends tab
- Optional phone sync: with a sync code set on the Trends tab, the history is encrypted in the browser and uploaded for the Ritmo phone app (`../ritmo/`, service in `../ritmo/sync/`). Off by default

Web Bluetooth works in Chrome and Edge on Windows, ChromeOS, macOS and Android. Safari and Chrome on iOS do not support it; a Web Bluetooth browser app such as Bluefy may work but is untested.

Not listed on the landing page and marked `noindex`. Not a medical device.
