// Exercise the real first visit. The sky layout suite uses ?drive, which skips this flow.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const { chromium, webkit, firefox } = createRequire(path.resolve(process.env.PW_DIR || '.', 'x.js'))('playwright');
const base = (process.argv[2] || 'http://localhost:8765').replace(/\/$/, '');
const engines = { chromium, webkit, firefox };

// Hold a 900 m Terrarium tile until the visitor has zoomed past the level
// where a sea-level camera would collide with the ground. Use real MapLibre.
async function testDelayedTerrain(page) {
  const tile = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgb(131,132,0)'; // 131 * 256 + 132 - 32768 = 900 m
    ctx.fillRect(0,0,512,512);
    return canvas.toDataURL().split(',')[1];
  });
  const headers = { 'access-control-allow-origin':'*' };
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route('https://tiles.mapterhorn.com/**', async route => {
    await held;
    await route.fulfill({ headers, contentType:'image/png', body:Buffer.from(tile, 'base64') });
  });
  await page.route('https://tiles.openfreemap.org/**', route => route.request().url().endsWith('/planet')
    ? route.fulfill({ headers, json:{ tiles:['https://tiles.openfreemap.org/{z}/{x}/{y}.pbf'], maxzoom:14 } })
    : route.fulfill({ headers, contentType:'application/x-protobuf', body:Buffer.alloc(0) }));
  await page.unroute('**/maplibre-gl@*/**');
  try {
    await page.click('.earth-guide [data-streets]');
    await page.selectOption('#streetPlace','bengaluru');
    await page.evaluate(() => {
      for (let i = 0; i < 4; i++) document.querySelector('#streetIn').click();
    });
  } finally { release(); }
  await page.waitForFunction(() => document.querySelector('#streetPoint').textContent.includes('900 m'));
  await page.waitForSelector('#streetIn:disabled');
  assert.equal(await page.innerText('#streetTilt'), '2D', 'camera stays tilted at maximum zoom');
  await page.click('#streetBack');
  await page.waitForSelector('#earthPlay');
}

for (const name of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  const browser = await engines[name].launch();
  try {
    const page = await browser.newPage({ viewport: { width: 568, height: 320 }, hasTouch: true });
    const errors = [], requests = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (q) => { if (/\/data\/birthday(-hyg)?\.json/.test(q.url())) requests.push(q.url()); });
    await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
    await page.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { value: 2 }));
    await page.addInitScript(() => {
      window.locationRequests = 0;
      navigator.geolocation.getCurrentPosition = () => { window.locationRequests++; };
    });
    // The sky must start even if the user's network blocks the old library CDN.
    await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
    // Keep the real projection and texture decoder, without hitting a public WMTS in CI.
    let offline = false;
    const tiles = [];
    const png = await page.evaluate(() => {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 16;
      tile.getContext('2d').fillRect(0,0,16,16);
      return tile.toDataURL().split(',')[1];
    });
    await page.route('https://tiles.maps.eox.at/**', route => {
      tiles.push(route.request().url());
      return offline ? route.abort() : route.fulfill({
        body: Buffer.from(png,'base64'), contentType: 'image/png', headers: { 'access-control-allow-origin': '*' },
      });
    });
    // An old cached birthday module lacks the current sharing helpers and used to break 3D startup.
    await page.route('**/birthday.js', route => route.fulfill({ contentType:'text/javascript', body:'export const LINK_KEY = "b";' }));
    await page.route('**/app.js*', (route) => route.abort()); // Simulate a rendering dependency failing.
    await page.goto(base);
    await page.waitForSelector('#wDate[max]');
    assert.equal(await page.locator('#photos, [data-open-photos], #earthPhotos, #streetPhotos, #earthMap').count(), 0);
    if (await page.evaluate(() => window.heardBoot.canGL)) {
      await page.click('#orbitEarth');
      await page.waitForSelector('#earthPlay');
      assert.equal(await page.innerText('#earthTime'), '2026-12-12 12:00 UTC');
      const globe = page.locator('.earth-stage canvas');
      assert.ok(await globe.evaluate((el) => el.width > 100 && el.height > 100));
      await globe.press('ArrowLeft');
      await page.click('#earthClouds');
      assert.equal(await page.getAttribute('#earthClouds', 'aria-pressed'), 'false');
      await page.click('#earthCities');
      assert.equal(await page.getAttribute('#earthCities', 'aria-pressed'), 'false');
      await page.locator('#earthMinute').fill('720');
      assert.equal(await page.innerText('#earthTime'), '2026-12-13 00:00 UTC');
      assert.match(await page.innerText('#earthOverhead'), /17[5-9]\.\d°[EW]/);
      await page.click('#earthPlay');
      await page.waitForFunction(() => Number(document.querySelector('#earthMinute').value) > 721);
      await page.click('#earthNow');
      assert.equal(await page.inputValue('#earthMinute'), '0');
      assert.equal(tiles.length, 0);
      for (let i = 0; i < 15; i++) await globe.press('=');
      await page.waitForSelector('#earthIn[data-street-ready]');
      await page.waitForFunction(() => document.querySelector('#earthResolution').textContent.includes('Sentinel-2'));
      const coords = await page.innerText('#earthCoords');
      const [lat,lon] = coords.trim().split(/\s+/).map(v => parseFloat(v) * (/[SW]$/.test(v) ? -1 : 1));
      const row = Math.floor((90-lat) / 180 * 8192), col = Math.floor((180+lon) / 180 * 8192);
      assert.ok(tiles.some(t => t.endsWith('/WGS84/13/' + row + '/' + col + '.jpg')), 'centre WGS84 tile at maximum zoom');
      await globe.press('ArrowRight');
      await page.waitForFunction(old => document.querySelector('#earthCoords').innerText !== old, coords);
      // The next zoom opens the embedded view. A missing local library must not trap visitors there.
      await page.route('**/maplibre-gl@*/**', route => route.abort());
      await page.click('#earthIn');
      await page.waitForFunction(() => document.querySelector('#streetStatus').textContent.includes('unavailable'));
      assert.ok(await page.isVisible('#streetView'));
      assert.equal(new URL(page.url()).origin, new URL(base).origin);
      assert.equal(await page.evaluate(() => window.locationRequests), 0);
      await page.click('#streetBack');
      await page.waitForSelector('#earthExitDetail');
      await page.click('#earthExitDetail');
      await page.waitForSelector('#earthPlay');
      if (name === 'chromium') await testDelayedTerrain(page);
      await page.keyboard.press('Escape');
      await globe.waitFor({ state: 'detached' });

      offline = true;
      await page.click('#orbitEarth');
      await page.waitForSelector('#earthPlay');
      for (let i = 0; i < 5; i++) await globe.press('=');
      await page.waitForFunction(() => document.querySelector('#earthResolution').textContent.includes('unavailable'));
      await page.waitForSelector('#earthIn:disabled');
      await globe.press('Home');
      await page.waitForSelector('#earthPlay');
      assert.ok(await page.isEnabled('#earthIn'));
      await page.keyboard.press('Escape');
      await globe.waitFor({ state: 'detached' });
      assert.ok(await page.isHidden('#earthViewer'));
    }
    await page.click('#welcome nav [data-w=about]');
    await page.click('#onb [data-a=sources]');
    await page.waitForSelector('#sourceDialog[open]');
    await page.click('#broadcastSources summary');
    await page.waitForSelector('#broadcastSources li:last-child');
    assert.equal(await page.locator('#broadcastSources li').count(), 15);
    assert.equal(await page.locator('#broadcastSources time').count(), 17);
    assert.equal(await page.locator('#broadcastSources a:not([href^="https://"])').count(), 0);
    assert.ok(await page.locator('#sourceList a[href^="https://"]').count() >= 50);
    assert.ok(await page.locator('#sourceDialog').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#credits #sourceList', { state: 'attached' });
    await page.fill('#wDate', '2022-09-18');
    await page.click('#wForm .go');
    await page.waitForSelector('#wCount');
    assert.equal(await page.innerText('#wCount'), '0');
    assert.match(await page.innerText('#wResult'), /Proxima Centauri/);
    for (const [width, height] of [[568,320], [667,375], [280,520], [390,844], [1280,720]]) {
      await page.setViewportSize({ width, height });
      const fits = await page.locator('#welcome').evaluate((panel) => {
        panel.scrollTop = 0;
        const top = panel.querySelector('h2').getBoundingClientRect().top;
        panel.scrollTop = panel.scrollHeight;
        const bottom = panel.querySelector('#wResult [data-w=about]').getBoundingClientRect().bottom;
        return top >= 0 && bottom <= innerHeight + 1 && panel.scrollWidth <= panel.clientWidth + 1;
      });
      assert.ok(fits, name + ' clipped the result at ' + width + 'x' + height);
    }
    await page.click('#wResult [data-w=ping]');
    await page.waitForSelector('#pingGuess');
    await page.keyboard.press('Shift+Tab');
    assert.ok(await page.locator('#pingBox [data-p=close]').evaluate((el) => el === document.activeElement));
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('#pingGuess').evaluate((el) => el === document.activeElement));
    await page.keyboard.press('Escape');
    await page.goto(base + '/#y=2099');
    await page.waitForSelector('#wError:not(:empty)');
    assert.equal(await page.locator('#wCount').count(), 0);
    await page.goto(base + '/#b=1938-09-08');
    await page.getByRole('heading', { name: 'Born 8 September 1938' }).waitFor();
    assert.equal(await page.innerText('#wCount'), '6,617');
    assert.equal(requests.length, 2, 'one download for each birthday file');
    await page.click('[data-w=change]');
    await page.click('[data-event=apollo11]');
    await page.waitForSelector('#textStars li');
    assert.match(await page.innerText('#textResult'), /Moon landing/);
    if (await page.isVisible('#textLoad3d')) {
      await page.click('#textLoad3d');
      await page.locator('#textLoad3d').filter({ hasText: 'reload' }).waitFor();
      assert.ok(await page.isVisible('#textStars li'));
      await page.fill('#textSearch', 'Proxima');
      assert.match(await page.innerText('#textStars'), /Proxima Centauri/);
    }
    if (await page.evaluate(() => window.heardBoot.canGL)) {
      await page.unroute('**/app.js*');
      await page.goto(base + '/?3d#b=1990-05-17');
      const preview = await page.innerText('#wSharePreview');
      assert.match(preview, /Year only.*1 July 1990/);
      await page.check('#wExact');
      assert.match(await page.innerText('#wSharePreview'), /Sharing your full date/);
      await page.uncheck('#wExact');
      await page.click('#wPlay');
      assert.equal(await page.evaluate(() => window.locationRequests), 0);
      await page.waitForSelector('body.racing #raceHud');
      assert.match(await page.innerText('#raceY'), /^199/);
      assert.equal(await page.isVisible('#info'), false);
      assert.equal(await page.isVisible('.skynote'), false);
      assert.equal(await page.getAttribute('[data-id=birthday]', 'aria-pressed'), 'true');
      await page.click('#raceBtn');
      assert.equal(await page.locator('body.racing').count(), 0);
      await page.click('[data-id=birthday]');
      await page.waitForSelector('#bdShare');
      assert.equal(await page.innerText('#bdPreview'), preview);
      await page.evaluate(() => {
        window.cardLines = [];
        const draw = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (line, ...rest) {
          if (this.canvas.width === 1080 && this.canvas.height === 1440) window.cardLines.push(String(line));
          return draw.call(this,line,...rest);
        };
        Object.defineProperties(navigator, {
          canShare: { value: () => true, configurable: true },
          share: { value: async ({text,files}) => { window.sentCard = { text, size: files[0].size, lines: window.cardLines.splice(0) }; }, configurable: true },
        });
      });
      for (const exact of [false, true]) {
        await page.setChecked('#bdExact', exact);
        await page.click('#bdShare');
        await page.waitForFunction(() => !!window.sentCard);
        const card = await page.evaluate(() => { const sent = window.sentCard; window.sentCard = null; return sent; });
        assert.ok(card.size > 10000);
        assert.equal(card.text.includes('17 May 1990'), exact);
        assert.equal(card.lines.includes('17 May 1990'), exact);
        if (!exact) {
          assert.doesNotMatch(card.lines.join(' '), /May|Thursday|Moon|Taurus/);
          const count = preview.match(/([\d,]+) stars/)[1];
          assert.ok(card.lines.includes(count) && card.text.includes(count + ' stars'));
        }
      }
      await page.click('#bdSave');
      assert.deepEqual(await Promise.all(['dtY','dtM','dtD','dtH','dtMin','dtZ'].map(id => page.inputValue('#' + id))), ['1990','5','17','12','0','utc']);
      await page.fill('#savedName','May test');
      await page.click('#saveDate');
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem(document.querySelector('#savedList').value)));
      assert.equal(saved.moment.instant, Date.UTC(1990,4,17,12));
      await page.evaluate(() => {
        document.querySelector('#lat').value = '14';
        document.querySelector('#lat').dispatchEvent(new Event('change'));
      });
      assert.ok(await page.evaluate(() => !!localStorage.getItem('heard-us-pos')));
      await page.evaluate(() => document.querySelector('#settings [data-forget-place]').click());
      assert.equal(await page.evaluate(() => localStorage.getItem('heard-us-pos')), null);
      assert.notEqual(await page.inputValue('#lat'), '14');
    }
    assert.deepEqual(errors, []);
    console.log(name + ' welcome, Earth, dates, keyboard, archive, fallback and playback passed');
  } finally { await browser.close(); }
}
