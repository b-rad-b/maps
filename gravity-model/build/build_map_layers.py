"""Map layers for lesson 8: block group outlines, freeways, Arizona outline.
    python build_map_layers.py IN_DIR DATA_DIR      (IN_DIR: region_bg_screener.parquet and two Census zips)"""
import sys
from pathlib import Path
import geopandas as gpd, pandas as pd
IN, D = Path(sys.argv[1]), Path(sys.argv[2])
ids = pd.read_csv(D / "neighborhoods.csv", dtype={"geoid": str}).geoid
g = gpd.read_parquet(IN / "region_bg_screener.parquet", columns=["GEOID", "geometry"]).rename(columns={"GEOID": "geoid"})
g = g[g.geoid.isin(ids)].to_crs(32612); assert len(g) == len(ids)
g["geometry"] = g.simplify_coverage(40)          # keeps shared edges shared
g = g.to_crs(4326).sort_values("geoid"); box = (-111.6, 31.5, -110.3, 32.9)
g.to_file(D / "neighborhoods.geojson", driver="GeoJSON", COORDINATE_PRECISION=5)
r = gpd.read_file(f"zip://{IN}/tl_2024_04_prisecroads.zip"); r = r[r.RTTYP == "I"].to_crs(4326).clip(box)
r = r.dissolve("FULLNAME").reset_index()[["FULLNAME", "geometry"]].rename(columns={"FULLNAME": "name"})
r["geometry"] = r.to_crs(32612).simplify(30).to_crs(4326); print(r.name.tolist())
r.to_file(D / "freeways.geojson", driver="GeoJSON", COORDINATE_PRECISION=5)
a = gpd.read_file(f"zip://{IN}/cb_2023_us_state_20m.zip"); a = a[a.STUSPS == "AZ"][["NAME", "geometry"]].to_crs(4326)
a.to_file(D / "arizona.geojson", driver="GeoJSON", COORDINATE_PRECISION=4)
