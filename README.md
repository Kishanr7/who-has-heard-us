# Who Has Heard Us?

Enter a birth date to see how far a radio signal could have travelled since then. Watch the wave pass nearby stars in 3D, find a star in your sky, or follow the day and night boundary around Earth. Daily Ping asks when the televised Berlin Olympics opening could have reached a particular star: a 20 light-year clue, three guesses with later/earlier hints, how many years off each guess was once the round ends, a 3D replay of the signal crossing your guesses on its way to the star, a streak of days won in a row, and a link that lets a friend race your guesses on the same day's star.

## What “reached” means

The sphere represents a light-speed travel distance. Detection depends on the original transmitter, the direction of the signal and the sensitivity of the receiver. The [SETI Institute study](https://www.seti.org/news/earth-detecting-earth/) explains the differences between transmitters.

- We use the [Berlin Olympics opening](https://www.bundesarchiv.de/themen-entdecken/online-entdecken/themenbeitraege/die-olympischen-sommerspiele-1936-in-rundfunk-fernsehen-und-film/) on 1 August 1936 as a reference. Earlier television experiments existed. Birthdays before that day count from the reference.
- The timeline uses fractional calendar years, with noon UTC for dates that have no specified time. The Apollo 11 wave uses [Armstrong's first step](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029.pdf#page=118) on 21 July UTC. The lander touched down on 20 July. NASA's song to Polaris is a directed beam.
- The app counts a star when the signal clears the reported upper distance bound, or the central estimate if there is no interval. A possible reply requires twice the distance. Stars are held at their catalogue distances. Counts describe this catalogue, which is incomplete for faint stars.
- A birthday link includes only the year by default, with 1 July used for the calculation. Sharing the full date requires opting in. Location is optional. The text catalogue remains available if the 3D renderer cannot start.

## What is in here

| Path | What it is |
| --- | --- |
| `web/` | The site: static HTML + JavaScript (three.js), no build step |
| `web/data/` | Generated star table, events (each with sources), constellations |
| `web/tiles/` | Generated Gaia star tiles, streamed by view and zoom |
| `pipeline/` | Python scripts that build the data from the catalogues |
| `tests/` | Astronomy checks against published worked examples |
| `sources/` | Downloaded catalogues (not committed, see below) |

## Hosting

[Who Has Heard Us?](https://heard.kishanr7.com/) is a static site on Cloudflare Pages. Use the repository root, no framework or build command, and publish `web/`. The data is checked in. No Node runtime or environment variables are required to serve the site.

Keep the separate `netlify-redirect` branch out of `main`. Once the custom domain is live, point Netlify at that branch to redirect old links.

## Run it locally

```
python -m http.server 8765 --bind 127.0.0.1 --directory web
```

Then open http://localhost:8765. Debug switches: `?nobloom` (no glow pass), `?drive` (timer-driven frames for automated checks).

## Rebuild the data

```
bash pipeline/fetch_catalogues.sh sources/catalogues
python -I pipeline/build_web_data.py sources/catalogues web/data/stars.json
python -I pipeline/fetch_gaia_sync.py sources/gaia L2 L3 D1 D2 D3   # one request at a time; be kind to GAVO
python -I pipeline/build_tiles.py sources/gaia sources/catalogues/gcns_45pc.tsv web/tiles L1 L2 L3
python -I pipeline/build_glow.py sources/gaia web/data
python -I pipeline/build_bright_stars.py web/data              # Orbit Earth’s magnitude 6.5 background
python -I pipeline/build_birthday_index.py web/data            # the small index behind the birthday screen and Daily Ping
```

## Checks

```
npm ci
npx playwright install chromium webkit firefox
npm run test:full
python -I -X utf8 pipeline/validate_distances.py
```

See the [test guide](tests/README.md) for the reference datasets and limits. The distance check reads the same two catalogue files as the browser. A separate regression test compares the birthday index with every eligible distance and 33,006 dates through 12 December 2026.

## Earth imagery

The globe renders [Blue Marble topography and bathymetry](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/) from July 2004, [cloud imagery](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) and [2016 night lights](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) from NASA Earth Observatory. Only the illumination changes with the simulated time. Credits appear under Data & credits.

The Planets locator reuses the 3D Earth meshes. At close zoom, Orbit Earth switches to a daylight mosaic on the same sphere. [EOxCloudless](https://cloudless.eox.at/) by [EOX IT Services GmbH](https://eox.at/) (Contains modified Copernicus Sentinel data 2025), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). This [noncommercial use](https://cloudless.eox.at/documentation/license) relies on the public WGS84 WMTS. Only the requested map area is sent as tile indices to tiles.maps.eox.at. The source resolution is 10 m, not a positional accuracy guarantee. The imagery is reprojected on a sphere without terrain heights.

Select **3D streets** or start a new zoom-in gesture at the satellite limit to open [MapLibre GL JS](https://maplibre.org/) inside the viewer. The map uses [Mapterhorn terrain and credits](https://mapterhorn.com/attribution/), [OpenFreeMap](https://openfreemap.org/), [© OpenMapTiles](https://openmaptiles.org/), [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and the EOX mosaic above. The map providers receive tile requests for the viewed region. No API key or device location is required. Terrain uses an elevation model at 1× vertical scale. Buildings use mapped footprints and reported or estimated heights. This is an overhead map without photographic façades or street panoramas. Use the right mouse button to rotate and tilt or use the controls on the map. **Earth** or a new zoom-out gesture at minimum street zoom returns to the same location on the globe.

Three.js 0.160.0 and MapLibre GL JS 5.24.1 are served with their licenses from `web/vendor/`. When changing shared module exports, update the related import map versions, matching module preloads and the import map hash in `web/_headers` together.

The cover illustration in [orbit-dawn.webp](web/assets/orbit-dawn.webp) was made with the built-in image generation tool. The creative brief called for a wide, realistic orbital sunrise with city lights and a fine atmospheric rim at lower right, dark space for typography at left, a restrained Milky Way and no embedded labels. The signal rings and typography are rendered separately.

## Licence

The code is released under the MIT licence (see `LICENSE`). The data are not: each catalogue keeps its own licence, listed below. In particular the Gaia-derived files are non-commercial (CC BY-NC 3.0 IGO) and the HYG-derived files (`web/data/stars-hyg.json`, `web/data/birthday-hyg.json`) are ShareAlike (CC BY-SA 4.0).

## Data and credits

Open **Data & credits** from About or the sky panel, or add `?credits` to the site URL. The credits include source links, catalogue limits and a dated list of broadcasts.

- Gaia DR3 (Gaia Collaboration, Vallenari et al. 2023, A&A 674, A1) and the Gaia Catalogue of Nearby Stars (Gaia Collaboration 2021), ESA/Gaia/DPAC: [CC BY-NC 3.0 IGO](https://www.cosmos.esa.int/web/gaia-users/license). Non-commercial use only; the sky tiles round positions, brightnesses and colours.
- Gaia EDR3 distances, Bailer-Jones et al. 2021, AJ 161, 147: CC BY 4.0 (stored in light-years).
- Hipparcos new reduction (van Leeuwen 2007), ESA.
- HYG Database v4.1 (astronexus): CC BY-SA 4.0. Every value taken or derived from HYG lives in its own file, `web/data/stars-hyg.json` (same licence), row for row with `stars.json`; the browser merges them. The birthday index follows the same split: `web/data/birthday-hyg.json` (CC BY-SA 4.0) holds only HYG values and `web/data/birthday.json` only the others. Orbit Earth uses the same split in `bright-stars.json` and `bright-stars-hyg.json`. The rows contain only right ascension, declination and magnitude. This keeps ShareAlike data apart from Gaia's NonCommercial data.
- NASA/JPL Small-Body Database (comet orbital elements, ssd-api.jpl.nasa.gov; a December 2026 snapshot, `web/data/comets.json`, fetched by `pipeline/fetch_comets.py`); NASA Exoplanet Archive; d3-celestial constellation data (Olaf Frohn, BSD-3-Clause); Earth transit zone after Kaltenegger & Faherty 2021, Nature 594, 505.
- Star images: ESO/M. Montargès et al. (eso2003a, Betelgeuse), ESO/K. Ohnaka (eso1726a, Antares), ALMA (ESO/NAOJ/NRAO)/W. Vlemmings et al. (eso2412b, R Doradus), all CC BY 4.0, cropped and reduced (`web/assets/star_*.jpg`).
- Moon surface: Clementine UVVIS 750 nm global albedo mosaic v2 (118 m per pixel; NASA/DoD Clementine, USGS Astrogeology Science Center via the Planetary Data System; listed as public domain), near side reprojected to a 2048 px disc by `pipeline/build_moon_albedo.py` (`web/assets/moon.jpg`); grayscale with a light warm tint added.
- Moon relief: NASA/GSFC Lunar Orbiter Laser Altimeter (LOLA) on the Lunar Reconnaissance Orbiter, global shape map `ldem_16` from the NASA Planetary Data System Geosciences Node (Smith et al. 2010, Geophysical Research Letters 37, L18204). NASA content is generally not subject to copyright in the US (NASA Images and Media Usage Guidelines). Only the baked slope picture `web/assets/moon_relief.png` is in the repository, built by `pipeline/build_moon_relief.py`.
- Mars surface: NASA/JPL/USGS Viking MDIM 2.1 colorized global mosaic (USGS Astrogeology, public domain), used from a reduced 1 km per pixel copy hosted on Wikimedia Commons (declared public domain, credited there to NASA/JPL/USGS), reduced again to 2048 x 1024 (`web/assets/mars.jpg`). Mars's pole and rotation: IAU/WGCCRE 2009 values as in NAIF's pck00008.
- Jupiter surface: NASA/JPL/Space Science Institute, "Cassini Best Maps of Jupiter, Cylindrical Map" (PIA07782, NASA Image and Video Library; images from Cassini's December 2000 flyby), reduced to 2048 x 1024 (`web/assets/jupiter.jpg`). JPL imagery is generally free to use with credit. Orientation: IAU/WGCCRE 2009 pole and System III rotation (NAIF pck00008). Saturn's pole is from the same source; its rings use tabulated ring radii and a schematic brightness.
- Saturn, Venus, Uranus and Neptune surfaces: Solar System Scope textures (solarsystemscope.com/textures; `2k_saturn`, `2k_venus_atmosphere`, `2k_uranus`, `2k_neptune`), CC BY 4.0, 2048 x 1024, based on NASA data; illustrative, not photographs (`web/assets/saturn.jpg`, `venus.jpg`, `uranus.jpg`, `neptune.jpg`). Spheres are lit from the Sun's true direction.
- Mercury surface: NASA/Johns Hopkins APL/Carnegie Institution MESSENGER MDIS global three-colour (MD3) mosaic (USGS Astrogeology; public domain), from a reduced 32 pixels per degree copy on Wikimedia Commons, reduced again to 2048 x 1024 (`web/assets/mercury.jpg`). Pole and rotation: IAU/WGCCRE 2009 (NAIF pck00008).
- [Fraunces](web/assets/fonts/fraunces-OFL.txt) and [Nunito](web/assets/fonts/nunito-OFL.txt) are hosted locally as WOFF2 files from Google Fonts under the SIL Open Font License 1.1.
- Libraries include [Three.js](https://threejs.org/) (MIT) and [MapLibre GL JS](https://maplibre.org/). The d3-celestial [licence notice](web/d3-celestial-LICENSE.txt) accompanies its constellation data. Moon and Sun positions use the Meeus series; planets use JPL's approximate Keplerian elements (E. M. Standish).
- This work is based in part on services provided by the GAVO data center (dc.g-vo.org).
