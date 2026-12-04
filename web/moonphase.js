// The Moon's phase cycle: when the next and last new, quarter and full Moons are, and little pictures of the cycle.
// Phase is defined by the Moon's ecliptic longitude minus the Sun's (0 = new, 90 = first quarter, 180 = full, 270 = last quarter), as in
// almanacs. The times come from the low-precision series in solar.js (Meeus), so they are good to about half an hour (tested against
// USNO times for four phases of January 2024).
import { sunPosition, moonPosition } from './solar.js';
const norm = (x) => ((x % 360) + 360) % 360;
export const elongation = (jd) => norm(moonPosition(jd).lon - sunPosition(jd).lon);
const wrap180 = (x) => norm(x + 180) - 180;
const RATE = 12.19;   // mean degrees per day; the real rate (11 to 15) is handled by iterating
// Julian date of the next (dir = 1) or last (dir = -1) moment when the phase angle equals targetDeg
export function phaseTime(jd, targetDeg, dir = 1) {
  const D = elongation(jd);
  let t = jd + (dir > 0 ? norm(targetDeg - D) : -norm(D - targetDeg)) / RATE;
  for (let k = 0; k < 8; k++) t += wrap180(targetDeg - elongation(t)) / RATE;
  return t;
}
// RGBA pixels of a lit/unlit Moon disc at phase angle D (degrees), seen from the northern hemisphere (waxing lit on the right);
// flip = true mirrors it for the southern hemisphere. Plain grey ball with a faint earthshine on the dark part.
export function phaseDisc(size, D, flip = false) {
  const px = new Uint8ClampedArray(size * size * 4), s = Math.sin(D * Math.PI / 180), c = Math.cos(D * Math.PI / 180);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = ((i + 0.5) / size) * 2 - 1, y = 1 - ((j + 0.5) / size) * 2, r2 = x * x + y * y;
    if (r2 > 1) continue;
    const z = Math.sqrt(1 - r2), xs = flip ? -x : x, l = Math.max(0, xs * s + z * -c);   // light from (sin D, 0, -cos D)
    const v = Math.min(255, 255 * (0.07 + 0.93 * Math.pow(l, 0.8))), o = (j * size + i) * 4;
    px[o] = v; px[o + 1] = v * 0.99; px[o + 2] = v * 0.94 + (1 - l) * 8; px[o + 3] = 255;
  }
  return px;
}
