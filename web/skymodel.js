// A physically motivated clear-sky colour: single scattering by air (Rayleigh) and a little haze (Mie), after Nishita et al. 1993 and
// the Preetham/Hoffman-style analytic simplifications. Cheap enough to run per pixel. It is NOT a full radiative-transfer model:
//  - one scattering event, no multiple scattering (real twilight skies are brighter and less saturated than this);
//  - the Sun's path to the scattering point is its air mass times 0.37 (a scatter point one scale height up), a stated approximation;
//  - the ground is black; ozone is a single absorbing layer (below); the Earth's shadow is not modelled, so below
//    about -3 degrees the app falls back to its hand-keyed twilight colours (see app.js).
// Constants: sea-level scattering coefficients at 680, 550 and 440 nm (Nishita 1993, Bruneton and Neyret 2008): Rayleigh 5.8, 13.5, 33.1
// per 1e6 m; scale heights 8000 m (air) and 1200 m (haze). Haze coefficient 8e-6 per m is an assumed clear-air value.
import { airmass } from './astro.js';
export const BETA_R = [5.8e-6, 13.5e-6, 33.1e-6], H_R = 8000;
export const BETA_M = 8e-6, H_M = 1200, G_M = 0.76;
// Ozone absorbs green and red (the Chappuis band) and keeps the twilight zenith blue: vertical optical depth (0.016, 0.047, 0.002) from
// Bruneton and Neyret 2008 coefficients over a 25 km layer, an approximate value; only the Sun's path through it counts (the scattering happens below the layer), capped at 13 air masses (a high thin layer).
export const TAU_O = [0.016, 0.047, 0.002];
export const SUN_SCALE = 0.37, EXPOSURE = 3.0;
const TAU_R = BETA_R.map((b) => b * H_R), TAU_M = BETA_M * H_M;
// linear RGB of the sky in the direction at viewAlt (degrees above the horizon) and angle gamma (degrees) from the Sun,
// for the Sun at sunAlt degrees. Display-referred: tone-mapped to 0..1 by 1 - exp(-x).
export function skyRadiance(sunAlt, viewAlt, gamma) {
  const Xs = airmass(Math.max(sunAlt, -0.5)), Xv = airmass(Math.max(viewAlt, 0)), c = Math.cos(gamma * Math.PI / 180);
  const pR = 0.75 * (1 + c * c), g2 = G_M * G_M, pM = (1 - g2) / Math.pow(1 + g2 - 2 * G_M * c, 1.5);
  return TAU_R.map((tr) => {
    const tau = tr + TAU_M, T = Math.exp(-tau * Xs * SUN_SCALE);
    const o = Math.exp(-TAU_O[TAU_R.indexOf(tr)] * Math.min(Xs, 13));
    const L = T * o * ((tr / tau) * pR + (TAU_M / tau) * pM) * (1 - Math.exp(-tau * Xv));
    return 1 - Math.exp(-EXPOSURE * L);
  });
}
// the same formula in GLSL (uniform uSunAlt in degrees; airmass is Kasten and Young 1989 as in astro.js)
export const GLSL = `
  float airmassG(float a){ a = max(a, 0.0); return 1.0 / (sin(radians(a)) + 0.50572 * pow(a + 6.07995, -1.6364)); }
  vec3 skyPhys(float sunAlt, float viewAlt, float c){
    vec3 tauR = vec3(${BETA_R.map((b) => (b * H_R).toFixed(5)).join(',')}); float tauM = ${(BETA_M * H_M).toFixed(5)};
    float Xs = airmassG(max(sunAlt, -0.5)), Xv = airmassG(viewAlt);
    float pR = 0.75 * (1.0 + c * c), g2 = ${(G_M * G_M).toFixed(5)}, pM = (1.0 - g2) / pow(1.0 + g2 - 2.0 * ${G_M.toFixed(2)} * c, 1.5);
    vec3 tau = tauR + tauM, T = exp(-tau * Xs * ${SUN_SCALE}) * exp(-vec3(${TAU_O.join(',')}) * min(Xs, 13.0));
    vec3 L = T * ((tauR / tau) * pR + (tauM / tau) * pM) * (1.0 - exp(-tau * Xv));
    return 1.0 - exp(-${EXPOSURE.toFixed(2)} * L);
  }`;
