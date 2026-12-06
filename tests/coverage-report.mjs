// Merges the coverage the browser tests collected (coverage-raw/, written when COVERAGE=1) and prints, per file, how many executable lines ran,
// plus the line ranges that never ran. A line counts as run when any of its non-blank, non-comment characters was executed.
// Usage: node tests/coverage-report.mjs [--ranges] [--min=NN]
import fs from 'node:fs';
const RAW = new URL('../coverage-raw/', import.meta.url), WEB = new URL('../web/', import.meta.url);
if (!fs.existsSync(RAW)) { console.log('no coverage data: run the browser tests with COVERAGE=1 first'); process.exit(1); }
const per = new Map();
for (const f of fs.readdirSync(RAW)) for (const e of JSON.parse(fs.readFileSync(new URL(f, RAW), 'utf8'))) { const p = per.get(e.file) || { length: e.length, ranges: [] }; p.ranges.push(...e.covered); per.set(e.file, p); }
const min = +((process.argv.find((a) => a.startsWith('--min=')) || '').slice(6) || 0); let tot = 0, run = 0, below = [];
const rows = [];
for (const [file, p] of [...per].sort()) {
  const path = new URL(file, WEB); if (!fs.existsSync(path)) continue; const src = fs.readFileSync(path, 'utf8'); if (src.length !== p.length) { /* line endings differ: still usable */ }
  const mark = new Uint8Array(src.length); for (const [s, e] of p.ranges) mark.fill(1, s, Math.min(src.length, e));
  const lines = src.split('\n'); let off = 0, ex = 0, hit = 0; const miss = []; let inBlock = false;
  lines.forEach((ln, i) => {
    const start = off; off += ln.length + 1; let t = ln.trim(); if (inBlock) { if (t.includes('*/')) inBlock = false; return; } if (t.startsWith('/*') && !t.includes('*/')) { inBlock = true; return; }
    if (!t || t.startsWith('//') || /^[}\])];?,?$/.test(t)) return; ex++; let covered = false; for (let k = 0; k < ln.length; k++) if (mark[start + k] && ln[k].trim()) { covered = true; break; }
    if (covered) hit++; else miss.push(i + 1);
  });
  tot += ex; run += hit; rows.push([file, hit, ex, miss]); if (ex && hit / ex * 100 < min) below.push(file);
}
console.log('file'.padEnd(18), 'run / lines', '   %'); for (const [f, h, e, miss] of rows) { console.log(f.padEnd(18), `${h} / ${e}`.padEnd(12), `${(e ? h / e * 100 : 100).toFixed(1)}%`); if (process.argv.includes('--ranges') && miss.length) { const rg = []; let a = miss[0], b = a; for (const m of miss.slice(1)) { if (m === b + 1) b = m; else { rg.push(a === b ? `${a}` : `${a}-${b}`); a = b = m; } } rg.push(a === b ? `${a}` : `${a}-${b}`); console.log('   never run:', rg.join(', ')); } }
console.log('TOTAL'.padEnd(18), `${run} / ${tot}`.padEnd(12), `${(run / tot * 100).toFixed(1)}%`);
if (below.length) { console.log('below the minimum:', below.join(', ')); process.exit(1); }
