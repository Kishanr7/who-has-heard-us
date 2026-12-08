import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { momentFromFields, momentLabel } from '../web/date-picker.js';
import { dateToYear, replyRadius } from '../web/signal.js';
import { dailyUrl, decodeDaily, encodeMessage, decodeMessage } from '../web/share.js';

const birthday = { y: 2000, m: 2, d: 29, h: 4, minute: 15, zone: 'tz:Asia/Kolkata' };
const moment = momentFromFields(birthday, 72.8);
assert.equal(new Date(moment.instant).toISOString(), '2000-02-28T22:45:00.000Z');
assert.match(momentLabel(moment), /29 Feb 2000/);
assert.throws(() => momentFromFields({ ...birthday, y: 2001 }, 72.8));
assert.throws(() => momentFromFields({ y: 2025, m: 3, d: 9, h: 2, minute: 15, zone: 'tz:America/New_York' }, 0));
assert.equal(momentFromFields({ ...birthday, zone: 'solar' }, 15).instant, Date.UTC(2000, 1, 29, 3, 15));

const sentAt = Date.UTC(2026, 11, 8), letter = { star: 'Capella', text: 'Look up tonight', to: 'K' };
assert.deepEqual(decodeMessage('#m=' + encodeMessage({ ...letter, sentAt })), { ...letter, sentAt });
assert.deepEqual(decodeMessage('#m=' + encodeMessage(letter)), letter);
const url = dailyUrl('https://example.org/?drive#old', 'p Eridani B', '2026-12-08');
assert.deepEqual(decodeDaily(new URL(url).hash), { star: 'p Eridani B', date: '2026-12-08' });
assert.equal(decodeDaily('#star=Capella&date=2025-02-29'), null);

const file = async (name) => JSON.parse(await readFile(new URL('../web/data/' + name + '.json', import.meta.url), 'utf8'));
const [cat, hyg] = await Promise.all([file('stars'), file('stars-hyg')]);
const upper = (i, k) => hyg.rows[i]?.[hyg.cols.indexOf(k)] ?? cat.rows[i][cat.cols.indexOf(k)];
const radius = replyRadius(dateToYear(new Date('1969-07-21T02:56:15Z')), dateToYear(new Date('2026-12-08T10:30Z')));
const matches = cat.rows.filter((r, i) => {
  const far = upper(i, 'd84') ?? upper(i, 'd50'); return far != null && far <= radius;
});
assert.equal(radius.toFixed(1), '28.7');
assert.equal(matches.length, 238);
assert.equal(matches.filter((r) => r[cat.cols.indexOf('planets')].length).length, 47);
assert.equal(replyRadius(2040, 2030), 0);
const capella = cat.rows.findIndex((r, i) => upper(i, 'name') === 'Capella');
assert.equal(upper(capella, 'spect'), 'G8 III + G0 III');
assert.match(cat.types[upper(capella, 'type')], /pair of G-type giants/);
console.log('Personal dates, deep links, reply census and Capella checks passed');
