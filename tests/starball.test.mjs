import { renderBall } from '../web/starball.js';
let fail = 0; const ok = (n, c, i = '') => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${i}`); };
const N = 200, ext = (px, axis) => { let lo = N, hi = -1; for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const o = (axis === 'x' ? b * N + a : a * N + b) * 4; if (px[o + 3]) { lo = Math.min(lo, a); hi = Math.max(hi, a); } } return hi - lo + 1; };
const round = renderBall(N, [1, 1, 1]);
ok('round star: width equals height', Math.abs(ext(round, 'x') - ext(round, 'y')) <= 1);
const alt = renderBall(N, [1, 1, 1], { oblateness: 0.242, inc: 90, beta: 0.19 });   // edge-on Altair-like: height = width / 1.242
ok('edge-on spheroid: height/width = 1/(1+oblateness)', Math.abs(ext(alt, 'y') / ext(alt, 'x') - 1 / 1.242) < 0.015, `(${(ext(alt, 'y') / ext(alt, 'x')).toFixed(3)})`);
const pole = renderBall(N, [1, 1, 1], { oblateness: 0.246, inc: 4.5, beta: 0.25 });
ok('pole-on: nearly round', Math.abs(ext(pole, 'x') - ext(pole, 'y')) <= 3);
const px = (p, x, y) => p[(y * N + x) * 4];
ok('limb darkening: centre brighter than edge (round)', px(round, 100, 100) > px(round, 100, 4));
ok('gravity darkening: pole brighter than equator (edge-on)', px(alt, 100, Math.round(100 - ext(alt, 'y') * 0.45)) > px(alt, Math.round(100 + ext(alt, 'x') * 0.45), 100));
process.exit(fail ? 1 : 0);
