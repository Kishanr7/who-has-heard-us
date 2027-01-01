import { initDatePicker, momentLabel } from './date-picker.js';
import { dateToYear, loadCatalogue, replyRadius, signalStart } from './signal.js';
import { decodeDaily, decodeMessage } from './share.js';

let session;
export async function startTextSky(ymd, eventId) {
  session?.abort();
  session = new AbortController();
  const { signal } = session;
  const $ = (id) => document.getElementById(id);
  const [{ columns: c, rows }, events] = await Promise.all([loadCatalogue(), fetch('data/events.json').then((r) => r.json())]);
  if (signal.aborted || !document.body.classList.contains('text-sky')) return;
  $('textSearch').value = '';
  const stars = rows.filter((r) => Number.isFinite(r[c.d50])).map((r) => ({
    name: r[c.name], distance: r[c.d50], far: r[c.d84] ?? r[c.d50], planets: r[c.planets].length,
  })).sort((a, b) => a.distance - b.distance);
  let reached = [];
  function list() {
    const query = $('textSearch').value.trim().toLowerCase();
    const matches = reached.filter((s) => s.name.toLowerCase().includes(query)).slice(0, 16);
    $('textStars').replaceChildren(...matches.map((s) => {
      const item = document.createElement('li');
      item.textContent = s.name + ' · ' + s.distance.toFixed(1) + ' light-years'; return item;
    }));
    if (!matches.length) $('textStars').textContent = query ? 'No matching reached stars.' : 'No stars reached yet.';
  }
  function show(sent, title) {
    const now = dateToYear(new Date()), age = now - sent;
    reached = stars.filter((s) => s.far <= age);
    const back = reached.filter((s) => s.far <= replyRadius(sent, now));
    $('textResult').textContent = age < 0 ? title + ' is in the future.' :
      `${title} · ${age.toFixed(1)} light-years travelled. ${reached.length.toLocaleString()} catalogue stars reached. An immediate light-speed reply could have returned from ${back.length.toLocaleString()} stars, including ${back.filter((s) => s.planets).length} with known planets.`;
    list();
  }
  let longitude = 0;
  try { longitude = JSON.parse(localStorage.getItem('heard-us-pos'))?.[1] ?? 0; } catch { /* Use Greenwich for solar time. */ }
  addEventListener('heard-forget', () => { longitude = 0; }, { once: true });
  initDatePicker(() => longitude, (moment) => {
    $('dtMsg').textContent = 'UTC ' + new Date(moment.instant).toISOString().slice(0, 16).replace('T', ' ');
    show(signalStart(new Date(moment.instant)), momentLabel(moment));
  });
  $('settings').classList.add('open'); $('dtPick').open = true;
  $('textSearch').oninput = list;
  if (ymd) show(signalStart(new Date(ymd + 'T12:00:00Z')), ymd);
  else {
    const event = events.events.find((e) => e.id === (eventId || 'apollo11'));
    if (event.kind === 'beamed') {
      const sent = dateToYear(new Date(event.date)), [lo, hi] = event.targetDistanceLy;
      $('textResult').textContent = event.label + ' · ' + event.blurb + ' Estimated arrival ' + Math.floor(sent + lo) + '–' + Math.floor(sent + hi) + '.';
      list();
    } else show(dateToYear(new Date(event.date)), event.label);
  }
  $('textBirthday').onclick = () => { location.hash = ''; window.heardBoot.withStart('The birthday page', (m) => { document.body.classList.remove('text-sky'); m.reopen(window.heardBoot); }); };
  function shared() {
    const message = decodeMessage(location.hash), daily = decodeDaily(location.hash);
    const star = stars.find((s) => s.name === (message || daily)?.star);
    if (!star) return;
    const note = $('textReason');
    if (daily) { note.textContent = `Shared star for ${daily.date} · ${star.name}, ${star.distance.toFixed(1)} light-years away.`; return; }
    const departure = new Date(message.sentAt ?? Date.now());
    note.textContent = `${message.to ? 'For ' + message.to + ' · ' : ''}A message to ${star.name}: “${message.text}”. A signal sent ${departure.toISOString().slice(0, 10)} UTC would arrive around ${Math.floor(dateToYear(departure) + star.distance)}.`;
  }
  shared(); addEventListener('hashchange', shared, { signal });
  addEventListener('heard-ready', () => session.abort(), { signal, once: true });
}
