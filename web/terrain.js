// Generated mountain terrain around the observer (not a real place; the credits say so). A real 3D heightfield, so the mountains have
// slopes, ridges and shadows that light and haze can act on, instead of a flat painted band.
// Heights come from derivative-damped ridged noise (after I. Quilez's "eroded fBm": slopes already steep get less fine detail, which
// gives creased ridges and smooth valley floors rather than uniform lumps). Pure functions, no browser needed (see tests/terrain.test.mjs).
export const UNIT_M = 60;          // one scene unit = 60 m, so 56 km fits inside the 1000-unit star sphere
export const EYE_M = 1.6;
const R_MIN = 200, R_MAX = 56000;  // metres: the mesh starts where the meadow texture ends and stops in full haze

const hash = (x, z, seed) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; };
// value noise in [0,1] with analytic derivative (quintic fade); returns [value, d/dx, d/dz] in units of the lattice
function noised(x, z, seed, out) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const dx = 30 * fx * fx * (fx * (fx - 2) + 1), dz = 30 * fz * fz * (fz * (fz - 2) + 1);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed), c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed), k = a - b - c + d;
  out[0] = a + (b - a) * ux + (c - a) * uz + k * ux * uz; out[1] = dx * ((b - a) + k * uz); out[2] = dz * ((c - a) + k * ux);
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tmp = [0, 0, 0];
// ridged, slope-damped fBm in about [0, 1]. wave = wavelength of the first octave in metres; octaves limited by `oct`.
function ridgedFbm(x, z, wave, oct, seed) {
  let amp = 0.5, tot = 0, sum = 0, dx = 0, dz = 0, f = 1 / wave, rx = x, rz = z;
  for (let o = 0; o < oct; o++) {
    noised(rx * f + seed * 17.3, rz * f + seed * 9.1, seed + o, tmp);
    const s = 2 * tmp[0] - 1, r = 1 - Math.abs(s), sg = s < 0 ? 1 : -1;     // ridge: 1 on the crest line of the noise
    dx += 2 * tmp[1] * sg * f; dz += 2 * tmp[2] * sg * f;                    // derivative of r in metres
    const damp = 1 / (1 + (dx * dx + dz * dz) * wave * wave * 0.0016);        // steep ground gets less new detail
    sum += amp * Math.pow(r, 2.6) * damp; tot += amp; amp *= 0.5; f *= 2.07;
    const t = rx; rx = 0.8 * rx - 0.6 * rz; rz = 0.6 * t + 0.8 * rz;         // rotate each octave so the lattice does not show
  }
  return sum / tot;
}
// height above the meadow in metres at (x east, z south) metres from the observer; oct = octaves to spend (fewer where far)
export function heightAt(x, z, oct = 8) {
  const d = Math.hypot(x, z), th = Math.atan2(x, -z);
  const mid = (Math.sin(th * 2 + 1.3) + Math.sin(th * 3 - 0.4) * 0.8 + Math.sin(th * 5 + 2.1) * 0.5) / 2.3;   // -1..1: some bearings open to the plain, others walled in
  const start = 6000 + mid * 2000, full = start + 12000;
  const M = smooth(start, full, d) * (0.7 + 0.3 * (0.5 + 0.5 * Math.sin(th * 3 + 0.7)));   // mountain weight, with gaps
  let h = 0;
  const near = smooth(R_MIN, 1400, d);
  if (near > 0) h += near * (25 + 60 * smooth(1400, 6000, d)) * (ridgedFbm(x, z, 1800, Math.min(oct, 5), 5) - 0.18);          // foothills and ridges
  if (M > 0) h += M * 1900 * Math.pow(ridgedFbm(x + 5000, z - 3000, 14000, oct, 11), 1.05);                                     // the high mountains
  return Math.max(h, 0);
}
export const GRID = { rings: 210, segs: 2400, rMin: R_MIN, rMax: R_MAX };
// Builds the polar mesh: positions (scene units, eye at the origin, y up, x east, z south), normals, indices, and the skyline
// (highest elevation angle in radians at each of segs+1 bearings, the same bearing convention as the star sphere: 0 = north, east = +).
export function buildTerrain({ rings, segs, rMin, rMax } = GRID) {
  const nv = (rings + 1) * (segs + 1), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tops = new Float32Array(segs + 1);
  const rad = (i) => rMin * Math.pow(rMax / rMin, i / rings);
  for (let i = 0; i <= rings; i++) {
    const r = rad(i), oct = Math.max(3, Math.min(8, Math.floor(Math.log2(14000 / (3 * r * (Math.pow(rMax / rMin, 1 / rings) - 1)))) + 1));
    for (let k = 0; k <= segs; k++) {
      const az = (k / segs) * Math.PI * 2, x = Math.sin(az) * r, z = -Math.cos(az) * r;
      const h = i === 0 ? 0 : heightAt(x, z, oct), y = h - EYE_M, v = (i * (segs + 1) + k) * 3;
      pos[v] = x / UNIT_M; pos[v + 1] = y / UNIT_M; pos[v + 2] = z / UNIT_M;
      const el = Math.atan2(y, r); if (el > tops[k]) tops[k] = el;
    }
  }
  const P = (i, k) => (Math.min(rings, Math.max(0, i)) * (segs + 1) + ((k % segs) + segs) % segs) * 3;
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= segs; k++) {
    const a = P(i, k + 1), b = P(i, k - 1), c = P(i + 1, k), d = P(i - 1, k);
    const t1 = [pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]], t2 = [pos[c] - pos[d], pos[c + 1] - pos[d + 1], pos[c + 2] - pos[d + 2]];
    let nx = t1[1] * t2[2] - t1[2] * t2[1], ny = t1[2] * t2[0] - t1[0] * t2[2], nz = t1[0] * t2[1] - t1[1] * t2[0];
    const l = Math.hypot(nx, ny, nz) || 1; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const v = (i * (segs + 1) + k) * 3; nor[v] = nx / l; nor[v + 1] = ny / l; nor[v + 2] = nz / l;
  }
  const idx = new Uint32Array(rings * segs * 6); let q = 0;
  for (let i = 0; i < rings; i++) for (let k = 0; k < segs; k++) {
    const a = i * (segs + 1) + k, b = a + 1, c = a + segs + 1, d = c + 1;
    idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
  }
  return { pos, nor, idx, tops };
}
// Heights in metres above the meadow on the mesh's own (ring, bearing) grid, for the shadow ray march in the shader (one texel per vertex).
export function heightGrid(T) {
  const n = T.pos.length / 3, h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = Math.max(0, T.pos[i * 3 + 1] * UNIT_M + EYE_M);
  return h;
}
// Splits the mesh into chunks (azimuth wedges x distance bands) with tight bounding spheres, so the renderer can skip the wedges that
// are behind you or out of view. A single sphere around the whole mesh could never be culled: the observer is inside it.
export function terrainChunks(T, { rings, segs, rMin, rMax } = GRID, nAz = 16, breaks = [2000, 12000]) {
  const ringAt = (r) => Math.min(rings, Math.ceil(rings * Math.log(r / rMin) / Math.log(rMax / rMin)));
  const edges = [0, ...breaks.map(ringAt), rings], out = [];
  for (let b = 0; b + 1 < edges.length; b++) for (let s = 0; s < nAz; s++) {
    const i0 = edges[b], i1 = edges[b + 1], k0 = Math.floor(s * segs / nAz), k1 = Math.floor((s + 1) * segs / nAz);
    const idx = new Uint32Array((i1 - i0) * (k1 - k0) * 6); let q = 0;
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const v = (i * (segs + 1) + k) * 3; for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], T.pos[v + c]); mx[c] = Math.max(mx[c], T.pos[v + c]); } }
    for (let i = i0; i < i1; i++) for (let k = k0; k < k1; k++) {
      const a = i * (segs + 1) + k, bb = a + 1, c = a + segs + 1, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = bb; idx[q++] = bb; idx[q++] = c; idx[q++] = d;
    }
    const ctr = [0, 1, 2].map((c) => (mn[c] + mx[c]) / 2);
    out.push({ idx, sphere: [...ctr, Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2] });
  }
  return out;
}
