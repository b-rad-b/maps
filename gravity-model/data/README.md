# Data notes

Coordinates are WGS 84 (EPSG:4326). Areas were measured in UTM zone 12 North (EPSG:32612). Study area: longitude -111.35 to -110.55, latitude 31.80 to 32.62 (Marana to Vail, Green Valley to Catalina).

| File | Rows | Source |
|---|---|---|
| `neighborhoods.csv` | 710 block groups, 441,786 households | US Census Bureau, ACS 2020–24 table B19001; points are the 2020 centers of population |
| `stores.csv` | 109 | USDA SNAP Retailer Locator (updated Dec. 17, 2026), types Supermarket and Super Store; positions and building outlines from Overture Maps, release 2026-10-21 |
| `drive_times.csv.gz` | 79,520 pairs (109 stores + 3 sites) | Valhalla on Overture roads |
| `candidate_sites.csv` | 3 | Pima County parcels (Oct. 2026), land use code 002x (vacant commercial) |
| `neighborhoods.geojson`, `freeways.geojson`, `arizona.geojson` | | US Census Bureau, TIGER 2024 and cartographic boundaries 2023, simplified |

## Numbers typed into the notebook

- **Spending per household** is food at home by income quintile, BLS Consumer Expenditure Survey 2024. The three lower quintiles ($3,843, $4,952, $5,820) are BLS figures as shown on FRED. The highest ($9,336) comes from a secondary site citing BLS. The fourth ($7,169) was worked out so that the five average to the published $6,224 for all households. The BLS table itself could not be opened when this was built; check these against it before publishing.
- **Income bands** only approximate the quintiles, whose 2024 cutoffs are $29,932, $57,452, $94,511 and $155,925. The bands used are $30,000, $60,000, $100,000 and $150,000.
- **3.8 miles** is the average distance to a household's usual grocery store in USDA's FoodAPS survey (2012–13), national, rural areas included.

## Limits

- **Store sizes.** 89 are the footprint of the building at the store's location. 19 are estimates (`size_source`), mostly where the store is part of a longer shopping strip. One is from a press release. Footprints ignore upper floors and can include space that isn't the store's.
- **Grocery share** (35% of a Supercenter, 40% of a warehouse club, 15% of a Target) is a judgment, not a published figure.
- **Left out:** small specialty and meat markets, the Davis-Monthan commissary and the base's own neighborhood, dollar stores, convenience stores, online orders. All spending therefore goes to the 109 stores, which overstates their sales.
- **Added by hand:** the Fry's at 11350 W Tangerine Rd in Marana. USDA lists it as a convenience store.
- **Drive times** have no traffic or signal delay. On 25 pairs checked against Mapbox, the median distance was 3% longer and the median time 26% shorter.
- **The edge.** Stores and shoppers just outside the study area are missing, so results near its edge are weaker.
- People also shop from work and on the way home. This model starts every trip at home.

## Rebuild

`build/build_data.py`, then `build/build_map_layers.py`, then `build/constants.py` (updates the numbers in `checks.py`). Each file's first lines list its inputs.
