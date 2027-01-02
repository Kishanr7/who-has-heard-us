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
const CSP = fs.readFileSync(new URL('../web/_headers', import.meta.url), 'utf8').match(/^[ \t]*Content-Security-Policy:[ \t]*(.+)$/mi)[1];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const report = [];

for (const t of TARGETS) {
  if (only && !only.includes(t.name)) continue;
  const res = { target: t.name, pass: [], fail: [], notes: [] };
  let browser;
  try { browser = await t.engine.launch(); } catch (e) { res.fail.push('launch: ' + e.message.split('\n')[0]); report.push(res); continue; }
  const ctx = await browser.newContext({ ...t.dev, geolocation: { latitude: 48.86, longitude: 2.35 }, permissions: ['geolocation'] });
  await ctx.addInitScript(() => { try { localStorage.setItem('heard-us-intro-seen', '1'); } catch (_) { /* ignore */ } setInterval(() => document.body && document.body.classList.remove('ui-idle'), 250); });
  await ctx.addInitScript(() => {
    const get = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    window.locationRequests = 0;
    navigator.geolocation.getCurrentPosition = (...args) => { window.locationRequests++; get(...args); };
  });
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
  // The eye disables taps immediately. Audit only once the controls finish fading.
  const toggleControls = async (hidden) => {
    await page.click('#eye');
    await page.waitForFunction((hidden) => {
      const opacity = hidden ? '0' : '1';
      return document.body.classList.contains('ui-hidden') === hidden &&
        ['.brand', '.views', '#settings', '#events'].every((selector) =>
          getComputedStyle(document.querySelector(selector)).opacity === opacity);
    }, hidden, { timeout: 5000 });
  };
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${t.name}-${n}.png`) }).catch(() => {});

  await step('loads', async () => { await page.goto(BASE + '/?drive', { waitUntil: 'load' }); await page.waitForFunction(() => window.__heard && window.__heard.S, null, { timeout: 45000 }); await page.waitForTimeout(1500); });
  res.notes.push(await page.evaluate(() => { const c = document.createElement('canvas'); return 'webgl2=' + !!c.getContext('webgl2'); }).catch(() => 'webgl?'));
  await step('local fonts load under the site CSP', () => page.evaluate(async () => {
    for (const font of ['600 20px Nunito', '600 20px Fraunces', 'italic 400 20px Fraunces']) {
      const faces = await document.fonts.load(font, 'Earth');
      if (!faces.length || !faces.every(face => face.status === 'loaded')) return false;
    }
    return true;
  }));
  await shot('sky');
  await overlapCheck('sky');

  if (!t.dev.hasTouch) await step('brand hover text is readable and on top', async () => {
    await page.hover('.brand'); await page.waitForTimeout(400);
    const r = await page.evaluate(() => { const p = document.querySelector('.brand p'); const b = p.getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { shown: getComputedStyle(p).display !== 'none' && b.height > 10, top: !!e && !!e.closest('.brand') }; });
    await shot('brand-hover'); await page.mouse.move(700, 450); return r.shown && r.top;
  });
  await step('views switch', async () => {
    for (const [id, on] of [['vSpace', 'From above'], ['vSolar', 'Planets'], ['vSky', 'Your sky']]) { await page.click('#' + id); await page.locator('#' + id + '[aria-pressed=true]').waitFor({ timeout: 8000 }); if (id === 'vSpace') { await shot('space'); await overlapCheck('space'); } if (id === 'vSolar') { await shot('planets'); await overlapCheck('planets'); } if ((await page.getAttribute('#' + id, 'aria-pressed')) !== 'true') return false; }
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
    await page.selectOption('#dtD', '15'); await page.selectOption('#dtM', '6'); await page.fill('#dtY', '2001'); await page.click('#dtGo'); await page.waitForTimeout(1200);
    const card = await page.evaluate(() => document.getElementById('info').classList.contains('on') || /2001/.test(document.getElementById('where').textContent + document.getElementById('stat').textContent)); await shot('birthday'); await overlapCheck('birthday card');
    await page.evaluate(() => document.querySelector('#info .close')?.click()); return card;
  });
  await step('back to now', async () => { const b = await page.$('#tonight:not([hidden])'); if (b) { await b.click(); await page.waitForTimeout(500); } });
  await step('Daily Ping', async () => { await page.click('#dailyBtn'); await page.waitForSelector('#pingBox', { timeout: 10000 }); await shot('daily'); await page.click('#pingBox [data-p=close]'); await page.waitForTimeout(200); return (await page.locator('#pingBox').count()) === 0; });
  await step('Transit hunt', async () => { await page.click('#huntBtn'); await page.waitForTimeout(600); const on = await page.evaluate(() => document.getElementById('info').classList.contains('on')); await shot('hunt'); await page.evaluate(() => document.querySelector('#info .close')?.click()); return on; });
  await step('event chips', async () => { const n = await page.locator('#events .chip').count(); for (let i = 0; i < Math.min(n, 3); i++) { await page.locator('#events .chip').nth(i).click(); await page.waitForTimeout(300); } return n >= 4; });
  await step('race plays', async () => { await page.click('#raceBtn'); await page.waitForFunction(() => !document.getElementById('raceHud').hidden, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(1500); const on = await page.evaluate(() => !document.getElementById('raceHud').hidden); await shot('race'); await overlapCheck('race'); await page.click('#raceBtn'); await page.waitForTimeout(300); await page.click('#vSky'); await page.waitForTimeout(500); return on; });
  await step('tap a star opens details', async () => {
    await page.evaluate(() => window.__heard.setView && window.__heard.setView('sky')); await page.waitForTimeout(300);
    // Centre a bright, unobscured catalogue star in a real night sky. This path must
    // exercise the pointer handler. Opening an unrelated card would hide picking bugs.
    const pt = await page.evaluate(() => {
      const h = window.__heard;
      h.setSkyDate(new Date(Date.UTC(2026, 11, 5, 22) - Number(document.getElementById('lon').value) * 240000));
      const p = h.sky.stars.geometry.attributes.position.array;
      const bright = h.S.name.map((_, i) => i).filter((i) => h.S.name[i] && h.S.mag[i] < 3 &&
        h.sky.alt[i] > .35 && h.sky.alt[i] < 1.25 && !h.sky.hid[i]).sort((i,j) => h.S.mag[i] - h.S.mag[j]);
      const i = bright[0];
      if (i == null) throw new Error('No bright star above the horizon');
      h.look(Math.atan2(p[i*3], -p[i*3+2]) * 180/Math.PI, h.sky.alt[i] * 180/Math.PI);
      h.frame();
      return { x: innerWidth / 2, y: innerHeight / 2, name: h.S.name[i] };
    });
    const obscured = await page.evaluate(({x,y}) => document.elementFromPoint(x,y) !== window.__heard.renderer.domElement, pt);
    if (obscured) await toggleControls(true);
    const target = await page.evaluate(({x,y}) => document.elementFromPoint(x,y)?.tagName, pt);
    if (target !== 'CANVAS') throw new Error('star covered by ' + target);
    await page.mouse.click(pt.x, pt.y);
    const title = await page.locator('#info.on h2').textContent({ timeout: 4000 });
    // Wait only for the card entrance. The planet previews may animate forever.
    await page.waitForFunction(() => !document.getElementById('info').getAnimations({ subtree: true })
      .some(a => a.animationName === 'infoIn' || a.animationName === 'infoFade'), null, { timeout: 4000 });
    await shot('info'); await overlapCheck('info');
    await page.evaluate(() => document.querySelector('#info .close')?.click());
    if (obscured) await toggleControls(false);
    if (!title.includes(pt.name)) throw new Error(`aimed at ${pt.name}, got ${title}`);
  });
  await step('crew log: patches are awarded and listed', async () => {
    await page.evaluate(() => window.__heard.showBody('moon')); await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('#info .close')?.click());
    await page.evaluate(() => document.getElementById('events').scrollTo?.(99999, 0)); await page.evaluate(() => document.getElementById('crewBtn').click()); await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ got: document.querySelectorAll('#info .patch.got').length, all: document.querySelectorAll('#info .patch').length, on: document.getElementById('info').classList.contains('on') }));
    await shot('crew'); await overlapCheck('crew log'); await page.evaluate(() => document.querySelector('#info .close')?.click()); return r.on && r.all === 13 && r.got >= 1;
  });
  await step('credits open', async () => { await page.click('#credits summary'); await page.waitForTimeout(250); const h = await page.evaluate(() => Math.round(document.getElementById('credits').getBoundingClientRect().height)); await shot('credits'); await page.click('#credits summary'); return h > 60 && h < page.viewportSize().height; });
  await step('help opens intro', async () => { await page.click('#helpBtn'); await page.waitForTimeout(400); const vis = await page.evaluate(() => !!document.querySelector('[role=dialog]')); await shot('intro'); await page.keyboard.press('Escape'); return vis; });
  await step('hide controls (eye): ? slides next to it and back', async () => {
    const pos = () => page.evaluate(() => { const h = document.getElementById('helpBtn').getBoundingClientRect(), e = document.getElementById('eye').getBoundingClientRect(); return { hx: h.left, ex: e.left, gap: Math.round(e.left - h.right) }; });
    const settle = async (ok) => { let last = await pos(), same = 0; for (let k = 0; k < 100; k++) { await page.waitForTimeout(150); const n = await pos(); same = n.hx === last.hx && n.ex === last.ex ? same + 1 : 0; last = n; if (ok(n) && same >= 3) break; } return last; }; // a slow machine starts and finishes the slide late: wait until the button is where it should end up, and has stopped
    const before = await pos(); await toggleControls(true); await settle((n) => n.hx > before.hx + 30);
    const hidden = await page.evaluate(() => document.body.classList.contains('ui-hidden')), mid = await pos();
    await overlapCheck('controls hidden');
    await toggleControls(false); await settle((n) => Math.abs(n.hx - before.hx) < 2); const after = await pos();
    res.notes.push(`? slide ${Math.round(before.hx)}->${Math.round(mid.hx)}->${Math.round(after.hx)} (gap ${mid.gap}px)`);
    return hidden && mid.gap >= 0 && mid.gap <= 16 && Math.abs(after.hx - before.hx) < 2 && mid.hx > before.hx + 30;
  });
  await step('location requires an explicit request', async () => {
    if (await page.evaluate(() => window.locationRequests !== 0)) return false;
    if (!await page.isVisible('#settings .opts summary')) await page.click('#moreBtn');
    if (!await page.isVisible('#geo')) await page.click('#settings .opts summary');
    await page.click('#geo');
    await page.waitForFunction(() => /48\.9|48\.86/.test(document.getElementById('where').textContent), null, { timeout: 10000 });
    return page.evaluate(() => window.locationRequests === 1);
  });
  await covStop(page, 'ui-' + t.name, BASE + '/');
  if (errors.length) bad('console errors', [...new Set(errors)].slice(0, 3).join(' | ')); else ok('no console errors');
  if (failed.length) res.notes.push('failed requests: ' + [...new Set(failed)].slice(0, 3).join(', '));
  report.push(res);
  await browser.close();
}
for (const r of report) {
  console.log(`\n== ${r.target}  pass ${r.pass.length}  fail ${r.fail.length}  (${r.notes.join('; ')})`);
  for (const f of r.fail) console.log('   FAIL ' + f);
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
process.exitCode = report.some((r) => r.fail.length) ? 1 : 0;
