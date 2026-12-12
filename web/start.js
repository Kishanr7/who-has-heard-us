// Birthday first: one date field, then the result card (how many stars, which well-known star it is passing now),
// worked out from the small index in data/birthday*.json so it never waits for the 3D sky or the full catalogue.
// The 3D sky loads afterwards (boot.js decides whether this device should), and turns to the star behind the card.
import { mergeIndex, birthdayResult, birthdayHash, readBirthdayHash, validYmd, shareSentence } from './birthday.js';
import { publicBase } from './share.js';

const $ = (id) => document.getElementById(id);
const SEEN = 'heard-us-intro-seen';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ly = (d) => d.toFixed(d < 100 ? 1 : 0);
const longDate = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const todayYmd = () => new Date().toLocaleDateString('en-CA'); // the visitor's own calendar day, as YYYY-MM-DD

let indexPromise = null;
export function loadIndex() {
  const raw = (boot && boot.index) || Promise.all(['birthday', 'birthday-hyg'].map((f) => fetch(`data/${f}.json?v=20261212`).then((r) => { if (!r.ok) throw Error('index ' + r.status); return r.json(); })));
  if (boot) boot.index = null; // a failed early download is retried by the next call
  indexPromise ||= raw.then(([base, hyg]) => mergeIndex(base, hyg));
  return indexPromise;
}
const markSeen = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* Only means the welcome shows again next time. */ } };

let boot = null, current = null;

let started = false;
export function startWelcome(b) {
  boot = b; started = true;
  document.body.classList.add('welcome');
  const input = $('wDate'); input.max = todayYmd();
  loadIndex().catch(() => {}); // start the small download while the visitor types
  boot.dropEarly?.();
  $('wForm').addEventListener('submit', (e) => { e.preventDefault(); submit(input.value); });
  $('wLocate').addEventListener('click', locate);
  $('welcome').addEventListener('click', onClick);
  addEventListener('hashchange', fromHash);
  if (fromHash()) return;
  if (boot.pending) submit(boot.pending); else input.focus({ preventScroll: true });
}

// Opened from elsewhere (a link changed the hash while the sky was already up, or the "Your birthday" button).
export function reopen(b) {
  if (!started) { startWelcome(b); return; }
  document.body.classList.add('welcome');
  if (!fromHash()) showAsk();
}

function fromHash() {
  const link = readBirthdayHash(location.hash);
  if (link) { $('wDate').value = link.yearOnly ? '' : link.ymd; submit(link.ymd, link.yearOnly); return true; }
  if (location.hash === '#ping') { openPing(); return false; } // the date field stays behind it
  return false;
}

async function submit(ymd, yearOnly = false) {
  const err = $('wError'); err.textContent = '';
  if (!validYmd(ymd)) { err.textContent = 'Please enter a date from 1900 onwards.'; return; }
  if (ymd > todayYmd() && !yearOnly) { err.textContent = 'That date is in the future. Try your birthday.'; return; }
  let index;
  try { index = await loadIndex(); } catch { err.textContent = 'Could not load the star list. Check the connection and try again.'; indexPromise = null; return; }
  const birth = new Date(ymd + 'T12:00:00Z'), result = birthdayResult(index, birth, new Date());
  current = { ymd, yearOnly, result, index };
  markSeen();
  renderResult(ymd, result, yearOnly);
  afterResult();
}

// A small picture of the error bars: the star's distance range, its central value, and where the signal's edge is now.
function bar(star, radius) {
  const lo = Math.min(star.d16, radius), hi = Math.max(star.d84, radius), pad = Math.max(1, (hi - lo) * 0.25), a = lo - pad, b = hi + pad;
  const x = (d) => (8 + (d - a) / (b - a) * 284).toFixed(1);
  return `<svg class="bar" viewBox="0 0 300 34" role="img" aria-label="${esc(star.name)} is between ${ly(star.d16)} and ${ly(star.d84)} light-years away; the signal is at ${ly(radius)}">
    <line x1="8" x2="292" y1="14" y2="14" stroke="rgba(190,175,230,.3)"/>
    <rect x="${x(star.d16)}" y="9" width="${Math.max(2, x(star.d84) - x(star.d16)).toFixed(1)}" height="10" rx="3" fill="rgba(243,230,207,.35)"/>
    <circle cx="${x(star.d50)}" cy="14" r="4" fill="#f3e6cf"/>
    <line x1="${x(radius)}" x2="${x(radius)}" y1="3" y2="25" stroke="#7fd6ff" stroke-width="2"/>
    <text x="${x(radius)}" y="33" fill="#7fd6ff" font-size="9" text-anchor="middle">signal</text></svg>`;
}

function renderResult(ymd, r, yearOnly) {
  const box = $('wResult'), p = r.passing, s = p && p.star;
  const passing = !s ? '' : r.radius < r.nearest.d16
    ? `<p>The nearest star, <b>${esc(r.nearest.name)}</b>, is ${ly(r.nearest.d50)} light-years away. The signal gets there around <b>${Math.floor(r.startYear + r.nearest.d50)}</b>.</p>`
    : `<p>${p.state === 'passing' ? 'It is passing' : p.state === 'passed' ? 'It has just passed' : 'It is about to reach'} <b>${esc(s.name)}</b> ${p.state === 'passing' ? 'right now' : ''}${s.con ? ` (in ${esc(s.con)})` : ''}: ${ly(s.d50)} light-years away, measured to be between ${ly(s.d16)} and ${ly(s.d84)}.</p>${bar(s, r.radius)}`;
  box.innerHTML = `<h2>Born ${yearOnly ? 'in ' + ymd.slice(0, 4) : longDate(ymd)}</h2>
    ${yearOnly ? `<p class="note">The link gives the year only, so this counts from 1 July ${ymd.slice(0, 4)}.</p>` : ''}
    ${r.before1936 ? '<p class="note">Almost nothing left Earth before the first TV broadcast on 1 August 1936 (AM radio mostly bounced off the ionosphere), so this counts from then.</p>' : ''}
    <p class="count" id="wCount">${r.passed.toLocaleString('en')}</p>
    <p>${r.passed === 1 ? 'star has' : 'stars have'} been passed by the TV and radar signals from ${r.before1936 ? 'August 1936' : yearOnly ? 'then' : 'that day'}. They have travelled <b>${ly(r.radius)} light-years</b> so far.</p>
    ${passing}
    <p class="note">“Reached” means the signal has arrived there, not that anyone heard it.</p>
    <div class="row"><button type="button" class="go" data-w="share">Share</button>${yearOnly ? '' : '<label class="exact"><input type="checkbox" id="wExact"> Include my exact date</label>'}<button type="button" data-w="sky" id="wSky" disabled>Loading the sky…</button><button type="button" data-w="change">Change date</button></div>
    <p class="small"><button type="button" data-w="ping">Today's Daily Ping</button><button type="button" data-w="about">About</button></p>
    <p class="note" id="wSkyNote" role="status"></p>`;
  $('wAsk').hidden = true; box.hidden = false;
  box.querySelector('.go').focus({ preventScroll: true });
}

function showAsk() { $('wResult').hidden = true; $('wAsk').hidden = false; document.body.classList.remove('sky-behind'); $('wDate').focus({ preventScroll: true }); }

// After the result is on screen: the 3D sky where the device can take it, otherwise a button to load it anyway.
function afterResult() {
  const btn = $('wSky'), note = $('wSkyNote'), star = current.result.passing?.star?.name;
  if (!boot.canGL) { btn.textContent = 'List the reached stars'; btn.disabled = false; btn.dataset.w = 'text'; note.textContent = 'This browser cannot show the 3D sky.'; return; }
  if (boot.slow) { btn.textContent = 'Load the 3D sky'; btn.disabled = false; btn.dataset.w = 'load'; note.textContent = 'The 3D sky is a large download, so it waits until you ask on this device.'; return; }
  load(star);
}

function load(star) {
  const btn = $('wSky'); btn.disabled = true; btn.textContent = 'Loading the sky…'; btn.dataset.w = 'sky';
  boot.load3d().then(() => {
    document.body.classList.add('sky-behind');
    dispatchEvent(new CustomEvent('heard-birthday', { detail: { ymd: current.ymd, star } }));
    btn.disabled = false; btn.textContent = 'Explore the sky';
  }).catch(() => { btn.disabled = false; btn.textContent = 'List the reached stars'; btn.dataset.w = 'text'; $('wSkyNote').textContent = 'The 3D sky could not start here.'; });
}

function close() { document.body.classList.remove('welcome', 'sky-behind'); if (readBirthdayHash(location.hash) || location.hash === '#ping') history.replaceState(null, '', location.pathname + location.search); }

function onClick(e) {
  const a = e.target.closest && e.target.closest('[data-w]') && e.target.closest('[data-w]').dataset.w; if (!a) return;
  if (a === 'share') shareResult();
  else if (a === 'change') showAsk();
  else if (a === 'about') import('./onboarding.js').then((m) => m.openIntro());
  else if (a === 'ping') openPing();
  else if (a === 'load') load(current.result.passing?.star?.name);
  else if (a === 'sky') close();
  else if (a === 'text') { close(); boot.textSky('Your date and the stars its signal has reached.', current.ymd); }
  else if (a === 'skip') { markSeen(); close(); if (boot.canGL && !boot.slow) boot.load3d().catch(() => boot.textSky('The 3D view could not start.')); else boot.textSky(boot.canGL ? 'The 3D sky is a large download. Explore the numbers here, or load it below.' : 'The 3D view needs WebGL 2 and a recent browser.'); }
}

export function openPing() { Promise.all([import('./ping.js'), loadIndex()]).then(([m, index]) => m.openPing(index)).catch(() => { $('wError').textContent = 'Could not load today’s Daily Ping.'; }); }

function locate() {
  const msg = $('wPlaceMsg');
  if (!navigator.geolocation) { msg.textContent = 'This browser cannot share a location.'; return; }
  msg.textContent = 'Asking…';
  navigator.geolocation.getCurrentPosition((p) => {
    const lat = Math.round(p.coords.latitude * 10) / 10, lon = Math.round(p.coords.longitude * 10) / 10; // a tenth of a degree is plenty for the sky
    try { localStorage.setItem('heard-us-pos', JSON.stringify([lat, lon])); } catch { /* This visit still works from the default place. */ }
    msg.textContent = 'Saved on this device.';
  }, () => { msg.textContent = 'No location. The sky will use a default place.'; }, { timeout: 15000, maximumAge: 600000 });
}

// ---------- share: a picture and a link that reopens the same result ----------
function drawCard(ymd, r, exact) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const bg = g.createRadialGradient(W / 2, H * 1.15, 50, W / 2, H * 0.6, H); bg.addColorStop(0, '#0c1a33'); bg.addColorStop(1, '#03050b'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 260; k++) { g.fillStyle = `rgba(240,235,227,${0.15 + rnd() * 0.6})`; g.beginPath(); g.arc(rnd() * W, rnd() * H, rnd() * 1.8 + 0.3, 0, 7); g.fill(); }
  const wrap = (text, y, size, color, font = 'Fraunces, Georgia, serif', weight = 600) => {
    g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = 'center'; const words = text.split(' '); let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > W - 160 && line) { g.fillText(line, W / 2, y); y += size * 1.25; line = w; } else line = t; }
    g.fillText(line, W / 2, y); return y + size * 1.25;
  };
  let y = wrap('Who has heard us?', 150, 46, '#a29db6');
  y = wrap(shareSentence(r), y + 90, 76, '#f0ebe3');
  y = wrap(r.passed.toLocaleString('en'), y + 70, 150, '#7fd6ff');
  y = wrap(`${exact ? `stars passed by the TV and radar signals from the day I was born, ${longDate(ymd)}` : `stars passed by the TV and radar signals since I was born in ${ymd.slice(0, 4)}`}${r.before1936 ? ' (counted from August 1936)' : exact ? '' : ' (counted from 1 July)'}`, y - 10, 38, '#f0ebe3', 'Nunito, system-ui, sans-serif', 500);
  const s = r.passing?.star; if (s && r.radius >= r.nearest.d16) y = wrap(`${s.name}: ${ly(s.d50)} light-years away (${ly(s.d16)} to ${ly(s.d84)})`, y + 30, 34, '#a29db6', 'Nunito, system-ui, sans-serif', 500);
  wrap('Reached, not necessarily heard.', H - 170, 34, '#a29db6', 'Nunito, system-ui, sans-serif', 500);
  wrap(new URL(publicBase(location.href)).host, H - 100, 34, '#7fd6ff', 'Nunito, system-ui, sans-serif', 700);
  return c;
}

async function shareResult() {
  // By default the link and the card give the birth year only (worked out from 1 July), so they match what the link opens.
  const exact = !current.yearOnly && !!$('wExact')?.checked, ymd = exact ? current.ymd : current.ymd.slice(0, 4) + '-07-01';
  const result = exact ? current.result : birthdayResult(current.index, new Date(ymd + 'T12:00:00Z'), new Date());
  const url = publicBase(location.origin + location.pathname).replace(/#.*$/, '') + birthdayHash(ymd, { exact }), text = shareSentence(result) + '.';
  let file = null;
  try { await document.fonts?.ready; const blob = await new Promise((res) => drawCard(ymd, result, exact).toBlob(res, 'image/png')); file = new File([blob], 'my-birthday-signal.png', { type: 'image/png' }); } catch { /* The link alone still works. */ }
  if (navigator.share) {
    const data = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: text + ' ' + url, title: 'Who has heard us?' } : { text, url, title: 'Who has heard us?' };
    try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  if (file) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  try { await navigator.clipboard.writeText(text + ' ' + url); $('wSkyNote').textContent = 'Picture saved and link copied.'; } catch { window.prompt('Copy this link and send it:', url); }
}
