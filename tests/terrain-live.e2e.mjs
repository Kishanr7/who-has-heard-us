// Opt in with SUITES=terrain-live. These requests use the real public tile providers.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const engines = createRequire(path.resolve(process.env.PW_DIR || '.', 'x.js'))('playwright');
const base = process.argv[2];

// Decode the centre neighbourhood independently of MapLibre. The renderer
// interpolates heights, so compare against nearby pixels on steep slopes.
async function terrainAt([lon, lat]) {
  const n = 2 ** 12;
  const x = (lon + 180) / 360 * n;
  const y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n;
  const response = await fetch('https://tiles.mapterhorn.com/12/' + Math.floor(x) + '/' + Math.floor(y) + '.webp');
  if (!response.ok) throw Error('Terrain reference returned HTTP ' + response.status);
  const bitmap = await createImageBitmap(await response.blob());
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width; canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const col = Math.floor((x % 1) * canvas.width), row = Math.floor((y % 1) * canvas.height);
  const data = ctx.getImageData(col - 2, row - 2, 5, 5).data;
  const heights = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]) heights.push(data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768);
  }
  return [Math.floor(Math.min(...heights)), Math.ceil(Math.max(...heights))];
}

const places = {
  bengaluru: [77.59583, 12.97175, 16.1],
  manhattan: [-74.0088, 40.7093, 15.1],
  matterhorn: [7.6586, 45.9764, 12.2],
};
async function checkPlace(page, name) {
  const [lon, lat, zoom] = places[name];
  await page.selectOption('#streetPlace', name);
  await page.waitForFunction(() => window.testMap && testMap.getPitch() > 40 && !testMap.isMoving() && testMap.isSourceLoaded('dem') &&
    document.getElementById('streetPoint').textContent.includes('m elevation'));
  const [low, high] = await page.evaluate(terrainAt, [lon, lat]);
  const sample = () => page.evaluate(([lon, lat]) => ({
    zoom: testMap.getZoom(), height: Math.round(testMap.getCenterElevation()),
    drift: testMap.getCenter().distanceTo(new maplibregl.LngLat(lon, lat)),
  }), [lon, lat]);
  const before = await sample();
  const box = await page.locator('#streetHost canvas').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(z => testMap.getZoom() !== z && !testMap.isMoving(), before.zoom);
  const after = await sample();
  console.log(name, 'terrain', low, 'to', high, 'm, before', before, 'after', after);
  assert.ok(Math.abs(before.zoom - zoom) < .01, 'preset keeps its requested scale');
  assert.ok(after.zoom > before.zoom, 'the first inward wheel must zoom in');
  const metresPerPixel = 40075016.686 * Math.cos(lat * Math.PI / 180) / (512 * 2 ** zoom);
  for (const state of [before, after]) {
    assert.ok(state.height >= low && state.height <= high, 'camera follows real terrain at ' + name);
    assert.ok(state.drift <= 2 * metresPerPixel, 'centre stays within two CSS pixels at ' + name);
  }
}

for (const engine of (process.env.ENGINES || 'chromium').split(',')) {
  const browser = await engines[engine].launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    await page.clock.setFixedTime(new Date('2026-12-12T10:00:00Z'));
    await page.goto(base);
    await page.click('#orbitEarth');
    await page.waitForSelector('#earthPlay');
    await page.locator('.earth-stage canvas').press('ArrowLeft');
    await page.click('.earth-guide [data-streets]');
    await page.waitForFunction(() => document.querySelector('#streetPoint').textContent.includes('m elevation') &&
      document.querySelector('#streetTilt').textContent === '2D');
    // Capture the map on the next preset change without changing the production API.
    await page.evaluate(() => {
      const proto = maplibregl.Map.prototype, original = proto.jumpTo;
      proto.jumpTo = function (...args) {
        proto.jumpTo = original;
        window.testMap = this;
        return original.apply(this, args);
      };
    });
    for (const place of ['bengaluru', 'manhattan', 'matterhorn', 'bengaluru']) await checkPlace(page, place);
    console.log(engine, 'live terrain checks passed');
  } finally { await browser.close(); }
}
