/* Daymoon app shell: Today, Moon and Settings (location). Sky math lives in sky.js.
   Everything is computed on the device. The only network calls are the optional UV forecast
   (Open-Meteo, CC BY 4.0) and the bundled ZIP table (data/zcta.txt, US Census 2024 gazetteer). */
(function () {
  'use strict';
  const S = window.Sky, D = window.Dose, LG = window.Log, KEY = 'daymoon.v1', DAY = 86400000;
  const VAIL = { label: 'Vail, AZ', lat: 32.0476, lon: -110.712, tz: 'America/Phoenix', elev: 980 };
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  // ---------- state ----------
  let st = { loc: VAIL, saved: [VAIL], uv: null, profiles: [{ id: 'p1', name: 'Brad', age: null, type: null, goal: 600 }], activeId: 'p1', sessions: [], supps: [], health: { on: false, name: 'Daymoon to Health' }, live: null, preset: 1, sunscreen: false,
    push: { url: '', id: '', on: false, last: 0, opts: { session: true, uv: true, moon: true, sunrise: false, dim: false } } };
  try { const raw = JSON.parse(localStorage.getItem(KEY)); if (raw && raw.loc) st = Object.assign(st, raw); } catch (e) { /* first run */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ } };
  let lmsg = '', tab = 'today', calOffset = 0, dayOff = 0, calSel = null, msg = '', pmsg = '', cache = {}, editing = null, lastSaved = null, alerted = 0, audio = null, wake = null;
  const prof = () => st.profiles.find((p) => p.id === st.activeId) || st.profiles[0];
  const typeLabel = (p) => (p.type ? 'Type ' + D.TYPES[p.type - 1][0] : 'Type II assumed');
  const isToday = (ms) => new Date(ms).toDateString() === new Date().toDateString();
  const todays = (pid) => st.sessions.filter((s) => s.pid === pid && isToday(s.start));
  const params = (p, o) => ({ type: p.type, age: p.age, frac: D.PRESETS[o.preset].frac, sunscreen: o.sunscreen });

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
  // Day browsing: dayOff counts days from today at the chosen place. Other days are shown as of local noon.
  const dayAt = (now, off, hour) => { const p = S.localParts(now, st.loc.tz); return S.localTime(p.y, p.m, p.d + off, hour, st.loc.tz); };
  const viewDate = (now) => (dayOff ? dayAt(now, dayOff, 12) : now);
  const dayWord = (off) => (off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : off === -1 ? 'Yesterday' : off > 0 ? 'In ' + off + ' days' : -off + ' days ago');
  function dayNav(now) {
    const v = viewDate(now);
    return `<div class="daynav"><button class="icon" data-day="-1" aria-label="Previous day">‹</button>
      <div class="mid"><strong>${fmt(v, { weekday: 'long', month: 'short', day: 'numeric' })}</strong><span class="xs">${dayWord(dayOff)}</span></div>
      <button class="icon" data-day="1" aria-label="Next day">›</button></div>${dayOff ? '<button class="ghost" data-day="0">Back to today</button>' : ''}`;
  }
  // Moonrise and moonset that fall inside one local calendar day (either can be missing on a given day)
  function moonEvents(dayStart) {
    const end = new Date(dayStart.getTime() + DAY + 3600000), e = S.moonRiseSet(dayStart, st.loc.lat, st.loc.lon), k = dayKey(new Date(dayStart.getTime() + 43200000));
    const inDay = (t) => (t && t < end && dayKey(t) === k ? t : null);
    return { rise: inDay(e.rise), set: inDay(e.set) };
  }

  // Moon disc. Lit side is on the right when waxing as seen from the northern hemisphere, mirrored south of the equator.
  /* Discs 40 px and larger show a real photo of the full moon with the unlit part shaded. The photo is fixed:
     the small monthly wobble (libration) and the tilt of the disc through the night are not drawn. */
  let svgId = 0;
  function moonSvg(fraction, waxing, size, label) {
    const r = 46, f = Math.max(0, Math.min(1, fraction)), north = st.loc.lat >= 0, right = waxing === north;
    const rx = (r * Math.abs(1 - 2 * f)).toFixed(2), limb = right ? 1 : 0, term = (f < 0.5) === right ? 0 : 1, photo = size >= 40, id = 'mc' + (++svgId);
    const shape = (side) => `M50 ${50 - r} A${r} ${r} 0 0 ${side} 50 ${50 + r} A${rx} ${r} 0 0 ${term} 50 ${50 - r}Z`;
    const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
    const ring = `<circle cx="50" cy="50" r="${r}" fill="none" stroke="#A9B6CC" stroke-width="${size < 40 ? 4 : 1.5}"/>`;
    if (!photo) {
      const lit = f < 0.004 ? '' : f > 0.996 ? `<circle cx="50" cy="50" r="${r}" fill="#E8EEF8"/>` : `<path d="${shape(limb)}" fill="#E8EEF8"/>`;
      return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" ${a11y}><circle cx="50" cy="50" r="${r}" fill="#0B1220"/>${lit}${ring}</svg>`;
    }
    const dark = f > 0.996 ? '' : f < 0.004 ? `<circle cx="50" cy="50" r="${r}" fill="#0B1220" opacity=".9"/>` : `<path d="${shape(1 - limb)}" fill="#0B1220" opacity=".9"/>`;
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" ${a11y}><clipPath id="${id}"><circle cx="50" cy="50" r="${r}"/></clipPath><circle cx="50" cy="50" r="${r}" fill="#0B1220"/>
      <image href="moon-320.jpg" x="${50 - r}" y="${50 - r}" width="${2 * r}" height="${2 * r}" clip-path="url(#${id})"${north ? '' : ' transform="rotate(180 50 50)"'}/>${dark}${ring}</svg>`;
  }
  const uvWord = (u) => (u < 3 ? 'low' : u < 6 ? 'moderate' : u < 8 ? 'high' : u < 11 ? 'very high' : 'extreme'); // WHO exposure categories

  // ---------- UV forecast (optional, cached one hour) ----------
  function uvAt(t, sunAlt) {
    const u = st.uv;
    if (u && u.key === locKey() && u.t && u.t.length) {
      const x = t.getTime() / 1000;
      for (let i = 0; i < u.t.length - 1; i++) {
        if (x >= u.t[i] && x <= u.t[i + 1] && u.v[i] != null && u.v[i + 1] != null) {
          const k = (x - u.t[i]) / (u.t[i + 1] - u.t[i]);
          return { uvi: u.v[i] + (u.v[i + 1] - u.v[i]) * k, source: 'Forecast with cloud, Open-Meteo' };
        }
      }
    }
    if (sunAlt === undefined) sunAlt = S.sunAltitude(t, st.loc.lat, st.loc.lon);
    return { uvi: S.clearSkyUVI(sunAlt, st.loc.elev), source: 'Clear-sky estimate, no cloud data' };
  }
  const uvNow = uvAt;
  // Totals for the active profile today, including a running session
  function liveCalc(now) {
    const p = prof(), done = todays(p.id), base = { iu: done.reduce((s, x) => s + x.iu, 0), burn: done.reduce((s, x) => s + x.burn, 0) };
    let run = null;
    if (st.live && st.live.pid === p.id) run = D.integrate(new Date(st.live.start), now, (t) => uvAt(t).uvi, (t) => S.sunAltitude(t, st.loc.lat, st.loc.lon), params(p, st.live), base.burn);
    return { p, base, run, iu: base.iu + (run ? run.iu : 0), burn: run ? run.burn : base.burn };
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
      st.uv.key = locKey(); syncSaved(); save(); render(); if (st.live) queueSync();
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
    const line = (alt, text) => `<line x1="0" y1="${y(alt).toFixed(1)}" x2="${W}" y2="${y(alt).toFixed(1)}" stroke="#A9B6CC" stroke-width="1" stroke-dasharray="3 4"/><text x="2" y="${(y(alt) - 4).toFixed(1)}" fill="#A9B6CC" font-size="11" paint-order="stroke" stroke="#18243A" stroke-width="4">${text}</text>`;
    const win = sd.up30 && sd.down30 ? `<rect x="${x(sd.up30).toFixed(1)}" y="${top}" width="${(x(sd.down30) - x(sd.up30)).toFixed(1)}" height="${H - top}" fill="#F6B93B" opacity=".2"/>` : '';
    const nowAlt = now ? S.sunAltitude(now, st.loc.lat, st.loc.lon) : 0;
    const mark = now && now > from && now < to ? `<line x1="${x(now).toFixed(1)}" y1="${top}" x2="${x(now).toFixed(1)}" y2="${H}" stroke="#F2F5FA" stroke-width="1"/><circle cx="${x(now).toFixed(1)}" cy="${y(nowAlt).toFixed(1)}" r="7" fill="#F6B93B" stroke="#0E1726" stroke-width="2"/>` : '';
    const tick = (t, text, anchor) => (t ? `<text x="${Math.min(W - 2, Math.max(2, x(t))).toFixed(1)}" y="${H + 16}" text-anchor="${anchor}" fill="#A9B6CC" font-size="11">${text}</text>` : '');
    return `<svg viewBox="0 0 ${W} ${H + 20}" width="100%" role="img" aria-label="Sun height through the day. Peak ${sd.noonAlt.toFixed(1)} degrees at ${time(sd.noon)}.">${win}${line(30, '30° vitamin D line')}${line(10, '10°')}
      <line x1="0" y1="${H}" x2="${W}" y2="${H}" stroke="#2A3A56" stroke-width="2"/><path d="M${pts}" fill="none" stroke="#F6B93B" stroke-width="2.5"/>${mark}
      ${tick(sd.sunrise, time(sd.sunrise), 'start')}${tick(sd.noon, 'noon ' + time(sd.noon), 'middle')}${tick(sd.sunset, time(sd.sunset), 'end')}</svg>`;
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
  // Another day: a planning view (future) or a look back (past). No live numbers.
  function otherDay(now) {
    const L = st.loc, v = viewDate(now), sd = memo('sun' + locKey() + dayKey(v), () => S.sunDay(v, L.lat, L.lon, L.tz));
    const uv = uvAt(sd.noon, sd.noonAlt), p = prof(), pr = params(p, { preset: st.preset, sunscreen: false }), rate = D.iuPerMin(uv.uvi, sd.noonAlt, pr);
    const eve = dayAt(now, dayOff, 21), ms = S.moonState(eve), me = moonEvents(S.startOfLocalDay(v, L.tz));
    const dk = memo('dark' + locKey() + dayKey(v), () => S.darkSky(v, L.lat, L.lon, L.tz));
    const k = dayKey(v), logged = st.sessions.filter((s) => s.pid === p.id && dayKey(new Date(s.start)) === k), got = logged.reduce((a, x) => a + x.iu, 0) + st.supps.filter((x) => x.pid === p.id && dayKey(new Date(x.t)) === k).reduce((a, x) => a + x.iu, 0);
    const past = dayOff < 0, goalMin = rate >= 0.5 ? Math.ceil(p.goal / rate) : 0, burnMin = D.minutesTo(uv.uvi, pr, 0, D.STOP);
    const est = rate < 0.5 ? 'Little or no vitamin D from the sun at midday.' : 'About ' + Math.round(rate) + ' IU a minute at midday in ' + D.PRESETS[st.preset].name.toLowerCase() + '. ' +
      (goalMin <= burnMin ? 'The ' + p.goal.toLocaleString() + ' IU goal takes about ' + dur(goalMin) + '.' : 'The burn guard would stop a session after about ' + dur(Math.floor(burnMin)) + ', before the ' + p.goal.toLocaleString() + ' IU goal.');
    return `<div class="row"><div><div class="lab">${past ? 'Looking back' : 'Looking ahead'}</div><h1>${esc(L.label)}</h1></div>
        <button class="pill" data-tab="settings">Change place</button></div>${dayNav(now)}
      ${past ? `<div class="card"><div class="lab">Logged that day · ${esc(p.name)}</div><div class="num">${Math.round(got).toLocaleString()} <span class="sm">of ${p.goal.toLocaleString()} IU${logged.length ? ', ' + logged.length + (logged.length > 1 ? ' sun sessions' : ' sun session') : ', no sun sessions'}</span></div></div>` : ''}
      <div class="card"><div class="stats"><div><div class="lab">Peak UV index</div><div class="num">${uv.uvi.toFixed(1)} <span class="sm">${uvWord(uv.uvi)}</span></div></div>
        <div><div class="lab">Peak sun height</div><div class="num">${sd.noonAlt.toFixed(0)}°</div></div></div>
        <div class="sm" style="margin-top:8px">${est}</div><div class="xs" style="margin-top:4px">${uv.source} · ${esc(p.name)}, ${typeLabel(p)}${uv.source.indexOf('Clear') === 0 ? '. Cloud would lower this.' : ''}</div></div>
      <div class="card"><div class="row"><div class="lab">Vitamin D window</div><div class="when sunc" style="font-size:14px;font-weight:600">${sd.up30 ? span(sd.up30, sd.down30) : 'None'}</div></div>
        <div style="margin-top:8px">${chart(sd, null)}</div><div class="sm" style="margin-top:6px">Peak sun height is ${sd.noonAlt.toFixed(1)}° at ${time(sd.noon)}.</div></div>
      <div class="card"><div class="lab">Light plan · ${dayShort(v)}</div><div class="plan">${plan(sd)}</div></div>
      <button class="card" data-tab="moon">${moonSvg(ms.fraction, ms.waxing, 44)}<span><span class="lab" style="display:block">That night</span>
        <span style="font-size:16px;font-weight:600;display:block">${ms.name}, ${Math.round(ms.fraction * 100)}% lit</span>
        <span class="sm">${me.rise ? 'Rises ' + time(me.rise) : 'No moonrise'} · ${me.set ? 'sets ' + time(me.set) : 'no moonset'} · ${dk.minutes ? 'dark sky ' + dur(dk.minutes) : 'no fully dark sky'}</span></span></button>
      <div class="xs">Vitamin D numbers are estimates from Holick\u2019s rule, not measurements. Times ignore mountains on the horizon. Guidance only, not medical advice.</div>`;
  }
  function today(now) {
    if (dayOff) return otherDay(now);
    const L = st.loc, sd = memo('sun' + locKey() + dayKey(now), () => S.sunDay(now, L.lat, L.lon, L.tz));
    const alt = S.sunAltitude(now, L.lat, L.lon), uv = uvNow(now, alt), ms = S.moonState(now), mrs = S.moonRiseSet(now, L.lat, L.lon);
    const dk = memo('dark' + locKey() + dayKey(now), () => S.darkSky(now, L.lat, L.lon, L.tz));
    let status;
    if (!sd.up30) status = 'No vitamin D window today. The sun stays below 30°.';
    else if (now < sd.up30) status = 'Vitamin D window opens at ' + time(sd.up30) + '.';
    else if (now <= sd.down30) status = 'In the vitamin D window until ' + time(sd.down30) + '.';
    else status = 'Today\u2019s vitamin D window closed at ' + time(sd.down30) + '.';
    const up = mrs.rise && mrs.set && mrs.set < mrs.rise, lc = liveCalc(now), supp = st.supps.filter((x) => x.pid === lc.p.id && isToday(x.t)).reduce((a, x) => a + x.iu, 0), tot = lc.iu + supp, C = 339.3, sunArc = C * Math.min(1, lc.iu / lc.p.goal), supArc = Math.max(0, C * Math.min(1, tot / lc.p.goal) - sunArc), rate = D.iuPerMin(uv.uvi, alt, params(lc.p, { preset: st.preset, sunscreen: false }));
    return `<div class="row"><div><div class="lab">${fmt(now, { weekday: 'short', month: 'short', day: 'numeric' })} · ${time(now)}</div><h1>${esc(L.label)}</h1></div>
        <button class="pill" data-tab="settings">Change place</button></div>${dayNav(now)}
      <div class="card" style="display:flex;gap:16px;align-items:center">
        <svg width="124" height="124" viewBox="0 0 124 124" role="img" aria-label="${Math.round(tot)} of ${lc.p.goal} IU today${supp ? ', ' + Math.round(lc.iu) + ' from sun and ' + Math.round(supp) + ' from supplements' : ''}"><circle cx="62" cy="62" r="54" fill="none" stroke="#2A3A56" stroke-width="10"/>
          ${supArc >= 1 ? `<circle cx="62" cy="62" r="54" fill="none" stroke="#8FC1FF" stroke-width="10" stroke-dasharray="${supArc.toFixed(1)} ${C}" stroke-dashoffset="${(-sunArc).toFixed(1)}" transform="rotate(-90 62 62)"/>` : ''}
          ${lc.iu >= 1 ? `<circle cx="62" cy="62" r="54" fill="none" stroke="#F6B93B" stroke-width="10" ${supArc >= 1 ? '' : 'stroke-linecap="round" '}stroke-dasharray="${sunArc.toFixed(1)} ${C}" transform="rotate(-90 62 62)"/>` : ''}
          <text x="62" y="60" text-anchor="middle" fill="#F2F5FA" font-size="26" font-weight="600">${Math.round(tot).toLocaleString()}</text><text x="62" y="80" text-anchor="middle" fill="#A9B6CC" font-size="12">of ${lc.p.goal.toLocaleString()} IU</text></svg>
        <div style="display:flex;flex-direction:column;gap:6px"><div><div class="lab">UV index now</div><div class="num">${uv.uvi.toFixed(1)} <span class="sm">${uvWord(uv.uvi)}</span></div></div>
          <div><div class="lab">Sun height</div><div class="num">${alt > 0 ? alt.toFixed(0) + '°' : 'Down'}</div></div>
          <div class="sm">${rate >= 0.5 ? 'About ' + Math.round(rate) + ' IU a minute in ' + D.PRESETS[st.preset].name.toLowerCase() : 'No vitamin D from the sun right now'}</div></div></div>
      <div class="card" style="padding:12px 16px"><div style="font-weight:600" class="sunc">${status}</div><div class="xs" style="margin-top:4px">${uv.source} · ${esc(lc.p.name)}, ${typeLabel(lc.p)}</div>
        ${supp ? `<div class="xs" style="margin-top:4px"><span class="sunc">■</span> Sun ${Math.round(lc.iu).toLocaleString()} IU · <span class="moonc">■</span> supplements ${Math.round(supp).toLocaleString()} IU</div>` : ''}</div>
      <button class="cta" data-tab="session">${st.live ? 'Session running: open timer' : 'Start sun session'}</button>
      <div class="card"><div class="row"><div class="lab">Vitamin D window</div><div class="when sunc" style="font-size:14px;font-weight:600">${sd.up30 ? span(sd.up30, sd.down30) : 'None today'}</div></div>
        <div style="margin-top:8px">${chart(sd, now)}</div><div class="sm" style="margin-top:6px">Peak sun height today is ${sd.noonAlt.toFixed(1)}° at ${time(sd.noon)}.</div></div>
      <div class="card"><div class="lab">Light plan today</div><div class="plan">${plan(sd)}</div></div>
      <button class="card" data-tab="moon">${moonSvg(ms.fraction, ms.waxing, 44)}<span><span class="lab" style="display:block">Tonight</span>
        <span style="font-size:16px;font-weight:600;display:block">${ms.name}, ${Math.round(ms.fraction * 100)}% lit</span>
        <span class="sm">${up ? 'Sets ' + time(mrs.set) : 'Rises ' + time(mrs.rise)} · ${dk.minutes ? 'dark sky ' + dur(dk.minutes) : 'no fully dark sky tonight'}</span></span></button>
      <div class="xs">Vitamin D numbers are estimates from Holick\u2019s rule, not measurements. Times ignore mountains on the horizon. Guidance only, not medical advice.</div>`;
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
      const t = S.localTime(fp.y, fp.m, d, 21, tz), m = S.moonState(t), isToday = calOffset === 0 && d === p.d, sel = calSel === t.getTime();
      cells += `<button class="d${isToday ? ' today' : ''}${sel ? ' sel' : ''}" data-calday="${t.getTime()}" aria-pressed="${sel}" aria-label="${fmt(t, { month: 'long', day: 'numeric' })}, ${m.name}, ${Math.round(m.fraction * 100)}% lit">${moonSvg(m.fraction, m.waxing, 26)}<span>${d}</span></button>`;
    }
    const inMonth = calSel && S.localParts(new Date(calSel), tz).m === fp.m && S.localParts(new Date(calSel), tz).y === fp.y;
    return `<div class="row" style="margin-bottom:8px"><button class="icon" data-cal="-1" aria-label="Previous month">‹</button>
      <strong>${fmt(first, { month: 'long', year: 'numeric' })}</strong><button class="icon" data-cal="1" aria-label="Next month">›</button></div>
      <div class="cal">${cells}</div><div class="xs" style="margin-top:8px">Phase at 9 PM each night. Tap a day for details.</div>${inMonth ? dayDetail(now, new Date(calSel)) : ''}`;
  }
  // Details for one calendar day: phase, rise and set, dark sky, and any phase event or eclipse on that date
  function dayDetail(now, t) {
    const L = st.loc, k = dayKey(t), start = S.startOfLocalDay(t, L.tz), m = S.moonState(t), me = moonEvents(start);
    const dk = memo('dark' + locKey() + k, () => S.darkSky(t, L.lat, L.lon, L.tz)), sd = memo('sun' + locKey() + k, () => S.sunDay(t, L.lat, L.lon, L.tz));
    const mx = S.moonDetail(t, L.lat, L.lon), q = S.nextPhases(start, 1)[0], hit = dayKey(q.date) === k ? q : null;
    const ecl = memo('eclday' + locKey() + k, () => S.lunarEclipses(start, L.lat, L.lon, 1).concat(S.solarEclipses(start, L.lat, L.lon)).filter((e) => dayKey(e.date) === k));
    const off = Math.round((S.startOfLocalDay(t, L.tz) - S.startOfLocalDay(now, L.tz)) / DAY);
    const line = (a, b) => `<div class="row" style="font-size:14px;margin-top:6px"><span class="sm">${a}</span><strong style="text-align:right">${b}</strong></div>`;
    return `<div class="detail" id="caldetail"><div class="row"><div style="display:flex;gap:12px;align-items:center">${moonSvg(m.fraction, m.waxing, 52, 'Moon ' + Math.round(m.fraction * 100) + ' percent lit')}
        <div><div class="lab">${fmt(t, { weekday: 'long', month: 'short', day: 'numeric' })}</div><div style="font-size:17px;font-weight:600">${m.name}</div><div class="sm">${Math.round(m.fraction * 100)}% lit at 9 PM · day ${m.ageDays.toFixed(1)} of 29.5</div></div></div>
        <button class="icon" data-calday="x" aria-label="Close details">×</button></div>
      ${hit ? `<div class="moonc" style="font-size:14px;font-weight:600;margin-top:10px">${hit.quarter === 2 ? S.fullMoonName(hit.date, L.tz) + ' (full moon)' : hit.name} at ${time(hit.date)}</div>` : ''}
      ${ecl.map((e) => `<div class="moonc" style="font-size:14px;font-weight:600;margin-top:6px">${e.kind} ${e.type} eclipse, ${e.visible ? 'visible here, peak ' + time(e.date) : 'not visible here'}</div>`).join('')}
      ${line('Distance at 9 PM', (Math.round(mx.miles / 100) * 100).toLocaleString() + ' miles')}${line('In front of', mx.constellation)}
      ${line('Moonrise', me.rise ? time(me.rise) : 'None this day')}${line('Moonset', me.set ? time(me.set) : 'None this day')}
      ${line('Sunrise and sunset', sd.sunrise && sd.sunset ? span(sd.sunrise, sd.sunset) : 'None')}
      ${line('Dark sky that night', dk.minutes ? dur(dk.minutes) : 'None, moon is up all night')}
      ${dk.minutes ? `<div class="xs" style="text-align:right">${dk.spans.map((s) => span(s.from, s.to)).join(', ')}</div>` : ''}
      ${off !== dayOff ? `<button class="ghost" style="width:100%;margin-top:12px" data-goto="${off}">Show this day in Today and Moon</button>` : ''}</div>`;
  }
  function moon(real) {
    const L = st.loc, now = dayOff ? dayAt(real, dayOff, 21) : real, ms = S.moonState(now), pct = Math.round(ms.fraction * 100);
    const mrs = dayOff ? S.moonRiseSet(viewDate(real), L.lat, L.lon) : S.moonRiseSet(now, L.lat, L.lon);
    const ph = memo('ph' + Math.floor(now / 3600000), () => S.nextPhases(now, 4)), mx = S.moonDetail(now, L.lat, L.lon);
    const fact = (a, b) => `<div class="row" style="font-size:14px;margin-top:6px"><span class="sm">${a}</span><strong style="text-align:right">${b}</strong></div>`;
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
    return `<div><div class="lab">Moon · ${esc(L.label)}</div><h1>${ms.name}</h1></div>${dayNav(real)}
      <div class="card" style="display:flex;gap:16px;align-items:center">${moonSvg(ms.fraction, ms.waxing, 112, 'Moon ' + pct + ' percent lit, ' + ms.name)}
        <div style="display:flex;flex-direction:column;gap:6px;font-size:14px"><div class="num moonc" style="font-size:30px">${pct}% lit${dayOff ? ' <span class="xs">at 9 PM</span>' : ''}</div>
        <div>Moonrise <strong>${time(mrs.rise)}</strong> <span class="xs">${mrs.rise ? fmt(mrs.rise, { weekday: 'short' }) : ''}</span></div>
        <div>Moonset <strong>${time(mrs.set)}</strong> <span class="xs">${mrs.set ? fmt(mrs.set, { weekday: 'short' }) : ''}</span></div>
        <div class="sm">Day ${ms.ageDays.toFixed(1)} of 29.5</div></div></div>
      <div class="card"><div class="lab" style="margin-bottom:4px">Moon details${dayOff ? ' at 9 PM' : ' right now'}</div>
        ${fact('Distance from Earth', (Math.round(mx.miles / 100) * 100).toLocaleString() + ' miles')}
        ${fact('Apparent size', (mx.diamDeg * 60).toFixed(1) + ' arcminutes')}
        ${fact('In front of', mx.constellation)}
        ${fact('Where to look', mx.altitude > 0 ? Math.round(mx.altitude) + '° up in the ' + mx.direction : 'Below the horizon')}
        ${fact(mx.apsis.closest ? 'Next closest point' : 'Next farthest point', dayShort(mx.apsis.date) + ', ' + (Math.round(mx.apsis.miles / 100) * 100).toLocaleString() + ' mi')}
        <div class="xs" style="margin-top:8px">Distance is center to center and averages about 238,900 miles. The constellation is the real one behind the moon, not the astrological sign.</div></div>
      <div class="card"><div class="lab" style="margin-bottom:10px">${dayOff ? 'Phases after this day' : 'Next phases'}</div><div class="phases">${phases}</div></div>
      <div class="card"><div class="lab" style="margin-bottom:10px">Dark-sky hours, ${dayOff ? '7 nights from this day' : 'next 7 nights'}</div><div class="night">${week}</div>
        <div class="sm" style="margin-top:10px">${bestLine}</div><div class="xs" style="margin-top:4px">Dark sky means the sun is 18° or more below the horizon and the moon is down.</div></div>
      <div class="card">${calendar(real)}</div>
      <div class="card"><div class="lab" style="margin-bottom:4px">Eclipses</div>${eclRows}<div class="xs" style="margin-top:8px">Dates and times are for ${esc(L.label)}. Penumbral lunar eclipses are subtle and easy to miss.</div></div>`;
  }

  // ---------- Session ----------
  function session(now, liveOnly) {
    const L = st.loc, lc = liveCalc(now), p = lc.p, alt = S.sunAltitude(now, L.lat, L.lon), uv = uvAt(now, alt);
    const o = st.live || { preset: st.preset, sunscreen: st.sunscreen }, pr = params(p, o), rate = lc.burn < D.STOP ? D.iuPerMin(uv.uvi, alt, pr) : 0;
    const secs = st.live ? Math.max(0, Math.floor((now - st.live.start) / 1000)) : 0, clock = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
    const pct = Math.min(100, lc.burn * 100), level = lc.burn >= D.STOP ? 2 : lc.burn >= D.WARN ? 1 : 0;
    const left = D.minutesTo(uv.uvi, pr, lc.burn, D.STOP);
    const leftLine = level === 2 ? 'You have reached today\u2019s limit. Cover up or go inside.' : left === Infinity || left > 600 ? 'No burn risk at this UV level right now.' : 'About ' + Math.round(left) + ' min to the stop line at UV ' + uv.uvi.toFixed(1) + '.';
    const presets = D.PRESETS.map((x, i) => `<button class="pill${o.preset === i ? ' on' : ''}" data-preset="${i}" aria-pressed="${o.preset === i}"><span style="display:block;font-weight:600">${x.name}</span><span class="xs">${Math.round(x.frac * 100)}% of skin</span></button>`).join('');
    const list = todays(p.id).map((s) => `<div class="row" style="font-size:14px"><span>${time(new Date(s.start))}, ${Math.round(s.minutes)} min, ${D.PRESETS[s.preset].name.toLowerCase()}${s.sunscreen ? ', sunscreen' : ''}</span><span style="white-space:nowrap"><strong>${Math.round(s.iu).toLocaleString()} IU</strong> <button class="icon" data-delsess="${s.start}" aria-label="Delete this session">×</button></span></div>`).join('');
    const why = rate < 0.5 && !o.sunscreen ? (alt <= 25 ? 'The sun is too low for vitamin D right now.' : lc.burn >= D.STOP ? 'Vitamin D credit stops at the stop line.' : '') : '';
    const live = `<div class="card" style="text-align:center"><div class="num" style="font-size:56px;line-height:1">${clock}</div><div class="sm" style="margin-top:4px">minutes in the sun</div>
        <div class="num sunc" style="font-size:30px;margin-top:12px">+${Math.round(lc.run ? lc.run.iu : 0).toLocaleString()} IU</div>
        <div class="sm">${o.sunscreen ? 'Sunscreen on: no vitamin D counted' : 'about ' + Math.round(rate) + ' IU a minute'}${why ? '. ' + why : ''}</div>
        ${lastSaved && !st.live ? `<div class="sm moonc" style="margin-top:8px" role="status">Saved: ${Math.round(lastSaved.minutes)} min, ${Math.round(lastSaved.iu).toLocaleString()} IU.</div>${st.health.on && lastSaved.iu >= 1 ? `<div style="margin-top:8px">${healthBtn('s', lastSaved.start, lastSaved.sent)}</div>` : ''}` : ''}</div>
      <div class="card"><div class="row"><div class="lab">Burn guard, today</div><div style="font-size:14px;font-weight:600">${level === 2 ? 'Stop: cover up now' : level === 1 ? 'Warning: ' + pct.toFixed(0) + '% of burn dose' : pct.toFixed(0) + '% of burn dose'}</div></div>
        <div class="meter" role="img" aria-label="Burn dose ${pct.toFixed(0)} percent"><i style="width:${pct.toFixed(1)}%;background:${level === 2 ? '#FF7A59' : level === 1 ? '#FFC9A8' : '#8FC1FF'}"></i><b style="left:50%"></b><b style="left:75%"></b></div>
        <div class="scale xs"><span>0</span><span style="left:50%">warn</span><span style="left:75%">stop</span><span style="left:100%">burn</span></div>
        <div class="sm" style="margin-top:8px">${leftLine}</div></div>`;
    if (liveOnly) return live;
    return `<div><div class="lab">Sun session · ${esc(p.name)}, ${typeLabel(p)}</div><h1>${st.live ? 'In the sun' : 'Ready'}</h1></div>
      <div id="livebox" style="display:flex;flex-direction:column;gap:14px">${live}</div>
      <div><div class="lab" style="margin-bottom:8px">What are you wearing?</div><div class="stats" style="gap:8px">${presets}</div></div>
      <button class="pill${o.sunscreen ? ' on' : ''}" id="sunscreen" aria-pressed="${o.sunscreen}" style="width:100%"><span style="font-weight:600">Sunscreen: ${o.sunscreen ? 'on' : 'off'}</span></button>
      <button class="cta" id="run">${st.live ? 'Stop and save' : 'Start timer'}</button>
      ${list ? `<div class="card"><div class="lab" style="margin-bottom:8px">Today\u2019s sessions</div><div style="display:flex;flex-direction:column;gap:8px">${list}</div></div>` : ''}
      <div class="xs">Keep Daymoon open during a session. The warning and stop alerts only sound while the app is on screen. The burn guard uses a typical dose for your skin type, and real skin varies, so cover up sooner if you feel warm or pink. Estimates only, not medical advice.</div>`;
  }
  function beep(times) {
    try { if (!audio) return; for (let i = 0; i < times; i++) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.35; o.frequency.value = 880; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.26); } } catch (e) { /* no audio */ }
    if (navigator.vibrate) navigator.vibrate(times > 1 ? [300, 150, 300, 150, 300] : 300);
  }
  function startSession() {
    const lc = liveCalc(new Date());
    st.live = { start: Date.now(), pid: lc.p.id, preset: st.preset, sunscreen: st.sunscreen }; lastSaved = null;
    alerted = lc.burn >= D.STOP ? 2 : lc.burn >= D.WARN ? 1 : 0;
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { audio = null; }
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => (wake = w)).catch(() => {});
    save(); queueSync();
  }
  function stopSession() {
    const now = new Date(), lc = liveCalc(now);
    if (lc.run && lc.run.minutes >= 0.5) { const s = { start: st.live.start, end: now.getTime(), pid: st.live.pid, preset: st.live.preset, sunscreen: st.live.sunscreen, minutes: lc.run.minutes, iu: lc.run.iu, burn: lc.run.burn - lc.base.burn, sed: lc.run.sed, place: st.loc.label }; st.sessions.push(s); lastSaved = s; }
    st.live = null; if (wake) { wake.release().catch(() => {}); wake = null; } save(); queueSync();
  }
  // A preset or sunscreen change mid-session closes the running segment and starts a new one, so each segment has one setting.
  function changeLive(change) { const was = !!st.live; if (was) stopSession(); change(); if (was) { startSession(); lastSaved = null; } save(); }
  function tick() {
    if (!st.live) return; const lc = liveCalc(new Date()), level = lc.burn >= D.STOP ? 2 : lc.burn >= D.WARN ? 1 : 0;
    if (level > alerted) { alerted = level; beep(level === 2 ? 3 : 1); }
    if (tab === 'session' && $('livebox')) $('livebox').innerHTML = session(new Date(), true);
  }

  // ---------- Reminders (lock screen notifications through the push service in push/) ----------
  const pushOk = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const pushUrl = () => st.push.url.replace(/\/+$/, '');
  const api = (path, body) => fetch(pushUrl() + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined).then((r) => r.json().then((j) => (r.ok ? j : Promise.reject(new Error(j.error || r.status)))));
  const keyBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  // When the running session will cross the warn and stop lines, from the forecast
  // ---------- Log, supplements, Apple Health, CSV ----------
  const healthBtn = (kind, id, sent) => `<button class="pill" data-health="${kind}${id}" style="min-height:36px;font-size:13px">${sent ? 'Sent to Health ✓ (send again)' : 'Send to Apple Health'}</button>`;
  /* Apple Health cannot be reached from a web app. This opens a shortcut the person made once in the Shortcuts app
     and hands it the amount in micrograms (1 mcg = 40 IU). Daymoon cannot see whether Health saved it. */
  function sendHealth(key) {
    const kind = key[0], id = +key.slice(1), e = kind === 's' ? st.sessions.find((x) => x.start === id) : st.supps.find((x) => x.t === id);
    if (!e) return; e.sent = true; save();
    location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(st.health.name) + '&input=text&text=' + encodeURIComponent(LG.iuToMcg(e.iu));
  }
  function logTab(now) {
    const p = prof(), days = {}, order = [];
    const put = (t, e) => { const k = dayKey(new Date(t)); if (!days[k]) { days[k] = { t, items: [], sun: 0, sup: 0 }; order.push(k); } days[k].items.push(e); if (e.kind === 's') days[k].sun += e.iu; else days[k].sup += e.iu; };
    st.sessions.filter((x) => x.pid === p.id).forEach((x) => put(x.start, { kind: 's', t: x.start, iu: x.iu, sent: x.sent, text: time(new Date(x.start)) + ', ' + Math.round(x.minutes) + ' min sun, ' + D.PRESETS[x.preset].name.toLowerCase() + (x.sunscreen ? ', sunscreen' : '') }));
    st.supps.filter((x) => x.pid === p.id).forEach((x) => put(x.t, { kind: 'u', t: x.t, iu: x.iu, sent: x.sent, text: time(new Date(x.t)) + ', supplement' + (x.note ? ', ' + esc(x.note) : '') }));
    order.sort((a, b) => days[b].t - days[a].t);
    let sum7 = 0; for (let i = 0; i < 7; i++) { const d = days[dayKey(dayAt(now, -i, 12))]; if (d) sum7 += d.sun + d.sup; }
    const list = order.slice(0, 90).map((k) => { const d = days[k]; d.items.sort((a, b) => b.t - a.t);
      return `<div class="card"><div class="row"><strong>${fmt(new Date(d.t), { weekday: 'short', month: 'short', day: 'numeric' })}</strong><span class="num" style="font-size:18px">${Math.round(d.sun + d.sup).toLocaleString()} IU</span></div>
        <div class="xs"><span class="sunc">■</span> Sun ${Math.round(d.sun).toLocaleString()} · <span class="moonc">■</span> supplements ${Math.round(d.sup).toLocaleString()} · goal ${p.goal.toLocaleString()}</div>
        ${d.items.map((e) => `<div style="border-top:1px solid var(--line);margin-top:8px;padding-top:8px"><div class="row" style="font-size:14px"><span>${e.text}</span><span style="white-space:nowrap"><strong>${Math.round(e.iu).toLocaleString()} IU</strong> <button class="icon" data-${e.kind === 's' ? 'delsess' : 'delsupp'}="${e.t}" aria-label="Delete this entry">×</button></span></div>${st.health.on && e.iu >= 1 ? healthBtn(e.kind, e.t, e.sent) : ''}</div>`).join('')}</div>`; }).join('');
    return `<div><div class="lab">Log · ${esc(p.name)}</div><h1>Vitamin D log</h1></div>
      <div class="card"><div class="stats"><div><div class="lab">7-day average</div><div class="num">${Math.round(sum7 / 7).toLocaleString()} <span class="sm">IU a day</span></div></div><div><div class="lab">Daily goal</div><div class="num">${p.goal.toLocaleString()} <span class="sm">IU</span></div></div></div></div>
      <div class="card"><div class="lab" style="margin-bottom:8px">Add a supplement</div>
        <form id="suppform" style="display:flex;flex-direction:column;gap:8px"><label class="sm" for="siu">Amount in IU (1 mcg = 40 IU)</label><input class="in" id="siu" inputmode="numeric" pattern="[0-9]{1,6}" required>
        <div style="display:flex;gap:8px">${[1000, 2000, 5000].map((v) => `<button type="button" class="pill" data-siu="${v}" style="flex:1">${v.toLocaleString()}</button>`).join('')}</div>
        <label class="sm" for="snote">Note (optional)</label><input class="in" id="snote" maxlength="40" placeholder="For example, D3 with K2">
        <button class="ghost" type="submit">Add for today</button></form>
        <div class="xs" style="margin-top:8px">Supplement amounts are what the label says. The sun amounts are estimates, so the total is a rough guide and not a dose to manage by.</div></div>
      ${list || '<div class="card sm">Nothing logged yet. Sun sessions you save and supplements you add will show up here.</div>'}
      <div class="card"><div class="lab" style="margin-bottom:8px">Back up or move the log</div><div style="display:flex;gap:8px"><button class="ghost" id="csvout" style="flex:1">Export CSV</button><label class="pill" style="flex:1;display:flex;align-items:center;justify-content:center;cursor:pointer">Import CSV<input type="file" id="csvin" accept=".csv,text/csv" style="position:absolute;opacity:0;width:1px;height:1px"></label></div>
        <div class="sm" role="status" style="margin-top:8px">${esc(lmsg)}</div><div class="xs" style="margin-top:4px">The export holds every person's sessions and supplements. Times are in UTC. Importing adds entries that are not already here and never deletes.</div></div>`;
  }
  function exportCsv() {
    const names = {}; st.profiles.forEach((p) => { names[p.id] = p.name; });
    const csv = LG.toCsv(st.sessions, st.supps, names, D.PRESETS.map((x) => x.name)), name = 'daymoon-log-' + new Date().toISOString().slice(0, 10) + '.csv';
    const file = typeof File === 'function' ? new File([csv], name, { type: 'text/csv' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'Daymoon log' }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    lmsg = 'Exported ' + (st.sessions.length + st.supps.length) + ' entries.';
  }
  function importCsv(text) {
    const got = LG.fromCsv(text, D.PRESETS.map((x) => x.name)), pidFor = (name) => { let p = st.profiles.find((q) => q.name.toLowerCase() === name.toLowerCase()); if (!p && name) { p = { id: 'p' + Date.now() + st.profiles.length, name: name.slice(0, 24), age: null, type: null, goal: 600 }; st.profiles.push(p); } return (p || prof()).id; };
    let added = 0;
    got.sessions.forEach((x) => { const pid = pidFor(x.person); if (st.sessions.some((y) => y.pid === pid && y.start === x.start)) return; delete x.person; st.sessions.push(Object.assign(x, { pid })); added++; });
    got.supps.forEach((x) => { const pid = pidFor(x.person); if (st.supps.some((y) => y.pid === pid && y.t === x.t && y.iu === x.iu)) return; delete x.person; st.supps.push(Object.assign(x, { pid })); added++; });
    save(); return 'Imported ' + added + ' new ' + (added === 1 ? 'entry' : 'entries') + '.' + (got.skipped ? ' Skipped ' + got.skipped + ' rows that could not be read.' : '');
  }
  function healthCard() {
    const h = st.health;
    return `<div class="card"><div class="row"><div class="lab">Apple Health</div><button class="pill${h.on ? ' on' : ''}" id="healthon" aria-pressed="${h.on}" style="min-height:36px">${h.on ? 'Buttons on' : 'Buttons off'}</button></div>
      <div class="sm" style="margin-top:8px">A web app cannot write to Health by itself. Make this shortcut once on your iPhone, then use the Send to Apple Health buttons in the Log.</div>
      <ol class="sm" style="margin:8px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:4px"><li>Open the Shortcuts app and tap + to make a new shortcut.</li><li>Name it exactly: <strong style="color:var(--text)">${esc(h.name)}</strong></li>
        <li>Add the action <strong style="color:var(--text)">Log Health Sample</strong>.</li><li>Set Type to <strong style="color:var(--text)">Vitamin D</strong>, Value to <strong style="color:var(--text)">Shortcut Input</strong>, and the unit to <strong style="color:var(--text)">mcg</strong>.</li><li>Tap Done. The first time it runs, allow it to write to Health.</li></ol>
      <label class="sm" for="hname" style="display:block;margin-top:10px">Shortcut name</label><input class="in" id="hname" maxlength="40" value="${esc(h.name)}">
      <div class="xs" style="margin-top:8px">Daymoon sends micrograms (IU divided by 40). Health files it under Dietary Vitamin D at the time you tap, which is where sun estimates and supplements both land. Daymoon cannot read Health or confirm that the entry was saved, so check the first one in the Health app.</div></div>`;
  }
  function predictSession(now) {
    const out = [], lc = liveCalc(now); if (!st.live) return out;
    const p = params(lc.p, st.live); let burn = lc.burn, warned = burn >= D.WARN, stopped = burn >= D.STOP;
    for (let m = 1; m <= 480 && !stopped; m++) {
      const t = new Date(now.getTime() + m * 60000); burn += D.burnPerMin(uvAt(t).uvi, p);
      if (!warned && burn >= D.WARN) { warned = true; out.push({ t: t.getTime(), tag: 'warn', title: 'Daymoon: halfway to your limit', body: 'You have had about half of a burn dose today. Plan to cover up soon.' }); }
      if (burn >= D.STOP) { stopped = true; out.push({ t: t.getTime(), tag: 'stop', title: 'Daymoon: time to cover up', body: 'You have reached today\u2019s stop line. Cover up or head inside.' }); }
    }
    return out;
  }
  function buildItems(now) {
    const o = st.push.opts, L = st.loc, items = o.session ? predictSession(now) : [];
    for (let i = 0; i < 14; i++) {
      const sd = S.sunDay(new Date(now.getTime() + i * DAY), L.lat, L.lon, L.tz);
      if (o.uv && sd.up30) items.push({ t: sd.up30.getTime() - 900000, tag: 'uv', title: 'Vitamin D window opens in 15 minutes', body: span(sd.up30, sd.down30) + ' today in ' + L.label + '.' });
      if (o.sunrise && sd.sunrise) items.push({ t: sd.sunrise.getTime(), tag: 'sunrise', title: 'Sunrise light', body: 'The sun is up. Five to ten minutes outside helps set your body clock.' });
      if (o.dim && sd.sunset) items.push({ t: sd.sunset.getTime(), tag: 'dim', title: 'Sunset: dim the lights', body: 'Lower the lights and cut blue light from here to bedtime.' });
    }
    if (o.moon) for (const q of S.nextPhases(now, 4)) if (q.quarter === 2) {
      const p = S.localParts(new Date(q.date.getTime() - 12 * 3600000), L.tz); // the night nearest the moment of full moon
      items.push({ t: S.localTime(p.y, p.m, p.d, 17, L.tz).getTime(), tag: 'moon', title: 'Full moon tonight', body: S.fullMoonName(q.date, L.tz) + ', fullest at ' + time(q.date) + ' ' + fmt(q.date, { weekday: 'short' }) + '.' });
    }
    return items.filter((x) => x.t > now.getTime()).sort((a, b) => a.t - b.t);
  }
  let syncTimer = null;
  function queueSync() { if (!st.push.on) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncPush().catch(() => {}), 600); }
  async function syncPush() {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (!sub) { st.push.on = false; save(); throw new Error('This device is no longer subscribed. Turn notifications on again.'); }
    const r = await api('/sync', { d: st.push.id, sub: sub.toJSON(), items: buildItems(new Date()) });
    st.push.last = Date.now(); save(); return r.scheduled;
  }
  async function enablePush() {
    if (!pushOk) throw new Error(isIos && !installed ? 'On iPhone, add Daymoon to your Home Screen first (Share, then Add to Home Screen) and open it from there.' : 'This browser does not support notifications.');
    if (!/^https:\/\/[^ ]+$/.test(pushUrl()) && !/^http:\/\/localhost/.test(pushUrl())) throw new Error('Paste the push service address first. It starts with https://');
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked for Daymoon. Allow them in the phone\u2019s Settings, then try again.');
    if (!st.push.id) st.push.id = crypto.randomUUID();
    const key = (await api('/key?d=' + st.push.id)).key, reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey || []))) !== btoa(String.fromCharCode(...keyBytes(key)))) { await sub.unsubscribe(); sub = null; }
    if (!sub) await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    st.push.on = true; save(); return syncPush();
  }
  async function disablePush() {
    try { await api('/clear', { d: st.push.id }); } catch (e) { /* service unreachable: still unsubscribe locally */ }
    try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { /* nothing to undo */ }
    st.push.on = false; save();
  }
  function remindersCard() {
    const P = st.push, names = { session: 'Session warn and stop alerts', uv: 'Vitamin D window opens in 15 min', moon: 'Full moon tonight', sunrise: 'Sunrise light', dim: 'Dim the lights at sunset' };
    const toggles = Object.keys(names).map((k) => `<button class="pill${P.opts[k] ? ' on' : ''}" data-opt="${k}" aria-pressed="${P.opts[k]}" style="width:100%;text-align:left">${names[k]}: <strong>${P.opts[k] ? 'on' : 'off'}</strong></button>`).join('');
    const hint = isIos && !installed ? 'On iPhone, notifications need Daymoon on your Home Screen: tap Share, then Add to Home Screen, and open it from there.' : !pushOk ? 'This browser does not support notifications.' : '';
    return `<div class="card"><div class="row"><div class="lab">Reminders</div><div class="xs">${P.on ? 'On' + (P.last ? ', synced ' + fmt(new Date(P.last), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '') : 'Off'}</div></div>
      ${hint ? `<div class="sm" style="margin-top:8px">${hint}</div>` : ''}
      <label class="sm" for="purl" style="display:block;margin:8px 0 4px">Push service address</label><input class="in" id="purl" inputmode="url" autocapitalize="off" autocorrect="off" placeholder="https://daymoon-push.your-name.workers.dev" value="${esc(P.url)}">
      <div style="display:flex;gap:8px;margin-top:8px"><button class="ghost" id="pushon" style="flex:1">${P.on ? 'Sync now' : 'Turn on notifications'}</button>${P.on ? '<button class="pill" id="pushtest">Send a test</button><button class="pill" id="pushoff">Turn off</button>' : ''}</div>
      <div class="sm" id="pmsg" role="status" style="margin-top:8px">${esc(pmsg)}</div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">${toggles}</div>
      <div class="xs" style="margin-top:8px">Alerts arrive on the lock screen even when Daymoon is closed. The schedule covers the next 14 days and refreshes each time you open the app. Session alerts are predictions from the UV forecast, so they can be a few minutes early or late. The push service stores only the alert text and times.</div></div>`;
  }

  // ---------- Settings ----------
  function settings() {
    const L = st.loc;
    const places = st.saved.map((p, i) => `<div class="place"><button class="pill${p.label === L.label ? ' on' : ''}" data-place="${i}">${esc(p.label)} <span class="xs">${p.lat.toFixed(2)}°, ${p.lon.toFixed(2)}°</span></button>
      ${st.saved.length > 1 ? `<button class="icon" data-del="${i}" aria-label="Remove ${esc(p.label)}">×</button>` : ''}</div>`).join('');
    const ed = editing;
    return `<h1>Settings</h1>
      <div class="card"><div class="row"><div class="lab">People</div><button class="ghost" id="addprof">Add person</button></div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">${st.profiles.map((p) => `<div class="place"><button class="pill${p.id === st.activeId ? ' on' : ''}" data-prof="${p.id}">${esc(p.name)} <span class="xs">${typeLabel(p)}${p.age != null ? ', age ' + p.age : ''}, goal ${p.goal.toLocaleString()} IU</span></button><button class="icon" data-edit="${p.id}" aria-label="Edit ${esc(p.name)}">✎</button></div>`).join('')}</div>
        ${ed ? `<form id="profform" style="display:flex;flex-direction:column;gap:8px;margin-top:12px;border-top:1px solid var(--line);padding-top:12px">
          <label class="sm" for="pname">Name</label><input class="in" id="pname" maxlength="24" required value="${esc(ed.name)}">
          <label class="sm" for="page">Age (optional, lowers the estimate after 20)</label><input class="in" id="page" inputmode="numeric" pattern="[0-9]{1,3}" value="${ed.age == null ? '' : ed.age}">
          <label class="sm" for="pgoal">Daily goal in IU</label><input class="in" id="pgoal" inputmode="numeric" pattern="[0-9]{2,5}" required value="${ed.goal}">
          <div class="sm">Skin type: how does this person's skin react to an hour of midday summer sun with no sunscreen?</div>
          ${D.TYPES.map((t, i) => `<button type="button" class="pill${ed.type === i + 1 ? ' on' : ''}" data-type="${i + 1}" aria-pressed="${ed.type === i + 1}" style="text-align:left;padding:8px 12px"><strong>Type ${t[0]}</strong> · ${t[1]}<span class="xs" style="display:block">${t[2]}</span></button>`).join('')}
          <div class="xs">If unsure between two, pick the lower one. Until a type is set, Daymoon assumes type II so the burn guard warns early.</div>
          <div style="display:flex;gap:8px"><button class="ghost" type="submit" style="flex:1">Save</button>${st.profiles.length > 1 && st.profiles.some((p) => p.id === ed.id) ? '<button class="pill" type="button" id="delprof">Remove</button>' : ''}<button class="pill" type="button" id="cancelprof">Cancel</button></div></form>` : ''}</div>
      ${remindersCard()}
      ${healthCard()}
      <div class="card"><div class="lab" style="margin-bottom:8px">Add a place by ZIP code</div>
        <form id="zipform" style="display:flex;flex-direction:column;gap:8px"><label class="sm" for="zip">US ZIP code</label><input class="in" id="zip" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" autocomplete="postal-code" required>
        <label class="sm" for="zname">Name for this place (optional)</label><input class="in" id="zname" maxlength="30" placeholder="For example, Mom and Dad">
        <button class="ghost" type="submit">Add and switch</button></form>
        <button class="pill" id="geo" style="width:100%;margin-top:8px">Use my current location</button>
        <div class="sm" id="msg" role="status" style="margin-top:8px">${esc(msg)}</div></div>
      <div class="card"><div class="lab" style="margin-bottom:8px">Saved places</div><div style="display:flex;flex-direction:column;gap:6px">${places}</div>
        <div class="xs" style="margin-top:10px">Now using ${esc(L.label)}: ${Math.abs(L.lat).toFixed(4)}° ${L.lat >= 0 ? 'N' : 'S'}, ${Math.abs(L.lon).toFixed(4)}° ${L.lon >= 0 ? 'E' : 'W'} (WGS84), time zone ${esc(L.tz)}${L.tzGuess ? ' (estimated from the map, confirmed when the app is online)' : ''}.</div></div>
      <div class="card"><div class="lab" style="margin-bottom:8px">Sources and limits</div><div class="sm">Sun and moon positions: Astronomy Engine, checked against PyEphem to within one minute. ZIP codes: US Census Bureau 2024 ZCTA gazetteer, using each ZIP area's interior point. UV index: Open-Meteo forecast when online, otherwise a clear-sky formula (Madronich 2007) that ignores cloud. Rise and set times assume a flat horizon. Moon photo: Gregory H. Revera, CC BY-SA 3.0, via Wikimedia Commons, cropped and resized; it is one fixed full-moon photo with the unlit part shaded, so the monthly wobble and the tilt of the disc are not shown. Light plan rows carry their own evidence labels.</div><div class="sm" style="margin-top:8px">Vitamin D estimate: Holick\u2019s rule (a quarter of a burn dose on a quarter of the body is about 1,000 IU), scaled by UV dose, skin exposed, skin type, age and sun height. It leans low on purpose. The low-sun correction is Daymoon\u2019s own approximation. Burn doses by skin type are typical values and people vary. Only a 25(OH)D blood test shows vitamin D status. Guidance only, not medical advice.</div></div>`;
  }
  function usePlace(p) { st.loc = p; if (!st.saved.some((q) => q.label === p.label)) st.saved.push(p); cache = {}; save(); fetchUv(true); queueSync(); }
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
  const ICONS = { log: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', session: 'M12 7a7 7 0 100 14 7 7 0 000-14zM12 10v4l2.5 2M9 3h6', today: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19', moon: 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z', settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4' };
  function render() {
    const now = new Date(), keepFocus = document.activeElement && document.activeElement.id, vals = {};
    ['zip', 'zname', 'pname', 'page', 'pgoal', 'purl', 'siu', 'snote', 'hname'].forEach((id) => { if ($(id)) vals[id] = $(id).value; });
    const sy = window.scrollY; $('view').innerHTML = tab === 'today' ? today(now) : tab === 'session' ? session(now) : tab === 'moon' ? moon(now) : tab === 'log' ? logTab(now) : settings();
    $('tabs').innerHTML = '<div class="in">' + [['today', 'Today'], ['session', 'Session'], ['moon', 'Moon'], ['log', 'Log'], ['settings', 'Settings']].map(([id, name]) =>
      `<button class="tab" data-tab="${id}" ${tab === id ? 'aria-current="page"' : ''}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[id]}"/></svg>${name}</button>`).join('') + '</div>';
    Object.keys(vals).forEach((id) => { if ($(id)) $(id).value = vals[id]; });
    if (keepFocus && $(keepFocus)) $(keepFocus).focus();
    window.scrollTo(0, sy);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; msg = ''; lmsg = ''; editing = null; render(); window.scrollTo(0, 0); }
    else if (b.dataset.health) { sendHealth(b.dataset.health); render(); }
    else if (b.dataset.siu) { $('siu').value = b.dataset.siu; }
    else if (b.dataset.delsupp) { st.supps = st.supps.filter((x) => String(x.t) !== b.dataset.delsupp); save(); render(); }
    else if (b.id === 'healthon') { st.health.name = $('hname').value.trim() || 'Daymoon to Health'; st.health.on = !st.health.on; save(); render(); }
    else if (b.id === 'csvout') { exportCsv(); render(); }
    else if (b.id === 'pushon' || b.id === 'pushtest' || b.id === 'pushoff') {
      st.push.url = $('purl').value.trim(); save(); pmsg = 'Working…'; render();
      const job = b.id === 'pushon' ? enablePush().then((n) => 'Notifications are on. ' + n + ' alerts scheduled.') : b.id === 'pushtest' ? api('/test', { d: st.push.id }).then((r) => (r.status >= 200 && r.status < 300 ? 'Test sent. It should arrive within a few seconds.' : 'The push service could not deliver the test (status ' + r.status + ').')) : disablePush().then(() => 'Notifications are off.');
      job.then((m) => { pmsg = m; render(); }).catch((e) => { pmsg = e && e.message === 'Failed to fetch' ? 'Could not reach the push service. Check the address and your connection.' : (e && e.message) || 'Something went wrong.'; render(); });
    }
    else if (b.dataset.opt) { st.push.opts[b.dataset.opt] = !st.push.opts[b.dataset.opt]; save(); queueSync(); render(); }
    else if (b.id === 'run') { if (st.live) stopSession(); else startSession(); render(); }
    else if (b.dataset.preset) { changeLive(() => { st.preset = +b.dataset.preset; }); render(); }
    else if (b.id === 'sunscreen') { changeLive(() => { st.sunscreen = !st.sunscreen; }); render(); }
    else if (b.dataset.delsess) { st.sessions = st.sessions.filter((s) => String(s.start) !== b.dataset.delsess); lastSaved = null; save(); render(); }
    else if (b.dataset.prof) { if (st.live) stopSession(); st.activeId = b.dataset.prof; save(); render(); }
    else if (b.dataset.edit) { editing = Object.assign({}, st.profiles.find((p) => p.id === b.dataset.edit)); render(); }
    else if (b.id === 'addprof') { editing = { id: 'p' + Date.now(), name: '', age: null, type: null, goal: 600 }; render(); }
    else if (b.dataset.type) { editing.name = $('pname').value; editing.type = editing.type === +b.dataset.type ? null : +b.dataset.type; render(); }
    else if (b.id === 'cancelprof') { editing = null; render(); }
    else if (b.id === 'delprof') { st.profiles = st.profiles.filter((p) => p.id !== editing.id); st.sessions = st.sessions.filter((s) => s.pid !== editing.id); st.supps = st.supps.filter((s) => s.pid !== editing.id); if (st.activeId === editing.id) st.activeId = st.profiles[0].id; editing = null; save(); render(); }
    else if (b.dataset.cal) { calOffset += +b.dataset.cal; render(); }
    else if (b.dataset.day) { dayOff = b.dataset.day === '0' ? 0 : Math.max(-3660, Math.min(3660, dayOff + +b.dataset.day)); render(); }
    else if (b.dataset.calday) { const v = +b.dataset.calday; calSel = !v || calSel === v ? null : v; render(); if (calSel && $('caldetail')) $('caldetail').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    else if (b.dataset.goto) { dayOff = +b.dataset.goto; render(); window.scrollTo(0, 0); }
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
    if (e.target.id === 'profform') {
      e.preventDefault(); const name = $('pname').value.trim(), age = $('page').value.trim(), goal = parseInt($('pgoal').value, 10);
      if (!name || !(goal >= 50 && goal <= 20000) || (age && !(+age >= 0 && +age <= 120))) { return; }
      const p = { id: editing.id, name, age: age === '' ? null : +age, type: editing.type, goal }, i = st.profiles.findIndex((q) => q.id === p.id);
      if (i >= 0) st.profiles[i] = p; else { st.profiles.push(p); st.activeId = p.id; }
      editing = null; save(); return render();
    }
    if (e.target.id === 'suppform') {
      e.preventDefault(); const iu = parseInt($('siu').value, 10); if (!(iu >= 1 && iu <= 100000)) return;
      st.supps.push({ t: Date.now(), pid: prof().id, iu, note: $('snote').value.trim().slice(0, 40) }); $('siu').value = ''; $('snote').value = ''; lmsg = ''; save(); return render();
    }
    if (e.target.id !== 'zipform') return; e.preventDefault();
    const zip = $('zip').value.trim(), name = $('zname').value.trim();
    if (!/^[0-9]{5}$/.test(zip)) { msg = 'Enter a five-digit ZIP code.'; return render(); }
    $('zip').value = ''; $('zname').value = ''; addZip(zip, name);
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'hname') { st.health.name = e.target.value.trim() || 'Daymoon to Health'; save(); }
    if (e.target.id !== 'csvin' || !e.target.files[0]) return;
    const f = e.target.files[0]; if (f.size > 5e6) { lmsg = 'That file is too large to be a Daymoon export.'; return render(); }
    f.text().then((t) => { lmsg = importCsv(t); render(); }).catch((err) => { lmsg = (err && err.message) || 'Could not read that file.'; render(); });
  });
  setInterval(() => { if (tab !== 'settings' && tab !== 'log' && !(tab === 'session' && st.live)) render(); }, 60000);
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { fetchUv(false); render(); if (st.push.on && Date.now() - st.push.last > 6 * 3600000) queueSync(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => { if (st.push.on && Date.now() - st.push.last > 6 * 3600000) queueSync(); }).catch(() => {});
  render(); fetchUv(false);
})();
