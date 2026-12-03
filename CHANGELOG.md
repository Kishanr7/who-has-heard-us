# Changelog

All notable changes. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions: [SemVer](https://semver.org/).

## [0.1.1] - 2026-12-03

Fixes from an audit of the live site.

### Fixed
- Polaris note: the Beatles' February 2008 transmission reaches Polaris between about 2454 and 2456 (445.5 to 448.0 light-years, 16th to 84th percentile of the Gaia distance of its companion), not "2453 to 2456".
- Bottom controls, star panel and credits no longer sit under the hosting badge; on phones "Data & credits" no longer covers the title.
- The site only requests star-tile layers and the glow map that are actually deployed (new `data/manifest.json`, written by `pipeline/write_manifest.py`); tile URLs carry the build id so updates are not hidden by caches.
- From-above view: the Earth transit zone is now a barely visible sheet instead of a large brown disc.
- Star, constellation and ring labels that would overlap another label are skipped; brighter stars win.

### Added
- Security headers (Content Security Policy, nosniff, referrer policy, no framing, permissions policy) and `noindex` until launch.
- Own SVG favicon and link-preview title and description.

 - 2026-12-02

First prototype.

### Added
- Your-sky view: the real night sky for your location and time, true star colours, constellation lines, horizon refraction and precession to the current date.
- Tap any star: type in plain words, distance with its measured uncertainty, what the distance means, and a timeline of when each event reaches it.
- From-above view: every star within 130 light-years in 3D, with the signal's sphere growing over time and planet systems ringed.
- Events: 1936 Berlin Olympics TV, the Moon landing, the Beatles beamed to Polaris, and your birthday, each with sources.
- Streamed Gaia DR3 star tiles (first layer, G 6 to 10: 472,690 stars), loaded by view and zoom.
- Data pipeline: Gaia Catalogue of Nearby Stars, Hipparcos, HYG names, NASA Exoplanet Archive, Earth transit zone, Gaia colours and white-dwarf flags, double-star companions, curated Polaris distance.
- Tests: precession against Meeus Example 21.b, refraction; distance validation against reference values.
