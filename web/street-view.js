// Only load the web map after the visitor enters street mode. No API keys or geolocation.
const $ = id => document.getElementById(id);
const libraryPath = './vendor/maplibre-gl@5.24.1/maplibre-gl.';
let loading;
function library() {
  if (!loading) {
    const asset = (type, integrity) => new Promise((resolve, reject) => {
      const element = document.createElement(type === 'js' ? 'script' : 'link');
      if (type === 'js') element.src = libraryPath + type;
      else { element.rel = 'stylesheet'; element.href = libraryPath + type; }
      element.integrity = 'sha384-' + integrity;
      element.crossOrigin = 'anonymous';
      element.onload = resolve;
      element.onerror = () => { element.remove(); reject(Error('Street map library unavailable')); };
      document.head.append(element);
    });
    loading = Promise.all([
      asset('css','uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK'),
      asset('js','nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL'),
    ]).then(() => window.maplibregl).catch(err => { loading = null; throw err; });
  }
  return loading;
}

const vector = layer => ({ source: 'streets', 'source-layer': layer });
const ramp = (...stops) => ['interpolate',['linear'],['zoom'],...stops];
const height = ['coalesce',['get','render_height'],5];
function streetStyle() {
  const roads = ['in',['get','class'],['literal',['motorway','trunk','primary','secondary','tertiary','minor','service','residential','unclassified','street']]];
  const major = ['in',['get','class'],['literal',['motorway','trunk','primary','secondary']]];
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      streets: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      dem: { type: 'raster-dem', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
        encoding: 'terrarium', tileSize: 512, maxzoom: 12 },
      photo: { type: 'raster', tileSize: 256, maxzoom: 14,
        tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg'] },
    },
    terrain: { source: 'dem', exaggeration: 1 },
    light: { anchor: 'map', color: '#fff5df', intensity: .48, position: [1.5, 220, 43] },
    sky: { 'sky-color': '#509bcf', 'horizon-color': '#d8ebf1', 'fog-color': '#dfecf0',
      'sky-horizon-blend': .7, 'horizon-fog-blend': .75, 'fog-ground-blend': .6 },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': '#676f64' } },
      { id: 'imagery', type: 'raster', source: 'photo', paint: {
        'raster-opacity': ramp(13,1,16,.66,19,.28), 'raster-fade-duration': 180 } },
      { id: 'vegetation', type: 'fill', ...vector('landcover'), minzoom: 13,
        filter: ['in',['get','class'],['literal',['wood','grass','farmland','scrub']]],
        paint: { 'fill-color': '#42634a', 'fill-opacity': ramp(13,0,17,.64) } },
      { id: 'water', type: 'fill', ...vector('water'),
        paint: { 'fill-color': '#185572', 'fill-opacity': ramp(11,.2,16,.97) } },
      { id: 'banks', type: 'line', ...vector('transportation'), minzoom: 12, filter: roads,
        paint: { 'line-color': '#333b3f', 'line-width': ramp(12,1,15,4,18,22,20,86) } },
      { id: 'roads', type: 'line', ...vector('transportation'), minzoom: 12, filter: roads,
        paint: { 'line-color': ['case',major,'#e6c58b','#a4acae'],
          'line-width': ramp(12,.5,15,2.5,18,19,20,79) } },
      { id: 'footprints', type: 'fill', ...vector('building'), minzoom: 13,
        paint: { 'fill-color': '#dedace', 'fill-outline-color': '#6e706b', 'fill-opacity': ramp(13,0,14,.92) } },
      { id: 'buildings', type: 'fill-extrusion', ...vector('building'), minzoom: 13,
        paint: { 'fill-extrusion-color': ['interpolate',['linear'],height,0,'#faeed9',35,'#ebeae4',100,'#bed0db',320,'#88b7d5'],
          'fill-extrusion-height': height, 'fill-extrusion-base': ['coalesce',['get','render_min_height'],0],
          'fill-extrusion-vertical-gradient': true, 'fill-extrusion-opacity': ramp(13,0,14,1) } },
      { id: 'names', type: 'symbol', ...vector('transportation_name'), minzoom: 15.6, filter: roads,
        layout: { 'symbol-placement': 'line', 'text-field': ['coalesce',['get','name:en'],['get','name']],
          'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-pitch-alignment': 'viewport', 'symbol-spacing': 670 },
        paint: { 'text-color': '#fffdf4', 'text-halo-color': '#192a33', 'text-halo-width': 1.5, 'text-opacity': ramp(15.6,0,16.3,.95,18,.9,19,.6) } },
    ],
  };
}

export function openStreets(view, reduced, back) {
  const shell = $('streetView'), host = $('streetHost'), select = $('streetPlace');
  const output = $('streetStatus'), point = $('streetPoint');
  const places = {
    origin: { center: [view.lon,view.lat], zoom: 15.7, bearing: 0, pitch: 58 },
    bengaluru: { center: [77.59583,12.97175], zoom: 16.1, bearing: -28, pitch: 62 },
    manhattan: { center: [-74.0088,40.7093], zoom: 15.1, bearing: 22, pitch: 64 },
    matterhorn: { center: [7.6586,45.9764], zoom: 12.2, bearing: -146, pitch: 67 },
  };
  const listeners = new AbortController();
  const click = (id, fn) => $(id).addEventListener('click',fn,{ signal: listeners.signal });
  let map, closed = false, failures = new Set();
  // Before the first elevation tiles arrive, close zoom can put the camera
  // underground. Keep the requested zoom until the new terrain is ready.
  let waitingForTerrain = true, pendingZoom = null;
  function zoomBy(step) {
    if (!waitingForTerrain) { map.zoomTo(map.getZoom() + step, { duration }); return; }
    pendingZoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), (pendingZoom ?? map.getZoom()) + step));
    output.textContent = 'Loading terrain… Zoom will follow.';
    readout();
  }
  function finishTerrain() {
    waitingForTerrain = false;
    const zoom = pendingZoom;
    pendingZoom = null;
    if (zoom !== null) map.zoomTo(zoom, { duration });
  }
  const duration = reduced ? 0 : 420;
  shell.hidden = false;
  host.replaceChildren();
  shell.querySelector('.street-imagery').replaceChildren(...[...document.querySelector('.earth-credit').childNodes].map(n => n.cloneNode(true)));
  select.value = 'origin'; select.disabled = true;
  output.textContent = 'Loading terrain and streets…';
  point.textContent = '';
  $('streetBack').focus({ preventScroll: true });
  click('streetBack', back);
  let timeout, pinch = 0;
  function startTerrain() {
    clearTimeout(timeout);
    waitingForTerrain = true;
    pendingZoom = null;
    pinch = 0;
    $('streetIn').disabled = $('streetOut').disabled = false;
    timeout = setTimeout(() => {
      if (map) finishTerrain();
      output.textContent = 'The map is taking longer than expected. You can return to Earth.';
    }, 15000);
  }
  startTerrain();
  function readout() {
    const c = map.getCenter().wrap(), alt = map.queryTerrainElevation(c);
    const coords = c.lat.toFixed(5) + '°, ' + c.lng.toFixed(5) + '°';
    point.textContent = coords + (!waitingForTerrain && Number.isFinite(alt) && !failures.has('dem') ? '  ·  ~' + Math.round(alt).toLocaleString('en') + ' m elevation' : '');
    $('streetTilt').textContent = map.getPitch() < 5 ? '3D' : '2D';
    const zoom = pendingZoom ?? map.getZoom();
    $('streetIn').disabled = zoom >= map.getMaxZoom() - .01;
    $('streetOut').disabled = zoom <= map.getMinZoom() + .01;
  }
  function describe() {
    if (failures.size) {
      const label = { dem: 'terrain', streets: 'streets', photo: 'imagery' };
      output.textContent = 'Some data unavailable · ' + [...failures].map(key => label[key] || 'map layer').join(', ');
    } else if (map.getPitch() < 5) output.textContent = 'Overhead view · Select 3D to tilt';
    else if (map.getZoom() < 13.5) output.textContent = 'Terrain at true scale · Zoom closer for buildings';
    else if (!map.queryRenderedFeatures({ layers: ['buildings'] }).length) output.textContent = 'No mapped buildings in view · Try a place above';
    else output.textContent = 'Mapped buildings · Some heights are estimates';
  }
  library().then(gl => {
    if (closed) return;
    map = new gl.Map({
      container: host, style: streetStyle(), ...places.origin, minZoom: 9, maxZoom: 19.5, maxPitch: 78,
      attributionControl: false, renderWorldCopies: true, canvasContextAttributes: { antialias: true },
      pixelRatio: Math.min(1.6, devicePixelRatio), maxTileCacheSize: 80, fadeDuration: reduced ? 0 : 200,
    });
    map.getCanvas().setAttribute('aria-label','Street map. Drag to move, right-drag to tilt or rotate. Use arrows and plus or minus to navigate.');
    // Defer wheel, keyboard and pinch zoom during the same short interval.
    // Leave navigation to MapLibre as soon as the elevation is known.
    map.on('wheel', event => {
      if (!waitingForTerrain) return;
      event.preventDefault();
      const wheel = event.originalEvent;
      zoomBy(-wheel.deltaY * (wheel.deltaMode ? 1 / 3 : .01));
    });
    const capture = { capture:true, passive:false, signal:listeners.signal };
    host.addEventListener('keydown', event => {
      if (!waitingForTerrain || !['+', '=', '-'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      zoomBy(event.key === '-' ? -1 : 1);
    }, capture);
    function pinchZoom(event) {
      const [a,b] = event.touches;
      if (!waitingForTerrain || !b) { pinch = 0; return; }
      event.preventDefault();
      event.stopPropagation();
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (event.type === 'touchmove' && pinch && distance) zoomBy(Math.log2(distance / pinch));
      pinch = distance;
    }
    host.addEventListener('touchstart', pinchZoom, capture);
    host.addEventListener('touchmove', pinchZoom, capture);
    map.on('error', e => {
      if (e.sourceId === 'dem') { clearTimeout(timeout); finishTerrain(); }
      failures.add(e.sourceId || 'style');
      describe();
    });
    map.on('idle', () => {
      clearTimeout(timeout);
      if (waitingForTerrain) finishTerrain();
      readout();
      describe();
    });
    map.on('moveend', readout);
    map.on('pitchend', () => {
      if (map.getLayer('buildings')) map.setLayoutProperty('buildings','visibility',map.getPitch() < 5 ? 'none' : 'visible');
    });
    select.disabled = false;
    select.addEventListener('change', () => {
      startTerrain();
      failures.clear();
      output.textContent = 'Loading terrain and streets…';
      map.jumpTo(places[select.value]);
    },{ signal: listeners.signal });
    click('streetIn', () => zoomBy(1));
    click('streetOut', () => zoomBy(-1));
    click('streetLeft', () => map.rotateTo(map.getBearing()-30,{duration}));
    click('streetRight', () => map.rotateTo(map.getBearing()+30,{duration}));
    click('streetTilt', () => map.easeTo({pitch:map.getPitch()<5 ? 62 : 0,duration}));
  }).catch(() => {
    if (closed) return;
    clearTimeout(timeout);
    output.textContent = 'Street view unavailable. Return to Earth and try again when connected.';
  });
  return () => {
    closed = true;
    clearTimeout(timeout);
    listeners.abort();
    const center = map?.getCenter().wrap();
    map?.remove();
    shell.hidden = true;
    return center;
  };
}
