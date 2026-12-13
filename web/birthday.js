// The birthday result from the small index (data/birthday.json + data/birthday-hyg.json), without the full catalogue:
// how many stars a signal sent on a date has passed, and which well-known star it is passing now.
// Pure functions (no DOM, no clock), unit-tested in tests/birthday.test.mjs against the full catalogue.
import { dateToYear, signalStart, nearestIndex } from './signal.js';
import { POOL_MAX_LY } from './daily-ping.js';

export const LINK_KEY = 'b';

// Two files, one row per star in the same order; a value lives in exactly one of them (the licence split).
export function mergeIndex(base, hyg) {
  if (!base || !hyg || base.unitsPerLy !== 1000 || hyg.unitsPerLy !== base.unitsPerLy || base.named.length !== hyg.named.length) throw new Error('birthday index files do not match');
  const k = Object.fromEntries(base.cols.map((c, i) => [c, i]));
  const named = base.named.map((row, n) => {
    const h = hyg.named[n], v = (c) => h[k[c]] ?? row[k[c]];
    return { name: v('name'), ra: v('ra'), dec: v('dec'), mag: v('mag'), hasRange: v('d16') != null && v('d84') != null, d16: v('d16') ?? v('d50'), d50: v('d50'), d84: v('d84') ?? v('d50'), con: v('con') ?? '' };
  });
  const undo = (gaps) => { let x = 0; return Float64Array.from(gaps, (g) => (x += g) / base.unitsPerLy); };
  const far = [...undo(base.far), ...undo(hyg.far)].sort((a, b) => a - b);
  return { named, nearest: named[nearestIndex(named.map((s) => s.d50))], far: Float64Array.from(far), maxLy: Math.min(base.maxLy, hyg.maxLy) };
}

// Stars whose whole distance range (to the 84th percentile) lies inside the signal's reach.
export function countPassed(index, radiusLy) {
  if (!(radiusLy > 0)) return 0;
  if (radiusLy > index.maxLy) throw new Error('the birthday index only reaches ' + index.maxLy + ' light-years');
  let lo = 0, hi = index.far.length; // first value greater than the radius
  while (lo < hi) { const mid = (lo + hi) >> 1; if (index.far[mid] <= radiusLy) lo = mid + 1; else hi = mid; }
  return lo;
}

// Well known: a proper name (Vega, Rigil Kentaurus; not a Greek letter or a catalogue number) and bright enough to find from a town.
const PROPER = /^[A-Z][a-z]+(?: [A-Z][a-z]+)?$/;
export const isWellKnown = (s) => PROPER.test(s.name) && Number.isFinite(s.mag) && s.mag <= 4.5;

// The well-known star nearest the signal's edge, and where the edge is relative to it:
// 'passing' while the edge is inside the star's distance range,
// 'passed' when the edge is beyond it, 'nearing' when it has not got there yet.
export function passingStar(index, radiusLy) {
  let best = null;
  for (const s of index.named) {
    if (!isWellKnown(s)) continue;
    const gap = Math.abs(s.d50 - radiusLy);
    if (!best || gap < best.gap) best = { star: s, gap };
  }
  if (!best) return null;
  const s = best.star;
  const state = radiusLy >= s.d16 && radiusLy <= s.d84 ? 'passing' : radiusLy > s.d84 ? 'passed' : 'nearing';
  return { star: s, state, yearsAway: Math.max(0, s.d50 - radiusLy) };
}

// Everything the result card shows, for a birth date (a Date at noon UTC) seen at `now` (a Date).
// A date after `now` (1 July of the current year, from a year-only link) counts as now.
export function birthdayResult(index, birth, now) {
  if (birth > now) birth = now;
  const start = signalStart(birth), radius = Math.max(0, dateToYear(now) - start);
  return {
    radius, startYear: start, before1936: start > dateToYear(birth),
    passed: countPassed(index, radius),
    nearest: index.nearest,
    passing: radius <= index.nearest.d84
      ? { star: index.nearest, state: radius < index.nearest.d16 ? 'nearing' : 'passing', yearsAway: Math.max(0, index.nearest.d50 - radius) }
      : passingStar(index, radius),
  };
}

// The Daily Ping pool: named naked-eye stars 5 to about 90 light-years away, in a fixed order (by name) so every browser agrees.
export const dailyPool = (base, hyg) => poolFromIndex(mergeIndex(base, hyg));
export function poolFromIndex(index) {
  // 5 ly up to the distance the 1936 signal had covered by Ping #1 (about 90 ly).
  return index.named.filter((s) => s.d50 >= 5 && s.d50 <= POOL_MAX_LY).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.d50 - b.d50));
}

// The share link carries the birth year only (#y=1990, worked out from 1 July of that year) unless the person
// chooses to include the exact date (#b=1990-05-17). Either way it sits after the "#", which browsers never send to a server.
export const YEAR_KEY = 'y';
// Consent is in memory, scoped to one date, and cleared for each new selection.
let optedIn = null;
export function setShareDate(ymd, checked) { optedIn = checked ? ymd : null; }
export const sharesExactDate = ymd => !!ymd && ymd === optedIn;
export const midyear = ymd => ymd.slice(0,4) + '-07-01';
export function sharePreview(ymd, count, exact) {
  const total = count.toLocaleString('en') + (count === 1 ? ' star' : ' stars');
  if (exact) return 'Sharing your full date and ' + total + '.';
  const start = Number(ymd.slice(0,4)) <= 1936 ? '1 August 1936, the start of the timeline' : '1 July ' + ymd.slice(0,4);
  return 'Year only · ' + total + '. To hide the day and month, we count from ' + start + '.';
}
export function birthdayHash(ymd, { exact = false } = {}) {
  if (!validYmd(ymd)) throw new Error('not a date');
  return exact ? `#${LINK_KEY}=${ymd}` : `#${YEAR_KEY}=${ymd.slice(0, 4)}`;
}
// -> { ymd, yearOnly } for a link we made, or null. A year-only link stands for 1 July of that year.
export function readBirthdayHash(hash, today = new Date()) {
  if (typeof hash !== 'string') return null;
  const b = hash.match(/^#?b=(\d{4}-\d{2}-\d{2})$/); if (b) return validYmd(b[1]) ? { ymd: b[1], yearOnly: false } : null;
  const y = hash.match(/^#?y=(\d{4})$/); if (y) return Number(y[1]) <= today.getFullYear() && validYmd(y[1] + '-07-01') ? { ymd: y[1] + '-07-01', yearOnly: true } : null;
  return null;
}
export function validYmd(ymd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const ms = Date.parse(ymd + 'T12:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(ymd) && +ymd.slice(0, 4) >= 1900;
}

// The words on the share card and in the shared text.
export function shareSentence(result) {
  const p = result.passing; if (!p) return 'My birthday signal is still on its way to the nearest stars';
  if (result.radius < result.nearest.d16) return `My birthday signal will reach ${result.nearest.name} around ${Math.floor(result.startYear + result.nearest.d50)}`;
  if (p.state === 'passing') return `My birthday signal may be passing ${p.star.name} now`;
  if (p.state === 'passed') return `My birthday signal has passed ${p.star.name}`;
  return `My birthday signal is on its way to ${p.star.name}`;
}
