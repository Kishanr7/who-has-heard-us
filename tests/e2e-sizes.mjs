// Screen-size sweep: opens the page at many sizes (phones, tablets, laptops, large monitors; portrait and landscape)
// and, in each, runs the layout audit in every main state. Usage: node tests/e2e-sizes.mjs [baseUrl] [outDir]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire((process.env.PW_DIR ? process.env.PW_DIR.replace(/[\\/]*$/, '/') : process.cwd() + '/') + 'x.js');
const { chromium, webkit, firefox } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8765').replace(/\/$/, '');
const OUT = process.argv[3] || path.join(process.cwd(), 'sizes-out');
fs.mkdirSync(OUT, { recursive: true });
const audit = fs.readFileSync(new URL('./ui-audit.js', import.meta.url), 'utf8');
const CSP = fs.readFileSync(new URL('../web/_headers', import.meta.url), 'utf8').match(/^[ \t]*Content-Security-Policy:[ \t]*(.+)$/mi)[1];
const SIZES = [[280, 520], [320, 480], [320, 568], [360, 500], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [480, 800], [600, 960], [768, 1024], [820, 1180], [1024, 768], [1024, 1366],
  [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440], [568, 320], [667, 375], [740, 360], [844, 390], [915, 412], [1024, 600], [1280, 500]];
const engines = process.env.ENGINES ? process.env.ENGINES.split(',') : ['chromium', 'webkit'];
const bad = [];
let checks = 0;
for (const en of engines) {
  const engine = { chromium, webkit, firefox }[en];
  if (!engine?.launch) throw new Error(`Unknown layout test browser: ${en}`);
  // Without these, headless Chromium on Windows draws in software: under one frame a second on a large screen.
  const browser = await engine.launch(en === 'chromium' && process.platform === 'win32' ? { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] } : {});
  for (const [w, h] of SIZES) {
    const touch = w <= 900 || h <= 520;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch && en === 'chromium', deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { try { localStorage.setItem('heard-us-intro-seen', '1'); } catch (_) { /* ignore */ } setInterval(() => document.body && document.body.classList.remove('ui-idle'), 250); });
    const page = await ctx.newPage();
    if (/localhost|127\.0\.0\.1/.test(BASE) && CSP) await ctx.route(BASE + '/**', async (route) => { if (route.request().resourceType() !== 'document') return route.continue(); const resp = await route.fetch(); await route.fulfill({ response: resp, headers: { ...resp.headers(), 'content-security-policy': CSP } }); });
    const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 100)));
    const tag = `${en} ${w}x${h}`;
    const check = async (state) => {
      checks++;
      const r = await page.evaluate(audit);
      const issues = [...r.overlaps, ...r.covered.map((x) => 'COVERED ' + x), ...r.offscreen.map((x) => 'OFF ' + x), ...r.small.map((x) => 'SMALL ' + x)];
      if (issues.length) bad.push(`${tag} [${state}] ${issues.slice(0, 3).join('; ')}`);
      const sc = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1);
      if (sc) bad.push(`${tag} [${state}] page scrolls (content wider/taller than the screen)`);
    };
    try {
      await page.clock.setFixedTime(new Date().setHours(12, 0, 0, 0)); // by day the place bar has the most to say
      await page.goto(BASE + '/?drive', { waitUntil: 'load' });
      await page.waitForFunction(() => window.__heard && window.__heard.S, null, { timeout: 45000 }); await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(OUT, `${en}-${w}x${h}-sky.png`) }).catch(() => {});
      await check('sky');
      await page.click('#moreBtn'); await page.waitForTimeout(300); await check('bar open'); await page.screenshot({ path: path.join(OUT, `${en}-${w}x${h}-bar.png`) }).catch(() => {}); await page.click('#moreBtn');
      await page.evaluate(() => window.__heard.showBody('moon')); await page.waitForTimeout(400); await check('details'); await page.screenshot({ path: path.join(OUT, `${en}-${w}x${h}-info.png`) }).catch(() => {}); await page.evaluate(() => document.querySelector('#info .close')?.click());
      await page.click('#credits summary'); await page.waitForTimeout(250); await check('credits'); await page.click('#credits summary');
      await page.click('#vSpace'); await page.waitForSelector('#vSpace[aria-pressed=true]'); await page.waitForTimeout(600); await check('space');
      await page.click('#vSolar'); await page.waitForSelector('#vSolar[aria-pressed=true]'); await page.waitForTimeout(600); await check('planets'); await page.screenshot({ path: path.join(OUT, `${en}-${w}x${h}-planets.png`) }).catch(() => {});
      if (await page.isVisible('#solarToggle')) { await page.click('#solarToggle'); await page.waitForTimeout(250); await check('planets panel open'); await page.click('#solarToggle'); }
      await page.click('#vSky'); await page.waitForSelector('#vSky[aria-pressed=true]'); await page.waitForTimeout(300);
      await page.click('#eye'); await page.waitForFunction(() => document.body.classList.contains('ui-hidden') && ['.brand', '#settings', '#events'].every((s) => getComputedStyle(document.querySelector(s)).opacity === '0'));
      await check('controls hidden'); await page.click('#eye');
    } catch (e) { bad.push(`${tag} ERROR ${e.message.split('\n')[0].slice(0, 120)}`); }
    if (errs.length) bad.push(`${tag} page errors: ${[...new Set(errs)].slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
}
console.log(`${checks} layout checks across ${SIZES.length} sizes x ${engines.length} engines; ${bad.length} problems`);
for (const b of bad) console.log('  ' + b);
fs.writeFileSync(path.join(OUT, 'sizes-report.txt'), bad.join('\n'));
process.exitCode = bad.length ? 1 : 0;
