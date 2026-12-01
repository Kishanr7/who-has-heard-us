// Checks the astronomy helpers against published worked examples.
import { precessionMatrix, applyMat, unitVec, toRaDec, refractionDeg } from '../web/astro.js';
const DEG = Math.PI / 180;
let fail = 0;
const check = (name, got, want, tol) => { const ok = Math.abs(got - want) <= tol; if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: got ${got.toFixed(6)}, want ${want} (tol ${tol})`); };

// Meeus, Astronomical Algorithms (2nd ed.), Example 21.b: theta Persei, J2000 -> 2028 Nov 13.19 TD (JD 2462088.69).
// Input already includes proper motion: alpha0 = 41.054063 deg, delta0 = 49.227750 deg.
// Published result: alpha = 41.547214 deg, delta = 49.348483 deg.
const P = precessionMatrix(2462088.69);
const [ra, dec] = toRaDec(applyMat(P, unitVec(41.054063 * DEG, 49.227750 * DEG)));
check('Meeus 21.b RA (deg)', ra / DEG, 41.547214, 0.000005);
check('Meeus 21.b Dec (deg)', dec / DEG, 49.348483, 0.000005);

// Refraction: Saemundsson formula gives ~0.48 deg at the true horizon and ~1 arcmin at 45 deg (Meeus ch. 16).
check('refraction at 0 deg (deg)', refractionDeg(0), 0.4806, 0.003);
check('refraction at 45 deg (arcmin)', refractionDeg(45) * 60, 1.02, 0.03);
process.exit(fail ? 1 : 0);
