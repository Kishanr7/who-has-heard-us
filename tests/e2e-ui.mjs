// Cross-browser UI check with Playwright (Chromium, Firefox, WebKit) and phone/desktop profiles.
// Usage: node tests/e2e-ui.mjs [baseUrl] [outDir]      (PW_DIR = folder that contains node_modules/playwright, if not installed here)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire((process.env.PW_DIR ? process.env.PW_DIR.replace(/[\\/]*$/, '/') : process.cwd() + '/') + 'x.js');
import { covStart, covStop } from './_cov.mjs';
const { chromium, firefox, webkit, devices } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8765').replace(/\/$/, '');
const OUT = process.argv[3] || path.join(process.cwd(), 'e2e-out');
fs.mkdirSync(OUT, { recursive: true });
const audit = fs.readFileSync(new URL('./ui-audit.js', import.meta.url), 'utf8');

const TARGETS = [
  { name: 'pixel7-chrome', engine: chromium, dev: devices['Pixel 7'] },
  { name: 'galaxy-s9-chrome', engine: chromium, dev: devices['Galaxy S9+'] },
  { name: 'iphone13-safari', engine: webkit, dev: devices['iPhone 13'] },
  { name: 'iphone-se-safari', engine: webkit, dev: devices['iPhone SE'] },
  { name: 'ipad-safari', engine: webkit, dev: devices['iPad (gen 7)'] },
  { name: 'windows-chrome', engine: chromium, dev: { viewport: { width: 1440, height: 900 } } },
  { name: 'windows-firefox', engine: firefox, dev: { viewport: { width: 1440, height: 900 } } },
  { name: 'mac-safari', engine: webkit, dev: { viewport: { width: 1440, height: 900 } } },
  { name: 'laptop-chrome-1280', engine: chromium, dev: { viewport: { width: 1280, height: 720 } } },
  { name: 'phone-landscape', engine: chromium, dev: { ...devices['Pixel 7 landscape'] } },
];
const CSP = (fs.readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8').match(/Content-Security-Policy\s*=\s*"([^"]+)"/) || [])[1];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const report = [];

for (const t of TARGETS) {
  if (only && !only.includes(t.name)) continue;
  const res = { target: t.name, pass: [], fail: [], notes: [] };
  let browser;
  try { browser = await t.engine.launch(); } catch (e) { res.fail.push('launch: ' + e.message.split('\n')[0]); report.push(res); continue; }
  const ctx = await browser.newContext({ ...t.dev, geolocation: { latitude: 48.86, longitude: 2.35 }, permissions: ['geolocation'] });
  await ctx.addInitScript(() => { try { localStorage.setItem('heard-us-intro-seen', '1'); } catch (_) { /* ignore */ } setInterval(() => document.body && document.body.classList.remove('ui-idle'), 250); });
  const page = await ctx.newPage(); await covStart(page);
  if (/localhost|127\.0\.0\.1/.test(BASE) && CSP) await ctx.route(BASE + '/**', async (route) => { // the live site sends this policy; the local server does not, so add it
    if (route.request().resourceType() !== 'document') return route.continue();
    const resp = await route.fetch(); await route.fulfill({ response: resp, headers: { ...resp.headers(), 'content-security-policy': CSP } });
  });
  const errors = [], failed = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('requestfailed', (r) => failed.push(r.url().slice(0, 100)));
  const ok = (n) => res.pass.push(n), bad = (n, d) => res.fail.push(n + (d ? ': ' + d : ''));
  const step = async (n, fn) => { try { const r = await fn(); if (r === false) bad(n); else ok(n); } catch (e) { bad(n, e.message.split('\n')[0].slice(0, 140)); } };
  const overlapCheck = async (n) => { const r = await page.evaluate(audit); const issues = [...r.overlaps, ...r.covered.map((x) => 'COVERED ' + x), ...r.offscreen.map((x) => 'OFF ' + x), ...r.small.map((x) => 'SMALL ' + x)]; if (issues.length) bad('layout ' + n, issues.slice(0, 4).join('; ') + ' | ' + r.size + ' ' + r.boxes.filter((b) => /settings|info/.test(b)).join(' ; ')); else ok('layout ' + n); };
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${t.name}-${n}.png`) }).catch(() => {});

  await step('loads', async () => { await page.goto(BASE + '/?drive', { waitUntil: 'load' }); await page.waitForFunction(() => window.__heard && window.__heard.S, null, { timeout: 45000 }); await page.waitForTimeout(1500); });
  res.notes.push(await page.evaluate(() => { const c = document.createElement('canvas'); return 'webgl2=' + !!c.getContext('webgl2'); }).catch(() => 'webgl?'));
  await shot('sky');
  await overlapCheck('sky');

  if (!t.dev.hasTouch) await step('brand hover text is readable and on top', async () => {
    await page.hover('.brand'); await page.waitForTimeout(400);
    const r = await page.evaluate(() => { const p = document.querySelector('.brand p'); const b = p.getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { shown: getComputedStyle(p).display !== 'none' && b.height > 10, top: !!e && !!e.closest('.brand') }; });
    await shot('brand-hover'); await page.mouse.move(700, 450); return r.shown && r.top;
  });
  await step('views switch', async () => {
    for (const [id, on] of [['vSpace', 'From above'], ['vSolar', 'Planets'], ['vSky', 'Your sky']]) { await page.click('#' + id); await page.waitForTimeout(700); if (id === 'vSpace') { await shot('space'); await overlapCheck('space'); } if (id === 'vSolar') { await shot('planets'); await overlapCheck('planets'); } if ((await page.getAttribute('#' + id, 'aria-pressed')) !== 'true') return false; }
  });
  await step('names toggle', async () => {
    await page.click('#moreBtn'); await page.waitForTimeout(200);
    await page.click('label:has(#names)'); const off = await page.evaluate(() => document.body.classList.contains('names-off'));
    await page.click('label:has(#names)'); const on = await page.evaluate(() => !document.body.classList.contains('names-off'));
    await page.click('#moreBtn'); return off && on;
  });
  await step('bar opens from its own background', async () => {
    const bar = await page.$('#settings'); const b = await bar.boundingBox();
    await page.mouse.click(b.x + 8, b.y + b.height - 5); await page.waitForTimeout(250);
    const open = await page.evaluate(() => document.getElementById('settings').classList.contains('open')); await shot('bar-open'); await overlapCheck('bar open');
    await page.click('#moreBtn'); return open;
  });
  await step('Your date opens the picker', async () => {
    await page.click('#events .chip:has-text("Your date")'); await page.waitForTimeout(300);
    const vis = await page.isVisible('#dtD'); await shot('your-date'); await overlapCheck('date picker open'); if (!vis) return false;
    await page.selectOption('#dtM', '6'); await page.fill('#dtY', '2001'); await page.click('#dtGo'); await page.waitForTimeout(1200);
    const card = await page.evaluate(() => document.getElementById('info').classList.contains('on') || /2001/.test(document.getElementById('where').textContent + document.getElementById('stat').textContent)); await shot('birthday'); await overlapCheck('birthday card');
    await page.evaluate(() => document.querySelector('#info .close')?.click()); return card;
  });
  await step('back to tonight', async () => { const b = await page.$('#tonight:not([hidden])'); if (b) { await b.click(); await page.waitForTimeout(500); } });
  await step('Star of the day', async () => { await page.click('#dailyBtn'); await page.waitForTimeout(600); const on = await page.evaluate(() => document.getElementById('info').classList.contains('on')); await shot('daily'); await overlapCheck('daily'); await page.evaluate(() => document.querySelector('#info .close')?.click()); return on; });
  await step('Transit hunt', async () => { await page.click('#huntBtn'); await page.waitForTimeout(600); const on = await page.evaluate(() => document.getElementById('info').classList.contains('on')); await shot('hunt'); await page.evaluate(() => document.querySelector('#info .close')?.click()); return on; });
  await step('event chips', async () => { const n = await page.locator('#events .chip').count(); for (let i = 0; i < Math.min(n, 3); i++) { await page.locator('#events .chip').nth(i).click(); await page.waitForTimeout(300); } return n >= 4; });
  await step('race plays', async () => { await page.click('#raceBtn'); await page.waitForFunction(() => !document.getElementById('raceHud').hidden, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(1500); const on = await page.evaluate(() => !document.getElementById('raceHud').hidden); await shot('race'); await overlapCheck('race'); await page.click('#raceBtn'); await page.waitForTimeout(300); await page.click('#vSky'); await page.waitForTimeout(500); return on; });
  await step('tap a star opens details', async () => {
    await page.evaluate(() => window.__heard.setView && window.__heard.setView('sky')); await page.waitForTimeout(300);
    const pt = await page.evaluate(() => { const h = window.__heard; const S = h.S; for (let i = 0; i < S.n && i < 4000; i++) { if (S.name[i] && h.sky.alt[i] > 0.4) { const p = h.sky.project?.(i); if (p) return p; } } return null; });
    if (!pt) { res.notes.push('star tap: used pick fallback'); await page.evaluate(() => window.__heard.showBody('moon')); }
    else await page.mouse.click(pt.x, pt.y);
    await page.waitForTimeout(500); const on = await page.evaluate(() => document.getElementById('info').classList.contains('on')); await shot('info'); await overlapCheck('info'); await page.evaluate(() => document.querySelector('#info .close')?.click()); return on;
  });
  await step('crew log: patches are awarded and listed', async () => {
    await page.evaluate(() => window.__heard.showBody('moon')); await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('#info .close')?.click());
    await page.evaluate(() => document.getElementById('events').scrollTo?.(99999, 0)); await page.evaluate(() => document.getElementById('crewBtn').click()); await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ got: document.querySelectorAll('#info .patch.got').length, all: document.querySelectorAll('#info .patch').length, on: document.getElementById('info').classList.contains('on') }));
    await shot('crew'); await overlapCheck('crew log'); await page.evaluate(() => document.querySelector('#info .close')?.click()); return r.on && r.all === 10 && r.got >= 1;
  });
  await step('credits open', async () => { await page.click('#credits summary'); await page.waitForTimeout(250); const h = await page.evaluate(() => Math.round(document.getElementById('credits').getBoundingClientRect().height)); await shot('credits'); await page.click('#credits summary'); return h > 60 && h < page.viewportSize().height; });
  await step('help opens intro', async () => { await page.click('#helpBtn'); await page.waitForTimeout(400); const vis = await page.evaluate(() => !!document.querySelector('[role=dialog]')); await shot('intro'); await page.keyboard.press('Escape'); return vis; });
  await step('hide controls (eye): ? slides next to it and back', async () => {
    const pos = () => page.evaluate(() => { const h = document.getElementById('helpBtn').getBoundingClientRect(), e = document.getElementById('eye').getBoundingClientRect(); return { hx: h.left, ex: e.left, gap: Math.round(e.left - h.right) }; });
    const settle = async (ok) => { let last = await pos(), same = 0; for (let k = 0; k < 100; k++) { await page.waitForTimeout(150); const n = await pos(); same = n.hx === last.hx && n.ex === last.ex ? same + 1 : 0; last = n; if (ok(n) && same >= 3) break; } return last; }; // a slow machine starts and finishes the slide late: wait until the button is where it should end up, and has stopped
    const before = await pos(); await page.click('#eye'); await settle((n) => n.hx > before.hx + 30);
    const hidden = await page.evaluate(() => document.body.classList.contains('ui-hidden')), mid = await pos();
    await page.click('#eye'); await settle((n) => Math.abs(n.hx - before.hx) < 2); const after = await pos();
    res.notes.push(`? slide ${Math.round(before.hx)}->${Math.round(mid.hx)}->${Math.round(after.hx)} (gap ${mid.gap}px)`);
    return hidden && mid.gap >= 0 && mid.gap <= 16 && Math.abs(after.hx - before.hx) < 2 && mid.hx > before.hx + 30;
  });
  await step('device location used', async () => { const p = new URL(BASE + '/'); const pg = await ctx.newPage(); await pg.goto(p.href, { waitUntil: 'load' }); await pg.waitForFunction(() => /48\.9|48\.86/.test(document.getElementById('where').textContent), null, { timeout: 60000 }); await pg.close(); });
  if (errors.length) bad('console errors', [...new Set(errors)].slice(0, 3).join(' | ')); else ok('no console errors');
  if (failed.length) res.notes.push('failed requests: ' + [...new Set(failed)].slice(0, 3).join(', '));
  report.push(res);
  await covStop(page, 'ui-' + t.name, BASE + '/');
  await browser.close();
}
for (const r of report) {
  console.log(`\n== ${r.target}  pass ${r.pass.length}  fail ${r.fail.length}  (${r.notes.join('; ')})`);
  for (const f of r.fail) console.log('   FAIL ' + f);
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
process.exitCode = report.some((r) => r.fail.length) ? 1 : 0;
