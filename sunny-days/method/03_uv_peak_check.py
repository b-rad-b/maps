"""Step 3 (check). The daily POWER UV index is a 24-hour mean. Midday UV index is
estimated as daily mean x R(lat, day of year), where R is the ratio of the peak
hourly mean to the 24-hour mean of cos(solar zenith)^p (clear-sky shape,
p = 2.95 fitted here; clear-sky theory gives about 2.4, Madronich 2007). This script tests that estimate against the
hourly POWER UV index at sample cells for 2019 and prints the error."""
import xarray as xr, fsspec, numpy as np, json
B="https://nasa-power.s3.us-west-2.amazonaws.com/syn1deg/temporal/power_syn1deg_%s_temporal_lst.zarr"
def R(lat,doy,p):
    dec=np.radians(23.44)*np.sin(2*np.pi*(284+doy)/365.0); la=np.radians(lat)
    h=(np.arange(24*60)+0.5)/60.0; ha=np.radians(15*(h-12))
    mu=np.clip(np.sin(la)*np.sin(dec)[:,None]+np.cos(la)*np.cos(dec)[:,None]*np.cos(ha)[None,:],0,None)**p
    hourly=mu.reshape(len(doy),24,60).mean(2)
    return hourly.max(1)/np.maximum(mu.mean(1),1e-9)
if __name__=="__main__":
    hd=xr.open_zarr(fsspec.get_mapper(B%"hourly"),consolidated=True).ALLSKY_SFC_UV_INDEX
    dd=xr.open_zarr(fsspec.get_mapper(B%"daily"),consolidated=True).ALLSKY_SFC_UV_INDEX
    pts={"Tucson":(32.5,-110.5),"Seattle":(47.5,-122.5),"Miami":(25.5,-80.5),"Chicago":(41.5,-87.5),"Quito":(-0.5,-78.5),"London":(51.5,-0.5),"Sydney":(-33.5,151.5),"Oslo":(59.5,10.5),"Mumbai":(19.5,72.5),"Santiago":(-33.5,-70.5),"Nairobi":(-1.5,36.5),"Anchorage":(61.5,-149.5)}
    out={}
    for p in (2.42,2.8,2.95,3.1):
        tot=agree=0; errs=[]
        for n,(la,lo) in pts.items():
            if n not in out:
                h=hd.sel(lat=la,lon=lo,time=slice("2019-01-01","2019-12-31T23")).load().values.reshape(365,24)
                d=dd.sel(lat=la,lon=lo,time=slice("2019-01-01","2019-12-31")).load().values
                out[n]=(h.max(1),d,np.nanmean(h,1))
            pk,d,hm=out[n]; est=d*R(la,np.arange(1,366),p)
            ok=np.isfinite(pk)&np.isfinite(est)
            errs.append(est[ok]-pk[ok]); tot+=ok.sum(); agree+=((est[ok]>=3)==(pk[ok]>=3)).sum()
            if p==2.95: print(f"{n:10s} days peak>=3 hourly:{int((pk[ok]>=3).sum()):4d} est:{int((est[ok]>=3).sum()):4d}  daily-vs-hourly-mean diff {np.nanmean(np.abs(d-hm)):.3f}")
        e=np.concatenate(errs); print(f"p={p}: bias {e.mean():+.2f} UVI, MAE {np.abs(e).mean():.2f}, class agreement at UVI 3: {agree/tot:.3f}")
