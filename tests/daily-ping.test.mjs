// Daily Ping: the star choice is the same for everyone on a date, never repeats within a year, and scoring
// follows the higher/lower rules with the star's distance uncertainty as the window for a hit.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EPOCH, TRIES, GAP_DAYS, TOLERANCE, POOL_MAX_LY, clue, pickIndex, pingNumber, answerFor, judge, play, shareLine, isDate } from '../web/daily-ping.js';
import { dailyPool } from '../web/birthday.js';
import { FIRST_SIGNAL, dateToYear } from '../web/signal.js';

const read = (f) => JSON.parse(readFileSync(new URL('../web/data/' + f, import.meta.url)));
const pool = dailyPool(read('birthday.json'), read('birthday-hyg.json'));
assert.ok(pool.length > GAP_DAYS, `pool has ${pool.length} stars, needs more than ${GAP_DAYS}`);
assert.ok(pool.every((s) => s.d50 >= 5 && s.d50 <= POOL_MAX_LY && s.name), 'pool: named stars from 5 light-years to the signal radius at Ping #1');
assert.ok(POOL_MAX_LY > 90.2 && POOL_MAX_LY < 90.5, `signal radius at Ping #1 is ${POOL_MAX_LY}`);

// No answer lies in the future: for every day of the next three years, the 1936 signal has already reached the
// middle of the picked star's distance range on that day, and the answer year is no later than the day's year.
{ const start = dateToYear(new Date(FIRST_SIGNAL)); let n = 0;
  for (let t = Date.parse('2026-12-12'); t < Date.parse('2029-12-12'); t += 86400000, n++) {
    const ymd = new Date(t).toISOString().slice(0, 10), star = pool[pickIndex(pool, ymd)], a = answerFor(star, start);
    assert.ok(start + star.d50 <= dateToYear(new Date(t)), `${ymd}: ${star.name} (${star.d50} ly) not reached yet`);
    assert.ok(a.year <= +ymd.slice(0, 4), `${ymd}: answer ${a.year} is after the pick date`);
  }
  assert.equal(n, 1096); }

// Dates and numbering
assert.equal(pingNumber(EPOCH), 1);
assert.equal(pingNumber('2026-12-12'), 12);
assert.ok(isDate('2027-02-28') && !isDate('2027-02-30') && !isDate('27-1-1') && !isDate(null));
assert.throws(() => pickIndex(pool, '2026-11-30'), /starts on/);
assert.throws(() => pickIndex(pool.slice(0, GAP_DAYS), EPOCH), /needs more than/);

// Same star for everyone: a fresh copy of the pool (a second browser) gives the same answers in any order.
const days = []; for (let t = Date.parse(EPOCH); days.length < 3 * 366; t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
const picks = days.map((d) => pickIndex(pool, d));
const other = pool.map((s) => ({ ...s }));
for (const d of [...days].reverse().slice(0, 40)) assert.equal(pickIndex(other, d), picks[pingNumber(d) - 1], `${d}: another browser picks differently`);
assert.equal(pickIndex(pool, '2027-06-15'), pickIndex(pool, '2027-06-15'));

// No repeat within GAP_DAYS days, over three years.
const last = new Map();
picks.forEach((k, day) => { if (last.has(k)) assert.ok(day - last.get(k) >= GAP_DAYS, `star ${pool[k].name} repeats after ${day - last.get(k)} days`); last.set(k, day); });
assert.ok(new Set(picks.slice(0, GAP_DAYS)).size === GAP_DAYS);

// Answers: the year the 1936 signal reaches the star, with the distance range as the hit window.
const first = dateToYear(new Date(FIRST_SIGNAL));
const vega = { name: 'Vega', d16: 24.9, d50: 25.0, d84: 25.1 };
assert.deepEqual(answerFor(vega, first), { year: 1961, lo: 1961, hi: 1961 });
const wide = answerFor({ d16: 40, d50: 45, d84: 52 }, first);
assert.deepEqual(wide, { year: 1981, lo: 1976, hi: 1988 });
assert.deepEqual(answerFor({ d50: 30 }, first), { year: 1966, lo: 1966, hi: 1966 }, 'no error bar: the central year only');

// Scoring: higher/lower hints, three tries.
assert.equal(TOLERANCE, 2);
assert.equal(judge(1950, wide), 'later');
assert.equal(judge(1973, wide), 'later');
assert.equal(judge(1974, wide), 'hit', 'two years early still counts');
assert.equal(judge(1981, wide), 'hit');
assert.equal(judge(1990, wide), 'hit', 'two years late still counts');
assert.equal(judge(1991, wide), 'earlier');
assert.deepEqual(clue({ d50: 25.04 }), { lo: 20, hi: 30 });
assert.deepEqual(clue({ d50: 8.6 }), { lo: 0, hi: 10 });
// The clue always contains the answer: 1936 plus the clue's range brackets the central year.
for (const s of pool) { const c = clue(s), a = answerFor(s, first); assert.ok(a.year >= Math.floor(first + c.lo) && a.year <= Math.floor(first + c.hi), s.name); }
assert.throws(() => judge(1980.5, wide));
assert.deepEqual(play([1950, 2000, 1980], wide), { marks: ['later', 'earlier', 'hit'], won: true, done: true, triesLeft: 0 });
assert.deepEqual(play([1981], wide), { marks: ['hit'], won: true, done: true, triesLeft: TRIES - 1 });
assert.deepEqual(play([1950, 1960], wide), { marks: ['later', 'later'], won: false, done: false, triesLeft: 1 });
assert.deepEqual(play([1950, 1960, 1970, 1980], wide).marks, ['later', 'later', 'later'], 'a fourth guess is ignored');
assert.deepEqual(play([1981, 1950], wide).marks, ['hit'], 'nothing counts after a hit');

// Spoiler-free share line: no star name, no year.
const line = shareLine('2026-12-12', ['later', 'earlier', 'hit'], 'https://example.org/#ping');
assert.equal(line, 'Who has heard us? Daily Ping #12 ⬆️⬇️🎯 3/3\nhttps://example.org/#ping');
assert.equal(shareLine('2026-12-12', ['later', 'later', 'later']), 'Who has heard us? Daily Ping #12 ⬆️⬆️⬆️ X/3');
for (const s of pool.slice(0, 50)) assert.ok(!line.includes(s.name));
console.log(`Daily Ping checks passed (${pool.length} stars in the pool)`);
