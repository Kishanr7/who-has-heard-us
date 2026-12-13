const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PREFIX = 'heard-us-date-v1:';
const $ = (id) => document.getElementById(id);
const pad = (v) => String(v).padStart(2, '0');

export function momentLabel({ y, m, d, h, minute, zone }) {
  const clock = zone === 'utc' ? 'UTC' : zone === 'solar' ? 'sun time at the place' : zone.slice(3).replace(/_/g, ' ');
  return `${d} ${MONTHS[m - 1]} ${y}, ${pad(h)}:${pad(minute)} (${clock})`;
}

function zoneClock(ms, name) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: name, hourCycle: 'h23', year: 'numeric', month: 'numeric',
    day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms);
  const v = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  return Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second);
}

export function momentFromFields(fields, lon) {
  const { y, m, d, h, minute, zone } = fields;
  if (!Number.isInteger(y) || y < 1900 || y > 2100) throw Error('Choose a year from 1900 to 2100.');
  const wall = Date.UTC(y, m - 1, d, h, minute);
  const check = new Date(wall);
  if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d || check.getUTCHours() !== h || check.getUTCMinutes() !== minute)
    throw Error('That day or time does not exist in that month.');
  let instant = wall;
  if (zone === 'solar') instant -= lon * 240000;
  else if (zone.startsWith('tz:')) {
    const name = zone.slice(3);
    for (let i = 0; i < 2; i++) instant += wall - zoneClock(instant, name);
    if (zoneClock(instant, name) !== wall) throw Error('That clock time was skipped by a time change. Choose a different hour.');
  } else if (zone !== 'utc') throw Error('Choose a clock for this date.');
  return { ...fields, instant };
}

let picker;
export function initDatePicker(longitude, onShow) {
  picker?.abort();
  picker = new AbortController();
  const optionsForListener = { signal: picker.signal };
  const ids = { y: 'dtY', m: 'dtM', d: 'dtD', h: 'dtH', minute: 'dtMin', zone: 'dtZ' };
  const now = new Date(), tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const zone = $('dtZ'), list = $('savedList'), status = $('savedStatus');
  function options(id, count, start, label) {
    const el = $(id);
    el.replaceChildren(...Array.from({ length: count }, (_, i) => new Option(label(i + start), i + start)));
  }
  options('dtD', 31, 1, String); options('dtM', 12, 1, (v) => MONTHS[v - 1]);
  options('dtH', 24, 0, pad); options('dtMin', 60, 0, pad);
  zone.replaceChildren(new Option(tz.replace(/_/g, ' '), 'tz:' + tz), new Option('UTC', 'utc'), new Option('Sun time at the place', 'solar'));
  const zones = Intl.supportedValuesOf?.('timeZone') || ['Europe/London', 'Asia/Kolkata', 'America/New_York', 'Australia/Sydney'];
  for (const name of zones) if (name !== tz) zone.add(new Option(name.replace(/_/g, ' '), 'tz:' + name));
  function fill(fields) {
    if (![...zone.options].some((opt) => opt.value === fields.zone)) zone.add(new Option(fields.zone.replace(/^tz:/, ''), fields.zone));
    for (const [field, id] of Object.entries(ids)) $(id).value = fields[field];
  }
  fill({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate(), h: now.getHours(), minute: now.getMinutes(), zone: 'tz:' + tz });
  let restored = null;
  function read() {
    const fields = Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, k === 'zone' ? $(id).value : +$(id).value]));
    if (restored && Object.keys(fields).every((k) => fields[k] === restored[k])) return restored;
    return momentFromFields(fields, longitude());
  }
  function validated(fn) {
    const msg = $('dtMsg');
    let value;
    try { value = read(); } catch (err) { msg.textContent = err.message; msg.classList.add('bad'); return; }
    msg.classList.remove('bad');
    fn(value);
  }
  const apply = () => validated(onShow);
  $('dtGo').addEventListener('click', apply, optionsForListener);
  const compact = matchMedia('(max-width: 720px), (max-height: 520px)');
  for (const id of Object.values(ids)) $(id).addEventListener('change', () => { if (!compact.matches) apply(); }, optionsForListener);
  $('dtY').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }, optionsForListener);

  function entries() {
    const items = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      try {
        const record = JSON.parse(localStorage.getItem(key));
        if (['Birthday', 'Anniversary'].includes(record?.kind) && typeof record.name === 'string' &&
            Number.isFinite(record.moment?.instant) && typeof record.moment.zone === 'string') items.push({ key, ...record });
      } catch { /* Skip an unreadable entry without affecting the others. */ }
    }
    return items.sort((a, b) => a.moment.m - b.moment.m || a.moment.d - b.moment.d || a.name.localeCompare(b.name));
  }
  function refresh(preferred = list.value) {
    let items = [];
    try { items = entries(); } catch { status.textContent = 'This browser could not read the saved dates.'; }
    list.replaceChildren(...items.map(({ key, kind, name, moment: v }) =>
      new Option(`${name ? name + ' · ' : ''}${kind} · ${v.d} ${MONTHS[v.m - 1]} ${v.y}`, key)));
    if (items.some((r) => r.key === preferred)) list.value = preferred;
    $('savedActions').hidden = items.length === 0;
  }
  $('saveDate').onclick = () => validated((moment) => {
    const kind = $('savedKind').value, name = $('savedName').value.trim();
    const key = PREFIX + JSON.stringify([kind, name.toLowerCase(), moment.y, moment.m, moment.d]);
    try {
      localStorage.setItem(key, JSON.stringify({ kind, name, moment }));
      refresh(key); status.textContent = kind + ' saved on this device.';
    } catch { status.textContent = 'This browser could not save the date. Check its storage settings.'; }
  });
  $('openSaved').onclick = () => {
    let record;
    try { record = entries().find((r) => r.key === list.value); } catch { /* Storage is unavailable. */ }
    if (!record) { refresh(); return; }
    restored = record.moment; fill(restored);
    $('savedName').value = record.name; $('savedKind').value = record.kind;
    status.textContent = ''; onShow(restored);
  };
  $('removeSaved').onclick = () => {
    try { localStorage.removeItem(list.value); refresh(); status.textContent = 'Removed from saved dates.'; }
    catch { status.textContent = 'This browser could not remove the saved date.'; }
  };
  addEventListener('storage', (e) => { if (!e.key || e.key.startsWith(PREFIX)) refresh(); }, optionsForListener);
  refresh();
  return (moment, fromWelcome) => {
    restored = moment;
    fill(moment);
    $('dtMsg').textContent = status.textContent = '';
    $('dtMsg').classList.remove('bad');
    if (fromWelcome) {
      $('savedName').value = '';
      $('savedKind').value = 'Birthday';
    }
  };
}
