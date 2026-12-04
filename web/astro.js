// Small astronomy helpers shared by the app and its tests.
const DEG = Math.PI / 180, AS = DEG / 3600;

// Precession matrix from J2000 mean equator/equinox to the mean equator/equinox of date
// (IAU 1976 angles, Meeus "Astronomical Algorithms" eq. 21.3). jd = Julian Date (TT ~ UT here).
export function precessionMatrix(jd) {
  const T = (jd - 2451545.0) / 36525;
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * AS;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * AS;
  const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * AS;
  const cz = Math.cos(zeta), sz = Math.sin(zeta), cZ = Math.cos(z), sZ = Math.sin(z), ct = Math.cos(th), st = Math.sin(th);
  // P = Rz(-z) * Ry(theta) * Rz(-zeta), applied to column vectors (x = RA 0h, y = RA 6h, z = pole)
  return [
    [cZ * ct * cz - sZ * sz, -cZ * ct * sz - sZ * cz, -cZ * st],
    [sZ * ct * cz + cZ * sz, -sZ * ct * sz + cZ * cz, -sZ * st],
    [st * cz, -st * sz, ct],
  ];
}
export function applyMat(m, v) {
  return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
}
export const unitVec = (ra, dec) => [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
export const toRaDec = (v) => [((Math.atan2(v[1], v[0]) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), Math.asin(Math.max(-1, Math.min(1, v[2])))];
export const julianDate = (date) => date.getTime() / 86400000 + 2440587.5;

// Atmospheric refraction (Saemundsson 1986): apparent minus true altitude, for standard conditions.
export function refractionDeg(trueAltDeg) {
  if (trueAltDeg < -1.5) return 0;
  const h = trueAltDeg;
  return (1.02 / Math.tan((h + 10.3 / (h + 5.11)) * DEG)) / 60;
}

// Relative air mass at an apparent altitude (Kasten & Young 1989): 1 at the zenith, about 38 at the horizon.
export function airmass(altDeg) {
  const h = Math.max(altDeg, -1);
  return 1 / (Math.sin(h * DEG) + 0.50572 * Math.pow(h + 6.07995, -1.6364));
}
// Extinction per air mass in magnitudes for a clear sky at a good low-altitude site: B 0.33, V 0.20, R 0.12 (typical textbook values, site-dependent).
export const EXT_B = 0.33, EXT_V = 0.20, EXT_R = 0.12;
