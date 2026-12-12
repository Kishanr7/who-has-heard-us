// Downloads the reference data the regression tests compare against, and saves it next to this file so the tests run offline.
// Run again only to refresh the references:  node tests/fixtures/fetch-references.mjs
//   exohosts.json  NASA Exoplanet Archive (Planetary Systems Composite): star positions, Gaia-based distances, planet counts.
//   horizons.json  NASA/JPL Horizons: apparent azimuth and elevation of the Sun, Moon and planets from set places and times.
//   usno.json      U.S. Naval Observatory: Sun and Moon rise, transit and set for set places and days.
import fs from 'node:fs';
const here = new URL('./', import.meta.url);
const UA = { 'User-Agent': 'heard-us-tests/1.0' };
const get = async (url) => { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(r.status + ' ' + url); return r; };
const save = (name, obj) => fs.writeFileSync(new URL(name, here), JSON.stringify(obj));

export const PLACES = [
  { id: 'London', lat: 51.5, lon: -0.12 }, { id: 'Sydney', lat: -33.87, lon: 151.21 }, { id: 'Quito', lat: -0.18, lon: -78.47 },
  { id: 'Tromso', lat: 69.65, lon: 18.96 }, { id: 'Mumbai', lat: 19.08, lon: 72.88 }, { id: 'Honolulu', lat: 21.31, lon: -157.86 },
];
export const TIMES = ['2000-01-01 12:00', '2024-03-20 03:06', '2024-06-21 12:00', '2026-12-05 20:00'];
const BODIES = { Sun: '10', Moon: '301', Mercury: '199', Venus: '299', Mars: '499', Jupiter: '599', Saturn: '699' };

{ // exoplanet hosts within 60 pc
  const q = 'select pl_name,hostname,ra,dec,sy_dist,sy_disterr1,sy_disterr2,sy_vmag,sy_pnum from pscomppars where sy_dist < 60';
  const rows = await (await get('https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=json&query=' + encodeURIComponent(q))).json();
  // sy_pnum is system-wide. Keep each component's planets separately.
  const by = new Map();
  for (const { pl_name, ...r } of rows) {
    if (!by.has(r.hostname)) by.set(r.hostname, { ...r, planets: [] });
    by.get(r.hostname).planets.push(pl_name);
  }
  for (const host of by.values()) host.planets.sort();
  save('exohosts.json', { source: 'NASA Exoplanet Archive, table pscomppars, TAP query: ' + q, retrieved: new Date().toISOString().slice(0, 10), rows: [...by.values()] });
  console.log('exohosts', by.size);
}
{ // Horizons: airless apparent azimuth and elevation, plus the refracted elevation Horizons computes
  const out = [];
  for (const p of PLACES) for (const t of TIMES) for (const [name, id] of Object.entries(BODIES)) {
    const u = new URL('https://ssd.jpl.nasa.gov/api/horizons.api'); const P = { format: 'text', COMMAND: `'${id}'`, OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", EPHEM_TYPE: "'OBSERVER'", CENTER: "'coord@399'", SITE_COORD: `'${p.lon},${p.lat},0.0'`,
      START_TIME: `'${t}'`, STOP_TIME: `'${t.slice(0, 11)}${t.slice(11, 13)}:${String(+t.slice(14) + 1).padStart(2, '0')}'`, STEP_SIZE: "'1 m'", QUANTITIES: "'4'", ANG_FORMAT: "'DEG'", TIME_TYPE: "'UT'", CSV_FORMAT: "'YES'" };
    for (const [k, v] of Object.entries(P)) u.searchParams.set(k, v);
    const txt = await (await get(u)).text(); const m = txt.split('$$SOE')[1]; if (!m) { console.log('no data', p.id, t, name, txt.slice(0, 200)); continue; }
    const cols = m.split('$$EOE')[0].trim().split('\n')[0].split(',').map((s) => s.trim());
    const nums = cols.filter((s) => /^-?\d+(\.\d+)?$/.test(s)).map(Number); // azimuth, elevation (the other fields are flags)
    out.push({ place: p.id, lat: p.lat, lon: p.lon, time: t + ' UT', body: name, az: nums[0], el: nums[1] });
  }
  save('horizons.json', { source: 'NASA/JPL Horizons API, apparent AZ and EL (QUANTITIES=4), airless, topocentric, geodetic sites at 0 m', retrieved: new Date().toISOString().slice(0, 10), rows: out });
  console.log('horizons', out.length);
}
{ // USNO: rise, transit and set
  const days = ['2024-03-20', '2024-06-21', '2024-12-21'], out = [];
  for (const p of PLACES) for (const d of days) {
    const j = await (await get(`https://aa.usno.navy.mil/api/rstt/oneday?date=${d}&coords=${p.lat},${p.lon}&tz=0`)).json();
    out.push({ place: p.id, lat: p.lat, lon: p.lon, date: d, sun: j.properties.data.sundata, moon: j.properties.data.moondata, phase: j.properties.data.curphase, illum: j.properties.data.fracillum });
  }
  save('usno.json', { source: 'U.S. Naval Observatory Astronomical Applications API, rstt/oneday, tz=0 (UT)', retrieved: new Date().toISOString().slice(0, 10), rows: out });
  console.log('usno', out.length);
}
