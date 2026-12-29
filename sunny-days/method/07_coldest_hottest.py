"""Step 7. Typical coldest and hottest day of the year.
For each 1 degree cell the 1991-2020 day-of-year means of daily minimum and
maximum temperature are smoothed with the first 6 annual harmonics (the same
idea as NOAA's daily normals; 6 was chosen after comparing 2 to 6 harmonics and
running means: the date moves by a week or more with the choice, because the
curve is nearly flat at its extreme). Coldest day = date of the lowest smoothed daily
low; hottest day = date of the highest smoothed daily high. The 'stretch' is the
run of days around that date within 0.5 C (about 1 F) of the extreme.
Run: python3 07_coldest_hottest.py <out_dir>   -> <out_dir>/temp.bin.gz"""
import numpy as np, gzip, sys
OUT=sys.argv[1]; K=6
z=np.load("data/doy_temps.npz")
def smooth(a):
    f=np.fft.rfft(a,axis=0); f[K+1:]=0; return np.fft.irfft(f,n=365,axis=0).astype("float32")
tmin=smooth(z["tmin"]); tmax=smooth(z["tmax"])
cold=tmin.argmin(0); hot=tmax.argmax(0)                      # day index, 0 = Jan 1
coldT=tmin.min(0); hotT=tmax.max(0); rngLow=tmin.max(0)-coldT; rngHigh=hotT-tmax.min(0)
def stretch(curve,idx,sign):
    ext=np.take_along_axis(curve,idx[None],0)[0]; near=(sign*(curve-ext)<=TOL)          # within TOL of the extreme
    start=idx.copy(); end=idx.copy(); gs=np.ones(idx.shape,bool); ge=gs.copy()
    for k in range(1,183):
        a=np.take_along_axis(near,((idx-k)%365)[None],0)[0]; gs&=a; start=np.where(gs,(idx-k)%365,start)
        b=np.take_along_axis(near,((idx+k)%365)[None],0)[0]; ge&=b; end=np.where(ge,(idx+k)%365,end)
    return start,end
TOL=0.5
cs,ce=stretch(tmin,cold,1); hs,he=stretch(tmax,hot,-1)
# Tested and rejected: using the middle day of a 1 C stretch as the date. It moved western U.S. coldest days from
# late December into mid January, away from NOAA's station-based map, and did not fix central Florida.
ms=np.cumsum([0,31,28,31,30,31,30,31,31,30,31,30,31])
mhi=np.stack([z["tmax"][ms[m]:ms[m+1]].mean(0) for m in range(12)]); mlo=np.stack([z["tmin"][ms[m]:ms[m+1]].mean(0) for m in range(12)])
i16=lambda a,s=1: np.rint(a*s).astype("<i2").tobytes()
buf=b"".join([i16(cold),i16(hot),i16(coldT,10),i16(hotT,10),i16(rngLow,10),i16(rngHigh,10),i16(cs),i16(ce),i16(hs),i16(he),i16(mhi,10),i16(mlo,10)])
assert len(buf)==34*64800*2
open(OUT+"/temp.bin.gz","wb").write(gzip.compress(buf,9,mtime=0))
np.savez_compressed("data/coldhot.npz",cold=cold,hot=hot,coldT=coldT,hotT=hotT,rngLow=rngLow,rngHigh=rngHigh)
import datetime
d=lambda k: (datetime.date(2001,1,1)+datetime.timedelta(int(k))).strftime("%b %d")
F=lambda c: c*9/5+32
for n,(la,lo) in {"Tucson":(32.2,-110.9),"Phoenix":(33.4,-112.0),"Albuquerque":(35.1,-106.6),"El Paso":(31.8,-106.4),"Los Angeles":(34.05,-118.2),"San Francisco":(37.7,-122.4),"Seattle":(47.6,-122.3),"Salt Lake City":(40.8,-111.9),"Denver":(39.7,-104.9),"Chicago":(41.9,-87.7),"Milwaukee":(42.95,-87.9),"New York":(40.78,-73.97),"Boston":(42.36,-71.06),"Atlanta":(33.7,-84.4),"Miami":(25.8,-80.2),"Houston":(29.8,-95.4),"Minneapolis":(44.9,-93.3),"Anchorage":(61.2,-149.9),"London":(51.5,-0.1),"Sydney":(-33.9,151.2),"Delhi":(28.6,77.2),"Singapore":(1.3,103.8)}.items():
    i,j=int(np.floor(la)+90),int(np.floor(lo)+180)
    print(f"{n:15s} coldest {d(cold[i,j])} ({d(cs[i,j])}-{d(ce[i,j])}) low {F(coldT[i,j]):5.1f}F | hottest {d(hot[i,j])} ({d(hs[i,j])}-{d(he[i,j])}) high {F(hotT[i,j]):5.1f}F | ranges {rngLow[i,j]:.1f} {rngHigh[i,j]:.1f} C")
