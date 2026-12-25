/* Daymoon app shell: Today, Moon and Settings (location). Sky math lives in sky.js.
   Everything is computed on the device. The only network calls are the optional UV forecast
   (Open-Meteo, CC BY 4.0) and the bundled ZIP table (data/zcta.txt, US Census 2024 gazetteer). */
(function () {
  'use strict';
  const S = window.Sky, KEY = 'daymoon.v1', DAY = 86400000;
  const VAIL = { label: 'Vail, AZ', lat: 32.0476, lon: -110.712, tz: 'America/Phoenix', elev: 980 };
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  // ---------- state ----------
  let st = { loc: VAIL, saved: [VAIL], uv: null };
  try { const raw = JSON.parse(localStorage.getItem(KEY)); if (raw && raw.loc) st = Object.assign(st, raw); } catch (e) { /* first run */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
  let tab = 'today', calOffset = 0, msg = '', cache = {};

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (t) => new Date(Math.round(t.getTime() / 60000) * 60000);
  const fmt = (t, opts) => new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: st.loc.tz }, opts)).format(rnd(t));
  const time = (t) => (t ? fmt(t, { hour: 'numeric', minute: '2-digit' }) : 'none');
  const dayShort = (t) => fmt(t, { weekday: 'short', month: 'short', day: 'numeric' });
  const span = (a, b) => time(a) + ' to ' + time(b);
  const dur = (m) => (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : ''));
  const memo = (k, fn) => (k in cache ? cache[k] : (cache[k] = fn()));
  const locKey = () => st.loc.lat.toFixed(3) + ',' + st.loc.lon.toFixed(3) + ',' + st.loc.tz;
  const dayKey = (t) => { const p = S.localParts(t, st.loc.tz); return p.y + '-' + p.m + '-' + p.d; };

  // Moon disc. Lit side is on the right when waxing as seen from the northern hemisphere, mirrored south of the equator.
  function moonSvg(fraction, waxing, size, label) {
    const r = 46, f = Math.max(0, Math.min(1, fraction)), right = waxing === (st.loc.lat >= 0);
    const rx = (r * Math.abs(1 - 2 * f)).toFixed(2), limb = right ? 1 : 0, term = (f < 0.5) === right ? 0 : 1;
    const lit = f < 0.004 ? '' : f > 0.996 ? `<circle cx="50" cy="50" r="${r}" fill="#E8EEF8"/>` :
      `<path d="M50 ${50 - r} A${r} ${r} 0 0 ${limb} 50 ${50 + r} A${rx} ${r} 0 0 ${term} 50 ${50 - r}Z" fill="#E8EEF8"/>`;
    const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" ${a11y}><circle cx="50" cy="50" r="${r}" fill="#0B1220"/>${lit}<circle cx="50" cy="50" r="${r}" fill="none" stroke="#A9B6CC" stroke-width="${size < 40 ? 4 : 1.5}"/></svg>`;
  }
  const uvWord = (u) => (u < 3 ? 'low' : u < 6 ? 'moderate' : u < 8 ? 'high' : u < 11 ? 'very high' : 'extreme'); // WHO exposure categories

  // ---------- UV forecast (optional, cached one hour) ----------
  function uvNow(now, sunAlt) {
    const u = st.uv;
    if (u && u.key === locKey() && u.t && u.t.length) {
      const x = now.getTime() / 1000;
      for (let i = 0; i < u.t.length - 1; i++) {
        if (x >= u.t[i] && x <= u.t[i + 1] && u.v[i] != null && u.v[i + 1] != null) {
          const k = (x - u.t[i]) / (u.t[i + 1] - u.t[i]);
          return { uvi: u.v[i] + (u.v[i + 1] - u.v[i]) * k, source: 'Forecast with cloud, Open-Meteo' };
        }
      }
    }
    return { uvi: S.clearSkyUVI(sunAlt, st.loc.elev), source: 'Clear-sky estimate, no cloud data' };
  }
  function fetchUv(force) {
    const key = locKey();
    if (!force && st.uv && st.uv.key === key && Date.now() - st.uv.at < 3600000) return;
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + st.loc.lat.toFixed(4) + '&longitude=' + st.loc.lon.toFixed(4) +
      '&hourly=uv_index&timezone=auto&timeformat=unixtime&forecast_days=2';
    fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((j) => {
      if (key !== locKey() || !j.hourly || !j.hourly.uv_index) return;
      st.uv = { key: '', at: Date.now(), t: j.hourly.time, v: j.hourly.uv_index };
      if (j.timezone && j.timezone !== st.loc.tz) { st.loc.tz = j.timezone; st.loc.tzGuess = false; cache = {}; }
      if (typeof j.elevation === 'number') st.loc.elev = j.elevation;
      st.uv.key = locKey(); syncSaved(); save(); render();
    }).catch(() => { /* offline or rate limited: the clear-sky estimate is used and labeled */ });
  }
  function syncSaved() { const i = st.saved.findIndex((p) => p.label === st.loc.label); if (i >= 0) st.saved[i] = st.loc; }

  // ---------- Today ----------
  function chart(sd, now) {
    const from = new Date((sd.sunrise || new Date(sd.noon.getTime() - 6 * 3600000)).getTime() - 2700000);
    const to = new Date((sd.sunset || new Date(sd.noon.getTime() + 6 * 3600000)).getTime() + 2700000);
    const W = 342, H = 92, top = 12, maxAlt = Math.max(sd.noonAlt, 35) + 2;
    const x = (t) => (t - from) / (to - from) * W, y = (a) => H - Math.max(a, 0) / maxAlt * (H - top);
    const pts = S.sunCurve(from, to, st.loc.lat, st.loc.lon, 48).map((p) => x(p.t).toFixed(1) + ' ' + y(p.alt).toFixed(1)).join(' L');
    const line = (alt, text) => `<line x1="0" y1="${y(alt).toFixed(1)}" x2="${W}" y2="${y(alt).toFixed(1)}" stroke="#A9B6CC" stroke-width="1" stroke-dasharray="3 4"/><text x="2" y="${(y(alt) - 4).toFixed(1)}" fill="#A9B6CC" font-size="11">${text}</text>`;
    const win = sd.up30 && sd.down30 ? `<rect x="${x(sd.up30).toFixed(1)}" y="${top}" width="${(x(sd.down30) - x(sd.up30)).toFixed(1)}" height="${H - top}" fill="#F6B93B" opacity=".2"/>` : '';
    const nowAlt = S.sunAltitude(now, st.loc.lat, st.loc.lon);
    const mark = now > from && now < to ? `<line x1="${x(now).toFixed(1)}" y1="${top}" x2="${x(now).toFixed(1)}" y2="${H}" stroke="#F2F5FA" stroke-width="1"/><circle cx="${x(now).toFixed(1)}" cy="${y(nowAlt).toFixed(1)}" r="7" fill="#F6B93B" stroke="#0E1726" stroke-width="2"/>` : '';
    const tick = (t, text, anchor) => (t ? `<text x="${Math.min(W - 2, Math.max(2, x(t))).toFixed(1)}" y="${H + 16}" text-anchor="${anchor}" fill="#A9B6CC" font-size="11">${text}</text>` : '');
    return `<svg viewBox="0 0 ${W} ${H + 20}" width="100%" role="img" aria-label="Sun height through the day. Peak ${sd.noonAlt.toFixed(1)} degrees at ${time(sd.noon)}.">${win}${line(30, '30° vitamin D line')}${line(10, '10°')}
      <line x1="0" y1="${H}" x2="${W}" y2="${H}" stroke="#2A3A56" stroke-width="2"/><path d="M${pts}" fill="none" stroke="#F6B93B" stroke-width="2.5"/>${mark}
      ${tick(sd.sunrise, time(sd.sunrise), 'middle')}${tick(sd.noon, 'noon ' + time(sd.noon), 'middle')}${tick(sd.sunset, time(sd.sunset), 'middle')}</svg>`;
  }
  function plan(sd) {
    const it = (color, name, when, text, tag) => `<div class="it"><span class="dot" style="background:${color}"></span><div><div class="row"><strong>${name}</strong><span class="when" style="color:${color}">${when}</span></div><div class="sm">${text}</div><div class="tag">${tag}</div></div></div>`;
    const rows = [];
    if (sd.sunrise) rows.push(it('#F6B93B', 'Sunrise light', sd.up10 ? span(sd.sunrise, sd.up10) : 'From ' + time(sd.sunrise), 'Be outside 5 to 10 minutes, longer under cloud, without sunglasses. Never stare at the sun.', 'Huberman · well supported'));
    if (sd.up10) rows.push(it('#FFC9A8', 'UVA arrives', 'From ' + time(sd.up10), 'The sun passes 10°. Morning skin exposure before the midday window.', 'Kruse · limited evidence'));
    rows.push(sd.up30 && sd.down30 ? it('#F6B93B', 'UVB and vitamin D', span(sd.up30, sd.down30), 'The sun is above 30°. Skin can make vitamin D in this window.', 'Holick · rule of thumb')
      : it('#A9B6CC', 'UVB and vitamin D', 'None today', 'The sun peaks at ' + sd.noonAlt.toFixed(1) + '°, below the 30° line. Little or no vitamin D from sun today.', 'Holick · rule of thumb'));
    if (sd.sunset) rows.push(it('#FFC9A8', 'Sunset light', sd.down10 ? span(sd.down10, sd.sunset) : 'Until ' + time(sd.sunset), 'A few minutes of low evening sun outdoors.', 'Huberman · some evidence'));
    if (sd.sunset) rows.push(it('#8FC1FF', 'Dim and warm light', 'After ' + time(sd.sunset), 'Lower the lights, cut blue light, and keep it dark by bedtime.', 'Huberman and Kruse · well supported'));
    return rows.join('');
  }
  function today(now) {
    const L = st.loc, sd = memo('sun' + locKey() + dayKey(now), () => S.sunDay(now, L.lat, L.lon, L.tz));
    const alt = S.sunAltitude(now, L.lat, L.lon), uv = uvNow(now, alt), ms = S.moonState(now), mrs = S.moonRiseSet(now, L.lat, L.lon);
    const dk = memo('dark' + locKey() + dayKey(now), () => S.darkSky(now, L.lat, L.lon, L.tz));
    let status;
    if (!sd.up30) status = 'No vitamin D window today. The sun stays below 30°.';
    else if (now < sd.up30) status = 'Vitamin D window opens at ' + time(sd.up30) + '.';
    else if (now <= sd.down30) status = 'In the vitamin D window until ' + time(sd.down30) + '.';
    else status = 'Today\u2019s vitamin D window closed at ' + time(sd.down30) + '.';
    const up = mrs.rise && mrs.set && mrs.set < mrs.rise;
    return `<div class="row"><div><div class="lab">${fmt(now, { weekday: 'short', month: 'short', day: 'numeric' })} · ${time(now)}</div><h1>${esc(L.label)}</h1></div>
        <button class="pill" data-tab="settings">Change place</button></div>
      <div class="card"><div class="stats">
        <div><div class="lab">UV index now</div><div class="num">${uv.uvi.toFixed(1)} <span class="sm">${uvWord(uv.uvi)}</span></div></div>
        <div><div class="lab">Sun height</div><div class="num">${alt > 0 ? alt.toFixed(0) + '°' : 'Down'}</div></div></div>
        <div style="margin-top:10px;font-weight:600" class="sunc">${status}</div><div class="xs" style="margin-top:4px">${uv.source}</div></div>
      <div class="card"><div class="row"><div class="lab">Vitamin D window</div><div class="when sunc" style="font-size:14px;font-weight:600">${sd.up30 ? span(sd.up30, sd.down30) : 'None today'}</div></div>
        <div style="margin-top:8px">${chart(sd, now)}</div><div class="sm" style="margin-top:6px">Peak sun height today is ${sd.noonAlt.toFixed(1)}° at ${time(sd.noon)}.</div></div>
      <div class="card"><div class="lab">Light plan today</div><div class="plan">${plan(sd)}</div></div>
      <button class="card" data-tab="moon">${moonSvg(ms.fraction, ms.waxing, 44)}<span><span class="lab" style="display:block">Tonight</span>
        <span style="font-size:16px;font-weight:600;display:block">${ms.name}, ${Math.round(ms.fraction * 100)}% lit</span>
        <span class="sm">${up ? 'Sets ' + time(mrs.set) : 'Rises ' + time(mrs.rise)} · ${dk.minutes ? 'dark sky ' + dur(dk.minutes) : 'no fully dark sky tonight'}</span></span></button>
      <div class="xs">Timed sessions, the vitamin D estimate and the log arrive in the next build. Times ignore mountains on the horizon. Guidance only, not medical advice.</div>`;
  }

  // ---------- Moon ----------
  function nights(now, count) {
    return memo('nights' + count + locKey() + dayKey(now), () => {
      const out = [];
      for (let i = 0; i < count; i++) { const t = new Date(now.getTime() + i * DAY); out.push(Object.assign({ t }, S.darkSky(t, st.loc.lat, st.loc.lon, st.loc.tz))); }
      return out;
    });
  }
  function calendar(now) {
    const tz = st.loc.tz, p = S.localParts(now, tz), first = S.localTime(p.y, p.m + calOffset, 1, 21, tz), fp = S.localParts(first, tz);
    const days = new Date(Date.UTC(fp.y, fp.m + 1, 0)).getUTCDate();
    let cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<div class="h">${d}</div>`).join('') + '<div></div>'.repeat(fp.dow);
    for (let d = 1; d <= days; d++) {
      const t = S.localTime(fp.y, fp.m, d, 21, tz), m = S.moonState(t), isToday = calOffset === 0 && d === p.d;
      cells += `<div class="d${isToday ? ' today' : ''}" title="${m.name}, ${Math.round(m.fraction * 100)}% lit">${moonSvg(m.fraction, m.waxing, 26)}<span>${d}</span></div>`;
    }
    return `<div class="row" style="margin-bottom:8px"><button class="icon" data-cal="-1" aria-label="Previous month">‹</button>
      <strong>${fmt(first, { month: 'long', year: 'numeric' })}</strong><button class="icon" data-cal="1" aria-label="Next month">›</button></div>
      <div class="cal">${cells}</div><div class="xs" style="margin-top:8px">Phase at 9 PM each night.</div>`;
  }
  function moon(now) {
    const L = st.loc, ms = S.moonState(now), mrs = S.moonRiseSet(now, L.lat, L.lon), pct = Math.round(ms.fraction * 100);
    const ph = memo('ph' + Math.floor(now / 3600000), () => S.nextPhases(now, 4));
    const icon = { 0: [0, true], 1: [0.5, true], 2: [1, true], 3: [0.5, false] };
    const phases = ph.map((q) => `<div>${moonSvg(icon[q.quarter][0], icon[q.quarter][1], 32)}<div style="font-weight:600">${q.quarter === 2 ? S.fullMoonName(q.date, L.tz) : q.name}</div><div class="xs">${dayShort(q.date)}</div><div class="xs">${time(q.date)}</div></div>`).join('');
    const wk = nights(now, 7), maxNight = Math.max.apply(null, wk.map((n) => n.nightMinutes).concat(1));
    const week = wk.map((n) => `<span>${fmt(n.t, { weekday: 'short', day: 'numeric' })}</span><span class="bar"><i style="width:${(n.minutes / maxNight * 100).toFixed(0)}%"></i></span>
      <span></span><span class="xs">${n.minutes ? dur(n.minutes) + ': ' + n.spans.map((s) => span(s.from, s.to)).join(', ') : 'Moon is up all night'}</span>`).join('');
    const month = nights(now, 30), best = month.filter((n) => n.nightMinutes && n.minutes >= n.nightMinutes - 4);
    const bestLine = best.length ? 'Moonless all night: ' + dayShort(best[0].t) + (best.length > 1 ? ' to ' + dayShort(best[best.length - 1].t) : '') + '.' : 'No fully moonless nights in the next 30 days.';
    const ecl = memo('ecl' + locKey() + dayKey(now), () => S.lunarEclipses(now, L.lat, L.lon, 2).concat(S.solarEclipses(now, L.lat, L.lon)).sort((a, b) => a.date - b.date));
    const eclRows = ecl.map((e) => {
      const where = !e.visible ? 'Not visible here' : e.type === 'solar' ? 'Visible here, ' + Math.round(e.obscuration * 100) + '% of the sun covered, peak ' + time(e.date)
        : e.upAtPeak ? 'Visible here, peak ' + time(e.date) : 'Partly visible here, peak ' + time(e.date) + ' with the moon below the horizon';
      return `<div style="font-size:14px;margin-top:8px"><strong>${fmt(e.date, { month: 'short', day: 'numeric', year: 'numeric' })}</strong> · ${e.kind.toLowerCase()} ${e.type}<div class="${e.visible ? 'moonc' : 'sm'}" style="font-size:13px;font-weight:${e.visible ? 600 : 400}">${where}</div></div>`;
    }).join('');
    return `<div><div class="lab">Moon · ${esc(L.label)}</div><h1>${ms.name}</h1></div>
      <div class="card" style="display:flex;gap:16px;align-items:center">${moonSvg(ms.fraction, ms.waxing, 112, 'Moon ' + pct + ' percent lit, ' + ms.name)}
        <div style="display:flex;flex-direction:column;gap:6px;font-size:14px"><div class="num moonc" style="font-size:30px">${pct}% lit</div>
        <div>Moonrise <strong>${time(mrs.rise)}</strong> <span class="xs">${mrs.rise ? fmt(mrs.rise, { weekday: 'short' }) : ''}</span></div>
        <div>Moonset <strong>${time(mrs.set)}</strong> <span class="xs">${mrs.set ? fmt(mrs.set, { weekday: 'short' }) : ''}</span></div>
        <div class="sm">Day ${ms.ageDays.toFixed(1)} of 29.5</div></div></div>
      <div class="card"><div class="lab" style="margin-bottom:10px">Next phases</div><div class="phases">${phases}</div></div>
      <div class="card"><div class="lab" style="margin-bottom:10px">Dark-sky hours, next 7 nights</div><div class="night">${week}</div>
        <div class="sm" style="margin-top:10px">${bestLine}</div><div class="xs" style="margin-top:4px">Dark sky means the sun is 18° or more below the horizon and the moon is down.</div></div>
      <div class="card">${calendar(now)}</div>
      <div class="card"><div class="lab" style="margin-bottom:4px">Eclipses</div>${eclRows}<div class="xs" style="margin-top:8px">Dates and times are for ${esc(L.label)}. Penumbral lunar eclipses are subtle and easy to miss.</div></div>`;
  }

  // ---------- Settings: location ----------
  function settings() {
    const L = st.loc;
    const places = st.saved.map((p, i) => `<div class="place"><button class="pill${p.label === L.label ? ' on' : ''}" data-place="${i}">${esc(p.label)} <span class="xs">${p.lat.toFixed(2)}°, ${p.lon.toFixed(2)}°</span></button>
      ${st.saved.length > 1 ? `<button class="icon" data-del="${i}" aria-label="Remove ${esc(p.label)}">×</button>` : ''}</div>`).join('');
    return `<h1>Settings</h1>
      <div class="card"><div class="lab" style="margin-bottom:8px">Add a place by ZIP code</div>
        <form id="zipform" style="display:flex;flex-direction:column;gap:8px"><label class="sm" for="zip">US ZIP code</label><input class="in" id="zip" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" autocomplete="postal-code" required>
        <label class="sm" for="zname">Name for this place (optional)</label><input class="in" id="zname" maxlength="30" placeholder="For example, Mom and Dad">
        <button class="ghost" type="submit">Add and switch</button></form>
        <button class="pill" id="geo" style="width:100%;margin-top:8px">Use my current location</button>
        <div class="sm" id="msg" role="status" style="margin-top:8px">${esc(msg)}</div></div>
      <div class="card"><div class="lab" style="margin-bottom:8px">Saved places</div><div style="display:flex;flex-direction:column;gap:6px">${places}</div>
        <div class="xs" style="margin-top:10px">Now using ${esc(L.label)}: ${Math.abs(L.lat).toFixed(4)}° ${L.lat >= 0 ? 'N' : 'S'}, ${Math.abs(L.lon).toFixed(4)}° ${L.lon >= 0 ? 'E' : 'W'} (WGS84), time zone ${esc(L.tz)}${L.tzGuess ? ' (estimated from the map, confirmed when the app is online)' : ''}.</div></div>
      <div class="card"><div class="lab" style="margin-bottom:8px">Sources and limits</div><div class="sm">Sun and moon positions: Astronomy Engine, checked against PyEphem to within one minute. ZIP codes: US Census Bureau 2024 ZCTA gazetteer, using each ZIP area's interior point. UV index: Open-Meteo forecast when online, otherwise a clear-sky formula (Madronich 2007) that ignores cloud. Rise and set times assume a flat horizon. Light plan rows carry their own evidence labels. Guidance only, not medical advice.</div></div>`;
  }
  function usePlace(p) { st.loc = p; if (!st.saved.some((q) => q.label === p.label)) st.saved.push(p); cache = {}; save(); fetchUv(true); }
  let zips = null;
  function addZip(zip, name) {
    msg = 'Looking up ' + zip + '…'; render();
    (zips ? Promise.resolve(zips) : fetch('data/zcta.txt').then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => (zips = t)))
      .then((t) => {
        const m = t.match(new RegExp('^' + zip + ' (-?[0-9.]+) (-?[0-9.]+)$', 'm'));
        if (!m) { msg = 'ZIP ' + zip + ' is not in the Census table. PO box and single-building ZIPs are not included. Try a nearby ZIP.'; return render(); }
        let label = name || 'ZIP ' + zip; if (st.saved.some((p) => p.label === label)) st.saved = st.saved.filter((p) => p.label !== label);
        usePlace({ label, zip, lat: +m[1], lon: +m[2], tz: S.guessTz(+m[1], +m[2]), tzGuess: true, elev: 0 });
        msg = 'Switched to ' + label + '.'; render();
      }).catch(() => { msg = 'The ZIP table could not be loaded. Check the connection and try again.'; render(); });
  }

  // ---------- shell ----------
  const ICONS = { today: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19', moon: 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z', settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4' };
  function render() {
    const now = new Date(), keepFocus = document.activeElement && document.activeElement.id, vals = {};
    ['zip', 'zname'].forEach((id) => { if ($(id)) vals[id] = $(id).value; });
    $('view').innerHTML = tab === 'today' ? today(now) : tab === 'moon' ? moon(now) : settings();
    $('tabs').innerHTML = '<div class="in">' + [['today', 'Today'], ['moon', 'Moon'], ['settings', 'Settings']].map(([id, name]) =>
      `<button class="tab" data-tab="${id}" ${tab === id ? 'aria-current="page"' : ''}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[id]}"/></svg>${name}</button>`).join('') + '</div>';
    Object.keys(vals).forEach((id) => { if ($(id)) $(id).value = vals[id]; });
    if (keepFocus && $(keepFocus)) $(keepFocus).focus();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; msg = ''; render(); window.scrollTo(0, 0); }
    else if (b.dataset.cal) { calOffset += +b.dataset.cal; render(); }
    else if (b.dataset.place) { usePlace(st.saved[+b.dataset.place]); msg = 'Switched to ' + st.loc.label + '.'; render(); }
    else if (b.dataset.del) { const gone = st.saved.splice(+b.dataset.del, 1)[0]; if (gone.label === st.loc.label) usePlace(st.saved[0]); save(); render(); }
    else if (b.id === 'geo') {
      if (!navigator.geolocation) { msg = 'This browser does not share location.'; return render(); }
      msg = 'Asking for your location…'; render();
      navigator.geolocation.getCurrentPosition((p) => {
        st.saved = st.saved.filter((q) => q.label !== 'Current location');
        usePlace({ label: 'Current location', lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4), tz: deviceTz, tzGuess: false, elev: p.coords.altitude || 0 });
        msg = 'Switched to your current location.'; render();
      }, () => { msg = 'Location was not shared. Enter a ZIP code instead.'; render(); }, { maximumAge: 600000, timeout: 15000 });
    }
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'zipform') return; e.preventDefault();
    const zip = $('zip').value.trim(), name = $('zname').value.trim();
    if (!/^[0-9]{5}$/.test(zip)) { msg = 'Enter a five-digit ZIP code.'; return render(); }
    $('zip').value = ''; $('zname').value = ''; addZip(zip, name);
  });
  setInterval(() => { if (tab !== 'settings') render(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { fetchUv(false); render(); } });
  render(); fetchUv(false);
})();
