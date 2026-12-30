// The Daily Ping replay: what the 3D view shows after a round. The 1936 signal leaves Earth, crosses the years the
// player guessed and stops at the star. Pure arithmetic and wording (no DOM, no clock), tested in tests/ping-replay.test.mjs;
// app.js draws it.
import { judge } from './daily-ping.js';

export const SECONDS = 8;

// Where everything sits, in light-years from Earth. A guess is a whole calendar year, so its ring takes the point of that
// year nearest the star: a guess of the right year lands exactly on it.
export function replayPlan({ d50, first, answer, guesses, friend = [] }) {
  const ring = (friend) => (year, k) => ({
    n: k + 1, friend, year, off: Math.abs(year - answer.year), late: year > answer.year, hit: judge(year, answer) === 'hit',
    ly: Math.max(0, Math.min(Math.max(d50, year - first), year + 1 - first)),
  });
  const rings = [...friend.map(ring(true)), ...guesses.map(ring(false))]; // the player's last: on a shared year their caption is the one that stays
  // Keep the star readable: a wild guess far beyond it may fall outside the picture (the card still lists it).
  const fit = Math.min(d50 * 2.2, Math.max(d50, ...rings.map((r) => r.ly)));
  return { d50, first, rings, fit };
}

// Distance the signal has covered at progress p (0 to 1): quick at first, slowing as it nears the star.
export const travelled = (p, d50) => d50 * (1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 1.8));

export function ringText(ring) {
  const who = ring.friend ? 'Friend’s guess' : 'Guess';
  if (ring.off === 0) return `${who} ${ring.n}: ${ring.year}, spot on`;
  return `${who} ${ring.n}: ${ring.year}, ${ring.off} ${ring.off === 1 ? 'year' : 'years'} ${ring.hit ? 'off, close enough' : ring.late ? 'too late' : 'too early'}`;
}

export function arrivalText(name, d50, answer, passed) {
  const range = answer.lo === answer.hi ? '' : ` (between ${answer.lo} and ${answer.hi}, from the measured distance)`;
  return `The signal reached ${name} in ${answer.year}${range}, after ${d50.toFixed(1)} years. It had passed ${passed.toLocaleString('en')} ${passed === 1 ? 'star' : 'stars'} in our catalogue on the way.`;
}
