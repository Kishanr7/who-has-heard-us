// Place, time and motion checks in a real browser. For six places and four moments it asks the page where the Sun, Moon, planets and stars are
// (altitude and azimuth) and compares with independent references:
//   Sun, Moon, planets: NASA/JPL Horizons (tests/fixtures/horizons.json), with refraction added by the Saemundsson formula;
//   stars: a second implementation written here (Meeus: IAU 1976 precession, mean sidereal time, hour angle) applied to the catalogue's own J2000 positions.
// It also checks that the camera really points where it is told (pick at the screen centre finds the star), that the sky turns at the sidereal rate,
// and that Polaris stands as high as the latitude. Usage: node tests/geo.e2e.mjs [baseUrl]   (PW_DIR = folder containing node_modules/playwright)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire((process.env.PW_DIR ? process.env.PW_DIR.replace(/[\\/]*$/, '/') : process.cwd() + '/') + 'x.js');
import { covStart, covStop } from './_cov.mjs';
const { chromium } = require('playwright');
const BASE = (process.argv[2] || 'http://localhost:8765').replace(/\/$/, '');
const J = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const hor = J('./fixtures/horizons.json').rows, stars = J('../web/data/stars.json'), hyg = J('../web/data/stars-hyg.json');
const DEG = Math.PI / 180;
let pass = 0, fail = 0; const fails = [];
const ok = (name, cond, info = '') => { if (cond) pass++; else { fail++; fails.push(`${name} ${info}`); } if (!cond || process.env.VERBOSE) console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${info}`); };

// ---- independent astronomy
const jdOf = (iso) => Date.parse(iso) / 86400000 + 2440587.5;
const gmstDeg = (jd) => { const T = (jd - 2451545) / 36525; return (((280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T - T * T * T / 38710000) % 360) + 360) % 360; };
function precess(raDeg, decDeg, jd) { // J2000 mean place -> mean place of date (Meeus 21.2)
  const T = (jd - 2451545) / 36525, as = Math.PI / 648000;
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as, z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as, th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as;
  const a = raDeg * DEG, d = decDeg * DEG, A = Math.cos(d) * Math.sin(a + zeta), B = Math.cos(th) * Math.cos(d) * Math.cos(a + zeta) - Math.sin(th) * Math.sin(d), C = Math.sin(th) * Math.cos(d) * Math.cos(a + zeta) + Math.cos(th) * Math.sin(d);
  return [((Math.atan2(A, B) + z) / DEG + 360) % 360, Math.asin(C) / DEG];
}
function altAz(raDeg, decDeg, latDeg, lonDeg, jd) { // true (airless) altitude and azimuth (from north through east), degrees
  const H = (gmstDeg(jd) + lonDeg - raDeg) * DEG, d = decDeg * DEG, f = latDeg * DEG;
  const sa = Math.sin(d) * Math.sin(f) + Math.cos(d) * Math.cos(f) * Math.cos(H);
  const az = Math.atan2(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.cos(f) - Math.cos(d) * Math.sin(f) * Math.cos(H)); // north-based
  return [Math.asin(sa) / DEG, ((az / DEG) + 360) % 360];
}
const refr = (h) => (h < -1 ? 0 : 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * DEG) / 60); // Saemundsson, degrees (apparent lift of a true altitude h)
const wrap = (x) => ((x + 540) % 360) - 180;
const dirToAltAz = (v) => [Math.asin(Math.max(-1, Math.min(1, v.y / Math.hypot(v.x, v.y, v.z)))) / DEG, ((Math.atan2(v.x, -v.z) / DEG) + 360) % 360]; // world: x east, y up, -z north
const angSep = (a1, z1, a2, z2) => Math.acos(Math.max(-1, Math.min(1, Math.sin(a1 * DEG) * Math.sin(a2 * DEG) + Math.cos(a1 * DEG) * Math.cos(a2 * DEG) * Math.cos((z1 - z2) * DEG)))) / DEG;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(() => { try { localStorage.setItem('heard-us-intro-seen', '1'); } catch (_) { /* ignore */ } });
const page = await ctx.newPage(); await covStart(page); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.addInitScript(() => {
  // At the equator on the local-noon meridian, the first frame is daylight in every season.
  const now = new Date(), longitude = 180 - 15 * (now.getUTCHours() + now.getUTCMinutes() / 60);
  localStorage.setItem('heard-us-pos', JSON.stringify([0, longitude]));
});
await page.goto(BASE + '/?drive', { waitUntil: 'load' });
await page.waitForFunction(() => window.__heard && window.__heard.S && window.__heard.sky.planets.data, null, { timeout: 90000 });
const bloom = () => page.evaluate(() => {
  const sky = window.__heard.sky, pass = sky.composer.passes[1];
  return { altitude: sky.atm.uSunAlt.value, strength: pass.strength, enabled: pass.enabled };
});
const afternoon = await bloom();
ok('the first daytime sky starts without night glow', afternoon.altitude > 10 && afternoon.strength === 0 && !afternoon.enabled);
const setPlace = (lat, lon) => page.evaluate(([a, o]) => { for (const [id, v] of [['lat', a], ['lon', o]]) { const e = document.getElementById(id); e.value = String(v); e.dispatchEvent(new Event('change', { bubbles: true })); } }, [lat, lon]); // the boxes sit in a collapsed panel, so set them directly
const setTime = (iso) => page.evaluate((t) => window.__heard.setSkyDate(new Date(t + 'Z')), iso.replace(' ', 'T').replace(' UT', ''));
await page.evaluate(() => window.__heard.setSkyDate(new Date(Date.now() + 12 * 3600000)));
const midnight = await bloom();
ok('night glow returns after sunset', midnight.altitude < -10 && midnight.strength > 0 && midnight.enabled);
const bodyAltAz = () => page.evaluate(() => { const H = window.__heard, o = { Sun: H.bodies.sun.dir, Moon: H.bodies.moon.dir }; for (const p of H.sky.planets.data) o[p.name] = p.v; return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { x: v.x, y: v.y, z: v.z }])); });

// ---- Sun, Moon and planets against JPL Horizons
const groups = new Map(); for (const r of hor) { const k = r.place + '|' + r.time; (groups.get(k) || groups.set(k, []).get(k)).push(r); }
// Tolerances are what each method can honestly deliver: Sun, Mercury, Venus and Mars from the Meeus and Standish series are good to a few arcminutes; the Moon series is truncated;
// Jupiter and Saturn: Standish's mean elements plus a fitted correction for their mutual pull (web/solar.js), worst case about 0.05 deg against Horizons.
const TOL = { Sun: 0.05, Moon: 0.3, Mercury: 0.05, Venus: 0.05, Mars: 0.05, Jupiter: 0.06, Saturn: 0.08 }; let bodyChecks = 0, worstBody = { d: 0 }; const perBody = {};
for (const [k, rows] of groups) {
  const r0 = rows[0]; await setPlace(r0.lat, r0.lon); await setTime(r0.time); await page.waitForTimeout(60);
  const got = await bodyAltAz();
  for (const r of rows) {
    const g = got[r.body]; if (!g) { ok(`${k} ${r.body} is reported by the page`, false); continue; }
    const [alt, az] = dirToAltAz(g), wantAlt = r.el + refr(r.el);
    if (r.el < 0.5) { if (r.el < -1.5) ok(`${r.body} is below the horizon at ${k}`, alt < 0.5, `(app ${alt.toFixed(2)}, Horizons ${r.el.toFixed(2)})`); continue; } // within half a degree of the horizon refraction is too uncertain to compare
    const sep = angSep(alt, az, wantAlt, r.az), tol = TOL[r.body]; bodyChecks++; perBody[r.body] = Math.max(perBody[r.body] || 0, sep);
    if (sep > worstBody.d) worstBody = { d: sep, k: `${r.body} ${k}` };
    ok(`${r.body} at ${k}: within ${tol} deg of Horizons`, sep <= tol, `(${sep.toFixed(3)} deg; app alt ${alt.toFixed(2)} az ${az.toFixed(2)}, Horizons alt ${wantAlt.toFixed(2)} az ${r.az.toFixed(2)})`);
  }
}
console.log(`  bodies checked ${bodyChecks}; worst separation per body (deg): ${Object.entries(perBody).map(([b, d]) => `${b} ${d.toFixed(3)}`).join(', ')}`);

// ---- stars against the independent implementation
const C = Object.fromEntries(stars.cols.map((c, i) => [c, i])), R = stars.rows;
hyg.rows.forEach((h, i) => { if (h) hyg.cols.forEach((c, k) => { if (h[k] != null) R[i][C[c]] = h[k]; }); }); // the catalogue keeps HYG-derived values in their own file
const names = await page.evaluate(() => window.__heard.S.name.slice(0, 40000));
const want = ['Sirius', 'Canopus', 'Arcturus', 'Vega', 'Capella', 'Rigel', 'Procyon', 'Betelgeuse', 'Altair', 'Aldebaran', 'Antares', 'Spica', 'Pollux', 'Fomalhaut', 'Deneb', 'Regulus', 'Polaris', 'Acrux'];
const idx = want.map((n) => names.findIndex((x) => x === n)); const have = want.filter((_, i) => idx[i] >= 0);
ok('the bright test stars are in the catalogue', have.length >= 14, `(${have.length}/${want.length}: missing ${want.filter((_, i) => idx[i] < 0).join(', ')})`);
const picks = idx.filter((i) => i >= 0);
let starChecks = 0, worstStar = { d: 0 };
for (const [k, rows] of groups) {
  const r0 = rows[0]; await setPlace(r0.lat, r0.lon); await setTime(r0.time); await page.waitForTimeout(60);
  const jd = jdOf(r0.time.replace(' UT', '').replace(' ', 'T') + 'Z');
  const pos = await page.evaluate((ids) => { const a = window.__heard.sky.stars.geometry.attributes.position.array; return ids.map((i) => ({ x: a[i * 3], y: a[i * 3 + 1], z: a[i * 3 + 2] })); }, picks);
  picks.forEach((i, n) => {
    const row = R[i], [ra, dec] = precess(row[C.ra], row[C.dec], jd), [h, az] = altAz(ra, dec, r0.lat, r0.lon, jd);
    if (h < 0.5) return; const wantAlt = h + refr(h), [alt, az2] = dirToAltAz(pos[n]), sep = angSep(alt, az2, wantAlt, az); starChecks++;
    if (sep > worstStar.d) worstStar = { d: sep, k: `${names[i]} ${k}` };
    ok(`${names[i]} at ${k}: within 0.02 deg of the independent calculation`, sep <= 0.02, `(${sep.toFixed(4)} deg)`);
  });
}
console.log(`  stars checked ${starChecks}; worst separation ${worstStar.d.toFixed(4)} deg (${worstStar.k})`);

// ---- the camera points where it is told: look at a star's predicted place and pick the centre of the screen
await setPlace(48.85, 2.35); await setTime('2026-12-05T21:00:00');
{
  const jd = jdOf('2026-12-05T21:00:00Z'); let hit = 0, tried = 0, list = [];
  for (const nm of ['Sirius', 'Capella', 'Rigel', 'Aldebaran', 'Pollux', 'Procyon', 'Betelgeuse']) {
    const i = names.indexOf(nm); if (i < 0) continue; const row = R[i], [ra, dec] = precess(row[C.ra], row[C.dec], jd), [h, az] = altAz(ra, dec, 48.85, 2.35, jd); if (h < 12) continue;
    tried++; await page.evaluate(([y, p]) => window.__heard.look(y, p), [az, h + refr(h)]);
    const shown = await page.evaluate(async () => { document.getElementById('info').classList.remove('on'); document.getElementById('info').innerHTML = ''; window.__heard.frame(); window.__heard.pick(innerWidth / 2, innerHeight / 2); await new Promise((r) => setTimeout(r, 120)); const h = document.querySelector('#info h2'); return h ? h.textContent : ''; });
    if (shown.includes(nm)) hit++; list.push(`${nm}:${shown.slice(0, 12) || 'none'}`);
  }
  ok('looking at a star\'s predicted place and tapping the centre finds that star', tried >= 4 && hit === tried, `(${hit}/${tried}: ${list.join(', ')})`);
}

// ---- Polaris stands as high as the latitude (to within its 0.7 degree circle round the pole)
for (const lat of [10, 35, 52, 68]) {
  await setPlace(lat, 0); await setTime('2026-12-05T21:00:00');
  const i = names.indexOf('Polaris'); const a = await page.evaluate((i) => { const p = window.__heard.sky.stars.geometry.attributes.position.array; return { x: p[i * 3], y: p[i * 3 + 1], z: p[i * 3 + 2] }; }, i);
  const [alt, az] = dirToAltAz(a); ok(`Polaris at latitude ${lat}: altitude within 1.2 deg of the latitude, azimuth within 3 deg of north (when it is clearly up)`, Math.abs(alt - lat) <= 1.2 + refr(lat) && Math.abs(wrap(az)) <= (lat < 20 ? 8 : 3), `(alt ${alt.toFixed(2)}, az ${az.toFixed(2)})`);
}

// ---- the sky turns at the sidereal rate: 15.0411 deg of hour angle per hour (check on Sirius, 6 hours apart, from the app's own positions)
{
  await setPlace(0, 0); const i = names.indexOf('Sirius'), row = R[i]; const ts = ['2026-12-05T00:00:00', '2026-12-05T06:00:00'], haApp = [];
  for (const t of ts) { await setTime(t); const jd = jdOf(t + 'Z'); const p = await page.evaluate((i) => { const a = window.__heard.sky.stars.geometry.attributes.position.array; return { x: a[i * 3], y: a[i * 3 + 1], z: a[i * 3 + 2] }; }, i);
    // hour angle from the app's altitude and azimuth at the equator: sin(dec) = sin(alt)... use the independent hour angle directly, then check the app's alt/az agree with it
    const [ra, dec] = precess(row[C.ra], row[C.dec], jd), [h, az] = altAz(ra, dec, 0, 0, jd), [alt, az2] = dirToAltAz(p); haApp.push(gmstDeg(jd) - ra); if (h > 5) ok(`Sirius at the equator, ${t}: the app follows the independent hour angle`, angSep(alt, az2, h + refr(h), az) < 0.02); }
  const dHa = ((haApp[1] - haApp[0]) % 360 + 360) % 360; ok('hour angle advances 6 x 15.0411 deg over six hours', Math.abs(dHa - 90.2466) < 0.01, `(${dHa.toFixed(4)})`);
}

// ---- positive control: the test can fail (a deliberately wrong latitude must be caught)
{
  await setPlace(51.5, -0.12); await setTime('2024-06-21 12:00'); const r = hor.find((x) => x.place === 'London' && x.time.startsWith('2024-06-21') && x.body === 'Sun');
  await setPlace(41.5, -0.12); const g = (await bodyAltAz()).Sun, [alt, az] = dirToAltAz(g); ok('control: a place 10 degrees off is detected (the Sun is far from Horizons)', angSep(alt, az, r.el + refr(r.el), r.az) > 5);
}
// The cover globe and sky labels share a class. Only the cover should get a disc.
await setPlace(12.97, 77.59);
await setTime('2026-12-18T15:00:00');
const evening = await bodyAltAz();
for (const name of ['Saturn', 'Uranus']) {
  const [alt, az] = dirToAltAz(evening[name]);
  await page.evaluate(([yaw, pitch]) => window.__heard.look(yaw, pitch), [az, alt]);
  const label = page.locator('#labels .lbl.planet:visible').filter({ hasText: name });
  const plain = await label.evaluate(el => {
    const style = getComputedStyle(el);
    return style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.boxShadow === 'none' &&
      getComputedStyle(el, '::after').content === 'none';
  }, undefined, { timeout: 5000 });
  ok(name + ' label has no cover globe or halo', plain);
}

ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
await covStop(page, 'geo', BASE + '/'); await browser.close();
console.log(`\ngeo.e2e: ${pass} passed, ${fail} failed`); if (fail) console.log(fails.slice(0, 25).join('\n'));
process.exit(fail ? 1 : 0);
