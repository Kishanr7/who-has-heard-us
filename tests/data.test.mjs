// Dataset checks: the star catalogue is well formed, and its positions, distances and planet counts agree with NASA's Exoplanet Archive
// (an independent source: Gaia-based distances and positions for every known planet host within 60 pc). Offline: reads tests/fixtures/exohosts.json.
import fs from 'node:fs';
const J = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const stars = J('../web/data/stars.json'), hyg = J('../web/data/stars-hyg.json'), exo = J('./fixtures/exohosts.json');
let fail = 0; const ok = (n, c, info = '') => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${info}`); };
const C = Object.fromEntries(stars.cols.map((c, i) => [c, i])), R = stars.rows;
hyg.rows.forEach((h, i) => { if (h) hyg.cols.forEach((c, k) => { if (h[k] != null) R[i][C[c]] = h[k]; }); });
const LY_PER_PC = 3.26156, DEG = Math.PI / 180;

// ---- shape of the catalogue
let noDist = 0, badPos = 0, badDist = 0, badOrder = 0, badMag = 0, noName = 0, badPlanets = 0;
for (const r of R) {
  const ra = r[C.ra], dec = r[C.dec], d16 = r[C.d16], d50 = r[C.d50], d84 = r[C.d84];
  if (!(ra >= 0 && ra < 360 && dec >= -90 && dec <= 90)) badPos++;
  if (d50 == null) { if (r[C.src] !== 'HYG') badDist++; else noDist++; } else if (!(d50 > 0 && d50 < 1e5)) badDist++; // only the bright naked-eye (HYG) stars may lack a distance
  if (d16 != null && d84 != null && !(d16 <= d50 && d50 <= d84)) badOrder++;
  const m = r[C.mag] ?? r[C.g]; if (m != null && !(m > -2 && m < 22)) badMag++;
  if (!r[C.name]) noName++;
  if (!Array.isArray(r[C.planets])) badPlanets++;
}
ok('catalogue is not empty', R.length > 20000, `(${R.length} stars)`);
ok('every right ascension is 0 to 360 and declination -90 to 90', badPos === 0, `(${badPos} bad)`);
ok('every distance is positive and below 100,000 light-years, and only some bright HYG stars have none', badDist === 0 && noDist < 0.3 * R.length, `(${badDist} bad, ${noDist} bright stars without a distance)`);
ok('distance range always runs low <= median <= high', badOrder === 0, `(${badOrder} bad)`);
ok('every magnitude is plausible', badMag === 0, `(${badMag} bad)`);
ok('almost every star has a name (a few bright HYG stars are unnamed)', noName <= 10, `(${noName} without)`);
ok('every star has a planets list', badPlanets === 0, `(${badPlanets} bad)`);

// ---- cross-match with the Exoplanet Archive
const cell = new Map(); // sky grid for fast matching, 0.5 degree cells
const key = (ra, dec) => `${Math.floor(ra / 0.5)},${Math.floor((dec + 90) / 0.5)}`;
R.forEach((r, i) => { const k = key(r[C.ra], r[C.dec]); (cell.get(k) || cell.set(k, []).get(k)).push(i); });
const sep = (ra1, d1, ra2, d2) => { const a = Math.sin((d1 - d2) * DEG / 2) ** 2 + Math.cos(d1 * DEG) * Math.cos(d2 * DEG) * Math.sin((ra1 - ra2) * DEG / 2) ** 2; return 2 * Math.asin(Math.sqrt(a)) / DEG * 3600; }; // arcseconds
const COMPLETE_PC = 30; // the catalogue holds every Gaia star out to about 100 light-years (checked below); farther out only the bright stars
let overclaim = [], pdiff = [], matched = 0, distOk = 0, planetsOk = 0, worst = [], missing = [], hosts = 0;
// The archive gives positions for 2016 (Gaia), ours are J2000, so a fast-moving star (up to ~10 arcsec a year) can sit 150 arcsec apart; among the stars that close we take the one whose distance fits best.
for (const h of exo.rows) {
  if (h.sy_dist > COMPLETE_PC || h.sy_vmag == null) continue; hosts++; // (hosts with no visual magnitude are brown dwarfs and similar, which Gaia's star catalogue does not carry)
  let best = null; const dB = h.sy_dist * LY_PER_PC;
  for (let dr = -6; dr <= 6; dr++) for (let dd = -6; dd <= 6; dd++) {
    const k = `${Math.floor(h.ra / 0.5) + dr},${Math.floor((h.dec + 90) / 0.5) + dd}`;
    for (const i of cell.get(k) || []) { const s = sep(h.ra, h.dec, R[i][C.ra], R[i][C.dec]); if (s < 150) { const e = Math.abs(R[i][C.d50] - dB); if (!best || e < best.e) best = { i, s, e }; } }
  }
  if (!best) { missing.push(`${h.hostname} (${dB.toFixed(0)} ly, V ${h.sy_vmag})`); continue; } matched++;
  const r = R[best.i], dA = r[C.d50], tol = Math.max(0.03 * dB, 3 * Math.max(Math.abs(h.sy_disterr1), Math.abs(h.sy_disterr2)) * LY_PER_PC);
  if (Math.abs(dA - dB) <= tol) distOk++; else worst.push(`${h.hostname}: ours ${dA.toFixed(2)} vs archive ${dB.toFixed(2)} ly`);
  if (r[C.planets].length === h.sy_pnum) planetsOk++; else { if (r[C.planets].length > h.sy_pnum) overclaim.push(h.hostname); pdiff.push(`${h.hostname}: ours ${r[C.planets].length} vs archive ${h.sy_pnum}`); }
}
ok(`at least 97% of planet hosts within ${COMPLETE_PC} pc are in our catalogue`, matched / hosts >= 0.97, `(${matched}/${hosts}; missing: ${missing.slice(0, 8).join('; ')})`);
ok('at least 97% of matched distances agree within 3% (or 3 sigma)', distOk / matched >= 0.97, `(${distOk}/${matched}; off: ${worst.slice(0, 6).join('; ')})`);
ok("at least 90% of matched planet counts agree with the archive", planetsOk / matched >= 0.9, `(${planetsOk}/${matched}; differ: ${pdiff.join("; ")})`);
ok('we never list more planets than the archive does', overclaim.length === 0, `(${overclaim.join(', ')})`);
process.exit(fail ? 1 : 0);
