# Who Has Heard Us?

An interactive map of the real night sky that shows which stars Earth's broadcasts have already reached, and when the rest will hear us.

The signal from the day you were born has reached these stars: enter a birth date and see how many stars its TV and radar signals have passed, which well-known star they are passing now, and the sky turned to it. There is also a daily game, Daily Ping: one star a day, guess the year our first TV signal reached it.

Every TV and radar signal sent since the first TV broadcast in 1936 is still travelling outward at the speed of light (earlier AM radio mostly bounced off the ionosphere and never left). Pick a moment (the Moon landing, the 1936 Olympics on TV, the Beatles song NASA beamed at Polaris, or your birthday) and tap any star to see whether that signal has reached it yet, with honest error bars.

## What is in here

| Path | What it is |
| --- | --- |
| `web/` | The site: static HTML + JavaScript (three.js), no build step |
| `web/data/` | Generated star table, events (each with sources), constellations |
| `web/tiles/` | Generated Gaia star tiles, streamed by view and zoom |
| `pipeline/` | Python scripts that build the data from the catalogues |
| `tests/` | Astronomy checks against published worked examples |
| `sources/` | Downloaded catalogues (not committed, see below) |

## Run it locally

```
python -m http.server 8765 --directory web
```

Then open http://localhost:8765. Debug switches: `?nobloom` (no glow pass), `?drive` (timer-driven frames for automated checks).

## Rebuild the data

```
bash pipeline/fetch_catalogues.sh sources/catalogues
python -I pipeline/build_web_data.py sources/catalogues web/data/stars.json
python -I pipeline/fetch_gaia_sync.py sources/gaia L2 L3 D1 D2 D3   # one request at a time; be kind to GAVO
python -I pipeline/build_tiles.py sources/gaia sources/catalogues/gcns_45pc.tsv web/tiles L1 L2 L3
python -I pipeline/build_glow.py sources/gaia web/data
python -I pipeline/build_birthday_index.py web/data            # the small index behind the birthday screen and Daily Ping
```

## Checks

```
node tests/astro.test.mjs
python -I pipeline/validate_distances.py sources/catalogues
```

- Precession reproduces Meeus, *Astronomical Algorithms*, Example 21.b to 6 decimal places.
- Distances to well-known stars match references within 0.1% (Hipparcos bright binaries excepted).
- Stars currently in Earth's transit zone within 100 pc: 1,425 here vs 1,402 in Kaltenegger & Faherty 2021.

## Licence

The code is released under the MIT licence (see `LICENSE`). The data are not: each catalogue keeps its own licence, listed below. In particular the Gaia-derived files are non-commercial (CC BY-NC 3.0 IGO) and the HYG-derived files (`web/data/stars-hyg.json`, `web/data/birthday-hyg.json`) are ShareAlike (CC BY-SA 4.0).

## Data and credits

- Gaia DR3 (Gaia Collaboration, Vallenari et al. 2023, A&A 674, A1) and the Gaia Catalogue of Nearby Stars (Gaia Collaboration 2021), ESA/Gaia/DPAC: [CC BY-NC 3.0 IGO](https://www.cosmos.esa.int/web/gaia-users/license). Non-commercial use only; the sky tiles round positions, brightnesses and colours.
- Gaia EDR3 distances, Bailer-Jones et al. 2021, AJ 161, 147: CC BY 4.0 (stored in light-years).
- Hipparcos new reduction (van Leeuwen 2007), ESA.
- HYG Database v4.1 (astronexus): CC BY-SA 4.0. Every value taken or derived from HYG lives in its own file, `web/data/stars-hyg.json` (same licence), row for row with `stars.json`; the browser merges them. The birthday index follows the same split: `web/data/birthday-hyg.json` (CC BY-SA 4.0) holds only HYG values and `web/data/birthday.json` only the others. This keeps ShareAlike data apart from Gaia's NonCommercial data.
- NASA/JPL Small-Body Database (comet orbital elements, ssd-api.jpl.nasa.gov; a December 2026 snapshot, `web/data/comets.json`, fetched by `pipeline/fetch_comets.py`); NASA Exoplanet Archive; d3-celestial constellation data (Olaf Frohn, BSD-3-Clause); Earth transit zone after Kaltenegger & Faherty 2021, Nature 594, 505.
- Natural Earth 110m coastlines (public domain, naturalearthdata.com), rounded to 0.1 degree, for the Earth globe.
- Star images: ESO/M. Montargès et al. (eso2003a, Betelgeuse), ESO/K. Ohnaka (eso1726a, Antares), ALMA (ESO/NAOJ/NRAO)/W. Vlemmings et al. (eso2412b, R Doradus), all CC BY 4.0, cropped and reduced (`web/assets/star_*.jpg`).
- Moon surface: Clementine UVVIS 750 nm global albedo mosaic v2 (118 m per pixel; NASA/DoD Clementine, USGS Astrogeology Science Center via the Planetary Data System; listed as public domain), near side reprojected to a 2048 px disc by `pipeline/build_moon_albedo.py` (`web/assets/moon.jpg`); grayscale with a light warm tint added.
- Moon relief: NASA/GSFC Lunar Orbiter Laser Altimeter (LOLA) on the Lunar Reconnaissance Orbiter, global shape map `ldem_16` from the NASA Planetary Data System Geosciences Node (Smith et al. 2010, Geophysical Research Letters 37, L18204). NASA content is generally not subject to copyright in the US (NASA Images and Media Usage Guidelines). Only the baked slope picture `web/assets/moon_relief.png` is in the repository, built by `pipeline/build_moon_relief.py`.
- Mars surface: NASA/JPL/USGS Viking MDIM 2.1 colorized global mosaic (USGS Astrogeology, public domain), used from a reduced 1 km per pixel copy hosted on Wikimedia Commons (declared public domain, credited there to NASA/JPL/USGS), reduced again to 2048 x 1024 (`web/assets/mars.jpg`). Mars's pole and rotation: IAU/WGCCRE 2009 values as in NAIF's pck00008.
- Jupiter surface: NASA/JPL/Space Science Institute, "Cassini Best Maps of Jupiter, Cylindrical Map" (PIA07782, NASA Image and Video Library; images from Cassini's December 2000 flyby), reduced to 2048 x 1024 (`web/assets/jupiter.jpg`). JPL imagery is generally free to use with credit. Orientation: IAU/WGCCRE 2009 pole and System III rotation (NAIF pck00008). Saturn's pole is from the same source; its rings use tabulated ring radii and a schematic brightness.
- Saturn, Venus, Uranus and Neptune surfaces: Solar System Scope textures (solarsystemscope.com/textures; `2k_saturn`, `2k_venus_atmosphere`, `2k_uranus`, `2k_neptune`), CC BY 4.0, 2048 x 1024, based on NASA data; illustrative, not photographs (`web/assets/saturn.jpg`, `venus.jpg`, `uranus.jpg`, `neptune.jpg`). Spheres are lit from the Sun's true direction.
- Mercury surface: NASA/Johns Hopkins APL/Carnegie Institution MESSENGER MDIS global three-colour (MD3) mosaic (USGS Astrogeology; public domain), from a reduced 32 pixels per degree copy on Wikimedia Commons, reduced again to 2048 x 1024 (`web/assets/mercury.jpg`). Pole and rotation: IAU/WGCCRE 2009 (NAIF pck00008).
- Libraries: three.js (MIT). Moon and Sun positions use the Meeus series; planets use JPL's approximate Keplerian elements (E. M. Standish).
- This work is based in part on services provided by the GAVO data center (dc.g-vo.org).
