"""Step 2. Reduce the monthly counts to a 2001-2025 climatology and write the
files the web map loads. Run: python3 02_build_web_data.py <out_dir>
Sunny-day classes follow the U.S. National Weather Service sky-cover convention
applied to the satellite daytime cloud amount:
  clear          <= 30 % (0-3 tenths)
  partly cloudy  > 30 % and <= 70 % (4-7 tenths)
  cloudy         > 70 % (8-10 tenths)
"sunny" = clear + partly cloudy.
"Vitamin D day" = estimated midday UV index >= 3 (see 03_uv_peak_check.py)."""
import numpy as np, json, gzip, sys, geopandas as gpd, shapely
from rasterio import features
from rasterio.transform import from_origin
OUT=sys.argv[1]; NE="dl/ne/"
z=np.load("data/monthly_counts.npz"); cnt=z["cnt"].astype("f4"); thr=list(z["thr"]); lat=z["lat"]; lon=z["lon"]
assert lat[0]==-89.5 and lon[0]==-179.5
k30,k70=thr.index(30),thr.index(70)
m=cnt.reshape(25,12,len(thr),180,360)
clear=m[:,:,k30].mean(0); sunny=m[:,:,k70].mean(0)                    # days per month, 12 x 180 x 360
daylit=z["valid"].astype("f4").reshape(25,12,180,360).mean(0)          # days with a daytime observation
psh=np.nanmean(z["ghi"].reshape(25,12,180,360),0)*24/1000              # kWh/m2/day
uv=np.load("data/monthly_uv.npz"); vitd=uv["d3"].astype("f4").reshape(25,12,180,360).mean(0); uvpk=uv["pk"].reshape(25,12,180,360).mean(0)
ys=m[:,:,k70].sum(1); yc=m[:,:,k30].sum(1)                             # per year totals
sd_s=ys.std(0,ddof=1); sd_c=yc.std(0,ddof=1)
era=ys[17:].mean(0)-ys[:17].mean(0)                                    # 2018-25 minus 2001-17
# land fraction per cell from Natural Earth 50m land, rasterized at 0.1 deg
land=gpd.read_file(NE+"ne_50m_land.geojson")
fine=features.rasterize(((g,1) for g in land.geometry),out_shape=(1800,3600),transform=from_origin(-180,90,0.1,0.1),dtype="uint8")
lf=fine.reshape(180,10,360,10).mean((1,3))[::-1]                        # south -> north
def u8(a,s): return np.clip(np.rint(np.nan_to_num(a)*s),0,255).astype("uint8")
buf=b"".join([u8(clear,8).tobytes(),u8(sunny,8).tobytes(),u8(daylit,8).tobytes(),u8(psh,20).tobytes(),u8(vitd,8).tobytes(),u8(uvpk,12).tobytes(),
              u8(sd_s,4).tobytes(),u8(sd_c,4).tobytes(),np.clip(np.rint(era),-127,127).astype("int8").tobytes(),u8(lf,255).tobytes()])
assert len(buf)==(72+4)*64800
open(OUT+"/sun.bin.gz","wb").write(gzip.compress(buf,9,mtime=0))
# cities
c=gpd.read_file(NE+"ne_10m_populated_places_simple.geojson")
rows=[]
for r in c.itertuples():
    if not r.pop_max or r.pop_max<20000: continue
    rows.append([r.name,r.adm0name,r.adm1name if isinstance(r.adm1name,str) else "",round(r.geometry.y,3),round(r.geometry.x,3),int(r.pop_max),r.iso_a2 if isinstance(r.iso_a2,str) else ""])
rows.sort(key=lambda r:-r[5]); json.dump(rows,open(OUT+"/cities.json","w"),ensure_ascii=False,allow_nan=False,separators=(",",":"))
# basemap
def dump(name,gdf,tol,keep=()):
    g=gdf.copy(); g["geometry"]=shapely.set_precision(g.geometry.simplify(tol,preserve_topology=True).values,0.001)
    g=g[~g.geometry.is_empty][list(keep)+["geometry"]]; g.to_file(OUT+"/"+name,driver="GeoJSON",COORDINATE_PRECISION=3)
# ocean mask cut into 30-degree pieces (keeps each fill mesh small); coastline drawn from the land outline
oc=gpd.read_file(NE+"ne_50m_ocean.geojson"); oc["geometry"]=oc.geometry.simplify(0.02,preserve_topology=True).buffer(0)
grid=gpd.GeoDataFrame(geometry=[shapely.box(x,y,x+30,y+30) for x in range(-180,180,30) for y in range(-90,90,30)],crs=oc.crs)
pieces=gpd.overlay(oc[["geometry"]],grid,how="intersection").explode(index_parts=False); pieces=pieces[pieces.geom_type=="Polygon"]
dump("ocean.geojson",pieces,0)
edge=shapely.unary_union([shapely.LineString([(-180,-90),(-180,90)]),shapely.LineString([(180,-90),(180,90)]),shapely.LineString([(-180,-90),(180,-90)])]).buffer(0.01)
coast=land.copy(); coast["geometry"]=coast.geometry.simplify(0.02,preserve_topology=True).boundary.difference(edge)
dump("coast.geojson",coast[["geometry"]],0)
dump("borders.geojson",gpd.read_file(NE+"ne_50m_admin_0_boundary_lines_land.geojson"),0.01)
dump("states.geojson",gpd.read_file(NE+"ne_50m_admin_1_states_provinces_lines.geojson"),0.01)
lk=gpd.read_file(NE+"ne_50m_lakes.geojson"); dump("lakes.geojson",lk[lk.scalerank<=1],0.01,("name",))
ann_s=sunny.sum(0); ann_c=clear.sum(0); w=np.cos(np.radians(lat))[:,None]*lf
json.dump({"period":"2001-01-01/2025-12-31","years":25,"land_weighted_mean_sunny":float((ann_s*w).sum()/w.sum()),"land_weighted_mean_clear":float((ann_c*w).sum()/w.sum()),"cities":len(rows)},open(OUT+"/meta.json","w"))
print(open(OUT+"/meta.json").read())
