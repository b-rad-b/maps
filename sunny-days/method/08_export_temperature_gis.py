"""Step 8 (optional). GIS-ready copies of the coldest day / hottest day results:
global GeoTIFFs (EPSG:4326, 1 degree, north-up) and a Southwest NetCDF of the
1991-2020 day-of-year mean lows and highs for the manual workflow guide.
Run after 06 and 07: python3 08_export_temperature_gis.py <out_dir>"""
import numpy as np, rasterio, sys, xarray as xr
from rasterio.transform import from_origin
OUT=sys.argv[1]; z=np.load("data/coldhot.npz"); t=np.load("data/doy_temps.npz")
SRC="NASA POWER v10 / MERRA-2 daily T2M_MIN and T2M_MAX, 1991-2020, retrieved 2026-12-29"
def tif(name,a,desc,dt="float32",nd=-9999):
    a=(a[None] if a.ndim==2 else a)[:,::-1].astype(dt)
    with rasterio.open(f"{OUT}/{name}.tif","w",driver="GTiff",height=180,width=360,count=a.shape[0],dtype=dt,crs="EPSG:4326",transform=from_origin(-180,90,1,1),compress="deflate",nodata=nd) as d:
        d.write(a); d.update_tags(DESCRIPTION=desc,SOURCE=SRC)
tif("coldest_day_of_year",z["cold"]+1,"Day of year (1 = Jan 1, 365-day calendar) of the lowest smoothed mean daily low","int16",0)
tif("hottest_day_of_year",z["hot"]+1,"Day of year (1 = Jan 1, 365-day calendar) of the highest smoothed mean daily high","int16",0)
tif("coldest_day_low_c",z["coldT"],"Smoothed mean daily low on the coldest day, deg C")
tif("hottest_day_high_c",z["hotT"],"Smoothed mean daily high on the hottest day, deg C")
tif("seasonal_range_c",np.stack([z["rngLow"],z["rngHigh"]]),"Band 1: yearly range of the smoothed daily low; band 2: of the daily high, deg C. Under 3 = no real season")
la=np.arange(28.5,40);lo=np.arange(-119.5,-102); i0,j0=28+90,-120+180
ds=xr.Dataset({"T2M_MIN":(("doy","lat","lon"),t["tmin"][:,i0:i0+12,j0:j0+18].astype("f4")),"T2M_MAX":(("doy","lat","lon"),t["tmax"][:,i0:i0+12,j0:j0+18].astype("f4"))},
  coords={"doy":np.arange(1,366),"lat":la,"lon":lo},attrs={"title":"1991-2020 mean daily low and high by day of year (deg C), US Southwest window, 1 degree","source":SRC})
ds.to_netcdf(f"{OUT}/southwest_doy_temperature_1991_2020.nc",encoding={k:{"zlib":True} for k in ds.data_vars})
c=ds.sel(lat=32.5,lon=-110.5); r=c.T2M_MIN.values; rm=np.convolve(np.r_[r[-15:],r,r[:15]],np.ones(31)/31,"valid")
print("Tucson cell raw coldest doy",int(r.argmin())+1,"31-day mean coldest doy",int(rm.argmin())+1,"published doy",int(z["cold"][i0+4,j0+9])+1)
h=c.T2M_MAX.values; hm=np.convolve(np.r_[h[-15:],h,h[:15]],np.ones(31)/31,"valid"); print("hottest raw",int(h.argmax())+1,"31-day",int(hm.argmax())+1,"published",int(z["hot"][i0+4,j0+9])+1)
