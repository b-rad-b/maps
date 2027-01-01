# Web GIS portfolio · Pensador Solutions

One real question per web GIS platform. Live at https://b-rad-b.github.io/maps/

| Folder / link | Platform | Status |
|---|---|---|
| `azt-border-to-vail/` | MapLibre GL JS | Live |
| `azt-border-to-patagonia/` | MapLibre GL JS | Live |
| `home-ranges/ealing/` | three.js | Live |
| `home-ranges/` | three.js + Python pipeline (home-range atlas, 49 places) | Live |
| `home-ranges/rita-ranch/` | three.js (public-data neighborhood map) | Live |
| `sunny-days/` | MapLibre GL JS 5 globe + Python (sunny days, vitamin D days, solar energy and the coldest and hottest day of the year worldwide from NASA POWER daily data; method in `sunny-days/method/`) | Live |
| `protomaps-southern-arizona/` | Protomaps / PMTiles + MapLibre GL JS (self-hosted basemap, no key) | Live |
| `trail/` | MapLibre GL JS + PMTiles PWA (Senda: offline trail map, hike log, desert planner) | Live |
| `coffee-white-space/` | Wherobots (Apache Sedona) + deck.gl | Live |
| `white-space/optimyze/`, `the-joint/`, `sprouts/` | Wherobots + deck.gl (brand recipes) | Live |
| `mapbox-new-spain/` | Mapbox GL JS 3 + Mapbox Studio style (historic route, 3D terrain) | Live |
| `gravity-model/` | Python notebook (Huff gravity model of Tucson grocery stores, written lesson by lesson) | In progress |
| Drive-thru coffee site selection | CARTO Builder | Building |
| Change Watch | ArcGIS Online / Experience Builder | Next |
| Beaver survey planning map | Felt | Planned |
| Drive the shortlist | Google Maps Platform | Planned |
| 80-acre land map | QGIS → qgis2web / Leaflet | Planned |

Self-hosted pieces are static folders with no build step (MapLibre GL JS 4.7.1, Lato, data bundled in the folder). Hosted-platform pieces (CARTO, ArcGIS Online, Felt) are linked from cards on the landing page. Browser API keys, when a piece needs one, are restricted to this site's URLs.

Home-range maps (`home-ranges/`) share one three.js app in `home-ranges/_lib/` (three.js 0.169 and IM Fell fonts vendored, MIT/OFL). Each city folder holds `index.html`, `data.js` and `texture.jpg`, built by `build_city.py` in the private project files from a city config, Swarm check-ins and Overture Maps. Only public places, a 3-level visit tier and the 95% home-range outline are published; no check-in points, dates, counts or core areas.

Coffee white space (`coffee-white-space/`) is a static deck.gl 9.1 page (deck.gl and h3-js vendored, MIT/Apache-2.0) with a bundled basemap (no tiles, no keys). The analysis ran in Wherobots Cloud; the SQL, notebook and method are in `coffee-white-space/method/`.

Brand white-space studies (`white-space/`) reuse the coffee pipeline as recipes: one shared deck.gl app in `white-space/_lib/`, one `data.js` per brand. They are independent public-data studies and are not affiliated with the brands. See `white-space/README.md`.

## License

All rights reserved, Pensador Solutions LLC. The code and maps here are published to view, not to reuse. Third-party libraries and data keep their own licenses and credits. See `LICENSE`.

The Mapbox piece (`mapbox-new-spain/`) loads Mapbox GL JS and tiles from Mapbox, so it needs a public token in `mapbox-new-spain/config.js`. Use one restricted to this site's URLs. `style.json` is the Studio style (Mapbox Standard import plus three research tilesets).
