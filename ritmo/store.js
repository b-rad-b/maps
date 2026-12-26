/* Ritmo: pure data logic shared by the app and its tests. No DOM, no storage. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RitmoStore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 864e5;
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const num = (v) => (v === '' || v == null || !isFinite(+v) ? null : +v);
  const T = (iso) => new Date(iso).getTime();

  /* Backup keys written by the live session page (pulse/index.html) and the session type each one holds. */
  const KEYS = { coh: 'coherence.history.v1', maf: 'coherence.maf.history.v1', x4: 'coherence.int.v1', morn: 'coherence.morning.v1' };
  const TYPES = { maf: 'MAF walk', x4: '4x4 intervals', coh: 'Coherence breathing', morn: 'Morning readiness' };

  function normalize(type, r) {
    if (!r || !r.date || isNaN(T(r.date))) return null;
    const s = { id: type + ':' + new Date(r.date).toISOString(), type, date: new Date(r.date).toISOString(), dur: num(r.dur) };
    if (type === 'coh') Object.assign(s, { avgHr: num(r.avgHr), avgCoh: num(r.avgCoh), hiPct: num(r.hiPct), rate: num(r.rate), tone: r.tone ? String(r.tone) : null });
    if (type === 'maf') Object.assign(s, { avgHr: num(r.avg), top: num(r.top), low: num(r.low), inPct: num(r.inPct), overS: num(r.overS), speed: num(r.speed), incl: num(r.incl) });
    if (type === 'x4') Object.assign(s, { rounds: num(r.rounds), planned: num(r.planned), max: num(r.max), peak: num(r.peak), inS: num(r.inS), hrr: num(r.hrr), speed: num(r.speed), incl: num(r.incl) });
    if (type === 'morn') {
      if (!(num(r.rmssd) > 0)) return null;
      Object.assign(s, { dur: 120, rmssd: num(r.rmssd), avgHr: num(r.hr), drops: num(r.drops), noisy: r.v === 'noisy' });
    }
    return s;
  }

  /* Reads a "Download backup" file from the live session page. Throws on anything else. */
  function fromBackup(d) {
    if (!d || d.app !== 'heart-coherence-trainer' || !d.keys || typeof d.keys !== 'object') throw new Error('This is not a backup file from the live session page.');
    const out = [];
    Object.keys(KEYS).forEach((type) => {
      const raw = d.keys[KEYS[type]];
      if (typeof raw !== 'string') return;
      let list; try { list = JSON.parse(raw); } catch (e) { return; }
      if (Array.isArray(list)) list.forEach((r) => { const s = normalize(type, r); if (s) out.push(s); });
    });
    return { profile: typeof d.profile === 'string' && d.profile.trim() ? d.profile.trim().slice(0, 40) : 'Me', sessions: sort(out) };
  }

  const sort = (a) => a.slice().sort((x, y) => T(y.date) - T(x.date));
  function merge(have, incoming) {
    const seen = new Set(have.map((s) => s.id));
    const add = incoming.filter((s) => !seen.has(s.id) && seen.add(s.id));
    return { sessions: sort(have.concat(add)), added: add.length };
  }

  /* Monday 00:00 local time of the week holding `now`. */
  function weekStart(now) { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }

  /* Easy minutes = MAF walk time. Hard minutes = time inside the 4x4 work zone.
     Credit follows the WHO 2020 rule that a vigorous minute counts as two moderate ones, toward 150 a week. */
  function weekMinutes(sessions, now) {
    const t0 = weekStart(now), t1 = t0 + 7 * DAY;
    const wk = sessions.filter((s) => T(s.date) >= t0 && T(s.date) < t1);
    const easy = wk.filter((s) => s.type === 'maf').reduce((n, s) => n + (s.dur || 0), 0) / 60;
    const hard = wk.filter((s) => s.type === 'x4').reduce((n, s) => n + (s.inS || 0), 0) / 60;
    return { easy, hard, credit: easy + 2 * hard, goal: 150, count: wk.length };
  }

  /* Baseline and verdict match the live session page: ln RMSSD mean and SD over the prior 30 days, at least 5 readings. */
  function baseline(morns, beforeIso) {
    const t = T(beforeIso);
    const prior = morns.filter((x) => { const d = T(x.date); return d < t && t - d < 30 * DAY && !x.noisy; });
    if (prior.length < 5) return { n: prior.length };
    const ln = prior.map((x) => Math.log(x.rmssd)), m = mean(ln);
    const sd = Math.max(0.05, Math.sqrt(mean(ln.map((v) => (v - m) ** 2))));
    const hrs = prior.filter((x) => x.avgHr != null).map((x) => x.avgHr);
    return { n: prior.length, m, sd, lo: Math.exp(m - sd), hi: Math.exp(m + sd), hr: hrs.length ? mean(hrs) : null };
  }
  function verdict(x, b) {
    if (x.noisy) return { k: 'noisy', head: 'Noisy reading', text: 'Too many dropped beats to trust this one. Wet the strap and retake it.' };
    if (b.m == null) return { k: 'base', head: 'Building your baseline', text: 'Reading ' + Math.min(5, b.n + 1) + ' of 5. Train as planned.' };
    const z = (Math.log(x.rmssd) - b.m) / b.sd;
    const up = b.hr != null && x.avgHr != null && x.avgHr - b.hr >= 5 ? Math.round(x.avgHr - b.hr) : 0;
    if (z < -1) return { k: 'low', z, head: 'Go easy today', text: 'Below your usual range' + (up ? ', and resting heart rate is up ' + up + ' bpm' : '') + '. An easy walk or rest fits better than the 4x4.' };
    if (z > 1.5) return { k: 'high', z, head: 'Higher than usual', text: 'Well above your usual range. Usually fine, though a big jump can follow a very hard day. Train as planned and notice how you feel.' };
    return { k: 'ok', z, head: 'Ready to train as planned', text: 'Inside your usual range' + (up ? ', though resting heart rate is up ' + up + ' bpm' : '') + '.' };
  }
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  function readiness(sessions, now) {
    const morns = sessions.filter((s) => s.type === 'morn');
    const last = morns[0] || null;
    if (!last) return { today: null, last: null };
    const b = baseline(morns, last.date);
    return { today: sameDay(last.date, now) ? last : null, last, base: b, verdict: verdict(last, b) };
  }

  /* Trend series. MAF speed is only comparable at one incline, so it uses the incline logged most often. */
  function trend(sessions, metric) {
    const asc = sessions.slice().sort((a, b) => T(a.date) - T(b.date));
    const pts = (list, f) => list.filter((s) => f(s) != null).map((s) => ({ t: T(s.date), y: f(s) }));
    if (metric === 'rec') return { pts: pts(asc.filter((s) => s.type === 'x4'), (s) => s.hrr), unit: 'bpm', digits: 0 };
    if (metric === 'coh') return { pts: pts(asc.filter((s) => s.type === 'coh'), (s) => s.avgCoh), unit: '', digits: 1 };
    if (metric === 'ready') return { pts: pts(asc.filter((s) => s.type === 'morn' && !s.noisy), (s) => s.rmssd), unit: 'ms', digits: 0 };
    const maf = asc.filter((s) => s.type === 'maf' && s.speed > 0 && s.incl != null);
    const tally = {}; maf.forEach((s) => { tally[s.incl] = (tally[s.incl] || 0) + 1; });
    const incl = Object.keys(tally).sort((a, b) => tally[b] - tally[a] || b - a)[0];
    return { pts: pts(maf.filter((s) => String(s.incl) === incl), (s) => s.speed), unit: 'mph', digits: 1, incl: incl == null ? null : +incl };
  }

  /* MAF = 180 minus age plus adjustment (Maffetone). Max heart rate estimate = 208 - 0.7 x age (Tanaka 2001), about +/-10 bpm. */
  function zones(age, adj, maxOverride) {
    const a = Math.min(90, Math.max(14, +age || 39));
    const top = 180 - a + (+adj || 0), est = Math.round(208 - 0.7 * a), max = +maxOverride > 0 ? Math.round(+maxOverride) : est;
    return { mafLow: top - 10, mafTop: top, max, estimated: !(+maxOverride > 0), workLow: Math.round(max * 0.85), workTop: Math.round(max * 0.95) };
  }

  const COLS = ['type', 'date_local', 'duration_min', 'avg_hr_bpm', 'speed_mph', 'incline_pct', 'pct_time_in_zone', 'work_zone_min', 'recovery_1min_bpm', 'rounds', 'coherence_avg', 'breaths_per_min', 'rmssd_ms', 'noisy'];
  const cell = (v) => { if (v == null) return ''; const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
  function localStamp(iso) { const d = new Date(iso), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function toCsv(sessions) {
    const rows = sessions.map((s) => [TYPES[s.type], localStamp(s.date), r1(s.dur == null ? null : s.dur / 60), r1(s.avgHr), s.speed, s.incl,
      s.inPct == null ? null : Math.round(s.inPct * 100), r1(s.inS == null ? null : s.inS / 60), r1(s.hrr), s.rounds, s.avgCoh == null ? null : Math.round(s.avgCoh * 100) / 100, s.rate, r1(s.rmssd), s.type === 'morn' ? (s.noisy ? 'yes' : 'no') : null]);
    return [COLS].concat(rows).map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  /* Six weeks of plausible made-up sessions so the app can be tried before the strap is connected. */
  function sample(now) {
    const out = [], base = new Date(now); base.setHours(6, 10, 0, 0);
    const at = (daysAgo, h, m) => { const d = new Date(base.getTime() - daysAgo * DAY); d.setHours(h, m, 0, 0); return d.toISOString(); };
    for (let d = 41; d >= 0; d--) {
      const wk = (41 - d) / 7, dow = new Date(base.getTime() - d * DAY).getDay();
      out.push(normalize('morn', { date: at(d, 4, 20), rmssd: 46 + wk * 0.9 + 5 * Math.sin(d * 1.7), hr: 56 - wk * 0.3 + 1.5 * Math.cos(d), drops: 0 }));
      if (dow === 2 || dow === 4) out.push(normalize('maf', { date: at(d, 5, 40), dur: 1800, avg: 131 + Math.sin(d), top: 136, low: 126, inPct: 0.86 + 0.02 * Math.sin(d), overS: 60, speed: (2.1 + wk * 0.06).toFixed(1), incl: '15' }));
      if (dow === 6) out.push(normalize('x4', { date: at(d, 6, 0), dur: 1680, rounds: 4, planned: 4, max: 181, peak: 166 + Math.sin(d), inS: 720 + wk * 12, hrr: 22 + wk * 1.2, speed: '3.2', incl: '15' }));
      if (dow === 1 || dow === 3 || dow === 5) out.push(normalize('coh', { date: at(d, 20, 35), dur: 600, rate: 6, avgHr: 62, avgCoh: 1.1 + wk * 0.2 + 0.15 * Math.sin(d), hiPct: 0.3 + wk * 0.05, tone: 'Off' }));
    }
    return sort(out.filter(Boolean).map((s) => Object.assign(s, { sample: true })));
  }

  /* What one session becomes in Apple Health. A web app cannot write to Health, so the app opens a shortcut the
     person made once and hands it a single number. HRV is never sent: Health's HRV field is SDNN and this app
     measures RMSSD, so sending it would mix two different measures in one Health chart. */
  const HEALTH = {
    maf: { shortcut: 'Ritmo Walk', what: 'a Walking workout', unit: 'min' },
    x4: { shortcut: 'Ritmo Intervals', what: 'a High Intensity Interval Training workout', unit: 'min' },
    coh: { shortcut: 'Ritmo Mindful', what: 'Mindful Minutes', unit: 'min' },
    morn: { shortcut: 'Ritmo Resting HR', what: 'Resting Heart Rate', unit: 'bpm' }
  };
  function healthSend(s) {
    const h = HEALTH[s.type]; if (!h || s.sample) return null;
    const value = s.type === 'morn' ? (s.noisy || s.avgHr == null ? 0 : Math.round(s.avgHr)) : Math.round((s.dur || 0) / 60);
    if (!(value >= 1) || (s.type === 'morn' && (value < 30 || value > 120))) return null;
    return { shortcut: h.shortcut, value, unit: h.unit, what: h.what, url: 'shortcuts://run-shortcut?name=' + encodeURIComponent(h.shortcut) + '&input=text&text=' + value };
  }

  /* Health stores a Mindful Minutes entry from the start time with its seconds dropped to the time of the tap, so an
     entry runs long by the clock seconds at the tap (0 to 59). Sending one minute less when the tap falls in the
     second half of a minute keeps the stored length within 30 seconds of the session. Seen on a real iPhone, 2026-12-25. */
  function mindfulMinutes(minutes, clockSeconds) { return Math.max(0, minutes - (clockSeconds >= 30 ? 1 : 0)); }

  /* Times for the optional morning reminder: one per day at hh:mm local time for the next `days` days, as
     millisecond timestamps. Today is left out when the time has passed or a morning reading is already saved
     today. Built from local calendar fields, so the alert stays at the same clock time across a daylight saving change. */
  function nudgeTimes(now, hh, mm, days, sessions) {
    const done = (sessions || []).some((s) => s.type === 'morn' && !s.sample && new Date(s.date).toDateString() === now.toDateString()), out = [];
    for (let i = 0; i < days; i++) {
      const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hh, mm, 0, 0).getTime();
      if (t > now.getTime() && !(i === 0 && done)) out.push(t);
    }
    return out;
  }

  return { HEALTH, healthSend, mindfulMinutes, nudgeTimes, KEYS, TYPES, COLS, DAY, normalize, fromBackup, merge, weekStart, weekMinutes, baseline, verdict, readiness, trend, zones, toCsv, sample };
});
