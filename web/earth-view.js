// Camera orbits an Earth-fixed coordinate frame. Sun and stellar hour angles follow the selected UTC time.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadCatalogue } from './signal.js';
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
  if (window.heardBoot.slow && !document.body.dataset.skyReady) {
    const { loadIndex } = await import('./start.js');
    return (await loadIndex()).named;
  }
  const { rows, columns: c } = await loadCatalogue();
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
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .05, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = !reduced;
  controls.dampingFactor = .085;
  controls.rotateSpeed = .54;
  controls.zoomSpeed = .8;
  const earth = makeEarth(), stars = starField();
  scene.add(stars, earth.group);

  let playing = false, live = true, elapsed = 0, base = Date.now(), lastSecond, previous = 0;
  let dirty = true, start = null, intro = !reduced, distance, approach, request;
  const slider = $('earthMinute'), play = $('earthPlay'), tools = $('earthTools'), status = $('earthLoading');
  const listeners = new AbortController();
  const listen = (target, type, fn) => target.addEventListener(type, fn, { signal: listeners.signal });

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
  function fit() {
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
    const prior = distance;
    const diameter = Math.min(w * .85, h * .91);
    distance = Math.hypot(1, h / (diameter * Math.tan(camera.fov * degrees / 2)));
    camera.aspect = w / h; camera.updateProjectionMatrix();
    controls.minDistance = 1.19; controls.maxDistance = distance * 2.35;
    if (prior) camera.position.setLength(camera.position.length() * distance / prior);
    render.setPixelRatio(Math.min(devicePixelRatio || 1, 2, 2600 / Math.max(w, h)));
    render.setSize(w,h,false);
    stars.material.uniforms.pixels.value = render.getPixelRatio();
    dirty = true;
  }
  fit(); updateTime();
  const { latDeg, lonDeg } = subSolarPoint(julianDate(new Date(base)));
  const finalLon = lonDeg + 72;
  const latitude = 19 + latDeg * .26;
  vectorAt(latitude, finalLon, camera.position).multiplyScalar(distance);
  controls.update();
  controls.addEventListener('change', () => { dirty = true; });
  controls.addEventListener('start', () => { intro = false; });
  listen(canvas, 'keydown', (e) => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key)) return;
    e.preventDefault();
    intro = false;
    const p = new THREE.Spherical().setFromVector3(camera.position);
    if (e.key === 'ArrowLeft') p.theta -= .13;
    else if (e.key === 'ArrowRight') p.theta += .13;
    else if (e.key === 'ArrowUp') p.phi -= .13;
    else if (e.key === 'ArrowDown') p.phi += .13;
    else p.radius *= e.key === '-' ? 1.14 : .88;
    camera.position.setFromSpherical(p.makeSafe());
    controls.update();
  });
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
      vectorAt(latitude + 8 * approach, finalLon + 26 * approach, camera.position).multiplyScalar(distance * (1 + .48 * approach));
      intro = t < 1;
      dirty = true;
    }
    controls.update();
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
    cancelAnimationFrame(request);
    observer.disconnect(); listeners.abort(); controls.dispose();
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
    stop(); tools.hidden = false;
    fit();
    request = requestAnimationFrame(draw);
  });
}
