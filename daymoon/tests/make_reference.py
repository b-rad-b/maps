"""Build tests/reference.json with PyEphem (XEphem/VSOP87), an independent second source
for the Astronomy Engine values used by sky.js.  Run:  python3 tests/make_reference.py
Rise/set use the USNO convention: no atmosphere model, horizon -34', upper limb."""
import ephem, json, math, os
SITES = {"Vail AZ": (32.0476, -110.7120), "Indianapolis IN": (39.7684, -86.1581), "Seattle WA": (47.6062, -122.3321), "Miami FL": (25.7617, -80.1918)}
DATES = ["2026/12/25", "2027/1/22", "2027/3/20", "2027/5/5", "2027/6/21", "2027/8/2", "2027/9/23", "2027/11/11"]
iso = lambda t: ephem.Date(t).datetime().strftime("%Y-%m-%dT%H:%M:%SZ")
out = {"sites": [], "phases": []}
for name, (lat, lon) in SITES.items():
    for ds in DATES:
        o = ephem.Observer(); o.lat, o.lon = str(lat), str(lon); o.pressure = 0; o.horizon = "-0:34"; o.elevation = 0
        o.date = ephem.Date(ds) + 12 / 24  # 12:00 UTC, before sunrise or shortly after across the lower 48
        s, m = ephem.Sun(), ephem.Moon()
        row = {"site": name, "lat": lat, "lon": lon, "from": iso(o.date)}
        row["sunrise"] = iso(o.next_rising(s)); row["sunset"] = iso(o.next_setting(s)); row["noon"] = iso(o.next_transit(s))
        row["moonrise"] = iso(o.next_rising(m)); row["moonset"] = iso(o.next_setting(m))
        m.compute(o.date); row["moon_fraction"] = m.phase / 100
        row["moon_km"] = m.earth_distance * 149597870.7; row["moon_const"] = ephem.constellation(m)[1]
        m2 = ephem.Moon(o); row["moon_az"] = math.degrees(m2.az); row["moon_alt"] = math.degrees(m2.alt)  # no atmosphere (pressure 0)
        o2 = ephem.Observer(); o2.lat, o2.lon = str(lat), str(lon); o2.pressure = 0; o2.date = o.next_transit(s); s.compute(o2)
        row["noon_alt"] = math.degrees(s.alt)
        o.horizon = "-18"; o.date = o2.date
        row["astro_dusk"] = iso(o.next_setting(s, use_center=True))
        out["sites"].append(row)
t = ephem.Date("2026/12/25")
for _ in range(13):
    for nm, fn in (("New moon", ephem.next_new_moon), ("First quarter", ephem.next_first_quarter_moon), ("Full moon", ephem.next_full_moon), ("Last quarter", ephem.next_last_quarter_moon)):
        out["phases"].append({"name": nm, "date": iso(fn(t))})
    t = ephem.Date(t + 29.53)
out["phases"].sort(key=lambda p: p["date"])
json.dump(out, open(os.path.join(os.path.dirname(__file__), "reference.json"), "w"), indent=1)
print(len(out["sites"]), "site rows,", len(out["phases"]), "phases")
