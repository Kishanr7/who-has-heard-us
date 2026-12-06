// Says whether a browser engine can create a WebGL context on this machine (the app and its tests draw with WebGL).
// Used by CI for Firefox, whose headless WebGL is missing on some runners: without it the engine is skipped with a notice instead of failing every test.
// Usage: node tests/webgl-check.mjs firefox   (prints "webgl=true" or "webgl=false"; always exits 0)
import { createRequire } from 'node:module';
const require = createRequire((process.env.PW_DIR || process.cwd()) + '/');
const pw = require('playwright'), name = process.argv[2] || 'chromium';
let ok = false;
try {
  const b = await pw[name].launch(); const p = await b.newPage();
  ok = await p.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
  await b.close();
} catch (e) { console.error(String(e.message || e).split('\n')[0]); }
console.log(`webgl=${ok}`);
