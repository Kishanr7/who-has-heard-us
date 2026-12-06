// Looking at the star of the day: which nights you did it and how many in a row. A "night" is the number from nightwatch.js (it changes at local noon),
// so one evening is one number however late you stay up. Pure functions, tested in tests/nightwatch.test.mjs.
export const addLook = (nights, night, keep = 60) => (nights.includes(night) ? nights : [...nights, night].sort((a, b) => a - b).slice(-keep));
export function lookStreak(nights, tonight) { // nights in a row, ending tonight, or ending last night if you have not looked yet tonight (the streak is still alive until tonight is over)
  const s = new Set(nights); let d = s.has(tonight) ? tonight : tonight - 1, n = 0;
  while (s.has(d)) { n++; d--; } return n;
}
