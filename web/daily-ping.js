// Daily Ping: one real star a day, the same for everyone on that calendar date. Guess the year the
// 1936 Berlin broadcast reached it. Three tries, each miss says "later" or "earlier".
// Pure functions (no DOM, no clock), unit-tested in tests/daily-ping.test.mjs.
import { dateToYear, FIRST_SIGNAL } from './signal.js';

export const EPOCH = '2026-12-01'; // Ping #1
export const TRIES = 3;
export const GAP_DAYS = 180; // a star never comes back within this many days
export const TOLERANCE = 2; // a guess this many years outside the star's range still counts

const DAY = 86400000;
// Only stars the signal had already reached (middle of the measured distance) by Ping #1 are in the pool,
// so no answer is ever a year still to come.
export const POOL_MAX_LY = dateToYear(new Date(EPOCH + 'T00:00:00Z')) - dateToYear(new Date(FIRST_SIGNAL));
const dayNumber = (ymd) => Math.round(Date.parse(ymd + 'T00:00:00Z') / DAY);
export const isDate = (ymd) => { if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false; const ms = Date.parse(ymd + 'T00:00:00Z'); return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(ymd); };
export const pingNumber = (ymd) => dayNumber(ymd) - dayNumber(EPOCH) + 1;

// Small seeded generator (mulberry32) so every browser draws the same sequence.
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Index into `pool` for every day from EPOCH to `ymd`, so the no-repeat rule holds across the whole run.
// The pool must hold more than GAP_DAYS stars. Cached per pool, so a page asking for today costs one walk.
const cache = new WeakMap();
export function pickIndex(pool, ymd) {
  if (!Array.isArray(pool) || pool.length <= GAP_DAYS) throw new Error(`the daily pool needs more than ${GAP_DAYS} stars`);
  const n = pingNumber(ymd);
  if (!(n >= 1)) throw new Error('Daily Ping starts on ' + EPOCH);
  let c = cache.get(pool); if (!c) { c = { picks: [] }; cache.set(pool, c); }
  while (c.picks.length < n) {
    const day = c.picks.length + 1, random = rng(day * 2654435761), recent = new Set(c.picks.slice(-GAP_DAYS));
    let k; do k = Math.floor(random() * pool.length); while (recent.has(k));
    c.picks.push(k);
  }
  return c.picks[n - 1];
}

// The answer for one star: the year the 1936 signal reaches the middle of its distance range, and the span of
// years its distance uncertainty allows. Any guess inside that span, give or take TOLERANCE years, counts as right.
export function answerFor(star, firstSignalYear) { // firstSignalYear: dateToYear(FIRST_SIGNAL)
  const year = Math.floor(firstSignalYear + star.d50);
  const lo = Math.min(year, Math.floor(firstSignalYear + (star.d16 ?? star.d50)));
  const hi = Math.max(year, Math.floor(firstSignalYear + (star.d84 ?? star.d50)));
  return { year, lo, hi };
}

// The clue shown before the first guess: a 20 light-year band around the star's distance (the year is 1936 plus the distance).
// Careful play always wins inside 20; at 10 even careless play almost always did.
export function clue(star) { const lo = Math.floor(star.d50 / 20) * 20; return { lo, hi: lo + 20 }; }

// One guess: 'hit', 'later' (the real year is later than the guess) or 'earlier'.
export function judge(guess, answer) {
  if (!Number.isInteger(guess)) throw new Error('a guess is a whole year');
  return guess < answer.lo - TOLERANCE ? 'later' : guess > answer.hi + TOLERANCE ? 'earlier' : 'hit';
}

// A whole round from its guesses: finished when it hits or runs out of tries.
export function play(guesses, answer) {
  const marks = [];
  for (const g of guesses.slice(0, TRIES)) { const m = judge(g, answer); marks.push(m); if (m === 'hit') break; }
  const won = marks.at(-1) === 'hit';
  return { marks, won, done: won || marks.length >= TRIES, triesLeft: TRIES - marks.length };
}

// How many years each counted guess was from the answer year, or null while the round is still going
// (shown during play, "7 years" next to an arrow would give the answer away).
export function yearsOff(guesses, answer) {
  const r = play(guesses, answer);
  return r.done ? guesses.slice(0, r.marks.length).map((g) => Math.abs(g - answer.year)) : null;
}

// Streak: days won in a row, kept as { date, won, count } for the last finished day.
// A loss or a missed day resets it; a day already recorded is never counted again.
export function updateStreak(state, ymd, won) {
  const gap = state ? dayNumber(ymd) - dayNumber(state.date) : NaN;
  if (gap === 0 || gap === -1) return state; // -1: flying west repeats a calendar date
  const runs = won && state && state.won && gap === 1;
  return { date: ymd, won, count: won ? (runs ? state.count + 1 : 1) : 0 };
}
// The streak to show on `ymd`: still alive the day after the last win, until that day's round is lost or missed.
export function streakOn(state, ymd) {
  if (!state || !state.won || !isDate(state.date)) return 0;
  const gap = dayNumber(ymd) - dayNumber(state.date);
  return Math.abs(gap) <= 1 ? state.count : 0;
}

const MARK = { later: '⬆️', earlier: '⬇️', hit: '🎯' };
// Spoiler-free: the arrows and the count, never the star or the year.
export function shareLine(ymd, marks, url = '') {
  const won = marks.at(-1) === 'hit';
  return `Who has heard us? Daily Ping #${pingNumber(ymd)} ${marks.map((m) => MARK[m]).join('')} ${won ? marks.length + '/' + TRIES : 'X/' + TRIES}${url ? '\n' + url : ''}`;
}

// Race a friend: the shared link carries the sender's guesses as "#ping=<day>-<bytes>". The bytes are scrambled so the
// answer can't be read off the link at a glance. This is not real secrecy: anyone reading this file can undo it.
// The last two bytes are a checksum, so an edited link is ignored rather than half-read. No name, nothing personal.
const scramble = (n, bytes) => { const random = rng(n); return bytes.map((b) => b ^ Math.floor(random() * 256)); };
function checksum(n, body) { let h = 2166136261 ^ n; for (const b of body) h = Math.imul(h ^ b, 16777619); return [h >>> 24, (h >>> 16) & 255]; }
export function raceHash(ymd, guesses) {
  const n = pingNumber(ymd), body = guesses.map((g) => g - 1936);
  return `#ping=${n.toString(36)}-${scramble(n, [...body, ...checksum(n, body)]).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
// The friend's guesses, or null unless the link is an untouched finished round of this same day.
export function readRace(hash, ymd, answer) {
  const n = pingNumber(ymd), m = /^#ping=([0-9a-z]+)-((?:[0-9a-f]{2}){3,5})$/.exec(hash);
  if (!m || m[1] !== n.toString(36)) return null;
  const bytes = scramble(n, m[2].match(/../g).map((h) => parseInt(h, 16))), body = bytes.slice(0, -2);
  if (checksum(n, body).some((b, i) => b !== bytes[body.length + i])) return null;
  const guesses = body.map((b) => b + 1936), r = play(guesses, answer);
  return r.done && r.marks.length === guesses.length ? guesses : null;
}
// Who won, for two finished rounds: finding the year beats running out of tries, then fewer tries, then the closer last guess.
export function raceText(mine, theirs, answer) {
  const [a, b] = [mine, theirs].map((g) => { const r = play(g, answer); return { won: r.won, tries: r.marks.length, off: yearsOff(g, answer).at(-1) }; });
  if (a.won !== b.won) return a.won ? 'You win the race: your friend ran out of tries.' : 'Your friend wins the race: they found the year.';
  if (a.tries !== b.tries) return a.tries < b.tries ? `You win the race: ${a.tries} ${a.tries === 1 ? 'try' : 'tries'} against your friend’s ${b.tries}.` : `Your friend wins the race: ${b.tries} ${b.tries === 1 ? 'try' : 'tries'} against your ${a.tries}.`;
  const same = a.won ? 'Same number of tries' : 'Neither of you found the year';
  if (a.off === b.off) return `The race is a tie. ${same}, and your last guesses were equally close.`;
  const near = Math.min(a.off, b.off) === 0 ? 'spot on' : 'closer';
  return a.off < b.off ? `You win the race. ${same}, but your last guess was ${near}.` : `Your friend wins the race. ${same}, but their last guess was ${near}.`;
}

// Time to the next star, which arrives at the player's own midnight because the day is the local date.
export const untilMidnight = (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now;
export function countdown(ms) {
  const min = Math.ceil(ms / 60000), h = Math.floor(min / 60);
  return `Next star in ${[h && `${h} h`, min % 60 && `${min % 60} min`].filter(Boolean).join(' ')}`;
}
