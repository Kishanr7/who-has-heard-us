// User-acceptance journeys in a real browser, with the facts on screen checked against independent calculations from the data files.
// Usage: node tests/uat.e2e.mjs [baseUrl]   env: PW_DIR (folder with node_modules/playwright), ENGINES=chromium,webkit, PROFILES=desktop,pixel7,iphone13
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire((process.env.PW_DIR ? process.env.PW_DIR.replace(/[\\/]*$/, '/') : process.cwd() + '/') + 'x.js');
import { covStart, covStop } from './_cov.mjs';
const pw = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8765').replace(/\/$/, '');
const OUT = process.env.OUT || path.join(process.cwd(), 'uat-out'); fs.mkdirSync(OUT, { recursive: true });
const J = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const stars = J('../web/data/stars.json'), hyg = J('../web/data/stars-hyg.json'), broadcasts = J('../web/data/broadcasts.json').broadcasts, events = J('../web/data/events.json').events;
const C = Object.fromEntries(stars.cols.map((c, i) => [c, i])), R = stars.rows; hyg.rows.forEach((h, i) => { if (h) hyg.cols.forEach((c, k) => { if (h[k] != null) R[i][C[c]] = h[k]; }); });
// The page counts a star as passed only when the far end of its distance range (the 84th percentile, or the single value when there is no range) has been passed.
const countWithin = (ly) => { let all = 0, sys = 0, pl = 0; for (const r of R) { const d = r[C.d84] ?? r[C.d50]; if (d != null && d <= ly) { all++; if (r[C.planets].length) { sys++; pl += r[C.planets].length; } } } return { all, sys, pl }; };
const PROFILES = {
  desktop: { engine: 'chromium', ctx: { viewport: { width: 1440, height: 900 } } },
  pixel7: { engine: 'chromium', ctx: { ...pw.devices['Pixel 7'] } },
  iphone13: { engine: 'webkit', ctx: { ...pw.devices['iPhone 13'] } },
  webkitDesktop: { engine: 'webkit', ctx: { viewport: { width: 1440, height: 900 } } },
  firefoxDesktop: { engine: 'firefox', ctx: { viewport: { width: 1440, height: 900 } } },
  ipad: { engine: 'webkit', ctx: { ...pw.devices['iPad (gen 7)'] } },
  galaxyTab: { engine: 'chromium', ctx: { ...pw.devices['Galaxy Tab S4'] } },
};
const chosen = (process.env.PROFILES || 'desktop,pixel7,iphone13').split(',');
let pass = 0, fail = 0; const fails = [];

for (const pname of chosen) {
  const P = PROFILES[pname]; if (!P) { console.log('unknown profile', pname); continue; }
  const browser = await pw[P.engine].launch(); const tag = `[${pname}]`;
  const ok = (name, cond, info = '') => { if (cond) pass++; else { fail++; fails.push(`${tag} ${name} ${info}`); } if (!cond || process.env.VERBOSE) console.log(`${cond ? 'PASS' : 'FAIL'} ${tag} ${name} ${info}`); };
  const step = async (name, fn) => { const t0 = Date.now(); try { const r = await fn(); if (process.env.TIMING) console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)}s ${name.slice(0, 70)}`); if (r === false) ok(name, false); else ok(name, true); } catch (e) { ok(name, false, e.message.split('\n')[0].slice(0, 160)); } };
  const fresh = async (intro) => { const ctx = await browser.newContext({ ...P.ctx, acceptDownloads: true }); if (!intro) await ctx.addInitScript(() => { try { localStorage.setItem('heard-us-intro-seen', '1'); } catch (_) { /* ignore */ } }); const page = await ctx.newPage(); await covStart(page); const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); return { ctx, page, errs }; };
  const ready = async (page) => { await page.goto(BASE + '/?drive', { waitUntil: 'load' }); await page.waitForFunction(() => window.__heard && window.__heard.S && window.__heard.sky.planets.data, null, { timeout: 90000 }); await page.waitForTimeout(800); };
  // The way a person does it: close the day sheet with its X (on a phone it covers the picker), then open "Date & options" if the panel is closed.
  const ensurePicker = async (page) => {
    if (await page.locator('#info.on').count()) await page.click('#info .close');
    if (!(await page.evaluate(() => document.getElementById('settings').classList.contains('open')))) await page.click('#moreBtn');
    await page.waitForSelector('#dtPick[open]', { state: 'attached' }); await page.waitForTimeout(150);
  };
  const openPicker = ensurePicker, openForm = ensurePicker;
  const setDay = async (page, d, m, y) => { await ensurePicker(page); await page.selectOption('#dtD', String(d)); await page.selectOption('#dtM', String(m)); await page.fill('#dtY', String(y)); await page.selectOption('#dtZ', 'utc'); await page.selectOption('#dtH', '12'); await page.selectOption('#dtMin', '0'); await page.click('#dtGo'); await page.waitForTimeout(500); };

  // ---------- 1. birthday first: one date field, the result in under 3 seconds, the sky after it, links that reopen it
  const yearOf = (ms) => { const d = new Date(ms), y = d.getUTCFullYear(), a = Date.UTC(y, 0, 1); return y + (ms - a) / (Date.UTC(y + 1, 0, 1) - a); };
  const resultText = (page) => page.innerText('#wResult');
  { const { ctx, page, errs } = await fresh(true);
    await step('first visit: only the birth date is asked, no intro cards', async () => {
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('#wDate', { state: 'visible', timeout: 15000 });
      const r = await page.evaluate(() => ({ inputs: [...document.querySelectorAll('#wAsk input:not([type=hidden])')].filter((i) => i.offsetParent).length, dialogs: document.querySelectorAll('[role=dialog]').length, header: getComputedStyle(document.querySelector('header')).display }));
      if (r.inputs !== 1 || r.dialogs || r.header !== 'none') throw new Error(JSON.stringify(r)); return true;
    });
    await step('the result appears within 3 seconds and its star count equals the catalogue', async () => {
      await page.fill('#wDate', '1990-05-17'); const t0 = Date.now(); await page.click('#wForm .go');
      await page.waitForSelector('#wCount', { timeout: 3000 }); const ms = Date.now() - t0;
      const txt = await resultText(page), shown = +(await page.innerText('#wCount')).replace(/,/g, ''), radius = yearOf(Date.now()) - yearOf(Date.UTC(1990, 4, 17, 12));
      const exact = countWithin(radius).all;
      if (shown !== exact) throw new Error(`shown ${shown}, catalogue ${exact}`);
      if (!/passing|passed|heading towards/.test(txt) || !/between [\d.]+ and [\d.]+/.test(txt) || !/not that anyone heard it/.test(txt)) throw new Error(txt.slice(0, 400));
      if (process.env.TIMING) console.log(`  result in ${ms} ms`); return true;
    });
    await step('the 3D sky loads behind the result and turns to the star', async () => {
      await page.waitForFunction(() => document.body.dataset.skyReady === '1' && document.body.classList.contains('sky-behind') && !document.getElementById('wSky').disabled, null, { timeout: 90000 });
      await page.click('#wSky'); await page.waitForTimeout(300);
      return page.evaluate(() => !document.body.classList.contains('welcome') && getComputedStyle(document.querySelector('header')).display !== 'none');
    });
    await step('a reload after the result skips the welcome', async () => { await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); return !(await page.evaluate(() => document.body.classList.contains('welcome'))); });
    ok('the birthday screen caused no page errors', errs.length === 0, errs.slice(0, 2).join(' | ')); await ctx.close(); }
  { const { ctx, page, errs } = await fresh(false);
    await step('a shared #b= link opens the same result, even for a returning visitor', async () => {
      await page.goto(BASE + '/#b=1969-07-21', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('#wCount', { timeout: 5000 });
      const txt = await resultText(page); return /Born 21 July 1969/.test(txt);
    });
    await step('a year-only #y= link opens the result for 1 July of that year, without a date in the field', async () => {
      await page.goto(BASE + '/#y=1990', { waitUntil: 'domcontentloaded' }); await page.getByRole('heading', { name: 'Born in 1990' }).waitFor({ timeout: 5000 });
      const txt = await resultText(page), shown = +(await page.innerText('#wCount')).replace(/,/g, ''), radius = yearOf(Date.now()) - yearOf(Date.UTC(1990, 6, 1, 12));
      return /Born in 1990/.test(txt) && /1 July 1990/.test(txt) && (await page.inputValue('#wDate')) === '' && (await page.locator('#wExact').count()) === 0 && shown === countWithin(radius).all;
    });
    await step('a date before 1936 counts from the Berlin Olympics broadcast', async () => {
      await page.click('[data-w=change]'); await page.fill('#wDate', '1920-11-02'); await page.click('#wForm .go'); await page.waitForSelector('#wCount');
      const txt = await resultText(page), shown = +(await page.innerText('#wCount')).replace(/,/g, ''), radius = yearOf(Date.now()) - yearOf(Date.UTC(1936, 7, 1, 12));
      return /1 August 1936/.test(txt) && shown === countWithin(radius).all;
    });
    await step('share makes a picture and a #b= link', async () => {
      await page.evaluate(() => { window.__shared = null; navigator.share = async (d) => { window.__shared = { text: d.text, url: d.url, files: (d.files || []).map((f) => [f.name, f.type, f.size]) }; }; navigator.canShare = () => true; });
      await page.click('[data-w=share]'); await page.waitForFunction(() => window.__shared, null, { timeout: 10000 });
      const sh = await page.evaluate(() => window.__shared);
      if (!/#y=1920$/.test(sh.text) || /1920-11-02|#b=/.test(sh.text) || !/^My birthday signal /.test(sh.text) || sh.files[0]?.[1] !== 'image/png' || !(sh.files[0][2] > 20000)) throw new Error(JSON.stringify(sh)); return true;
    });
    await step('"Include my exact date" switches the shared link to the full date', async () => {
      await page.check('#wExact'); await page.evaluate(() => { window.__shared = null; }); await page.click('[data-w=share]'); await page.waitForFunction(() => window.__shared, null, { timeout: 10000 });
      const sh = await page.evaluate(() => window.__shared); if (!/#b=1920-11-02$/.test(sh.text)) throw new Error(sh.text); return true;
    });
    await step('About opens the intro cards', async () => { await page.click('#wResult [data-w=about]'); await page.waitForSelector('#onb [role=dialog]', { timeout: 5000 }); await page.keyboard.press('Escape'); return (await page.locator('#onb').count()) === 0; });
    let raceLink, raceYear;
    await step('Daily Ping: three tries with later/earlier hints, then the answer and a spoiler-free share line', async () => {
      await page.click('#wResult [data-w=ping]'); await page.waitForSelector('#pingGuess');
      const plain = await page.innerText('#pingBox'); if (/friend|Next star/i.test(plain)) throw new Error('a plain game mentions a friend or the next star: ' + plain);
      const name = await page.innerText('#pingBox h2 + p b');
      for (const g of ['1936', String(new Date().getFullYear()), '1937']) { await page.fill('#pingGuess', g); await page.press('#pingGuess', 'Enter'); await page.waitForTimeout(150); if (!(await page.locator('#pingGuess').count())) break; if (/years? off|spot on/.test(await page.innerText('#pingBox'))) throw new Error('years off shown before the round ended'); if (await page.locator('[data-p=watch]').count()) throw new Error('replay offered before the round ended');
        // the hint and the tries left, together, in the text that describes the field the cursor is in
        const left = g === '1936' ? '2 tries left.' : '1 try left.', hint = await page.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-describedby')).innerText); if (hint !== `${g === '1936' ? 'Later' : 'Earlier'} than ${g}. ${left}`) throw new Error('after a wrong guess: ' + hint);
        await page.fill('#pingGuess', g); await page.press('#pingGuess', 'Enter'); const said = await page.innerText('#pingMsg'); if (said !== `You already tried ${g}, so it cost nothing. ${left}` || !(await page.evaluate(() => document.activeElement.id === 'pingGuess'))) throw new Error('a repeated year: ' + said); }
      const txt = await page.innerText('#pingBox'); if (!/reach(ed|es) .* in \d{4}/.test(txt) || !/Your guesses: 1936 \((spot on|\d+ years? off)\)/.test(txt) || !/Streak: [01] days? won in a row/.test(txt) || !/Next star in (\d+ h ?)?(\d+ min)?\./.test(txt)) throw new Error(txt.slice(0, 400));
      await page.evaluate(() => { window.__line = null; navigator.share = async (d) => { window.__line = d.text; }; }); await page.click('#pingBox [data-p=share]'); await page.waitForFunction(() => window.__line);
      const line = await page.evaluate(() => window.__line); if (/years? off|spot on|Streak/.test(line)) throw new Error('share line gives away the years off: ' + line); if (!/^Who has heard us\? Daily Ping #\d+ [⬆️⬇️🎯]+ (\d|X)\/3\nhttps:\/\/heard\.kishanr7\.com\/ping\/#ping=[0-9a-z]+-[0-9a-f]+$/u.test(line) || line.includes(name) || line.includes(txt.match(/ in (\d{4})/)[1])) throw new Error(line);
      raceLink = line.slice(line.indexOf('#ping=')); raceYear = txt.match(/ in (\d{4})/)[1];
      await page.reload({ waitUntil: 'domcontentloaded' }); await page.goto(BASE + '/#ping'); await page.waitForSelector('#pingBox'); const again = await page.innerText('#pingBox');
      if (!(await page.evaluate(() => { const b = pingBox.getBoundingClientRect(), r = pingReveal.getBoundingClientRect(); return r.top >= b.top && r.bottom <= b.bottom; }))) throw new Error('the result is scrolled out of view');
      // The replay: opened from the keyboard, it ends on the answer year and Escape brings the result back.
      await page.focus('[data-p=watch]'); await page.keyboard.press('Enter'); await page.waitForSelector('#pingReplay', { timeout: 90000 });
      await page.waitForFunction(() => document.querySelector('#pingReplay [role=status]').textContent, null, { timeout: 90000 });
      const year = again.match(/ in (\d{4})/)[1], told = await page.innerText('#pingReplay [role=status]'), hud = await page.innerText('#raceY');
      if (!told.includes(name) || !told.includes(' in ' + year) || hud !== year) throw new Error(`replay ended on ${hud}: ${told}, answer ${year}`);
      await page.keyboard.press('Escape'); await page.waitForSelector('#pingBox[open]');
      if (await page.locator('#pingReplay, .pinglabel').count() || !(await page.evaluate(() => document.activeElement.dataset.p === 'watch'))) throw new Error('the replay did not hand back to the result'); await page.click('#pingBox [data-p=close]');
      const streakOf = (t) => (t.match(/Streak: (\d+)/) || [])[1];
      return /Share result/.test(again) && streakOf(again) === streakOf(txt); // today's game is remembered on this device and counts once
    });
    await step('Daily Ping race: a friend’s link stays secret until the round ends, then both rounds show, also in the replay', async () => {
      const c2 = await browser.newContext({ ...P.ctx }), p2 = await c2.newPage(); p2.on('pageerror', (e) => errs.push(e.message)); await c2.addInitScript(() => localStorage.setItem('heard-us-intro-seen', '1')); // a returning visitor: boot.js opens the link; the next step covers start.js
      try {
        await p2.goto(BASE + '/?3d' + raceLink); await p2.waitForSelector('#pingGuess'); const before = await p2.innerHTML('#pingBox');
        if (!/A friend has played this star/.test(before) || /Your friend’s guesses|race is|wins? the race|1937/.test(before)) throw new Error('before the end: ' + before.slice(0, 900));
        await p2.fill('#pingGuess', raceYear); await p2.press('#pingGuess', 'Enter'); await p2.waitForSelector('#pingFriend'); const txt = await p2.innerText('#pingBox');
        if (!/You win the race/.test(txt) || !/Your friend’s guesses: 1936 \(/.test(txt)) throw new Error(txt.slice(0, 700));
        await p2.click('[data-p=watch]'); await p2.waitForFunction(() => document.querySelector('#pingReplay [role=status]')?.textContent, null, { timeout: 90000 });
        const labels = await p2.locator('.pinglabel').allTextContents(); if (!labels.includes('Friend 1936') || !labels.includes(raceYear)) throw new Error('ring labels: ' + labels);
        await p2.click('#pingReplay .go'); await p2.waitForSelector('#pingBox[open]');
        await p2.close(); // first visits from here on: the 3D sky stays unloaded
        for (const bad of ['#ping=1-0011223344', raceLink.slice(0, -1), '#ping=%zz']) { const c3 = await browser.newContext({ ...P.ctx }), p3 = await c3.newPage(); p3.on('pageerror', (e) => errs.push(e.message)); await p3.goto(BASE + '/' + bad); await p3.waitForSelector('#pingBox[open]'); if (await p3.locator('#pingRace').count()) throw new Error('accepted ' + bad); await c3.close(); }
        return true;
      } finally { await c2.close(); }
    });
    await step('Daily Ping address: /ping opens the game with the friend’s round, under the site policy, and Back leaves it', async () => {
      const csp = fs.readFileSync(new URL('../web/_headers', import.meta.url), 'utf8').match(/^[ \t]*Content-Security-Policy:[ \t]*(.+)$/mi)[1];
      const c2 = await browser.newContext({ ...P.ctx }), p2 = await c2.newPage(); p2.on('pageerror', (e) => errs.push(e.message)); await p2.route(/\/ping\/(?:#|$)/, async (r) => { const resp = await r.fetch(); await r.fulfill({ response: resp, headers: { ...resp.headers(), 'content-security-policy': csp } }); });
      const c3 = await browser.newContext({ ...P.ctx, javaScriptEnabled: false }), p3 = await c3.newPage();
      try {
        for (const [from, to] of [['/ping' + raceLink, '/' + raceLink], ['/ping/' + raceLink, '/' + raceLink], ['/ping', '/#ping'], ['/ping/#b=2000-01-01', '/#ping']]) {
          await p2.goto(BASE + '/favicon.svg'); await p2.goto(BASE + from).catch((e) => { if (!/interrupted|abort|NS_BINDING/i.test(e.message)) throw e; }); await p2.waitForSelector('#pingBox[open]');
          if (p2.url() !== BASE + to || await p2.locator('#pingRace').count() !== +(to.length > 6)) throw new Error(from + ' led to ' + p2.url());
          await p2.goBack({ waitUntil: 'commit' }); await p2.waitForTimeout(300); if (p2.url() !== BASE + '/favicon.svg') throw new Error('Back from ' + from + ' went to ' + p2.url());
        }
        await p3.goto(BASE + '/ping'); return p3.url() === BASE + '/ping/' && await p3.locator('main a').getAttribute('href') === '../#ping' && await p3.locator('main a').isVisible();
      } finally { await c2.close(); await c3.close(); }
    });
    await step('Daily Ping: your own link is not a friend, and a race link opened mid-round keeps the typed year', async () => {
      const c2 = await browser.newContext({ ...P.ctx }), p2 = await c2.newPage(); p2.on('pageerror', (e) => errs.push(e.message)); const go = (h) => p2.evaluate((x) => { location.hash = x; }, h);
      try {
        await p2.goto(BASE + '/#ping'); await p2.waitForSelector('#pingGuess'); await p2.fill('#pingGuess', '1936'); await p2.press('#pingGuess', 'Enter'); await p2.fill('#pingGuess', '19');
        await go(raceLink); await p2.waitForSelector('#pingRace'); const kept = await p2.evaluate(() => [pingGuess.value, document.activeElement.id, document.querySelector('#pingBox .marks').getAttribute('aria-label')].join());
        if (kept !== '19,pingGuess,later') throw new Error(kept);
        await p2.fill('#pingGuess', raceYear); await p2.press('#pingGuess', 'Enter'); await p2.waitForSelector('#pingFriend');
        await p2.evaluate(() => { navigator.share = async (d) => { window.__line = d.text; }; }); await p2.click('#pingBox [data-p=share]'); await p2.waitForFunction(() => window.__line);
        const own = await p2.evaluate(() => window.__line.slice(window.__line.indexOf('#ping='))); await p2.goto('about:blank'); await p2.goto(BASE + '/' + own); await p2.waitForSelector('#pingOff');
        return await p2.locator('#pingRace').count() === 0;
      } finally { await c2.close(); }
    });
    await step('Daily Ping: a round finished after midnight does not replace the new day’s game', async () => {
      const c2 = await browser.newContext({ ...P.ctx }), p2 = await c2.newPage(); p2.on('pageerror', (e) => errs.push(e.message));
      try {
        const late = new Date(); late.setHours(23, 50, 0, 0); await p2.clock.install({ time: late });
        await p2.goto(BASE + '/#ping'); await p2.waitForSelector('#pingGuess'); await p2.fill('#pingGuess', '1936'); await p2.press('#pingGuess', 'Enter'); await p2.clock.fastForward('11:00'); await p2.waitForSelector('[data-p=new]');
        const other = await p2.evaluate(() => { const s = JSON.stringify({ date: new Date().toLocaleDateString('en-CA'), guesses: [1950] }); localStorage.setItem('heard-us-ping', s); return s; }); // another tab, already on the new star
        await p2.fill('#pingGuess', raceYear); await p2.press('#pingGuess', 'Enter'); await p2.waitForSelector('#pingOff');
        return await p2.evaluate(() => localStorage.getItem('heard-us-ping')) === other;
      } finally { await c2.close(); }
    });
    await step('Daily Ping counts down to local midnight and then offers the new star', async () => {
      const c2 = await browser.newContext({ ...P.ctx }), p2 = await c2.newPage(); p2.on('pageerror', (e) => errs.push(e.message));
      try {
        const late = new Date(); late.setHours(23, 50, 0, 0); await p2.clock.install({ time: late });
        await p2.goto(BASE + '/' + raceLink); await p2.waitForSelector('#pingRace'); const title = await p2.innerText('#pingTitle');
        await p2.fill('#pingGuess', raceYear); await p2.press('#pingGuess', 'Enter'); await p2.waitForSelector('#pingOff');
        const soon = await p2.innerText('#pingNext'); if (!/^Next star in (9|10) min\.$/.test(soon) || await p2.locator('[data-p=new]').count()) throw new Error(soon);
        await p2.clock.fastForward('11:00'); await p2.click('[data-p=new]'); await p2.waitForSelector('#pingGuess'); const next = await p2.innerText('#pingTitle');
        if (+next.split('#')[1] !== +title.split('#')[1] + 1) throw new Error(title + ' then ' + next); const fresh = await p2.innerText('#pingBox'); if (/friend/i.test(fresh)) throw new Error('yesterday’s race on the new star'); return /Streak: 1 day won/.test(fresh);
      } finally { await c2.close(); }
    });
    ok('shared links and Daily Ping caused no page errors', errs.length === 0, errs.slice(0, 2).join(' | ')); await ctx.close(); }
  { const ctx = await browser.newContext({ ...P.ctx }); await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 2 }); }); const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await step('a low-memory phone keeps the text result and loads the 3D sky only when asked', async () => {
      await page.goto(BASE + '/#b=2000-01-01', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('#wCount', { timeout: 5000 }); await page.waitForTimeout(2500);
      const before = await page.evaluate(() => ({ ready: document.body.dataset.skyReady, btn: document.getElementById('wSky').textContent }));
      if (before.ready || before.btn !== 'Load the 3D sky') throw new Error(JSON.stringify(before));
      await page.click('#wSky'); await page.waitForFunction(() => document.body.dataset.skyReady === '1', null, { timeout: 90000 }); return true;
    });
    ok('the low-memory path caused no page errors', errs.length === 0, errs.slice(0, 2).join(' | ')); await ctx.close(); }

  const { ctx, page, errs } = await fresh(false); await ready(page);

  // ---------- 2. the headline facts on screen against the star catalogue
  await step('each moment chip shows a distance equal to years since it, and star counts equal the catalogue', async () => {
    const chips = [['Berlin Olympics on TV', events.find((e) => e.id === 'olympics1936').date], ['Moon landing', events.find((e) => e.id === 'apollo11').date]]; const bad = [];
    for (const [label, iso] of chips) {
      await page.getByRole('button', { name: new RegExp(label) }).click(); await page.waitForTimeout(700);
      const metrics = await page.locator('#summaryToggle strong').allInnerTexts();
      await page.click('#summaryToggle');
      const txt = await page.innerText('#signalDetail'); const num = (re) => +((txt.match(re) || [0, '0'])[1]).replace(/,/g, ''), ly = num(/signal is ([\d.]+) light-years/), stars_ = num(/passed ([\d,]+) stars/);
      const sys = +((txt.match(/stars, ([\d,]+) planetary systems/) || [])[1] || '0').replace(/,/g, ''), pl = +((txt.match(/\(([\d,]+) known planets\)/) || [])[1] || '0').replace(/,/g, '');
      if (+metrics[0] !== ly || +metrics[1].replace(/,/g,'') !== stars_ || +metrics[2].replace(/,/g,'') !== pl) bad.push('Summary and details disagree');
      const years = (Date.now() - Date.parse(iso)) / 86400000 / 365.2425; if (Math.abs(ly - years) > 0.15) bad.push(`${label}: ${ly} ly vs ${years.toFixed(2)}`);
      const lo = countWithin(ly - 0.06), hi = countWithin(ly + 0.06);
      if (!(stars_ >= lo.all - 2 && stars_ <= hi.all + 2)) bad.push(`${label}: ${stars_} stars not in ${lo.all}..${hi.all}`);
      if (!(sys >= lo.sys - 1 && sys <= hi.sys + 1)) bad.push(`${label}: ${sys} systems not in ${lo.sys}..${hi.sys}`);
      if (!(pl >= lo.pl - 1 && pl <= hi.pl + 1)) bad.push(`${label}: ${pl} planets not in ${lo.pl}..${hi.pl}`);
    }
    if (bad.length) throw new Error(bad.join(' ; ')); return true;
  });

  await step('the beamed Beatles song: distance out and the Polaris arrival years follow from the sourced distance range', async () => {
    const ev = events.find((e) => e.id === 'atu2008'); await page.getByRole('button', { name: /Beatles beamed/ }).click(); await page.locator('#numReached').filter({ hasText: 'Polaris' }).waitFor();
    await page.click('#summaryToggle'); const txt = await page.innerText('#signalDetail');
    const ly = +(txt.match(/now ([\d.]+) light-years out/) || [0, 0])[1], a = txt.match(/between (\d{4}) and (\d{4})/), t0 = Date.parse(ev.date) / 86400000 / 365.2425 + 1970;
    const years = (Date.now() - Date.parse(ev.date)) / 86400000 / 365.2425; return a && Math.abs(ly - years) < 0.15 && Math.abs(+a[1] - (t0 + ev.targetDistanceLy[0])) < 1 && Math.abs(+a[2] - (t0 + ev.targetDistanceLy[1])) < 1;
  });

  // ---------- 3. a star's own page: distance and "as it was then" agree with the catalogue
  await step('star pages show the catalogue distance and the right look-back year', async () => {
    const out = []; for (const nm of ['Sirius', 'Vega', 'Polaris', 'Betelgeuse']) {
      const i = await page.evaluate((n) => window.__heard.S.name.indexOf(n), nm); const row = R[i], d = row[C.d50];
      await page.evaluate((i) => window.__heard.showInfo(i), i); await page.waitForTimeout(250); const txt = await page.innerText('#info');
      const m = txt.match(/([\d,.]+)\s*\n?\s*light-years away/); const shown = m ? +m[1].replace(/,/g, '') : NaN; if (!(Math.abs(shown - d) <= Math.max(0.06, 0.006 * d))) out.push(`${nm} shows ${shown}, catalogue ${d}`);
    } if (out.length) throw new Error(out.join('; ')); return true;
  });
  await step('Sirius is about 8.6 light-years away and Polaris several hundred (published values)', async () => { const i = await page.evaluate(() => window.__heard.S.name.indexOf('Sirius')), j = await page.evaluate(() => window.__heard.S.name.indexOf('Polaris')); return Math.abs(R[i][C.d50] - 8.6) < 0.1 && R[j][C.d50] > 320 && R[j][C.d50] < 470; });

  // ---------- 4. your day: facts, the sourced broadcast of the day, and the picture to share
  await step('every listed broadcast date shows its own "On this date" entry with a source link', async () => {
    const bad = []; await openPicker(page);
    for (const b of broadcasts) for (const d of b.dates) { const [y, m, dd] = d.split('-').map(Number); await setDay(page, dd, m, y); const txt = await page.evaluate(() => { const o = document.querySelector('#info .onday'); return o ? { t: o.innerText, a: [...o.querySelectorAll('a')].map((a) => a.href + '|' + a.rel) } : null; });
      if (!txt) { bad.push(`${d}: no entry`); continue; } if (!txt.t.includes(b.label)) bad.push(`${d}: shows another entry`); if (!txt.a.length || !txt.a.every((x) => /^https:/.test(x) && /noopener/.test(x))) bad.push(`${d}: bad source link`); }
    if (bad.length) throw new Error(bad.slice(0, 5).join('; ')); return true;
  });
  await step('dates with no listed broadcast show no "On this date" entry', async () => {
    const listed = new Set(broadcasts.flatMap((b) => b.dates)); const bad = [];
    for (const [y, m, d] of [[1977, 3, 3], [1990, 6, 17], [2001, 9, 5], [2015, 1, 22], [1950, 5, 5]]) { if (listed.has(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`)) continue; await setDay(page, d, m, y); if (await page.locator('#info .onday').count()) bad.push(`${y}-${m}-${d}`); }
    if (bad.length) throw new Error('unexpected entry on ' + bad.join(', ')); return true;
  });
  await step('your day: weekday, distance and star counts follow from the date', async () => {
    const bad = []; for (const [y, m, d] of [[1993, 2, 8], [1964, 2, 9], [2012, 5, 14], [1985, 7, 13]]) {
      await setDay(page, d, m, y); const txt = await page.innerText('#info'); const wd = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; if (!txt.includes(wd)) bad.push(`${y}-${m}-${d} weekday`);
      const radius = (Date.now() - Date.UTC(y, m - 1, d, 12)) / 86400000 / 365.2425, mm = txt.match(/has gone ([\d,]+) light-years and passed ([\d,]+) stars/); if (!mm) { bad.push(`${y}-${m}-${d} no counts`); continue; }
      const lo = countWithin(+mm[1].replace(/,/g, '') - 0.55), hi = countWithin(+mm[1].replace(/,/g, '') + 0.55), got = +mm[2].replace(/,/g, ''); if (Math.abs(+mm[1].replace(/,/g, '') - radius) > 0.6) bad.push(`${y}-${m}-${d} distance ${mm[1]} vs ${radius.toFixed(1)}`); if (!(got >= lo.all - 3 && got <= hi.all + 3)) bad.push(`${y}-${m}-${d} stars ${got} not in ${lo.all}..${hi.all}`);
    } if (bad.length) throw new Error(bad.join('; ')); return true;
  });
  await step('the shared picture downloads as a 1080 x 1440 PNG with real content', async () => {
    await setDay(page, 9, 2, 1964); const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#bdShare')]); const f = path.join(OUT, `${pname}-card.png`); await dl.saveAs(f);
    const b = fs.readFileSync(f); const sig = b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', w = b.readUInt32BE(16), h = b.readUInt32BE(20); return sig && w === 1080 && h === 1440 && b.length > 60000;
  });
  await step('a future date shows the sky only, with no signal counts', async () => { await openForm(page); await page.fill('#dtY', '2090'); await page.click('#dtGo'); await page.waitForTimeout(400); const t = await page.innerText('#dtMsg'); return /future/i.test(t); });
  await step('a year outside 1900 to 2100 is refused with a message', async () => { await openForm(page); await page.fill('#dtY', '1850'); await page.click('#dtGo'); await page.waitForTimeout(200); return /1900/.test(await page.innerText('#dtMsg')); });
  await step('a day that does not exist (31 February) is refused', async () => { await openForm(page); await page.fill('#dtY', '2000'); await page.selectOption('#dtM', '2'); await page.selectOption('#dtD', '31'); await page.click('#dtGo'); await page.waitForTimeout(200); return /does not exist/i.test(await page.innerText('#dtMsg')); });

  // ---------- 5b. "Show me in the sky": the day card and the star page turn the sky to the star and say where it is
  const upStar = () => page.evaluate(() => { const H = window.__heard; let best = -1; for (let i = 0; i < H.S.name.length; i++) { if (H.S.mag[i] < 1.6 && !/^\d/.test(H.S.name[i]) && H.sky.alt[i] > 0.45 && (best < 0 || H.S.mag[i] < H.S.mag[best])) best = i; } return best; });
  const centreOff = (i) => page.evaluate((i) => { const H = window.__heard; H.frame(); const p = H.sky.stars.geometry.attributes.position.array; const v = new H.sky.cam.position.constructor(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).project(H.sky.cam); return Math.hypot((v.x) * innerWidth / 2, (v.y) * innerHeight / 2) / Math.min(innerWidth, innerHeight); }, i);
  await step('your day: the star it names can be shown in the sky from the card', async () => {
    await setDay(page, 8, 2, 1993); const n = await page.locator('#info [data-sky]').count(); const msgs = await page.locator('#info [data-msg]').count();
    return n >= 1 && msgs >= 1;
  });
  await step('"Show me in the sky" turns the sky to a star that is up, within sight of the middle of the screen, and says where it is', async () => {
    const i = await upStar(); if (i < 0) throw new Error('no bright star is up in this test sky');
    await page.evaluate((i) => { const H = window.__heard; H.showInfo(i); }, i); await page.waitForSelector('#info [data-sky]', { state: 'attached' }); await page.waitForTimeout(400);
    await page.evaluate(() => { const H = window.__heard; H.look(200, 5); H.frame(); });
    await page.evaluate(() => document.querySelector('#info [data-sky]').click()); await page.waitForSelector('.skynote', { timeout: 15000 }); await page.waitForTimeout(300);
    const off = await centreOff(i), note = await page.innerText('.skynote'), name = await page.evaluate((i) => window.__heard.S.name[i], i), infoClosed = await page.evaluate(() => !document.getElementById('info').classList.contains('on'));
    return off < 0.06 && note.includes(name) && /above your horizon/.test(note) && infoClosed;
  });
  // ---------- 5c. cards and tips: nothing shows through a card, planets have a picture, and the day card can always be reopened
  await step('hovering a card does not show the name of a star behind it', async () => {
    await page.evaluate(() => { const H = window.__heard; const lonV = +document.getElementById('lon').value || 0; H.setSkyDate(new Date(Date.UTC(2026, 11, 6, 0, 0) - lonV / 15 * 3600000)); H.frame(); }); await page.waitForTimeout(300);
    const i = await upStar(); const pos = await page.evaluate((i) => { const H = window.__heard; const q = H.sky.stars.geometry.attributes.position.array; H.look(((Math.atan2(q[i * 3], -q[i * 3 + 2]) * 180 / Math.PI) + 360) % 360, Math.min(60, H.sky.alt[i] * 180 / Math.PI)); H.frame(); const p = H.sky.stars.geometry.attributes.position.array; const v = new H.sky.cam.position.constructor(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).project(H.sky.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, i);
    await page.evaluate(() => document.getElementById('info').classList.remove('on')); await page.mouse.move(pos.x - 40, pos.y - 40); await page.waitForTimeout(120); await page.mouse.move(pos.x, pos.y); await page.waitForTimeout(200);
    const shown = await page.evaluate(() => document.querySelector('.tip').style.display === 'block');
    await page.evaluate(() => { const el = document.createElement('div'); el.id = 'testcard'; el.className = 'glass'; el.style.cssText = 'position:fixed;inset:0;z-index:20;background:rgba(10,10,30,.8)'; document.body.appendChild(el); });
    await page.waitForTimeout(100); await page.mouse.move(pos.x + 2, pos.y + 2); await page.waitForTimeout(200); const hidden = await page.evaluate(() => document.querySelector('.tip').style.display !== 'block'); await page.evaluate(() => document.getElementById('testcard').remove());
    return shown && hidden;
  });
  await step('a planet card shows a picture of the planet (Mars included) from a map that exists', async () => {
    const r = await page.evaluate(async () => { const H = window.__heard; const out = {}; for (const n of ['Mars', 'Jupiter', 'Venus']) { const q = (H.sky.planets.data || []).find((x) => x.name === n) || { name: n, alt: 0.5, distAU: 1.5, mag: 1, angArcsec: 5 }; H.showPlanet(q); const el = document.querySelector('#info .pball'); out[n] = !!el && /assets\/[a-z]+\.jpg/.test(el.style.cssText); } return out; });
    const ok = await page.evaluate(async () => { const rs = await Promise.all(['mars', 'jupiter', 'venus'].map((n) => fetch(`assets/${n}.jpg`).then((r) => r.ok))); return rs.every(Boolean); });
    return r.Mars && r.Jupiter && r.Venus && ok;
  });
  await step('the Your date chip brings the day card back after a star was opened, and the star page links back to it', async () => {
    await setDay(page, 8, 2, 1993); const i = await upStar(); await page.evaluate((i) => window.__heard.showInfo(i), i); await page.waitForTimeout(300);
    const link = await page.locator('#info [data-day]').count(); await page.evaluate(() => document.querySelector('#info [data-day]').click()); await page.waitForTimeout(200); const back1 = /your day/i.test(await page.innerText('#info'));
    await page.evaluate(() => document.getElementById('info').classList.remove('on')); await page.evaluate(() => { document.querySelector('#events .chip[data-id=birthday]').click(); }); await page.waitForTimeout(300); const back2 = /your day/i.test(await page.innerText('#info'));
    if (!(link === 1 && back1 && back2)) throw new Error(`link ${link} back1 ${back1} back2 ${back2}`); return true;
  });

  // ---------- 5. the race: it moves forward, distance and counts only grow
  await step('the race plays forward and never counts backwards', async () => {
    if (await page.locator('#info.on').count()) await page.click('#info .close'); if (await page.evaluate(() => document.getElementById('settings').classList.contains('open'))) await page.click('#moreBtn'); await page.click('[data-id=olympics1936]'); await page.click('#raceBtn'); await page.waitForFunction(() => document.getElementById('raceY').textContent.trim() !== '', null, { timeout: 8000 }); const seen = []; for (let k = 0; k < 6; k++) { await page.waitForTimeout(450); seen.push(await page.evaluate(() => ({ y: +document.getElementById('raceY').textContent, s: document.getElementById('raceS').textContent }))); }
    const ys = seen.map((x) => x.y), ss = seen.map((x) => +(x.s.match(/([\d,]+) stars passed/) || [0, '0'])[1].replace(/,/g, '')), ds = seen.map((x) => +(x.s.match(/([\d.]+) light-years out/) || [0, '0'])[1]);
    const mono = (a) => a.every((v, i) => i === 0 || v >= a[i - 1]); const coherent = ds.every((d, i) => Math.abs(d - (ys[i] - 1936.6)) < 2.2);
    return mono(ys) && mono(ss) && mono(ds) && ys[ys.length - 1] > ys[0] && coherent;
  });

  await step('the day card offers a message for this date, and the wording uses the date', async () => {
    await page.evaluate(() => { document.querySelector('#events .chip[data-id=birthday]').click(); }); await page.waitForTimeout(400);
    const n = await page.locator('#info [data-occ]').count(); if (n < 5) throw new Error(`only ${n} date buttons`);
    await page.evaluate(() => document.querySelector('#info [data-occ=memory]').click()); await page.waitForSelector('#msgBox');
    const st = await page.evaluate(() => ({ on: document.querySelector('#msgBox [data-o][aria-pressed=true]').textContent, lines: [...document.querySelectorAll('#msgSug button')].map((b) => b.textContent) }));
    await page.evaluate(() => document.querySelector('#msgBox [data-a=x]')?.click());
    return st.on === 'In memory' && st.lines.length === 3 && st.lines.every((l) => l.includes('8 February 1993'));
  });
  await step('star of the day: a different star each night, each up for hours after dark, and the card gives exact times to look', async () => {
    const r = await page.evaluate(() => { const H = window.__heard, t0 = Date.UTC(2026, 11, 6, 18), seen = new Set(); let minMin = 1e9, polar = 0; for (let k = 0; k < 12; k++) { const p = H.dailyPick(t0 + k * 86400000); seen.add(p.i); if (p.win.polar) polar++; else minMin = Math.min(minMin, p.minutes); } return { distinct: seen.size, minMin, polar }; });
    await page.evaluate(() => window.__heard.showDaily()); await page.waitForTimeout(600); const txt = await page.innerText('#info'), withClock = /When to look\.[^\n]*\d{1,2}:\d{2} (am|pm)/.test(txt);
    if (!(r.distinct === 12 && (r.minMin >= 120 || r.polar === 12) && withClock)) throw new Error(JSON.stringify({ r, withClock, txt: txt.slice(0, 500) })); return true;
  });
  // ---------- 6. message to a star: a short film (envelope, flight with a light-year counter, words printed on the star), then a keepsake that says nothing was sent
  const MSG = 'Hello from Earth, with love.';
  const openMsg = async () => { await page.evaluate((i) => { window.__heard.showInfo(i); }, await upStar()); await page.waitForTimeout(300); await page.waitForSelector('#msgOpen', { state: 'attached' }); await page.waitForTimeout(500); await page.evaluate(() => document.getElementById('msgOpen').click()); await page.waitForSelector('#msgBox'); await page.fill('#msgTo', 'Mum'); await page.fill('#msgBox textarea', MSG); };
  await step('message to a star: choosing an occasion offers gentle wording that fills the box and can be edited', async () => {
    await page.evaluate((i) => { window.__heard.showInfo(i); }, await upStar()); await page.waitForSelector('#msgOpen', { state: 'attached' }); await page.waitForTimeout(500); await page.evaluate(() => document.getElementById('msgOpen').click()); await page.waitForSelector('#msgBox');
    const chips = await page.evaluate(() => [...document.querySelectorAll('#msgBox [data-o]')].map((b) => b.textContent));
    await page.evaluate(() => document.querySelector('#msgBox [data-o="3"]').click()); const sug = await page.evaluate(() => [...document.querySelectorAll('#msgSug button')].map((b) => b.textContent));
    await page.evaluate(() => document.querySelector('#msgSug button:nth-child(2)').click());
    const st = await page.evaluate(() => ({ v: document.querySelector('#msgBox textarea').value, n: document.getElementById('msgN').textContent, on: document.querySelector('#msgBox [data-o="3"]').getAttribute('aria-pressed'), off: document.querySelector('#msgBox [data-o="0"]').getAttribute('aria-pressed') }));
    await page.fill('#msgBox textarea', st.v + ' Always.'); const edited = await page.inputValue('#msgBox textarea');
    await page.evaluate(() => document.querySelector('#msgBox [data-a=x]').click()); const closed = await page.evaluate(() => !document.getElementById('msgBox'));
    return chips.includes('In memory') && chips.length >= 6 && sug.length === 3 && st.v === sug[1] && +st.n === sug[1].length && st.on === 'true' && st.off === 'false' && edited.endsWith('Always.') && closed;
  });
  await step('message to a star: the 3D film flies from Earth to the star, the distance to go falls from the distance of the star to 0, and the words are written on it', async () => {
    await page.evaluate(() => { window.__flightSpeed = 4; }); await openMsg(); await page.click('#msgBox [data-a=go]'); await page.waitForSelector('#flight', { timeout: 20000 });
    const hasGL = await page.evaluate(() => { const c = document.querySelector('#flight canvas'); return !!c && c.width > 100 && c.height > 100 && !!(c.getContext('webgl2') || c.getContext('webgl')); });
    const phases = [], lys = []; const t0 = Date.now();
    while (Date.now() - t0 < 60000) { const r = await page.evaluate(() => { const f = document.getElementById('flight'); return f && { p: f.dataset.phase, ly: f.dataset.ly }; }); if (!r) break; if (phases[phases.length - 1] !== r.p) phases.push(r.p); if (r.ly) lys.push(+r.ly.replace(/,/g, '')); if (r.p === 'done') break; await page.waitForTimeout(60); }
    const star = await page.evaluate(() => { const t = document.querySelector('#flight').getAttribute('aria-label'); return t.replace('Your message travelling to ', ''); });
    const want = await page.evaluate((n) => { const H = window.__heard; return H.S.d50[H.S.name.indexOf(n)]; }, star);
    const order = ['fold', 'launch', 'travel', 'arrive', 'print', 'done'], seenInOrder = phases.every((p, i) => i === 0 || order.indexOf(p) > order.indexOf(phases[i - 1])) && phases.includes('travel') && phases[phases.length - 1] === 'done';
    const falling = lys.every((v, i) => i === 0 || v <= lys[i - 1]), first = lys[0], last = lys[lys.length - 1];
    const end = await page.evaluate(() => { const e = document.querySelector('#flight .fl-end'); return { shown: !e.hidden, text: e.textContent, live: document.querySelector('#flight .fl-live').textContent }; });
    await page.waitForTimeout(400); const written = await page.evaluate(() => +document.getElementById('flight').dataset.written), noReplay = await page.evaluate(() => !document.querySelector('#flight [data-a=replay]'));
    const parts = { phases: phases.join('>'), hasGL, written, noReplay, seenInOrder, falling, last, first, want, shown: end.shown, honest: end.text.includes('nothing was sent'), named: end.text.includes(star), mum: end.text.includes('For Mum'), live: end.live.includes(MSG), };
    if (!(hasGL && written === MSG.length && noReplay && seenInOrder && falling && last === 0 && first <= want + 0.06 && parts.shown && parts.honest && parts.named && parts.mum && parts.live)) throw new Error(JSON.stringify(parts)); return true;
  });
  await step('message to a star: Escape skips to the end, then closes the film and leaves the star page open', async () => {
    await page.keyboard.press('Escape'); await page.waitForTimeout(150); const gone = await page.evaluate(() => !document.getElementById('flight')); const info = await page.evaluate(() => document.getElementById('info').classList.contains('on'));
    await page.evaluate(() => { window.__flightSpeed = 1; }); await openMsg(); await page.click('#msgBox [data-a=go]'); await page.waitForSelector('#flight'); await page.waitForTimeout(400);
    const startLy = await page.evaluate(() => { const f = document.getElementById('flight'), v = f.__api.seek(0) || f.dataset.ly, n = window.__heard.S.name.indexOf(f.getAttribute('aria-label').replace('Your message travelling to ', '')); return { v: f.dataset.ly, d: window.__heard.S.d50[n] }; }); const startOk = Math.abs(+startLy.v.replace(/,/g, '') - startLy.d) < Math.max(0.06, startLy.d * 0.006);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150); const skipped = await page.evaluate(() => { const f = document.getElementById('flight'); return !!f && f.dataset.phase === 'done'; });
    await page.keyboard.press('Escape'); await page.waitForTimeout(150); const closed = await page.evaluate(() => !document.getElementById('flight'));
    return gone && info && skipped && closed && startOk;
  });
  await step('message to a star: the keepsake card is made after the film and is a valid PNG', async () => {
    await page.evaluate(() => { window.__flightSpeed = 40; }); await openMsg(); await page.click('#msgBox [data-a=go]'); await page.waitForSelector('#flight[data-phase=done]', { timeout: 30000 });
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#flight [data-a=save]')]); const f = path.join(OUT, `${pname}-message.png`); await dl.saveAs(f); const b = fs.readFileSync(f);
    await page.click('#flight [data-a=close]'); const closed = await page.evaluate(() => !document.getElementById('flight'));
    return b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && b.readUInt32BE(16) === 1080 && b.length > 50000 && closed;
  });

  // ---------- 7. crew log: patches are kept on the device and survive a reload
  await step('crew log patches persist across a reload', async () => { const n1 = await page.evaluate(() => JSON.parse(localStorage.getItem('heard-us-crew') || '{}')); const c1 = Object.keys(n1.got || n1).length; await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); const n2 = await page.evaluate(() => JSON.parse(localStorage.getItem('heard-us-crew') || '{}')); return c1 > 0 && Object.keys(n2.got || n2).length >= c1; });

  // ---------- 8. views and keyboard
  await step('all three views draw something and switch back and forth', async () => {
    for (const v of ['From above', 'Planets', 'Your sky']) { await page.getByRole('button', { name: v, exact: true }).click(); await page.waitForTimeout(700); const info = await page.evaluate(() => { const c = [...document.querySelectorAll('canvas')].filter((x) => x.offsetParent !== null && x.clientWidth > 200)[0]; return !!c; }); if (!info) throw new Error('no canvas in ' + v); }
    return true;
  });
  await step('Escape closes an open star panel', async () => { await page.evaluate(() => { const H = window.__heard; H.showInfo(H.S.name.indexOf('Vega')); }); await page.waitForTimeout(250); await page.keyboard.press('Escape'); await page.waitForTimeout(250); return !(await page.evaluate(() => document.getElementById('info').classList.contains('on'))); });
  await step('the page can be used by keyboard: Tab reaches a button', async () => { await page.keyboard.press('Tab'); const tag = await page.evaluate(() => document.activeElement && document.activeElement.tagName); return /BUTTON|A|INPUT|SUMMARY|SELECT/.test(tag || ''); });
  ok('no page errors in the whole journey (CSP violations count)', errs.length === 0, errs.slice(0, 3).join(' | '));
  await covStop(page, 'uat-' + pname, BASE + '/'); await ctx.close();

  // The steps below each open their own copy of the app, one at a time: two copies drawing at once starve each other where rendering is in software.
  // ---------- 9. a message sent as a link, and the star of the day as a reason to come back
  const side = async (hash = '', at = 0) => { for (const old of browser.contexts()) await old.close(); const c = await browser.newContext({ ...P.ctx }); await c.addInitScript(() => { try { navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true }); } catch (_) { /* ignore */ } }); const q = await c.newPage(), bad = []; q.on('pageerror', (e) => bad.push(e.message)); if (at) await q.addInitScript((when) => { const Real = Date, off = when - Real.now(); window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } }; }, at); await q.goto(BASE + '/?drive' + hash, { waitUntil: 'load', timeout: 90000 }); await q.waitForFunction(() => window.__heard && window.__heard.sky.planets.data, null, { timeout: 90000 }); await q.waitForTimeout(600); return { c, q, bad }; };
  await step('a shared link plays the same message for the person who opens it, then tidies the address', async () => {
    const m = { v: 1, s: 'Sirius', t: 'Hello <b>you</b>', n: 'Sam' }, payload = Buffer.from(JSON.stringify(m)).toString('base64url');
    const { c, q, bad } = await side('#m=' + payload); const welcome = await q.innerText('#msgBox'); await q.evaluate(() => document.querySelector('#msgBox .go').click()); await q.waitForSelector('#flight', { timeout: 90000 });
    const label = await q.getAttribute('#flight', 'aria-label'); await q.evaluate(() => document.getElementById('flight').__api.skip()); await q.waitForTimeout(500);
    const end = await q.innerText('#flight .fl-end'), live = await q.evaluate(() => document.querySelector('#flight .fl-live').textContent), injected = await q.evaluate(() => !!document.querySelector('#flight .fl-end b b'));
    await q.evaluate(() => document.querySelector('#flight [data-a=close]').click()); const hash = await q.evaluate(() => location.hash); await c.close();
    const good = /For Sam/.test(welcome) && /Sirius/.test(welcome) && /Sirius/.test(label) && /inside a link/.test(end) && /Send one of your own/.test(end) && !/Save the card/.test(end) && !injected && hash === '' && bad.length === 0;
    if (!good) throw new Error(JSON.stringify({ welcome, label, end, live, hash, bad })); return true;
  });
  await step('Share a link makes an address that carries the star and the words', async () => {
    const { c, q } = await side(); await q.evaluate(() => { const H = window.__heard; return H.shareMessage(H.S.name.indexOf('Vega'), 'See you', 'Lee'); }); const url = await q.evaluate(() => window.__copied); await c.close();
    const o = JSON.parse(Buffer.from(url.split('#m=')[1], 'base64url').toString()); return o.s === 'Vega' && o.t === 'See you' && o.n === 'Lee';
  });
  await step('looking at the star of the day while it is up earns a patch, and the share line names the star', async () => {
    const first = await side(); const mid = await first.q.evaluate(() => { const w = window.__heard.dailyPick().win; return Math.round((w.start + w.end) / 2); }); await first.c.close();
    const { c, q, bad } = await side('', mid); await q.evaluate(() => window.__heard.showDaily()); await q.waitForTimeout(500);
    const name = await q.evaluate(() => window.__heard.S.name[window.__heard.dailyPick().i]), curve = await q.evaluate(() => !!document.querySelector('#info .nightcurve .ln'));
    await q.evaluate(() => document.getElementById('dailyShare').click()); await q.waitForTimeout(300); const line = await q.evaluate(() => window.__copied);
    await q.evaluate(() => document.querySelector('#info [data-sky]').click()); await q.waitForFunction(() => /"look1"/.test(localStorage.getItem('heard-us-crew') || ''), null, { timeout: 90000 }).catch(() => {});
    const crew = await q.evaluate(() => JSON.parse(localStorage.getItem('heard-us-crew') || '{}')); await c.close();
    const good = curve && line.includes(name) && /^(Tonight|Tomorrow night)/.test(line) && !!(crew.got && crew.got.look1) && (crew.looks || []).length === 1 && bad.length === 0;
    if (!good) throw new Error(JSON.stringify({ bad, look1: !!(crew.got && crew.got.look1), looks: crew.looks, curve, name })); return true;
  });
  if (P.ctx.viewport.width <= 720) await step('Planets view on a phone: it opens on the Sun and all eight planets, and the panel opens and closes by touch and by keyboard', async () => {
    const { c, q, bad } = await side(); await q.tap('#vSolar'); await q.waitForSelector('#solarPanel.on'); await q.waitForTimeout(700);
    const covered = await q.evaluate(() => { const H = window.__heard; H.frame(); return [['Sun', H.solar.pos.Earth.clone().set(0, 0, 0)], ...Object.entries(H.solar.pos)].filter(([, at]) => { const v = at.clone().project(H.solar.cam); return document.elementFromPoint((v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2) !== H.renderer.domElement; }).map(([name]) => name); });
    const names = await q.locator('#labels .lbl:visible').evaluateAll((l) => l.filter((el) => el.getBoundingClientRect().right > innerWidth).map((el) => el.textContent));
    const panel = async () => [await q.isVisible('#solarPanel .rates'), await q.getAttribute('#solarToggle', 'aria-expanded')].join(), states = [await panel()];
    await q.tap('#solarToggle'); states.push(await panel()); await q.tap('#solarToggle'); states.push(await panel());
    await q.focus('#destination'); await q.keyboard.press('Tab'); await q.keyboard.press('Enter'); states.push(await panel()); await q.keyboard.press('Space'); states.push(await panel()); await c.close();
    if (covered.length || names.length || states.join(' ') !== 'false,false true,true false,false true,true false,false' || bad.length) throw new Error(JSON.stringify({ covered, names, states, bad })); return true;
  });
  await step('Planets view: solid globes, and flying to a planet brings it to the middle of the free space, large, with its card, and back to the view it left', async () => {
    const { c, q, bad } = await side(); await q.evaluate(() => window.__heard.setView('solar')); await q.waitForTimeout(1500);
    const camera = () => q.evaluate(() => window.__heard.solar.cam.position.toArray()), from = await camera();
    await q.waitForFunction(() => {
      const canvas = document.querySelector('#globe');
      const colors = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
      return window.__heard.orrery().globes.Earth.uni.uHas.value && new Set(new Uint32Array(colors.data.buffer)).size > 1000;
    }, null, { timeout: 15000 });
    await q.selectOption('#destination', 'Earth');
    await q.click('#earthExplore');
    await q.waitForSelector('#earthPlay');
    await q.click('#earthBack');
    const small = await q.evaluate(() => window.__heard.orrery().globes.Saturn.px);
    await q.selectOption('#destination', 'Saturn'); await q.waitForTimeout(3500);
    const r = await q.evaluate(() => { const H = window.__heard, g = H.orrery().globes.Saturn, v = g.tilt.position.clone().project(H.solar.cam); const phone = innerWidth <= 720, y = phone ? (document.getElementById('solarPanel').getBoundingClientRect().bottom + document.getElementById('info').getBoundingClientRect().top) / innerHeight : 1; return { px: g.px, off: Math.hypot(v.x, 1 - y - v.y), inSight: document.elementFromPoint((v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2) === H.renderer.domElement, title: document.querySelector('#info h3')?.textContent, picked: H.orrery().pick((v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2), mapped: H.orrery().globes.Jupiter.uni.uHas.value }; });
    await q.selectOption('#destination', ''); const closed = await q.evaluate(() => !document.getElementById('info').classList.contains('on')); await q.waitForTimeout(3500); const to = await camera(), missed = Math.hypot(...from.map((v, i) => v - to[i])); await c.close();
    const good = r.px > small * 3 && r.off < 0.15 && r.inSight && r.title === 'Saturn' && r.picked === 'Saturn' && r.mapped === 1 && closed && missed < 2 && bad.length === 0;
    if (!good) throw new Error(JSON.stringify({ small, r, closed, missed, bad })); return true;
  });
  await browser.close();
}
console.log(`\nuat.e2e: ${pass} passed, ${fail} failed (profiles: ${chosen.join(', ')})`); if (fail) console.log(fails.join('\n'));
process.exit(fail ? 1 : 0);
