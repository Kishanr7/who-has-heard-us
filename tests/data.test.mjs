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

// The public credits describe the shipped snapshot. Flag stale figures on a data refresh.
const credits = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf8').split('<div id="sourceList">')[1].split('</div>')[0];
const comets = J('../web/data/comets.json');
ok('credits match the size and limits of the catalogue',
  credits.includes(R.length.toLocaleString('en') + ' entries') && credits.includes(noDist + ' without distance estimates'));
ok('credits match the comet snapshot', credits.includes(comets.comets.length + ' comets') &&
  credits.includes(new Date(comets.snapshot).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone:'UTC' })));

// Keep event arrival intervals, hand-checked distances and the merged public catalogue in sync.
const curated = J('../pipeline/curated_distances.json').stars;
for (const [name, distance] of Object.entries(curated)) {
  const star = R.find((r) => r[C.name] === name);
  ok(name + ' uses its sourced distance interval', !!star && distance.sources.length > 0 &&
    ['d16','d50','d84'].every((k) => star[C[k]] === Math.round(distance[k] * 1000) / 1000));
}
const beam = J('../web/data/events.json').events.find((e) => e.id === 'atu2008');
ok('Polaris arrival and map use the same interval', beam.targetDistanceLy[0] === curated.Polaris.d16 &&
  beam.targetDistanceLy[1] === curated.Polaris.d84);

// Independent of the host archive, check the original GCNS parallax column (mas).
// VizieR J/A+A/649/A6. Apply the same global zero point as pipeline/heard.py.
const parallaxes = new Map([
  ['GJ 273', 264.127], ['GJ 411', 392.753], ['Gl 725 B', 283.838],
  ['GJ 3222', 56.557], ['7 CMa', 48.849], ['VHS J125601.92-125723.9', 47.273],
]);
let checked = 0;
// ---- cross-match with the Exoplanet Archive
const cell = new Map(); // sky grid for fast matching, 0.5 degree cells
const key = (ra, dec) => `${Math.floor(ra / 0.5)},${Math.floor((dec + 90) / 0.5)}`;
R.forEach((r, i) => { const k = key(r[C.ra], r[C.dec]); (cell.get(k) || cell.set(k, []).get(k)).push(i); });
const sep = (ra1, d1, ra2, d2) => { const a = Math.sin((d1 - d2) * DEG / 2) ** 2 + Math.cos(d1 * DEG) * Math.cos(d2 * DEG) * Math.sin((ra1 - ra2) * DEG / 2) ** 2; return 2 * Math.asin(Math.sqrt(a)) / DEG * 3600; }; // arcseconds
const COMPLETE_PC = 30;
let overclaim = [], pdiff = [], matched = 0, distOk = 0, planetsOk = 0, worst = [], missing = [], hosts = 0, checkedPlanets = 0;
// Angular separation must choose the component independently of what we are testing.
// Using the closest distance here can select a binary companion and hide real discrepancies.
const used = new Set();
for (const h of exo.rows) {
  if (h.sy_dist > COMPLETE_PC || h.sy_vmag == null) continue; hosts++; // Limit this comparison to hosts with visual magnitudes.
  let best = null; const dB = h.sy_dist * LY_PER_PC;
  for (let dr = -6; dr <= 6; dr++) for (let dd = -6; dd <= 6; dd++) {
    const k = `${(Math.floor(h.ra / 0.5) + dr + 720) % 720},${Math.floor((h.dec + 90) / 0.5) + dd}`;
    for (const i of cell.get(k) || []) { const s = sep(h.ra, h.dec, R[i][C.ra], R[i][C.dec]); if (s < 150 && (!best || s < best.s)) best = { i, s }; }
  }
  if (!best) { missing.push(`${h.hostname} (${dB.toFixed(0)} ly, V ${h.sy_vmag})`); continue; } matched++;
  const r = R[best.i], dA = r[C.d50], tol = Math.max(0.03 * dB, 3 * Math.max(Math.abs(h.sy_disterr1), Math.abs(h.sy_disterr2)) * LY_PER_PC);
  if (parallaxes.has(h.hostname)) {
    const ly = 1000 * LY_PER_PC / (parallaxes.get(h.hostname) + .017);
    if (Math.abs(dA - ly) < .001) checked++;
  }
  if (Math.abs(dA - dB) <= tol) distOk++; else worst.push(`${h.hostname}: ours ${dA.toFixed(2)} vs archive ${dB.toFixed(2)} ly`);
  if (used.has(best.i)) throw new Error('two resolved hosts matched the same star: ' + h.hostname);
  used.add(best.i);
  // TOI-2267 is unresolved in the catalogue. Compare both components at their common position.
  const system = exo.rows.filter((x) => x === h || (x.sy_vmag == null && x.sy_dist === h.sy_dist &&
    x.hostname.replace(/ [A-Z]$/, '') === h.hostname.replace(/ [A-Z]$/, '') && sep(x.ra, x.dec, h.ra, h.dec) < 1));
  const expected = system.flatMap((x) => x.planets).sort(), actual = [...r[C.planets]].sort();
  checkedPlanets += expected.length;
  if (actual.length === expected.length && actual.every((p, i) => p === expected[i])) planetsOk++;
  else pdiff.push(`${h.hostname}: ours ${actual.join(', ')} vs archive ${expected.join(', ')}`);
  if (actual.length > h.sy_pnum || actual.some((p) => !expected.includes(p))) overclaim.push(h.hostname);
}
ok('disputed archive distances reproduce GCNS parallaxes to .001 ly', checked === parallaxes.size, `(${checked}/${parallaxes.size})`);
ok(`at least 97% of planet hosts within ${COMPLETE_PC} pc are in our catalogue`, matched / hosts >= 0.97, `(${matched}/${hosts}; missing: ${missing.slice(0, 8).join('; ')})`);
ok('at least 97% of matched distances agree within 3% (or 3 sigma)', distOk / matched >= 0.97, `(${distOk}/${matched}; off: ${worst.slice(0, 6).join('; ')})`);
ok(`all matched planet names agree with the archive (${checkedPlanets} planets)`, planetsOk === matched, `(${planetsOk}/${matched}; differ: ${pdiff.join("; ")})`);
ok('we never list more planets than the archive does', overclaim.length === 0, `(${overclaim.join(', ')})`);
process.exit(fail ? 1 : 0);
