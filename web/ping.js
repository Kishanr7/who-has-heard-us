// Daily Ping, the screen: today's star, a distance clue, three guesses with "later" / "earlier" hints, a spoiler-free share line.
// The rules live in daily-ping.js (unit-tested); the guesses are kept on this device only, so a reload keeps today's game.
import { pickIndex, answerFor, play, shareLine, clue, pingNumber, TOLERANCE } from './daily-ping.js';
import { FIRST_SIGNAL, dateToYear } from './signal.js';
import { publicBase } from './share.js';
import { poolFromIndex } from './birthday.js';

const KEY = 'heard-us-ping';
const FIRST = dateToYear(new Date(FIRST_SIGNAL));
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayYmd = () => new Date().toLocaleDateString('en-CA');
const css = `
#pingBox{position:fixed;inset:0;z-index:35;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(3,5,11,.6)}
#pingBox .card{width:min(440px,100%);padding:22px 20px 16px;color:var(--ink);max-height:calc(100vh - 32px);overflow-y:auto}
#pingBox h2{font:600 23px Fraunces,Georgia,serif;margin:0 0 4px}#pingBox p{margin:0 0 10px;line-height:1.5;font-size:14.5px}
#pingBox .muted{color:var(--muted);font-size:13px}#pingBox .marks{font-size:26px;letter-spacing:4px;min-height:34px}
#pingBox form{display:flex;gap:8px;margin:6px 0 10px}#pingBox input{flex:1;min-width:0;font:inherit;font-size:18px;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.06);color:var(--ink)}
#pingBox button{font:inherit;font-size:14px;border-radius:12px;padding:9px 15px;min-height:44px;cursor:pointer;border:1px solid var(--line);background:none;color:var(--ink)}
#pingBox .go{color:#03050b;background:var(--accent);border-color:var(--accent);font-weight:700}#pingBox .row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}`;

function load(ymd) { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.date === ymd && Array.isArray(s.guesses)) return s.guesses.filter(Number.isInteger); } catch { /* A fresh game. */ } return []; }
function save(ymd, guesses) { try { localStorage.setItem(KEY, JSON.stringify({ date: ymd, guesses })); } catch { /* Kept for this visit only. */ } }

let pool = null;
const poolOf = (index) => (pool ||= poolFromIndex(index));

export function openPing(index) {
  if (document.getElementById('pingBox')) return;
  if (!document.getElementById('pingCss')) { const st = document.createElement('style'); st.id = 'pingCss'; st.textContent = css; document.head.appendChild(st); }
  const ymd = todayYmd(), star = poolOf(index)[pickIndex(poolOf(index), ymd)], answer = answerFor(star, FIRST), hint = clue(star), now = new Date().getUTCFullYear();
  let guesses = load(ymd);
  const box = document.createElement('div'); box.id = 'pingBox';
  const opener = document.activeElement;
  const close = () => { box.remove(); removeEventListener('keydown', onKey, true); opener?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  function render(msg = '') {
    const r = play(guesses, answer), marks = r.marks.map((m) => ({ later: '⬆️', earlier: '⬇️', hit: '🎯' }[m])).join('');
    const reveal = r.done ? `<p>${r.won ? 'Yes!' : 'Not this time.'} Earth's first TV signal reached <b>${esc(star.name)}</b> in <b>${answer.year}</b>${answer.lo !== answer.hi ? ` (between ${answer.lo} and ${answer.hi}, from the measured distance range)` : ''}. It is ${star.d50.toFixed(1)} light-years away, so the 1936 broadcast takes ${star.d50.toFixed(1)} years to get there.</p>` : '';
    box.innerHTML = `<div class="card glass" role="dialog" aria-modal="true" aria-labelledby="pingTitle">
      <h2 id="pingTitle">Daily Ping #${pingNumber(ymd)}</h2>
      <p>Today's star is <b>${esc(star.name)}</b>${star.con ? `, in ${esc(star.con)}` : ''}. In which year did Earth's first TV broadcast (Berlin, August 1936) reach it?</p>
      <p class="muted">Clue: it is between ${hint.lo} and ${hint.hi} light-years away, and signals travel one light-year a year. Within ${TOLERANCE} years counts.</p>
      <p class="marks" aria-label="${r.marks.join(', ') || 'no guesses yet'}">${marks}</p>
      ${r.done ? reveal : `<form id="pingForm"><input id="pingGuess" type="number" inputmode="numeric" min="1936" max="${now}" step="1" placeholder="Year" aria-label="Your guess, a year" required><button class="go" type="submit">Guess</button></form>
      <p class="muted" role="status">${msg || `${r.triesLeft} ${r.triesLeft === 1 ? 'try' : 'tries'} left.`}</p>`}
      <p class="muted">The same star for everyone today. Reached means the signal arrived, not that anyone heard it.</p>
      <div class="row">${r.done ? '<button type="button" class="go" data-p="share">Share result</button>' : ''}<button type="button" data-p="close">Close</button></div></div>`;
    const form = box.querySelector('#pingForm');
    if (form) { form.onsubmit = (e) => { e.preventDefault(); const g = Number(box.querySelector('#pingGuess').value); if (!Number.isInteger(g) || g < 1936 || g > now) { render(`Enter a year from 1936 to ${now}.`); box.querySelector('#pingGuess').focus(); return; } guesses = [...guesses, g]; save(ymd, guesses); const last = play(guesses, answer).marks.at(-1); render(last === 'later' ? `Later than ${g}.` : last === 'earlier' ? `Earlier than ${g}.` : ''); box.querySelector('#pingGuess, .go')?.focus(); }; }
    else box.querySelector('.go, [data-p=close]').focus();
  }
  box.addEventListener('click', async (e) => {
    const a = e.target.dataset && e.target.dataset.p;
    if (a === 'close' || e.target === box) close();
    else if (a === 'share') {
      const text = shareLine(ymd, play(guesses, answer).marks, publicBase(location.origin + location.pathname).replace(/#.*$/, '') + '#ping');
      if (navigator.share) { try { await navigator.share({ text }); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch { window.prompt('Copy this and send it:', text); }
    }
  });
  addEventListener('keydown', onKey, true);
  document.body.appendChild(box); render();
  if (!play(guesses, answer).done) box.querySelector('#pingGuess').focus();
}

