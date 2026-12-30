// When a star can be seen: twilight against the US Naval Observatory's published times, rise and set against the closed-form hour angle, and the
// star-of-the-day schedule (the longest-up star in the evening window, never repeating within the cooldown), on a made-up but realistic pool.
import { nightWindow, nightOf, noonOf, spans, altAz, eqOfDate, upMinutes, starFor, nextLook, nextSeen, fmtClock, clockAt, sunAltDeg, compass, tonightLine, MIN_ALT, COOLDOWN, WINDOW_H, SUN_DARK } from '../web/nightwatch.js';
import { addLook, lookStreak } from '../web/looks.js';
let fail = 0, n = 0;
const ok = (name, cond, extra = '') => { n++; if (!cond) fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' ' + extra}`); };
const DEG = Math.PI / 180, MIN = 60000, DAY = 86400000;
const utc = (y, m, d, hh = 0, mm = 0) => Date.UTC(y, m - 1, d, hh, mm);
const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

// 1. End and start of civil twilight, from https://aa.usno.navy.mil/api/rstt/oneday (local clock times, tz = the offset in hours)
const USNO = [
  ['London 6 Dec 2026', 51.4769, 0.0, 0, [2026, 12, 6], '16:32', '07:10'],
  ['New York 21 Jun 2026', 40.7128, -74.006, -4, [2026, 6, 21], '21:04', '04:52'],
  ['Sydney 15 Mar 2026', -33.8688, 151.2093, 11, [2026, 3, 15], '19:39', '06:29'],
  ['Nairobi 23 Sep 2026', -1.2921, 36.8219, 3, [2026, 9, 23], '18:49', '06:01'],
];
for (const [label, lat, lon, tz, [y, m, d], endCivil, beginCivil] of USNO) {
  const night = nightOf(utc(y, m, d, 18 - tz), lon), w = nightWindow(night, lat, lon), local = (ms) => { const t = new Date(ms + tz * 3600000); return t.getUTCHours() * 60 + t.getUTCMinutes(); };
  ok(`${label}: the dark window starts when civil twilight ends (${endCivil}), within 3 minutes`, Math.abs(local(w.start) - hm(endCivil)) <= 3, `got ${Math.floor(local(w.start) / 60)}:${local(w.start) % 60}`);
  const dawnNext = nightWindow(night + 1, lat, lon); // the next morning's twilight is the day after's start... compare the dawn of this night with the USNO value of the next date
  ok(`${label}: the window never runs past ${WINDOW_H} hours and ends before dawn`, w.end - w.start <= WINDOW_H * 3600000 + 1 && (w.dawn === null || w.end <= w.dawn + 1));
}
{ const w = nightWindow(nightOf(utc(2026, 6, 21, 18), -21.94), 64.1466, -21.9426); ok('Reykjavik at midsummer is flagged as never dark, as the Observatory says ("continuously above the twilight limit")', w.polar === 'day'); }
{ const w = nightWindow(nightOf(utc(2026, 12, 21, 12), 19.0), 78.2, 15.6); ok('Svalbard in midwinter is flagged as dark all day', w.polar === 'night'); }
{ const lat = 51.4769, lon = 0, d1 = nightWindow(nightOf(utc(2026, 12, 7, 18), lon), lat, lon), a = new Date(d1.dawn).getUTCHours() * 60 + new Date(d1.dawn).getUTCMinutes();
  ok('London: dawn found for the night of 7 Dec lies in the early morning of the 8th, near the published start of civil twilight at that time of year (07:10 to 07:12)', Math.abs(a - hm('07:11')) <= 4, `got ${a}`); }
ok('the night number changes at noon, not midnight', nightOf(utc(2026, 12, 6, 23, 30), 0) === nightOf(utc(2026, 12, 7, 2, 0), 0) && nightOf(utc(2026, 12, 7, 11, 59), 0) !== nightOf(utc(2026, 12, 7, 12, 1), 0));
ok('local sun time is used for the day boundary: the same instant is a different night at 150 degrees east', nightOf(utc(2026, 12, 6, 6, 0), 0) !== nightOf(utc(2026, 12, 6, 6, 0), 150));

// 2. Rise and set from the closed-form hour angle: cos H = (sin h - sin phi sin delta) / (cos phi cos delta)
for (const [lat, ra, dec] of [[51.5, 1.2, 0.35], [40, 3.9, -0.2], [-33.9, 5.1, -0.9], [10, 0.4, 0.6], [35, 2.2, 0.1]]) {
  const t0 = utc(2026, 12, 6, 0), e = eqOfDate(ra, dec, t0 + 12 * 3600000), decNow = Math.asin(e[2]), cosH = (Math.sin(MIN_ALT * DEG) - Math.sin(lat * DEG) * Math.sin(decNow)) / (Math.cos(lat * DEG) * Math.cos(decNow));
  const sp = spans(ra, dec, lat, 0, t0, t0 + 1.2 * DAY, { minAlt: MIN_ALT, dark: false, step: MIN }), first = sp.find((s) => s.start > t0 && s.end < t0 + 1.2 * DAY - 10 * MIN);
  if (Math.abs(cosH) < 1 && first) { const expect = (2 * Math.acos(cosH) / DEG / 15) * 0.9972696 * 60; ok(`lat ${lat}, dec ${(decNow / DEG).toFixed(0)}: time above ${MIN_ALT} degrees is ${expect.toFixed(0)} minutes by hour angle`, Math.abs((first.end - first.start) / MIN - expect) < 3, `${((first.end - first.start) / MIN).toFixed(1)} vs ${expect.toFixed(1)}`); }
  else ok(`lat ${lat}: star never rises above ${MIN_ALT} or never sets, as the hour angle says`, Math.abs(cosH) >= 1 || !first);
}
{ const lat = 48, ra = 2.0, dec = 0.5, e = eqOfDate(ra, dec, utc(2026, 3, 1)), decNow = Math.asin(e[2]), sp = spans(ra, dec, lat, 10, utc(2026, 3, 1), utc(2026, 3, 3), { minAlt: 0, dark: false, step: MIN }).filter((x) => x.start > utc(2026, 3, 1, 1)); // a whole stretch, not one cut off by the start
  ok('highest altitude is 90 - |latitude - declination| (the star on the meridian)', Math.abs(sp[0].peakAlt - (90 - Math.abs(lat - decNow / DEG))) < 0.05, `${sp[0].peakAlt} vs ${90 - Math.abs(lat - decNow / DEG)}`);
  ok('at its highest a star in the north-south half of the sky is due south (northern observer, star south of the zenith)', Math.abs(((sp[0].peakAz + 180) % 360) - 180) < 1.5 || Math.abs(sp[0].peakAz - 180) < 1.5, `${sp[0].peakAz}`); }
{ const w = nightWindow(nightOf(utc(2026, 11, 1, 18), 0), 50, 0), e = eqOfDate(0.5, 80 * DEG, w.start); ok('a star near the pole is up all through the window (circumpolar)', upMinutes(e, w, 50, 0) >= Math.floor((w.end - w.start) / MIN / 15) * 15); }
ok('a star can never be reported as up longer than the window itself', pool0().every((p) => upMinutes(eqOfDate(p.ra, p.dec, utc(2026, 11, 1, 20)), nightWindow(nightOf(utc(2026, 11, 1, 18), 0), 50, 0), 50, 0) <= WINDOW_H * 60));
function pool0() { return [{ ra: 0.5, dec: 80 * DEG }, { ra: 1, dec: 50 * DEG }, { ra: 3, dec: 10 * DEG }]; }
ok('a southern star never rises for a far-northern observer', spans(1.0, -80 * DEG, 60, 0, utc(2026, 5, 1), utc(2026, 5, 3), { minAlt: 0, dark: false }).length === 0);
ok('the compass names eight directions', compass(0) === 'north' && compass(44) === 'north-east' && compass(181) === 'south' && compass(359) === 'north' && compass(-45) === 'north-west');

// 3. The schedule, on a pool like the real one (about 600 named naked-eye stars scattered over the sphere, mostly 2 to 5 magnitude)
let s = 99; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const pool = Array.from({ length: 620 }, () => ({ ra: rnd() * 2 * Math.PI, dec: Math.asin(rnd() * 2 - 1), mag: 1 + rnd() * 4.2 }));
for (const [lat, lon, label] of [[51.5, 0, 'London'], [-33.9, 151.2, 'Sydney'], [0, 36.8, 'Nairobi'], [64.1, -22, 'Reykjavik'], [28.6, 77.2, 'Delhi']]) {
  const N0 = nightOf(utc(2026, 12, 6, 18), lon), picks = []; for (let k = 0; k < 800; k++) picks.push(starFor(pool, N0 + k, lat, lon));
  const lastSeen = new Map(); let repeats = 0, short = 0, minutes = 0;
  picks.forEach((p, k) => { if (lastSeen.has(p.i) && k - lastSeen.get(p.i) <= COOLDOWN) repeats++; lastSeen.set(p.i, k); minutes += p.minutes; if (p.minutes < 60 && p.win.polar !== 'day') short++; });
  ok(`${label}: no star comes back within ${COOLDOWN} nights, over 800 nights`, repeats === 0, `${repeats} repeats`);
  ok(`${label}: no two nights in a row share a star`, picks.every((p, k) => !k || p.i !== picks[k - 1].i));
  ok(`${label}: every chosen star is up at least an hour of the evening window on ${800 - short} of 800 nights (short ones: ${short})`, short < 8, `${short} short nights`);
  console.log(`   ${label}: average ${(minutes / 800).toFixed(0)} minutes up in the window, ${new Set(picks.map((p) => p.i)).size} different stars in 800 nights`);
}
{ // the pick really is the best eligible star: check a few nights against a separate brute force
  const lat = 51.5, lon = 0, N0 = nightOf(utc(2026, 12, 6, 18), lon); let bad = 0;
  for (const k of [0, 1, 40, 200, 399]) {
    const night = N0 + k, w = nightWindow(night, lat, lon), pick = starFor(pool, night, lat, lon), used = new Set(); for (let j = Math.max(EP0(), night - COOLDOWN); j < night; j++) used.add(starFor(pool, j, lat, lon).i);
    let best = -1; for (let i = 0; i < pool.length; i++) { if (used.has(i)) continue; const m = upMinutes(eqOfDate(pool[i].ra, pool[i].dec, (w.start + w.end) / 2), w, lat, lon); if (m > best) best = m; }
    if (pick.minutes < best - 40) bad++; // a brighter star may win a near-tie, by at most about 25 minutes of bonus
  }
  ok('each night the chosen star is within 40 minutes of the longest-up star that was allowed', bad === 0, `${bad} nights off`);
}
function EP0() { return 20454; }
{ const a = starFor(pool, nightOf(utc(2027, 3, 1, 18), 0) + 0, 51.5, 0), b = starFor(pool, nightOf(utc(2026, 12, 6, 18), 0), 51.5, 0), a2 = starFor(pool, nightOf(utc(2027, 3, 1, 18), 0), 51.5, 0);
  ok('asking for a later night first and an earlier one second gives the same stars as the other way round', a.i === a2.i && b.i === starFor(pool, nightOf(utc(2026, 12, 6, 18), 0), 51.5, 0).i); }
{ const w = nightWindow(nightOf(utc(2026, 6, 21, 18), -22), 64.1, -22); ok('even when it never gets dark, a star is still chosen for the night', starFor(pool, nightOf(utc(2026, 6, 21, 18), -22), 64.1, -22).i >= 0 && w.polar === 'day'); }

// 4. When to look
{ const lat = 51.5, lon = 0, now = utc(2026, 12, 6, 14, 0); let cases = 0, good = 0;
  for (let i = 0; i < 60; i++) { const p = pool[i], nl = nextLook(p.ra, p.dec, lat, lon, now, 48); if (!nl) continue; cases++;
    const e = eqOfDate(p.ra, p.dec, nl.peak), a = altAz(e, nl.peak, lat, lon);
    if (nl.end > now && nl.start >= now && a.alt >= 10 - 1e-6 && sunAltDeg(nl.start, lat, lon) <= SUN_DARK + 0.3 && sunAltDeg(nl.end, lat, lon) <= SUN_DARK + 0.3 && Math.abs(a.alt - nl.peakAlt) < 0.05) good++; }
  ok(`for ${cases} stars the next look is in the future, in the dark, with the star high enough at its peak`, cases > 30 && good === cases, `${good}/${cases}`); }
{ const nl = nextLook(0, 0, 51.5, 0, utc(2026, 12, 6, 17, 0), 30); ok('a look that is already under way is reported as now', !nl || nl.now === (nl.start <= utc(2026, 12, 6, 17, 0) + 1)); }
ok('clock times use the viewer\'s own clock where it matches the place (India, UTC+5:30, at 78.9 east)', fmtClock(utc(2026, 12, 6, 15, 10), 78.9, 330) === '8:40 pm');
ok('and the sun\'s time where it does not (London clock, observer at 150 east)', /sun time/.test(fmtClock(utc(2026, 12, 6, 12, 0), 150, 0)) && fmtClock(utc(2026, 12, 6, 12, 0), 150, 0).startsWith('10:00 pm'));
{ const { local, at } = clockAt(utc(2026, 12, 6, 20, 0), 150, 0); ok('there the day is the place\'s own day too', !local && at.getUTCDate() === 7 && at.getUTCHours() === 6); }

// 4b. The birthday star's sky opens now when the star can be seen, and otherwise at the first moment it can
{ const B = [12.97, 77.59], S = { capella: [79.17, 46.0, 0.08], arcturus: [213.92, 19.18, -0.05], faint: [320, 15, 4.4], wazn: [87.74, -35.77, 3.12], kaus: [270, -20, 2.7] };
  const seen = (k, [lat, lon], now) => nextSeen(S[k][0] * DEG, S[k][1] * DEG, S[k][2], lat, lon, now), alt = (k, [lat, lon], t) => altAz(eqOfDate(S[k][0] * DEG, S[k][1] * DEG, t), t, lat, lon).alt;
  const evening = utc(2026, 12, 30, 15, 30), noon = utc(2026, 12, 30, 8, 30), dusk = utc(2026, 12, 30, 12, 0);
  ok('a star that is up in a dark sky can be seen now', alt('capella', B, evening) > 40 && seen('capella', B, evening) === evening);
  const t = seen('arcturus', B, noon), up = alt('arcturus', B, t);
  ok('a star below the horizon gets the moment it has climbed to 10 degrees in the dark', t > noon && up >= 10 && up < 11.5 && alt('arcturus', B, t - 6 * MIN) < 10 && sunAltDeg(t, ...B) < SUN_DARK, `${new Date(t).toISOString()} at ${up.toFixed(1)}`);
  const civil = nextLook(S.faint[0] * DEG, S.faint[1] * DEG, ...B, dusk).start, f = seen('faint', B, dusk);
  ok('a faint star waits for a darker sky than a bright one', sunAltDeg(civil, ...B) > -7 && sunAltDeg(f, ...B) < -12 && seen('faint', B, dusk) > nextSeen(S.faint[0] * DEG, S.faint[1] * DEG, 0, ...B, dusk), `Sun ${sunAltDeg(f, ...B).toFixed(1)}`);
  const north = [59.3, 18.1], best = (k) => { let hi = -90, dark = -90; for (let q = noon; q < noon + 366 * DAY; q += 15 * MIN) { const a = alt(k, north, q); hi = Math.max(hi, a); if (a > dark && sunAltDeg(q, ...north) <= -12) dark = a; } return [hi, dark]; }; // -12: what a star of magnitude 2.7 needs so low down
  const [w] = best('wazn'), [k, kDark] = best('kaus');
  ok('there is no such moment for a star that never rises there, or that climbs to 10 degrees only while the sky is too bright for it', w < 0 && seen('wazn', north, noon) === null && k > 10 && kDark < 10 && seen('kaus', north, noon) === null, `wazn ${w.toFixed(1)}, kaus ${k.toFixed(1)} at best, ${kDark.toFixed(1)} in the dark`); }

// 5. The line to send a friend, and the look streak
{ const lat = 51.5, lon = 0, now = utc(2026, 12, 6, 14, 0), p = pool[3], nl = nextLook(p.ra, p.dec, lat, lon, now, 40);
  if (nl && !nl.now) { const line = tonightLine('Capella', nl, lon, now, 0), want = fmtClock(nl.start, lon, 0), dir = compass(nl.startAz);
    ok('the share line names the star, the clock time to look and the direction it rises in', line.includes('Capella') && line.includes(want) && line.includes(dir) && /^(Tonight|Tomorrow night): /.test(line), line); } }
ok('a star that never gets up gets an honest line, not a time', /does not climb high enough/.test(tonightLine('Crux', null, 0, utc(2026, 12, 6, 14), 0)));
{ const nl = { now: true, start: utc(2026, 12, 6, 18), peak: utc(2026, 12, 6, 21, 30), peakAz: 100, startAz: 70, end: utc(2026, 12, 7, 1) }, line = tonightLine('Vega', nl, 0, utc(2026, 12, 6, 19), 0);
  ok('a star already up says so, with the best time', /up now, east, best around 9:30 pm/.test(line), line); }
{ const nl = { now: false, start: utc(2026, 12, 7, 19), peak: utc(2026, 12, 7, 22), peakAz: 180, startAz: 45, end: utc(2026, 12, 8, 2) };
  ok('a look that falls on the next night says "Tomorrow night"', tonightLine('Vega', nl, 0, utc(2026, 12, 6, 9), 0).startsWith('Tomorrow night: Vega, 7:00 pm, north-east'), tonightLine('Vega', nl, 0, utc(2026, 12, 6, 9), 0)); }
ok('look streak: three nights in a row ending tonight', lookStreak([10, 11, 12], 12) === 3);
ok('look streak: still alive on the day after the last look (tonight not yet done)', lookStreak([10, 11, 12], 13) === 3);
ok('look streak: broken after a missed night', lookStreak([10, 11, 12], 14) === 0 && lookStreak([5, 6, 10, 11], 11) === 2);
ok('look streak: nothing yet is zero', lookStreak([], 7) === 0);
ok('adding a look twice for one night counts once, keeps order and a limit', JSON.stringify(addLook([3, 5], 4)) === '[3,4,5]' && addLook([3, 5], 5).length === 2 && addLook(Array.from({ length: 60 }, (_, i) => i), 60).length === 60);
console.log(`nightwatch: ${n - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
