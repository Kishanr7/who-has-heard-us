// The Daily Ping replay: rings sit at the guessed years, the signal ends exactly at the star, and the wording matches the round.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replayPlan, travelled, ringText, arrivalText } from '../web/ping-replay.js';
import { answerFor } from '../web/daily-ping.js';
import { dailyPool } from '../web/birthday.js';
import { FIRST_SIGNAL, dateToYear } from '../web/signal.js';
const read = (f) => JSON.parse(readFileSync(new URL('../web/data/' + f, import.meta.url)));
const pool = dailyPool(read('birthday.json'), read('birthday-hyg.json')), first = dateToYear(new Date(FIRST_SIGNAL));

assert.equal(travelled(0, 40), 0); assert.equal(travelled(1, 40), 40); assert.equal(travelled(2, 40), 40, 'never past the star');
for (let p = 0, last = -1; p <= 1; p += .01) { const d = travelled(p, 40); assert.ok(d > last, 'always moving outward'); last = d; }

for (const s of pool) {
  const answer = answerFor(s, first), plan = replayPlan({ d50: s.d50, first, answer, guesses: [answer.year - 7, answer.year + 3, answer.year] });
  assert.equal(Math.floor(first + travelled(1, s.d50)), answer.year, `${s.name}: the replay ends on the answer year`);
  const [early, late, right] = plan.rings;
  assert.ok(early.ly < s.d50 && late.ly > s.d50, `${s.name}: rings on the correct side of the star`);
  assert.equal(right.ly, s.d50, `${s.name}: the right year lands on the star`);
  assert.ok(plan.fit >= s.d50 && plan.fit <= s.d50 * 2.2);
}
const answer = { year: 1985, lo: 1985, hi: 1985 }, plan = replayPlan({ d50: 48.8, first, answer, guesses: [1936, 1986, 1985, 1990] });
assert.ok(plan.rings[0].ly >= 0 && plan.rings[0].ly < 1);
assert.deepEqual(plan.rings.map(ringText), ['Guess 1: 1936, 49 years too early', 'Guess 2: 1986, 1 year off, close enough', 'Guess 3: 1985, spot on', 'Guess 4: 1990, 5 years too late']);
{ const race = replayPlan({ d50: 48.8, first, answer, guesses: [1955, 1985], friend: [1978] });
  assert.deepEqual(race.rings.map((r) => [r.friend, r.year]), [[true, 1978], [false, 1955], [false, 1985]]);
  assert.deepEqual(race.rings.map(ringText), ['Friend’s guess 1: 1978, 7 years too early', 'Guess 1: 1955, 30 years too early', 'Guess 2: 1985, spot on']); }
assert.equal(arrivalText('Example star', 48.8, answer, 1), 'The signal reached Example star in 1985, after 48.8 years. It had passed 1 star in our catalogue on the way.');
assert.match(arrivalText('X', 48.8, { year: 1985, lo: 1983, hi: 1988 }, 1200), /between 1983 and 1988.*1,200 stars/);
console.log(`Daily Ping replay checks passed (${pool.length} stars)`);
