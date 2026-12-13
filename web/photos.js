// Keep the exact pin in this dialog only. Never use the sky's approximate saved location.
const $ = id => document.getElementById(id);
const valid = ({lat,lng}) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180;
const coordinates = p => p.lat.toFixed(6) + ', ' + p.lng.toFixed(6);
const deg = Math.PI/180;
function distance(a,b) {
  const h = Math.sin((b.lat-a.lat)*deg/2)**2 + Math.cos(a.lat*deg)*Math.cos(b.lat*deg)*Math.sin((b.lng-a.lng)*deg/2)**2;
  return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,h))));
}
function nearby(rows, pin) {
  const list = [];
  for (const row of rows) {
    const p = {lat:Number(row.lat), lng:Number(row.lng)};
    if (!valid(p) || row.lat == null || row.lng == null) continue;
    const meters = distance(pin,p);
    if (meters > 500) continue;
    const src = [row.imageProcUrl,row.imageLthUrl].find(s => typeof s === 'string' && s.startsWith('https://cdn.kartaview.org/'));
    if (!src) continue;
    const date = /^\d{4}-\d\d-\d\d/.exec(row.shotDate)?.[0] || 'Date unknown';
    list.push({ ...p, meters, date, src });
  }
  return list.sort((a,b) => a.meters - b.meters || b.date.localeCompare(a.date));
}

export function openPhotos(start) {
  const modal = $('photos'), scene = $('photoScene'), info = $('photoInfo'), note = $('photoNotice');
  if (modal.open) return;
  const input = $('photoCoords'), locate = $('photoLocate'), steps = $('photoSteps');
  const modes = [...modal.querySelectorAll('[data-photo-mode]')];
  const mapsKey = document.querySelector('meta[name="maps-3d-browser-key"]')?.content.trim();
  const googleButton = modes.find(b => b.dataset.photoMode === 'google');
  googleButton.hidden = !mapsKey;
  const lifetime = new AbortController();
  const listen = (element,type,fn) => element.addEventListener(type,fn,{signal:lifetime.signal});
  let pin = start && valid(start) ? {lat:start.lat,lng:start.lng} : {lat:12.97175,lng:77.59583};
  let mode = 'aerial', revision = 0, request, rows = [], index = 0, timer, locating = 0;
  function clear() {
    revision++;
    clearTimeout(timer);
    request?.abort();
    scene.replaceChildren();
    steps.hidden = true;
    $('streetCredit').hidden = true;
    rows = [];
    info.textContent = '';
  }
  function aerial() {
    // Use Esri's public viewer with its controls and credits, never copy its basemap tiles.
    const url = new URL('https://www.arcgis.com/apps/mapviewer/index.html');
    url.search = new URLSearchParams({
      basemapUrl: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer',
      center: pin.lng.toFixed(6) + ',' + pin.lat.toFixed(6), level: '19', mapOnly: 'true',
    });
    const frame = document.createElement('iframe'), id = revision;
    frame.title = 'Esri World Imagery · zoom or drag to explore rooftops';
    frame.referrerPolicy = 'no-referrer';
    frame.src = url.href;
    info.textContent = 'Loading aerial imagery…';
    frame.onload = () => {
      if (id !== revision) return;
      clearTimeout(timer);
      info.textContent = 'Drag or zoom inside the aerial map. Street photos use the coordinates above.';
    };
    timer = setTimeout(() => { info.textContent = 'The aerial map is taking a while. Check your connection or try Street photos.'; },15000);
    scene.append(frame);
  }
  function photo(i) {
    index = i;
    const item = rows[index], image = new Image();
    steps.hidden = false;
    $('photoPrev').disabled = i === 0;
    $('photoNext').disabled = i === rows.length - 1;
    $('photoFacts').textContent = (i+1) + ' of ' + rows.length + ' · ' + item.meters + ' m from point · ' + item.date;
    image.alt = 'Street photo taken ' + item.meters + ' metres from the selected point';
    image.referrerPolicy = 'no-referrer';
    info.textContent = 'Loading street photo…';
    image.onload = () => { if (image.isConnected) info.textContent = 'Nearby camera position. The photograph may face away from the selected point.'; };
    image.onerror = () => { if (image.isConnected) info.textContent = 'This photo is unavailable. Choose another photo or try Aerial.'; };
    image.src = item.src;
    scene.replaceChildren(image);
  }
  async function street() {
    const id = revision;
    request = new AbortController();
    const url = new URL('https://api.kartaview.org/2.0/photo/');
    url.search = new URLSearchParams({lat:String(+pin.lat.toFixed(6)),lng:String(+pin.lng.toFixed(6)),radius:'500'});
    $('streetCredit').hidden = false;
    info.textContent = 'Looking for KartaView photos within 500 m…';
    timer = setTimeout(() => request.abort(),15000);
    try {
      const response = await fetch(url,{signal:request.signal,referrerPolicy:'no-referrer',credentials:'omit'});
      if (!response.ok) throw Error('Street imagery unavailable');
      const data = await response.json();
      if (revision !== id) return;
      rows = nearby(data.result?.data ?? [], pin);
      if (rows.length) photo(0);
      else info.textContent = 'No street photos found within 500 m. Try Aerial or choose a different point.';
    } catch {
      if (revision === id) info.textContent = 'Could not reach KartaView. Try Aerial or try again later.';
    } finally {
      if (revision === id) clearTimeout(timer);
    }
  }
  async function google3D() {
    const id = revision;
    info.textContent = 'Loading Google 3D imagery…';
    const unavailable = () => {
      if (id === revision) info.textContent = 'Google 3D could not start. Try Aerial or Street photos.';
    };
    timer = setTimeout(unavailable, 18000);
    try {
      const { googleScene } = await import('./google-3d.js');
      if (id !== revision) return;
      await googleScene(mapsKey, scene, pin, () => {
        if (id !== revision) return;
        clearTimeout(timer);
        info.textContent = 'Photographic buildings are available in selected regions. In other areas Google shows imagery over terrain.';
      }, unavailable, () => id === revision);
    } catch { unavailable(); }
  }
  function render() {
    clear();
    input.value = coordinates(pin);
    for (const b of modes) b.setAttribute('aria-pressed',String(b.dataset.photoMode === mode));
    note.textContent = ({street:'KartaView',google:'Google',aerial:'Esri'}[mode]) + ' receives this point. This site doesn’t save it.';
    if (mode === 'google' && mapsKey) google3D();
    else if (mode === 'street') street();
    else aerial();
  }
  function apply(value) {
    if (!valid(value)) {
      note.textContent = 'Enter latitude (−85 to 85), then longitude (−180 to 180), separated by a comma.';
      return;
    }
    pin = value;
    render();
  }
  for (const b of modes) listen(b,'click',() => {
    if (b.hidden) return;
    locating++; locate.disabled = false;
    mode = b.dataset.photoMode; render();
  });
  listen($('photoFind'),'submit',e => {
    e.preventDefault();
    locating++; locate.disabled = false;
    const a = input.value.trim().split(/\s*,\s*|\s+/);
    if (a.length !== 2 || !a.every(n => /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(n))) {
      note.textContent = 'Paste coordinates in latitude, longitude order.'; input.focus(); return;
    }
    apply({lat:Number(a[0]),lng:Number(a[1])});
  });
  listen(locate,'click',() => {
    if (!navigator.geolocation) { note.textContent = 'Location unavailable. Paste coordinates instead.'; return; }
    const token = ++locating;
    locate.disabled = true;
    note.textContent = 'Finding your location…';
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (token !== locating) return;
      locate.disabled = false;
      apply({lat:coords.latitude,lng:coords.longitude});
      note.textContent = 'Device estimate ±' + Math.ceil(coords.accuracy) + ' m · ' + note.textContent;
    },() => {
      if (token !== locating) return;
      locate.disabled = false;
      note.textContent = 'Location unavailable. Paste coordinates instead.';
    },{enableHighAccuracy:true,timeout:12000,maximumAge:0});
  });
  listen($('photoPrev'),'click',() => photo(index-1));
  listen($('photoNext'),'click',() => photo(index+1));
  listen(modal,'keydown',e => {
    e.stopPropagation();
    if (e.target === input || !rows.length) return;
    if (e.key === 'ArrowLeft' && index > 0) photo(index-1);
    if (e.key === 'ArrowRight' && index+1 < rows.length) photo(index+1);
  });
  listen($('photoClose'),'click',() => modal.close());
  listen(modal,'close',() => {
    locating++;
    clear();
    input.value = note.textContent = $('photoFacts').textContent = '';
    lifetime.abort();
  });
  locate.disabled = false;
  modal.showModal();
  render();
}
