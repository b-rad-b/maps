"""Step 1. Pull NASA POWER / CERES SYN1deg daily daytime cloud amount and surface
solar irradiance (1 deg global, local solar time), 2001-2025, and reduce to
monthly counts of days under a set of cloud thresholds. Output: data/monthly_counts.npz"""
import xarray as xr, fsspec, numpy as np, sys, time
U="https://nasa-power.s3.us-west-2.amazonaws.com/syn1deg/temporal/power_syn1deg_daily_temporal_lst.zarr"
THR=[10,20,30,35,40,50,60,70,75,80]
ds=xr.open_zarr(fsspec.get_mapper(U),consolidated=True)[["CLOUD_AMT_DAY","ALLSKY_SFC_SW_DWN","CLRSKY_SFC_SW_DWN"]].sel(time=slice("2001-01-01","2025-12-31"))
t=ds.time.to_index(); mi=(t.year-2001)*12+(t.month-1); NM=300
cnt=np.zeros((NM,len(THR),180,360),"uint8"); valid=np.zeros((NM,180,360),"uint8")
ghi=np.full((NM,180,360),np.nan,"float32"); cghi=np.full((NM,180,360),np.nan,"float32")
oh=np.zeros((NM,len(t)),"float32"); oh[mi,np.arange(len(t))]=1
for j in range(0,180,10):
    t0=time.time(); d=ds.isel(lat=slice(j,j+10)).load()
    c=d.CLOUD_AMT_DAY.values; ok=np.isfinite(c)
    valid[:,j:j+10]=np.tensordot(oh,ok.astype("float32"),1)
    for k,th in enumerate(THR):
        cnt[:,k,j:j+10]=np.tensordot(oh,(ok&(c<=th)).astype("float32"),1)
    for name,arr in (("ALLSKY_SFC_SW_DWN",ghi),("CLRSKY_SFC_SW_DWN",cghi)):
        g=d[name].values; gok=np.isfinite(g)
        n=np.tensordot(oh,gok.astype("float32"),1); s=np.tensordot(oh,np.where(gok,g,0).astype("float32"),1)
        arr[:,j:j+10]=np.where(n>0,s/np.maximum(n,1),np.nan)
    print(j,round(time.time()-t0),"s",flush=True)
np.savez_compressed("data/monthly_counts.npz",cnt=cnt,valid=valid,ghi=ghi,cghi=cghi,thr=np.array(THR),lat=ds.lat.values,lon=ds.lon.values)
print("done")
