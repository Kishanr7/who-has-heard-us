# Changelog

All notable changes. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions: [SemVer](https://semver.org/).

## [0.1.0] - 2026-12-02

First prototype.

### Added
- Your-sky view: the real night sky for your location and time, true star colours, constellation lines, horizon refraction and precession to the current date.
- Tap any star: type in plain words, distance with its measured uncertainty, what the distance means, and a timeline of when each event reaches it.
- From-above view: every star within 130 light-years in 3D, with the signal's sphere growing over time and planet systems ringed.
- Events: 1936 Berlin Olympics TV, the Moon landing, the Beatles beamed to Polaris, and your birthday, each with sources.
- Streamed Gaia DR3 star tiles (first layer, G 6 to 10: 472,690 stars), loaded by view and zoom.
- Data pipeline: Gaia Catalogue of Nearby Stars, Hipparcos, HYG names, NASA Exoplanet Archive, Earth transit zone, Gaia colours and white-dwarf flags, double-star companions, curated Polaris distance.
- Tests: precession against Meeus Example 21.b, refraction; distance validation against reference values.
