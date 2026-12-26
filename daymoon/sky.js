/* Daymoon sky math: thin, tested wrapper around Astronomy Engine (MIT, Don Cross).
   Works in the browser (global Sky) and in Node (module.exports) for tests.
   All inputs are JS Dates (UTC instants) plus latitude and longitude in degrees (WGS84). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vendor/astronomy.browser.min.js'));
  else root.Sky = factory(root.Astronomy);
})(typeof self !== 'undefined' ? self : this, function (A) {
  'use strict';
  const DAY = 86400000, SYNODIC = 29.530588;
  const obs = (lat, lon, elev) => new A.Observer(lat, lon, elev || 0);
  const d = (t) => (t ? t.date : null);

  // ---------- time zone helpers ----------
  function tzOffsetMin(date, tz) {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(date).reduce((o, x) => (o[x.type] = +x.value, o), {});
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - date.getTime()) / 60000);
  }
  function localParts(date, tz) {
    const t = new Date(date.getTime() + tzOffsetMin(date, tz) * 60000);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), dow: t.getUTCDay(), h: t.getUTCHours() + t.getUTCMinutes() / 60 };
  }
  // UTC instant of local wall time y-m-d h:00 in tz (m is 0-based; d may overflow)
  function localTime(y, m, dd, h, tz) {
    const guess = new Date(Date.UTC(y, m, dd, h || 0));
    let t = new Date(guess.getTime() - tzOffsetMin(guess, tz) * 60000);
    return new Date(guess.getTime() - tzOffsetMin(t, tz) * 60000);
  }
  function startOfLocalDay(date, tz) { const p = localParts(date, tz); return localTime(p.y, p.m, p.d, 0, tz); }

  /* Offline time zone estimate for a US point, from hand-drawn zone boundaries. Used only until the
     forecast service confirms the zone. Wrong within a county or two of a zone boundary, and for the
     Navajo Nation in Arizona (which keeps daylight time). */
  function guessTz(lat, lon) {
    if (lon > -68 && lat < 20) return 'America/Puerto_Rico';
    if (lat < 25 && lon < -150) return 'Pacific/Honolulu';
    if (lat > 51 && lon < -129) return 'America/Anchorage';
    if (lat > 31.3 && lat < 37 && lon > -114.82 && lon < -109.045) return 'America/Phoenix';
    let east; // longitude of the Eastern/Central line at this latitude
    if (lat > 41.7) east = -87.0; else if (lat > 40.7) east = lon < -86.93 && lon > -87.53 ? -86.93 : -87.53; else if (lat > 38.3) east = -87.53;
    else if (lat > 37.8) east = -86.8; else if (lat > 35) east = -85.5; else if (lat > 30.7) east = -85.2; else east = -85.0;
    if (lon > east) return 'America/New_York';
    const mountain = lat > 36.5 ? -101.0 : lat > 32 ? -103.05 : -104.9;
    if (lon > mountain) return 'America/Chicago';
    const pacific = lat < 42 ? -114.05 : lat < 45.5 ? -117.03 : -116.05;
    return lon > pacific ? 'America/Denver' : 'America/Los_Angeles';
  }

  // ---------- sun ----------
  function altitude(body, date, lat, lon) {
    const o = obs(lat, lon), eq = A.Equator(body, date, o, true, true);
    return A.Horizon(date, o, eq.ra, eq.dec, 'normal').altitude;
  }
  const sunAltitude = (date, lat, lon) => altitude(A.Body.Sun, date, lat, lon);
  const moonAltitude = (date, lat, lon) => altitude(A.Body.Moon, date, lat, lon);

  /* Sun events for the local day that contains `date` in `tz`.
     Any event that does not happen that day is null (polar day or night, or a low winter sun). */
  function sunDay(date, lat, lon, tz) {
    const o = obs(lat, lon), start = startOfLocalDay(date, tz), end = new Date(start.getTime() + DAY + 3600000);
    const within = (t) => (t && t >= start && t < end ? t : null);
    const noonHA = A.SearchHourAngle(A.Body.Sun, o, 0, start);
    const noon = noonHA.time.date, noonAlt = noonHA.hor.altitude;
    const cross = (dir, alt, from) => within(d(A.SearchAltitude(A.Body.Sun, o, dir, from, 1, alt)));
    return {
      start, noon, noonAlt,
      sunrise: within(d(A.SearchRiseSet(A.Body.Sun, o, +1, start, 1))),
      sunset: within(d(A.SearchRiseSet(A.Body.Sun, o, -1, noon, 1))),
      up10: noonAlt > 10 ? cross(+1, 10, start) : null, down10: noonAlt > 10 ? cross(-1, 10, noon) : null,
      up30: noonAlt > 30 ? cross(+1, 30, start) : null, down30: noonAlt > 30 ? cross(-1, 30, noon) : null,
      astroDusk: d(A.SearchAltitude(A.Body.Sun, o, -1, noon, 1, -18)),
      astroDawnNext: d(A.SearchAltitude(A.Body.Sun, o, +1, new Date(noon.getTime() + DAY / 2), 1, -18))
    };
  }
  // Sun altitude samples across a window, for the day chart
  function sunCurve(from, to, lat, lon, steps) {
    const out = [];
    for (let i = 0; i <= steps; i++) { const t = new Date(from.getTime() + (to - from) * i / steps); out.push({ t, alt: sunAltitude(t, lat, lon) }); }
    return out;
  }
  /* Clear-sky UV index estimate, used only when no forecast is available.
     Madronich (2007): UVI ~ 12.5 * mu^2.42 * (ozone/300)^-1.23, mu = cos(solar zenith angle).
     Ozone fixed at 300 DU; +6% per km of elevation. No cloud, aerosol or albedo terms. */
  function clearSkyUVI(sunAltDeg, elevM) {
    if (sunAltDeg <= 0) return 0;
    return 12.5 * Math.pow(Math.sin(sunAltDeg * Math.PI / 180), 2.42) * (1 + 0.06 * (elevM || 0) / 1000);
  }

  // ---------- moon ----------
  const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  // Named by ecliptic elongation: the four principal phases get a +/- 6 degree band (about half a day).
  function phaseName(elong) {
    const e = ((elong % 360) + 360) % 360;
    for (let q = 0; q < 4; q++) { const c = q * 90, diff = Math.min(Math.abs(e - c), 360 - Math.abs(e - c)); if (diff <= 6) return PHASES[q * 2]; }
    return PHASES[Math.floor(e / 90) * 2 + 1];
  }
  function moonState(date) {
    const elong = A.MoonPhase(date), ill = A.Illumination(A.Body.Moon, date);
    return { elong, fraction: ill.phase_fraction, waxing: elong < 180, name: phaseName(elong), ageDays: elong / 360 * SYNODIC };
  }
  function moonRiseSet(date, lat, lon) {
    const o = obs(lat, lon);
    return { rise: d(A.SearchRiseSet(A.Body.Moon, o, +1, date, 2)), set: d(A.SearchRiseSet(A.Body.Moon, o, -1, date, 2)) };
  }
  /* Extra moon facts. Distance is center of Earth to center of Moon. Size is the apparent diameter from
     Earth's center. Constellation uses the official IAU boundaries (the sky, not astrological signs).
     Direction and height are for the observer, with standard refraction. */
  const COMPASS = ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast', 'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'];
  const compass = (az) => COMPASS[Math.round(((az % 360) + 360) % 360 / 22.5) % 16];
  function moonDetail(date, lat, lon) {
    const lib = A.Libration(date), o = obs(lat, lon), j = A.Equator(A.Body.Moon, date, o, false, true), eq = A.Equator(A.Body.Moon, date, o, true, true);
    const hor = A.Horizon(date, o, eq.ra, eq.dec, 'normal'), ap = A.SearchLunarApsis(date);
    return { km: lib.dist_km, miles: lib.dist_km / 1.609344, diamDeg: lib.diam_deg, constellation: A.Constellation(j.ra, j.dec).name,
      azimuth: hor.azimuth, altitude: hor.altitude, direction: compass(hor.azimuth),
      apsis: { closest: ap.kind === 0, date: ap.time.date, km: ap.dist_km, miles: ap.dist_km / 1.609344 } };
  }
  const QUARTERS = ['New moon', 'First quarter', 'Full moon', 'Last quarter'];
  function nextPhases(date, count) {
    const out = []; let mq = A.SearchMoonQuarter(date);
    for (let i = 0; i < (count || 4); i++) { out.push({ quarter: mq.quarter, name: QUARTERS[mq.quarter], date: mq.time.date }); mq = A.NextMoonQuarter(mq); }
    return out;
  }
  // Traditional North American full moon names by calendar month (as popularized by the Old Farmer's Almanac)
  const MOON_NAMES = ['Wolf Moon', 'Snow Moon', 'Worm Moon', 'Pink Moon', 'Flower Moon', 'Strawberry Moon', 'Buck Moon', 'Sturgeon Moon', 'Harvest Moon', 'Hunter\u2019s Moon', 'Beaver Moon', 'Cold Moon'];
  const fullMoonName = (date, tz) => MOON_NAMES[localParts(date, tz).m];

  /* Dark-sky time for the night that begins on the local day of `date`:
     minutes between the end of astronomical twilight (sun -18 deg) and the next astronomical dawn
     with the moon below the horizon. Sampled every 2 minutes. Terrain is not modeled. */
  function darkSky(date, lat, lon, tz) {
    const s = sunDay(date, lat, lon, tz);
    if (!s.astroDusk || !s.astroDawnNext || s.astroDawnNext <= s.astroDusk) return { dusk: s.astroDusk, dawn: s.astroDawnNext, minutes: 0, nightMinutes: 0, spans: [] };
    const step = 120000, spans = []; let cur = null, minutes = 0;
    for (let t = s.astroDusk.getTime(); t <= s.astroDawnNext.getTime(); t += step) {
      const down = moonAltitude(new Date(t), lat, lon) < 0;
      if (down) { if (!cur) cur = { from: new Date(t), to: new Date(t) }; cur.to = new Date(t); }
      else if (cur) { spans.push(cur); cur = null; }
    }
    if (cur) spans.push(cur);
    for (const sp of spans) minutes += Math.round((sp.to - sp.from) / 60000);
    const nightMinutes = Math.round((s.astroDawnNext - s.astroDusk) / 60000);
    return { dusk: s.astroDusk, dawn: s.astroDawnNext, minutes, nightMinutes, spans };
  }

  // ---------- eclipses ----------
  const cap = (k) => k.charAt(0).toUpperCase() + k.slice(1);
  function lunarEclipses(date, lat, lon, count) {
    const out = []; let e = A.SearchLunarEclipse(date);
    for (let i = 0; i < (count || 2); i++) {
      const half = (e.sd_penum || 0) * 60000, pk = e.peak.date.getTime(); // visible if the moon is up at any point of the eclipse
      const visible = [-1, -0.5, 0, 0.5, 1].some((k) => moonAltitude(new Date(pk + k * half), lat, lon) > 0);
      out.push({ type: 'lunar', kind: cap(e.kind), date: e.peak.date, visible, upAtPeak: moonAltitude(e.peak.date, lat, lon) > 0 });
      e = A.NextLunarEclipse(e.peak);
    }
    return out;
  }
  function solarEclipses(date, lat, lon) {
    const o = obs(lat, lon), g = A.SearchGlobalSolarEclipse(date);
    let loc = A.SearchLocalSolarEclipse(date, o), n = 0;
    while (loc.peak.altitude <= 0 && n++ < 20) loc = A.NextLocalSolarEclipse(loc.peak.time, o);
    const sameAsGlobal = Math.abs(loc.peak.time.date - g.peak.date) < DAY;
    const out = [{ type: 'solar', kind: cap(g.kind), date: g.peak.date, visible: sameAsGlobal, obscuration: sameAsGlobal ? loc.obscuration : 0 }];
    if (!sameAsGlobal) out.push({ type: 'solar', kind: cap(loc.kind), date: loc.peak.time.date, visible: true, obscuration: loc.obscuration, local: true });
    return out;
  }

  return { guessTz, tzOffsetMin, localParts, localTime, startOfLocalDay, sunAltitude, moonAltitude, sunDay, sunCurve, clearSkyUVI, phaseName, moonState, moonDetail, compass, moonRiseSet, nextPhases, fullMoonName, darkSky, lunarEclipses, solarEclipses, SYNODIC };
});
