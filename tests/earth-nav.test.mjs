import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PerspectiveCamera, Scene } from 'three';
import { ray, zoomAt, navigation, streetZoom, globeHeight } from '../web/earth-nav.js';
import { satelliteLayer } from '../web/earth-tiles.js';

const radius = 6371000, rad = Math.PI / 180;
function ground(view, x, y) {
  const [east, north, up] = ray(view.h, x, y);
  const lat = view.lat * rad, lon = view.lon * rad;
  const r = up * Math.cos(lat) - north * Math.sin(lat);
  return [r * Math.cos(lon) - east * Math.sin(lon), r * Math.sin(lon) + east * Math.cos(lon),
    up * Math.sin(lat) + north * Math.cos(lat)];
}
function fixed(a, b) {
  const metres = radius * Math.hypot(...a.map((n, i) => n - b[i]));
  assert.ok(metres < 1, 'ground drift in metres: ' + metres);
}
for (const lat of [-53, 0, 48]) {
  const view = { lat, lon: 179, h: 2 };
  const a = ground(view, .12, -.08);
  for (const h of [.5, .1, .02, .001, .00035, .2, 2]) {
    zoomAt(view, h, .12, -.08);
    fixed(a, ground(view, .12, -.08));
  }
}
assert.equal(ray(5, 1, 1), null);
const z = streetZoom({ lat: 12, h: .001 }, 38, 500);
assert.ok(Math.abs(globeHeight(12, z, 38, 500) - .001) * radius < 1);
assert.equal(streetZoom({ lat: 0, h: 1 }, 38, 500), 12);
assert.equal(streetZoom({ lat: 0, h: .000001 }, 38, 500), 16);

const elements = new Map();
globalThis.document = { getElementById(id) {
  if (!elements.has(id)) elements.set(id, { toggleAttribute() {}, setAttribute() {} });
  return elements.get(id);
} };
const $ = id => document.getElementById(id);
const canvas = { clientHeight: 500, setPointerCapture() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 500 }) };
const view = { lat: 20, lon: 55, h: .5 };
let entries = 0, retries = 0;
const nav = navigation(canvas, { fov: 38 }, view, (el, name, fn) => { el[name] = fn; },
  () => {}, true, () => entries++, () => retries++);
const viewer = $('earthViewer');
const point = { clientX: 450, clientY: 230, target: canvas, preventDefault() {} };
const wheel = (timeStamp, deltaY) => {
  viewer.wheel({ ...point, timeStamp, deltaY, deltaMode: 0 });
  nav.tick(.1); nav.buttons();
};
nav.fit(2);
const min = 8 * canvas.clientHeight / (radius * 2 * Math.tan(19 * rad));
for (let t = 0; t < 1800; t += 40) wheel(t, -500);
assert.ok(Math.abs(view.h - min) < 1e-14);
assert.equal(entries, 0, 'a continuous burst must not enter streets');
assert.equal($('earthZoomHint').hidden, false);
assert.equal($('earthIn').title, 'Open 3D streets here');
wheel(2100, -8);
assert.equal(entries, 0, 'a stray delta is not a gesture');
wheel(2110, -35);
wheel(2130, -50);
assert.equal(entries, 1);
canvas.keydown({ ...point, key: '+', repeat: true });
assert.equal(entries, 1);
canvas.keydown({ ...point, key: '+' });
assert.equal(entries, 2);
nav.offline(true);
const n = retries;
wheel(3000, -100);
assert.equal(entries, 2);
assert.equal(retries, n + 1);
assert.ok(Math.abs(view.h - min) < 1e-14);
nav.offline(false);
for (let i = 0; i < 18; i++) wheel(4000 + i * 40, 500);
assert.equal(view.h, 3 * 2.35 - 1);

view.h = .5;
const scale = 2 * Math.tan(19 * rad) / canvas.clientHeight;
const centre = () => ground(view, 50 * scale, 20 * scale);
const pointer = (kind, pointerId, clientX) => viewer[kind]({ ...point, button: 0, pointerId, clientX });
const before = centre();
viewer.wheel({ ...point, timeStamp: 5500, ctrlKey: true, deltaY: -12 });
nav.tick(.1);
assert.ok(view.h < .5);
fixed(before, centre());
zoomAt(view, .5, 50 * scale, 20 * scale);
pointer('pointerdown', 1, 400); pointer('pointerdown', 2, 500);
pointer('pointermove', 1, 350); pointer('pointermove', 2, 550);
assert.ok(Math.abs(view.h - .25) < 1e-14);
fixed(before, centre());
pointer('pointerup', 1, 350); pointer('pointerup', 2, 550);
viewer.gesturestart({ ...point, scale: 1 });
viewer.gesturechange({ ...point, scale: 1.5 });
viewer.gesturechange({ ...point, scale: 2 });
viewer.gestureend(point);
assert.ok(Math.abs(view.h - .125) < 1e-14);
fixed(before, centre());
view.h = min * 1.1;
pointer('pointerdown', 1, 400); pointer('pointerdown', 2, 500);
pointer('pointermove', 2, 600); pointer('pointermove', 2, 650);
assert.equal(entries, 2);
pointer('pointerup', 2, 650); pointer('pointerdown', 2, 500); pointer('pointermove', 2, 550);
assert.equal(entries, 3, 'new pinch at minimum altitude');
nav.suspend();

// Real visibility calculations, with no external requests or WebGL context.
const camera = new PerspectiveCamera(38, 1, .00005, 100);
camera.position.z = 1.01;
const scene = new Scene();
if (!globalThis.navigator) globalThis.navigator = {};
let autoRetry;
const schedule = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms) => {
  if (ms === 20000) autoRetry = fn;
  return schedule(fn, ms);
};
let state, mode = 'abort';
const layer = satelliteLayer(scene, () => {}, status => { state = status; }, true);
globalThis.Image = class { async decode() {} };
globalThis.fetch = async () => {
  if (mode === 'abort') throw new DOMException('cancelled', 'AbortError');
  return { ok: mode === 'ok', blob: async () => new Blob() };
};
const settle = () => new Promise(resolve => setTimeout(resolve, 190));
layer.update(camera, 300);
await settle();
assert.equal(state, 'partial');
mode = 'http';
layer.retry(); await settle();
assert.equal(state, 'partial', 'aborts do not count as a failed set');
camera.position.z = 1.04;
layer.update(camera, 300); await settle();
assert.equal(state, 'offline', 'two failed sets');
mode = 'ok';
assert.equal(typeof autoRetry, 'function');
autoRetry(); await settle();
assert.equal(state, 'ready');
Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
layer.retry();
assert.equal(state, 'offline');
layer.dispose();
globalThis.setTimeout = schedule;

const read = file => readFileSync(new URL('../web/' + file, import.meta.url), 'utf8');
const stars = JSON.parse(read('data/stars.json')), hyg = JSON.parse(read('data/stars-hyg.json'));
const small = JSON.parse(read('data/bright-stars.json')), extra = JSON.parse(read('data/bright-stars-hyg.json'));
const c = Object.fromEntries(stars.cols.map((k, i) => [k, i]));
let count = 0;
for (const [i, row] of stars.rows.entries()) {
  const value = key => hyg.rows[i]?.[hyg.cols.indexOf(key)] ?? row[c[key]];
  const mag = value('mag') ?? (row[c.g] ?? Infinity) + .4;
  if (mag > 6.5) continue;
  const [ra, dec, m] = [0, 1, 2].map(j => extra[count]?.[j] ?? small[count][j]);
  assert.ok(ra === value('ra') && dec === value('dec') && Math.abs(m - mag) < 1e-6);
  count++;
}
assert.equal(count, small.length);
assert.equal(count, extra.length);
const html = read('index.html'), headers = read('_headers');
const hash = createHash('sha256').update(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).digest('base64');
assert.ok(headers.includes("'sha256-" + hash + "'"));
assert.match(headers, /^  Strict-Transport-Security: max-age=31536000$/m);
assert.doesNotMatch(headers + html + read('assets/fonts/fonts.css'), /fonts\.(googleapis|gstatic)\.com/);
console.log('Earth navigation, offline retries, CSP and ' + count + ' bright stars passed');
