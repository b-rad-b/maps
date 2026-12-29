/* Where the Sun Shines. Pensador Solutions LLC, December 2026.
   The monthly grids are painted onto a canvas in the browser and draped on a
   MapLibre globe, so there is no tile server and no API key. */
(async function () {
  'use strict';
  const NLAT = 180, NLON = 360, N = NLAT * NLON;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON = MONTHS.map(m => m.slice(0, 3));
  const MDAYS = [31, 28.24, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];   // mean month lengths, 2001 to 2025
  const CIVIDIS = ['#00224e', '#083370', '#35456c', '#4f576c', '#666970', '#7d7c78', '#948e77', '#aea371', '#c8b866', '#e5cf52', '#fee838'];
  const VIRIDIS = ['#440154', '#482475', '#414487', '#355f8d', '#2a788e', '#21918c', '#22a884', '#44bf70', '#7ad151', '#bddf26', '#fde725'];
  const PLASMA = ['#0d0887', '#41049d', '#6a00a8', '#8f0da4', '#b12a90', '#cc4778', '#e16462', '#f2844b', '#fca636', '#fcce25', '#f0f921'];
  const BG = [11, 18, 32];
  const here = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Math.round(n).toLocaleString('en-US');

  const METRICS = {
    sunny: { label: 'Sunny days', unit: 'sunny days', ramp: CIVIDIS, what: '<b>Sunny days</b> are clear days plus partly cloudy days: any day when cloud covered 70% of the daytime sky or less.' },
    clear: { label: 'Clear days', unit: 'clear days', ramp: CIVIDIS, what: '<b>Clear days</b> are the blue-sky days: cloud covered 30% of the daytime sky or less.' },
    cloudy: { label: 'Cloudy days', unit: 'cloudy days', ramp: CIVIDIS, reverse: true, what: '<b>Cloudy days</b> are the gray ones: cloud covered more than 70% of the daytime sky.' },
    vitd: { label: 'Vitamin D days', unit: 'vitamin D days', ramp: PLASMA, what: '<b>Vitamin D days</b> are days when the midday UV index reaches 3 or more, clouds included, which is strong enough for skin to make vitamin D. Sun potential, not a personal dose.' },
    cold: { label: 'Coldest day', unit: 'coldest day', ramp: VIRIDIS, date: true, lo: -30, hi: 90, what: 'The <b>coldest day</b> is the date when the typical daily low bottoms out, from 30 years of daily temperatures (1991 to 2020). Color shows how long after the shortest day it comes. Dry inland places bottom out early; coasts and oceans lag by weeks.' },
    hot: { label: 'Hottest day', unit: 'hottest day', ramp: VIRIDIS, date: true, lo: -90, hi: 90, what: 'The <b>hottest day</b> is the date when the typical daily high peaks, from 30 years of daily temperatures (1991 to 2020). Color shows how long before or after the longest day it comes. Monsoon regions like southern Arizona and India peak early, before the rains.' },
    solar: { label: 'Solar energy', unit: 'kWh/m² a day', ramp: CIVIDIS, energy: true, what: '<b>Solar energy</b> is the average sunlight reaching flat ground each day, also called peak sun hours. It is the starting point for sizing solar panels.' }
  };
  const SEASONS = [
    { id: 'year', label: 'All year', months: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], phrase: 'a year' },
    { id: 'djf', label: 'Dec to Feb', months: [11, 0, 1], phrase: 'from December to February' },
    { id: 'mam', label: 'Mar to May', months: [2, 3, 4], phrase: 'from March to May' },
    { id: 'jja', label: 'Jun to Aug', months: [5, 6, 7], phrase: 'from June to August' },
    { id: 'son', label: 'Sep to Nov', months: [8, 9, 10], phrase: 'from September to November' }
  ];
  const state = { metric: 'sunny', period: 'year', min: 0, smooth: true, sel: null, playing: null };

  // ---------- data ----------
  async function gunzip(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ' ' + r.status);
    if (!('DecompressionStream' in window)) throw new Error('This browser is too old to unpack the data. Please update it.');
    return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
  let raw, tempRaw, cities, geo;
  try {
    [raw, tempRaw, cities, geo] = await Promise.all([
      gunzip('data/sun.bin.gz'), gunzip('data/temp.bin.gz'),
      fetch('data/cities.json').then(r => r.json()),
      Promise.all(['ocean', 'borders', 'states', 'lakes', 'coast'].map(n => fetch('data/' + n + '.geojson').then(r => r.json())))
    ]);
  } catch (e) { $('loading').textContent = 'Could not load the data: ' + e.message; return; }
  const layer = k => raw.subarray(k * N, (k + 1) * N);
  const D = {
    clear: i => layer(i), sunny: i => layer(12 + i), daylit: i => layer(24 + i), psh: i => layer(36 + i),
    vitd: i => layer(48 + i), uvpk: i => layer(60 + i), sdS: layer(72), sdC: layer(73),
    era: new Int8Array(raw.buffer, raw.byteOffset + 74 * N, N), land: layer(75)
  };
  // temperature layers (Int16, little-endian): dates are day indexes, 0 = January 1; temperatures are tenths of a degree C
  const T16 = new Int16Array(tempRaw.buffer, tempRaw.byteOffset, tempRaw.byteLength / 2), tl = k => T16.subarray(k * N, (k + 1) * N);
  const T = { cold: tl(0), hot: tl(1), coldT: tl(2), hotT: tl(3), rngLow: tl(4), rngHigh: tl(5), coldA: tl(6), coldB: tl(7), hotA: tl(8), hotB: tl(9), hi: m => tl(10 + m), lo: m => tl(22 + m) };
  const MSTART = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const dateText = (d, long) => { d = ((Math.round(d) % 365) + 365) % 365; let m = 11; while (MSTART[m] > d) m--; return (long ? MONTHS[m] : MON[m]) + ' ' + (d - MSTART[m] + 1); };
  const degF = t => Math.round(t / 10 * 9 / 5 + 32), tempText = t => degF(t) + '°F (' + Math.round(t / 10) + '°C)';
  // days after the solstice that starts the season: Dec 21 (index 354) or Jun 21 (171), swapped south of the equator
  const solstice = (metric, c) => ((metric === 'cold') === (c >= N / 2)) ? 354 : 171;
  const lagOf = (metric, c) => ((T[metric][c] - solstice(metric, c) + 547) % 365) - 182;
  const flatYear = (metric, c) => (metric === 'cold' ? T.rngLow[c] : T.rngHigh[c]) < 30;      // under 3 C of seasonal swing
  const cellOf = (lat, lon) => {
    const i = Math.min(NLAT - 1, Math.max(0, Math.floor(lat + 90)));
    const j = ((Math.floor(lon + 180) % NLON) + NLON) % NLON;
    return i * NLON + j;
  };
  const isMonth = () => /^m\d/.test(state.period);
  const periodMonths = () => isMonth() ? [+state.period.slice(1)] : SEASONS.find(s => s.id === state.period).months;
  const periodDays = (ms = periodMonths()) => ms.reduce((a, m) => a + MDAYS[m], 0);
  const periodPhrase = () => isMonth() ? 'in ' + MONTHS[+state.period.slice(1)] : SEASONS.find(s => s.id === state.period).phrase;

  // value of one cell for a metric over a set of months
  function cellValue(metric, c, ms) {
    let v = 0;
    if (METRICS[metric].date) return lagOf(metric, c);
    if (metric === 'solar') { let w = 0; for (const m of ms) { v += D.psh(m)[c] / 20 * MDAYS[m]; w += MDAYS[m]; } return v / w; }
    for (const m of ms) {
      if (metric === 'sunny') v += D.sunny(m)[c];
      else if (metric === 'clear') v += D.clear(m)[c];
      else if (metric === 'cloudy') v += Math.max(0, D.daylit(m)[c] - D.sunny(m)[c]);
      else v += D.vitd(m)[c];
    }
    return v / 8;
  }
  const domainMax = () => METRICS[state.metric].date ? METRICS[state.metric].hi : METRICS[state.metric].energy ? 8 : periodDays();
  const domainMin = () => METRICS[state.metric].date ? METRICS[state.metric].lo : 0;
  let field = new Float32Array(N); const flat = new Uint8Array(N);
  function computeField() {
    const ms = periodMonths(), m = METRICS[state.metric];
    for (let c = 0; c < N; c++) {
      const v = cellValue(state.metric, c, ms);
      field[c] = m.date ? Math.max(m.lo, Math.min(m.hi, v)) : v;       // clamp dates so smoothing does not blend across a wrap
      flat[c] = m.date && flatYear(state.metric, c) ? 1 : 0;
    }
  }

  // ---------- colour ----------
  const hex = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
  function lut(stops) {
    const s = stops.map(hex), out = new Uint8Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const t = i / 255 * (s.length - 1), a = Math.min(s.length - 2, Math.floor(t)), f = t - a;
      for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.round(s[a][k] + (s[a + 1][k] - s[a][k]) * f);
    }
    return out;
  }
  const LUTS = new Map([[CIVIDIS, lut(CIVIDIS)], [PLASMA, lut(PLASMA)], [VIRIDIS, lut(VIRIDIS)]]);

  // ---------- canvas (Web Mercator rows, 4 px per degree) ----------
  const W = 1440, H = 1440, MAXLAT = 85.0511287798;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  const img = ctx.createImageData(W, H);
  const rowI = new Int16Array(H), rowF = new Float32Array(H), colJ = new Int16Array(W), colF = new Float32Array(W);
  for (let y = 0; y < H; y++) {
    const my = Math.PI * (1 - 2 * (y + 0.5) / H);
    const lat = Math.atan(Math.sinh(my)) * 180 / Math.PI, fi = Math.min(NLAT - 1, Math.max(0, lat + 90 - 0.5));
    rowI[y] = Math.min(NLAT - 2, Math.floor(fi)); rowF[y] = fi - rowI[y];
  }
  for (let x = 0; x < W; x++) {
    const fj = (x + 0.5) / W * NLON - 0.5, j = Math.floor(fj);
    colJ[x] = (j + NLON) % NLON; colF[x] = fj - j;
  }
  function paint() {
    const m = METRICS[state.metric], L = LUTS.get(m.ramp), dmax = domainMax(), dmin = domainMin(), minV = m.date ? -1e9 : state.min / 100 * dmax, px = img.data;
    for (let y = 0, p = 0; y < H; y++) {
      const i0 = rowI[y] * NLON, i1 = i0 + NLON, fy = state.smooth ? rowF[y] : (rowF[y] < 0.5 ? 0 : 1);
      for (let x = 0; x < W; x++, p += 4) {
        const j0 = colJ[x], j1 = (j0 + 1) % NLON, fx = state.smooth ? colF[x] : (colF[x] < 0.5 ? 0 : 1);
        const v = (field[i0 + j0] * (1 - fx) + field[i0 + j1] * fx) * (1 - fy) + (field[i1 + j0] * (1 - fx) + field[i1 + j1] * fx) * fy;
        let t = (v - dmin) / (dmax - dmin); if (m.reverse) t = 1 - t;
        const q = (t <= 0 ? 0 : t >= 1 ? 255 : (t * 255) | 0) * 3;
        if (v + 1e-6 < minV || flat[(rowF[y] < 0.5 ? i0 : i1) + (colF[x] < 0.5 ? j0 : j1)]) { px[p] = (L[q] + BG[0] * 5) / 6; px[p + 1] = (L[q + 1] + BG[1] * 5) / 6; px[p + 2] = (L[q + 2] + BG[2] * 5) / 6; }
        else { px[p] = L[q]; px[p + 1] = L[q + 1]; px[p + 2] = L[q + 2]; }
        px[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // cells poleward of 85 degrees, which the Mercator canvas cannot hold, drawn as polygons (globe view)
  function capData() {
    const m = METRICS[state.metric], L = LUTS.get(m.ramp), dmax = domainMax(), dmin = domainMin(), minV = m.date ? -1e9 : state.min / 100 * dmax, f = [];
    for (const i of [0, 1, 2, 3, 4, 175, 176, 177, 178, 179]) for (let j = 0; j < NLON; j++) {
      const v = field[i * NLON + j]; let t = (v - dmin) / (dmax - dmin); if (m.reverse) t = 1 - t;
      const q = (t <= 0 ? 0 : t >= 1 ? 255 : (t * 255) | 0) * 3, dim = v + 1e-6 < minV || flat[i * NLON + j];
      const rgb = [0, 1, 2].map(k => dim ? Math.round((L[q + k] + BG[k] * 5) / 6) : L[q + k]);
      const s = i - 90, w = j - 180;
      f.push({ type: 'Feature', properties: { c: 'rgb(' + rgb.join(',') + ')' }, geometry: { type: 'Polygon', coordinates: [[[w, s], [w + 1, s], [w + 1, s + 1], [w, s + 1], [w, s]]] } });
    }
    return { type: 'FeatureCollection', features: f };
  }

  // ---------- map ----------
  const cityFC = { type: 'FeatureCollection', features: cities.map((c, k) => ({ type: 'Feature', id: k, geometry: { type: 'Point', coordinates: [c[4], c[3]] }, properties: { name: c[0], pop: c[5] } })) };
  const empty = { type: 'FeatureCollection', features: [] };
  const map = new maplibregl.Map({
    container: 'map', center: [-98, 34], zoom: innerWidth < 760 ? 0.9 : 1.75, minZoom: 0.5, maxZoom: 6.5, attributionControl: false,
    dragRotate: true, renderWorldCopies: true, canvasContextAttributes: { preserveDrawingBuffer: true },
    style: {
      version: 8, glyphs: here + 'fonts/{fontstack}/{range}.pbf',
      sources: {
        sun: { type: 'canvas', canvas, animate: false, coordinates: [[-180, MAXLAT], [180, MAXLAT], [180, -MAXLAT], [-180, -MAXLAT]] },
        ocean: { type: 'geojson', data: geo[0] }, borders: { type: 'geojson', data: geo[1] }, states: { type: 'geojson', data: geo[2] }, lakes: { type: 'geojson', data: geo[3] }, coast: { type: 'geojson', data: geo[4] }, caps: { type: 'geojson', data: empty },
        cities: { type: 'geojson', data: cityFC }, hover: { type: 'geojson', data: empty }, sel: { type: 'geojson', data: empty }
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0b1220' } },
        { id: 'sun', type: 'raster', source: 'sun', paint: { 'raster-resampling': 'linear', 'raster-fade-duration': 0 } },
        { id: 'caps', type: 'fill', source: 'caps', paint: { 'fill-color': ['get', 'c'], 'fill-antialias': false } },
        { id: 'ocean', type: 'fill', source: 'ocean', paint: { 'fill-color': '#0b1220', 'fill-opacity': 0.55, 'fill-antialias': false } },
        { id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': '#0b1220', 'fill-opacity': 0.5 } },
        { id: 'coast', type: 'line', source: 'coast', paint: { 'line-color': '#f1efe6', 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 5, 1.1] } },
        { id: 'states', type: 'line', source: 'states', minzoom: 2.6, paint: { 'line-color': '#f1efe6', 'line-opacity': 0.3, 'line-width': 0.6, 'line-dasharray': [3, 2] } },
        { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': '#f1efe6', 'line-opacity': 0.55, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 5, 1] } },
        { id: 'hover', type: 'line', source: 'hover', paint: { 'line-color': '#ffffff', 'line-width': 1.2, 'line-opacity': 0.9 } },
        { id: 'sel-halo', type: 'line', source: 'sel', paint: { 'line-color': '#0b1220', 'line-width': 5 } },
        { id: 'sel', type: 'line', source: 'sel', paint: { 'line-color': '#ffffff', 'line-width': 2.4 } },
        { id: 'city-dot', type: 'circle', source: 'cities', filter: ['>=', ['get', 'pop'], ['step', ['zoom'], 8e6, 1.5, 4e6, 2.5, 1.5e6, 3.5, 5e5, 4.5, 15e4, 5.5, 2e4]],
          paint: { 'circle-radius': 2.4, 'circle-color': '#ffffff', 'circle-stroke-color': '#0b1220', 'circle-stroke-width': 1 } },
        { id: 'city-label', type: 'symbol', source: 'cities', filter: ['>=', ['get', 'pop'], ['step', ['zoom'], 8e6, 1.5, 4e6, 2.5, 1.5e6, 3.5, 5e5, 4.5, 15e4, 5.5, 2e4]],
          layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Medium'], 'text-size': ['interpolate', ['linear'], ['zoom'], 1, 11, 6, 13.5], 'text-offset': [0, 0.65], 'text-anchor': 'top', 'symbol-sort-key': ['-', ['get', 'pop']], 'text-padding': 4, 'text-max-width': 8 },
          paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(8,12,22,.9)', 'text-halo-width': 1.6 } }
      ]
    }
  });
  window.sunMap = map;
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'imperial', maxWidth: 130 }), 'bottom-left');
  await new Promise(r => map.on('load', r));
  map.setProjection({ type: 'globe' });
  if (innerWidth >= 760) map.setPadding({ left: 360, top: 0, right: 0, bottom: 0 });

  function pushCanvas() {
    const s = map.getSource('sun');
    map.getSource('caps').setData(capData());
    s.play(); map.triggerRepaint();
    map.once('render', () => s.pause());
  }

  // ---------- UI ----------
  function cellRing(c) {
    const i = Math.floor(c / NLON), j = c % NLON, s = i - 90, w = j - 180, ring = [];
    for (let k = 0; k <= 4; k++) ring.push([w + k / 4, s]);
    for (let k = 0; k <= 4; k++) ring.push([w + 1, s + k / 4]);
    for (let k = 0; k <= 4; k++) ring.push([w + 1 - k / 4, s + 1]);
    for (let k = 0; k <= 4; k++) ring.push([w, s + 1 - k / 4]);
    return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} };
  }
  const valText = (v, metric = state.metric) => METRICS[metric].energy ? v.toFixed(1) : fmt(v);

  function legend() {
    const m = METRICS[state.metric], dmax = domainMax(), stops = m.reverse ? [...m.ramp].reverse() : m.ramp;
    $('ramp').style.background = 'linear-gradient(90deg,' + stops.join(',') + ')';
    for (const id of ['whenHead', 'seasons', 'months', 'playRow', 'minRow']) $(id).style.display = m.date ? 'none' : '';
    $('ticks2').style.display = $('legNote').style.display = m.date ? '' : 'none';
    if (m.date) {
      const north = state.metric === 'cold' ? 354 : 171, south = 525 - north, row = (s, tag) => { const t = ['<span>' + tag + '</span>']; for (let k = 0; k <= 4; k++) t.push('<span>' + dateText(s + m.lo + (m.hi - m.lo) * k / 4) + '</span>'); return t.join(''); };
      $('legTitle').textContent = state.metric === 'cold' ? 'Typical coldest day of the year' : 'Typical hottest day of the year';
      $('ticks').innerHTML = row(north, 'North'); $('ticks2').innerHTML = row(south, 'South');
      $('legNote').textContent = 'North and south of the equator the seasons are six months apart, so each color stands for two dates. Dimmed places have less than 5°F between their ' + (state.metric === 'cold' ? 'coldest and warmest typical lows' : 'hottest and coolest typical highs') + ', so no real ' + (state.metric === 'cold' ? 'cold' : 'hot') + ' season.';
      $('what').innerHTML = m.what; $('rankHead').textContent = (state.metric === 'cold' ? 'Coldest' : 'Hottest') + ' day comes ' + ($('order').value === 'least' ? 'earliest' : 'latest');
      return;
    }
    $('legTitle').textContent = m.energy ? 'Solar energy, kWh per m² a day, ' + periodPhrase().replace(/^a year$/, 'yearly average')
      : m.label + ' ' + periodPhrase() + (state.period === 'year' ? '' : ' (out of ' + Math.round(dmax) + ')');
    const n = 4, t = [];
    for (let k = 0; k <= n; k++) { const v = dmax * k / n; t.push('<span>' + (m.energy ? v.toFixed(0) : Math.round(v)) + '</span>'); }
    $('ticks').innerHTML = t.join('');
    $('what').innerHTML = m.what;
    const mv = state.min / 100 * dmax;
    $('minOut').textContent = state.min === 0 ? 'any' : (m.energy ? mv.toFixed(1) + ' kWh' : Math.round(mv) + ' days');
    $('rankHead').textContent = ({ sunny: 'Sunniest cities', clear: 'Clearest cities', cloudy: 'Cloudiest cities', vitd: 'Most vitamin D days', solar: 'Most solar energy' })[state.metric];
  }

  function ranking() {
    const scope = $('scope').value, minpop = +$('minpop').value, least = $('order').value === 'least', ms = periodMonths();
    const b = scope === 'view' ? map.getBounds() : null, rows = [], isDate = !!METRICS[state.metric].date;
    for (let k = 0; k < cities.length; k++) {
      const c = cities[k];
      if (c[5] < minpop) break;                       // list is sorted by population
      if (scope === 'us' && c[6] !== 'US') continue;
      if (b && !b.contains([c[4], c[3]])) continue;
      const cell = cellOf(c[3], c[4]);
      if (isDate && flatYear(state.metric, cell)) continue;
      rows.push([cellValue(state.metric, cell, ms), k]);
    }
    rows.sort((a, z) => (least ? a[0] - z[0] : z[0] - a[0]) || a[1] - z[1]);
    $('top').innerHTML = rows.slice(0, 10).map(([v, k]) => {
      const c = cities[k], place = c[6] === 'US' ? c[2] : c[1];
      return '<li tabindex="0" data-k="' + k + '"><span class="nm">' + esc(c[0]) + ' <small>' + esc(place) + '</small></span><span class="v">' + (isDate ? dateText(T[state.metric][cellOf(c[3], c[4])]) : valText(v)) + '</span></li>';
    }).join('') || '<li style="cursor:default"><span class="nm"><small>No cities of that size here.</small></span></li>';
  }

  // land-area-weighted percentile of a value, for the current metric and period
  let pctCache = { key: '', vals: null, cum: null };
  function landPercentile(v, metric, ms) {
    const key = metric + ms.join();
    if (pctCache.key !== key) {
      const idx = [];
      for (let c = 0; c < N; c++) if (D.land[c] > 25) idx.push(c);
      const vals = Float32Array.from(idx, c => cellValue(metric, c, ms)), w = Float32Array.from(idx, c => Math.cos((Math.floor(c / NLON) - 89.5) * Math.PI / 180) * D.land[c]);
      const o = Array.from(vals.keys()).sort((a, b) => vals[a] - vals[b]), cum = new Float32Array(o.length); let s = 0;
      const sv = new Float32Array(o.length);
      o.forEach((k, r) => { s += w[k]; cum[r] = s; sv[r] = vals[k]; });
      pctCache = { key, vals: sv, cum };
    }
    const find = strict => { let lo = 0, hi = pctCache.vals.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (strict ? pctCache.vals[mid] < v - 0.26 : pctCache.vals[mid] <= v + 0.26) lo = mid + 1; else hi = mid; } return (lo ? pctCache.cum[lo - 1] : 0) / pctCache.cum[pctCache.cum.length - 1] * 100; };
    const below = find(true), atOrBelow = find(false);
    return atOrBelow - below > 25 ? null : (below + atOrBelow) / 2;      // null when too many places tie (0 or every day)
  }

  function nearestCity(lat, lon, maxMi) {
    let best = null, bd = maxMi; const cl = Math.cos(lat * Math.PI / 180);
    for (const c of cities) {
      const dy = (c[3] - lat) * 69.05; if (Math.abs(dy) > bd) continue;
      let dl = Math.abs(c[4] - lon); if (dl > 180) dl = 360 - dl;
      const d = Math.hypot(dy, dl * 69.17 * cl);
      if (d < bd) { bd = d; best = c; }
    }
    return best && { c: best, mi: bd };
  }
  const cityLabel = c => c[0] + (c[6] === 'US' ? ', ' + c[2] : ', ' + c[1]);
  const coordText = (lat, lon) => Math.abs(lat).toFixed(1) + '° ' + (lat >= 0 ? 'N' : 'S') + ', ' + Math.abs(lon).toFixed(1) + '° ' + (lon >= 0 ? 'E' : 'W');

  function monthRuns(flags) {            // consecutive true months, wrapping the year end
    const n = flags.filter(Boolean).length;
    if (n === 0) return { n, text: '' }; if (n === 12) return { n, text: 'all year' };
    let start = 0; while (!(flags[start] && !flags[(start + 11) % 12])) start++;
    const runs = []; let k = 0;
    while (k < 12) {
      const a = (start + k) % 12; if (!flags[a]) { k++; continue; }
      let len = 0; while (len < 12 && flags[(a + len) % 12]) len++;
      runs.push(len === 1 ? MONTHS[a] : MONTHS[a] + ' to ' + MONTHS[(a + len - 1) % 12]); k += len;
    }
    return { n, text: runs.join(' and ') };
  }

  function showCard() {
    const s = state.sel; if (!s) { $('card').classList.remove('on'); return; }
    const c = cellOf(s.lat, s.lon), all = SEASONS[0].months, ms = periodMonths();
    const mClear = all.map(m => D.clear(m)[c] / 8), mSunny = all.map(m => D.sunny(m)[c] / 8), mDay = all.map(m => D.daylit(m)[c] / 8);
    const mVit = all.map(m => D.vitd(m)[c] / 8), mUv = all.map(m => D.uvpk(m)[c] / 12);
    const sum = a => a.reduce((x, y) => x + y, 0);
    const clear = sum(mClear), sunny = sum(mSunny), daylit = sum(mDay), partly = sunny - clear, cloudy = Math.max(0, daylit - sunny), vit = sum(mVit), solar = cellValue('solar', c, all);
    const near = s.city ? { c: s.city, mi: 0 } : nearestCity(s.lat, s.lon, 45);
    const title = s.city ? cityLabel(s.city) : near ? 'Near ' + cityLabel(near.c) : (D.land[c] > 25 ? 'Remote land' : 'Open water');
    const lat0 = Math.floor(c / NLON) - 90, lon0 = c % NLON - 180, ew = 69.17 * Math.cos((lat0 + 0.5) * Math.PI / 180);
    const v = cellValue(state.metric, c, ms), m = METRICS[state.metric];
    const pct = m.date ? null : landPercentile(v, state.metric, ms);
    const pctTxt = D.land[c] > 25 && pct !== null ? (pct >= 50 ? 'More than ' + Math.min(99, Math.round(pct)) + '% of the world\'s land' : Math.min(99, Math.round(100 - pct)) + '% of the world\'s land gets more') : '';
    const sunShare = all.map((k) => mSunny[k] / MDAYS[k]); const best = sunShare.indexOf(Math.max(...sunShare)), worst = sunShare.indexOf(Math.min(...sunShare));
    const winter = monthRuns(all.map(k => mVit[k] < 0.25 * MDAYS[k]));
    const polar = daylit < 364;

    // chart 1: stacked sky days by month
    const CW = 338, BH = 78, bw = CW / 12; let g = '';
    all.forEach(k => {
      const x = k * bw + 2, w = bw - 4, sc = BH / 31;
      const hc = mClear[k] * sc, hp = (mSunny[k] - mClear[k]) * sc, hg = Math.max(0, mDay[k] - mSunny[k]) * sc, on = ms.includes(k) && ms.length < 12;
      g += '<rect x="' + x.toFixed(1) + '" y="' + (BH - hc + 14).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hc.toFixed(1) + '" fill="#fee838"/>' +
        '<rect x="' + x.toFixed(1) + '" y="' + (BH - hc - hp + 14).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hp.toFixed(1) + '" fill="#a59a72"/>' +
        '<rect x="' + x.toFixed(1) + '" y="' + (BH - hc - hp - hg + 14).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hg.toFixed(1) + '" fill="#46557c"/>' +
        '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (BH - hc - hp + 10).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="900" fill="#f1efe6" paint-order="stroke" stroke="#101828" stroke-width="2.5">' + Math.round(mSunny[k]) + '</text>' +
        '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (BH + 27) + '" text-anchor="middle" font-size="10.5" fill="' + (on ? '#ffc83d' : '#a9b0bf') + '" font-weight="' + (on ? 900 : 400) + '">' + MON[k][0] + '</text>';
    });
    const chart1 = '<svg viewBox="0 0 ' + CW + ' ' + (BH + 32) + '" width="100%" role="img" aria-label="Sunny days by month: ' + all.map(k => MON[k] + ' ' + Math.round(mSunny[k])).join(', ') + '">' + g + '</svg>';
    // chart 2: midday UV index by month, with the vitamin D line at 3
    const UH = 52, umax = Math.max(12, ...mUv), us = UH / umax; let u = '';
    all.forEach(k => {
      const x = k * bw + 2, w = bw - 4, h = Math.max(1, mUv[k] * us), ok = mVit[k] >= 0.25 * MDAYS[k];
      u += '<rect x="' + x.toFixed(1) + '" y="' + (UH - h + 12).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + (ok ? '#fca636' : '#6a4fa3') + '"/>' +
        '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (UH - h + 9).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="900" fill="#f1efe6">' + (mUv[k] < 9.95 ? mUv[k].toFixed(mUv[k] < 3 ? 1 : 0) : Math.round(mUv[k])) + '</text>' +
        '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (UH + 25) + '" text-anchor="middle" font-size="10.5" fill="#a9b0bf">' + MON[k][0] + '</text>';
    });
    const y3 = (UH - 3 * us + 12).toFixed(1);
    u += '<line x1="0" x2="' + CW + '" y1="' + y3 + '" y2="' + y3 + '" stroke="#f1efe6" stroke-width="1" stroke-dasharray="4 3"/>';
    const chart2 = '<svg viewBox="0 0 ' + CW + ' ' + (UH + 30) + '" width="100%" role="img" aria-label="Typical midday UV index by month: ' + all.map(k => MON[k] + ' ' + mUv[k].toFixed(1)).join(', ') + '">' + u + '</svg>';

    // chart 3: typical high and low by month, with the coldest and hottest dates marked
    const his = all.map(k => T.hi(k)[c] / 10), los = all.map(k => T.lo(k)[c] / 10), tmn = Math.min(...los, T.coldT[c] / 10), tmx = Math.max(...his, T.hotT[c] / 10), TH = 62, ty = t => 22 + TH - (t - tmn) / Math.max(1, tmx - tmn) * TH;
    const xOfDay = d => (d + 0.5) / 365 * CW; let tc = '';
    all.forEach(k => { const x = k * bw + 6, w = bw - 12; tc += '<rect x="' + x.toFixed(1) + '" y="' + ty(his[k]).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(2, ty(los[k]) - ty(his[k])).toFixed(1) + '" rx="3" fill="#8f9bb8"/>' +
      '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (TH + 58) + '" text-anchor="middle" font-size="10.5" fill="#a9b0bf">' + MON[k][0] + '</text>'; });
    const flatC = flatYear('cold', c), flatH = flatYear('hot', c);
    if (!flatH) tc += '<circle cx="' + xOfDay(T.hot[c]).toFixed(1) + '" cy="' + ty(T.hotT[c] / 10).toFixed(1) + '" r="5" fill="#ffb000" stroke="#101828" stroke-width="1.5"/><text x="' + Math.min(CW - 30, Math.max(30, xOfDay(T.hot[c]))).toFixed(1) + '" y="' + (ty(T.hotT[c] / 10) - 8).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="900" fill="#ffb000" paint-order="stroke" stroke="#101828" stroke-width="3">' + dateText(T.hot[c]) + ' · ' + degF(T.hotT[c]) + '°</text>';
    if (!flatC) tc += '<circle cx="' + xOfDay(T.cold[c]).toFixed(1) + '" cy="' + ty(T.coldT[c] / 10).toFixed(1) + '" r="5" fill="#7fd0ff" stroke="#101828" stroke-width="1.5"/><text x="' + Math.min(CW - 30, Math.max(30, xOfDay(T.cold[c]))).toFixed(1) + '" y="' + (ty(T.coldT[c] / 10) + 17).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="900" fill="#7fd0ff" paint-order="stroke" stroke="#101828" stroke-width="3">' + dateText(T.cold[c]) + ' · ' + degF(T.coldT[c]) + '°</text>';
    const chart3 = '<svg viewBox="0 0 ' + CW + ' ' + (TH + 62) + '" width="100%" role="img" aria-label="Typical high and low by month in degrees Fahrenheit: ' + all.map(k => MON[k] + ' ' + Math.round(his[k] * 9 / 5 + 32) + ' and ' + Math.round(los[k] * 9 / 5 + 32)).join(', ') + '">' + tc + '</svg>';
    const span = (a, b) => dateText(a, true) + ' to ' + dateText(b, true);
    const coldTxt = flatC ? 'No real cold season: the typical low changes less than 5°F through the year.' : 'Coldest day: <b>' + dateText(T.cold[c], true) + '</b>, typical low ' + tempText(T.coldT[c]) + '. Lows stay within 1°F of that from ' + span(T.coldA[c], T.coldB[c]) + '.';
    const hotTxt = flatH ? 'No real hot season: the typical high changes less than 5°F through the year.' : 'Hottest day: <b>' + dateText(T.hot[c], true) + '</b>, typical high ' + tempText(T.hotT[c]) + '. Highs stay within 1°F of that from ' + span(T.hotA[c], T.hotB[c]) + '.';
    const head = m.date || (state.metric === 'sunny' && state.period === 'year') ? '' :
      '<li><b>' + valText(v) + '</b> ' + m.unit + (m.energy ? ', ' : ' ') + periodPhrase() + '</li>';
    const vitTxt = winter.n === 0 ? 'No vitamin D winter: midday UV is strong enough in every month.'
      : winter.n === 12 ? 'Vitamin D winter lasts all year: midday UV rarely reaches 3.'
        : 'Vitamin D winter: <b>' + winter.text + '</b> (' + winter.n + (winter.n === 1 ? ' month' : ' months') + ' of weak midday UV).';
    const sunBlock =
      '<div class="big"><b>' + fmt(sunny) + '</b><span>sunny days a year<br><span style="color:var(--muted)">' + (pctTxt && state.metric === 'sunny' && state.period === 'year' ? esc(pctTxt[0].toLowerCase() + pctTxt.slice(1)) : fmt(clear) + ' clear + ' + fmt(partly) + ' partly cloudy') + '</span></span></div>' +
      '<div class="split" role="img" aria-label="' + fmt(clear) + ' clear, ' + fmt(partly) + ' partly cloudy, ' + fmt(cloudy) + ' cloudy days a year"><span style="width:' + (clear / daylit * 100).toFixed(1) + '%;background:#fee838"></span><span style="width:' + (partly / daylit * 100).toFixed(1) + '%;background:#a59a72"></span><span style="flex:1;background:#46557c"></span></div>' +
      '<div class="key"><span><i style="background:#fee838"></i>Clear ' + fmt(clear) + '</span><span><i style="background:#a59a72"></i>Partly cloudy ' + fmt(partly) + '</span><span><i style="background:#46557c"></i>Cloudy ' + fmt(cloudy) + '</span></div>' +
      '<div class="chart-t">Sky by month (number = sunny days)</div>' + chart1 +
      '<ul class="facts">' + head +
      (pctTxt && !(state.metric === 'sunny' && state.period === 'year') ? '<li>' + esc(pctTxt) + '.</li>' : '') +
      '<li>Sunniest month: <b>' + MONTHS[best] + '</b> (' + Math.round(mSunny[best]) + ' of ' + Math.round(MDAYS[best]) + ' days). Grayest: <b>' + MONTHS[worst] + '</b> (' + Math.round(mSunny[worst]) + ').</li>' +
      '<li>A typical year lands within <b>±' + Math.round(D.sdS[c] / 4) + '</b> sunny days of the average.</li>' +
      '<li>Solar energy: <b>' + solar.toFixed(1) + '</b> kWh per m² a day (peak sun hours).</li>' +
      (polar ? '<li>' + fmt(365.24 - daylit) + ' days a year have no daylight here and are not counted.</li>' : '') +
      (near && D.land[c] < 128 ? '<li class="warn">This cell is ' + Math.round(100 - D.land[c] / 2.55) + '% water. Sea cloud and fog can pull the number away from what the town itself sees.</li>' : '') +
      (Math.abs(D.era[c]) > 20 ? '<li class="warn">Treat this one as rough: the early and late parts of the satellite record differ by ' + Math.abs(D.era[c]) + ' sunny days here.</li>' : '') +
      '</ul>' +
      '<div class="chart-t">Vitamin D: typical midday UV index</div>' + chart2 +
      '<ul class="facts"><li><b>' + fmt(vit) + '</b> vitamin D days a year (midday UV index 3 or more, the dashed line).</li><li>' + vitTxt + '</li></ul>' +
      '<p class="small">Sun potential, not a personal dose or medical advice.</p>';
    const tempBlock =
      '<div class="chart-t">Temperature: typical high and low by month (°F)</div>' + chart3 +
      '<ul class="facts"><li>' + coldTxt + '</li><li>' + hotTxt + '</li></ul>' +
      (near && D.land[c] < 128 ? '<p class="small" style="color:#ffb7a0">This cell is ' + Math.round(100 - D.land[c] / 2.55) + '% water, and the sea cools and warms late, so these dates run later than the town itself.</p>' : '') +
      '<p class="small">Temperatures are averages for the whole cell from a weather model record, so a valley town runs warmer and a mountain town cooler.</p>';
    const dateBig = !m.date ? '' : flatYear(state.metric, c) ? '<div class="big"><span>No real ' + (state.metric === 'cold' ? 'cold' : 'hot') + ' season here</span></div>'
      : '<div class="big"><b style="font-size:34px;color:' + (state.metric === 'cold' ? '#7fd0ff' : '#ffb000') + '">' + dateText(T[state.metric][c], true) + '</b><span>typical ' + (state.metric === 'cold' ? 'coldest' : 'hottest') + ' day<br><span style="color:var(--muted)">' + (state.metric === 'cold' ? 'low ' + tempText(T.coldT[c]) : 'high ' + tempText(T.hotT[c])) + '</span></span></div>';
    $('cardBody').innerHTML =
      '<h3>' + esc(title) + '</h3><div class="where">' + coordText(s.lat, s.lon) + ' · average for the ' + Math.round(69.05) + ' × ' + Math.round(ew) + ' mile cell outlined on the map</div>' +
      (m.date ? dateBig + tempBlock + '<h2 style="margin-top:14px">Sun here</h2>' + sunBlock : sunBlock + tempBlock);
    $('card').classList.add('on');
  }

  function select(lat, lon, city, fly) {
    state.sel = { lat, lon, city: city || null };
    map.getSource('sel').setData(cellRing(cellOf(lat, lon)));
    showCard(); writeHash();
    if (fly) map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), 3.6), duration: 1600, essential: true });
  }
  function clearSel() { state.sel = null; map.getSource('sel').setData(empty); showCard(); writeHash(); }

  function writeHash() {
    const s = state.sel, h = '#' + state.metric + '/' + state.period + (s ? '/' + s.lat.toFixed(2) + '/' + s.lon.toFixed(2) : '');
    history.replaceState(null, '', h);
  }
  function readHash() {
    const p = location.hash.slice(1).split('/');
    if (METRICS[p[0]]) state.metric = p[0];
    if (p[1] && (SEASONS.some(s => s.id === p[1]) || /^m([0-9]|1[01])$/.test(p[1]))) state.period = p[1];
    const lat = parseFloat(p[2]), lon = parseFloat(p[3]);
    return (isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) ? { lat, lon } : null;
  }

  function buttons() {
    document.querySelectorAll('#metrics button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === state.metric));
    document.querySelectorAll('#seasons button,#months button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === state.period));
  }
  function update(repaintOnly) {
    if (!repaintOnly) computeField();
    paint(); pushCanvas(); legend(); buttons(); ranking(); showCard(); writeHash();
  }

  $('metrics').innerHTML = Object.entries(METRICS).map(([k, m]) => '<button data-k="' + k + '" aria-pressed="false">' + m.label + '</button>').join('');
  $('seasons').innerHTML = SEASONS.map(s => '<button data-k="' + s.id + '" aria-pressed="false">' + s.label + '</button>').join('');
  $('months').innerHTML = MONTHS.map((m, k) => '<button data-k="m' + k + '" aria-pressed="false" title="' + m + '" aria-label="' + m + '">' + m[0] + '</button>').join('');
  $('metrics').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state.metric = b.dataset.k; state.min = 0; $('minv').value = 0; update(); });
  const pickPeriod = e => { const b = e.target.closest('button'); if (!b) return; stopPlay(); state.period = b.dataset.k; update(); };
  $('seasons').addEventListener('click', pickPeriod); $('months').addEventListener('click', pickPeriod);
  $('minv').addEventListener('input', e => { state.min = +e.target.value; paint(); pushCanvas(); legend(); });
  $('smooth').addEventListener('change', e => { state.smooth = e.target.checked; paint(); pushCanvas(); });
  $('dimOcean').addEventListener('change', e => { map.setPaintProperty('ocean', 'fill-opacity', e.target.checked ? 0.55 : 0); map.setPaintProperty('lakes', 'fill-opacity', e.target.checked ? 0.5 : 0); });
  $('showCities').addEventListener('change', e => { for (const l of ['city-dot', 'city-label']) map.setLayoutProperty(l, 'visibility', e.target.checked ? 'visible' : 'none'); });
  for (const id of ['scope', 'minpop', 'order']) $(id).addEventListener('change', () => { legend(); ranking(); });
  map.on('moveend', () => { if ($('scope').value === 'view') ranking(); });
  const pickCity = e => { const li = e.target.closest('li[data-k]'); if (!li) return; const c = cities[+li.dataset.k]; select(c[3], c[4], c, true); };
  $('top').addEventListener('click', pickCity);
  $('top').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickCity(e); } });
  function stopPlay() { if (state.playing) { clearInterval(state.playing); state.playing = null; $('play').textContent = '▶ Play the year'; $('play').setAttribute('aria-pressed', 'false'); } }
  $('play').addEventListener('click', () => {
    if (state.playing) return stopPlay();
    const step = () => { const k = isMonth() ? (+state.period.slice(1) + 1) % 12 : 0; state.period = 'm' + k; update(); };
    step(); state.playing = setInterval(step, 1300); $('play').textContent = '❚❚ Pause'; $('play').setAttribute('aria-pressed', 'true');
  });
  $('hide').addEventListener('click', () => { const min = $('panel').classList.toggle('min'); $('hide').textContent = min ? 'Show' : 'Hide'; $('hide').setAttribute('aria-expanded', String(!min)); });
  $('cardX').addEventListener('click', clearSel);
  $('aboutBtn').addEventListener('click', () => $('about').showModal());
  $('aboutX').addEventListener('click', () => $('about').close());
  $('about').addEventListener('click', e => { if (e.target === $('about')) $('about').close(); });
  const setView = g => { map.setProjection({ type: g ? 'globe' : 'mercator' }); $('vGlobe').setAttribute('aria-pressed', String(g)); $('vFlat').setAttribute('aria-pressed', String(!g)); };
  $('vGlobe').addEventListener('click', () => setView(true)); $('vFlat').addEventListener('click', () => setView(false));
  $('north').addEventListener('click', () => map.easeTo({ bearing: 0, pitch: 0 }));
  map.on('rotate', () => { $('narrow').style.transform = 'rotate(' + (-map.getBearing()) + 'deg)'; });

  const tip = $('tip');
  map.on('mousemove', e => {
    const { lat, lng } = e.lngLat; if (!isFinite(lat) || Math.abs(lat) > 90) return;
    const lon = ((lng + 540) % 360) - 180, c = cellOf(lat, lon), v = field[c], near = nearestCity(lat, lon, 40);
    map.getSource('hover').setData(cellRing(c));
    const md = METRICS[state.metric].date;
    tip.innerHTML = (md ? (flat[c] ? 'No real ' + (state.metric === 'cold' ? 'cold' : 'hot') + ' season' : '<b>' + dateText(T[state.metric][c]) + '</b> ' + esc(METRICS[state.metric].unit) + ', typical ' + (state.metric === 'cold' ? 'low ' + degF(T.coldT[c]) : 'high ' + degF(T.hotT[c])) + '°F')
      : '<b>' + valText(v) + '</b> ' + esc(METRICS[state.metric].unit) + (METRICS[state.metric].energy ? '' : ' ' + periodPhrase())) + '<br><small>' + (near ? 'near ' + esc(cityLabel(near.c)) : coordText(lat, lon)) + '</small>';
    tip.style.display = 'block';
    const x = Math.min(e.point.x + 14, innerWidth - tip.offsetWidth - 8), y = Math.max(8, e.point.y - tip.offsetHeight - 10);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
    map.getCanvas().style.cursor = 'crosshair';
  });
  map.on('mouseout', () => { tip.style.display = 'none'; map.getSource('hover').setData(empty); });
  map.on('click', e => {
    const { lat, lng } = e.lngLat; if (!isFinite(lat)) return;
    const hit = map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers: ['city-dot', 'city-label'] })[0];
    if (hit) { const c = cities[hit.id]; return select(c[3], c[4], c, false); }
    select(lat, ((lng + 540) % 360) - 180, null, false);
  });

  if (window.SUN_VALIDATION) { $('validation').innerHTML = window.SUN_VALIDATION.html; $('srcNoaa').innerHTML = window.SUN_VALIDATION.source; }
  const start = readHash();
  if (innerWidth < 760) { $('panel').classList.add('min'); $('hide').textContent = 'Show'; $('hide').setAttribute('aria-expanded', 'false'); }
  update();
  if (start) { select(start.lat, start.lon, null, false); map.jumpTo({ center: [start.lon, start.lat], zoom: 3.2 }); }
  map.once('idle', () => $('loading').classList.add('done'));
})();
