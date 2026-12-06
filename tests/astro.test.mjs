// Checks the astronomy helpers against published worked examples.
import { precessionMatrix, applyMat, unitVec, toRaDec, refractionDeg } from '../web/astro.js';
const DEG = Math.PI / 180;
let fail = 0;
const check = (name, got, want, tol) => { const ok = Math.abs(got - want) <= tol; if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: got ${got.toFixed(6)}, want ${want} (tol ${tol})`); };

// Meeus, Astronomical Algorithms (2nd ed.), Example 21.b: theta Persei, J2000 -> 2028 Nov 13.19 TD (JD 2462088.69).
// Input already includes proper motion: alpha0 = 41.054063 deg, delta0 = 49.227750 deg.
// Published result: alpha = 41.547214 deg, delta = 49.348483 deg.
const P = precessionMatrix(2462088.69);
const [ra, dec] = toRaDec(applyMat(P, unitVec(41.054063 * DEG, 49.227750 * DEG)));
check('Meeus 21.b RA (deg)', ra / DEG, 41.547214, 0.000005);
check('Meeus 21.b Dec (deg)', dec / DEG, 49.348483, 0.000005);

// Refraction: Saemundsson formula gives ~0.48 deg at the true horizon and ~1 arcmin at 45 deg (Meeus ch. 16).
check('refraction at 0 deg (deg)', refractionDeg(0), 0.4806, 0.003);
check('refraction at 45 deg (arcmin)', refractionDeg(45) * 60, 1.02, 0.03);

// Sun: Meeus Example 25.a, 1992 Oct 13 0h TD (JD 2448908.5): apparent RA 198.38083 deg, Dec -7.78507 deg, R 0.99766 AU.
import { lookFromOrientation } from '../web/orient.js';
import { planetsInSky } from '../web/solar.js';
import { sunPosition, moonPosition } from '../web/solar.js';
const s = sunPosition(2448908.5);
check('Sun RA 25.a (deg)', s.ra / DEG, 198.38083, 0.02);
check('Sun Dec 25.a (deg)', s.dec / DEG, -7.78507, 0.02);
check('Sun distance 25.a (AU)', s.distKm / 149597870.7, 0.99766, 0.0001);
// Moon: Meeus Example 47.a, 1992 Apr 12 0h TD (JD 2448724.5): lon 133.162655, lat -3.229126, dist 368409.7 km, RA 134.688470, Dec 13.768368.
const m = moonPosition(2448724.5);
check('Moon lon 47.a (deg)', m.lon, 133.162655, 0.25);
check('Moon lat 47.a (deg)', m.lat, -3.229126, 0.1);
check('Moon dist 47.a (km)', m.distKm, 368409.7, 1200);
check('Moon RA 47.a (deg)', m.ra / DEG, 134.688470, 0.25);
check('Moon Dec 47.a (deg)', m.dec / DEG, 13.768368, 0.15);
// Libration: Meeus Example 53.a (same instant) gives optical l' = -1.206, b' = +4.194 deg; our truncated Moon series is good to about 0.1 deg in longitude.
check("Moon libration l' 53.a (deg)", m.libL, -1.206, 0.15);
check("Moon libration b' 53.a (deg)", m.libB, 4.194, 0.05);
// Phase: Meeus Example 48.a gives illuminated fraction k = 0.6786 for 1992 Apr 12 0h TD.
check('Moon illuminated fraction 48.a', m.illum, 0.6786, 0.01);
// Real new/full moons (USNO): full moon 2024-01-25 17:54 UT, new moon 2024-01-11 11:57 UT.
check('Full moon 2024-01-25 17:54 UT', moonPosition(2460334.5 + 17.9 / 24).illum, 1, 0.01);
check('New moon 2024-01-11 11:57 UT', moonPosition(2460320.5 + 11.95 / 24).illum, 0, 0.01);

// Planets (Standish elements): Earth's heliocentric longitude and distance must agree with the Sun's geocentric position from
// Meeus ch. 25 (an independent method): longitude = Sun longitude + 180 deg. Checked at J2000, 1969-07-21 and 2024-06-01.
import { planetPositions } from '../web/solar.js';
for (const jd of [2451545.0, 2440423.0, 2460462.5]) {
  const e = planetPositions(jd).Earth.xyz, sunL = (sunPosition(jd).lon + 180) % 360;
  const lonE = (Math.atan2(e[1], e[0]) / DEG + 360) % 360, dl = Math.abs(((lonE - sunL + 540) % 360) - 180);
  check(`Earth helio longitude vs Sun, JD ${jd} (deg diff; Sun's is of date, Standish's J2000, up to ~0.4 deg of precession)`, dl, 0, 0.45);
  check(`Earth distance vs Sun, JD ${jd} (AU)`, Math.hypot(...e), sunPosition(jd).distKm / 149597870.7, 0.0005);
}
// Earth's orbital speed (vis-viva from the elements): independent references.
// (1) astropy 'builtin' ephemeris, Earth-Moon barycentre relative to the Sun, speeds in km/s, run once and pasted here.
import { orbitalSpeedKmS } from '../web/solar.js';
const REF = [[2451545, 30.2861], [2460311.5, 30.2858], [2460500.5, 29.2925], [2460800, 29.5363], [2447000, 29.3140], [2433000, 29.8669], [2469000, 29.8731]];
for (const [jd, v] of REF) check(`Earth speed JD ${jd} vs astropy (km/s)`, orbitalSpeedKmS('Earth', jd).speed, v, 0.01);
// (2) the textbook range: perihelion ~30.29 km/s (early Jan), aphelion ~29.29 km/s (early Jul), mean ~29.78 km/s.
check('Earth speed at perihelion, 2024-01-03 (km/s)', orbitalSpeedKmS('Earth', 2460311.5).speed, 30.29, 0.03);
check('Earth speed at aphelion, 2024-07-05 (km/s)', orbitalSpeedKmS('Earth', 2460496.5).speed, 29.29, 0.03);
// (3) independent of the formula: speed from the change of position over 2 hours.
for (const jd of [2451545, 2460800]) {
  const a = planetPositions(jd - 1 / 24).Earth.xyz, b = planetPositions(jd + 1 / 24).Earth.xyz;
  check(`Earth speed vs finite difference of positions, JD ${jd} (km/s)`, orbitalSpeedKmS('Earth', jd).speed, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 149597870.7 / 7200, 0.01);
}
// Globe: the point where the Sun is overhead. June solstice 2024 (2024-06-20 20:51 UTC): latitude = obliquity 23.44 deg.
// 2024-01-01 12:00 UTC: declination about -23.0 deg and equation of time about -3.1 min (sundial slow), so the Sun is still
// 3.1 min of time = 0.78 deg east of Greenwich's meridian (values from the usual almanac tables, to ~0.1 deg).
import { subSolarPoint, gmstDeg } from '../web/solar.js';
const jdOf = (iso) => Date.parse(iso) / 86400000 + 2440587.5;
check('Sub-solar latitude, 2024 June solstice (deg)', subSolarPoint(jdOf('2024-06-20T20:51:00Z')).latDeg, 23.44, 0.03);
check('Sub-solar latitude, 2024-01-01 12:00 UTC (deg)', subSolarPoint(jdOf('2024-01-01T12:00:00Z')).latDeg, -23.0, 0.1);
check('Sub-solar longitude, 2024-01-01 12:00 UTC (deg east)', subSolarPoint(jdOf('2024-01-01T12:00:00Z')).lonDeg, 0.78, 0.15);
// Sidereal rate: Earth turns 360.98564736629 deg per solar day = 15.0411 deg per hour (sidereal day 23 h 56 min 4.09 s).
check('Sidereal rotation per hour (deg)', (gmstDeg(2451545.0 + 1 / 24) - gmstDeg(2451545.0) + 360) % 360, 15.0411, 0.0001);
// Air mass, Kasten & Young 1989 table: 38.0 at the horizon, 5.60 at 10 deg, 2.00 at 30 deg, 1.41 at 45 deg, 1.15 at 60 deg, 1.00 at the zenith.
import { airmass } from '../web/astro.js';
for (const [h, x, tol] of [[0, 38.0, 0.2], [10, 5.60, 0.05], [30, 2.00, 0.01], [45, 1.41, 0.01], [60, 1.15, 0.01], [90, 1.0, 0.001]]) check(`air mass at ${h} deg`, airmass(h), x, tol);
// sky model: blue zenith by day, sunrise orange at the horizon, redder as the Sun sinks, brighter toward the Sun
{
  const { skyRadiance } = await import('../web/skymodel.js');
  const ck = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail++; };
  const z = skyRadiance(45, 90, 90), a = skyRadiance(2, 3, 90), b = skyRadiance(0, 3, 90);
  ck('sky model: zenith blue > green > red at Sun 45 deg', z[2] > z[1] && z[1] > z[0]);
  ck('sky model: horizon at Sun 0 deg is orange (r > g > b)', b[0] > b[1] && b[1] > b[2]);
  ck('sky model: horizon redder at 0 deg than at 2 deg (b/r falls)', b[2] / b[0] < a[2] / a[0]);
  ck('sky model: brighter toward the Sun than away from it', skyRadiance(30, 20, 10)[1] > skyRadiance(30, 20, 150)[1]);
  ck('sky model: all values in 0..1', [z, a, b].flat().every((x) => x >= 0 && x <= 1));
}
// Moon phase times, USNO 2024 January: last quarter 4th 03:30 UT, new 11th 11:57, first quarter 18th 03:53, full 25th 17:54
{
  const { phaseTime } = await import('../web/moonphase.js');
  const jd0 = 2460310.5; // 2024-01-01 0h UT
  for (const [n, deg, day] of [['last quarter', 270, 4 + 3.5 / 24], ['new', 0, 11 + 11.95 / 24], ['first quarter', 90, 18 + 3.883 / 24], ['full', 180, 25 + 17.9 / 24]]) {
    const t = phaseTime(jd0, deg, 1) - jd0 + 1, dev = (t - day) * 24;
    console.log((Math.abs(dev) < 0.7 ? 'PASS ' : 'FAIL ') + `moon phase time ${n}: ${dev.toFixed(2)} h from USNO`); if (Math.abs(dev) >= 0.7) fail++;
  }
}

// Phone orientation: upright, facing north (beta 90, gamma 0, alpha 0) looks at the horizon, north; alpha 90 (turned counter-clockwise) faces west;
// flat on its back (beta 0) the camera looks straight down; tilted back to point at the zenith (beta 180) looks straight up.
{ const n = lookFromOrientation(0, 90, 0), w = lookFromOrientation(90, 90, 0), dn = lookFromOrientation(0, 0, 0), up = lookFromOrientation(0, 180, 0);
  check('phone upright north: yaw (deg)', n.yawDeg > 180 ? n.yawDeg - 360 : n.yawDeg, 0, 0.01); check('phone upright north: pitch', n.pitchDeg, 0, 0.01);
  check('phone alpha 90: yaw west (deg)', w.yawDeg, 270, 0.01);
  check('phone flat: pitch down', dn.pitchDeg, -90, 0.01); check('phone to zenith: pitch', up.pitchDeg, 90, 0.01); }
// Planets in the sky: Meeus Example 33.a, Venus on 1992 Dec 20 0h TD (JD 2448976.5): apparent RA 21h04m41.454s = 316.1727 deg, Dec -18 53' 16.9\" = -18.8880 deg
// (ours is mean J2000 precessed to the date, no aberration or nutation, so allow 0.05 deg). Venus was about magnitude -4.2 then.
{ const jd = 2448976.5, v = planetsInSky(jd).find((q) => q.name === 'Venus'), [ra, dec] = toRaDec(applyMat(precessionMatrix(jd), unitVec(v.ra, v.dec)));
  check('Venus RA 33.a (deg)', ra / DEG, 316.1727, 0.05); check('Venus Dec 33.a (deg)', dec / DEG, -18.8880, 0.05); check('Venus magnitude Dec 1992', v.mag, -4.2, 0.4); }
import { cometHelio, cometsInSky } from '../web/solar.js';
const ok = (n, c) => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}`); };
{ // comets: Kepler solver self-consistency
  const halley = { name: 'Halley', e: 0.96714, q: 0.5857, i: 162.26, om: 58.42, w: 111.33, tp: 2446467.4, M1: 5.5, K1: 8 };
  const a = halley.q / (1 - halley.e), P = 2 * Math.PI * Math.sqrt(a ** 3) / 0.01720209895;
  const rp = cometHelio(halley, halley.tp).r, rP = cometHelio(halley, halley.tp + P).r, rA = cometHelio(halley, halley.tp + P / 2).r;
  ok('comet r at perihelion = q', Math.abs(rp - halley.q) < 1e-9); ok('comet returns after one period', Math.abs(rP - halley.q) < 1e-6); ok('comet aphelion = a(1+e)', Math.abs(rA - a * (1 + halley.e)) < 1e-6);
  const par = { e: 1, q: 1, i: 0, om: 0, w: 0, tp: 0 }, hyp = { e: 1.2, q: 1, i: 0, om: 0, w: 0, tp: 0 };
  ok('parabola: true anomaly 90 deg (r = 2 q) 109.62 d after perihelion', Math.abs(cometHelio(par, 109.6217).r - 2) < 1e-3 && cometHelio(par, 0).r === 1);
  const r1 = cometHelio(hyp, 100).r, rr = cometHelio(hyp, -100).r; ok('hyperbola symmetric about perihelion', Math.abs(r1 - rr) < 1e-9 && r1 > 1);
  const c = cometsInSky([halley], 2446467.4)[0]; ok('Halley 1986 perihelion distance and sky position finite', Math.abs(c.rAU - 0.5857) < 1e-6 && isFinite(c.ra) && isFinite(c.dec) && c.mag > 0 && c.mag < 15);
}


// Jupiter and Saturn, heliocentric longitude and distance against JPL Horizons (DE441), 61 dates each across 1800-2050.
{
  const { readFileSync } = await import('node:fs'), { planetPositions } = await import('../web/solar.js');
  const ref = JSON.parse(readFileSync(new URL('./fixtures/jupsat.json', import.meta.url), 'utf8')).rows;
  for (const [name, tolLon, tolR] of [['Jupiter', 0.05, 0.01], ['Saturn', 0.06, 0.02]]) {
    let worstL = 0, worstR = 0;
    for (const [jd, x, y, z] of ref[name]) {
      const m = planetPositions(jd)[name].xyz; let dl = Math.atan2(y, x) - Math.atan2(m[1], m[0]); dl = Math.atan2(Math.sin(dl), Math.cos(dl));
      worstL = Math.max(worstL, Math.abs(dl) / DEG); worstR = Math.max(worstR, Math.abs(Math.hypot(x, y, z) / 149597870.7 - Math.hypot(...m)));
    }
    check(`${name} heliocentric longitude, worst of 61 dates (deg)`, worstL, 0, tolLon);
    check(`${name} distance from the Sun, worst of 61 dates (AU)`, worstR, 0, tolR);
  }
}
process.exit(fail ? 1 : 0);
