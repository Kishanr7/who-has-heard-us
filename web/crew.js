// Crew log: mission patches for things you do, and a daily streak. Everything stays on this device (localStorage heard-us-crew).
// app.js announces what happened with a 'heard-patch' event; this file only listens, so it can be changed without touching the sky code.
import { addLook, lookStreak } from './looks.js';
const KEY = 'heard-us-crew';
const PATCHES = [
  { id: 'star', icon: '✦', name: 'First contact', how: 'Open any star' },
  { id: 'moon', icon: '☾', name: 'Moon-gazer', how: 'Open the Moon' },
  { id: 'sun', icon: '☀', name: 'Sun-watcher', how: 'Open the Sun' },
  { id: 'birthday', icon: '🎂', name: 'Time traveller', how: 'See your own birthday’s signal' },
  { id: 'race', icon: '📡', name: 'Front row', how: 'Watch the signal spread to the end' },
  { id: 'hunt1', icon: '🎯', name: 'Sun-crosser', how: 'Find a star that sees Earth cross the Sun' },
  { id: 'hunt10', icon: '🔭', name: 'Hunter', how: 'Find 10 of them' },
  { id: 'huntAll', icon: '🏆', name: 'Full sweep', how: 'Find every one' },
  { id: 'streak3', icon: '🔥', name: 'Three nights', how: 'Visit on 3 days in a row' },
  { id: 'streak7', icon: '🌠', name: 'A week of sky', how: 'Visit on 7 days in a row' },
  { id: 'look1', icon: '🔭', name: 'First light', how: 'Turn the sky to the star of the day when it is up' },
  { id: 'look3', icon: '🌙', name: 'Three nights looking', how: 'Look for the star of the day 3 nights in a row' },
  { id: 'look7', icon: '✨', name: 'A week of looking', how: 'Look for the star of the day 7 nights in a row' },
];
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
const save = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (_) { /* private mode */ } };
const day = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
const crew = load(); crew.got = crew.got || {}; crew.days = crew.days || []; crew.looks = crew.looks || []; // looks: the nights you looked for the star of the day (nightwatch.js night numbers)
const toast = (m) => { const t = document.getElementById('toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 4200); };
function streak() { const s = new Set(crew.days); let n = 0, d = day(); if (!s.has(d)) d--; while (s.has(d)) { n++; d--; } return n; }
function award(id) {
  if (crew.got[id]) return; crew.got[id] = Date.now(); save(crew); refresh();
  const p = PATCHES.find((x) => x.id === id); if (p) toast(`New patch: ${p.icon} ${p.name}`);
}
const today = day(); if (!crew.days.includes(today)) { crew.days.push(today); crew.days = crew.days.slice(-60); save(crew); }
addEventListener('heard-patch', (e) => {
  const { k, n } = e.detail || {};
  if (k === 'look') { crew.looks = addLook(crew.looks, n); save(crew); award('look1'); const run = lookStreak(crew.looks, n); if (run >= 3) award('look3'); if (run >= 7) award('look7'); }
  else if (k === 'hunt') { award('hunt1'); if (n >= 10) award('hunt10'); } else if (k === 'huntAll') award('huntAll'); else award(k);
});
const chip = document.createElement('button'); chip.className = 'chip'; chip.id = 'crewBtn'; chip.type = 'button';
function refresh() { chip.textContent = `Crew log ${PATCHES.filter((p) => crew.got[p.id]).length}/${PATCHES.length}`; }
function open() {
  const n = streak(), info = document.getElementById('info'); if (!info) return;
  info.innerHTML = `<button class="close" aria-label="Close">×</button><h3>Crew log</h3>
    <p class="where">${crew.looks.length ? `Star of the day: ${crew.looks.length} night${crew.looks.length === 1 ? '' : 's'} looked for · ` : ''}${n >= 2 ? `${n} days in a row` : 'Come back tomorrow to start a streak'} · ${PATCHES.filter((p) => crew.got[p.id]).length} of ${PATCHES.length} patches</p>
    <div class="patches">${PATCHES.map((p) => `<div class="patch${crew.got[p.id] ? ' got' : ''}"><span class="pi">${crew.got[p.id] ? p.icon : '·'}</span><span><b>${p.name}</b><br><span class="muted">${p.how}</span></span></div>`).join('')}</div>
    <p class="muted fine">Kept on this device only. Nothing is sent anywhere.</p>`;
  info.classList.add('on'); info.querySelector('.close').onclick = () => info.classList.remove('on');
}
chip.addEventListener('click', open);
// the streak patches are checked on arrival
if (streak() >= 3) award('streak3'); if (streak() >= 7) award('streak7');
// the chips are built by app.js after the stars load; add ours at the end once they exist
const wait = setInterval(() => { const bar = document.getElementById('events'); if (bar && bar.children.length) { clearInterval(wait); bar.appendChild(chip); refresh(); } }, 300);
