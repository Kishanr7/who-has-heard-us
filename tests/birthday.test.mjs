// The first-screen index must give the same answers as the full catalogue, and the birthday link must round-trip.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeIndex, countPassed, passingStar, birthdayResult, isWellKnown, birthdayHash, readBirthdayHash, validYmd, shareSentence } from '../web/birthday.js';
import { FIRST_SIGNAL, dateToYear } from '../web/signal.js';

const read = (f) => JSON.parse(readFileSync(new URL('../web/data/' + f, import.meta.url)));
const base = read('birthday.json'), hyg = read('birthday-hyg.json');
const index = mergeIndex(base, hyg);

// The full catalogue, merged exactly as the page merges it (signal.js loadCatalogue).
const stars = read('stars.json'), starsHyg = read('stars-hyg.json');
const C = Object.fromEntries(stars.cols.map((n, i) => [n, i]));
starsHyg.rows.forEach((row, i) => { if (row) starsHyg.cols.forEach((n, j) => { if (row[j] != null) stars.rows[i][C[n]] = row[j]; }); });
const far = stars.rows.filter((r) => r[C.d50] != null).map((r) => r[C.d84] ?? r[C.d50]);


// Compare every far edge, then sweep all birthday dates at a fixed instant.
const farSorted = far.filter((value) => value <= index.maxLy).sort((a,b) => a-b);
assert.deepEqual(Array.from(index.far), farSorted);
assert.throws(() => mergeIndex({...base, unitsPerLy: 100}, hyg));
const instant = new Date('2026-12-12T12:00:00Z');
let reached = 0, datesChecked = 0;
for (let t = +instant; t >= FIRST_SIGNAL; t -= 86400000) {
  const radius = dateToYear(instant) - dateToYear(new Date(t));
  while (farSorted[reached] <= radius) reached++;
  assert.equal(countPassed(index, radius), reached);
  datesChecked++;
}
assert.equal(datesChecked, 33006);
assert.throws(() => countPassed(index, index.maxLy + 1), /only reaches/);

// Every named star in the index is a real catalogue row with the same distances.
const byName = new Map(); for (const r of stars.rows) byName.set(r[C.name], [...(byName.get(r[C.name]) || []), r]); // a few names belong to two rows (a pair)
for (const s of index.named) {
  const rows = byName.get(s.name) || []; assert.ok(rows.length, s.name + ' is not in the catalogue');
  assert.ok(rows.some((r) => s.d50 === r[C.d50] && s.d84 === (r[C.d84] ?? r[C.d50]) && s.d16 === (r[C.d16] ?? r[C.d50]) && s.ra === r[C.ra]), s.name + ': distances differ from the catalogue');
}
const known = index.named.filter(isWellKnown).map((s) => s.name);
for (const n of ['Sirius', 'Vega', 'Altair', 'Arcturus', 'Capella', 'Pollux', 'Aldebaran', 'Regulus']) assert.ok(known.includes(n), n + ' should be well known');
assert.ok(!known.some((n) => /^(HIP|Gaia|GJ|Gl )|[α-ω]/.test(n)), 'no catalogue numbers or Greek letters among the well-known names');

// The passing star: Vega (about 25 light-years) is being passed by a 25-light-year signal.
const vega = index.named.find((s) => s.name === 'Vega');
const p = passingStar(index, vega.d50);
assert.equal(p.star.name, 'Vega'); assert.equal(p.state, 'passing');
{ const q = passingStar(index, vega.d84 + 3); assert.ok(q.star.name !== 'Vega' || q.state === 'passed', 'three light-years beyond Vega is no longer passing it'); }
{ const q = passingStar(index, 2); assert.equal(q.state, 'nearing'); assert.ok(q.yearsAway > 2); }

// A whole result: a 1990 birthday seen in December 2026.
const now = new Date('2026-12-12T12:00:00Z'), birth = new Date('1990-05-17T12:00:00Z');
const r = birthdayResult(index, birth, now);
assert.ok(Math.abs(r.radius - (dateToYear(now) - dateToYear(birth))) < 1e-9);
assert.equal(r.passed, countPassed(index, r.radius));
assert.ok(r.passed > 300 && r.passed < 1000, 'a 36-light-year signal has passed several hundred stars');
assert.equal(r.before1936, false);
// Before 1936, the count starts at the Berlin Olympics broadcast.
const old = birthdayResult(index, new Date('1920-11-02T12:00:00Z'), now);
assert.equal(old.before1936, true);
assert.ok(Math.abs(old.radius - (dateToYear(now) - dateToYear(new Date(FIRST_SIGNAL)))) < 1e-9);
// A very recent date has not reached any star yet.
const baby = birthdayResult(index, new Date('2025-06-01T12:00:00Z'), now);
assert.equal(baby.passed, 0);
assert.equal(index.nearest.name, 'Proxima Centauri');
assert.equal(index.nearest.d50, 4.246);
assert.equal(index.named.find(s => s.name === 'Toliman').d50, 4.365);
assert.equal(birthdayResult(index, new Date('2022-09-18T12:00:00Z'), now).passed, 0);
assert.equal(birthdayResult(index, new Date('1938-09-08T12:00:00Z'), now).passed, 6617);
assert.match(shareSentence(baby), /will reach Proxima Centauri/);
assert.equal(passingStar({named:[vega]}, vega.d16 - 0.001).state, 'nearing');
assert.equal(passingStar({named:[vega]}, vega.d84 + 0.001).state, 'passed');
assert.equal(shareSentence({ ...r, passing: p }), 'My birthday signal may be passing Vega now');
assert.equal(readBirthdayHash('#y=2099', now), null);
assert.ok(readBirthdayHash('#y=2026', now));

// The link carries the birth year by default (#y=, read as 1 July) and the exact date only when asked (#b=).
assert.equal(birthdayHash('1990-05-17'), '#y=1990');
assert.equal(birthdayHash('1990-05-17', { exact: false }), '#y=1990');
assert.equal(birthdayHash('1990-05-17', { exact: true }), '#b=1990-05-17');
assert.deepEqual(readBirthdayHash('#y=1990'), { ymd: '1990-07-01', yearOnly: true });
assert.deepEqual(readBirthdayHash('y=1990'), { ymd: '1990-07-01', yearOnly: true });
assert.deepEqual(readBirthdayHash(birthdayHash('2000-02-29')), { ymd: '2000-07-01', yearOnly: true });
assert.deepEqual(readBirthdayHash(birthdayHash('2000-02-29', { exact: true })), { ymd: '2000-02-29', yearOnly: false });
assert.deepEqual(readBirthdayHash('#b=1990-05-17'), { ymd: '1990-05-17', yearOnly: false }, 'links made before the year-only default still open');
for (const bad of ['#b=1990-02-30', '#b=1990-5-17', '#b=1990-05-17&x=1', '#m=abc', '', null, '#b=1850-01-01', '#y=1850', '#y=90', '#y=1990-05', '#y=1990&b=1990-05-17', '#y=abcd']) assert.equal(readBirthdayHash(bad), null, String(bad));
assert.throws(() => birthdayHash('17/05/1990'));
assert.throws(() => birthdayHash('17/05/1990', { exact: true }));
// A year-only link for the current year can point after today (1 July): it counts as today, never as a negative distance.
{ const r = birthdayResult(index, new Date('2026-07-01T12:00:00Z'), new Date('2026-03-01T12:00:00Z')); assert.equal(r.radius, 0); assert.equal(r.passed, 0); }
// The year-only result is the 1 July result.
assert.equal(birthdayResult(index, new Date(readBirthdayHash('#y=1990').ymd + 'T12:00:00Z'), now).passed, birthdayResult(index, new Date('1990-07-01T12:00:00Z'), now).passed);
assert.ok(validYmd('1936-08-01') && !validYmd('2023-13-01'));
console.log(`Birthday index checks passed (${datesChecked} dates, ${index.far.length} distances, ${index.named.length} named stars, ${known.length} well known)`);
