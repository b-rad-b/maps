# Brand white-space studies

Independent, public-data studies of where a specific brand still has room to grow. None of them is affiliated with, or commissioned by, the brand named. Each one is the kind of map a franchisor's development team, or a franchisee choosing a territory, would look at before a broker search starts.

| Folder | Question | Area |
|---|---|---|
| `sprouts/` | Where could the next Sprouts go? | Arizona, Nevada, New Mexico, Southern California |
| `the-joint/` | Where is there room for another walk-in chiropractic clinic? | Same four-state area |
| `optimyze/` | Where should the next recovery studio go in metro Phoenix? | Maricopa and Pinal counties, Arizona |
| `eegees/` | Where is eegee's full, and where is there room to grow? | Pima, Pinal and Maricopa counties, Arizona |

The first study, `../coffee-white-space/`, used the same pipeline for a hypothetical drive-thru coffee brand.

## How it works

1. **Aggregate in Wherobots Cloud** (Apache Sedona spatial SQL, smallest runtime). `_lib/stages.sql` holds the queries. Each one reads the Wherobots Open Data catalog in place and returns one table at H3 resolution 8 (about 0.74 km² per hexagon):
   - `pop8`: Census 2020 population from the 500 m grid.
   - `acs8`: households, households earning $100K+ and $150K+, adults with a bachelor's degree, and adults aged 25 to 64. These come from American Community Survey 2020–2024 tract estimates, spread over the 500 m grid cells in proportion to population.
   - `places8`, `roads8`, `bldg8`: Overture places, arterial road kilometres and building footprints per hexagon.
   - `brandplaces`: every Overture place that could be one of the brands, or one of their competitors.
   - `inc8`, `anchorplaces`, `qsrnail8` (The Joint only): ACS B19001 income brackets per hexagon, Overture grocery stores and named co-tenants, and Overture quick-service restaurants and nail salons per hexagon.
   - `fsqplaces`: the same chains from Foursquare Open Source Places. Overture alone had 20 of Arizona's roughly 50 Sprouts stores under that name, so the two sources are merged and records of one brand within 250 m of each other count as one store.
2. **Score each brand** with `_lib/build_brand.py` and the recipe in `_lib/brands.py`:
   - Candidate hexagons have at least 0.3 km of arterial road and a minimum market within the trade radius.
   - Trade-area sums use true distance between hexagon centres (3 miles, or 2 miles for eegee's).
   - **Demand** is a weighted sum of percentile ranks. The weights are in the recipe and on each page's legend.
   - **Openness** = 1 / (1 + w × competitors within the radius + 1 × the brand's own stores within the radius).
   - **Score** = 100 × demand × openness.
   - **Class:** *already here* (the brand has a store within the radius), *white space* (no store of the brand, and competitors at or below the recipe's threshold) or *contested* (the rest).
3. **Use the brand's own store list where it's public.** For Sprouts, The Joint and eegee's, the brand's stores come from its public store locator, read on 24 November 2026 (`_lib/stores/*.json`), because open data was off in both directions. It listed 45 eegee's where 23 are open, and it missed 29 of 244 Sprouts and 37 of 205 clinics of The Joint in the four states. Competitors still come from open data.
4. **Store by store (eegee's only).** For each store: residents within 2 miles, rival stores within 2 miles, the distance to the nearest sister store, and the share of its nearby residents who also live within 2 miles of another eegee's. It's a screen for which stores deserve a closer look, not a verdict on any store.
5. **Name the picks.** `_lib/cross_streets.py` asks Wherobots for the two main roads in each top hexagon and the city it falls in.
6. **Draw it.** `_lib/app.js` is one deck.gl page shared by every brand folder. Each folder holds only `index.html` and `data.js`. The basemap and the deck.gl and h3-js libraries are shared with `../coffee-white-space/`.

## Brand recipes

| | Sprouts | The Joint | Optimyze | eegee's |
|---|---|---|---|---|
| Own stores | sprouts.com store locator | thejoint.com clinic pages | The three studios (Overture + Foursquare) | eegees.com locations |
| Competitors | Whole Foods, Trader Joe's, Natural Grocers | Every other chiropractor | Cryotherapy, sauna, float, IV and recovery studios | Sonic, Dutch Bros, Bahama Buck's and sub chains |
| Demand | Households $100K+ (30%), share of households $100K+ (20%), share of adults with a degree (20%), people (15%), arterial road (15%) | People within 3 mi (30%), co-tenancy score (30%), fit of median household income to $50–100K (20%), adults 25–64 (10%), arterial road (10%) | Adults with a degree (25%) and their share (15%), households $150K+ (25%), adults 25–64 (20%), arterial road (15%) | People (40%), adults 25–64 (15%), places in the hexagon (20%), arterial road (25%), all within 2 mi |
| Minimum market | 40,000 people within 3 mi | 75,000 people and 25,000 households within 3 mi | 20,000 adults 25–64 within 3 mi | 20,000 people within 2 mi |
| White space when | No Sprouts and at most one competitor within 3 mi | No clinic within 3 mi and at most 2 other chiropractors per 10,000 working-age adults | No Optimyze and at most two recovery studios within 3 mi | No eegee's within 2 mi and at most 2 rival stores per 10,000 residents |

## The Joint: screened against its published criteria (rebuilt 4 December 2026)

The Joint publishes its site criteria at [thejoint.com/realestate](https://www.thejoint.com/realestate) and describes its co-tenancy at [thejointfranchise.com](https://www.thejointfranchise.com/research/makes-attractive-location/). This study is a public-data format sample screened against those pages. It uses no member or sales data, and the radius, weights and scoring below are the author's choices, not The Joint's.

- **Minimum market.** 75,000 people and 25,000 households within the radius (the published minimums). The published upper household figure, 40,000, is not used as a cap.
- **Radius: 3 miles.** The page gives no radius. Tested on the 205 clinics in the four states: at 3 miles the middle clinic has 109,000 people and 37,400 households, and 72% of clinics have 75,000+ people. At 5 miles the middle clinic has 261,800 people and 91,300 households, far above the published 25,000 to 40,000. Three miles is the radius at which the published numbers describe the existing clinics.
- **Income.** Median household income within 3 miles is estimated from ACS 2020–2024 table B19001: the 16 income brackets are spread to the 500 m population grid, summed over the radius, and the median is interpolated inside the bracket that holds the middle household. A hexagon gets full credit when the estimate is inside $50,000 to $100,000, fading in a straight line to zero at $25,000 and at $150,000.
- **Co-tenancy score (0 to 1)**, counted in the hexagon and the six that touch it (roughly 0.6 miles): 0.40 for a chain grocery store (list in `brands.py`, `GROCERS`), 0.30 × named co-tenant brands present (Starbucks, Chipotle, Orangetheory, Massage Envy, Target, HomeGoods, PetSmart; three or more count as full), 0.15 × quick-service restaurants (three or more count as full), 0.15 × nail salons (two or more count as full). All from Overture places with confidence 0.5 or higher.
- **Demand** = 0.30 × rank of people within 3 mi + 0.30 × co-tenancy + 0.20 × income fit + 0.10 × rank of adults 25–64 within 3 mi + 0.10 × rank of arterial road in the hexagon. Openness, score and classes are unchanged.
- **Result.** 10,318 hexagons meet the minimums (13,681 under the old 25,000-adults rule): 1,139 white space, 3,098 contested, 6,081 with a clinic within 3 miles.
- **Check against existing clinics.** 112 of the 205 clinics sit in a scored hexagon. Of those, 77% have a chain grocery store in the same or a touching hexagon (55% of all scored hexagons), and all have a named co-tenant, three or more quick-service restaurants and a nail salon (71%, 86% and 84% of all scored hexagons). The middle clinic hexagon is at the 69th percentile of demand. 51% of the 205 clinics have an estimated median income inside the published band, and the rest are above it.
- **Limits specific to this study.** Foursquare Open Source Places was no longer in the Wherobots catalog on 4 December 2026, so the grocery, co-tenant, quick-service and nail-salon layers are Overture only, and chain coverage is incomplete. "Dominant local grocery" is approximated by a list of chain names, not by sales. Daytime workers, square footage, frontage, end caps, visibility and parking are not in the screen.

## Limits

- **Competitor lists, and Optimyze's own studios, come from Overture and Foursquare open data and can be incomplete or out of date.** A missing store shows up as false white space, and a closed one hides real white space. The store-locator lists are a snapshot from 24 November 2026.
- Competitors are matched by Overture category and by name. The recovery-studio list is the least certain: the category is new and labelled inconsistently.
- Income, education and age are tract-level survey estimates spread by population, so they blur at the edges of tracts.
- Population is the 2020 Census. Fast-growing edges have more people now than shown.
- Scores rank hexagons against each other within one study. They are not sales forecasts, and scores from two studies can't be compared.
- A 2- or 3-mile circle stands in for a drive-time trade area. A site study would use real drive times, parcels, zoning, traffic counts, co-tenants and a visit.

Pensador Solutions, Tucson, Arizona, November 2026. The Joint study rebuilt December 2026.
