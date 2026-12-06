// The message-to-a-star film: timing, the light-year counter, text wrapping and where the envelope flies to.
import { TIMES, ease, lyToGo, fmtLy, schedule, phaseAt, printSeconds, wrapLines, moveProgress, stillToGo, warpAt, dustPhase } from '../web/flight.js';
let fail = 0, n = 0;
const ok = (name, cond, extra = '') => { n++; if (!cond) fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' ' + extra}`); };

ok('easing starts at 0, ends at 1 and never goes backwards', ease(0) === 0 && ease(1) === 1 && Array.from({ length: 100 }, (_, k) => ease((k + 1) / 100) >= ease(k / 100)).every(Boolean));
ok('the counter starts at the distance of the star and ends at exactly 0', lyToGo(4.24, 0) === 4.24 && lyToGo(4.24, 1) === 0 && lyToGo(433, 0) === 433);
ok('the counter stays between 0 and the distance outside the trip', lyToGo(10, -3) === 10 && lyToGo(10, 7) === 0);
ok('the counter falls steadily through the trip', Array.from({ length: 60 }, (_, k) => lyToGo(25, (k + 1) / 60) <= lyToGo(25, k / 60)).every(Boolean));
ok('the counter and the distance covered always add up to the distance', [0, 0.2, 0.5, 0.83, 1].every((p) => Math.abs(lyToGo(40, p) + 40 * ease(p) - 40) < 1e-9));
ok('the counter is read as a number to one decimal below 100 and whole above', fmtLy(4.2437) === '4.2' && fmtLy(0) === '0.0' && fmtLy(99.94) === '99.9' && fmtLy(433.4) === '433' && fmtLy(1234.5) === '1,235');
const s = schedule(30);
ok('phases come in order and add up', s.fold < s.launch && s.launch < s.travel && s.travel < s.arrive && s.arrive < s.print && s.print < s.done && Math.abs(s.travel - s.launch - TIMES.launch) < 1e-9 && Math.abs(s.arrive - s.travel - TIMES.travel) < 1e-9);
ok('a longer message prints for longer, within the limits', printSeconds(5) === TIMES.printMin && printSeconds(140) === TIMES.printMax && printSeconds(40) > printSeconds(25));
ok('the whole film lasts between 8 and 11 seconds', schedule(1).done > 8 && schedule(140).done < 11, `(${schedule(1).done}, ${schedule(140).done})`);
ok('the phase names follow the clock', ['fold', 'launch', 'travel', 'arrive', 'print', 'done'].every((p) => phaseAt(s[p] + 1e-6, 30) === p) && phaseAt(-1, 30) === 'fold' && phaseAt(1e6, 30) === 'done');
const meas = (str) => str.length * 10;
ok('wrapping keeps every line within the width', wrapLines(meas, 'Hello from Earth, with love and a very long wish for you', 150).every((l) => meas(l) <= 150));
ok('wrapping loses nothing', wrapLines(meas, 'Hello from Earth, with love', 100).join(' ') === 'Hello from Earth, with love');
ok('a word wider than a line is split instead of overflowing', wrapLines(meas, 'Supercalifragilistic ok', 80).every((l) => meas(l) <= 80) && wrapLines(meas, 'Supercalifragilistic ok', 80).join('').replace(/ /g, '') === 'Supercalifragilisticok');
ok('wrapping an empty message gives no lines', wrapLines(meas, '   ', 100).length === 0);
const sc = schedule(30), P = (x) => moveProgress(x, sc);
ok('the movement starts after launch and ends exactly at arrival, so picture and counter finish together', P(sc.launch) === 0 && P(sc.arrive) === 1 && P(sc.arrive + 5) === 1 && P(sc.launch + 0.2) === 0 && P((sc.launch + sc.arrive) / 2) > 0.3);
ok('the share of the starting distance still to go on screen falls from 1 to 0 and never rises', stillToGo(0) === 1 && stillToGo(1) === 0 && Array.from({ length: 80 }, (_, k) => stillToGo((k + 1) / 80) <= stillToGo(k / 80)).every(Boolean));
ok('the star swells early: half the trip leaves much less than half of the distance', stillToGo(0.5) < 0.25);
ok('the streaking is 0 at launch and at arrival and strongest in between', warpAt(sc.launch, sc) < 1e-9 && warpAt(sc.arrive, sc) < 1e-9 && warpAt((sc.launch + sc.arrive) / 2, sc) > 0.99);
ok('the dust never moves faster than the stated peak speed (so it cannot flicker), and ends where the integral says', (() => { let worst = 0; for (let x = sc.launch; x < sc.arrive; x += 0.01) worst = Math.max(worst, (dustPhase(x + 0.01, sc, 95) - dustPhase(x, sc, 95)) / 0.01); return worst <= 95.5 && worst > 90; })() && Math.abs(dustPhase(sc.arrive, sc, 95) - 95 * (sc.arrive - sc.launch) / 2) < 1e-6);
console.log(`flight: ${n - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
