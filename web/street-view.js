// Only load the web map after the visitor enters street mode. No API keys or geolocation.
import { wheelGap, wheelPixels, wheelThreshold } from './earth-nav.js';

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
    ]).then(() => {
      window.maplibregl.addProtocol('heard-dem', terrainTile);
      return window.maplibregl;
    }).catch(err => { loading = null; throw err; });
  }
  return loading;
}

const demMaxZoom = 12;
const demSize = 512;
let seaLevel;
async function terrainTile({ url }, { signal }) {
  // At our capped zooms Mapterhorn omits open-ocean tiles. Give MapLibre
  // actual ground to sample instead of waiting for an absent tile or parent.
  const response = await fetch('https://tiles.mapterhorn.com' + new URL(url).pathname, {
    signal: AbortSignal.any?.([signal, AbortSignal.timeout(12000)]) ?? signal,
  });
  if (response.status === 404) {
    if (!seaLevel) {
      seaLevel = document.createElement('canvas');
      seaLevel.width = seaLevel.height = demSize;
      const ctx = seaLevel.getContext('2d');
      ctx.fillStyle = '#800000'; // Terrarium: 128 * 256 + 0 + 0 / 256 - 32768 = 0 m.
      ctx.fillRect(0, 0, demSize, demSize);
    }
    // Each tile needs its own bitmap because MapLibre transfers it to a worker.
    return { data: await createImageBitmap(seaLevel) };
  }
  if (!response.ok) throw Error('Terrain tile HTTP ' + response.status);
  return { data: await response.arrayBuffer(), cacheControl: response.headers.get('Cache-Control'),
    expires: response.headers.get('Expires') };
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
      dem: { type: 'raster-dem', tiles: ['heard-dem://mapterhorn/{z}/{x}/{y}.webp'],
        encoding: 'terrarium', tileSize: demSize, maxzoom: demMaxZoom },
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

export function openStreets(view, entryZoom, reduced, back) {
  const opened = performance.now();
  const shell = $('streetView'), host = $('streetHost'), select = $('streetPlace');
  const output = $('streetStatus'), point = $('streetPoint');
  const places = {
    origin: { center: [view.lon,view.lat], zoom: entryZoom, bearing: 0, pitch: 58 },
    bengaluru: { center: [77.59583,12.97175], zoom: 16.1, bearing: -28, pitch: 62 },
    manhattan: { center: [-74.0088,40.7093], zoom: 15.1, bearing: 22, pitch: 64 },
    matterhorn: { center: [7.6586,45.9764], zoom: 12.2, bearing: -146, pitch: 67 },
  };
  const listeners = new AbortController();
  const click = (id, fn) => $(id).addEventListener('click',fn,{ signal: listeners.signal });
  let map, closed = false, failures = new Set();
  // Only defer input for three seconds. A later DEM still has to align
  // the camera with the ground before we apply the requested tilt.
  let deferZoom, needsGround, finerGround, pendingPitch, pendingZoom;
  const atMinimum = () => map.getZoom() <= map.getMinZoom() + .01 && (pendingZoom ?? map.getZoom()) <= map.getMinZoom() + .01;
  function zoomBy(step) {
    if (!deferZoom) { map.zoomTo(map.getZoom() + step, { duration }); return; }
    pendingZoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() + 2, (pendingZoom ?? map.getZoom()) + step));
    output.textContent = 'Loading terrain… Zoom will follow.';
    readout();
  }
  function finishTerrain() {
    if (closed || !needsGround || map.isMoving()) return;
    clearTimeout(timeout);
    needsGround = deferZoom = false;
    // After an earlier ease, the camera can still be at sea level. Re-sample
    // the loaded DEM before tilting. Omit zoom so MapLibre uses its integer
    // tile level for the lookup, even at fractional camera zooms like 12.2.
    map.jumpTo({ center: map.getCenter() });
    const zoom = pendingZoom ?? map.getZoom(), pitch = pendingPitch ?? map.getPitch();
    pendingZoom = pendingPitch = null;
    if (zoom !== map.getZoom() || pitch !== map.getPitch()) {
      if (reduced) map.jumpTo({ zoom, pitch, elevation: map.getCenterElevation() });
      else map.easeTo({ zoom, pitch, duration });
    }
    readout();
    describe();
  }
  function refineGround() {
    if (closed || !finerGround || needsGround || map.isMoving()) return;
    finerGround = false;
    // Tilting can request a finer DEM. Align with its surface once, without
    // interrupting a gesture or treating a missing tile's zero as new ground.
    const elevation = map.queryTerrainElevation(map.getCenter());
    if (Number.isFinite(elevation) && elevation !== 0 && Math.abs(elevation - map.getCenterElevation()) > .5) {
      map.setCenterElevation(elevation);
    }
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
  let timeout, pinch = 0, exitPinch = 0;
  function startTerrain(place) {
    clearTimeout(timeout);
    needsGround = deferZoom = true;
    finerGround = false;
    pendingPitch = place.pitch;
    pendingZoom = null;
    pinch = exitPinch = 0;
    $('streetIn').disabled = $('streetOut').disabled = false;
    timeout = setTimeout(() => {
      // Allow zoom after three seconds, but keep the camera overhead and
      // still register the destination elevation when a slow tile arrives.
      deferZoom = false;
      const zoom = pendingZoom;
      pendingZoom = null;
      if (zoom !== null) map.jumpTo({ zoom });
      readout();
      describe();
    }, 3000);
  }
  function readout() {
    const c = map.getCenter().wrap(), alt = map.queryTerrainElevation(c);
    const coords = c.lat.toFixed(5) + '°, ' + c.lng.toFixed(5) + '°';
    point.textContent = coords + (!needsGround && Number.isFinite(alt) && !failures.has('dem') ? '  ·  ~' + Math.round(alt).toLocaleString('en') + ' m elevation' : '');
    $('streetTilt').textContent = map.getPitch() < 5 ? '3D' : '2D';
    const zoom = pendingZoom ?? map.getZoom();
    $('streetIn').disabled = zoom >= map.getMaxZoom() - .01;
    $('streetOut').title = atMinimum() ? 'Return to Earth' : 'Zoom out';
    $('streetOut').setAttribute('aria-label', $('streetOut').title);
  }
  function describe() {
    if (failures.size) {
      const label = { dem: 'terrain', streets: 'streets', photo: 'imagery' };
      output.textContent = 'Some data unavailable · ' + [...failures].map(key => label[key] || 'map layer').join(', ');
    } else if (needsGround) output.textContent = 'Waiting for terrain · Zoom available';
    else if (map.getPitch() < 5) output.textContent = 'Overhead view · Select 3D to tilt';
    else if (map.getZoom() < 13.5) output.textContent = 'Terrain at true scale · Zoom closer for buildings';
    else if (!map.getLayer('buildings') || !map.isSourceLoaded('streets')) output.textContent = 'Loading streets…';
    else if (!map.queryRenderedFeatures({ layers: ['buildings'] }).length) output.textContent = 'No mapped buildings in view · Try a place above';
    else output.textContent = 'Mapped buildings · Some heights are estimates';
  }
  // Capture from the instant of entry, including while the library downloads.
  // Keep a whole incoming wheel burst out of MapLibre, even past the grace period.
  const capture = { capture:true, passive:false, signal:listeners.signal };
  let lastWheel = -Infinity, ignoreWheel = false, exitDelta = null;
  function consume(e) { e.preventDefault(); e.stopPropagation(); }
  shell.addEventListener('wheel', e => {
    const now = e.timeStamp;
    const fresh = now - lastWheel >= wheelGap;
    lastWheel = now;
    const delta = wheelPixels(e, host.clientHeight);
    if (fresh) {
      ignoreWheel = now < opened + 400 || !map;
      exitDelta = !ignoreWheel && delta > 0 && atMinimum() ? 0 : null;
    }
    if (ignoreWheel || !map) { consume(e); return; }
    if (delta <= 0) exitDelta = null;
    if (delta > 0 && atMinimum()) {
      consume(e);
      if (exitDelta != null && (exitDelta += delta) >= wheelThreshold(e)) back();
      return;
    }
    if (!deferZoom) return;
    consume(e);
    const mouseWheel = !e.ctrlKey && (e.deltaMode !== 0 || Math.abs(delta) >= 40);
    zoomBy(-delta / (mouseWheel ? 450 : 100));
  }, capture);
  host.addEventListener('keydown', e => {
    if (!map || !['+', '=', '-'].includes(e.key)) return;
    if (e.key === '-' && atMinimum()) {
      consume(e);
      if (!e.repeat) back();
    } else if (deferZoom) {
      consume(e);
      zoomBy(e.key === '-' ? -1 : 1);
    }
  }, capture);
  function pinchZoom(e) {
    const [a,b] = e.targetTouches;
    if (!map || !b) { pinch = exitPinch = 0; return; }
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (e.type === 'touchstart') {
      pinch = distance;
      exitPinch = atMinimum() ? distance : 0;
    }
    // A touch already on the globe never started a pinch on this map.
    if (!pinch) { consume(e); return; }
    if (distance > pinch) exitPinch = 0;
    if (exitPinch && distance < exitPinch * .94 && atMinimum()) {
      consume(e); back(); return;
    }
    if (deferZoom) {
      consume(e);
      if (distance && e.type === 'touchmove') zoomBy(Math.log2(distance / pinch));
    }
    pinch = distance;
  }
  for (const type of ['touchstart','touchmove','touchend','touchcancel']) host.addEventListener(type,pinchZoom,capture);

  library().then(gl => {
    if (closed) return;
    map = new gl.Map({
      container: host, style: streetStyle(), ...places.origin, pitch: 0,
      minZoom: 9, maxZoom: 19.5, maxPitch: 78,
      attributionControl: false, renderWorldCopies: true, canvasContextAttributes: { antialias: true },
      pixelRatio: Math.min(1.6, devicePixelRatio), maxTileCacheSize: 80, fadeDuration: reduced ? 0 : 200,
    });
    map.getCanvas().setAttribute('aria-label','Street map. Drag to move, right-drag to tilt or rotate. Use arrows and plus or minus to navigate.');
    startTerrain(places.origin);
    map.on('sourcedata', e => {
      if (e.sourceId !== 'dem' || !e.tile?.tileID) return;
      const request = timeout;
      map.once('render', () => {
        if (closed || request !== timeout) return;
        // A neighbour or a coarse parent may arrive first. Allow the centre
        // tile to unlock zoom without waiting for any unrelated layers.
        const id = e.tile.tileID.canonical;
        const c = gl.MercatorCoordinate.fromLngLat(map.getCenter().wrap());
        const n = 2 ** id.z;
        const atCentre = e.tile.dem && id.z === demMaxZoom &&
          Math.floor(c.x * n) === id.x && Math.floor(c.y * n) === id.y;
        if (needsGround) {
          if (atCentre || map.isSourceLoaded('dem')) finishTerrain();
        } else if (atCentre) {
          finerGround = true;
          refineGround();
        }
      });
    });
    map.on('error', e => {
      failures.add(e.sourceId || 'style');
      if (e.sourceId === 'dem') readout();
      describe();
    });
    map.on('idle', () => {
      // Cached destinations may not emit a new tile event.
      if (needsGround && map.isSourceLoaded('dem')) finishTerrain();
      refineGround();
      readout();
      describe();
    });
    map.on('moveend', () => {
      refineGround();
      readout();
      if (!deferZoom) describe();
    });
    map.on('pitchend', () => {
      if (map.getLayer('buildings')) map.setLayoutProperty('buildings','visibility',map.getPitch() < 5 ? 'none' : 'visible');
    });
    select.disabled = false;
    select.addEventListener('change', () => {
      const place = places[select.value];
      startTerrain(place);
      failures.clear();
      output.textContent = 'Loading terrain and streets…';
      map.jumpTo({ ...place, pitch: 0 });
    },{ signal: listeners.signal });
    click('streetIn', () => zoomBy(1));
    click('streetOut', () => atMinimum() ? back() : zoomBy(-1));
    $('streetOut').addEventListener('keydown', e => {
      if (e.repeat && e.key === 'Enter') e.preventDefault();
    }, { signal: listeners.signal });
    click('streetLeft', () => map.rotateTo(map.getBearing()-30,{duration}));
    click('streetRight', () => map.rotateTo(map.getBearing()+30,{duration}));
    click('streetTilt', () => {
      pendingPitch = null;
      map.easeTo({pitch:map.getPitch()<5 ? 62 : 0,duration});
    });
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
    const zoom = map?.getZoom();
    map?.remove();
    shell.hidden = true;
    return center && { lat: center.lat, lng: center.lng, zoom };
  };
}
