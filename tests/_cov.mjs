// Line-coverage collection for the browser tests (Chromium only). Set COVERAGE=1: each test writes the byte ranges of the page's own scripts
// that actually ran into coverage-raw/, and tests/coverage-report.mjs merges them into per-file line coverage.
import fs from 'node:fs';
const DIR = new URL('../coverage-raw/', import.meta.url); let n = 0;
export const covStart = async (page) => { if (process.env.COVERAGE) await page.coverage.startJSCoverage({ resetOnNavigation: false }).catch(() => {}); };
export const covStop = async (page, tag, base) => {
  if (!process.env.COVERAGE) return; let entries; try { entries = await page.coverage.stopJSCoverage(); } catch (_) { return; }
  fs.mkdirSync(DIR, { recursive: true }); const out = [];
  for (const e of entries) {
    if (!e.url.startsWith(base) || !/\.js(\?|$)/.test(e.url) || !e.source) continue;
    const len = e.source.length, mark = new Uint8Array(len); // paint outer ranges first, then inner ones, so a never-run block inside a run function stays uncovered
    const rs = e.functions.flatMap((f) => f.ranges).sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
    for (const r of rs) mark.fill(r.count > 0 ? 1 : 0, r.startOffset, Math.min(len, r.endOffset));
    const covered = []; let s = -1; for (let i = 0; i <= len; i++) { const m = i < len && mark[i]; if (m && s < 0) s = i; else if (!m && s >= 0) { covered.push([s, i]); s = -1; } }
    out.push({ file: new URL(e.url).pathname.replace(/^\//, ''), length: len, covered });
  }
  fs.writeFileSync(new URL(`${tag.replace(/[^\w-]/g, '_')}-${process.pid}-${n++}.json`, DIR), JSON.stringify(out));
};
