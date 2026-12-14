// Camera orbits an Earth-fixed coordinate frame. Sun and stellar hour angles follow the selected UTC time.
import * as THREE from 'three';
import { navigation, streetZoom, globeHeight } from './earth-nav.js';
import { satelliteLayer } from './earth-tiles.js';
import { openStreets } from './street-view.js';
import { currentCatalogue } from './signal.js';
import { julianDate } from './astro.js';
import { gmstDeg, subSolarPoint } from './solar.js';
import { makeEarth, vectorAt } from './earth.js';

const $ = (id) => document.getElementById(id);
const degrees = Math.PI / 180;
const formatAngle = (deg, positive, negative) => Math.abs(deg).toFixed(1) + '°' + (deg < 0 ? negative : positive);

function field(named) {
  const points = [], brightness = [];
  const v = new THREE.Vector3();
  for (const star of named) {
    if (!Number.isFinite(star.mag) || star.mag > 6.5) continue;
    vectorAt(star.dec, star.ra, v).multiplyScalar(60);
    points.push(v.x, v.y, v.z);
    brightness.push(Math.max(.19, Math.min(1, Math.pow(10, -.116 * star.mag))));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('light', new THREE.Float32BufferAttribute(brightness, 1));
  return geo;
}

function starField() {
  return new THREE.Points(field([]), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { pixels: { value: 1 } },
    vertexShader: `
      attribute float light;
      uniform float pixels;
      varying float v;
      void main(){
        v=light;
        gl_PointSize=pixels*(3.3+light*6.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying float v;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.8,.88,1.,v*(exp(-80.*d*d)+.23*exp(-13.*d*d)));
      }`,
  }));
}

async function backgroundStars() {
  const catalogue = currentCatalogue();
  if (!catalogue) {
    // Keep the two source licences separate, just like the full catalogue.
    const [base, hyg] = await Promise.all(['bright-stars', 'bright-stars-hyg'].map(async name => {
      const response = await fetch('data/' + name + '.json');
      if (!response.ok) throw Error('Star field unavailable');
      return response.json();
    }));
    return base.map((row, i) => {
      const h = hyg[i];
      return { ra: h?.[0] ?? row[0], dec: h?.[1] ?? row[1], mag: h?.[2] ?? row[2] };
    });
  }
  const { rows, columns: c } = catalogue;
  const sky = [];
  for (const row of rows) {
    const mag = row[c.mag] ?? (row[c.g] == null ? Infinity : row[c.g] + .4);
    if (mag <= 6.5) sky.push({ ra: row[c.ra], dec: row[c.dec], mag });
  }
  return sky;
}

export function viewEarth() {
  const dialog = $('earthViewer'), stage = dialog.querySelector('.earth-stage');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const render = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  const canvas = render.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Earth. Use arrow keys to orbit, plus and minus to zoom.');
  stage.appendChild(canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .00005, 100);
  const earth = makeEarth(), stars = starField();
  scene.add(stars, earth.group);

  let playing = false, live = true, elapsed = 0, base = Date.now(), lastSecond, previous = 0;
  let dirty = true, start = null, intro = !reduced, distance, approach, request;
  const slider = $('earthMinute'), play = $('earthPlay'), tools = $('earthTools'), status = $('earthLoading');
  const listeners = new AbortController();
  const listen = (target, type, fn) => target.addEventListener(type, fn, { signal: listeners.signal, passive: false });

  function stop() {
    playing = false;
    play.textContent = elapsed > 0 && elapsed < 1440 ? 'Resume' : 'Play 24 hours';
  }
  function setPressed(button, enabled) {
    button.setAttribute('aria-pressed', String(enabled));
    dirty = true;
  }
  for (const [key, id] of [['lights','earthCities'],['clouds','earthClouds']]) {
    const button = $(id);
    setPressed(button, true);
    listen(button, 'click', () => {
      const on = button.getAttribute('aria-pressed') !== 'true';
      earth.uniforms[key].value = on ? 1 : 0;
      setPressed(button, on);
    });
  }
  function updateTime() {
    const ms = live ? Date.now() : base + elapsed * 60000;
    const second = Math.floor(ms / 1000);
    if (second === lastSecond) return;
    lastSecond = second;
    const date = new Date(ms), jd = julianDate(date);
    const sun = earth.illuminate(jd);
    stars.rotation.y = -gmstDeg(jd) * degrees;
    const stamp = date.toISOString().slice(0,16).replace('T',' ') + ' UTC';
    if ($('earthTime').textContent !== stamp) $('earthTime').textContent = stamp;
    $('earthOverhead').textContent = 'Sun overhead · ' + formatAngle(sun.latDeg,'N','S') + ' ' + formatAngle(sun.lonDeg,'E','W');
    slider.value = String(Math.round(elapsed));
    slider.setAttribute('aria-valuetext', stamp);
    dirty = true;
  }
  listen(slider, 'input', () => {
    if (live) base = Date.now();
    live = false; elapsed = +slider.value; stop(); updateTime();
  });
  listen(play, 'click', () => {
    if (playing) { stop(); return; }
    if (live || elapsed >= 1440) { base = Date.now(); elapsed = 0; }
    playing = true; live = false; play.textContent = 'Pause';
  });
  listen($('earthNow'), 'click', () => {
    elapsed = 0; live = true; stop(); updateTime();
  });
  const view = { lat: 0, lon: 0, h: 1 };
  let changed = true, detail = false, offline = false;
  let leaveStreets, returnFocus;
  const nav = navigation(canvas, camera, view, listen, () => { changed = true; intro = false; }, reduced, enterStreets, () => layer.retry());
  const streetButtons = dialog.querySelectorAll('[data-streets]');
  for (const button of streetButtons) listen(button,'click',enterStreets);
  function enterStreets() {
    if (leaveStreets || Math.abs(view.lat) >= 85) return;
    returnFocus = document.activeElement;
    intro = false;
    stop();
    clearTimeout(announcement);
    const zoom = streetZoom(view, camera.fov, canvas.clientHeight);
    nav.suspend();
    offline = false;
    nav.offline(false);
    layer.hide();
    cancelAnimationFrame(request);
    dialog.setAttribute('data-street','');
    leaveStreets = openStreets(view, zoom, reduced, returnFromStreets);
  }
  function returnFromStreets() {
    const center = leaveStreets();
    leaveStreets = null;
    dialog.removeAttribute('data-street');
    if (center) {
      view.lat = center.lat; view.lon = center.lng;
      view.h = globeHeight(center.lat, center.zoom, camera.fov, canvas.clientHeight);
    }
    fit();
    place();
    (returnFocus?.getClientRects().length ? returnFocus : canvas).focus({ preventScroll: true });
    previous = 0;
    request = requestAnimationFrame(draw);
  }
  listen(dialog, 'cancel', e => {
    if (leaveStreets) { e.preventDefault(); returnFromStreets(); }
  });
  const resolution = $('earthResolution');
  const layer = satelliteLayer(scene, () => { dirty = true; }, state => {
    if (offline !== (state === 'offline')) {
      offline = state === 'offline';
      nav.offline(offline);
      nav.buttons();
    }
    const text = {
      loading: 'Loading satellite imagery…',
      ready: 'Daylight mosaic · Sentinel-2, 2025 · 10 m source imagery',
      partial: 'Some tiles unavailable · Lower resolution in places',
      offline: 'Satellite tiles unavailable · Zoom in to retry',
    }[state];
    if (resolution.textContent !== text) resolution.textContent = text;
  }, reduced);
  listen(window, 'online', layer.retry);
  listen(window, 'offline', layer.retry);
  function fit() {
    if (leaveStreets) return;
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
    const prior = distance;
    const diameter = Math.min(w * .85, h * .91);
    distance = Math.hypot(1, h / (diameter * Math.tan(camera.fov * degrees / 2)));
    camera.aspect = w / h; camera.updateProjectionMatrix();
    render.setPixelRatio(Math.min(devicePixelRatio || 1, 2, 2600 / Math.max(w, h)));
    render.setSize(w,h,false);
    stars.material.uniforms.pixels.value = render.getPixelRatio();
    if (!prior || !detail && Math.abs(view.h - prior + 1) < .001) view.h = distance - 1;
    nav.fit(distance - 1);
    changed = true;
  }
  fit(); updateTime();
  const { latDeg, lonDeg } = subSolarPoint(julianDate(new Date(base)));
  const finalLon = (lonDeg + 72 + 540) % 360 - 180;
  const latitude = 19 + latDeg * .26;
  view.lat = latitude; view.lon = finalLon;
  let lastAltitude, announcement, lastSpoken = -Infinity;
  const altitude = h => '~' + (h * 6371).toLocaleString('en', { maximumFractionDigits: h < .002 ? 1 : 0 }) + ' km up';
  function place() {
    if (!intro && lastAltitude != null && lastAltitude !== view.h) {
      clearTimeout(announcement);
      announcement = setTimeout(() => {
        $('earthZoomLive').textContent = 'About ' + altitude(view.h).slice(1);
        lastSpoken = performance.now();
      }, Math.max(300, 1000 - (performance.now() - lastSpoken)));
    }
    lastAltitude = view.h;
    vectorAt(view.lat, view.lon, camera.position).multiplyScalar(1 + view.h);
    camera.lookAt(0,0,0);
    nav.buttons();
    for (const button of streetButtons) {
      button.disabled = Math.abs(view.lat) >= 85;
      button.title = button.disabled ? '3D streets are available between 85° S and 85° N' : 'Explore terrain and mapped buildings here';
    }
    earth.setDaylight(1 - THREE.MathUtils.smoothstep(view.h, .6, .8));
    if (detail !== (view.h < .6)) {
      detail = !detail;
      dialog.toggleAttribute('data-detail',detail);
      $('earthDetail').hidden = !detail;
      if (detail) stop();
      else {
        layer.hide();
        offline = false;
        nav.offline(false);
      }
    }
    if (detail) {
      const angle = (d, a, b) => Math.abs(d).toFixed(5) + '°' + (d < 0 ? b : a);
      $('earthCoords').textContent = angle(view.lat,'N','S') + '  ' + angle(view.lon,'E','W') + ' · ' + altitude(view.h);
      layer.update(camera, Math.min(canvas.height, canvas.clientHeight * 1.35));
    }
    changed = false;
    dirty = true;
  }
  listen(dialog, 'keydown', (e) => e.stopPropagation());
  const observer = new ResizeObserver(fit);
  observer.observe(stage);

  function draw(time) {
    const dt = previous ? Math.max(0, Math.min(.1,(time - previous) / 1000)) : 0;
    previous = time;
    if (playing) {
      elapsed = Math.min(1440, elapsed + dt * 48);
      if (elapsed >= 1440) stop();
    }
    updateTime();
    if (intro) {
      start ??= time;
      const t = Math.min(1, (time - start) / 2300);
      approach = (1 - t) ** 3;
      view.lat = latitude + 8 * approach;
      view.lon = (finalLon + 26 * approach + 540) % 360 - 180;
      view.h = distance * (1 + .48 * approach) - 1;
      intro = t < 1;
      changed = true;
    }
    nav.tick(dt);
    if (changed) place();
    layer.animate(dt);
    if (dirty) {
      stars.position.copy(camera.position);
      render.render(scene, camera);
      dirty = false;
    }
    request = requestAnimationFrame(draw);
  }

  let disposed = false;
  // Texture rendering may proceed while the star catalogue downloads.
  backgroundStars().then((sky) => {
    if (disposed) return;
    stars.geometry.dispose();
    stars.geometry = field(sky);
    dirty = true;
  }).catch(() => { /* Earth is usable without background stars. */ });
  function destroy() {
    disposed = true;
    clearTimeout(announcement);
    $('earthZoomLive').textContent = '';
    leaveStreets?.();
    dialog.removeAttribute('data-street');
    cancelAnimationFrame(request);
    observer.disconnect(); listeners.abort(); layer.dispose();
    dialog.removeAttribute('data-detail');
    $('earthDetail').hidden = $('earthNav').hidden = true;
    stars.geometry.dispose(); stars.material.dispose(); earth.dispose();
    render.dispose(); render.forceContextLoss(); canvas.remove();
    tools.hidden = true;
  }
  listen(dialog, 'close', destroy);
  listen(canvas, 'webglcontextlost', () => {
    if (!disposed) { destroy(); status.textContent = 'The graphics connection was lost. Close this view to return.'; }
  });
  earth.ready.then(([day, night, clouds]) => {
    if (disposed) return;
    if (!day) {
      destroy();
      status.textContent = 'The Earth image did not load. Close this view and try again when connected.';
      return;
    }
    $('earthClouds').hidden = !clouds;
    $('earthCities').hidden = !night;
    status.textContent = '';
    stop(); tools.hidden = $('earthNav').hidden = false;
    fit();
    request = requestAnimationFrame(draw);
  });
}
