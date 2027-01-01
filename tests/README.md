# Tests

One command runs everything: `node tests/run-all.mjs` (or `npm test`). It serves `web/` on a free port, runs each suite, and prints a summary.

```
node tests/run-all.mjs            all suites except the long screen-size sweep
node tests/run-all.mjs --unit     only the fast Node checks (no browser)
node tests/run-all.mjs --full     also the 27-size sweep in Chromium and WebKit
node tests/run-all.mjs --coverage collect line coverage from the Chromium runs and print which lines never ran
SUITES=geo,uat node tests/run-all.mjs     pick suites: unit, welcome, geo, uat, ui, sizes
SUITES=terrain-live node tests/run-all.mjs   check street zoom against live Mapterhorn tiles (network required, opt-in only)
PROFILES=desktop,pixel7,iphone13 ...      journeys: desktop, pixel7, iphone13, webkitDesktop, ipad, galaxyTab, firefoxDesktop
ONLY=pixel7-chrome,mac-safari ...         UI profile suite: pick devices by name
```

Use `npm ci` and `npx playwright install chromium webkit firefox`. Set `PW_DIR` only to use another installation. `OUT` selects a separate directory for screenshots. The reference files are local. Three.js and the fonts are served locally.

## What each suite proves

| Suite | What it checks | Against what |
| --- | --- | --- |
| `astro.test.mjs` | Sun, Moon, planets, precession, refraction, air mass, phases, orbital speed, phone orientation, comets | Meeus worked examples, USNO phase times, astropy, textbook values |
| `data.test.mjs` | Catalogue shape, curated distances, sky positions and individual planet names within 30 pc | NASA Exoplanet Archive, nearby Gaia parallaxes |
| `birthday.test.mjs`, `welcome.e2e.mjs` | Birthday counts, invalid links, keyboard navigation, narrow screens, Earth lighting and playback, failure recovery. On phones, without test mode: the sky opens on the birthday star after a long read, by day and by night, and the hint about faded controls comes once. Scripts that do not arrive, and a damaged crew log | Merged public catalogue, a fixed UTC clock and simulated load failures |
| `broadcasts.test.mjs` | Every listed broadcast has a real calendar day, a label, a blurb and an https source | the file itself |
| `flight.test.mjs` | The message-to-a-star film: timing, light-year counter, wrapping, movement and streak arithmetic | its own arithmetic |
| `nightwatch.test.mjs` | When a star can be seen: twilight, rise and set, star of the day schedule | US Naval Observatory twilight times, closed-form hour angle |
| `geo.e2e.mjs` | For 6 places and 4 moments: where the page puts the Sun, Moon, planets and stars (altitude and azimuth); the camera really points where it is told; Polaris stands as high as the latitude; the sky turns at 15.0411 degrees an hour; a wrong place is detected | JPL Horizons (`fixtures/horizons.json`) for Sun, Moon and planets; a second implementation (IAU 1976 precession, hour angle) for stars |
| `uat.e2e.mjs` | Journeys: first-visit intro, moment chips (distance and star counts recomputed from the catalogue), the beamed song's arrival years, star pages, every listed broadcast date, dates with none, "your day" facts, the shared picture (valid 1080 x 1440 PNG), date errors, the race (only moves forward), message-to-a-star card, Crew log persistence, views, Escape, keyboard | the data files, recomputed independently |
| `e2e-ui.mjs` | Layout audit (overlaps, covered or off-screen controls, tap areas under 44 px on touch screens), console errors, the live site's CSP, in ten device profiles | the page itself |
| `e2e-sizes.mjs` | The same layout audit at 27 sizes in two engines | the page itself |
| `orrery.test.mjs` | On small screens the first Planets view holds all eight planets, on 400 dates from 1900 to 2100 | three.js's own projection of the page's planet positions |
| `earth-nav.test.mjs` | Cursor and pinch anchoring, gesture boundaries, zoom limits, offline recovery and the bright star field | Unit sphere intersections and the published catalogue |
| `terrain.test.mjs`, `starball.test.mjs` | Terrain and star-ball sanity | published ranges |

`fixtures/fetch-references.mjs` downloads the reference data (NASA Exoplanet Archive, JPL Horizons, USNO) into `fixtures/`, for repeatable comparisons. Run `npm run refresh-references` only to update them; each file records its source and retrieval date.

## Tolerances are measured, not tuned

- Stars: 0.02 degrees allowed; measured worst case is under 0.0001 degrees (226 checks).
- Sun 0.05 (measured 0.006), Mercury, Venus and Mars 0.05 (measured under 0.02), Moon 0.3 (measured 0.051).
- Jupiter 0.15 and Saturn 0.2: the approximate orbit method (Standish mean elements) drifts by up to about 0.16 degrees for these two between 1950 and 2050. The test prints each body's worst separation on every run, so a worse result shows at once.
- Star counts: the page counts a star as passed only when the far end of its distance range (84th percentile) has been passed; the tests recompute exactly that.

The December 2026 archive snapshot has 316 hosts within 30 pc with visual magnitudes. Coordinate matching checks 531 planet names, grouping the unresolved TOI-2267 pair. NASA's [sy_pnum column](https://exoplanetarchive.ipac.caltech.edu/docs/API_TD_columns.html) counts an entire system and can repeat the same total for both stars in a binary.

Of these 316 entries, 310 agree with the archive's distance within 3% or three quoted standard errors. For GJ 273, GJ 411, Gl 725 B, GJ 3222, 7 CMa and VHS J125601.92-125723.9, the app uses the Gaia Catalogue of Nearby Stars parallax with a +0.017 mas correction. The suite independently checks these six calculations and still reports the archive differences.

## Coverage

`--coverage` records which characters of `web/*.js` ran in the Chromium tests (V8 precise coverage), merges the runs, and lists the line ranges that never ran. It measures execution, not correctness: a line that ran is not thereby right, which is what the reference comparisons above are for. WebKit and Firefox runs do not contribute coverage.

## Not covered here

- Real phones and tablets. The profiles use Playwright's device emulation (viewport, touch, user agent), not real hardware GPUs or browsers, so frame rate and memory on a low-end phone are untested.
- GitHub Actions runs on pull requests to main and by manual dispatch. Run the full size sweep locally.
- Firefox requires WebGL. CI probes for support before starting its Firefox job.
- CI splits the browser tests into eight jobs that run side by side (place and time; journeys on desktop and on phone; screens on phones and on desktops; WebKit journeys and screens; Firefox). The runners draw with software WebGL and are several times slower than a laptop, so one long job took most of an hour.
- The streamed Gaia star tiles are checked only for loading without errors, not star by star.

- `share.test.mjs`: the message link (round trip, odd and hostile input, link length), and the link previews of the home page and `/ping/`.
