// When a star can really be seen from a place: the dark evening window of a given night, the stretches of it in which a star stands high enough, and a
// "star of the day" schedule that picks, night after night, the star that is up longest in that window without repeating within the cooldown.
// Pure functions (no DOM), unit-tested in tests/nightwatch.test.mjs against closed-form rise/set times and published twilight times.
import { precessionMatrix, applyMat, unitVec, julianDate, airmass, EXT_V } from './astro.js';
import { sunPosition } from './solar.js';

const DEG = Math.PI / 180, HOUR = 3600000, DAY = 86400000;
export const MIN_ALT = 15;      // degrees: a star lower than this is lost in haze, trees and rooftops, so it does not count as "visible"
export const LOOK_ALT = 10;     // degrees: for "when can I see this one", a little lower is still worth a look
export const SUN_DARK = -6;     // degrees: the Sun this far below the horizon (the end of civil twilight) is dark enough for the bright stars
export const WINDOW_H = 7;      // the evening window is at most this many hours long: most people look in the evening and the early night, not at 4 am
export const EPOCH = 20454;     // night number of 1 Jan 2026: the schedule starts here, so a given night always gets the same star
export const COOLDOWN = 180;    // a star does not come round again within this many nights (a year would force poor stars: the good ones for the season would all be used up)

const lstRad = (ms, lonDeg) => { const jd = ms / DAY + 2440587.5, g = 280.46061837 + 360.98564736629 * (jd - 2451545.0); return ((((g + lonDeg) % 360) + 360) % 360) * DEG; };
export function sunAltDeg(ms, lat, lon) {
  const s = sunPosition(ms / DAY + 2440587.5), H = lstRad(ms, lon) - s.ra, p = lat * DEG;
  return Math.asin(Math.sin(p) * Math.sin(s.dec) + Math.cos(p) * Math.cos(s.dec) * Math.cos(H)) / DEG;
}
export const eqOfDate = (ra, dec, ms) => applyMat(precessionMatrix(julianDate(new Date(ms))), unitVec(ra, dec)); // the star's direction at that date (precession matters at the 0.3 degree level)
export function altAz(e, ms, lat, lon) { // geometric altitude and azimuth (from north through east) of a direction given in equatorial coordinates of the date
  const L = lstRad(ms, lon), sL = Math.sin(L), cL = Math.cos(L), p = lat * DEG, sp = Math.sin(p), cp = Math.cos(p), hx = cL * e[0] + sL * e[1];
  const up = sp * e[2] + cp * hx, north = cp * e[2] - sp * hx, east = -sL * e[0] + cL * e[1];
  return { alt: Math.asin(Math.max(-1, Math.min(1, up))) / DEG, az: (Math.atan2(east, north) / DEG + 360) % 360 };
}
// Night number: the evening belongs to the date it starts on, and the number changes at local (sun-time) noon, so one night is one number.
export const nightOf = (ms, lon) => Math.floor((ms + (lon / 15) * HOUR - 12 * HOUR) / DAY);
export const noonOf = (night, lon) => night * DAY + 12 * HOUR - (lon / 15) * HOUR;
export function nightWindow(night, lat, lon) { // { start, end, polar, dawn } in ms: from the Sun at -6 degrees in the evening, to the earlier of dawn and WINDOW_H hours later
  const t0 = noonOf(night, lon), step = 10 * 60000; let dusk = null, dawn = null, prev = sunAltDeg(t0, lat, lon), below = prev < SUN_DARK;
  for (let k = 1; k <= 144; k++) {
    const t = t0 + k * step, a = sunAltDeg(t, lat, lon);
    if (dusk === null && prev >= SUN_DARK && a < SUN_DARK) dusk = t - step + step * (SUN_DARK - prev) / (a - prev); // the crossing time, found linearly inside the step
    if (dusk !== null && dawn === null && prev < SUN_DARK && a >= SUN_DARK) dawn = t - step + step * (SUN_DARK - prev) / (a - prev);
    prev = a;
  }
  if (dusk === null) { // never dark enough (midsummer far north) or dark all the time (polar night)
    if (below) return { start: t0 + 4 * HOUR, end: t0 + 4 * HOUR + WINDOW_H * HOUR, polar: 'night', dawn: null };
    return { start: t0 + 9 * HOUR, end: t0 + 9 * HOUR + 6 * HOUR, polar: 'day', dawn: null }; // around local midnight, with the sky still bright: the best that can be done
  }
  const cap = dusk + WINDOW_H * HOUR, end = dawn === null ? cap : Math.min(dawn, cap);
  return { start: dusk, end, polar: null, dawn };
}
// Stretches of [from, to] in which the direction is at least minAlt high (and, if dark, the Sun is below SUN_DARK). Each: { start, end, peak, peakAlt, peakAz, startAz, endAz }.
export function spans(ra, dec, lat, lon, from, to, { minAlt = LOOK_ALT, dark = true, step = 3 * 60000 } = {}) {
  const e = eqOfDate(ra, dec, (from + to) / 2), out = []; let cur = null;
  for (let t = from; t <= to + 1; t += step) {
    const a = altAz(e, t, lat, lon), ok = a.alt >= minAlt && (!dark || sunAltDeg(t, lat, lon) <= SUN_DARK);
    if (ok) { if (!cur) cur = { start: t, end: t, peak: t, peakAlt: a.alt, peakAz: a.az, startAz: a.az, endAz: a.az }; cur.end = t; cur.endAz = a.az; if (a.alt > cur.peakAlt) { cur.peak = t; cur.peakAlt = a.alt; cur.peakAz = a.az; } }
    else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur); return out;
}
export function nextLook(ra, dec, lat, lon, now, hours = 36) { // the first stretch that has not ended yet, with whether it is under way now
  const s = spans(ra, dec, lat, lon, now, now + hours * HOUR)[0]; if (!s) return null; return { ...s, now: s.start <= now + 1 };
}
// faintest star magnitude you can see with the Sun at this height (rough textbook values: 6.5 in full dark, about 1 at -6 deg, none by the Sun's rising)
const LIM_KEYS = [[-18, 6.5], [-15, 5.8], [-12, 4.3], [-9, 2.6], [-6, 0.8], [-3, -1.2], [0, -3]];
export function limitingMag(alt) {
  if (alt <= -18) return 6.5; if (alt >= 0) return -3;
  let k = 1; while (alt > LIM_KEYS[k][0]) k++;
  const f = (alt - LIM_KEYS[k - 1][0]) / (LIM_KEYS[k][0] - LIM_KEYS[k - 1][0]); return LIM_KEYS[k - 1][1] + (LIM_KEYS[k][1] - LIM_KEYS[k - 1][1]) * f;
}
// The first moment from now, within a year, when the sky really shows a star of this magnitude: LOOK_ALT up or more, with the Sun low enough for its brightness.
// (nextLook stops at the end of civil twilight, which still drowns all but the brightest.) Null: from this place it never gets that high while the sky is dark enough.
// shortcut: right for stars down to about magnitude 4.9 (birthday stars stop at 4.5). A fainter one can get null although it climbs high in the dark; let it wait for less air first.
export function nextSeen(ra, dec, mag, lat, lon, now) {
  const e = eqOfDate(ra, dec, now), step = 5 * 60000;
  for (let t = now; t < now + 366 * DAY; t = (Math.floor(t / step) + 1) * step) {
    const { alt } = altAz(e, t, lat, lon); if (alt < LOOK_ALT) continue;
    const sun = sunAltDeg(t, lat, lon); if (sun <= SUN_DARK && limitingMag(sun) >= mag + EXT_V * airmass(alt) + 0.5) return t;
  }
  return null;
}
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compass = (az) => COMPASS[Math.round((((az % 360) + 360) % 360) / 45) % 8];
// The clock for a place: the viewer's own when it plausibly belongs there, otherwise the sun's time. Read the time and the day from the UTC fields of `at`.
export function clockAt(ms, lon, tzOffsetMin) {
  const off = tzOffsetMin == null ? -new Date(ms).getTimezoneOffset() : tzOffsetMin, local = Math.abs(lon - (off / 60) * 15) <= 25;
  return { local, at: new Date(ms + (local ? off : (lon / 15) * 60) * 60000) };
}
export function fmtClock(ms, lon, tzOffsetMin) {
  const { local, at } = clockAt(ms, lon, tzOffsetMin);
  let h = at.getUTCHours(), m = at.getUTCMinutes(); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}${local ? '' : ' (sun time)'}`;
}
// Dark-sky minutes a star spends above MIN_ALT within a window, by sampling every 15 minutes.
export function upMinutes(e, win, lat, lon) { let n = 0; for (let t = win.start; t <= win.end; t += 15 * 60000) if (altAz(e, t, lat, lon).alt >= MIN_ALT) n++; return Math.min(n * 15, Math.round((win.end - win.start) / 60000)); } // (the samples include both ends, so a star up the whole time must not read longer than the window)

// The schedule. pool: [{ ra, dec, mag }]. Each night picks the star with the most minutes up in the window (a brighter star counts for a few minutes more, so the
// well-known ones win near-ties), skipping any star used in the last `cooldown` nights. History is replayed from EPOCH, so a night's star never depends on when you ask.
const caches = new Map();
export function starFor(pool, night, lat, lon, cooldown = COOLDOWN) {
  const key = `${pool.length}|${lat.toFixed(1)}|${lon.toFixed(1)}|${cooldown}`; let c = caches.get(key);
  if (!c) { c = { picks: [], first: Math.min(EPOCH, night) }; caches.set(key, c); }
  if (night < c.first) { c.picks = []; c.first = night; }
  const cd = Math.min(cooldown, Math.max(0, pool.length - 40)), last = new Map(); // star -> the night it was last picked
  if (night - c.first > 4000) { c.first = night - 4000; c.picks = []; } // far in the future: replay only the last ten years or so
  for (let n = c.first + c.picks.length; n <= night; n++) {
    const win = nightWindow(n, lat, lon), mid = (win.start + win.end) / 2, P = precessionMatrix(julianDate(new Date(mid)));
    for (let k = Math.max(c.first, n - cd); k < n; k++) { const p = c.picks[k - c.first]; if (p) last.set(p.i, k); }
    let best = null;
    for (let i = 0; i < pool.length; i++) {
      const l = last.get(i); if (l !== undefined && n - l <= cd) continue;
      const e = applyMat(P, unitVec(pool[i].ra, pool[i].dec)), m = upMinutes(e, win, lat, lon), score = m + (6.5 - pool[i].mag) * 5 + ((Math.imul(n + 7, 2654435761) ^ Math.imul(i + 1, 40503)) >>> 0) / 4294967296; // the last term is only a tie-break
      if (!best || score > best.score) best = { i, m, score };
    }
    c.picks.push({ i: best.i, minutes: best.m, win });
  }
  return c.picks[night - c.first];
}

// One line to send to a friend: when and where to look for the star. nl is nextLook(...) (or null), now the current time in ms.
export function tonightLine(name, nl, lon, now, tzOffsetMin) {
  if (!nl) return `${name} does not climb high enough after dark here for the next day and a half.`;
  const same = nightOf(nl.start, lon) === nightOf(now, lon), when = same ? 'Tonight' : 'Tomorrow night';
  if (nl.now) return `${when}: ${name}, up now, ${compass(nl.peakAz)}, best around ${fmtClock(nl.peak, lon, tzOffsetMin)}.`;
  return `${when}: ${name}, ${fmtClock(nl.start, lon, tzOffsetMin)}, ${compass(nl.startAz)}.`;
}
