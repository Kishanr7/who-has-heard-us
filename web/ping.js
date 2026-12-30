// Daily Ping, the screen: today's star, a distance clue, three guesses with "later" / "earlier" hints, a spoiler-free share line.
// The rules live in daily-ping.js (unit-tested); the guesses are kept on this device only, so a reload keeps today's game.
import { pickIndex, answerFor, play, shareLine, clue, pingNumber, yearsOff, updateStreak, streakOn, TOLERANCE } from './daily-ping.js';
import { FIRST_SIGNAL, dateToYear } from './signal.js';
import { publicBase } from './share.js';
import { poolFromIndex } from './birthday.js';

const KEY = 'heard-us-ping';
const FIRST = dateToYear(new Date(FIRST_SIGNAL));
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayYmd = () => new Date().toLocaleDateString('en-CA');
function load(ymd) { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.date === ymd && Array.isArray(s.guesses)) return s.guesses.filter(Number.isInteger); } catch { /* A fresh game. */ } return []; }
function save(ymd, guesses) { try { localStorage.setItem(KEY, JSON.stringify({ date: ymd, guesses })); } catch { /* Kept for this visit only. */ } }
// The streak has its own key, so a game saved under KEY before streaks existed still loads unchanged.
const STREAK_KEY = 'heard-us-ping-streak';
function loadStreak() { try { const s = JSON.parse(localStorage.getItem(STREAK_KEY)); if (s && typeof s.date === 'string' && Number.isInteger(s.count)) return s; } catch { /* No streak yet. */ } return null; }
function saveStreak(s) { try { localStorage.setItem(STREAK_KEY, JSON.stringify(s)); } catch { /* Kept for this visit only. */ } }

let pool = null;
const poolOf = (index) => (pool ||= poolFromIndex(index));

export function openPing(index) {
  if (document.getElementById('pingBox')) return;
  const ymd = todayYmd(), star = poolOf(index)[pickIndex(poolOf(index), ymd)], answer = answerFor(star, FIRST), hint = clue(star), now = new Date().getFullYear();
  let guesses = load(ymd), streakState = loadStreak();
  const boot = window.heardBoot, WATCH = 'Watch it arrive';
  const box = document.createElement('dialog');
  box.id = 'pingBox';
  box.setAttribute('aria-labelledby','pingTitle');
  const opener = document.activeElement;
  function close() {
    removeEventListener('keydown', onKey, true);
    box.close();
    box.remove();
    opener?.focus?.();
  }
  function onKey(e) {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const controls = [...box.querySelectorAll('input, button')];
    const first = controls[0], last = controls.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  box.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  function render(msg = '') {
    const r = play(guesses, answer);
    if (r.done) { const saved = loadStreak() || streakState; streakState = updateStreak(saved, ymd, r.won); if (streakState !== saved) saveStreak(streakState); } // read again: another tab may have finished today
    const streak = streakOn(streakState, ymd), off = yearsOff(guesses, answer);
    const offText = off ? `<p class="muted" id="pingOff">Your guesses: ${off.map((n, i) => `${guesses[i]} (${n === 0 ? 'spot on' : `${n} ${n === 1 ? 'year' : 'years'} off`})`).join(', ')}.</p>` : '';
    const marks = r.marks.map((m) => ({ later: '⬆️', earlier: '⬇️', hit: '🎯' }[m])).join('');
    const reveal = r.done ? `<p>${r.won ? 'Yes!' : 'Not this time.'} The Berlin Olympics signal reached <b>${esc(star.name)}</b> in <b>${answer.year}</b>${answer.lo !== answer.hi ? ` (between ${answer.lo} and ${answer.hi}, from the measured distance range)` : ''}. It is ${star.d50.toFixed(1)} light-years away, so the 1936 broadcast takes ${star.d50.toFixed(1)} years to get there.</p>` : '';
    box.innerHTML = `<div class="card glass">
      <h2 id="pingTitle">Daily Ping #${pingNumber(ymd)}</h2>
      <p>Today’s star is <b>${esc(star.name)}</b>${star.con ? `, in ${esc(star.con)}` : ''}. In which year did the 1936 Berlin Olympics TV broadcast reach it?</p>
      <p class="muted">Clue: it is between ${hint.lo} and ${hint.hi} light-years away, and signals travel one light-year a year. Within ${TOLERANCE} years counts.</p>
      <p class="marks" aria-label="${r.marks.join(', ') || 'no guesses yet'}">${marks}</p>
      <p class="muted" id="pingStreak">Streak: ${streak} ${streak === 1 ? 'day' : 'days'} won in a row.</p>
      ${r.done ? reveal + offText : `<form id="pingForm"><input id="pingGuess" type="number" inputmode="numeric" min="1936" max="${now}" step="1" placeholder="Year" aria-label="Your guess, a year" required><button class="go" type="submit">Guess</button></form>
      <p class="muted" role="status">${msg || `${r.triesLeft} ${r.triesLeft === 1 ? 'try' : 'tries'} left.`}</p>`}
      <p class="muted">Everyone gets the same star today. A signal can arrive without anyone hearing it.</p>
      <div class="row">${r.done ? `${boot?.canGL ? `<button type="button" data-p="watch">${WATCH}</button>` : ''}<button type="button" class="go" data-p="share">Share result</button>` : ''}<button type="button" data-p="close">Close</button></div></div>`;
    const form = box.querySelector('#pingForm');
    if (form) { form.onsubmit = (e) => { e.preventDefault(); const g = Number(box.querySelector('#pingGuess').value); if (!Number.isInteger(g) || g < 1936 || g > now) { render(`Enter a year from 1936 to ${now}.`); box.querySelector('#pingGuess').focus(); return; } guesses = [...guesses, g]; save(ymd, guesses); const last = play(guesses, answer).marks.at(-1); render(last === 'later' ? `Later than ${g}.` : last === 'earlier' ? `Earlier than ${g}.` : ''); box.querySelector('#pingGuess, .go')?.focus(); }; }
    else box.querySelector('.go, [data-p=close]').focus();
  }
  // The round plays out in the 3D view. The dialog only steps aside, so it comes back as it was.
  async function watch(button) {
    button.disabled = true; button.textContent = 'Loading the sky…';
    const detail = { name: star.name, d50: star.d50, first: FIRST, answer, guesses: guesses.slice(0, play(guesses, answer).marks.length),
      back() { addEventListener('keydown', onKey, true); box.showModal(); button.focus(); } };
    try {
      await boot.load3d();
      if (!box.open) return;
      dispatchEvent(new CustomEvent('heard-ping', { detail }));
      if (!detail.started) throw new Error('replay did not start');
      removeEventListener('keydown', onKey, true); box.close();
      button.textContent = WATCH;
    } catch { button.textContent = '3D unavailable here'; return; }
    button.disabled = false;
  }
  box.addEventListener('click', async (e) => {
    const a = e.target.dataset && e.target.dataset.p;
    if (a === 'close' || e.target === box) close();
    else if (a === 'watch') watch(e.target);
    else if (a === 'share') {
      const text = shareLine(ymd, play(guesses, answer).marks, publicBase(location.origin + location.pathname).replace(/#.*$/, '') + '#ping');
      if (navigator.share) { try { await navigator.share({ text }); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch { window.prompt('Copy this and send it:', text); }
    }
  });
  addEventListener('keydown', onKey, true);
  document.body.appendChild(box); render(); box.showModal();
  if (!play(guesses, answer).done) box.querySelector('#pingGuess').focus();
}
