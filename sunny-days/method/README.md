# Where the Sun Shines: method and data notes

Interactive map: `../index.html`. Everything the page shows comes from the four scripts in this folder.

## Question

Which places get the most sunny days in a year, how does that change month by month, and where is the sun strong enough to make vitamin D?

## Data

| Source | What | Dates | Resolution | Retrieved |
|---|---|---|---|---|
| NASA POWER v10, CERES SYN1deg daily (`s3://nasa-power/syn1deg/temporal/power_syn1deg_daily_temporal_lst.zarr`, public, no key) | `CLOUD_AMT_DAY` daytime cloud amount (%), `ALLSKY_SFC_SW_DWN` surface sunlight (W/m²), `ALLSKY_SFC_UV_INDEX` UV index (24 h mean) | 2001-01-01 to 2025-12-31, local solar time | 1° × 1° latitude/longitude, WGS 84 | 2026-12-28 |
| Same store, hourly | `ALLSKY_SFC_UV_INDEX`, 12 test cells, 2019 | 2019 | 1° | 2026-12-28 |
| Natural Earth 5.1 | 1:50m land, ocean, country and state lines, lakes; 1:10m populated places | n/a | 1:50m / 1:10m | 2026-12-28 |

## Definitions

- **Clear day:** daytime cloud amount ≤ 30% (0 to 3 tenths, U.S. National Weather Service sky-cover convention).
- **Partly cloudy day:** > 30% and ≤ 70% (4 to 7 tenths).
- **Cloudy day:** > 70% (8 to 10 tenths).
- **Sunny day:** clear or partly cloudy.
- **Vitamin D day:** estimated midday UV index ≥ 3, clouds included.
- **Vitamin D winter:** months in which fewer than one day in four is a vitamin D day.
- **Solar energy:** mean `ALLSKY_SFC_SW_DWN` × 24 / 1000, in kWh/m²/day (peak sun hours).

All values are 25-year means (2001 to 2025) of monthly day counts.

## Steps

1. `01_fetch_power.py` reads the daily cube in 10° latitude bands and counts, for each of 300 months, the days at or under each cloud threshold, plus mean sunlight. Output `data/monthly_counts.npz`.
2. `03_uv_peak_check.py` defines the daily-mean to midday UV conversion and tests it against hourly data.
   Midday UV = daily mean × R, where R = (peak hourly mean ÷ 24 h mean) of cos(solar zenith)^2.95 for that latitude and day of year.
   Result on 12 cells × 365 days: bias +0.01 UV index, mean absolute error 0.23, 98.5% of days classified the same at the UV 3 threshold, yearly counts within 7 days at every cell. The exponent was fitted to remove bias; clear-sky theory gives about 2.4.
3. `04_fetch_uv.py` applies the conversion to all cells and counts days with midday UV ≥ 3 by month. Output `data/monthly_uv.npz`.
4. `02_build_web_data.py <out_dir>` averages the 25 years and writes the web files:
   - `sun.bin.gz`: 76 layers of 180 × 360 unsigned bytes, south to north, west to east. Layers 0 to 11 clear days × 8 (Jan to Dec), 12 to 23 sunny days × 8, 24 to 35 days with daylight × 8, 36 to 47 kWh/m²/day × 20, 48 to 59 vitamin D days × 8, 60 to 71 mean midday UV × 12, 72 standard deviation of yearly sunny days × 4, 73 the same for clear days, 74 (signed) mean sunny days 2018 to 2025 minus 2001 to 2017, 75 land fraction × 255.
   - `cities.json`: Natural Earth places with 20,000+ people.
   - `ocean`, `coast`, `borders`, `states`, `lakes` GeoJSON, simplified to 0.01° to 0.02°.

Requirements: Python 3.11+, xarray, zarr, fsspec, aiohttp, numpy, geopandas, shapely, rasterio. Run from a folder with Natural Earth GeoJSON in `dl/ne/`.

## Checkpoints

Cell 32° to 33° N, 111° to 110° W (Tucson): about 300 sunny days a year (210 clear, 91 partly cloudy) and 65 cloudy; 340 vitamin D days; 5.8 kWh/m²/day. Land-area-weighted world mean: 210 sunny days, 110 clear days.

## Checks done

- Midday UV estimate against hourly UV (above).
- Boston's vitamin D winter comes out as November to February, the months measured by Webb, Kline and Holick (1988).
- Clear + partly cloudy + cloudy = days with daylight in every cell; months sum to the year.
- Regional year-by-year series inspected for breaks.

## Known limits

- 1° cells (about 69 miles north to south) average coast, valley and mountain together. City values are the value of the cell the city is in.
- Satellite cloud amount includes thin high cloud a person might not call cloudy.
- The record is not homogeneous. Step changes of 20 to 40 sunny days a year appear over the Indian Ocean and Madagascar (2017), the tropical east Atlantic (2004), the west Atlantic (2018) and the Amazon (about 2010), matching geostationary satellite replacements. A trend layer was built and rejected for this reason. Layer 74 flags affected cells; the page warns where it exceeds 20 days. A faint seam near 40° W is the boundary between two satellites' fields of view.
- Poleward of about 67°, days without daylight have no daytime cloud value and are not counted in any class.
- The comparison with NOAA station counts of clear, partly cloudy and cloudy days (Comparative Climatic Data) has not been run yet.
- Vitamin D days describe available UV, not what a person makes. Not medical advice.

## Map

MapLibre GL JS 5.24 (vendored), globe (vertical perspective) or Web Mercator view. The grid is painted to a 1440 × 1440 canvas in Web Mercator rows in the browser (bilinear between cell centers, or nearest cell with "Smooth" off) and draped as a canvas source; cells poleward of 85° are drawn as polygons. Color ramps: cividis (sky and solar) and plasma (vitamin D), both perceptually ordered and readable with color-vision deficiency. Scale bar in miles, true at the center of the view.

Pensador Solutions LLC, Tucson, Arizona. Built with Claude (Anthropic). December 2026.
