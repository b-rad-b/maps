/* Daymoon log helpers: CSV export and import, and the unit conversion for Apple Health.
   Pure functions, shared by the app and tests/log.test.js.
   CSV is RFC 4180 style: comma separated, CRLF rows, fields quoted when they hold a comma, quote or line break.
   Vitamin D: 1 microgram = 40 IU (NIH Office of Dietary Supplements fact sheet). */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Log = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const COLS = ['type', 'person', 'start', 'end', 'minutes', 'iu', 'burn_fraction', 'sed', 'clothing', 'sunscreen', 'place', 'note'];
  const iuToMcg = (iu) => Math.round(iu / 40 * 10) / 10;
  // A leading =, +, - or @ would run as a formula in a spreadsheet, so text fields that start with one get a leading apostrophe.
  const safe = (s) => (/^[=+\-@\t\r]/.test(s) ? "'" + s : s);
  const cell = (v) => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const iso = (ms) => (ms ? new Date(ms).toISOString() : '');
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? String(Math.round(v * Math.pow(10, d)) / Math.pow(10, d)) : '');
  /* sessions: {start,end,pid,preset,sunscreen,minutes,iu,burn,sed,place}; supps: {t,pid,iu,note};
     names: pid -> person name; clothing: preset index -> name. Rows are sorted by start time. */
  function toCsv(sessions, supps, names, clothing) {
    const rows = sessions.map((s) => ({ t: s.start, r: ['sun', safe(names[s.pid] || ''), iso(s.start), iso(s.end), num(s.minutes, 1), num(s.iu, 0), num(s.burn, 3), num(s.sed, 2), clothing[s.preset] || '', s.sunscreen ? 'yes' : 'no', safe(s.place || ''), ''] }))
      .concat(supps.map((s) => ({ t: s.t, r: ['supplement', safe(names[s.pid] || ''), iso(s.t), '', '', num(s.iu, 0), '', '', '', '', '', safe(s.note || '')] })));
    rows.sort((a, b) => a.t - b.t);
    return [COLS].concat(rows.map((x) => x.r)).map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  function parseRows(text) {
    const rows = []; let row = [], cur = '', q = false; text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.length > 1 || row[0] !== '') rows.push(row);
    return rows;
  }
  /* Returns { sessions, supps, skipped } with person names instead of ids (the app maps names to people).
     Rows with a bad date, a bad amount or an unknown type are counted in skipped, never guessed. */
  function fromCsv(text, clothing) {
    const rows = parseRows(text), out = { sessions: [], supps: [], skipped: 0 };
    if (!rows.length) return out;
    const head = rows[0].map((h) => h.trim().toLowerCase()), ix = {}; COLS.forEach((c) => { ix[c] = head.indexOf(c); });
    if (ix.type < 0 || ix.start < 0 || ix.iu < 0) throw new Error('This file is not a Daymoon export.');
    const get = (r, c) => (ix[c] >= 0 && r[ix[c]] != null ? r[ix[c]].trim() : ''), text0 = (s) => s.replace(/^'(?=[=+\-@])/, '');
    for (const r of rows.slice(1)) {
      const type = get(r, 'type'), start = Date.parse(get(r, 'start')), iu = Number(get(r, 'iu'));
      if (!isFinite(start) || get(r, 'iu') === '' || !(iu >= 0 && iu <= 100000)) { out.skipped++; continue; }
      if (type === 'supplement') out.supps.push({ t: start, person: text0(get(r, 'person')), iu, note: text0(get(r, 'note')).slice(0, 40) });
      else if (type === 'sun') {
        const end = Date.parse(get(r, 'end')), minutes = Number(get(r, 'minutes')), preset = clothing.indexOf(get(r, 'clothing'));
        if (!isFinite(end) || end < start || !(minutes >= 0 && minutes <= 1440)) { out.skipped++; continue; }
        out.sessions.push({ start, end, person: text0(get(r, 'person')), preset: preset < 0 ? 1 : preset, sunscreen: get(r, 'sunscreen') === 'yes', minutes, iu, burn: Math.max(0, Number(get(r, 'burn_fraction')) || 0), sed: Math.max(0, Number(get(r, 'sed')) || 0), place: text0(get(r, 'place')).slice(0, 40) });
      } else out.skipped++;
    }
    return out;
  }
  return { COLS, iuToMcg, toCsv, fromCsv, parseRows };
});
