// One command for the whole regression suite: serves ./web on a free port, runs every suite, and prints a summary.
//   node tests/run-all.mjs                run everything except the long screen-size sweep
//   node tests/run-all.mjs --full         also run the screen-size sweep (26 sizes x Chromium and WebKit)
//   node tests/run-all.mjs --coverage     collect line coverage from the Chromium runs and print the report at the end
//   node tests/run-all.mjs --unit         only the fast Node tests (no browser needed)
// Browsers: PW_DIR = folder containing node_modules/playwright (or install it in this folder). Firefox requires WebGL on the host.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const ROOT = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const args = new Set(process.argv.slice(2));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  let p;
  try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); }
  catch { r.writeHead(400).end(); return; }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, 'web', p);
  if (!f.startsWith(path.join(ROOT, 'web') + path.sep) || p.includes('\0')) { r.writeHead(403).end(); return; }
  if (!p.endsWith('/index.html') && fs.statSync(f, { throwIfNoEntry: false })?.isDirectory()) { r.writeHead(308, { location: p + '/' }).end(); return; } // as Cloudflare Pages does: /ping -> /ping/
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404).end('not found'); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }).end(b); });
});
await new Promise((res) => server.listen(0, '127.0.0.1', res)); const BASE = `http://127.0.0.1:${server.address().port}`;
const env = { ...process.env, COVERAGE: args.has('--coverage') ? '1' : '' };
if (args.has('--coverage')) fs.rmSync(path.join(ROOT, 'coverage-raw'), { recursive: true, force: true });
const run = (name, cmd, argv, extra = {}) => new Promise((resolve) => {
  const t0 = Date.now(), out = []; console.log(`\n=== ${name}`);
  const ch = spawn(cmd, argv, { cwd: ROOT, env: { ...env, ...extra } }); ch.stdout.on('data', (d) => { out.push(d); process.stdout.write(d); }); ch.stderr.on('data', (d) => { out.push(d); process.stderr.write(d); });
  ch.on('close', (code) => resolve({ name, code, secs: Math.round((Date.now() - t0) / 1000) }));
});
const node = process.execPath, T = (f) => path.join('tests', f);
const want = process.env.SUITES ? new Set(process.env.SUITES.split(',')) : null; // e.g. SUITES=geo,uat to pick suites: unit, welcome, geo, uat, ui, sizes
const on = (k) => !want || want.has(k);
const suites = [];
if (on('unit')) for (const f of ['astro.test.mjs', 'earth-nav.test.mjs', 'starball.test.mjs', 'terrain.test.mjs', 'broadcasts.test.mjs', 'data.test.mjs', 'flight.test.mjs', 'occasions.test.mjs', 'nightwatch.test.mjs', 'share.test.mjs', 'personal.test.mjs', 'signal.test.mjs', 'birthday.test.mjs', 'daily-ping.test.mjs', 'ping-replay.test.mjs', 'orrery.test.mjs']) suites.push(['unit: ' + f, node, [T(f)]]);
if (!args.has('--unit')) {
  if (on('welcome')) suites.push(['birthday screen and fallback', node, [T('welcome.e2e.mjs'), BASE]]);
  if (want?.has('terrain-live')) suites.push(['live terrain and street zoom', node, [T('terrain-live.e2e.mjs'), BASE]]);
  if (on('geo')) suites.push(['place and time (Sun, Moon, planets, stars vs Horizons and independent maths)', node, [T('geo.e2e.mjs'), BASE]]);
  if (on('uat')) suites.push(['user journeys, facts on screen vs data (Chromium, WebKit, phone profiles)', node, [T('uat.e2e.mjs'), BASE], { PROFILES: process.env.PROFILES || 'desktop,pixel7,iphone13,webkitDesktop' }]);
  if (on('ui')) suites.push(['UI profiles, layout audit, console errors, CSP (10 devices)', node, [T('e2e-ui.mjs'), BASE, path.join(process.env.OUT || ROOT, 'e2e-out')]]);
  if (args.has('--full') && on('sizes')) suites.push(['screen-size sweep (26 sizes in ' + (env.ENGINES || 'chromium,webkit') + ')', node, [T('e2e-sizes.mjs'), BASE, path.join(process.env.OUT || ROOT, 'sizes-out')]]);
}
const results = []; for (const [n, c, a, x] of suites) results.push(await run(n, c, a, x));
server.close();
if (args.has('--coverage')) { console.log('\n=== line coverage (Chromium runs)'); await run('coverage report', node, [T('coverage-report.mjs'), '--ranges']); }
console.log('\n================ SUMMARY'); for (const r of results) console.log(`${r.code === 0 ? 'PASS' : 'FAIL'}  ${String(r.secs).padStart(4)}s  ${r.name}`);
const bad = results.filter((r) => r.code !== 0); console.log(bad.length ? `\n${bad.length} of ${results.length} suites failed` : `\nall ${results.length} suites passed`); process.exit(bad.length ? 1 : 0);
