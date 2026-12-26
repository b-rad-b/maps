/* Run: node ritmo/tests/store.test.js */
const assert = require('assert');
const S = require('../store.js');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok  ' + name); };
const iso = (y, m, d, h = 6) => new Date(y, m - 1, d, h).toISOString();

ok('zones for age 39 match hand arithmetic', () => {
  const z = S.zones(39, -5, null);
  assert.deepStrictEqual([z.mafLow, z.mafTop, z.max, z.workLow, z.workTop, z.estimated], [126, 136, 181, 154, 172, true]); // 180-39-5; 208-27.3; 153.85; 171.95
  const o = S.zones(39, 0, 190);
  assert.deepStrictEqual([o.mafTop, o.max, o.workLow, o.workTop, o.estimated], [141, 190, 162, 181, false]); // 161.5 and 180.5 round up
});

ok('week starts Monday 00:00 local', () => {
  assert.strictEqual(S.weekStart(new Date(2026, 11, 25, 21, 40)), new Date(2026, 11, 21).getTime()); // Fri Dec 25 -> Mon Dec 21
  assert.strictEqual(S.weekStart(new Date(2026, 11, 27, 9)), new Date(2026, 11, 21).getTime());      // Sunday stays in that week
  assert.strictEqual(S.weekStart(new Date(2026, 11, 28, 0, 0)), new Date(2026, 11, 28).getTime());
});

ok('weekly minutes: hard minutes count double, other weeks excluded', () => {
  const ss = [
    S.normalize('maf', { date: iso(2026, 12, 22), dur: 1800 }), S.normalize('maf', { date: iso(2026, 12, 24), dur: 1800 }),
    S.normalize('x4', { date: iso(2026, 12, 23), dur: 1680, inS: 840 }), S.normalize('maf', { date: iso(2026, 12, 20), dur: 1800 }),
    S.normalize('coh', { date: iso(2026, 12, 22, 20), dur: 600 })];
  const w = S.weekMinutes(ss, new Date(2026, 11, 25, 21));
  assert.deepStrictEqual([w.easy, w.hard, w.credit, w.goal], [60, 14, 88, 150]);
});

ok('baseline needs 5 readings and matches an independent calculation', () => {
  const vals = [40, 44, 48, 52, 56];
  const morns = vals.map((v, i) => S.normalize('morn', { date: iso(2026, 12, 10 + i, 4), rmssd: v, hr: 55 }));
  assert.strictEqual(S.baseline(morns.slice(0, 4), iso(2026, 12, 20)).m, undefined);
  const b = S.baseline(morns, iso(2026, 12, 20));
  const ln = vals.map(Math.log), m = ln.reduce((a, c) => a + c) / 5, sd = Math.sqrt(ln.reduce((a, c) => a + (c - m) ** 2, 0) / 5);
  assert.ok(Math.abs(b.m - m) < 1e-12 && Math.abs(b.sd - sd) < 1e-12);
  assert.ok(Math.abs(b.lo - 42.32) < 0.01 && Math.abs(b.hi - 53.68) < 0.01, b.lo + ' ' + b.hi); // checked with Python statistics.pstdev: geometric mean 47.66, ln SD 0.1189
  assert.strictEqual(S.baseline(morns, iso(2027, 1, 20)).n, 0); // older than 30 days
});

ok('verdict bands: low under -1 SD, high over +1.5 SD, noisy flagged', () => {
  const b = { n: 10, m: Math.log(50), sd: 0.1, hr: 55 };
  assert.strictEqual(S.verdict({ rmssd: 50, avgHr: 55 }, b).k, 'ok');
  assert.strictEqual(S.verdict({ rmssd: 44, avgHr: 61 }, b).k, 'low');   // ln(44/50) = -0.128
  assert.ok(/up 6 bpm/.test(S.verdict({ rmssd: 44, avgHr: 61 }, b).text));
  assert.strictEqual(S.verdict({ rmssd: 46, avgHr: 55 }, b).k, 'ok');    // -0.083
  assert.strictEqual(S.verdict({ rmssd: 59, avgHr: 55 }, b).k, 'high');  // +0.166
  assert.strictEqual(S.verdict({ rmssd: 57, avgHr: 55 }, b).k, 'ok');    // +0.131
  assert.strictEqual(S.verdict({ rmssd: 50, noisy: true }, b).k, 'noisy');
  assert.strictEqual(S.verdict({ rmssd: 50 }, { n: 2 }).k, 'base');
});

ok('backup import maps every session type and rejects other files', () => {
  const keys = {};
  keys[S.KEYS.coh] = JSON.stringify([{ date: iso(2026, 12, 22, 20), dur: 600, rate: 6, avgCoh: 2.1, hiPct: 0.6, avgHr: 61.4, tone: 'Off' }]);
  keys[S.KEYS.maf] = JSON.stringify([{ date: iso(2026, 12, 22), dur: 1800, top: 136, low: 126, avg: 131.2, inPct: 0.9, overS: 40, speed: '2.4', incl: '15' }, { date: 'nonsense' }]);
  keys[S.KEYS.x4] = JSON.stringify([{ date: iso(2026, 12, 23), dur: 1680, rounds: 4, planned: 4, max: 181, peak: 167, inS: 800, hrr: 28.5, speed: '', incl: '' }]);
  keys[S.KEYS.morn] = JSON.stringify([{ date: iso(2026, 12, 23, 4), rmssd: 51.2, hr: 54, drops: 9, beats: 100, v: 'noisy' }, { date: iso(2026, 12, 24, 4), rmssd: 0 }]);
  const r = S.fromBackup({ app: 'heart-coherence-trainer', version: 3, profile: 'Brad', keys });
  assert.strictEqual(r.profile, 'Brad');
  assert.deepStrictEqual(r.sessions.map((s) => s.type), ['x4', 'morn', 'coh', 'maf']); // newest first
  const maf = r.sessions[3], x4 = r.sessions[0];
  assert.deepStrictEqual([maf.speed, maf.incl, maf.avgHr, x4.speed, x4.hrr, r.sessions[1].noisy], [2.4, 15, 131.2, null, 28.5, true]);
  assert.throws(() => S.fromBackup({ app: 'something-else', keys: {} }));
  assert.throws(() => S.fromBackup(null));
  const again = S.merge(r.sessions, r.sessions);
  assert.deepStrictEqual([again.added, again.sessions.length], [0, 4]);
});

ok('MAF trend keeps only the most common incline', () => {
  const mk = (d, speed, incl) => S.normalize('maf', { date: iso(2026, 12, d), dur: 1800, speed, incl });
  const t = S.trend([mk(1, '2.1', '15'), mk(3, '3.0', '5'), mk(5, '2.3', '15'), mk(7, '', '15')], 'maf');
  assert.deepStrictEqual([t.incl, t.pts.map((p) => p.y)], [15, [2.1, 2.3]]);
  assert.deepStrictEqual(S.trend([], 'maf').pts, []);
});

ok('CSV has a header, one row per session, and quotes safely', () => {
  const csv = S.toCsv([S.normalize('maf', { date: iso(2026, 12, 22), dur: 1800, avg: 131.24, inPct: 0.9, speed: '2.4', incl: '15' })]);
  const lines = csv.trim().split('\r\n');
  assert.strictEqual(lines.length, 2);
  assert.strictEqual(lines[0].split(',').length, S.COLS.length);
  assert.strictEqual(lines[1], 'MAF walk,2026-12-22 06:00,30,131.2,2.4,15,90,,,,,,,');
});

ok('sample data covers all four types and is marked as sample', () => {
  const s = S.sample(new Date(2026, 11, 25, 21));
  assert.deepStrictEqual([...new Set(s.map((x) => x.type))].sort(), ['coh', 'maf', 'morn', 'x4']);
  assert.ok(s.every((x) => x.sample) && new Set(s.map((x) => x.id)).size === s.length);
  assert.ok(S.readiness(s, new Date(2026, 11, 25, 21)).today);
});
ok('Apple Health hand-off: one number per session, never HRV, nothing for sample or unusable data', () => {
  const maf = S.healthSend(S.normalize('maf', { date: iso(2026, 12, 22), dur: 1790 }));
  assert.deepStrictEqual([maf.shortcut, maf.value, maf.url], ['Ritmo Walk', 30, 'shortcuts://run-shortcut?name=Ritmo%20Walk&input=text&text=30']);
  assert.deepStrictEqual([S.healthSend(S.normalize('x4', { date: iso(2026, 12, 22), dur: 1680 })).shortcut, S.healthSend(S.normalize('coh', { date: iso(2026, 12, 22), dur: 600 })).value], ['Ritmo Intervals', 10]);
  const m = S.healthSend(S.normalize('morn', { date: iso(2026, 12, 22, 4), rmssd: 51.7, hr: 54.4 }));
  assert.deepStrictEqual([m.shortcut, m.value, m.unit], ['Ritmo Resting HR', 54, 'bpm']); // heart rate, not the 51.7 ms HRV
  assert.strictEqual(S.healthSend(S.normalize('morn', { date: iso(2026, 12, 22, 4), rmssd: 50, hr: 54, v: 'noisy' })), null);
  assert.strictEqual(S.healthSend(S.normalize('morn', { date: iso(2026, 12, 22, 4), rmssd: 50 })), null);
  assert.strictEqual(S.healthSend(S.normalize('morn', { date: iso(2026, 12, 22, 4), rmssd: 50, hr: 180 })), null);
  assert.strictEqual(S.healthSend(S.normalize('maf', { date: iso(2026, 12, 22), dur: 20 })), null);
  assert.strictEqual(S.healthSend(S.sample(new Date(2026, 11, 25))[0]), null);
});
ok('Mindful Minutes: stored length stays within 30 seconds of the session', () => {
  // Health stores start = (tap time - sent minutes) with seconds dropped, end = tap time.
  for (const mins of [1, 10, 20]) for (let sec = 0; sec < 60; sec++) {
    const stored = S.mindfulMinutes(mins, sec) * 60 + sec;
    assert.ok(Math.abs(stored - mins * 60) <= 30, mins + ' min at :' + sec + ' stored ' + stored + ' s');
  }
  assert.strictEqual(S.mindfulMinutes(1, 58), 0); // the real case: tapped at 10:46:58, a 1 minute test stored as 118 s before this rule
  assert.strictEqual(S.mindfulMinutes(10, 29), 10);
});
ok('morning reminder: daily local times, today skipped when late or already done', () => {
  const at = (h, m) => new Date(2026, 11, 26, h, m), t = (d, h, m) => new Date(2026, 11, d, h, m).getTime();
  const early = S.nudgeTimes(at(4, 0), 5, 30, 14, []);
  assert.strictEqual(early.length, 14); assert.strictEqual(early[0], t(26, 5, 30)); assert.strictEqual(early[13], new Date(2027, 0, 8, 5, 30).getTime());
  const late = S.nudgeTimes(at(6, 0), 5, 30, 14, []);
  assert.strictEqual(late.length, 13); assert.strictEqual(late[0], t(27, 5, 30));
  const done = S.nudgeTimes(at(4, 0), 5, 30, 14, [{ type: 'morn', date: at(3, 50).toISOString() }]);
  assert.strictEqual(done[0], t(27, 5, 30));
  assert.strictEqual(S.nudgeTimes(at(4, 0), 5, 30, 14, [{ type: 'morn', sample: true, date: at(3, 50).toISOString() }, { type: 'maf', date: at(3, 0).toISOString() }])[0], t(26, 5, 30));
  // Across the US spring-forward (Mar 14, 2027 in a US zone) the alert keeps its clock time.
  S.nudgeTimes(new Date(2027, 2, 12, 12, 0), 5, 30, 5, []).forEach((x) => { const d = new Date(x); assert.strictEqual(d.getHours() * 60 + d.getMinutes(), 330); });
});
console.log(n + ' tests passed');
