// Earth's outbound signal starts with the Berlin TV broadcast (1 August 1936): earlier dates count from there,
// and no listed broadcast is older than that (early AM radio mostly stayed below the ionosphere).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRST_SIGNAL, signalStart, dateToYear } from '../web/signal.js';

const first = dateToYear(new Date(FIRST_SIGNAL));
assert.equal(new Date(FIRST_SIGNAL).toISOString(), '1936-08-01T12:00:00.000Z');
assert.equal(signalStart(new Date('1920-11-02T12:00:00Z')), first, 'a 1920 date counts from 1936');
assert.equal(signalStart(new Date('1936-08-01T12:00:00Z')), first);
const later = new Date('1990-05-17T00:00:00Z');
assert.equal(signalStart(later), dateToYear(later), 'later dates are unchanged');

const broadcasts = JSON.parse(readFileSync(new URL('../web/data/broadcasts.json', import.meta.url))).broadcasts;
for (const b of broadcasts) for (const d of b.dates) assert.ok(Date.parse(d + 'T23:59:59Z') >= FIRST_SIGNAL - 86400000, `${b.id}: ${d} is before the Berlin TV broadcast`);
const events = JSON.parse(readFileSync(new URL('../web/data/events.json', import.meta.url))).events;
for (const e of events) assert.ok(!/whatever was playing on the radio/i.test(JSON.stringify(e)), `${e.id}: radio claim`);
const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
assert.ok(!/playing on the radio/i.test(app), 'app.js still claims 1920s radio escaped');
console.log('Signal start checks passed');
