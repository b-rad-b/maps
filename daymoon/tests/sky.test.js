// Run: node tests/sky.test.js   (from daymoon/). Compares sky.js with the PyEphem reference.
const S = require('../sky.js'), ref = require('./reference.json');
const A = require('../vendor/astronomy.browser.min.js');
let fail = 0, n = 0; const worst = {};
function near(label, got, want, tolMin, ctx) {
  n++; const diff = Math.abs(new Date(got) - new Date(want)) / 60000;
  worst[label] = Math.max(worst[label] || 0, diff);
  if (!(diff <= tolMin)) { fail++; console.log('FAIL', label, ctx, 'got', got && new Date(got).toISOString(), 'want', want, diff.toFixed(1) + ' min'); }
}
for (const r of ref.sites) {
  const from = new Date(r.from), o = new A.Observer(r.lat, r.lon, 0), ctx = r.site + ' ' + r.from.slice(0, 10);
  near('sunrise', A.SearchRiseSet(A.Body.Sun, o, +1, from, 2).date, r.sunrise, 2, ctx);
  near('sunset', A.SearchRiseSet(A.Body.Sun, o, -1, from, 2).date, r.sunset, 2, ctx);
  near('solar noon', A.SearchHourAngle(A.Body.Sun, o, 0, from).time.date, r.noon, 2, ctx);
  const mrs = S.moonRiseSet(from, r.lat, r.lon);
  near('moonrise', mrs.rise, r.moonrise, 2, ctx); near('moonset', mrs.set, r.moonset, 2, ctx);
  near('astronomical dusk', A.SearchAltitude(A.Body.Sun, o, -1, new Date(r.noon), 1, -18).date, r.astro_dusk, 2, ctx);
  n++; const fr = Math.abs(S.moonState(from).fraction - r.moon_fraction); worst['moon fraction (pts)'] = Math.max(worst['moon fraction (pts)'] || 0, fr * 100);
  if (fr > 0.01) { fail++; console.log('FAIL fraction', ctx, fr); }
  const md = S.moonDetail(from, r.lat, r.lon);
  n++; const dk = Math.abs(md.km - r.moon_km); worst['moon distance (km)'] = Math.max(worst['moon distance (km)'] || 0, dk); if (dk > 100) { fail++; console.log('FAIL moon distance', ctx, dk); }
  n++; if (md.constellation !== r.moon_const) { fail++; console.log('FAIL constellation', ctx, md.constellation, r.moon_const); }
  n++; const da = Math.abs(((md.azimuth - r.moon_az + 540) % 360) - 180); worst['moon direction (deg)'] = Math.max(worst['moon direction (deg)'] || 0, da); if (da > 0.2) { fail++; console.log('FAIL moon azimuth', ctx, da); }
  if (r.moon_alt > 10) { n++; const dh = Math.abs(md.altitude - r.moon_alt); worst['moon height above 10 deg (deg)'] = Math.max(worst['moon height above 10 deg (deg)'] || 0, dh); if (dh > 0.15) { fail++; console.log('FAIL moon altitude', ctx, dh); } }
  n++; const na = Math.abs(A.SearchHourAngle(A.Body.Sun, o, 0, from).hor.altitude - r.noon_alt); worst['noon altitude (deg)'] = Math.max(worst['noon altitude (deg)'] || 0, na);
  if (na > 0.1) { fail++; console.log('FAIL noon alt', ctx, na); }
}
let mq = A.SearchMoonQuarter(new Date('2026-12-25T00:00:00Z'));
const names = ['New moon', 'First quarter', 'Full moon', 'Last quarter'];
for (const p of ref.phases.slice(0, 48)) {
  if (names[mq.quarter] !== p.name) { fail++; console.log('FAIL phase order', p, names[mq.quarter]); }
  near('moon phase time', mq.time.date, p.date, 5, p.name); mq = A.NextMoonQuarter(mq);
}
// Known values: sunDay for Vail on 2026-12-25 (America/Phoenix, UTC-7, no DST)
const s = S.sunDay(new Date('2026-12-25T18:00:00Z'), 32.0476, -110.712, 'America/Phoenix');
near('Vail sunrise 7:21 AM MST', s.sunrise, '2026-12-25T14:21:00Z', 1.5, ''); near('Vail sunset 5:25 PM MST', s.sunset, '2026-12-26T00:25:00Z', 1.5, '');
n++; if (S.phaseName(204) !== 'Waning gibbous' || S.phaseName(178) !== 'Full moon' || S.phaseName(3) !== 'New moon' || S.phaseName(95) !== 'First quarter') { fail++; console.log('FAIL phaseName'); }
n++; if (S.tzOffsetMin(new Date('2027-07-01T00:00:00Z'), 'America/Phoenix') !== -420 || S.tzOffsetMin(new Date('2027-07-01T00:00:00Z'), 'America/Chicago') !== -300) { fail++; console.log('FAIL tz'); }
const tzs = [[32.0476, -110.712, 'America/Phoenix'], [39.7684, -86.1581, 'America/New_York'], [41.8781, -87.6298, 'America/Chicago'], [41.5934, -87.3464, 'America/Chicago'], [47.6062, -122.3321, 'America/Los_Angeles'], [39.7392, -104.9903, 'America/Denver'], [25.7617, -80.1918, 'America/New_York'], [21.3069, -157.8583, 'Pacific/Honolulu'], [31.7619, -106.485, 'America/Denver'], [30.4213, -87.2169, 'America/Chicago'], [36.1627, -86.7816, 'America/Chicago'], [33.749, -84.388, 'America/New_York'], [42.3314, -83.0458, 'America/New_York'], [43.615, -116.2023, 'America/Denver'], [36.1699, -115.1398, 'America/Los_Angeles'], [35.0844, -106.6504, 'America/Denver'], [32.7767, -96.797, 'America/Chicago'], [61.2181, -149.9003, 'America/Anchorage']];
for (const [la, lo, want] of tzs) { n++; if (S.guessTz(la, lo) !== want) { fail++; console.log('FAIL guessTz', la, lo, S.guessTz(la, lo), want); } }
console.log('worst differences vs PyEphem:'); for (const k in worst) console.log('  ' + k + ': ' + worst[k].toFixed(2) + (k.includes('(') ? '' : ' min'));
console.log(n - fail + ' of ' + n + ' checks passed'); process.exit(fail ? 1 : 0);
