"""Step 5 (optional). GIS-ready copies for desktop work: global GeoTIFFs of the
25-year means (EPSG:4326, 1 degree, north-up) and a small daily NetCDF cube for
the manual workflow guide. Run: python3 05_export_gis.py <out_dir>"""
import numpy as np, rasterio, sys, xarray as xr, fsspec
from rasterio.transform import from_origin
OUT=sys.argv[1]
z=np.load("data/monthly_counts.npz"); thr=list(z["thr"]); m=z["cnt"].astype("f4").reshape(25,12,len(thr),180,360)
clear=m[:,:,thr.index(30)].mean(0); sunny=m[:,:,thr.index(70)].mean(0); day=z["valid"].astype("f4").reshape(25,12,180,360).mean(0)
uv=np.load("data/monthly_uv.npz"); vit=uv["d3"].astype("f4").reshape(25,12,180,360).mean(0)
psh=np.nanmean(z["ghi"].reshape(25,12,180,360),0)*24/1000; md=np.array([31,28.24,31,30,31,30,31,31,30,31,30,31])[:,None,None]
def tif(name,a,desc):
    a=np.atleast_3d(a.T).T if a.ndim==2 else a; a=a[:,::-1].astype("float32")
    with rasterio.open(f"{OUT}/{name}.tif","w",driver="GTiff",height=180,width=360,count=a.shape[0],dtype="float32",crs="EPSG:4326",transform=from_origin(-180,90,1,1),compress="deflate",nodata=-9999) as d:
        d.write(a); d.update_tags(DESCRIPTION=desc,SOURCE="NASA POWER v10 / CERES SYN1deg daily, 2001-2025, retrieved 2026-12-28")
tif("sunny_days_per_year",sunny.sum(0),"Mean days per year with daytime cloud amount <= 70 %")
tif("clear_days_per_year",clear.sum(0),"Mean days per year with daytime cloud amount <= 30 %")
tif("cloudy_days_per_year",(day-sunny).sum(0),"Mean days per year with daytime cloud amount > 70 %")
tif("vitamin_d_days_per_year",vit.sum(0),"Mean days per year with estimated midday UV index >= 3")
tif("solar_kwh_m2_day",(psh*md).sum(0)/md.sum(),"Mean all-sky surface shortwave irradiance, kWh/m2/day")
tif("sunny_days_by_month",sunny,"12 bands, Jan-Dec: mean sunny days in the month")
tif("vitamin_d_days_by_month",vit,"12 bands, Jan-Dec: mean vitamin D days in the month")
U="https://nasa-power.s3.us-west-2.amazonaws.com/syn1deg/temporal/power_syn1deg_daily_temporal_lst.zarr"
d=xr.open_zarr(fsspec.get_mapper(U),consolidated=True)[["CLOUD_AMT_DAY"]].sel(time=slice("2001-01-01","2025-12-31"),lat=slice(28,40),lon=slice(-120,-102)).load()
d.attrs={"title":"NASA POWER v10 daily daytime cloud amount, US Southwest window","source":U}
d.to_netcdf(f"{OUT}/southwest_daily_cloud_2001_2025.nc",encoding={"CLOUD_AMT_DAY":{"zlib":True,"dtype":"float32"}})
c=d.CLOUD_AMT_DAY; s=(c<=70).sum("time")/25; cl=(c<=30).sum("time")/25
print("window",dict(d.sizes)); print("Tucson cell (32.5,-110.5): sunny %.1f clear %.1f"%(s.sel(lat=32.5,lon=-110.5),cl.sel(lat=32.5,lon=-110.5)))
print("Yuma %.1f  Phoenix %.1f  Flagstaff %.1f  Las Vegas %.1f  San Diego %.1f Denver %.1f"%tuple(float(s.sel(lat=a,lon=b)) for a,b in [(32.5,-114.5),(33.5,-112.5),(35.5,-111.5),(36.5,-115.5),(32.5,-117.5),(39.5,-104.5)]))
print("window sunny min %.1f max %.1f mean %.1f; argmax"%(s.min(),s.max(),s.mean()), s.where(s==s.max(),drop=True).lat.values, s.where(s==s.max(),drop=True).lon.values)
print("valid days",int(c.notnull().sum("time").min()),"of",c.sizes["time"])
