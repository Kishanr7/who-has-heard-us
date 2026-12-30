// The first view of the planets on a small screen. For real planet positions over 200 years, the camera that closestView() picks is checked with three.js's own
// projection: every planet falls inside the free space round the Sun, and the camera is no farther away than it has to be.
import * as THREE from 'three';
import { closestView } from '../web/orrery.js';
import { planetPositions } from '../web/solar.js';
import { julianDate } from '../web/astro.js';
let fail = 0, n = 0;
const ok = (name, cond, extra = '') => { n++; if (!cond) fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' ' + extra}`); };

const from = new THREE.Vector3(0, 44, 46), days = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(1900, 0, 1) + i * 182.6 * 86400000));
const at = (day) => Object.fromEntries(Object.entries(planetPositions(julianDate(day))).map(([name, { xyz: [x, y, z] }]) => [name, new THREE.Vector3(x, z, -y)])); // the ecliptic lies flat, as in the app
for (const [w, h, hw, hh] of [[412, 839, 172, 213], [320, 568, 126, 134], [839, 412, 232, 144], [568, 320, 101, 98]]) { // screen, and half the free space less the 34 px kept for a globe
  const cam = new THREE.PerspectiveCamera(50, w / h, 0.01, 4000), f = h / 2 / Math.tan(25 * Math.PI / 180), use = [], near = [];
  for (const day of days) {
    const planets = Object.values(at(day)); cam.position.copy(closestView(planets, from, f, hw, hh)); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    use.push(Math.max(...planets.map((p) => { const v = p.clone().project(cam); return v.z > 1 ? Infinity : Math.max(Math.abs(v.x) * w / 2 / hw, Math.abs(v.y) * h / 2 / hh); })));
    if (cam.position.length() > 45.01) near.push(use.at(-1)); // 45: as close as it may come
    if (Math.abs(cam.position.y / cam.position.length() - from.y / from.length()) > 1e-9) use.push(Infinity); // it must look down at the same angle
  }
  ok(`${w}x${h}: all eight planets fit on ${days.length} dates from 1900 to 2100`, Math.max(...use) < 1 + 14 / Math.min(hw, hh), `${Math.max(...use)} of the free space`); // up to 14 px: how far Neptune really stands off the flat plane
  ok(`${w}x${h}: the camera comes as near as that allows`, Math.min(...near) > 0.85, `only ${Math.min(...near)} of the free space is used`);
}
console.log(`orrery: ${n - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
