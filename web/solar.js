// Low-precision Sun and Moon (Meeus, "Astronomical Algorithms" 2nd ed.: ch. 25 Sun, ch. 47 Moon truncated, ch. 48 phase).
// Stated accuracy: Sun position ~0.01 deg; Moon position ~0.2 deg (truncated series, about 0.1 deg typical), Moon distance ~0.3%,
// illuminated fraction within ~0.01 (1 percentage point). All results are for the equator/equinox of date; jd = Julian Date (UT ~ TT).
const DEG = Math.PI / 180, AU_KM = 149597870.7, R_SUN_KM = 695700, R_MOON_KM = 1737.4, R_EARTH_KM = 6378.137;
const sinD = (x) => Math.sin(x * DEG), cosD = (x) => Math.cos(x * DEG);
const norm = (x) => ((x % 360) + 360) % 360;
const obliquity = (T) => 23.439291 - 0.0130042 * T;

function toEquatorial(lamDeg, betaDeg, epsDeg) {
  const l = lamDeg * DEG, b = betaDeg * DEG, e = epsDeg * DEG;
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  return { ra: (ra + 2 * Math.PI) % (2 * Math.PI), dec };
}

export function sunPosition(jd) {
  const T = (jd - 2451545.0) / 36525;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T, M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const e = 0.016708634 - 0.000042037 * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sinD(M) + (0.019993 - 0.000101 * T) * sinD(2 * M) + 0.000289 * sinD(3 * M);
  const trueLon = L0 + C, v = M + C;
  const R = 1.000001018 * (1 - e * e) / (1 + e * cosD(v)); // AU
  const om = 125.04 - 1934.136 * T;
  const lam = trueLon - 0.00569 - 0.00478 * sinD(om); // apparent
  const eq = toEquatorial(lam, 0, obliquity(T) + 0.00256 * cosD(om));
  return { ...eq, lon: norm(lam), distKm: R * AU_KM, angRadius: Math.asin(R_SUN_KM / (R * AU_KM)) };
}

export function moonPosition(jd) {
  const T = (jd - 2451545.0) / 36525;
  const Lp = norm(218.3164477 + 481267.88123421 * T), D = norm(297.8501921 + 445267.1114034 * T);
  const M = norm(357.5291092 + 35999.0502909 * T), Mp = norm(134.9633964 + 477198.8675055 * T), F = norm(93.2720950 + 483202.0175233 * T);
  const lon = Lp + 6.288774 * sinD(Mp) + 1.274027 * sinD(2 * D - Mp) + 0.658314 * sinD(2 * D) + 0.213618 * sinD(2 * Mp)
    - 0.185116 * sinD(M) - 0.114332 * sinD(2 * F) + 0.058793 * sinD(2 * D - 2 * Mp) + 0.057066 * sinD(2 * D - M - Mp)
    + 0.053322 * sinD(2 * D + Mp) + 0.045758 * sinD(2 * D - M);
  const lat = 5.128122 * sinD(F) + 0.280602 * sinD(Mp + F) + 0.277693 * sinD(Mp - F) + 0.173237 * sinD(2 * D - F)
    + 0.055413 * sinD(2 * D - Mp + F) + 0.046271 * sinD(2 * D - Mp - F) + 0.032573 * sinD(2 * D + F);
  const distKm = 385000.56 - 20905.355 * cosD(Mp) - 3699.111 * cosD(2 * D - Mp) - 2955.968 * cosD(2 * D) - 569.925 * cosD(2 * Mp)
    + 48.888 * cosD(M) - 3.149 * cosD(2 * F) + 246.158 * cosD(2 * D - 2 * Mp) - 204.586 * cosD(2 * D - M)
    - 170.733 * cosD(2 * D + Mp) - 152.138 * cosD(2 * D - M - Mp);
  const eq = toEquatorial(lon, lat, obliquity(T));
  // optical libration (Meeus ch. 53, geocentric): selenographic longitude and latitude of the point facing Earth; physical libration (under 0.04 deg) and nutation ignored
  const Om = 125.0445479 - 1934.1362891 * T, Iinc = 1.54242, W = lon - Om;
  const A = Math.atan2(sinD(W) * cosD(lat) * cosD(Iinc) - sinD(lat) * sinD(Iinc), cosD(W) * cosD(lat)) / DEG;
  const libL = ((A - F + 540) % 360 + 360) % 360 - 180, libB = Math.asin(-sinD(W) * cosD(lat) * sinD(Iinc) - sinD(lat) * cosD(Iinc)) / DEG;
  // phase: elongation from the Sun, then phase angle i (Meeus ch. 48)
  const sun = sunPosition(jd), sLon = sun.lon;
  const cosPsi = cosD(lat) * cosD(lon - sLon), psi = Math.acos(Math.max(-1, Math.min(1, cosPsi)));
  const inc = Math.atan2(sun.distKm * Math.sin(psi), distKm - sun.distKm * Math.cos(psi));
  const illum = (1 + Math.cos(inc)) / 2;
  const waxing = norm(lon - sLon) < 180;
  return { ...eq, libL, libB, lon: norm(lon), lat, distKm, angRadius: Math.asin(R_MOON_KM / distKm), illum, waxing, elongationDeg: psi / DEG, earthAngRadius: Math.asin(R_EARTH_KM / distKm) };
}
export const MOON_PARALLAX_KM = R_EARTH_KM;
export function phaseName(illum, waxing) {
  if (illum < 0.02) return 'new moon';
  if (illum > 0.98) return 'full moon';
  if (illum > 0.45 && illum < 0.55) return waxing ? 'first quarter' : 'last quarter';
  return `${illum < 0.5 ? 'crescent' : 'gibbous'}, ${waxing ? 'waxing' : 'waning'}`;
}

// ---- Planets: JPL "Keplerian Elements for Approximate Positions of the Major Planets" (E.M. Standish), Table 1, valid 1800-2050.
// [a AU, a/cy, e, e/cy, I deg, I/cy, L deg, L/cy, long.peri deg, long.peri/cy, long.node deg, long.node/cy]. "Earth" is the Earth-Moon barycentre.
const ELEMENTS = {
  Mercury: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
  Venus: [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
  Earth: [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
  Mars: [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
  Jupiter: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
  Saturn: [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
  Uranus: [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.95427630, 0.40805281, 74.01692503, 0.04240589],
  Neptune: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664],
};
export const PLANET_NAMES = Object.keys(ELEMENTS);
// Jupiter and Saturn pull on each other (the "great inequality", period about 883 years), which the 1800-2050 elements above leave out and which
// shows as up to 0.14 deg (Jupiter) and 0.21 deg (Saturn) of longitude error against JPL's DE441. These are least-squares corrections to the mean longitude
// in degrees, fitted to monthly DE441 positions over 1800-2050 (largest remaining error 0.04 deg, see tests/geo.e2e.mjs). Order: constant, per century,
// then sin and cos of each argument: 2J-5S, J (x1, x2), S (x1, x2), J-S (x1, x2), J-2S, 2J-6S, with J and S the mean longitudes of the two planets.
const LONG_FIT = {
  Jupiter: [-0.0143838, 0.162499, -0.299327, -0.0166871, 0.000468278, 0.00131185, 0.000752319, -0.00044815, 0.00464881, -0.00218915, -0.0179378, 0.00893852, -0.0205528, 0.000207656, 0.0546948, -0.000901687, 0.0340102, -0.00582505, -0.0024529, 0.000733322],
  Saturn: [0.0527295, -0.358077, 0.698625, 0.0393707, 0.00115123, 0.000843041, -0.000943013, 0.0002758, 0.0110121, -0.0128367, -0.00896425, 0.00436653, 0.00302825, 0.00904335, -0.00880688, 0.000468481, -0.104653, 0.0248821, -0.00143199, 0.00797191],
};
function longFit(name, T) { // degrees to add to the mean longitude; the constant and linear parts stop growing outside the fitted years
  const c = LONG_FIT[name]; if (!c) return 0;
  const Tc = Math.max(-2, Math.min(0.5, T)), J = (34.39644051 + 3034.74612775 * T) * DEG, S = (49.95424423 + 1222.49362201 * T) * DEG;
  const A = [[2 * J - 5 * S, 1], [J, 1], [J, 2], [S, 1], [S, 2], [J - S, 1], [J - S, 2], [J - 2 * S, 1], [2 * J - 6 * S, 1]];
  let d = c[0] + c[1] * Tc, i = 2; for (const [a, k] of A) { d += c[i++] * Math.sin(k * a) + c[i++] * Math.cos(k * a); } return d;
}
export const LIGHT_AU_MIN = 8.316746; // light travel time for 1 AU in minutes (1 AU / c, IAU 2012 AU, c exact)
function orbitState(name, T, nu) { // nu: true anomaly if given, else from time; returns elements + position
  const k = ELEMENTS[name], el = (i) => k[i] + k[i + 1] * T;
  const a = el(0), e = el(2), I = el(4) * DEG, L = el(6) + longFit(name, T), wbar = el(8), node = el(10) * DEG;
  const w = (wbar - el(10)) * DEG;
  let M = norm(L - wbar) ; M = (M > 180 ? M - 360 : M) * DEG;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) E += (M - E + e * Math.sin(E)) / (1 - e * Math.cos(E));
  const at = (E_) => {
    const xp = a * (Math.cos(E_) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E_);
    const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(node), sO = Math.sin(node), cI = Math.cos(I), sI = Math.sin(I);
    return [(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp, (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp, (sw * sI) * xp + (cw * sI) * yp];
  };
  return { pos: at(E), at };
}
// Heliocentric ecliptic (J2000) position in AU for each planet at jd, plus a function giving points along its orbit.
export function planetPositions(jd) {
  const T = (jd - 2451545.0) / 36525, out = {};
  for (const n of PLANET_NAMES) { const s = orbitState(n, T); out[n] = { xyz: s.pos, a: ELEMENTS[n][0], orbit: (steps = 180) => Array.from({ length: steps + 1 }, (_, i) => s.at(i / steps * 2 * Math.PI)) }; }
  return out;
}
// Orbital speed by the vis-viva equation, v^2 = GM (2/r - 1/a), with r the heliocentric distance and a the semi-major axis from the
// same Standish elements. GM_sun = 1.3271244e20 m^3/s^2 (IAU 2015 nominal solar mass parameter); AU = 149597870700 m (IAU 2012).
// For "Earth" the elements describe the Earth-Moon barycentre; the Earth itself wobbles about that by up to ~12 m/s (the Moon's pull), not included.
const GM_SUN = 1.3271244e20, AU_M = 149597870700;
export function orbitalSpeedKmS(name, jd) {
  const T = (jd - 2451545.0) / 36525, k = ELEMENTS[name], a = k[0] + k[1] * T;
  const r = Math.hypot(...orbitState(name, T).pos);
  return { speed: Math.sqrt(GM_SUN * (2 / (r * AU_M) - 1 / (a * AU_M))) / 1000, r, a };
}
// Greenwich mean sidereal time (Meeus eq. 12.4 low-order form) in degrees, and the point on Earth where the Sun is overhead.
export const gmstDeg = (jd) => norm(280.46061837 + 360.98564736629 * (jd - 2451545.0));
export function subSolarPoint(jd) {
  const s = sunPosition(jd);
  const lon = norm(s.ra / DEG - gmstDeg(jd) + 180) - 180; // east positive
  return { latDeg: s.dec / DEG, lonDeg: lon };
}

// ---- Naked-eye planets as seen from Earth: geocentric J2000 RA/Dec and an approximate visual magnitude.
// Position: heliocentric ecliptic vectors from the Standish elements above (Earth = Earth-Moon barycentre, 4700 km off the Earth: under 0.01 deg for these planets),
// planet minus Earth, rotated to the equator (obliquity 23.4392911 deg). No light-time, aberration or nutation (together about 0.01 to 0.05 deg).
// Magnitude: V = V0 + 5 log10(r * delta) + phase term, with V0 and the phase terms from the Astronomical Almanac as given in Meeus ch. 41
// (Saturn's rings are ignored, which can change its brightness by about a magnitude; Uranus and Neptune use V0 -7.19 and -6.87 with no phase term, good to a few tenths).
const MAG_V0 = { Mercury: [-0.42, (i) => 0.0380 * i - 0.000273 * i * i + 0.000002 * i ** 3], Venus: [-4.40, (i) => 0.0009 * i + 0.000239 * i * i - 0.00000065 * i ** 3],
  Mars: [-1.52, (i) => 0.016 * i], Jupiter: [-9.40, (i) => 0.005 * i], Saturn: [-8.88, () => 0], Uranus: [-7.19, () => 0], Neptune: [-6.87, () => 0] };
export function planetsInSky(jd) {
  const P = planetPositions(jd), E = P.Earth.xyz, R = Math.hypot(...E), eps = 23.4392911 * DEG, out = [];
  for (const name of Object.keys(MAG_V0)) {
    const p = P[name].xyz, g = [p[0] - E[0], p[1] - E[1], p[2] - E[2]], delta = Math.hypot(...g), r = Math.hypot(...p);
    const x = g[0], y = g[1] * Math.cos(eps) - g[2] * Math.sin(eps), z = g[1] * Math.sin(eps) + g[2] * Math.cos(eps);
    const i = Math.acos(Math.max(-1, Math.min(1, (r * r + delta * delta - R * R) / (2 * r * delta)))) / DEG;
    out.push({ name, ra: ((Math.atan2(y, x) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), dec: Math.asin(z / delta), mag: MAG_V0[name][0] + 5 * Math.log10(r * delta) + MAG_V0[name][1](i), distAU: delta, sunEq: (() => { const q = [-p[0], -p[1], -p[2]], l = Math.hypot(...q); return [q[0] / l, (q[1] * Math.cos(eps) - q[2] * Math.sin(eps)) / l, (q[1] * Math.sin(eps) + q[2] * Math.cos(eps)) / l]; })() });
  }
  return out;
}

// Orientation of a planet: IAU/WGCCRE 2009 pole and prime meridian, the values in NAIF's pck00008 (Mercury's small periodic libration terms, under 0.01 degree, are left out; pole RA and Dec in degrees at J2000 with their rates per Julian
// century T; prime meridian W = W0 + Wd d with d in days from J2000; Jupiter's is System III). Returns the body-fixed x (prime meridian at W = 0), y and z (north pole)
// axes as unit vectors in J2000 equatorial coordinates: R = Rz(RA + 90) Rx(90 - Dec) Rz(W).
const POLES = { Uranus: [257.311, 0, -15.175, 0, 203.81, -501.1600928], Neptune: [299.36, 0, 43.46, 0, 249.978, 541.1397757], Venus: [272.76, 0, 67.16, 0, 160.20, -1.4813688], Mercury: [281.01, -0.033, 61.45, -0.005, 329.548, 6.1385025], Mars: [317.68143, -0.1061, 52.88650, -0.0609, 176.630, 350.89198226], Jupiter: [268.056595, -0.006499, 64.495303, 0.002413, 284.95, 870.5360000], Saturn: [40.589, -0.036, 83.537, -0.004, 38.90, 810.7939024] };
export function bodyAxes(name, jd) {
  const k = POLES[name], d = jd - 2451545.0, T = d / 36525, a = (k[0] + k[1] * T + 90) * DEG, b = (90 - (k[2] + k[3] * T)) * DEG, w = (k[4] + k[5] * d) * DEG;
  const Rz = (t) => [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0, 0, 1]], Rx = (t) => [[1, 0, 0], [0, Math.cos(t), -Math.sin(t)], [0, Math.sin(t), Math.cos(t)]];
  const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const R = mul(mul(Rz(a), Rx(b)), Rz(w));
  return { x: [R[0][0], R[1][0], R[2][0]], y: [R[0][1], R[1][1], R[2][1]], z: [R[0][2], R[1][2], R[2][2]] };
}
export const marsAxes = (jd) => bodyAxes('Mars', jd);

// ---- Comets: two-body (Kepler) motion from JPL Small-Body Database elements (ecliptic J2000; q, e, i, node, argument of perihelion, perihelion time tp).
// Planetary perturbations and non-gravitational forces are ignored, so positions are good to a fraction of a degree within a year or so of the element epoch and drift beyond that.
// Magnitude: the standard total-magnitude law m = M1 + 5 log10(delta) + K1 log10(r) (JPL's M1, K1). Comets brighten and fade unpredictably, so this is a rough guide, often off by a magnitude or more.
const GAUSS_K = 0.01720209895; // Gaussian gravitational constant, AU^1.5 / day
export function cometHelio(c, jd) { // heliocentric ecliptic J2000 position, AU
  const { e, q } = c, dt = jd - c.tp; let nu, r;
  if (Math.abs(e - 1) < 1e-6) { // parabola: Barker's equation
    const W = 1.5 * GAUSS_K * dt / Math.sqrt(2 * q ** 3), Y = Math.cbrt(W + Math.sqrt(W * W + 1)), s = Y - 1 / Y; nu = 2 * Math.atan(s); r = q * (1 + s * s);
  } else if (e < 1) {
    const a = q / (1 - e), M = ((GAUSS_K * dt / a ** 1.5) % (2 * Math.PI)), Mn = M > Math.PI ? M - 2 * Math.PI : M < -Math.PI ? M + 2 * Math.PI : M;
    let E = Math.abs(Mn) > 1 ? Math.sign(Mn) * Math.PI * 0.9 : Mn + e * Math.sin(Mn); // Newton's method on E - e sin E = M
    for (let k = 0; k < 60; k++) { const d = (E - e * Math.sin(E) - Mn) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-13) break; }
    nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)); r = a * (1 - e * Math.cos(E));
  } else { // hyperbola
    const a = q / (e - 1), M = GAUSS_K * dt / a ** 1.5; let H = Math.asinh(M / e);
    for (let k = 0; k < 80; k++) { const d = (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1); H -= d; if (Math.abs(d) < 1e-13) break; }
    nu = 2 * Math.atan2(Math.sqrt(e + 1) * Math.sinh(H / 2), Math.sqrt(e - 1) * Math.cosh(H / 2)); r = a * (e * Math.cosh(H) - 1);
  }
  const w = c.w * DEG, om = c.om * DEG, inc = c.i * DEG, u = w + nu, cu = Math.cos(u), su = Math.sin(u);
  return { r, xyz: [r * (Math.cos(om) * cu - Math.sin(om) * su * Math.cos(inc)), r * (Math.sin(om) * cu + Math.cos(om) * su * Math.cos(inc)), r * su * Math.sin(inc)] };
}
export function cometsInSky(list, jd) {
  const E = planetPositions(jd).Earth.xyz, eps = 23.4392911 * DEG, out = [];
  for (const c of list) {
    const h = cometHelio(c, jd), p = h.xyz, g = [p[0] - E[0], p[1] - E[1], p[2] - E[2]], delta = Math.hypot(...g);
    const x = g[0], y = g[1] * Math.cos(eps) - g[2] * Math.sin(eps), z = g[1] * Math.sin(eps) + g[2] * Math.cos(eps);
    const eq = (v) => [v[0], v[1] * Math.cos(eps) - v[2] * Math.sin(eps), v[1] * Math.sin(eps) + v[2] * Math.cos(eps)];
    out.push({ name: c.name, ra: ((Math.atan2(y, x) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), dec: Math.asin(z / delta), mag: c.M1 + 5 * Math.log10(delta) + c.K1 * Math.log10(h.r), distAU: delta, rAU: h.r, dtPerihelion: jd - c.tp, g: eq(g), anti: eq(p.map((k) => k / h.r)) });
  }
  return out;
}
