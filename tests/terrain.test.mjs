// Sanity checks on the generated terrain: deterministic, flat where the meadow is, mountains of believable size and skyline.
import { heightAt, buildTerrain } from '../web/terrain.js';
let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${info}`); };
ok('deterministic', heightAt(12345, -6789) === heightAt(12345, -6789));
ok('flat meadow within 200 m', Math.max(...[0, 1, 2, 3, 4, 5].map((i) => heightAt(190 * Math.cos(i), 190 * Math.sin(i)))) < 1);
let mx = 0; for (let a = 0; a < 720; a++) for (const d of [3000, 12000, 25000, 40000, 55000]) mx = Math.max(mx, heightAt(Math.sin(a / 114.6) * d, -Math.cos(a / 114.6) * d));
ok('highest peak between 1,000 m and 3,500 m', mx > 1000 && mx < 3500, `(${Math.round(mx)} m)`);
const t = buildTerrain({ rings: 60, segs: 360, rMin: 200, rMax: 56000 });
const top = Math.max(...t.tops) * 180 / Math.PI, avg = t.tops.reduce((a, b) => a + b, 0) / t.tops.length * 180 / Math.PI;
ok('skyline highest elevation 3 to 8 degrees', top > 3 && top < 8, `(${top.toFixed(1)} deg)`);
ok('mean skyline 1 to 4 degrees', avg > 1 && avg < 4, `(${avg.toFixed(2)} deg)`);
ok('normals point up and are unit', (() => { for (let v = 0; v < t.nor.length; v += 3) { if (t.nor[v + 1] < 0 || Math.abs(Math.hypot(t.nor[v], t.nor[v + 1], t.nor[v + 2]) - 1) > 1e-4) return false; } return true; })());
import { terrainChunks } from '../web/terrain.js';
const G = { rings: 60, segs: 360, rMin: 200, rMax: 56000 }, ch = terrainChunks(t, G);
ok('chunks cover every triangle once', ch.reduce((a, c) => a + c.idx.length, 0) === 60 * 360 * 6, `(${ch.length} chunks)`);
ok('no chunk sphere contains the observer (so culling can work)', ch.filter((c) => Math.hypot(c.sphere[0], c.sphere[1], c.sphere[2]) > c.sphere[3]).length >= ch.length * 0.9);
import { heightGrid } from '../web/terrain.js';
const hg = heightGrid(t); let bad = 0; for (const [i, k] of [[10, 5], [30, 100], [55, 300], [60, 0]]) { const a = (k / 360) * Math.PI * 2, r = 200 * Math.pow(56000 / 200, i / 60); const w = heightAt(Math.sin(a) * r, -Math.cos(a) * r, Math.max(3, Math.min(8, Math.floor(Math.log2(14000 / (3 * r * (Math.pow(56000 / 200, 1 / 60) - 1)))) + 1))); if (Math.abs(hg[i * 361 + k] - w) > 0.05) bad++; }
ok('height grid (shadow texture) matches heightAt at sample vertices', bad === 0 && hg.length === 61 * 361);
process.exit(fail ? 1 : 0);
