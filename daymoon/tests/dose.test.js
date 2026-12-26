// Run: node tests/dose.test.js
const D = require('../dose.js'); let fail = 0, n = 0;
const ok = (name, cond, detail) => { n++; if (!cond) { fail++; console.log('FAIL', name, detail === undefined ? '' : detail); } };
const about = (a, b, tol) => Math.abs(a - b) <= tol;
// Holick's rule: 1/4 MED on 1/4 of the body = 1,000 IU (age 20, high sun), for every skin type
for (let type = 1; type <= 6; type++) {
  const p = { type, frac: 0.25, age: 20 }, uvi = 8, mins = 0.25 * D.med(type) / (D.sedPerHour(uvi) / 60);
  const r = D.integrate(new Date(0), new Date(mins * 60000), () => uvi, () => 70, p, 0);
  ok('Holick rule type ' + type, about(r.iu, 1000, 12) && about(r.burn, 0.25, 0.005), r);
}
// Second source: McKenzie, Liley, Bjorn 2009 abstract: summer noon at mid-latitudes, about 1 minute of
// full-body exposure for an optimal vitamin D dose (1,000 IU), skin damage after about 15 minutes.
{
  const p = { type: 2, frac: 1, age: 20 }, uvi = 10;
  ok('McKenzie ~1 min full body for ~1,000 IU', about(1000 / D.iuPerMin(uvi, 65, p), 1.25, 0.5), 1000 / D.iuPerMin(uvi, 65, p));
  ok('McKenzie ~15 min to skin damage (1 MED)', about(1 / D.burnPerMin(uvi, p), 20, 6), 1 / D.burnPerMin(uvi, p));
}
ok('UVI 1 = 0.9 SED per hour', about(D.sedPerHour(1), 0.9, 1e-9));
ok('age factor', D.ageFactor(10) === 1 && about(D.ageFactor(50), 0.75, 1e-9) && D.ageFactor(80) === 0.5 && D.ageFactor(95) === 0.5 && D.ageFactor(undefined) === 1);
ok('low sun factor', D.lowSun(20) === 0 && D.lowSun(25) === 0 && about(D.lowSun(37.5), 0.5, 1e-9) && D.lowSun(50) === 1 && D.lowSun(80) === 1);
ok('unset skin type uses type II', D.med(null) === 3 && D.med(undefined) === 3);
ok('sunscreen: no IU, quarter burn', D.iuPerMin(8, 60, { type: 3, frac: 0.3, sunscreen: true }) === 0 && about(D.burnPerMin(8, { type: 3, sunscreen: true }), D.burnPerMin(8, { type: 3 }) / 4, 1e-12));
// Credit stops at the stop line; burn keeps counting
{
  const p = { type: 2, frac: 0.3, age: 30 }, r = D.integrate(new Date(0), new Date(120 * 60000), () => 8, () => 60, p, 0);
  const atStop = D.integrate(new Date(0), new Date(Math.ceil(D.minutesTo(8, p, 0, D.STOP)) * 60000), () => 8, () => 60, p, 0);
  ok('credit stops at stop line', about(r.iu, atStop.iu, 1) && r.burn > 1, [r, atStop]);
  ok('earlier exposure today carries over', D.integrate(new Date(0), new Date(600000), () => 8, () => 60, p, 0.8).iu === 0);
}
ok('partial minutes', about(D.integrate(new Date(0), new Date(90000), () => 6, () => 60, { type: 3, frac: 0.3 }, 0).minutes, 1.5, 1e-9));
ok('night gives nothing', D.integrate(new Date(0), new Date(3600000), () => 0, () => -10, { type: 2, frac: 0.8 }, 0).iu === 0);
console.log(n - fail + ' of ' + n + ' checks passed'); process.exit(fail ? 1 : 0);
