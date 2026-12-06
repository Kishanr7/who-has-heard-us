// Checks the shape of web/data/broadcasts.json: every entry has a real calendar day, a label, a blurb and an https source, and no day is listed twice.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const j = JSON.parse(fs.readFileSync(new URL('../web/data/broadcasts.json', import.meta.url), 'utf8'));
assert.ok(Array.isArray(j.broadcasts) && j.broadcasts.length > 0, 'broadcasts list is empty');
const ids = new Set(), days = new Set();
for (const b of j.broadcasts) {
  assert.ok(b.id && !ids.has(b.id), `duplicate or missing id: ${b.id}`); ids.add(b.id);
  assert.ok(b.label && b.blurb, `${b.id}: needs a label and a blurb`);
  assert.ok(Array.isArray(b.sources) && b.sources.length > 0 && b.sources.every((u) => /^https:\/\//.test(u)), `${b.id}: needs https sources`);
  assert.ok(Array.isArray(b.dates) && b.dates.length > 0, `${b.id}: needs dates`);
  for (const d of b.dates) {
    assert.match(d, /^\d{4}-\d{2}-\d{2}$/, `${b.id}: bad date ${d}`);
    const t = new Date(d + 'T00:00:00Z'); assert.equal(t.toISOString().slice(0, 10), d, `${b.id}: not a real day ${d}`);
    assert.ok(!days.has(d), `${b.id}: day ${d} is listed twice`); days.add(d);
  }
}
console.log(`broadcasts ok: ${j.broadcasts.length} entries, ${days.size} days`);
