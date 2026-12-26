// Run: node tests/log.test.js   (from daymoon/). CSV round trip, awkward text, bad rows, and the IU to microgram conversion.
const L = require('../log.js'); let n = 0, fail = 0;
const ok = (label, cond) => { n++; if (!cond) { fail++; console.log('FAIL', label); } };
const clothing = ['Face and hands', 'Shorts and tee', 'Tank and shorts', 'Swimsuit'], names = { p1: 'Brad', p2: 'O"Neil, "Jr"' };
const sessions = [{ start: Date.UTC(2026, 11, 26, 19, 0), end: Date.UTC(2026, 11, 26, 19, 12, 30), pid: 'p1', preset: 3, sunscreen: false, minutes: 12.5, iu: 2163.4, burn: 0.4512, sed: 1.354, place: 'Vail, AZ' },
  { start: Date.UTC(2026, 11, 25, 18, 0), end: Date.UTC(2026, 11, 25, 18, 5), pid: 'p2', preset: 0, sunscreen: true, minutes: 5, iu: 0, burn: 0.01, sed: 0.3, place: 'Line\nbreak place' }];
const supps = [{ t: Date.UTC(2026, 11, 26, 14, 0), pid: 'p1', iu: 2000, note: '=SUM(A1) D3, softgel' }];
const csv = L.toCsv(sessions, supps, names, clothing), back = L.fromCsv(csv, clothing);
ok('header', csv.split('\r\n')[0] === L.COLS.join(','));
ok('sorted by time', csv.indexOf('2026-12-25') < csv.indexOf('2026-12-26T14'));
ok('formula text is neutralized', csv.indexOf("'=SUM(A1)") > 0);
ok('session count', back.sessions.length === 2 && back.supps.length === 1 && back.skipped === 0);
const s = back.sessions.find((x) => x.start === sessions[0].start);
ok('session fields', s.end === sessions[0].end && s.minutes === 12.5 && s.iu === 2163 && s.preset === 3 && s.sunscreen === false && Math.abs(s.burn - 0.451) < 1e-9 && s.place === 'Vail, AZ' && s.person === 'Brad');
const s2 = back.sessions.find((x) => x.start === sessions[1].start);
ok('quotes, commas and line breaks survive', s2.person === 'O"Neil, "Jr"' && s2.place === 'Line\nbreak place' && s2.sunscreen === true && s2.preset === 0);
ok('supplement round trip', back.supps[0].iu === 2000 && back.supps[0].note === '=SUM(A1) D3, softgel' && back.supps[0].t === supps[0].t);
ok('second export is identical', L.toCsv(back.sessions.map((x) => Object.assign({ pid: x.person === 'Brad' ? 'p1' : 'p2' }, x)), back.supps.map((x) => Object.assign({ pid: 'p1' }, x)), names, clothing) === csv);
const bad = L.fromCsv('type,person,start,end,minutes,iu\r\nsun,Brad,not a date,,5,100\r\nsupplement,Brad,2026-12-26T14:00:00Z,,,-5\r\nsupplement,Brad,2026-12-26T14:00:00Z,,,\r\nwalk,Brad,2026-12-26T14:00:00Z,,,10\r\nsun,Brad,2026-12-26T14:00:00Z,2026-12-26T13:00:00Z,5,10\r\nsupplement,Brad,2026-12-26T15:00:00Z,,,1000\r\n', clothing);
ok('bad rows are skipped, not guessed', bad.skipped === 5 && bad.supps.length === 1 && bad.sessions.length === 0);
let threw = false; try { L.fromCsv('a,b\r\n1,2\r\n', clothing); } catch (e) { threw = true; } ok('foreign file is refused', threw);
ok('empty file', L.fromCsv('', clothing).sessions.length === 0);
ok('BOM and LF line ends', L.fromCsv('\uFEFFtype,person,start,end,minutes,iu,note\nsupplement,Brad,2026-12-26T15:00:00Z,,,400,x\n', clothing).supps[0].iu === 400);
// 1 mcg = 40 IU: 600 IU = 15 mcg and 800 IU = 20 mcg are the US adult allowances in both units (NIH ODS).
ok('600 IU = 15 mcg', L.iuToMcg(600) === 15); ok('800 IU = 20 mcg', L.iuToMcg(800) === 20); ok('1000 IU = 25 mcg', L.iuToMcg(1000) === 25); ok('rounds to 0.1', L.iuToMcg(2163) === 54.1);
console.log((n - fail) + ' of ' + n + ' checks passed'); process.exit(fail ? 1 : 0);
