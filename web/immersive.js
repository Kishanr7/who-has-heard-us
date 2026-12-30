// Immersive view. After a few seconds without input the controls fade out and leave the sky,
// like a video player; any pointer move, tap, scroll or key brings them back. The eye button
// (or H) hides them until shown again, for screenshots. Nothing is removed from the page:
// faded controls stay in the accessibility tree and Tab still reaches them (and shows them).
const IDLE_MS = 4000;
const CHROME = '#helpBtn, .brand, .views, .eye, footer > *, .settings, #legend, #solarPanel, .credits';
const body = document.body;
const eye = document.getElementById('eye');
const info = document.getElementById('info');
const credits = document.getElementById('credits');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let timer = 0, pressed = false, swallowClick = false;

// Nobody can guess that a tap brings faded controls back, so a line says so (on screen only: for a screen reader the controls never left). It has done
// its job the first time the visitor brings them back, and does not come again.
const hint = document.getElementById('idleHint'), KNOWN = 'heard-us-controls-known';
hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Tap anywhere to bring the controls back' : 'Move the pointer to bring the controls back';
try { hint.hidden = !!localStorage.getItem(KNOWN); } catch { hint.hidden = false; }

const hidden = () => body.classList.contains('ui-hidden');
const typing = (el) => !!el?.matches?.('input:not([type=checkbox]):not([type=range]):not([type=button]), select, textarea, [contenteditable]');

// never fade while the user is dragging or typing, a panel is open or a control has keyboard focus
let hovering = false;
function busy() {
  if (body.classList.contains('welcome') || body.classList.contains('text-sky') || body.classList.contains('racing') || document.querySelector('dialog[open]')) return true;
  if (hovering || pressed || info.classList.contains('on') || credits.open || document.querySelector('.skynote')) return true;
  const a = document.activeElement;
  return !!a && a !== body && (typing(a) || a.matches(':focus-visible'));
}

function arm() {
  clearTimeout(timer);
  if (hidden()) return; // with reduced motion the controls still hide when idle, just instantly (no fade animation)
  timer = setTimeout(() => { if (busy()) arm(); else body.classList.add('ui-idle'); }, IDLE_MS);
}
function wake() {
  if (body.classList.contains('ui-idle') && !hint.hidden) {
    hint.hidden = true;
    try { localStorage.setItem(KNOWN, '1'); } catch { /* It stays away for this visit. */ }
  }
  body.classList.remove('ui-idle'); arm();
}

function setHidden(on) {
  body.classList.toggle('ui-hidden', on);
  body.classList.remove('ui-idle');
  eye.setAttribute('aria-pressed', String(on));
  eye.title = on ? 'Show controls (H)' : 'Hide controls (H)';
  if (on) {
    // a clean sky: close what is open (a star tap opens its panel again, visibly)
    if (info.classList.contains('on')) info.querySelector('.close')?.click();
    credits.open = false;
  }
  arm();
}

eye.addEventListener('click', () => setHidden(!hidden()));

addEventListener('pointerdown', (e) => {
  // a tap on a faded control only brings the controls back; it does not also press it ("Back to now" stays in view while the sky is ahead of time)
  swallowClick = body.classList.contains('ui-idle') && !!e.target.closest?.(CHROME) && !(body.classList.contains('sky-ahead') && e.target.closest('#tonight'));
  pressed = true; wake();
}, { capture: true, passive: true });
addEventListener('click', (e) => {
  if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); }
}, { capture: true });
const release = () => { pressed = false; arm(); };
addEventListener('pointerup', release, { passive: true });
addEventListener('pointercancel', release, { passive: true });
for (const t of ['pointermove', 'wheel', 'touchstart']) addEventListener(t, wake, { passive: true });

addEventListener('keydown', (e) => {
  swallowClick = false; wake();
  if (body.classList.contains('welcome') || body.classList.contains('text-sky')) return;
  if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e.target)) {
    e.preventDefault(); setHidden(!hidden());
  }
});
// Tab into a hidden control: show the controls again
addEventListener('focusin', (e) => {
  if (hidden() && e.target !== eye && e.target.closest?.(CHROME)) setHidden(false);
  wake();
});
// resting the pointer on a control keeps the controls up; moving off lets them fade after the idle time
for (const t of ['pointerover', 'pointerout']) addEventListener(t, (e) => { hovering = !!e.target.closest?.(CHROME) && t === 'pointerover' || (t === 'pointerout' && !!e.relatedTarget?.closest?.(CHROME)); if (!hovering) arm(); }, { passive: true });
reduce.addEventListener?.('change', () => { arm(); });

setHidden(false);
// a drop-down that keeps keyboard focus would stop the controls fading for ever: let go of it once a choice is made
addEventListener('change', (e) => { if (e.target.matches?.('select')) e.target.blur(); });
