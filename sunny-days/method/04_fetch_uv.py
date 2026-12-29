"""Step 4. Daily UV index (24 h mean) -> estimated midday UV index -> monthly
count of days with midday UV index >= 3 ("vitamin D days") and mean midday UV
index. Output: data/monthly_uv.npz"""
import xarray as xr, fsspec, numpy as np, time, importlib
R=importlib.import_module("03_uv_peak_check").R; P=2.95
U="https://nasa-power.s3.us-west-2.amazonaws.com/syn1deg/temporal/power_syn1deg_daily_temporal_lst.zarr"
ds=xr.open_zarr(fsspec.get_mapper(U),consolidated=True)[["ALLSKY_SFC_UV_INDEX"]].sel(time=slice("2001-01-01","2025-12-31"))
t=ds.time.to_index(); mi=(t.year-2001)*12+(t.month-1); NM=300; doy=np.minimum(t.dayofyear.values,365)
oh=np.zeros((NM,len(t)),"float32"); oh[mi,np.arange(len(t))]=1
d3=np.zeros((NM,180,360),"uint8"); pk=np.zeros((NM,180,360),"float32"); nv=np.zeros((NM,180,360),"uint8")
for j in range(0,180,10):
    t0=time.time(); u=ds.ALLSKY_SFC_UV_INDEX.isel(lat=slice(j,j+10)).load().values
    for i in range(10):
        r=R(float(ds.lat.values[j+i]),doy,P).astype("float32")[:,None]
        est=u[:,i,:]*r; ok=np.isfinite(est); est=np.where(ok,est,0)
        n=oh@ok.astype("float32"); nv[:,j+i]=n
        d3[:,j+i]=oh@(est>=3).astype("float32"); pk[:,j+i]=(oh@est)/np.maximum(n,1)
    print(j,round(time.time()-t0),flush=True)
np.savez_compressed("data/monthly_uv.npz",d3=d3,pk=pk,nv=nv); print("done")
