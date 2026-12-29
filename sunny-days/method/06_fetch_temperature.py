"""Step 6. Daily 2 m maximum and minimum temperature (NASA POWER v10 / MERRA-2,
0.5 x 0.625 degree, local solar time), 1991-2020, reduced to a day-of-year mean
(Feb 29 dropped) on the map's 1 degree grid. Output: data/doy_temps.npz"""
import xarray as xr, fsspec, numpy as np, time
U="https://nasa-power.s3.us-west-2.amazonaws.com/merra2/temporal/power_merra2_daily_temporal_lst.zarr"
ds=xr.open_zarr(fsspec.get_mapper(U),consolidated=True)[["T2M_MAX","T2M_MIN"]].sel(time=slice("1991-01-01","2020-12-31"))
t=ds.time.to_index(); keep=~((t.month==2)&(t.day==29)); ds=ds.isel(time=np.where(keep)[0]); t=ds.time.to_index()
doy=(t.dayofyear-((t.is_leap_year)&(t.month>2)).astype(int)).values-1          # 0..364
assert doy.min()==0 and doy.max()==364 and len(t)==30*365
lat=ds.lat.values; lon=ds.lon.values
# 1 degree cell [w, w+1): MERRA longitudes inside it, equal weight
lon_groups=[np.where((lon>=w)&(lon<w+1))[0] for w in range(-180,180)]
out={v:np.zeros((365,180,360),"float32") for v in ("T2M_MAX","T2M_MIN")}
for i in range(180):                                                           # cell [s, s+1): rows s.0 (1/4), s.5 (1/2), s+1.0 (1/4)
    t0=time.time(); r=2*i; d=ds.isel(lat=slice(r,r+3)).load()
    for v in out:
        a=d[v].values.reshape(30,365,3,len(lon)).mean(0)                        # time is year-major after dropping Feb 29
        a=0.25*a[:,0]+0.5*a[:,1]+0.25*a[:,2]
        out[v][:,i]=np.stack([a[:,g].mean(1) for g in lon_groups],1)
    if i%10==0: print(i,round(time.time()-t0,1),flush=True)
np.savez_compressed("data/doy_temps.npz",tmax=out["T2M_MAX"],tmin=out["T2M_MIN"]); print("done")
