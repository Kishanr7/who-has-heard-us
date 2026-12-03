// Streams Gaia DR3 star tiles into the sky view.
// Each layer covers a brightness range; a layer's tiles load only when the current zoom makes its stars
// visible and only for the part of the sky in view. Stars live in equatorial coordinates inside the
// "celestial" group, so precession, the turning sky and latitude come from that group's matrix.
import * as THREE from 'three';

const LAYERS = [
  { name: 'L1', min: 6, max: 10 },
  { name: 'L2', min: 10, max: 12 },
  { name: 'L3', min: 12, max: 13 },
  { name: 'L4', min: 13, max: 14 },
];

// BP-RP colour code (0..254, 255 = none) -> display RGB, via the same dwarf sequence as the pipeline
const BPRP_TEFF = [[-0.4, 20000], [-0.2, 12000], [0, 9700], [0.3, 7500], [0.5, 6500], [0.82, 5770], [1.0, 5200], [1.2, 4700],
  [1.5, 4200], [1.84, 3850], [2.2, 3550], [2.5, 3300], [3.0, 3050], [3.5, 2850], [4.0, 2700], [4.5, 2500], [5.0, 2350]];
export function teffFromBprp(c) {
  if (c <= BPRP_TEFF[0][0]) return BPRP_TEFF[0][1];
  for (let k = 1; k < BPRP_TEFF.length; k++) if (c <= BPRP_TEFF[k][0]) {
    const [x0, t0] = BPRP_TEFF[k - 1], [x1, t1] = BPRP_TEFF[k];
    return t0 + (t1 - t0) * (c - x0) / (x1 - x0);
  }
  return BPRP_TEFF[BPRP_TEFF.length - 1][1];
}
export function tempToRGB(T) {
  const t = T / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : (t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307);
  const c = (v) => Math.max(0, Math.min(255, v)) / 255;
  return [c(r) * 0.6 + 0.4, c(g) * 0.6 + 0.4, c(b) * 0.6 + 0.4]; // the eye sees pale tints
}
function colourTexture() {
  const data = new Uint8Array(256 * 4);
  for (let k = 0; k < 256; k++) {
    const rgb = k === 255 ? tempToRGB(5000) : tempToRGB(teffFromBprp(k / 50 - 0.5));
    data.set([rgb[0] * 255, rgb[1] * 255, rgb[2] * 255, 255], k * 4);
  }
  const tex = new THREE.DataTexture(data, 256, 1);
  tex.needsUpdate = true;
  return tex;
}

const VERT = `
  attribute float aMag; attribute float aCol;
  uniform vec3 uCenter; uniform float uScale; uniform float uR; uniform float uMagLimit; uniform float uPx;
  uniform sampler2D uColours;
  varying vec3 vColor; varying float vAlpha;
  void main() {
    vec3 dir = normalize(uCenter + position * uScale);
    vec4 world = modelMatrix * vec4(dir * uR, 1.0);
    float alt = world.y / uR;
    float G = aMag / 16.0 + 4.0;
    float dm = uMagLimit - G;                      // how far above the visibility limit this star is
    float vis = smoothstep(0.0, 0.7, dm) * smoothstep(-0.004, 0.12, alt);
    gl_PointSize = vis > 0.0 ? uPx * clamp(1.15 + 0.32 * dm, 1.15, 4.2) : 0.0;
    vAlpha = vis * clamp(0.32 + 0.16 * dm, 0.0, 1.0);
    vColor = texture2D(uColours, vec2((aCol + 0.5) / 256.0, 0.5)).rgb;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const FRAG = `
  varying vec3 vColor; varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p);
    if (r > 1.0 || vAlpha <= 0.0) discard;
    float a = (exp(-r * r * 5.0) + exp(-r * 2.6) * 0.4) * vAlpha;
    gl_FragColor = vec4(vColor, min(1.0, a));
  }`;

export class StarTiles {
  // manifest = { layers: ['L1', ...], build: '<id>' } from data/manifest.json: only deployed layers are requested
  constructor(group, radius, dpr, manifest) {
    this.group = group; this.R = radius;
    this.shared = { uR: { value: radius }, uMagLimit: { value: 6.5 }, uPx: { value: dpr }, uColours: { value: colourTexture() } };
    this.layers = [];
    this.loaded = new Map();   // key -> Points
    this.pending = new Set();
    this.inflight = 0;
    this.stats = { stars: 0, tiles: 0, bytes: 0 };
    this.build = manifest.build;
    for (const L of LAYERS.filter((l) => manifest.layers.includes(l.name))) {
      fetch(`tiles/${L.name}/index.json?v=${this.build}`).then((r) => (r.ok ? r.json() : null)).then((idx) => {
        if (!idx) return;
        L.dist = !!idx.dist;
        const tiles = Object.entries(idx.tiles).map(([id, t]) => ({ id, c: new THREE.Vector3(t[0], t[1], t[2]), scale: t[3], radius: t[4] * Math.PI / 180, n: t[5] }));
        this.layers.push({ ...L, tiles });
      }).catch(() => {});
    }
  }
  // camDir: camera forward in world (local sky) coordinates; fovRad: vertical fov; aspect; celestialMatrix
  update(camDir, fovRad, aspect, celestialMatrix, magLimit) {
    this.shared.uMagLimit.value = magLimit;
    const half = Math.atan(Math.tan(fovRad / 2) * Math.sqrt(1 + aspect * aspect)); // half-diagonal
    const w = new THREE.Vector3();
    const want = [];
    for (const L of this.layers) {
      const needed = magLimit > L.min - 0.3;
      for (const t of L.tiles) {
        const key = L.name + '/' + t.id;
        const obj = this.loaded.get(key);
        if (!needed) { if (obj) obj.visible = false; continue; }
        w.copy(t.c).applyMatrix4(celestialMatrix);
        const inView = w.dot(camDir) > Math.cos(Math.min(Math.PI, half + t.radius + 0.05));
        const aboveHorizon = w.y > -Math.sin(t.radius + 0.02);
        if (obj) { obj.visible = inView && aboveHorizon; continue; }
        if (inView && aboveHorizon && !this.pending.has(key)) want.push({ L, t, key, d: -w.dot(camDir) });
      }
    }
    want.sort((a, b) => a.L.min - b.L.min || a.d - b.d); // brightest layers first, then nearest to the centre of view
    for (const job of want) {
      if (this.inflight >= 6) break;
      this.load(job);
    }
  }
  load({ L, t, key }) {
    this.pending.add(key); this.inflight++;
    fetch(`tiles/${L.name}/${t.id}.bin?v=${this.build}`).then((r) => r.arrayBuffer()).then((buf) => {
      const n = buf.byteLength / 8;
      const pos = new Int16Array(n * 3), mag = new Uint8Array(n), col = new Uint8Array(n);
      const dv = new DataView(buf);
      for (let i = 0; i < n; i++) {
        const o = i * 8;
        pos[i * 3] = dv.getInt16(o, true); pos[i * 3 + 1] = dv.getInt16(o + 2, true); pos[i * 3 + 2] = dv.getInt16(o + 4, true);
        mag[i] = dv.getUint8(o + 6); col[i] = dv.getUint8(o + 7);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3, true));
      g.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
      g.setAttribute('aCol', new THREE.BufferAttribute(col, 1));
      const m = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { ...this.shared, uCenter: { value: t.c.clone() }, uScale: { value: t.scale } },
      });
      const pts = new THREE.Points(g, m);
      pts.frustumCulled = false;
      pts.userData = { L, t, pos, mag, col };
      this.group.add(pts);
      this.loaded.set(key, pts);
      this.stats.stars += n; this.stats.tiles++; this.stats.bytes += buf.byteLength;
    }).catch(() => {}).finally(() => { this.inflight--; this.pending.delete(key); });
  }
}

// How faint a star you can see at this zoom: the naked eye reaches ~6.5 over a 70 degree view; zooming in
// works like binoculars/telescope, each halving of the field adding ~1.5 magnitudes.

// The star a tap at (x, y) px hits among the loaded, visible tiles: { L, t, k, G, bprp, world } or null.
StarTiles.prototype.pick = function (x, y, cam, radiusPx) {
  const W = innerWidth, H = innerHeight, v = new THREE.Vector3(), world = new THREE.Vector3();
  const lim = this.shared.uMagLimit.value;
  let best = null, bestD = radiusPx * radiusPx;
  for (const pts of this.loaded.values()) {
    if (!pts.visible) continue;
    const { L, t, pos, mag, col } = pts.userData, k3 = t.scale / 32767;
    for (let k = 0; k < mag.length; k++) {
      const G = mag[k] / 16 + 4;
      if (G > lim) continue; // drawn too faint to see at this zoom
      v.set(t.c.x + pos[k * 3] * k3, t.c.y + pos[k * 3 + 1] * k3, t.c.z + pos[k * 3 + 2] * k3).normalize().multiplyScalar(this.R).applyMatrix4(pts.matrixWorld);
      if (v.y <= 0) continue; // below the horizon
      world.copy(v); v.project(cam);
      if (v.z > 1) continue;
      const dd = ((v.x + 1) / 2 * W - x) ** 2 + ((1 - v.y) / 2 * H - y) ** 2 - (lim - G) * 4; // prefer brighter
      if (dd < bestD) { bestD = dd; best = { L, t, k, G, bprp: col[k] === 255 ? null : col[k] / 50 - 0.5, world: world.clone() }; }
    }
  }
  return best;
};
// Gaia DR3 id and distance (light-years, median and 16th/84th percentile) of star k in a tile, from its sidecar file.
StarTiles.prototype.distanceOf = async function ({ L, t, k }) {
  if (!L.dist) return null;
  this.distCache ??= new Map();
  const key = L.name + '/' + t.id;
  if (!this.distCache.has(key)) this.distCache.set(key, fetch(`tiles/${L.name}/${t.id}.dist.bin?v=${this.build}`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
  const buf = await this.distCache.get(key);
  if (!buf || buf.byteLength < (k + 1) * 20) return null;
  const dv = new DataView(buf, k * 20, 20);
  return { id: dv.getBigInt64(0, true).toString(), d50: dv.getFloat32(8, true), d16: dv.getFloat32(12, true), d84: dv.getFloat32(16, true) };
};

export const magLimitForFov = (fovDeg) => Math.min(14.2, 6.5 + 5 * Math.log10(70 / fovDeg));
