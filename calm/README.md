# Vaivén · calm practice (unlisted)

A personal, offline-capable web app for a daily calming practice: slow bilateral stimulation (a moving light, alternating tones, or both), guided resourcing exercises (calm place, container, helpers, quick reset with a breathing pacer), 5-4-3-2-1 grounding, an optional binaural calming sound, and a 0–10 calm log with CSV export.

**Not therapy.** There is no trauma-processing mode, by design. Stop is on every session screen and always goes to grounding; a "less calm" check-in stops the movement and goes to grounding; leaving the app mid-set does the same.

- Files: `index.html`, `app.css`, `engine.js` (light, tones, binaural, wake lock), `practices.js` (scripts), `app.js` (screens, flow, settings, log), `sw.js` (offline), `manifest.webmanifest`, icons.
- No build step, no libraries, no network calls. Settings and the log live in `localStorage` on the device.
- Timing: one pass = 1.1 s (slow), 0.85 s (medium) or 0.6 s (faster); default set = 16 passes (~18 s). Pendulum easing.
- Tones: 330 Hz sine, 0.26 s, panned hard left/right at each end of a pass.
- Calming sound: 200 Hz left / 206 or 210 Hz right (6 Hz or 10 Hz beat), fades in over 3 s at low gain, only during sets and the breathing pacer. Described as a relaxing sound, not brainwave entrainment.
- Light style: spinning globe (default) or glowing ball. The globe is an orthographic projection drawn on a canvas each frame from `earth.png` (Natural Earth 1:110m land, public domain, equirectangular 1024×512), tilted 23.4°, one turn per 14 s, west to east, starting centred on Tucson.
- `noindex`, not linked from the portfolio landing page.

Spec and evidence notes are in Brad's project (Vaivén calm practice app spec).
