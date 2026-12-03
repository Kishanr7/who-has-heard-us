// Sanity checks on the generated terrain: deterministic, flat where the meadow is, mountains of believable size and skyline.
import { heightAt, buildTerrain } from '../web/terrain.js';
let fail = 0;
const ok = (name, cond, info = '') => { if (!cond) fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${info}`); };
ok('deterministic', heightAt(12345, -6789) === heightAt(12345, -6789));
ok('flat meadow within 200 m', Math.max(...[0, 1, 2, 3, 4, 5].map((i) => heightAt(190 * Math.cos(i), 190 * Math.sin(i)))) < 1);
let mx = 0; for (let a = 0; a < 720; a++) for (const d of [3000, 12000, 25000, 40000, 55000]) mx = Math.max(mx, heightAt(Math.sin(a / 114.6) * d, -Math.cos(a / 114.6) * d));
ok('highest peak between 2,500 m and 6,000 m', mx > 2500 && mx < 6000, `(${Math.round(mx)} m)`);
const t = buildTerrain({ rings: 60, segs: 360, rMin: 200, rMax: 56000 });
const top = Math.max(...t.tops) * 180 / Math.PI, avg = t.tops.reduce((a, b) => a + b, 0) / t.tops.length * 180 / Math.PI;
ok('skyline highest elevation 8 to 30 degrees', top > 8 && top < 30, `(${top.toFixed(1)} deg)`);
ok('mean skyline 2 to 14 degrees', avg > 2 && avg < 14, `(${avg.toFixed(2)} deg)`);
ok('normals point up and are unit', (() => { for (let v = 0; v < t.nor.length; v += 3) { if (t.nor[v + 1] < 0 || Math.abs(Math.hypot(t.nor[v], t.nor[v + 1], t.nor[v + 2]) - 1) > 1e-4) return false; } return true; })());
process.exit(fail ? 1 : 0);
