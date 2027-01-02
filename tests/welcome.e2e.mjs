// Exercise the real first visit. The sky layout suite uses ?drive, which skips this flow.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const { chromium, webkit, firefox } = createRequire(path.resolve(process.env.PW_DIR || '.', 'x.js'))('playwright');
const base = (process.argv[2] || 'http://localhost:8765').replace(/\/$/, '');
const engines = { chromium, webkit, firefox };

async function testGlobeZoom(page, globe) {
  const box = await globe.boundingBox();
  const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
  const coords = () => page.innerText('#earthCoords');
  const changed = old => page.waitForFunction(old => document.querySelector('#earthCoords').innerText !== old, old);
  const initial = await coords();
  assert.match(initial, /~[\d,.]+ km up/);
  assert.ok(await page.isVisible('#earthZoomHint'));
  assert.equal(await page.getAttribute('#earthIn', 'title'), 'Open 3D streets here');
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, 350);
  await changed(initial);
  await page.waitForFunction(() => document.querySelector('#earthZoomLive').textContent.includes(
    document.querySelector('#earthCoords').innerText.split('~')[1]));
  const pinchAt = async (cx, cy) => {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, width) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: width ?
      [{ x: cx - width, y: cy, id: 1 }, { x: cx + width, y: cy, id: 2 }] : [] });
    const before = await coords();
    await touch('touchStart', 24);
    await touch('touchMove', 34);
    await touch('touchEnd');
    await cdp.detach();
    await changed(before);
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  };
  await pinchAt(x, y);
  const caption = await page.locator('#earthCoords').boundingBox();
  const cx = Math.round(caption.x + caption.width / 2), cy = Math.round(caption.y + caption.height / 2);
  await pinchAt(cx, cy);
  await page.mouse.move(cx, cy);
  const before = await coords();
  await page.mouse.wheel(0, 120);
  await changed(before);
  await globe.press('=');
  await page.waitForSelector('#earthIn[data-street-ready]');
}

// Hold a 900 m Terrarium tile until the visitor has zoomed past the level
// where a sea-level camera would collide with the ground. Use real MapLibre.
async function testDelayedTerrain(page) {
  const [tile, low] = await page.evaluate(() => [900, 8].map(metres => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d'), code = metres + 32768;
    ctx.fillStyle = 'rgb(' + (code >> 8) + ',' + (code % 256) + ',0)';
    ctx.fillRect(0,0,512,512);
    return canvas.toDataURL().split(',')[1];
  }));
  const headers = { 'access-control-allow-origin':'*' };
  let release, releaseLayers, releaseLate, imagery = 0, vectors = 0;
  const held = new Promise(resolve => { release = resolve; });
  const layers = new Promise(resolve => { releaseLayers = resolve; });
  const late = new Promise(resolve => { releaseLate = resolve; });
  let terrainImage = 'ocean';
  const terrain = async route => {
    const image = terrainImage;
    if (image === 'ocean') return route.fulfill({ headers, status:404 });
    if (image === 'outage') return route.fulfill({ headers, status:503 });
    if (image === tile) {
      // Synthetic coast along the east edge of the 900 m centre tile.
      if (new URL(route.request().url()).pathname.startsWith('/12/2931/')) {
        return route.fulfill({ headers, status:404 });
      }
      await held;
    }
    if (image === low) await late;
    await route.fulfill({ headers, contentType:'image/png', body:Buffer.from(image, 'base64') });
  };
  const photo = async route => {
    imagery++; await layers;
    await route.fulfill({ headers, contentType:'image/png', body:Buffer.from(tile, 'base64') });
  };
  const streets = async route => {
    if (route.request().url().endsWith('/planet')) {
      await route.fulfill({ headers, json:{ tiles:['https://tiles.openfreemap.org/{z}/{x}/{y}.pbf'], maxzoom:14 } });
    } else {
      vectors++; await layers;
      await route.fulfill({ headers, contentType:'application/x-protobuf', body:Buffer.alloc(0) });
    }
  };
  await page.route('https://tiles.mapterhorn.com/**', terrain);
  await page.route('https://tiles.openfreemap.org/**', streets);
  await page.route('https://tiles.maps.eox.at/**', photo);
  await page.unroute('**/maplibre-gl@*/**');
  try {
    const began = await page.evaluate(() => performance.now());
    await page.click('.earth-guide [data-streets]');
    await page.waitForSelector('#streetPlace:enabled');
    // Finish the first tilt at sea level before switching destinations. Holding
    // all DEMs from first paint misses the stale elevation after an earlier ease.
    await page.waitForFunction(() => document.querySelector('#streetPoint').textContent.includes('~0 m elevation'));
    assert.doesNotMatch(await page.innerText('#streetStatus'), /unavailable|Waiting|Loading terrain/);
    // Observe the real map on the next preset selection, without a production debug hook.
    await page.evaluate(() => {
      const proto = maplibregl.Map.prototype, original = proto.jumpTo;
      proto.jumpTo = function(...args) {
        proto.jumpTo = original;
        window.testMap = this;
        window.entry = this.getZoom();
        return original.apply(this, args);
      };
    });
    await page.waitForTimeout(450);
    // Replay a continuous trackpad tail crossing the 400 ms entry guard.
    await page.evaluate(start => {
      const canvas = document.querySelector('#streetHost canvas');
      const end = performance.now();
      for (let time = start; time <= end; time += 50) {
        const event = new WheelEvent('wheel', { bubbles:true, cancelable:true, deltaY:-12 });
        Object.defineProperty(event, 'timeStamp', { value: time });
        canvas.dispatchEvent(event);
      }
    }, began);
    assert.doesNotMatch(await page.innerText('#streetStatus'), /Zoom will follow/);
    await page.waitForTimeout(260);
    const start = await page.evaluate(() => performance.now());
    terrainImage = tile;
    await page.selectOption('#streetPlace','bengaluru');
    const initial = await page.evaluate(() => {
      const canvas = testMap.getCanvas();
      const before = testMap.getZoom();
      for (let i = 0; i < 10; i++) canvas.dispatchEvent(new WheelEvent('wheel', { bubbles:true, cancelable:true, deltaY:-120 }));
      return before;
    });
    assert.equal(await page.evaluate(() => window.entry), 12, 'entry from orbit is clamped to level 12');
    assert.match(await page.innerText('#streetStatus'), /Zoom will follow/);
    assert.equal(await page.evaluate(() => testMap.getZoom()), initial);
    release();
    await page.waitForFunction(() => document.querySelector('#streetPoint').textContent.includes('900 m'));
    assert.equal(await page.evaluate(() => Math.round(testMap.getCenterElevation())), 900, 'camera and terrain agree');
    assert.ok(await page.evaluate(t => performance.now() - t < 3000, start), 'use DEM without awaiting map idle or timeout');
    await page.waitForFunction(z => testMap.getZoom() > z && !testMap.isMoving(), initial);
    const zoom = await page.evaluate(() => testMap.getZoom());
    assert.ok(zoom > initial && zoom <= initial + 2.001, 'queued zoom capped at two levels: ' + zoom);
    assert.ok(imagery && vectors, 'other layers are still held');
    // Two more deliberate presses can now reach maximum zoom above 900 m terrain.
    for (let i = 0; i < 2; i++) {
      await page.click('#streetIn');
      await page.waitForFunction(() => !testMap.isMoving());
    }
    await page.waitForSelector('#streetIn:disabled');
    assert.equal(await page.innerText('#streetTilt'), '2D', 'camera stays tilted at maximum zoom');
    // Widen the view to include both land and missing offshore DEM tiles.
    const offshore = page.waitForResponse(r => r.url().startsWith('https://tiles.mapterhorn.com/12/2931/') && r.status() === 404);
    await page.evaluate(() => { testMap.jumpTo({ zoom:13, pitch:0 }); });
    await offshore;
    await page.waitForFunction(() => testMap.isSourceLoaded('dem') && !testMap.isMoving());
    assert.match(await page.innerText('#streetStatus'), /Overhead view/);
    assert.match(await page.innerText('#streetPoint'), /~900 m elevation/);
    await page.click('#streetIn');
    await page.waitForFunction(() => testMap.getZoom() > 13.9 && !testMap.isMoving());
    assert.match(await page.innerText('#streetPoint'), /~900 m elevation/);
    assert.doesNotMatch(await page.innerText('#streetStatus'), /unavailable|Waiting|Zoom will follow/);

    // A real DEM failure must not display an invented sea-level reading.
    terrainImage = 'outage';
    await page.selectOption('#streetPlace', 'matterhorn');
    await page.waitForFunction(() => document.querySelector('#streetStatus').textContent === 'Some data unavailable · terrain');
    assert.doesNotMatch(await page.innerText('#streetPoint'), /elevation/);

    // On a slow connection the queue expires, but the later height still
    // belongs to the selected place. Do not tilt early or replay the zoom.
    terrainImage = low;
    await page.selectOption('#streetPlace', 'manhattan');
    await page.click('#streetIn');
    await page.waitForFunction(() => testMap.getZoom() > 16, null, { timeout: 6000 });
    assert.equal(await page.evaluate(() => testMap.getPitch()), 0);
    releaseLate();
    await page.waitForFunction(() => testMap.getPitch() > 60 && !testMap.isMoving());
    const result = await page.evaluate(() => [testMap.getCenterElevation(), testMap.getZoom()]);
    assert.deepEqual(result.map(n => n.toFixed(1)), ['8.0', '16.1']);
    await page.evaluate(() => { testMap.jumpTo({ zoom: testMap.getMinZoom(), pitch: 0 }); });
    await page.waitForSelector('#streetOut[title="Return to Earth"]');
    await page.mouse.move(280, 150);
    await page.mouse.wheel(0, 120);
    await page.waitForSelector('#earthExitDetail');
    assert.match(await page.innerText('#earthCoords'), /40\.70\d+°N\s+74\.00\d+°W/);
    await page.click('#earthExitDetail');
    await page.waitForSelector('#earthPlay');
  } finally {
    release(); releaseLate(); releaseLayers();
    await page.unroute('https://tiles.mapterhorn.com/**', terrain);
    await page.unroute('https://tiles.openfreemap.org/**', streets);
    await page.unroute('https://tiles.maps.eox.at/**', photo);
  }
}

// "Explore the sky" on small touch screens, as a visitor meets it. Without ?drive: test mode leaves out the opening lift, which used to win against the turn to the
// star while the visitor was still reading. A line added to the served script tells where the page has drawn the star.
const PEEK = `;globalThis.sees = () => { const p = starOnScreen(selected); return { star: S.name[selected], x: p?.x, y: p?.y, alt: azAlt(selected).alt, sun: bodies.sun.alt / DEG, time: skyAt().getTime() }; };`;
async function openSky(browser, { size: [width, height], born, now, read = 6000, motion = 'no-preference' }) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, timezoneId: 'Asia/Kolkata', reducedMotion: motion });
  await context.addInitScript(() => localStorage.setItem('heard-us-pos', '[12.97,77.59]')); // Bengaluru
  const page = await context.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  await page.route('**/app.js*', async route => { const response = await route.fetch(); await route.fulfill({ response, body: await response.text() + PEEK }); });
  await page.clock.setFixedTime(new Date(now));
  await page.goto(base + '/?3d');
  await page.fill('#wDate', born);
  await page.click('#wForm .go');
  await page.waitForSelector('body.sky-behind #wSky:enabled', { timeout: 60000 });
  await page.waitForTimeout(read);
  await page.click('#wSky');
  await page.waitForTimeout(700);
  return page;
}
async function checkStar(page, when, captioned) {
  const at = await page.evaluate(() => {
    const s = sees(), box = el => el.getBoundingClientRect(), caption = document.querySelector('.skynote'), note = caption && box(caption);
    const panels = [...document.querySelectorAll('header > *, #settings, footer > *, #credits')].filter(el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(box);
    return { ...s, inOpenSky: [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].every(([x, y]) => document.elementFromPoint(s.x + x, s.y + y)?.tagName === 'CANVAS'), caption: note && {
      gap: Math.max(note.left - s.x, s.x - note.right, note.top - s.y, s.y - note.bottom),
      whole: note.left >= 0 && note.top >= 0 && note.right <= innerWidth && note.bottom <= innerHeight,
      clear: panels.every(b => b.right <= note.left || b.left >= note.right || b.bottom <= note.top || b.top >= note.bottom) } };
  });
  assert.ok(at.inOpenSky, when + ': the star and the ring round it are on screen with no panel over them ' + JSON.stringify(at));
  if (captioned) assert.ok(at.caption?.gap >= 12 && at.caption.whole && at.caption.clear, when + ': the caption can be read and does not cover the star ' + JSON.stringify(at));
  return at;
}
async function testExploreTheSky(browser, name) {
  const afternoon = '2026-12-30T10:30:00Z', evening = '2026-12-30T15:30:00Z';
  const hinted = page => page.locator('#idleHint').evaluate(el => el.checkVisibility() && +getComputedStyle(el).opacity === 1);

  // Four in the afternoon, and Arcturus is down. The sky opens at the next time it can be seen, and says that this is not now.
  let page = await openSky(browser, { size: [412, 839], born: '1990-05-17', now: afternoon });
  let at = await checkStar(page, name + ' by day', true);
  assert.equal(at.star, 'Arcturus');
  assert.ok(at.alt >= 10 && at.sun <= -6 && at.time > Date.parse(afternoon), 'later, in a dark sky, with the star well up ' + JSON.stringify(at));
  assert.match(await page.innerText('.skynote'), /below your horizon now, so this is the sky at 2:\d\d am tomorrow, when you can next see it\. It is \d+° above your horizon/);
  assert.match(await page.innerText('#where'), /31 Dec 2026, 2:\d\d am/);
  await page.waitForSelector('body.ui-idle', { timeout: 40000 });
  await page.waitForTimeout(900);
  await checkStar(page, name + ' after the caption');
  assert.ok(await hinted(page), 'a newcomer is told how to bring the controls back');
  assert.ok(await page.locator('#tonight').evaluate(el => el.checkVisibility({ opacityProperty: true })), 'the way back to now stays when the controls fade');
  assert.equal(await page.locator('#settings').getByRole('button', { name: 'Daily Ping' }).count(), 1, 'a screen reader still finds the controls that faded round it');
  await page.tap('#tonight');
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => sees().time), Date.parse(afternoon), 'one tap goes back to now');
  assert.ok(await page.isHidden('#tonight'));
  // By day every name keeps at least 4.5:1, even with pure white sky behind it.
  const names = await page.locator('#labels .lbl:visible').evaluateAll(list => list.map(el => {
    const read = colour => { const v = colour.match(/[\d.]+/g).map(Number); return [v.slice(0, 3), v[3] ?? 1]; };
    const over = ([top, alpha], under) => top.map((v, i) => v * alpha + under[i] * (1 - alpha));
    const light = rgb => rgb.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], .05);
    const style = getComputedStyle(el), back = over(read(style.backgroundColor), [255, 255, 255]), a = light(back), b = light(over(read(style.color), back));
    return [el.textContent, Math.max(a, b) / Math.min(a, b)];
  }));
  assert.ok(names.length > 1 && names.every(([, ratio]) => ratio >= 4.5), 'names can be read by day: ' + JSON.stringify(names));
  assert.deepEqual(page.errors, []);
  await page.context().close();

  // Nine in the evening on the smallest phone, with reduced motion, and Capella is up: this is the sky now. The hint comes once.
  page = await openSky(browser, { size: [320, 568], born: '1984-03-02', now: evening, motion: 'reduce' });
  at = await checkStar(page, name + ' by night', true);
  assert.equal(at.time, Date.parse(evening));
  assert.match(await page.innerText('.skynote'), /^Capella is \d+° above your horizon, toward the /);
  assert.ok(await page.isHidden('#tonight'));
  await page.waitForSelector('body.ui-idle', { timeout: 30000 });
  assert.ok(await hinted(page), 'the hint shows with reduced motion too');
  assert.match(await page.locator('#idleHint').textContent(), /^Tap /);
  const tab = await page.locator('#vSpace').boundingBox();
  await page.touchscreen.tap(tab.x + tab.width / 2, tab.y + tab.height / 2);
  await page.waitForSelector('body:not(.ui-idle)');
  assert.equal(await page.getAttribute('#vSky', 'aria-pressed'), 'true', 'that tap only brings the controls back');
  await page.waitForSelector('body.ui-idle', { timeout: 15000 });
  assert.ok(!await hinted(page), 'the hint does not come twice');
  await page.reload();
  await page.waitForSelector('body.ui-idle', { timeout: 60000 });
  assert.ok(!await hinted(page), 'nor on the next visit');
  assert.deepEqual(page.errors, []);
  await page.context().close();

  // The smallest phone on its side, tapped at once: the star stays clear when the caption goes and every panel comes back.
  page = await openSky(browser, { size: [568, 320], born: '1990-05-17', now: afternoon, read: 0 });
  await checkStar(page, name + ' sideways', true);
  await page.waitForSelector('.skynote', { state: 'detached', timeout: 30000 });
  await checkStar(page, name + ' sideways, after the caption');
  await page.context().close();
}

// A fixed box starting at 50% can shrink to half the screen before it is centred.
async function checkToastWidth(page, width) {
  const { long, short } = await page.evaluate(() => {
    const toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'glass on';
    document.body.append(toast);
    toast.textContent = 'Link copied. Whoever opens it sees your message travel to Proxima Centauri.';
    const long = toast.getBoundingClientRect();
    toast.textContent = 'Link copied.';
    const short = toast.offsetWidth;
    toast.remove();
    return { long: { left: long.left, right: long.right, width: long.width }, short };
  });
  assert.ok(long.left >= 11 && long.right <= width - 11, 'toast stays inside the screen at ' + width);
  assert.ok(short < width / 2, 'short toast stays compact at ' + width);
  if (width <= 390) assert.ok(long.width > width * 0.8, 'plain toast uses the phone width, got ' + long.width);
  else assert.ok(long.width <= 520, 'desktop toast respects its width limit');
}

// Some scripts do not arrive. The page says so, and its reload button works once they are back.
async function openWithout(browser, ...files) {
  const page = await browser.newPage(), lost = url => files.some(file => url.pathname.endsWith('/' + file));
  page.back = async () => { await page.unroute(lost); await page.getByRole('button', { name: 'Reload the page' }).click(); };
  await page.clock.install();
  await page.route(lost, route => route.abort());
  await page.goto(base);
  return page;
}
async function testMissingStart(browser, ...files) {
  const page = await openWithout(browser, ...files);
  await page.getByRole('alert').getByText(/^The page could not (start|load)\./).waitFor({ timeout: 10000 });
  assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /available here/);
  assert.equal(await page.locator('button:visible').count(), 1, 'no button that does nothing');
  await page.back();
  await page.waitForSelector('#wDate[max]');
  await page.close();
}
async function testMissingModules(browser) {
  let page = await openWithout(browser, 'ping.js');
  await page.waitForSelector('#wDate[max]');
  await page.click('#welcome nav [data-w=ping]');
  await page.locator('#toast.on').getByText('Daily Ping could not load.').waitFor({ timeout: 10000 });
  await page.clock.fastForward(21000);
  await page.getByRole('button', { name: 'Reload the page' }).waitFor({ state: 'detached', timeout: 5000 }); // no unseen button once it has faded
  await page.click('#welcome nav [data-w=ping]');
  await page.back();
  await page.waitForSelector('#wDate[max]');
  await page.click('#welcome nav [data-w=ping]');
  await page.waitForSelector('#pingGuess');
  await page.close();
  // Without start.js a new visitor gets the text view, whose birthday button needs the same file.
  page = await openWithout(browser, 'start.js');
  await page.waitForSelector('body.text-sky #textResult:not(:empty)');
  await page.click('#textBirthday');
  await page.locator('#toast.on').getByText('The birthday page could not load.').waitFor({ timeout: 10000 });
  await page.back();
  await page.waitForSelector('#wDate[max]');
  await page.close();
}
async function testDamagedCrewLog(browser) {
  for (const damaged of ['123', '"x"', 'null', '{"got":{},"days":"x","looks":[]}', '{"got":{"star":1},"days":["x",20000],"looks":7}']) {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(save => localStorage.setItem('heard-us-crew', save), damaged);
    await page.goto(base);
    await page.waitForLoadState('load');
    assert.deepEqual(errors, [], 'a damaged crew log: ' + damaged);
    const { got, days, looks } = await page.evaluate(() => JSON.parse(localStorage.getItem('heard-us-crew')));
    assert.deepEqual([got, days.slice(0, -1), looks], damaged.includes('star') ? [{ star: 1 }, [20000], []] : [{}, [], []], 'the good parts are kept, and today is added');
    assert.ok(Number.isInteger(days.at(-1)));
    await page.close();
  }
}

for (const name of (process.env.ENGINES || 'chromium,webkit').split(',')) {
  const browser = await engines[name].launch();
  try {
    const page = await browser.newPage({ viewport: { width: 568, height: 320 }, hasTouch: true });
    const errors = [], requests = [], assets = [];
    page.on('request', request => assets.push(request.url()));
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
    // The sky label fix must preserve the photograph's circular mask and shading.
    const initialViewport = page.viewportSize();
    for (const [width, height] of [[390, 844], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await checkToastWidth(page, width);
      const cover = await page.locator('#orbitEarth .planet').evaluate(el => {
        const style = getComputedStyle(el);
        const shade = getComputedStyle(el, '::after');
        return {
          circle: el.offsetWidth > 0 && el.offsetWidth === el.offsetHeight &&
            style.borderRadius === '50%' && style.overflow === 'hidden',
          shaded: shade.content !== 'none' && shade.backgroundImage.includes('radial-gradient('),
        };
      });
      assert.ok(cover.circle, 'Earth photo has a circular mask at ' + width);
      assert.ok(cover.shaded, 'Earth photo retains its shading at ' + width);
    }
    await page.setViewportSize(initialViewport);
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
      await globe.focus();
      for (let i = 0; i < 15; i++) await page.keyboard.down('=');
      await page.keyboard.up('=');
      await page.waitForSelector('#earthIn[data-street-ready]');
      await page.waitForFunction(() => document.querySelector('#earthResolution').textContent.includes('Sentinel-2'));
      assert.ok(assets.some(url => url.includes('/data/bright-stars.json')));
      assert.ok(!assets.some(url => /\/data\/stars(-hyg)?\.json|fonts\.(googleapis|gstatic)\.com/.test(url)));
      assert.ok(assets.some(url => url.endsWith('.woff2')));
      if (name === 'chromium') await testGlobeZoom(page, globe);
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
      assert.match(await page.innerText('#earthResolution'), /Some tiles unavailable/);
      await page.click('#earthIn');
      await page.waitForFunction(() => document.querySelector('#earthResolution').textContent.includes('Zoom in to retry'));
      const heldCoords = await page.innerText('#earthCoords');
      offline = false;
      await page.click('#earthIn');
      await page.waitForFunction(() => document.querySelector('#earthResolution').textContent.includes('Sentinel-2'));
      assert.equal(await page.innerText('#earthCoords'), heldCoords, 'retry does not move the camera');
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
    const canGL = await page.evaluate(() => window.heardBoot.canGL);
    await page.close();
    if (canGL) await testExploreTheSky(browser, name);
    await testMissingStart(browser, 'boot.js');
    // The connection drops after boot.js: nothing else arrives, so there is no text view either.
    await testMissingStart(browser, 'start.js', 'text-sky.js', 'onboarding.js', 'app.js');
    await testMissingModules(browser);
    await testDamagedCrewLog(browser);
    console.log(name + ' welcome, Earth, dates, keyboard, archive, fallback and playback passed');
  } finally { await browser.close(); }
}
