/* Ritmo: the phone side. Reads saved sessions, shows Today, Trends, Log and Settings. Network calls happen only
   when sync or the morning reminder is switched on, and only to the addresses entered in Settings. */
(function () {
  'use strict';
  const S = window.RitmoStore, L = window.RitmoLink, KEY = 'ritmo.v1';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let st = { people: [{ name: 'Brad', sessions: [] }], cur: 0, age: 39, adj: -5, max: '', sync: {}, health: { on: false }, sent: {} };
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && Array.isArray(v.people) && v.people.length) st = Object.assign(st, v); } catch (e) { /* first run or unreadable: start clean */ }
  st.sync = Object.assign({ url: '', code: '', since: 0, last: 0, names: [] }, st.sync);
  st.health = Object.assign({ on: false }, st.health); st.sent = st.sent || {};
  st.nudge = Object.assign({ on: false, url: '', id: '', time: '05:30', last: 0 }, st.nudge);
  st.cur = Math.min(st.people.length - 1, Math.max(0, st.cur | 0));
  const ui = { tab: 'today', metric: 'maf', filter: 'all', open: null, msg: '', syncing: false, syncMsg: '', nudgeMsg: '' };
  const me = () => st.people[st.cur];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { ui.msg = 'Could not save on this device. Storage may be full.'; } }

  const fmtDur = (sec) => (sec == null ? '' : sec < 90 ? Math.round(sec) + ' sec' : Math.round(sec / 60) + ' min');
  const mins = (m) => Math.round(m) + ' min';
  const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const shortFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
  function when(iso) {
    const d = new Date(iso), now = new Date(), y = new Date(now.getTime() - S.DAY);
    const day = d.toDateString() === now.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : dayFmt.format(d);
    return day + ' ' + timeFmt.format(d);
  }
  /* The headline number for a session, as [value, unit]. */
  function headline(s) {
    if (s.type === 'maf') return s.avgHr != null ? [Math.round(s.avgHr), 'avg bpm'] : ['', ''];
    if (s.type === 'x4') return s.hrr != null ? [Math.round(s.hrr), 'bpm recovery'] : [s.rounds || '', 'rounds'];
    if (s.type === 'coh') return s.avgCoh != null ? [s.avgCoh.toFixed(1), 'coherence'] : ['', ''];
    return [Math.round(s.rmssd), 'ms HRV'];
  }
  function details(s) {
    const d = [];
    const add = (k, v) => { if (v != null && v !== '') d.push([k, v]); };
    add('Average heart rate', s.avgHr != null ? Math.round(s.avgHr) + ' bpm' : null);
    if (s.type === 'maf') { add('Zone', s.low != null && s.top != null ? s.low + ' to ' + s.top + ' bpm' : null); add('Time in zone', s.inPct != null ? Math.round(s.inPct * 100) + '%' : null); add('Time above zone', s.overS != null ? fmtDur(s.overS) : null); }
    if (s.type === 'x4') { add('Hard rounds', s.rounds != null ? s.rounds + (s.planned ? ' of ' + s.planned : '') : null); add('Average round peak', s.peak != null ? Math.round(s.peak) + ' bpm' : null); add('Time in work zone', s.inS != null ? fmtDur(s.inS) : null); add('1 min recovery', s.hrr != null ? Math.round(s.hrr) + ' bpm' : null); }
    if (s.type === 'coh') { add('Pace', s.rate != null ? s.rate + ' breaths/min' : null); add('Time at high coherence', s.hiPct != null ? Math.round(s.hiPct * 100) + '%' : null); add('Background tone', s.tone); }
    if (s.type === 'morn') { add('HRV (RMSSD)', s.rmssd.toFixed(1) + ' ms'); add('Dropped beats', s.drops); }
    add('Speed', s.speed != null ? s.speed + ' mph' : null); add('Incline', s.incl != null ? s.incl + '%' : null);
    return d;
  }

  function head(title, sub) {
    const sample = me().sessions.some((s) => s.sample);
    return '<div class="head"><div><div class="xs">' + esc(sub) + '</div><h1>' + title + '</h1></div><div class="who">' + esc(me().name) + '</div></div>' +
      (sample ? '<div class="banner">Showing made-up sample data. Remove it in Settings before importing your own.</div>' : '') +
      (ui.msg ? '<div class="banner" role="status">' + esc(ui.msg) + '</div>' : '');
  }

  function today() {
    const all = me().sessions, now = new Date();
    let h = head('Today', dayFmt.format(now));
    if (!all.length) {
      return h + '<div class="card"><h2>No sessions yet</h2><p class="sm">Sessions you record on the Chromebook or PC with the strap will show here. Set up sync once in Settings and they arrive by themselves, or import a backup file from the live session page.</p>' +
        '<button class="cta" data-tab="settings">Set up sync</button><button class="ghost" data-act="import">Import a backup file</button><button class="ghost" data-act="sample">Try it with sample data</button></div>';
    }
    const r = S.readiness(all, now);
    h += '<div class="card"><div class="lab">Morning readiness</div>';
    if (!r.last) h += '<h2>No readings yet</h2><p class="sm">Take the two-minute morning reading on the live session page. It needs five mornings before it can compare you to your own baseline.</p>';
    else {
      const x = r.today || r.last, v = r.verdict, b = r.base;
      h += '<h2>' + (r.today ? esc(v.head) : 'No reading yet today') + '</h2>';
      h += '<p class="sm">' + (r.today ? '' : 'Last reading ' + esc(when(x.date)) + ': ') + 'HRV ' + Math.round(x.rmssd) + ' ms' + (x.avgHr != null ? ', resting heart rate ' + Math.round(x.avgHr) : '') + '. ' + (r.today ? esc(v.text) : '') + '</p>';
      if (b.m != null) {
        const lo = Math.log(b.lo) - 2 * b.sd, span = 6 * b.sd, pos = (val) => Math.min(312, Math.max(0, ((Math.log(val) - lo) / span) * 316));
        h += '<svg viewBox="0 0 316 34" height="34" role="img" aria-label="HRV of ' + Math.round(x.rmssd) + ' against your usual range of ' + Math.round(b.lo) + ' to ' + Math.round(b.hi) + '">' +
          '<rect x="0" y="12" width="316" height="8" rx="4" fill="#2A3642"/><rect x="' + pos(b.lo).toFixed(1) + '" y="12" width="' + (pos(b.hi) - pos(b.lo)).toFixed(1) + '" height="8" rx="4" fill="#6CB4FF"/>' +
          '<rect x="' + (pos(x.rmssd) - 2).toFixed(1) + '" y="4" width="4" height="24" rx="2" fill="#FFFFFF"/></svg>' +
          '<div class="row xs"><span>Lower</span><span>Your usual range: ' + Math.round(b.lo) + ' to ' + Math.round(b.hi) + ' ms</span><span>Higher</span></div>';
      }
      h += '<p class="xs">A guide from your own last 30 days (' + b.n + ' readings). Not medical advice.</p>';
    }
    h += '</div>';

    const w = S.weekMinutes(all, now), f = 316 / w.goal, ew = Math.min(316, w.easy * f), hw = Math.max(0, Math.min(316 - ew, w.hard * 2 * f));
    h += '<div class="card"><div class="row"><div class="lab">This week</div><div class="sm">' + Math.round(w.credit) + ' of ' + w.goal + ' min</div></div>' +
      '<svg viewBox="0 0 316 16" height="16" role="img" aria-label="' + mins(w.easy) + ' easy and ' + mins(w.hard) + ' hard, ' + Math.round(w.credit) + ' of ' + w.goal + ' credited minutes">' +
      '<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#FFB454"/><rect width="2" height="6" fill="#0F1419"/></pattern><clipPath id="round"><rect width="316" height="16" rx="8"/></clipPath></defs>' +
      '<g clip-path="url(#round)"><rect width="316" height="16" fill="#2A3642"/><rect width="' + ew.toFixed(1) + '" height="16" fill="#6CB4FF"/><rect x="' + ew.toFixed(1) + '" width="' + hw.toFixed(1) + '" height="16" fill="url(#hatch)"/></g></svg>' +
      '<div class="row" style="justify-content:flex-start;gap:20px;font-size:14px"><span><b class="blue">' + mins(w.easy) + '</b> <span class="sm">easy (solid)</span></span><span><b class="orange">' + mins(w.hard) + '</b> <span class="sm">hard (striped)</span></span></div>' +
      '<p class="xs">Easy is MAF walk time. Hard is time inside the 4x4 work zone and counts double, following the WHO guideline of 150 moderate minutes a week. Week starts Monday.</p></div>';

    const last = all.find((s) => s.type !== 'morn');
    if (last) {
      const hl = headline(last), cells = [[hl[0], hl[1]]];
      if (last.type === 'maf' && last.inPct != null) cells.push([Math.round(last.inPct * 100) + '%', 'time in zone']);
      if (last.type === 'x4' && last.inS != null) cells.push([fmtDur(last.inS), 'in work zone']);
      if (last.type === 'coh' && last.hiPct != null) cells.push([Math.round(last.hiPct * 100) + '%', 'time high']);
      if (last.speed != null) cells.push([last.speed + ' mph', last.incl != null ? 'at ' + last.incl + '% incline' : 'speed']);
      h += '<div class="card"><div class="lab">Last session</div><h2>' + S.TYPES[last.type] + ' · ' + fmtDur(last.dur) + '</h2><div class="stats">' +
        cells.map((c) => '<div><b>' + esc(c[0]) + '</b><span>' + esc(c[1]) + '</span></div>').join('') + '</div><p class="xs">' + esc(when(last.date)) + '</p></div>';
    }
    return h;
  }

  const METRICS = {
    maf: { label: 'MAF test', note: 'Faster at the same heart rate means your aerobic base is improving. Keep the incline the same so walks can be compared.', empty: 'Log speed and incline after MAF walks to see this.' },
    rec: { label: 'Recovery', caption: 'Heart rate drop in the first minute after a 4x4 hard round, session average', note: 'A bigger drop generally goes with better fitness. Compare it only with your own past numbers.', empty: 'No 4x4 workouts with a recovery reading yet.' },
    coh: { label: 'Coherence', caption: 'Average coherence score per breathing session', note: 'A re-creation of the published HeartMath formula. Scores will not match an Inner Balance sensor exactly.', empty: 'No coherence breathing sessions yet.' },
    ready: { label: 'Readiness', caption: 'Morning HRV (RMSSD), one point per reading', note: 'Single mornings bounce around. The direction over weeks is what matters.', empty: 'No morning readings yet.' }
  };
  function trends() {
    const m = METRICS[ui.metric], t = S.trend(me().sessions, ui.metric), p = t.pts;
    let h = head('Trends', 'Each point is one session') + '<div class="pills two">' + Object.keys(METRICS).map((id) => '<button class="pill" data-metric="' + id + '" aria-pressed="' + (ui.metric === id) + '">' + METRICS[id].label + '</button>').join('') + '</div><div class="card">';
    const caption = ui.metric === 'maf' ? 'Treadmill speed on MAF walks' + (t.incl != null ? ' at ' + t.incl + '% incline' : '') : m.caption;
    h += '<p class="sm">' + esc(caption) + '</p>';
    if (p.length < 2) return h + '<h2>' + (p.length ? 'One point so far' : 'Nothing to chart yet') + '</h2><p class="sm">' + (p.length ? 'A trend needs at least two sessions.' : m.empty) + '</p></div>';
    const ys = p.map((q) => q.y), lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys), span = (hi - lo) || 1, t0 = p[0].t, ts = (p[p.length - 1].t - t0) || 1;
    const X = (q) => 8 + ((q.t - t0) / ts) * 300, Y = (q) => 130 - ((q.y - lo) / span) * 110, f = (v) => v.toFixed(t.digits);
    const d = p[p.length - 1].y - p[0].y, unit = t.unit ? ' ' + t.unit : '';
    h += '<div class="row" style="justify-content:flex-start;align-items:baseline"><span class="big">' + f(p[p.length - 1].y) + unit + '</span><span class="blue" style="font-size:14px;font-weight:600">' +
      (Math.abs(d) < Math.pow(10, -t.digits) / 2 ? 'no change' : (d > 0 ? 'up ' : 'down ') + f(Math.abs(d))) + ' since ' + shortFmt.format(new Date(t0)) + '</span></div>';
    h += '<svg viewBox="0 0 316 150" height="150" role="img" aria-label="' + esc(caption) + ', from ' + f(p[0].y) + ' to ' + f(p[p.length - 1].y) + unit + ' over ' + p.length + ' sessions">' +
      [20, 75, 130].map((y) => '<line x1="0" y1="' + y + '" x2="316" y2="' + y + '" stroke="#2A3642"/>').join('') +
      '<polyline points="' + p.map((q) => X(q).toFixed(1) + ',' + Y(q).toFixed(1)).join(' ') + '" fill="none" stroke="#6CB4FF" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
      (p.length <= 40 ? p.map((q) => '<circle cx="' + X(q).toFixed(1) + '" cy="' + Y(q).toFixed(1) + '" r="3.5" fill="#0F1419" stroke="#6CB4FF" stroke-width="2"/>').join('') : '') + '</svg>';
    h += '<div class="row xs"><span>' + shortFmt.format(new Date(t0)) + '</span><span>Range ' + f(lo) + ' to ' + f(hi) + unit + '</span><span>' + shortFmt.format(new Date(p[p.length - 1].t)) + '</span></div><p class="sm">' + m.note + '</p></div>';
    return h;
  }

  /* Apple Health: opens a shortcut the person made once and passes one number. Ritmo cannot see whether Health saved it. */
  function healthRow(s) {
    if (!st.health.on) return '';
    const h = S.healthSend(s);
    if (!h) return '<span style="grid-column:1/-1">' + (s.sample ? 'Sample sessions cannot be sent to Apple Health.' : 'Nothing in this session can be sent to Apple Health.') + '</span>';
    return '<span style="grid-column:1/-1;padding-top:6px"><button class="ghost" data-health="' + esc(s.id) + '">' + (st.sent[s.id] ? 'Sent to Health (send again)' : 'Send to Apple Health') + '</button>' +
      '<span class="xs" style="display:block;margin-top:6px">Sends ' + h.value + ' ' + h.unit + ' as ' + h.what + ', dated when you tap.</span></span>';
  }
  function healthCard() {
    const b = (t) => '<b style="color:var(--text)">' + t + '</b>', on = st.health.on;
    return '<div class="card"><div class="row"><div class="lab">Apple Health</div><button class="pill" data-act="health" aria-pressed="' + on + '">' + (on ? 'Buttons on' : 'Buttons off') + '</button></div>' +
      '<p class="sm">A web app cannot write to Health by itself. Make these shortcuts once in the Shortcuts app, with these exact names, then open a session in the Log and tap Send to Apple Health. They work the same way as your Daymoon shortcut.</p>' +
      '<details><summary class="sm" style="color:var(--blue);min-height:44px;display:flex;align-items:center">How to make the four shortcuts</summary><div class="sm" style="display:flex;flex-direction:column;gap:10px;margin-top:6px">' +
      '<p>For each one: tap +, name it exactly as shown, add the action, and go back to save. The first time each runs, iOS asks whether the shortcut may output a sample: choose Always Allow.</p>' +
      '<p>' + b('Ritmo Walk') + ' (MAF walks). Action: ' + b('Log Workout') + '. Type ' + b('Walking') + '. Duration: ' + b('Shortcut Input') + ', in ' + b('minutes') + '. Type ' + b('0') + ' in both Calories and Distance: left empty, the shortcut fails with \u201cThere was a problem running the shortcut\u201d. Leave Date empty.</p>' +
      '<p>' + b('Ritmo Intervals') + ' (4x4). Same as above, zeros included, with Type ' + b('High Intensity Interval Training') + '.</p>' +
      '<p>' + b('Ritmo Resting HR') + ' (morning readings). Action: ' + b('Log Health Sample') + '. Type ' + b('Resting Heart Rate') + '. Value: ' + b('Shortcut Input') + '.</p>' +
      '<p>' + b('Ritmo Mindful') + ' (coherence breathing). Two actions. First ' + b('Adjust Date') + ': subtract ' + b('Shortcut Input') + ' minutes from ' + b('Current Date') + '. Then ' + b('Log Health Sample') + ': Type ' + b('Mindful Minutes') + ', Start Date ' + b('Adjusted Date') + '. There is no end date to set: the entry ends when the shortcut runs.</p></div></details>' +
      '<p class="xs">One way only: Ritmo cannot read Health or confirm an entry was saved, so check the first one of each kind in the Health app. Entries are dated when you tap, not when the session happened. Only a summary goes across, not the heartbeat curve. HRV is not sent, because Health\u2019s HRV number (SDNN) is a different measure from the one Ritmo uses (RMSSD). The morning number is a two-minute seated reading, close to but not the same as the resting heart rate an Apple Watch works out. Health drops the seconds from a Mindful Minutes start time, so those entries can be up to 30 seconds longer or shorter than the session. Ritmo Walk and Ritmo Mindful were confirmed on a real iPhone on Dec 25, 2026. Ritmo Intervals and Ritmo Resting HR have not been confirmed yet.</p>' +
      (on ? '<p class="sm">Try each shortcut with a one-minute test entry. Delete the test entries in the Health app afterward.</p><div class="pills">' + [['maf', 'Test Walk'], ['x4', 'Test Intervals'], ['coh', 'Test Mindful']].map((t) => '<button class="pill" data-htest="' + t[0] + '">' + t[1] + '</button>').join('') + '</div><p class="xs">There is no test for Resting HR, because a made-up heart rate does not belong in Health. Try that one with your first real morning reading.</p>' : '') + '</div>';
  }


  /* ---------- Optional morning reminder ----------
     A lock screen alert at a set time each morning, through the same small push service Daymoon uses (daymoon/push).
     The service receives only the alert text and its times. It never receives a session, a heart rate or a name. */
  const pushOk = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const NUDGE = { title: 'Ritmo: morning reading', body: 'Strap on and sit still for the two minute reading before coffee.', tag: 'morning' }, NUDGE_DAYS = 14;
  const nUrl = () => st.nudge.url.replace(/\/+$/, '');
  const nApi = (path, body) => fetch(nUrl() + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined).then((r) => r.json().then((j) => (r.ok ? j : Promise.reject(new Error(j.error || r.status)))));
  const keyBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const b64 = (u) => btoa(String.fromCharCode.apply(null, u));
  function nudgeItems(extra) {
    const p = /^(\d\d):(\d\d)$/.exec(st.nudge.time) || [0, '05', '30'];
    const all = st.people.reduce((a, q) => a.concat(q.sessions), []);
    return (extra || []).concat(S.nudgeTimes(new Date(), +p[1], +p[2], NUDGE_DAYS, all).map((t) => Object.assign({ t }, NUDGE)));
  }
  async function nudgeSync(extra) {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (!sub) { st.nudge.on = false; save(); throw new Error('This phone is no longer subscribed. Turn the reminder on again.'); }
    const r = await nApi('/sync', { d: st.nudge.id, sub: sub.toJSON(), items: nudgeItems(extra) });
    st.nudge.last = Date.now(); save(); return r.scheduled;
  }
  async function nudgeOn() {
    if (!pushOk) throw new Error(isIos && !installed ? 'On iPhone, open Ritmo from its Home Screen icon first. Reminders do not work in a Safari tab.' : 'This browser does not support notifications.');
    if (!/^https:\/\/[\w.-]+(:\d+)?$/.test(nUrl()) && !/^http:\/\/localhost(:\d+)?$/.test(nUrl())) throw new Error('Paste the push service address first. It starts with https://');
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked for Ritmo. Allow them in the phone\u2019s Settings, then try again.');
    if (!st.nudge.id) st.nudge.id = crypto.randomUUID();
    const key = keyBytes((await nApi('/key?d=' + st.nudge.id)).key), reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && b64(new Uint8Array(sub.options.applicationServerKey || [])) !== b64(key)) { await sub.unsubscribe(); sub = null; }
    if (!sub) await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    st.nudge.on = true; save(); return nudgeSync();
  }
  async function nudgeOff() {
    try { await nApi('/clear', { d: st.nudge.id }); } catch (e) { /* service unreachable: still unsubscribe here */ }
    try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { /* nothing to undo */ }
    st.nudge.on = false; save();
  }
  function nudgeRefresh() { if (st.nudge.on && pushOk) nudgeSync().catch(() => {}); }
  function nudgeCard() {
    const N = st.nudge, hint = isIos && !installed ? 'On iPhone this needs Ritmo opened from its Home Screen icon.' : !pushOk ? 'This browser does not support notifications.' : '';
    return '<div class="card"><div class="row"><div class="lab">Morning reminder</div><span class="xs">' + (N.on ? 'On' : 'Off') + '</span></div>' +
      '<p class="sm">Optional. One lock screen alert each morning to take the two minute readiness reading on the computer. It skips a day once that morning\u2019s reading has synced to this phone.</p>' +
      '<label class="row">Time<input class="in" id="ntime" type="time" style="width:160px" value="' + esc(N.time) + '"></label>' +
      '<label class="sm" for="nurl">Push service address (the same one as in Daymoon, under Settings, Reminders)</label>' +
      '<input class="in" id="nurl" style="width:100%;text-align:left" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://daymoon-push.your-name.workers.dev" value="' + esc(N.url) + '">' +
      (hint ? '<p class="sm orange">' + hint + '</p>' : '') +
      '<div class="pills"><button class="pill" data-act="' + (N.on ? 'nudgeoff' : 'nudgeon') + '" aria-pressed="' + N.on + '">' + (N.on ? 'Turn off' : 'Turn on') + '</button>' + (N.on ? '<button class="pill" data-act="nudgetest">Send a test</button>' : '') + '</div>' +
      (ui.nudgeMsg ? '<p class="sm" role="status">' + esc(ui.nudgeMsg) + '</p>' : '') +
      '<p class="xs">The alert is scheduled ' + NUDGE_DAYS + ' days ahead and renews each time you open Ritmo, so it stops by itself if you stop opening the app. The push service receives only the alert text and its times, never your sessions. Delivery depends on Apple\u2019s notification service and can run a few minutes late.</p></div>';
  }
  function nudgeDo(act) {
    ui.nudgeMsg = 'Working\u2026'; render();
    const job = act === 'nudgeon' ? nudgeOn().then((n) => 'The reminder is on. ' + n + ' mornings scheduled.')
      : act === 'nudgeoff' ? nudgeOff().then(() => 'The reminder is off and this phone is unsubscribed.')
      : nudgeSync([{ t: Date.now() + 5000, title: 'Ritmo', body: 'Reminders are working.', tag: 'test' }]).then(() => 'Test sent. It should arrive within a minute. Lock the phone to see it on the lock screen.');
    job.then((m) => { ui.nudgeMsg = m; render(); }).catch((e) => { ui.nudgeMsg = e && e.message === 'Failed to fetch' ? 'Could not reach the push service. Check the address and your connection.' : (e && e.message) || 'Something went wrong.'; render(); });
  }

  const FILTERS = [['all', 'All'], ['maf', 'MAF'], ['x4', '4x4'], ['coh', 'Breathing'], ['morn', 'Morning']];
  function log() {
    const list = me().sessions.filter((s) => ui.filter === 'all' || s.type === ui.filter);
    let h = head('Log', me().sessions.length + ' sessions saved on this phone') + '<div class="pills">' + FILTERS.map((f) => '<button class="pill" data-filter="' + f[0] + '" aria-pressed="' + (ui.filter === f[0]) + '">' + f[1] + '</button>').join('') + '</div>';
    if (!list.length) return h + '<div class="card"><p class="sm">Nothing here yet.</p></div>';
    h += '<div class="card list">' + list.slice(0, 200).map((s) => {
      const hl = headline(s), open = ui.open === s.id;
      return '<button class="item" data-open="' + esc(s.id) + '" aria-expanded="' + open + '"><span><b>' + S.TYPES[s.type] + '</b><br><span class="xs">' + esc(when(s.date)) + (s.type !== 'morn' && s.dur != null ? ' · ' + fmtDur(s.dur) : '') + '</span></span>' +
        '<span class="r"><b>' + esc(hl[0]) + '</b><br><span class="xs">' + esc(hl[1]) + '</span></span></button>' +
        (open ? '<div class="more">' + details(s).map((d) => '<span>' + d[0] + '</span><b>' + esc(d[1]) + '</b>').join('') + healthRow(s) + '</div>' : '');
    }).join('') + '</div>';
    if (list.length > 200) h += '<p class="xs">Showing the newest 200. The CSV holds everything.</p>';
    return h + '<button class="ghost" data-act="csv">Export CSV (all ' + me().sessions.length + ' sessions)</button>';
  }

  function settings() {
    const z = S.zones(st.age, st.adj, st.max), sample = me().sessions.some((s) => s.sample);
    const adj = [[0, 'None (0)'], [-5, 'Getting back into it (minus 5)'], [-10, 'Recovering or on medication (minus 10)'], [5, 'Training 2+ years, no setbacks (plus 5)']];
    return head('Settings', 'Everything stays on this phone') +
      '<div class="card"><div class="lab">Person</div><label class="row">Showing<select class="in" id="who">' + st.people.map((p, i) => '<option value="' + i + '"' + (i === st.cur ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' +
      '<label class="row">Rename<input class="in" id="rename" style="width:160px" maxlength="40" value="' + esc(me().name) + '"></label><button class="ghost" data-act="addperson">Add another person</button></div>' +
      '<div class="card"><div class="lab">Zones</div><label class="row">Age<input class="in" id="age" type="number" inputmode="numeric" min="14" max="90" value="' + esc(st.age) + '"></label>' +
      '<label class="row">MAF adjustment<select class="in" id="adj">' + adj.map((a) => '<option value="' + a[0] + '"' + (+st.adj === a[0] ? ' selected' : '') + '>' + a[1] + '</option>').join('') + '</select></label>' +
      '<label class="row">Measured max heart rate<input class="in" id="max" type="number" inputmode="numeric" min="100" max="230" placeholder="optional" value="' + esc(st.max) + '"></label>' +
      '<div class="row sm"><span>MAF zone</span><b style="color:var(--text)">' + z.mafLow + ' to ' + z.mafTop + ' bpm</b></div><div class="row sm"><span>4x4 work zone</span><b style="color:var(--text)">' + z.workLow + ' to ' + z.workTop + ' bpm</b></div>' +
      '<p class="xs">MAF is 180 minus age plus the adjustment. The 4x4 zone is 85 to 95% of max heart rate' + (z.estimated ? ', estimated here as 208 minus 0.7 times age (' + z.max + '). That estimate can be off by 10 beats or more for one person, so enter a measured max if you have one' : ' (' + z.max + ', your entry)') + '. These numbers are shown for reference. The zones used during a session are set on the live session page.</p></div>' +
      '<div class="card"><div class="lab">Data</div><button class="ghost" data-act="import">Import a backup file</button>' +
      (sample ? '<button class="ghost warn" data-act="unsample">Remove sample data</button>' : (me().sessions.length ? '' : '<button class="ghost" data-act="sample">Load sample data</button>')) +
      (me().sessions.length && !sample ? '<button class="ghost warn" data-act="erase">Erase ' + esc(me().name) + '\u2019s sessions from this phone</button>' : '') +
      '<p class="xs">A backup file comes from Trends, Download backup on the live session page. Importing twice is safe: sessions already here are skipped.</p></div>' +
      syncCard() + healthCard() + nudgeCard() +
      '<div class="card"><div class="lab">About</div><p class="xs">Ritmo is a personal training log, not a medical device. Heart rate and HRV from a chest strap are good for spotting your own trends, not for diagnosing anything. Chest pain, fainting, or an irregular heartbeat are reasons to stop and see a doctor.</p></div>' +
      '<input type="file" id="file" accept="application/json,.json" hidden>';
  }

  function syncCard() {
    const y = st.sync, on = !!L.clean(y.code) && !!y.url;
    return '<div class="card"><div class="lab">Sync from the computer</div>' +
      '<p class="sm">' + (on ? 'On. New sessions are fetched each time you open Ritmo.' : 'Needs two things from the live session page (Trends, Phone sync): the sync code, 16 letters and numbers, and the service address.') + '</p>' +
      '<label class="row">Sync code<input class="in" id="code" style="width:215px;font-size:15px" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" value="' + esc(L.clean(y.code) ? L.pretty(L.clean(y.code)) : y.code) + '"></label>' +
      '<label class="row">Service address<input class="in" id="surl" style="width:215px;font-size:13px;text-align:left" inputmode="url" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="https://ritmo-sync\u2026workers.dev" value="' + esc(y.url) + '"></label>' +
      (on ? '<button class="ghost" data-act="sync"' + (ui.syncing ? ' disabled' : '') + '>' + (ui.syncing ? 'Syncing\u2026' : 'Sync now') + '</button>' : '') +
      (ui.syncMsg ? '<p class="sm" role="status" style="color:var(--text)">' + esc(ui.syncMsg) + '</p>' : '') +
      (on && y.last ? '<p class="xs">Last successful sync ' + esc(when(new Date(y.last).toISOString())) + '.</p>' : '') +
      '<p class="xs">Sessions are encrypted on the computer with this code before upload. The service stores only scrambled data and never sees the code. Sync goes one way, from the computer to this phone.</p></div>';
  }

  /* Where a synced profile lands: the person with the same name, else the only person here when the channel
     also holds just one profile name (two computers can each upload the same profile) (so "Me" on the computer can fill "Brad" on the phone), else a new person. */
  function landing(name, onlyOne) {
    const hit = st.people.find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (hit) return hit;
    if (onlyOne && st.people.length === 1) return st.people[0];
    const p = { name, sessions: [] }; st.people.push(p); return p;
  }
  async function syncNow(manual) {
    const y = st.sync; if (ui.syncing || !L.clean(y.code) || !y.url) return;
    ui.syncing = true; ui.syncMsg = ''; if (manual) render();
    try {
      const got = await L.pull(y.url, y.code, manual ? 0 : y.since); let added = 0;
      const backs = got.items.map((it) => S.fromBackup(it.payload));
      backs.forEach((b) => { const n = b.profile.trim().toLowerCase(); if (!y.names.includes(n)) y.names.push(n); });
      backs.forEach((b) => {
        const p = landing(b.profile, y.names.length === 1);
        p.sessions = p.sessions.filter((s) => !s.sample);
        const r = S.merge(p.sessions, b.sessions); p.sessions = r.sessions; added += r.added;
      });
      y.since = got.newest; y.last = Date.now(); save(); if (added) nudgeRefresh();
      ui.syncMsg = !got.found ? 'Connected, but nothing has been uploaded with this code yet. Tap Sync now on the live session page.' : added ? 'Added ' + added + ' new session' + (added === 1 ? '' : 's') + '.' : 'Up to date.';
      if (added && !manual) ui.msg = added + ' new session' + (added === 1 ? '' : 's') + ' synced from the computer.';
    } catch (e) { ui.syncMsg = e.message; }
    ui.syncing = false;
    if (manual || ui.msg) render();
  }

  const TABS = [['today', 'Today', today], ['trends', 'Trends', trends], ['log', 'Log', log], ['settings', 'Settings', settings]];
  function render() {
    const t = TABS.find((x) => x[0] === ui.tab);
    $('view').innerHTML = t[2]() + (ui.tab === 'settings' ? '' : '<input type="file" id="file" accept="application/json,.json" hidden>');
    $('tabs').innerHTML = '<div class="in">' + TABS.map((x) => '<button class="tab" data-tab="' + x[0] + '"' + (x[0] === ui.tab ? ' aria-current="page"' : '') + '>' + x[1] + '</button>').join('') + '</div>';
    ui.msg = '';
  }

  async function importFile(file) {
    try {
      const got = S.fromBackup(JSON.parse(await file.text()));
      me().sessions = me().sessions.filter((s) => !s.sample);
      const r = S.merge(me().sessions, got.sessions);
      me().sessions = r.sessions; save();
      ui.msg = 'Imported ' + r.added + ' new session' + (r.added === 1 ? '' : 's') + ' into ' + me().name + (got.sessions.length - r.added ? ' (' + (got.sessions.length - r.added) + ' were already here)' : '') + '. The file was saved under the name "' + got.profile + '".';
    } catch (e) { ui.msg = 'Could not import: ' + (e instanceof SyntaxError ? 'the file is not readable JSON.' : e.message); }
    render();
  }
  function exportCsv() {
    const name = 'ritmo-' + me().name.replace(/[^\w-]+/g, '_') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    const file = new File([S.toCsv(me().sessions)], name, { type: 'text/csv' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.tab) { ui.tab = d.tab; ui.open = null; window.scrollTo(0, 0); }
    else if (d.metric) ui.metric = d.metric;
    else if (d.filter) { ui.filter = d.filter; ui.open = null; }
    else if (d.open) ui.open = ui.open === d.open ? null : d.open;
    else if (d.act === 'import') { $('file').click(); return; }
    else if (d.act === 'csv') { exportCsv(); return; }
    else if (d.act === 'sync') { syncNow(true); return; }
    else if (d.htest) { location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(S.HEALTH[d.htest].shortcut) + '&input=text&text=' + (d.htest === 'coh' ? S.mindfulMinutes(1, new Date().getSeconds()) : 1); return; }
    else if (d.act === 'nudgeon' || d.act === 'nudgeoff' || d.act === 'nudgetest') { nudgeDo(d.act); return; }
    else if (d.act === 'health') { st.health.on = !st.health.on; save(); }
    else if (d.health) { const s = me().sessions.find((x) => x.id === d.health), h = s && S.healthSend(s); if (!h) return; st.sent[s.id] = Date.now(); save(); render(); location.href = s.type === 'coh' ? h.url.replace(/text=\d+$/, 'text=' + S.mindfulMinutes(h.value, new Date().getSeconds())) : h.url; return; }
    else if (d.act === 'sample') { me().sessions = S.sample(new Date()); save(); ui.tab = 'today'; }
    else if (d.act === 'unsample') { me().sessions = me().sessions.filter((s) => !s.sample); save(); }
    else if (d.act === 'erase') { if (!window.confirm('Erase all of ' + me().name + '\u2019s sessions from this phone? This cannot be undone here.')) return; me().sessions = []; save(); }
    else if (d.act === 'addperson') { st.people.push({ name: 'Person ' + (st.people.length + 1), sessions: [] }); st.cur = st.people.length - 1; save(); }
    else return;
    render();
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'file') { if (t.files[0]) importFile(t.files[0]); return; }
    if (t.id === 'who') st.cur = +t.value;
    else if (t.id === 'code') { st.sync.code = L.clean(t.value) || t.value.trim().slice(0, 40); st.sync.since = 0; st.sync.names = []; ui.syncMsg = t.value.trim() && !L.clean(t.value) ? 'That code is not valid yet. It should be 16 letters and numbers.' : ''; save(); render(); if (L.clean(t.value)) syncNow(true); return; }
    else if (t.id === 'surl') { const v = t.value.trim(); st.sync.url = /^https:\/\/[\w.-]+(:\d+)?\/?$/.test(v) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(v) ? v : ''; st.sync.since = 0; st.sync.names = []; ui.syncMsg = v && !st.sync.url ? 'The address must look like https://name.workers.dev' : ''; save(); render(); if (st.sync.url) syncNow(true); return; }
    else if (t.id === 'ntime') { if (/^\d\d:\d\d$/.test(t.value)) st.nudge.time = t.value; save(); render(); nudgeRefresh(); return; }
    else if (t.id === 'nurl') { st.nudge.url = t.value.trim(); save(); return; }
    else if (t.id === 'rename') me().name = t.value.trim().slice(0, 40) || me().name;
    else if (t.id === 'age') st.age = Math.min(90, Math.max(14, Math.round(+t.value) || 39));
    else if (t.id === 'adj') st.adj = +t.value;
    else if (t.id === 'max') st.max = +t.value >= 100 && +t.value <= 230 ? Math.round(+t.value) : '';
    else return;
    save(); render();
  });

  render();
  syncNow(false);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - st.sync.last > 60000) syncNow(false); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').then(() => { if (Date.now() - st.nudge.last > 6 * 3600000) nudgeRefresh(); }).catch(() => {});
})();
