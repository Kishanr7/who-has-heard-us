// Birthday first: one date field, then the result card (how many stars, which well-known star it is passing now),
// worked out from the small index in data/birthday*.json so it never waits for the 3D sky or the full catalogue.
// The 3D sky loads afterwards (boot.js decides whether this device should), and turns to the star behind the card.
import { midyear, setShareDate, sharesExactDate, sharePreview, mergeIndex, birthdayResult, birthdayHash, readBirthdayHash, validYmd, shareSentence } from './birthday.js';
import { publicBase } from './share.js';

const $ = (id) => document.getElementById(id);
const SEEN = 'heard-us-intro-seen';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ly = (d) => d.toFixed(d < 10 ? 2 : d < 100 ? 1 : 0);
const longDate = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const todayYmd = () => new Date().toLocaleDateString('en-CA'); // the visitor's own calendar day, as YYYY-MM-DD

let indexPromise, boot, current, started = false;
let generation = 0;

export function loadIndex() {
  if (indexPromise) return indexPromise;
  const download = boot?.index ?? Promise.all(['birthday', 'birthday-hyg'].map(async (name) => {
    const response = await fetch(`data/${name}.json?v=20261212c`);
    if (!response.ok) throw Error('index ' + response.status);
    return response.json();
  }));
  if (boot) boot.index = null;
  indexPromise = download.then(([base, hyg]) => mergeIndex(base, hyg)).catch((error) => {
    indexPromise = null;
    throw error;
  });
  return indexPromise;
}
const markSeen = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* Welcome will appear again. */ } };

export function startWelcome(b) {
  boot = b;
  started = true;
  const input = $('wDate');
  input.max = todayYmd();
  boot.dropEarly?.();
  $('wForm').addEventListener('submit', (e) => { e.preventDefault(); submit(input.value); });
  $('wLocate').addEventListener('click', locate);
  $('welcome').addEventListener('click', onClick);
  // Keep the question readable and the form usable even if the optional entrance fails.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    import('./assets/moments/moments.js').catch(() => {});
  }
  loadIndex().catch(() => {}); // Warm the cache while the visitor types.
  reopen(b);
  if (/^#ping(?:=|$)/.test(location.hash)) openPing();
  if (boot.pending && !readBirthdayHash(location.hash)) submit(boot.pending);
}

// boot.js owns hashchange. Keep one listener and retire any pending result when navigating.
export function reopen(b) {
  if (!started) return startWelcome(b);
  document.body.classList.add('welcome');
  document.body.classList.remove('ui-idle');
  showAsk();
  const link = readBirthdayHash(location.hash);
  if (link) {
    $('wDate').value = link.yearOnly ? '' : link.ymd;
    submit(link.ymd, link.yearOnly);
  } else if (/^#[by]=/.test(location.hash)) {
    $('wError').textContent = 'This link needs a real date from 1900 through today.';
  }
}

async function submit(ymd, yearOnly = false) {
  const err = $('wError'), token = ++generation;
  err.textContent = '';
  if (!validYmd(ymd)) { err.textContent = 'Please enter a date from 1900 onwards.'; return; }
  if (ymd > todayYmd() && (!yearOnly || ymd.slice(0, 4) !== todayYmd().slice(0, 4))) {
    err.textContent = 'That date is in the future. Try your birthday.';
    return;
  }
  let index;
  try { index = await loadIndex(); }
  catch {
    if (token === generation) err.textContent = 'Could not load the star list. Check your connection and try again.';
    return;
  }
  if (token !== generation) return;
  const result = birthdayResult(index, new Date(ymd + 'T12:00:00Z'), new Date());
  setShareDate(ymd, false);
  current = { ymd, yearOnly, result, index };
  markSeen();
  renderResult(ymd, result, yearOnly);
  afterResult();
}

// A small picture of the error bars: the star's distance range, its central value, and where the signal's edge is now.
function bar(star, radius) {
  const lo = Math.min(star.d16, radius), hi = Math.max(star.d84, radius), pad = Math.max(0.002, (hi - lo) * 0.25), a = lo - pad, b = hi + pad;
  const x = (d) => (8 + (d - a) / (b - a) * 284).toFixed(1);
  return `<svg class="bar" viewBox="0 0 300 34" role="img" aria-label="${esc(star.name)}, ${rangeText(star)}. Signal at ${ly(radius)} light-years.">
    <line x1="8" x2="292" y1="14" y2="14" stroke="rgba(190,175,230,.3)"/>
    <rect x="${x(star.d16)}" y="9" width="${Math.max(2, x(star.d84) - x(star.d16)).toFixed(1)}" height="10" rx="3" fill="rgba(243,230,207,.35)"/>
    <circle cx="${x(star.d50)}" cy="14" r="4" fill="#ffc18c"/>
    <line x1="${x(radius)}" x2="${x(radius)}" y1="3" y2="25" stroke="#7fd6ff" stroke-width="2"/>
    <text x="${x(radius)}" y="33" fill="#7fd6ff" font-size="9" text-anchor="middle">signal</text></svg>`;
}

function rangeText(s) {
  if (!s.hasRange) return 'estimated distance';
  const digits = [1, 2, 3].find((n) => s.d16.toFixed(n) !== s.d84.toFixed(n));
  return digits ? `between ${s.d16.toFixed(digits)} and ${s.d84.toFixed(digits)} light-years` : 'range below catalogue precision';
}

function renderResult(ymd, r, yearOnly) {
  const box = $('wResult'), p = r.passing, s = p?.star;
  const first = r.radius < r.nearest.d16;
  const status = first ? 'First destination' : p?.state === 'passing' ? 'Within the distance range' : p?.state === 'passed' ? 'Behind your signal' : 'Ahead of your signal';
  const arrival = s && Math.floor(r.startYear + s.d50);
  const story = s && (first ? `The nearest star is <b>${esc(s.name)}</b>. Your signal should arrive around ${arrival}.` :
    p.state === 'passing' ? `Your signal may be passing <b>${esc(s.name)}</b> now.` :
    p.state === 'passed' ? `Your signal has passed <b>${esc(s.name)}</b>.` :
    `Your signal is heading towards <b>${esc(s.name)}</b>. Estimated arrival around ${arrival}.`);
  box.innerHTML = `<div class="eyebrow"><i></i>Your birthday signal</div>
    <h2 tabindex="-1">Born ${yearOnly ? 'in ' + ymd.slice(0, 4) : longDate(ymd)}</h2>
    ${yearOnly && !r.before1936 ? `<p class="note">Only the year was shared. ${ymd > todayYmd() ? 'The midyear date is still ahead, so the distance starts at zero.' : 'We count from 1 July ' + ymd.slice(0, 4) + '.'}</p>` : ''}
    ${r.before1936 ? '<p class="note">Our timeline starts with the Berlin Olympics broadcast on 1 August 1936. We count from that day.</p>' : ''}
    <div class="total"><strong id="wCount">${r.passed.toLocaleString('en')}</strong> ${r.passed === 1 ? 'star' : 'stars'} reached</div>
    <p>A radio signal from Earth could have travelled <b>${ly(r.radius)} light-years</b> since then.</p>
    ${s ? `<div class="distance">
      <div class="distance-key">${status}</div>
      <p>${story}</p>
      <p class="note">${s.hasRange ? 'Distance ' + rangeText(s) : 'Estimated distance ' + ly(s.d50) + ' light-years'}.</p>
      ${bar(s, r.radius)}
    </div>` : ''}
    <p class="note">“Reached” means the signal arrived, not that anyone heard it.</p>
    <div class="actions-row">
      <button type="button" class="go" id="wPlay" data-w="play" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v18l14-9z"/></svg>Watch my signal</button>
      <button type="button" class="go" data-w="sky" id="wSky" disabled>Loading the sky…</button>
      <button type="button" class="rim" data-w="share"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M4 13v7h16v-7"/></svg>Share</button>
    </div>
    ${yearOnly ? '' : '<label class="exact"><input type="checkbox" id="wExact"> Include my exact date in the picture and link</label>'}
    <p class="note" id="wSharePreview" role="status"></p>
    <p class="note" id="wSkyNote" role="status"></p>
    <div class="actions-row minor"><button type="button" data-w="change">Change date</button><button type="button" data-w="ping">Daily Ping</button><button type="button" data-w="about">About</button></div>`;
  function preview() {
    setShareDate(ymd, !yearOnly && $('wExact')?.checked);
    const { exact, result } = shareDetails();
    $('wSharePreview').textContent = sharePreview(ymd, result.passed, exact);
  }
  $('wExact')?.addEventListener('change', preview);
  preview();
  $('wAsk').hidden = true;
  box.hidden = false;
  $('welcome').scrollTop = 0;
  box.querySelector('h2').focus({ preventScroll: true });
}

function showAsk() {
  generation++;
  current = null;
  $('wResult').hidden = true;
  $('wResult').replaceChildren();
  $('wAsk').hidden = false;
  $('wError').textContent = '';
  document.body.classList.remove('sky-behind');
  $('welcome').scrollTop = 0;
}

function afterResult() {
  const btn = $('wSky'), note = $('wSkyNote');
  if (!boot.canGL || (boot.slow && !document.body.dataset.skyReady)) {
    btn.textContent = boot.canGL ? 'Load the 3D sky' : 'List the reached stars';
    btn.disabled = false;
    btn.dataset.w = boot.canGL ? 'load' : 'text';
    note.textContent = boot.canGL ? 'We’ll wait to download the 3D sky on this device.' : 'This browser supports the text view.';
    return;
  }
  load();
}

async function load() {
  const btn = $('wSky'), selected = current;
  btn.disabled = true;
  btn.textContent = 'Loading the sky…';
  btn.dataset.w = 'sky';
  try {
    await boot.load3d();
    if (current !== selected) return;
    document.body.classList.add('sky-behind');
    dispatchEvent(new CustomEvent('heard-birthday', { detail: { ymd: selected.ymd, star: selected.result.passing?.star?.name } }));
    btn.textContent = 'Explore the sky';
    if (selected.result.radius > 0) {
      $('wPlay').hidden = false;
      btn.className = 'rim';
    }
    $('wSkyNote').textContent = '';
  } catch {
    if (current !== selected) return;
    btn.textContent = 'List the reached stars';
    btn.dataset.w = 'text';
    $('wSkyNote').textContent = 'The 3D sky could not start here.';
  } finally { btn.disabled = false; }
}

function clearLink() {
  if (/^#(?:[by]=|ping(?:=|$))/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
}
function close() {
  document.body.classList.remove('welcome', 'sky-behind');
  clearLink();
  generation++;
  current = null;
}

export function watchRace() {
  boot ||= window.heardBoot;
  return explore('olympics1936', true);
}

async function explore(eventId, race = false) {
  markSeen();
  const token = ++generation;
  if (boot.canGL && (race || !boot.slow || document.body.dataset.skyReady)) {
    $('wError').textContent = '';
    $('wPlaceMsg').textContent = 'Opening the sky…';
    try {
      await boot.load3d();
      if (token !== generation) return;
      close();
      if (race) dispatchEvent(new Event('heard-race'));
      else if (eventId) document.querySelector('#events [data-id="' + eventId + '"]')?.click();
      return;
    } catch { /* An accessible catalogue still works without WebGL or the rendering library. */ }
  }
  if (token !== generation) return;
  close();
  boot.textSky(boot.slow ? 'Explore the numbers here or load the 3D sky below.' : 'The 3D view is unavailable on this device.', null, eventId);
}

function onClick(e) {
  const button = e.target.closest('[data-w]'), a = button?.dataset.w;
  if (a === 'share') shareResult();
  else if (a === 'change') { clearLink(); showAsk(); $('wDate').focus({ preventScroll: true }); }
  else if (a === 'about') import('./onboarding.js').then((m) => m.openIntro());
  else if (a === 'ping') openPing();
  else if (a === 'load') load();
  else if (a === 'play') {
    const ymd = current.ymd;
    close();
    dispatchEvent(new CustomEvent('heard-birthday', { detail: { ymd, play: true } }));
  }
  else if (a === 'sky') {
    const { ymd, result } = current;
    close();
    // The sky already turned to the star behind the card, but only now can the visitor see it and read its caption.
    dispatchEvent(new CustomEvent('heard-birthday', { detail: { ymd, star: result.passing?.star?.name, open: true } }));
  }
  else if (a === 'text') {
    const ymd = current.ymd;
    close();
    boot.textSky('Your date and the stars its signal has reached.', ymd);
  } else if (a === 'skip' || a === 'event') explore(button.dataset.event);
}

export async function openPing() {
  try {
    const [m, index] = await Promise.all([import('./ping.js'), loadIndex()]);
    m.openPing(index);
  } catch {
    const status = document.body.classList.contains('welcome') ? ($('wSkyNote') || $('wError')) : $('toast');
    status.textContent = 'Daily Ping could not load. Check the connection and try again.';
    if (status.id === 'toast') { status.classList.add('on'); setTimeout(() => status.classList.remove('on'), 4000); }
  }
}

let placeRequest = 0;
addEventListener('heard-forget', () => { placeRequest++; });
function locate() {
  const request = ++placeRequest;
  const msg = $('wPlaceMsg');
  if (!navigator.geolocation) { msg.textContent = 'Location is unavailable in this browser.'; return; }
  msg.textContent = 'Waiting for permission…';
  navigator.geolocation.getCurrentPosition((p) => {
    if (request !== placeRequest) return;
    const lat = Math.round(p.coords.latitude * 10) / 10, lon = Math.round(p.coords.longitude * 10) / 10;
    try {
      localStorage.setItem('heard-us-pos', JSON.stringify([lat, lon]));
      msg.textContent = 'Approximate location saved on this device for the sky map.';
    } catch { msg.textContent = 'This browser could not remember your location.'; }
    dispatchEvent(new Event('heard-place-active'));
    dispatchEvent(new CustomEvent('heard-place', { detail: { lat, lon } }));
  }, () => { if (request === placeRequest) msg.textContent = 'No location shared. The sky will use an approximate place.'; }, { timeout: 15000, maximumAge: 600000 });
}

// ---------- share: a picture and a link that reopens the same result ----------
async function drawCard(ymd, r, exact) {
  const W = 1080, H = 1350, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#050b16'; g.fillRect(0, 0, W, H);
  // Align the cover illustration on the sunrise. A solid background works offline.
  const dawn = new Image();
  dawn.src = 'assets/orbit-dawn.webp';
  try {
    await dawn.decode();
    const width = H * dawn.naturalWidth / dawn.naturalHeight;
    g.drawImage(dawn, 645 - width * .763, 192, width, H);
  } catch { /* Text and arcs remain legible. */ }
  const shade = g.createLinearGradient(0, 0, 0, H);
  for (const [at, opacity] of [[0,1],[.2,.98],[.47,.71],[.76,0],[1,.97]])
    shade.addColorStop(at, 'rgba(4,9,19,' + opacity + ')');
  g.fillStyle = shade; g.fillRect(0, 0, W, H);
  for (const radius of [74, 155, 244, 344, 454]) {
    g.strokeStyle = 'rgba(255,196,144,.24)';
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(645, 1029, radius, Math.PI * 1.06, Math.PI * 1.94); g.stroke();
  }
  const ink = '#f7f5f1', amber = '#ffc18c', muted = '#c8d5e7';
  const serif = 'Fraunces,Georgia,serif', sans = 'Nunito,system-ui,sans-serif';
  function line(text, y, font, color) {
    g.fillStyle = color; g.font = font; g.textAlign = 'center';
    g.fillText(text, W / 2, y, W - 110);
  }
  line('Who Has Heard Us?', 108, '600 49px ' + serif, ink);
  line('BORN ' + (exact ? longDate(ymd).toUpperCase() : 'IN ' + ymd.slice(0,4)), 218, '600 32px monospace', amber);
  line(r.passed.toLocaleString('en'), 440, '400 222px ' + serif, amber);
  line((r.passed === 1 ? 'star' : 'stars') + ' reached  ·  ' + ly(r.radius) + ' light-years', 516, '600 48px ' + sans, ink);
  const statement = shareSentence(r) + '.';
  const words = statement.split(' ');
  let middle = 1;
  while (words.slice(0,middle).join(' ').length < statement.length / 2) middle++;
  line(words.slice(0,middle).join(' '), 661, '400 54px ' + serif, ink);
  line(words.slice(middle).join(' '), 729, '400 54px ' + serif, ink);
  const from = r.before1936 ? '1 August 1936' : exact ? longDate(ymd) : '1 July ' + ymd.slice(0,4);
  line('Travel at light speed from ' + from, 816, '500 33px ' + sans, muted);
  line('Arrival does not imply detection.', H - 112, '500 30px ' + sans, muted);
  line(new URL(publicBase(location.href)).host, H - 58, '700 33px ' + sans, amber);
  return c;
}

function shareDetails() {
  const exact = sharesExactDate(current.ymd) && !!$('wExact')?.checked;
  const ymd = exact ? current.ymd : midyear(current.ymd);
  const result = exact ? current.result : birthdayResult(current.index, new Date(ymd + 'T12:00:00Z'), new Date());
  return { exact, ymd, result };
}
async function shareResult() {
  const { exact, ymd, result } = shareDetails();
  const url = publicBase(location.origin + location.pathname).replace(/#.*$/, '') + birthdayHash(ymd, { exact }), text = shareSentence(result) + '.';
  let file = null;
  try {
    const card = await drawCard(ymd, result, exact);
    const blob = await new Promise((resolve) => card.toBlob(resolve, 'image/png'));
    if (blob) file = new File([blob], 'my-birthday-signal.png', { type: 'image/png' });
  } catch { /* The link alone still works. */ }
  if (navigator.share) {
    const data = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: text + ' ' + url, title: 'Who has heard us?' } : { text, url, title: 'Who has heard us?' };
    try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  if (file) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  try { await navigator.clipboard.writeText(text + ' ' + url); if ($('wSkyNote')) $('wSkyNote').textContent = file ? 'Picture saved and link copied.' : 'Link copied.'; } catch { window.prompt('Copy this link and send it:', url); }
}
