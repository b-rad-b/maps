"""Build the data files for the Tucson grocery gravity model. Written by Claude; the model itself is Brad's.

    python build_data.py IN_DIR VALHALLA_TILES.tar OUT_DIR

IN_DIR holds: region_bg_acs2024_full.parquet (ACS 2020-24 table B19001 by block group), cenpop.txt (Census 2020
block group centers of population), snap2.json (USDA SNAP retailer locations), overture_places_region.parquet and
overture_buildings_pima.parquet (Overture 2026-10-21.0), parcels.parquet (Pima County parcels).
Areas are measured in UTM zone 12N (EPSG:32612); coordinates are written in WGS 84 (EPSG:4326).
"""
import json, multiprocessing, re, sys, tempfile
from pathlib import Path
import geopandas as gpd, numpy as np, pandas as pd, shapely

IN, TILES, OUT = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
W, S, E, N = -111.35, 31.80, -110.55, 32.62     # study area: metro Tucson, Marana to Vail, Green Valley to Catalina
UTM, SQFT = 32612, 10.76391

# ---------------------------------------------------------------- neighborhoods
a = pd.read_parquet(IN / "region_bg_acs2024_full.parquet")
a["GEOID"] = a["GEOID"].astype(str).str.zfill(12)
b = lambda *n: a[[f"B19001_{i:03d}" for i in n]].sum(axis=1)
bg = pd.DataFrame({"geoid": a.GEOID, "hh_under_30k": b(2, 3, 4, 5), "hh_30_60k": b(6, 7, 8, 9, 10, 11),
                   "hh_60_100k": b(12, 13), "hh_100_150k": b(14, 15), "hh_150k_plus": b(16, 17)})
assert (bg.iloc[:, 1:].sum(axis=1) == a["B19001_001"]).all(), "income bands must add up to all households"
c = pd.read_csv(IN / "cenpop.txt", encoding="utf-8-sig", dtype=str)
c["geoid"] = c.STATEFP + c.COUNTYFP + c.TRACTCE + c.BLKGRPCE
c["lat"], c["lon"] = c.LATITUDE.astype(float), c.LONGITUDE.astype(float)
bg = bg.merge(c[["geoid", "lat", "lon"]], on="geoid", how="left", validate="1:1")
print("block groups with no 2020 center:", bg.lat.isna().sum())
bg = bg[bg.lon.between(W, E) & bg.lat.between(S, N) & (bg.iloc[:, 1:6].sum(axis=1) > 0)]
bg = bg[bg.geoid != "040190036012"]      # Davis-Monthan AFB: gated, with its own commissary, which is left out too
bg = bg.sort_values("geoid").reset_index(drop=True)
bg.iloc[:, 1:6] = bg.iloc[:, 1:6].astype(int)
bg = bg.astype({k: int for k in bg.columns[1:6]})

# ---------------------------------------------------------------- stores
# banner: (name pattern, smallest and largest believable building, share of the floor given to groceries)
# The size limits only decide whether a footprint is one store or a whole shopping strip. The grocery shares are
# judgement calls, not published figures: change them and see what moves.
B = {"Fry's": (r"^fry'?s", 45, 126, 1), "Safeway": ("^safeway", 36, 68, 1), "Albertsons": ("^albertson", 40, 65, 1),
     "Bashas'": ("^bashas", 35, 60, 1), "Food City": ("^food city", 25, 65, 1), "AJ's": ("^aj's", 20, 35, 1),
     "El Super": ("^el super", 35, 60, 1), "Sprouts": ("^sprouts", 20, 36, 1), "Trader Joe's": ("^trader joe", 8, 16, 1),
     "Whole Foods": ("^whole foods", 25, 55, 1), "Natural Grocers": ("^vitamin cottage|^natural grocers", 10, 20, 1),
     "Lee Lee": ("^lee lee", 40, 60, 1), "Grantstone": ("^grantstone", 20, 60, 1), "El Herradero": ("^el herradero super", 15, 45, 1),
     "Walmart Neighborhood Market": (None, 36, 45, 1), "Walmart Supercenter": (None, 90, 210, .35),
     "Target": ("^target", 110, 180, .15), "Costco": ("^costco", 130, 165, .40), "Sam's Club": ("^sam's", 120, 150, .40)}
LEFT_OUT = r"commissary|los amigos|carniceria|conspiracy|villa's|garrett|food town|olsen"
s = pd.DataFrame([f["attributes"] for f in json.load(open(IN / "snap2.json"))["features"]])
s = s.rename(columns=str.lower)[["store_name", "store_street_address", "city", "latitude", "longitude"]]
# USDA lists this full supermarket as a convenience store, so the Supermarket / Super Store filter misses it.
s.loc[len(s)] = ["Fry's 677", "11350 W Tangerine Rd", "Marana", 32.424946, -111.199869]
s = s[~s.store_name.str.lower().str.contains(LEFT_OUT) & s.longitude.between(W, E) & s.latitude.between(S, N)]
nbhd = {"1325", "3357", "3377", "4264", "4473", "4603", "5725", "3049", "3143", "4490"}   # Walmart store numbers

def banner(n):
    if n.lower().startswith("walmart"):
        return "Walmart Neighborhood Market" if re.findall(r"\d+", n)[-1] in nbhd - {"1325"} else "Walmart Supercenter"
    return next(k for k, v in B.items() if v[0] and re.search(v[0], n.lower()))

s["banner"] = s.store_name.map(banner)
p = pd.read_parquet(IN / "overture_places_region.parquet", columns=["geometry", "confidence", "names", "addresses", "basic_category"])
g = shapely.from_wkb(p.geometry.values); p["lon"], p["lat"] = shapely.get_x(g), shapely.get_y(g)
p = p[p.lon.between(W, E) & p.lat.between(S, N)]
p["name"] = [n["primary"] or "" if n else "" for n in p.names]
p["num"] = [(re.match(r"\d+", x[0]["freeform"] or "") or [""])[0] if x is not None and len(x) else "" for x in p.addresses]
p = p[~p.name.str.contains(r"fuel|gas|atm|money|tire|optical|photo|vision|auto", case=False)]
p = gpd.GeoDataFrame(p, geometry=gpd.points_from_xy(p.lon, p.lat), crs=4326).to_crs(UTM)
bl = gpd.read_parquet(IN / "overture_buildings_pima.parquet", columns=["geometry"]).set_crs(4326, allow_override=True).to_crs(UTM)
bl["sf"] = bl.area * SQFT; bl = bl[bl.sf > 8000]
pts = gpd.GeoSeries(gpd.points_from_xy(s.longitude, s.latitude), index=s.index, crs=4326).to_crs(UTM)
rows = []
for i, r in s.iterrows():
    word = {"Natural Grocers": "natural"}.get(r.banner, r.store_name.lower().replace("'", "")[:5])
    near = p[(p.distance(pts[i]) < 500) & p.name.str.lower().str.replace("'", "").str.startswith(word)]
    num = re.match(r"\d+", r.store_street_address)[0]
    near = near.assign(same=near.num == num).sort_values(["same", "confidence"], ascending=False)
    at = near.geometry.iloc[0] if len(near) else pts[i]
    lo, hi = B[r.banner][1] * 1000, B[r.banner][2] * 1000
    w = bl[bl.distance(at) < 90]; w = w.assign(d=w.distance(at)).sort_values("d")
    ok = w[w.sf.between(lo, hi)]
    sf = ok.sf.iloc[0] if len(ok) and ok.d.iloc[0] <= max(30, w.d.iloc[0] + 30) else np.nan
    rows.append((at.x, at.y, sf, bool(len(near)), round(at.distance(pts[i])), " ".join(f"{x.sf/1000:.0f}k@{x.d:.0f}" for x in w.head(3).itertuples())))
s[["x", "y", "sf", "matched", "moved_m", "dbg"]] = pd.DataFrame(rows, index=s.index)
s.loc[s.store_name == "Fry's 677", "sf"] = 123000          # Fry's press release, October 2024
med = s.groupby("banner").sf.median()
s["size_source"] = np.where(s.sf.notna(), "building footprint", "banner median (estimate)")
s.loc[s.store_name == "Fry's 677", "size_source"] = "press release"
s["building_sqft"] = s.sf.fillna(s.banner.map(med)).fillna(s.banner.map({k: (v[1] + v[2]) * 500 for k, v in B.items()}))
s.loc[s.sf.isna() & s.banner.map(med).isna(), "size_source"] = "assumed (estimate)"
s["building_sqft"] = (s.building_sqft / 1000).round().astype(int) * 1000
s["grocery_share"] = s.banner.map({k: v[3] for k, v in B.items()})
ll = gpd.GeoSeries(gpd.points_from_xy(s.x, s.y), crs=UTM).to_crs(4326)
s["lat"], s["lon"] = ll.y.round(6).values, ll.x.round(6).values
s = s.sort_values(["banner", "store_street_address"]).reset_index(drop=True)
s.insert(0, "store_id", [f"S{i+1:03d}" for i in range(len(s))])
pd.set_option("display.width", 220, "display.max_rows", 300)
print(s[["store_id", "store_name", "banner", "building_sqft", "size_source", "moved_m", "matched", "dbg"]].to_string())
st = s.rename(columns={"store_street_address": "address"})[["store_id", "banner", "address", "city", "building_sqft", "size_source", "grocery_share", "lat", "lon"]]
st["city"] = st.city.str.title()

# ---------------------------------------------------------------- three vacant commercial parcels to test
pc = gpd.read_parquet(IN / "parcels.parquet", columns=["geometry", "PARCEL", "PARCEL_USE", "GISACRES"])
pick = {"21501020A": ("A", "Marana: Tangerine Rd near I-10"), "305373250": ("B", "Corona de Tucson: Houghton Rd"), "13338008J": ("C", "East Tucson: 22nd St near Harrison Rd")}
pc = pc[pc.PARCEL.isin(pick)]; assert len(pc) == 3 and pc.PARCEL_USE.str.startswith("002").all()
q = pc.to_crs(UTM).representative_point().to_crs(4326)
cs = pd.DataFrame({"site_id": [pick[x][0] for x in pc.PARCEL], "site": [pick[x][1] for x in pc.PARCEL], "apn": pc.PARCEL.values,
                   "acres": pc.GISACRES.round(1).values, "lat": q.y.round(6).values, "lon": q.x.round(6).values}).sort_values("site_id")

# ---------------------------------------------------------------- drive times (Valhalla, no traffic)
# Start and finish on a real street (not a track or parking aisle) that connects to the rest of the network.
# One neighborhood's nearest street is cut off in the road data, so it starts from the nearest larger road instead.
CUT_OFF = {"040190041222"}
loc = lambda d, ids: [{"lat": a, "lon": o, "minimum_reachability": 100, "search_filter": {"min_road_class": "tertiary" if i in CUT_OFF else "residential"}}
                      for a, o, i in zip(d.lat, d.lon, ids)]
dest = pd.concat([st[["store_id", "lat", "lon"]].rename(columns={"store_id": "id"}), cs[["site_id", "lat", "lon"]].rename(columns={"site_id": "id"})])

def matrix(k):
    from valhalla import Actor, get_config
    global _actor
    if "_actor" not in globals():
        _actor = Actor(get_config(tile_extract=TILES, tile_dir=tempfile.mkdtemp()))
    o = bg.iloc[k:k + 20]
    m = _actor.matrix({"sources": loc(o, o.geoid), "targets": loc(dest, dest.id), "costing": "auto", "units": "miles"})["sources_to_targets"]
    return pd.concat([pd.DataFrame({"geoid": g, "dest_id": dest.id.values, "minutes": [c["time"] and round(c["time"] / 60, 1) for c in row],
                                    "miles": [c["distance"] and round(c["distance"], 2) for c in row]}) for g, row in zip(o.geoid, m)])

with multiprocessing.get_context("fork").Pool(4) as pool:
    dt = pd.concat(pool.map(matrix, range(0, len(bg), 20)))
print("pairs", len(dt), "unreachable", dt.minutes.isna().sum(), dt.describe())
assert len(dt) == len(bg) * len(dest) and dt.notna().all().all() and (dt.minutes > 0).all()
dt = dt.sample(frac=1, random_state=7)      # shuffled on purpose: lesson 5 is about lining tables up safely
OUT.mkdir(exist_ok=True)
bg.round(6).to_csv(OUT / "neighborhoods.csv", index=False); st.to_csv(OUT / "stores.csv", index=False)
cs.to_csv(OUT / "candidate_sites.csv", index=False); dt.to_csv(OUT / "drive_times.csv.gz", index=False, compression={"method": "gzip", "mtime": 0})
print(len(bg), "neighborhoods", len(st), "stores", bg.iloc[:, 1:6].sum().sum(), "households")
