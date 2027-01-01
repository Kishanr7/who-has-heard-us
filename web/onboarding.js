// About: short cards (what this is, pick a moment, tap a star, things to try, look around), opened by the About button.
// New visitors start on the birthday screen (start.js) instead; nothing here opens by itself.
const STEPS = [
  { t: 'Who has heard us?', b: 'TV and radar signals travel at the speed of light. We start the clock at the Berlin Olympics broadcast on 1 August 1936. Earlier TV experiments existed.', n: '“Reached” means light had time to get there. Whether anyone could detect the signal depends on its strength and direction.', hl: null },
  { t: 'Pick a moment', b: 'The signal’s reach grows every year. Tap one of the moments at the bottom, such as the 1969 Moon landing, and the stars it has reached light up blue.', n: 'Choose “Your date” and enter your birthday: you get a card about your day, with the Moon, your stars and how many stars a signal sent that day has passed, that you can share as a picture.', hl: '#events' },
  { t: 'Tap a star', b: 'Tap any star to see how far away it is, whether the signal has got there yet, how faint our TV would be there, and whether it has planets that could even watch Earth cross the Sun. You can also send it a message card.', n: 'We use several star catalogues, including Gaia. A star counts as reached once the signal passes the far end of its quoted range, or the listed distance if no range is available.', hl: null },
  { t: 'Things to try', b: '<b>Transit hunt</b>: find 32 named stars bright enough for the naked eye in Earth’s approximate transit zone. <b>Daily Ping</b>: one star a day, the same for everyone; guess when the Berlin Olympics signal reached it. <b>Watch the signal spread</b>: the whole story from 1936 to today in about fourteen seconds.', n: 'The first two are in the box at the top left; the third is a small button at the bottom.', hl: '#huntBtn, #dailyBtn, #raceBtn' },
  { t: 'Look around', b: 'Drag to turn the sky and scroll or pinch to zoom, all the way in to planets and the Moon. The three buttons at the top switch between your own sky, a view from above, and our solar system.', n: 'You can open this guide again with the About button.', hl: '.views' },
];
let i = 0, root = null;
const css = `
#onb{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;background:rgba(3,5,11,.55);animation:onbIn .35s ease}
#onb .card{width:min(420px,calc(100vw - 28px));padding:22px 22px 16px;color:var(--ink);box-shadow:0 20px 60px rgba(0,0,0,.5)}
#onb h2{font-family:Fraunces,serif;font-weight:600;font-size:24px;margin:0 0 8px}
#onb p{margin:0 0 10px;font-size:14px;line-height:1.5}
#onb p.n{color:var(--muted);font-size:12.5px}
#onb .firstActions{display:flex;flex-wrap:wrap;gap:6px}
#onb .row{display:flex;align-items:center;justify-content:space-between;margin-top:14px;gap:10px}
#onb .dots{display:flex;gap:6px}#onb .dots i{width:7px;height:7px;border-radius:50%;background:rgba(160,180,230,.3)}#onb .dots i.on{background:var(--accent)}
#onb button{font:inherit;font-size:13px;border-radius:10px;padding:7px 14px;cursor:pointer;border:1px solid var(--line);background:none;color:var(--muted)}
#onb button.go{color:#03050b;background:var(--accent);border-color:var(--accent);font-weight:600}
.onb-hl{outline:2px solid var(--accent);outline-offset:3px;box-shadow:0 0 24px rgba(127,214,255,.5);position:relative;z-index:31;animation:onbPulse 1.6s ease-in-out infinite}
#helpBtn{height:34px;border-radius:17px;font:inherit;font-size:13px;font-weight:600;color:var(--accent);cursor:pointer;padding:0 12px}
@keyframes onbIn{from{opacity:0}to{opacity:1}}@keyframes onbPulse{50%{box-shadow:0 0 6px rgba(127,214,255,.2)}}
@media (prefers-reduced-motion:reduce){#onb,.onb-hl{animation:none}}`;
function clearHl() { document.querySelectorAll('.onb-hl').forEach((e) => e.classList.remove('onb-hl')); }
function render() {
  const s = STEPS[i], last = i === STEPS.length - 1;
  clearHl(); if (s.hl) document.querySelectorAll(s.hl).forEach((e) => e.classList.add('onb-hl'));
  root.innerHTML = `<div class="card glass" role="dialog" aria-modal="true" aria-label="How this works"><h2>${s.t}</h2><p>${s.b}</p><p class="n">${s.n}</p>
    ${i === 0 ? '<div class="firstActions"><button class="go" data-a="date">Use my date</button> <button data-a="race">Watch the signal</button> <button data-a="sources">Data &amp; credits</button></div>' : ''}<div class="row"><div class="dots">${STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    <div><button data-a="skip">${last ? '' : 'Skip'}</button> ${last ? '<button data-a="close">Explore myself</button> <button class="go" data-a="race">▶ Watch it spread</button>' : '<button class="go" data-a="next">Next</button>'}</div></div></div>`;
  if (last) root.querySelector('[data-a=skip]').remove();
  root.querySelector('.go').focus();
}
function close() {
  if (!root) return;
  clearHl(); root.remove(); root = null; removeEventListener('keydown', onKey, true);
  document.getElementById('helpBtn')?.focus();
}
function onKey(e) {
  if (!root) return;
  if (e.key === 'Tab') {
    const buttons = [...root.querySelectorAll('button')], first = buttons[0], last = buttons.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  } else if (e.key === 'Escape') { e.preventDefault(); close(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); if (i < STEPS.length - 1) { i++; render(); } }
  else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); i--; render(); }
  e.stopPropagation(); // Let focused buttons handle Enter and Space natively.
}
export function openIntro() {
  if (root) return; i = 0; root = document.createElement('div'); root.id = 'onb';
  root.addEventListener('click', (e) => { const a = e.target.dataset && e.target.dataset.a; if (a === 'skip' || a === 'close') close(); else if (a === 'sources') { close(); document.dispatchEvent(new Event('heard-credits')); } else if (a === 'date') { close(); history.replaceState(null, '', location.pathname + location.search); window.heardBoot.withStart('The birthday page', (m) => m.reopen(window.heardBoot)); } else if (a === 'race') { close();
    if (document.body.classList.contains('welcome') || document.body.classList.contains('text-sky')) {
      window.heardBoot.withStart('The signal', (m) => m.watchRace());
    } else dispatchEvent(new Event('heard-race')); } else if (a === 'next') { if (i < STEPS.length - 1) { i++; render(); } else close(); } else if (e.target === root) close(); });
  document.body.appendChild(root); addEventListener('keydown', onKey, true); render();
}
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
const right = document.querySelector('.hdr-right');
if (right) { const b = document.createElement('button'); b.id = 'helpBtn'; b.className = 'glass'; b.setAttribute('aria-label','About'); b.innerHTML = '<span>About</span>'; b.title = 'About this map and how it works'; b.onclick = openIntro; right.insertBefore(b, right.firstChild); }
