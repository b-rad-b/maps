/* Daymoon dose model: vitamin D estimate and burn guard. Pure functions, used by the app and tests.
   This is an estimate built from published rules of thumb. It is not a measurement and not medical advice.

   IU = 16,000 x (erythemal dose / MED) x skin fraction x age factor x low-sun factor

   - Holick's rule: 1/4 MED on 1/4 of the body ~ 1,000 IU oral D3, so 1 MED on the whole body ~ 16,000 IU
     (Dowdy, Sayre, Holick 2010 note sunlight may be ~1.32x more effective; not applied, so this leans low).
   - UV index 1 = 25 mW/m2 erythemal = 0.9 SED per hour (1 SED = 100 J/m2).
   - MED by Fitzpatrick type: indicative midpoints of published ranges. People vary a lot within a type.
   - Age: MacLaughlin and Holick 1985 found a more than twofold drop in capacity from ages 8-18 to 77-82.
     Modeled as 1.0 up to age 20, falling in a straight line to 0.5 at 80 and flat after.
   - Low sun: the UV index is weighted for sunburn, and vitamin D needs shorter UVB that fades faster as the
     sun drops (McKenzie et al. 2009; Webb, Kline, Holick 1988 found no synthesis in Boston's winter sun).
     Modeled as 0 at a sun height of 25 degrees or less, rising in a straight line to 1 at 50 degrees.
     This taper is Daymoon's own approximation and has not been fitted to spectral data.
   - Sunscreen on: no vitamin D is counted, and the burn dose is counted at 25% (real-world use protects
     less than the label). Both choices err on the careful side. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Dose = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MED_SED = [2, 3, 4, 5, 8, 11]; // Fitzpatrick I..VI
  const DEFAULT_TYPE = 2;              // used until a profile sets a skin type, so the burn guard errs early
  const TYPES = [['I', 'Always burns, never tans', 'Very fair skin, often freckles, red or blond hair'], ['II', 'Burns easily, tans a little', 'Fair skin, light eyes'],
    ['III', 'Sometimes burns, tans slowly', 'Light to medium skin'], ['IV', 'Rarely burns, tans well', 'Olive or light brown skin'],
    ['V', 'Very rarely burns, tans deeply', 'Brown skin'], ['VI', 'Never burns', 'Deeply pigmented dark brown skin']];
  const PRESETS = [{ name: 'Long sleeves, pants', frac: 0.10 }, { name: 'Shorts and tee', frac: 0.30 }, { name: 'Tank and shorts', frac: 0.40 }, { name: 'Swimsuit', frac: 0.80 }];
  const WARN = 0.5, STOP = 0.75;       // share of one MED
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const med = (type) => MED_SED[(type || DEFAULT_TYPE) - 1];
  const sedPerHour = (uvi) => Math.max(0, uvi) * 0.9;
  const ageFactor = (age) => (age == null || isNaN(age) ? 1 : clamp(1 - (age - 20) / 120, 0.5, 1));
  const lowSun = (altDeg) => clamp((altDeg - 25) / 25, 0, 1);
  // IU per minute right now
  function iuPerMin(uvi, altDeg, p) {
    if (p.sunscreen) return 0;
    return 16000 * (sedPerHour(uvi) / 60 / med(p.type)) * p.frac * ageFactor(p.age) * lowSun(altDeg);
  }
  // Share of one MED received per minute (burn guard)
  const burnPerMin = (uvi, p) => sedPerHour(uvi) / 60 / med(p.type) * (p.sunscreen ? 0.25 : 1);
  /* Integrate a session minute by minute. uvAt(t) and altAt(t) give the UV index and sun height at a Date.
     startBurn is the share of MED already received today. Vitamin D credit stops at the STOP line. */
  function integrate(start, end, uvAt, altAt, p, startBurn) {
    let iu = 0, burn = startBurn || 0, sed = 0;
    const step = 60000, n = Math.max(0, Math.ceil((end - start) / step));
    for (let i = 0; i < n; i++) {
      const t0 = start.getTime() + i * step, mins = Math.min(step, end - t0) / step, t = new Date(t0 + mins * step / 2);
      const uvi = uvAt(t), b = burnPerMin(uvi, p) * mins;
      if (burn < STOP) iu += iuPerMin(uvi, altAt(t), p) * mins;
      burn += b; sed += sedPerHour(uvi) / 60 * mins;
    }
    return { iu, burn, sed, minutes: (end - start) / step };
  }
  const minutesTo = (uvi, p, burn, line) => { const r = burnPerMin(uvi, p); return r > 0 ? Math.max(0, (line - burn) / r) : Infinity; };
  return { MED_SED, DEFAULT_TYPE, TYPES, PRESETS, WARN, STOP, med, sedPerHour, ageFactor, lowSun, iuPerMin, burnPerMin, integrate, minutesTo };
});
