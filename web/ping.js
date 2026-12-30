// Daily Ping, the screen: today's star, a distance clue, three guesses with "later" / "earlier" hints, a spoiler-free share line.
// The rules live in daily-ping.js (unit-tested); the guesses are kept on this device only, so a reload keeps today's game.
import { pickIndex, answerFor, play, shareLine, clue, pingNumber, yearsOff, updateStreak, streakOn, raceHash, readRace, raceText, untilMidnight, countdown, TOLERANCE } from './daily-ping.js';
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
let friend = null; // { ymd, guesses } from a race link, kept for this visit because the sky clears the address

export function openPing(index) {
  if (document.getElementById('pingBox')) return;
  const ymd = todayYmd(), star = poolOf(index)[pickIndex(poolOf(index), ymd)], answer = answerFor(star, FIRST), hint = clue(star), now = new Date().getFullYear();
  let guesses = load(ymd), streakState = loadStreak();
  const boot = window.heardBoot, WATCH = 'Watch it arrive';
  const box = document.createElement('dialog');
  box.id = 'pingBox';
  box.setAttribute('aria-labelledby','pingTitle');
  const opener = document.activeElement;
  const readFriend = () => {
    const g = readRace(location.hash, ymd, answer);
    if (!g || (play(guesses, answer).done && String(g) === String(counted()))) return false; // the same round, already played here: the player's own link
    friend = { ymd, guesses: g }; return true;
  };
  const onHash = () => { // a link opened while the card is up: keep a half-typed year
    const typed = box.querySelector('#pingGuess')?.value;
    if (!readFriend()) return;
    render();
    const input = box.querySelector('#pingGuess'); if (input) { input.value = typed; input.focus(); }
  };
  let timer = 0;
  function close() {
    clearInterval(timer);
    removeEventListener('hashchange', onHash);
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
  const counted = () => guesses.slice(0, play(guesses, answer).marks.length);
  const withOff = (list) => yearsOff(list, answer).map((n, i) => `${list[i]} (${n === 0 ? 'spot on' : `${n} ${n === 1 ? 'year' : 'years'} off`})`).join(', ');
  // The countdown is plain text, so screen readers are not told every minute; the new star is announced once.
  function tick() {
    const next = box.querySelector('#pingNext'), fresh = box.querySelector('#pingNew'), stale = todayYmd() !== ymd;
    const text = stale || !play(guesses, answer).done ? '' : countdown(untilMidnight(new Date())) + '.';
    if (next.textContent !== text) next.textContent = text;
    if (stale && !fresh.firstChild) fresh.innerHTML = '<p>A new star has arrived.</p><button type="button" data-p="new">Play the new star</button>';
  }
  // Focus goes to the main button, but a small screen keeps showing the result rather than scrolling down to that button.
  function showResult() { box.querySelector('.go').focus({ preventScroll: true }); box.querySelector('#pingReveal').scrollIntoView({ block: 'nearest' }); }
  function render(msg = '') {
    const r = play(guesses, answer);
    if (r.done) { const saved = loadStreak() || streakState; streakState = updateStreak(saved, ymd, r.won); if (streakState !== saved) saveStreak(streakState); } // read again: another tab may have finished today
    const streak = streakOn(streakState, ymd), rival = friend?.ymd === ymd ? friend.guesses : null;
    const offText = r.done ? `<p class="muted" id="pingOff">Your guesses: ${withOff(guesses)}.</p>` : '';
    const race = !rival ? '' : r.done ? `<p id="pingRace">${raceText(guesses, rival, answer)}</p><p class="muted" id="pingFriend">Your friend’s guesses: ${withOff(rival)}.</p>` : '<p class="muted" id="pingRace">A friend has played this star. Finish your round to see how you compare.</p>';
    const marks = r.marks.map((m) => ({ later: '⬆️', earlier: '⬇️', hit: '🎯' }[m])).join('');
    const reveal = r.done ? `<p id="pingReveal">${r.won ? 'Yes!' : 'Not this time.'} The Berlin Olympics signal reached <b>${esc(star.name)}</b> in <b>${answer.year}</b>${answer.lo !== answer.hi ? ` (between ${answer.lo} and ${answer.hi}, from the measured distance range)` : ''}. It is ${star.d50.toFixed(1)} light-years away, so the 1936 broadcast takes ${star.d50.toFixed(1)} years to get there.</p>` : '';
    box.innerHTML = `<div class="card glass">
      <h2 id="pingTitle">Daily Ping #${pingNumber(ymd)}</h2>
      <p>Today’s star is <b>${esc(star.name)}</b>${star.con ? `, in ${esc(star.con)}` : ''}. In which year did the 1936 Berlin Olympics TV broadcast reach it?</p>
      ${r.done ? '' : `<p class="muted">Clue: it is between ${hint.lo} and ${hint.hi} light-years away, and signals travel one light-year a year. Within ${TOLERANCE} years counts.</p>`}
      <p class="marks" aria-label="${r.marks.join(', ') || 'no guesses yet'}">${marks}</p>
      <p class="muted" id="pingStreak">Streak: ${streak} ${streak === 1 ? 'day' : 'days'} won in a row.</p>
      ${r.done ? reveal + offText + race : `${race}<form id="pingForm"><input id="pingGuess" type="number" inputmode="numeric" min="1936" max="${now}" step="1" placeholder="Year" aria-label="Your guess, a year" aria-describedby="pingMsg" required><button class="go" type="submit">Guess</button></form>
      <p class="muted" role="status" id="pingMsg">${msg || `${r.triesLeft} ${r.triesLeft === 1 ? 'try' : 'tries'} left.`}</p>`}
      <p class="muted">Everyone gets the same star today. A signal can arrive without anyone hearing it.</p>
      ${r.done ? '<p class="muted">A friend who opens your link today can race your guesses.</p>' : ''}
      <p id="pingNext"></p><div id="pingNew" role="status"></div>
      <div class="row">${r.done ? `${boot?.canGL ? `<button type="button" data-p="watch">${WATCH}</button>` : ''}<button type="button" class="go" data-p="share" aria-describedby="pingReveal pingRace">Share result</button>` : ''}<button type="button" data-p="close">Close</button></div></div>`;
    tick();
    const form = box.querySelector('#pingForm');
    if (form) { form.onsubmit = (e) => { e.preventDefault(); const g = Number(box.querySelector('#pingGuess').value); if (!Number.isInteger(g) || g < 1936 || g > now) { render(`Enter a year from 1936 to ${now}.`); box.querySelector('#pingGuess').focus(); return; } if (guesses.includes(g)) { render(`You already tried ${g}, so it cost nothing.`); box.querySelector('#pingGuess').focus(); return; } guesses = [...guesses, g]; if (todayYmd() === ymd) save(ymd, guesses); /* a round finished after midnight must not replace today's */ const last = play(guesses, answer).marks.at(-1); render(last === 'later' ? `Later than ${g}.` : last === 'earlier' ? `Earlier than ${g}.` : ''); box.querySelector('#pingGuess')?.focus(); }; }
    else showResult();
  }
  // The round plays out in the 3D view. The dialog only steps aside, so it comes back as it was.
  async function watch(button) {
    button.disabled = true; button.textContent = 'Loading the sky…';
    const detail = { name: star.name, d50: star.d50, first: FIRST, answer, guesses: counted(), friend: friend?.ymd === ymd ? friend.guesses : [],
      back() { addEventListener('keydown', onKey, true); box.showModal(); box.querySelector('[data-p=watch]').focus(); } };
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
    else if (a === 'new') { close(); openPing(index); }
    else if (a === 'share') {
      // /ping/ gives the link its own preview, then opens the game here.
      const text = shareLine(ymd, play(guesses, answer).marks, new URL('ping/', publicBase(location.origin + location.pathname)) + raceHash(ymd, counted()));
      if (navigator.share) { try { await navigator.share({ text }); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch { window.prompt('Copy this and send it:', text); }
    }
  });
  addEventListener('keydown', onKey, true); addEventListener('hashchange', onHash);
  readFriend(); document.body.appendChild(box); render(); box.showModal(); timer = setInterval(tick, 1000); // showModal moves the focus, so set it again below
  if (play(guesses, answer).done) showResult(); else box.querySelector('#pingGuess').focus();
}
