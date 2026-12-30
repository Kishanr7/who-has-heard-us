// Daily Ping: the star choice is the same for everyone on a date, never repeats within a year, and scoring
// follows the higher/lower rules with the star's distance uncertainty as the window for a hit.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EPOCH, TRIES, GAP_DAYS, TOLERANCE, POOL_MAX_LY, clue, yearsOff, updateStreak, streakOn, raceHash, readRace, raceText, untilMidnight, countdown, pickIndex, pingNumber, answerFor, judge, play, shareLine, isDate } from '../web/daily-ping.js';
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
// The clue is a 20 light-year band, wide enough that a careless round can be lost.
assert.deepEqual(clue({ d50: 25.04 }), { lo: 20, hi: 40 });
assert.deepEqual(clue({ d50: 8.6 }), { lo: 0, hi: 20 });
assert.deepEqual(clue({ d50: 90.26 }), { lo: 80, hi: 100 });
// The clue always contains the answer: 1936 plus the clue's range brackets the central year.
for (const s of pool) { const c = clue(s), a = answerFor(s, first); assert.ok(a.year >= Math.floor(first + c.lo) && a.year <= Math.floor(first + c.hi), s.name); }
assert.throws(() => judge(1980.5, wide));
assert.deepEqual(play([1950, 2000, 1980], wide), { marks: ['later', 'earlier', 'hit'], won: true, done: true, triesLeft: 0 });
assert.deepEqual(play([1981], wide), { marks: ['hit'], won: true, done: true, triesLeft: TRIES - 1 });
assert.deepEqual(play([1950, 1960], wide), { marks: ['later', 'later'], won: false, done: false, triesLeft: 1 });
assert.deepEqual(play([1950, 1960, 1970, 1980], wide).marks, ['later', 'later', 'later'], 'a fourth guess is ignored');
assert.deepEqual(play([1981, 1950], wide).marks, ['hit'], 'nothing counts after a hit');

// Careful play (halving what is left of the clue's years) still always wins, sometimes only on the third try;
// guesses spread across the clue without using the arrows can lose.
{ let third = 0, lost = 0;
  for (const s of pool) {
    const c = clue(s), a = answerFor(s, first); let lo = Math.floor(first + c.lo), hi = Math.floor(first + c.hi); const gs = [];
    while (!play(gs, a).done) { const g = Math.round((lo + hi) / 2); gs.push(g); const m = judge(g, a); if (m === 'later') lo = g + TOLERANCE + 1; else if (m === 'earlier') hi = g - TOLERANCE - 1; }
    const r = play(gs, a); assert.ok(r.won, `${s.name}: careful play lost`); if (r.marks.length === 3) third++;
    const spread = [0.15, 0.5, 0.85].map((f) => Math.round(first + c.lo + f * (c.hi - c.lo))); if (!play(spread, a).won) lost++;
  }
  assert.ok(third > 0, 'careful play sometimes needs the third try'); assert.ok(lost > 0, 'a round can be lost'); }

// Years off, per guess, only once the round is over.
assert.equal(yearsOff([1950, 1960], wide), null, 'no years-off figure while the round is still going');
assert.equal(yearsOff([], wide), null);
assert.deepEqual(yearsOff([1950, 2000, 1980], wide), [31, 19, 1]);
assert.deepEqual(yearsOff([1981, 1950], wide), [0], 'guesses after a hit are not counted');
assert.deepEqual(yearsOff([1950, 1960, 1970], wide), [31, 21, 11], 'a lost round shows them too');

// Streak: days won in a row. A loss or a missed day resets it; finishing the same day twice counts once.
let st = null;
assert.equal(streakOn(st, '2026-12-10'), 0);
st = updateStreak(st, '2026-12-10', true); assert.equal(streakOn(st, '2026-12-10'), 1);
st = updateStreak(st, '2026-12-11', true); assert.equal(streakOn(st, '2026-12-11'), 2);
assert.deepEqual(updateStreak(st, '2026-12-11', true), st, 'same-day reload counts once');
assert.deepEqual(updateStreak(st, '2026-12-11', false), st, 'a day already recorded cannot be changed');
assert.equal(streakOn(st, '2026-12-12'), 2, 'still alive the next day before playing');
assert.equal(streakOn(st, '2026-12-13'), 0, 'a missed day resets it');
st = updateStreak(st, '2026-12-12', true); assert.equal(streakOn(st, '2026-12-12'), 3);
st = updateStreak(st, '2026-12-14', true); assert.equal(streakOn(st, '2026-12-14'), 1, 'won after a missed day starts again at 1');
st = updateStreak(st, '2026-12-15', false); assert.equal(streakOn(st, '2026-12-15'), 0, 'a loss resets it');
assert.equal(streakOn(st, '2026-12-16'), 0);
st = updateStreak(st, '2026-12-16', true); assert.equal(streakOn(st, '2026-12-16'), 1);
{ const west = { date: '2026-12-16', won: true, count: 5 };
  assert.equal(updateStreak(west, '2026-12-15', false), west, 'flying west repeats a date: the streak is kept');
  assert.equal(streakOn(west, '2026-12-15'), 5); assert.equal(streakOn(updateStreak(west, '2026-12-17', true), '2026-12-17'), 6); }
assert.equal(streakOn({ date: '2026-12-20', won: true, count: 4 }, '2026-12-16'), 0, 'a date ahead of today (clock change) does not count');
assert.equal(streakOn({ date: 'junk', won: true, count: 4 }, '2026-12-16'), 0);

// Spoiler-free share line: no star name, no year.
const line = shareLine('2026-12-12', ['later', 'earlier', 'hit'], 'https://example.org/#ping');
assert.equal(line, 'Who has heard us? Daily Ping #12 ⬆️⬇️🎯 3/3\nhttps://example.org/#ping');
assert.equal(shareLine('2026-12-12', ['later', 'later', 'later']), 'Who has heard us? Daily Ping #12 ⬆️⬆️⬆️ X/3');
for (const s of pool.slice(0, 50)) assert.ok(!line.includes(s.name));
// Race link: carries the sender's finished round, only for that day, never readable at a glance, ignored when touched.
{ const day = '2026-12-05', year = (g) => ({ year: g, lo: g, hi: g }), a = year(1985);
  for (const g of [[1985], [1955, 1985], [1955, 2010, 1975], [1978, 1978, 1978], [1936, 2100, 1987]]) {
    const link = raceHash(day, g); assert.deepEqual(readRace(link, day, a), g, `${g} survives the link`);
    assert.match(link, /^#ping=[0-9a-z]+-[0-9a-f]+$/);
    for (const y of g) assert.ok(!link.includes(String(y)) && !link.includes(y.toString(16)) && !link.includes((y - 1936).toString(16).padStart(2, '0') + '-'), 'no year in plain sight');
    assert.equal(readRace(link, '2026-12-06', a), null, 'another day'); assert.equal(readRace(link, '2026-12-04', a), null);
    const at = link.indexOf('-') + 1; let slipped = 0;
    for (let i = at; i < link.length; i++) for (const c of '0123456789abcdef') if (c !== link[i] && readRace(link.slice(0, i) + c + link.slice(i + 1), day, a)) slipped++;
    assert.equal(slipped, 0, 'every one-character edit is ignored'); }
  assert.equal(readRace(raceHash(day, [1955]), day, a), null, 'an unfinished round is not a race');
  assert.equal(readRace(raceHash(day, [1985, 1955]), day, a), null, 'guesses after a hit are not a round we made');
  for (const h of ['', '#ping', '#ping=', '#ping=5-', '#ping=5-zz', '#ping=%', '#ping=5-00000000000000000000', '#ping=' + 'a'.repeat(5000), '#b=2000-01-01']) assert.equal(readRace(h, day, a), null, h.slice(0, 20));

  assert.match(raceText([1985], [1955, 1985], a), /^You win the race: 1 try against your friend’s 2\.$/);
  assert.match(raceText([1955, 2010, 1985], [1955, 1985], a), /^Your friend wins the race: 2 tries against your 3\.$/);
  assert.match(raceText([1955, 1985], [1955, 1986], a), /^You win.*spot on/, 'exactly right beats close enough');
  assert.match(raceText([1955, 1987], [1955, 1986], a), /^Your friend wins.*closer/);
  assert.match(raceText([1955, 1985], [2010, 1985], a), /tie/);
  assert.match(raceText([1955, 2010, 1975], [1955, 2010, 1970], a), /^You win.*Neither.*closer/);
  // A wide distance range can put a losing guess nearer the middle year than a winning one: the win still counts first.
  assert.equal(judge(1990, wide), 'hit'); assert.equal(judge(1973, wide), 'later');
  assert.match(raceText([1936, 1937, 1990], [1936, 1937, 1973], wide), /^You win.*ran out of tries/);
  assert.match(raceText([1936, 1937, 1973], [1936, 1937, 1990], wide), /^Your friend wins/); }

// The countdown runs to the player's own midnight, also on the short day when the clocks go forward.
assert.equal(countdown(untilMidnight(new Date(2026, 11, 30, 18, 48))), 'Next star in 5 h 12 min');
assert.equal(countdown(untilMidnight(new Date(2026, 11, 31, 23, 59, 30))), 'Next star in 1 min');
assert.equal(countdown(untilMidnight(new Date(2026, 11, 30))), 'Next star in 24 h');
{ const tz = process.env.TZ; process.env.TZ = 'America/New_York';
  assert.equal(countdown(untilMidnight(new Date(2027, 2, 14, 0, 30))), 'Next star in 22 h 30 min');
  if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
console.log(`Daily Ping checks passed (${pool.length} stars in the pool)`);
