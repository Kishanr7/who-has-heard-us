// A message to a star, as a short film (drawn by flight3d.js): the note is folded into an envelope, the envelope leaves Earth and flies the whole way
// to the star while a counter falls in light-years, and on arrival the envelope opens and the words are written on the star's surface.
// Nothing is transmitted; the closing line says so. This file holds the timing and the arithmetic, which are unit-tested (tests/flight.test.mjs).

export const TIMES = { fold: 1.5, launch: 1.2, travel: 4.0, arrive: 1.3, printMin: 1.2, printMax: 2.8 };
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2); // ease in and out, cubic
export const lyToGo = (ly, p) => ly * (1 - ease(clamp01(p))); // light-years still to go at progress p of the trip: the full distance at the start, 0 on arrival
export const fmtLy = (x) => (x < 100 ? x.toFixed(1) : Math.round(x).toLocaleString('en-US'));
export const printSeconds = (len) => Math.min(TIMES.printMax, Math.max(TIMES.printMin, len * 0.05));
export function schedule(len) { // start time of each phase, and the total
  const fold = 0, launch = fold + TIMES.fold, travel = launch + TIMES.launch, arrive = travel + TIMES.travel, print = arrive + TIMES.arrive, done = print + printSeconds(len);
  return { fold, launch, travel, arrive, print, done };
}
export function phaseAt(t, len) { const s = schedule(len); return t >= s.done ? 'done' : t >= s.print ? 'print' : t >= s.arrive ? 'arrive' : t >= s.travel ? 'travel' : t >= s.launch ? 'launch' : 'fold'; }
export function wrapLines(measure, text, maxW) { // measure(str) -> width; breaks at spaces, and inside a word only when the word alone is too wide
  const out = []; let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word;
    while (measure(w) > maxW && w.length > 1) { let k = w.length - 1; while (k > 1 && measure(w.slice(0, k)) > maxW) k--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); }
    if (line && measure(line + ' ' + w) > maxW) { out.push(line); line = w; } else line = line ? line + ' ' + w : w;
  }
  if (line) out.push(line); return out;
}

// The movement itself. It starts a moment after the envelope has been made and ends exactly at arrival, so the picture and the counter finish together.
export const moveProgress = (t, s) => clamp01((t - s.launch - 0.3) / (s.arrive - s.launch - 0.3));
// How much of the starting distance is still to go on screen. Cubed-ish rather than linear, so the star visibly swells for most of the trip instead of only at the end.
export const stillToGo = (pm) => Math.pow(1 - ease(clamp01(pm)), 2.2);
// 0 at the ends and 1 in the middle of the trip: how hard the stars are streaking.
export const warpAt = (t, s) => { const x = clamp01((t - s.launch) / (s.arrive - s.launch)); return Math.pow(Math.sin(Math.PI * x), 2); };
// How far the dust beside the envelope has flowed past by time t: the integral of a smooth speed (peak vmax) over the trip. Speed is capped so the streaks never alias.
export function dustPhase(t, s, vmax) {
  const T = s.arrive - s.launch, x = clamp01((t - s.launch) / T);
  return vmax * T * (x / 2 - Math.sin(2 * Math.PI * x) / (4 * Math.PI));
}
