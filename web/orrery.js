// The solid look of the Planets view: lit globes with their real surface maps, Earth drawn from the real coastlines, a burning Sun, Saturn's rings,
// the catalogue's own stars behind, orbit trails that fade behind each planet, and a camera that flies to the one you tap.
// Positions and orbits are the real ones (app.js passes them in); the globes themselves are far bigger than true scale, or they could not be seen at all.
import * as THREE from 'three';

const DEG = Math.PI / 180;
export const GLOBE_PX = { Mercury: 5, Venus: 8, Earth: 8.5, Mars: 6.5, Jupiter: 17, Saturn: 14, Uranus: 11, Neptune: 11 }; // radius on screen, in CSS pixels, in the overview
const TILT = { Mercury: 0, Venus: 177, Earth: 23.4, Mars: 25.2, Jupiter: 3.1, Saturn: 26.7, Uranus: 97.8, Neptune: 28.3 };    // axis tilt, degrees
const SPIN = { Mercury: 0.05, Venus: -0.04, Earth: 0.25, Mars: 0.24, Jupiter: 0.5, Saturn: 0.46, Uranus: -0.35, Neptune: 0.36 }; // radians per second: a gentle turning, not the true rate
const AIR = { Venus: [1, 0.85, 0.55], Earth: [0.4, 0.65, 1], Mars: [0.9, 0.55, 0.4], Jupiter: [0.85, 0.75, 0.6], Saturn: [0.9, 0.82, 0.6], Uranus: [0.6, 0.9, 0.95], Neptune: [0.4, 0.55, 1] };
const TRAIL = { Mercury: 0xb5b1a8, Venus: 0xe8cf9a, Earth: 0x6fa8ff, Mars: 0xd8774f, Jupiter: 0xd9b48a, Saturn: 0xe3d3a1, Uranus: 0x9fd6e0, Neptune: 0x6f8cff };
// How big a globe is drawn: its overview size, shrunk where the inner planets crowd the Sun, and grown when it is the one in focus.
export const globeRadiusPx = (base, sunDistPx, grow = 0, focusPx = 90) => { const crowded = Math.min(base, Math.max(2.2, sunDistPx * 0.3)); return crowded + (focusPx - crowded) * grow; };

const vert = 'varying vec3 vN, vP; varying vec2 vUv; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const globeFrag = 'uniform sampler2D uMap; uniform vec3 uSun, uAir; uniform float uHas; varying vec3 vN, vP; varying vec2 vUv; void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float d = dot(n, uSun); float day = smoothstep(-0.18, 0.35, d); vec3 base = uHas > 0.5 ? texture2D(uMap, vUv).rgb : uAir * 0.7; float mu = max(dot(n, v), 0.0); vec3 c = base * (0.09 + 1.08 * max(d, 0.0) * 0.85 + 0.16 * day) * (0.62 + 0.38 * pow(mu, 0.4)); float rim = pow(1.0 - mu, 2.6); c += uAir * rim * (0.12 + 0.75 * day); gl_FragColor = vec4(c, 1.0); }';
const sunFrag = 'uniform float uTime; varying vec3 vN, vP; varying vec2 vUv; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); } float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x), mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x), f.y), mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x), mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x), f.y), f.z); } void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float mu = max(dot(n, v), 0.0); vec3 q = n * 6.0; float g = vn(q + uTime * 0.15) * 0.55 + vn(q * 2.7 - uTime * 0.22) * 0.3 + vn(q * 6.0 + uTime * 0.3) * 0.15; vec3 c = mix(vec3(1.0, 0.55, 0.12), vec3(1.0, 0.96, 0.72), smoothstep(0.25, 0.78, g)); c *= 0.72 + 0.45 * pow(mu, 0.5); c += vec3(1.0, 0.5, 0.15) * pow(1.0 - mu, 2.0) * 0.5; gl_FragColor = vec4(c, 1.0); }';

function radial(stops) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [o, col] of stops) r.addColorStop(o, col); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
function ringTexture() { // Saturn's rings seen face on: the faint C ring, the bright B ring, the Cassini gap, the A ring with the narrow Encke gap
  const c = document.createElement('canvas'); c.width = 512; c.height = 4; const g = c.getContext('2d'), span = (a, b, col) => { g.fillStyle = col; g.fillRect(((a - 1.24) / (2.27 - 1.24)) * 512, 0, ((b - a) / (2.27 - 1.24)) * 512, 4); };
  span(1.24, 1.53, 'rgba(150,135,110,.22)'); span(1.53, 1.95, 'rgba(226,208,168,.92)'); span(1.66, 1.70, 'rgba(180,160,125,.6)'); span(2.03, 2.27, 'rgba(205,190,158,.72)'); span(2.21, 2.222, 'rgba(0,0,0,0)');
  g.clearRect(((2.21 - 1.24) / 1.03) * 512, 0, 6, 4); return new THREE.CanvasTexture(c);
}
export function earthTexture(rings) { // Earth from the real coastlines (rings of lon,lat pairs): ocean, land coloured by latitude, ice at the poles
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const sea = g.createLinearGradient(0, 0, 0, H); sea.addColorStop(0, '#16385e'); sea.addColorStop(0.5, '#1c4f86'); sea.addColorStop(1, '#16385e'); g.fillStyle = sea; g.fillRect(0, 0, W, H);
  if (rings) {
    const land = g.createLinearGradient(0, 0, 0, H); for (const [lat, col] of [[90, '#e8eef2'], [68, '#cfd8d2'], [58, '#46603f'], [38, '#5c7a45'], [24, '#b79a66'], [8, '#3f6f38'], [-8, '#3c6d36'], [-24, '#a98c5a'], [-40, '#56743f'], [-60, '#cfd8d2'], [-90, '#eef3f7']]) land.addColorStop((90 - lat) / 180, col);
    g.fillStyle = land;
    for (const ln of rings) { g.beginPath(); for (let k = 0; k < ln.length; k += 2) { const x = ((ln[k] + 180) / 360) * W, y = ((90 - ln[k + 1]) / 180) * H; if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); g.fill(); }
  }
  g.fillStyle = 'rgba(240,246,250,.85)'; g.fillRect(0, 0, W, H * 0.035); g.fillRect(0, H * 0.935, W, H * 0.065);
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // soft clouds
  for (let k = 0; k < 900; k++) { const x = rnd() * W, y = H * (0.12 + 0.76 * rnd()), r = 6 + rnd() * 22, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${0.05 + rnd() * 0.13})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.save(); g.translate(x, y); g.scale(2.4, 1); g.translate(-x, -y); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore(); }
  return new THREE.CanvasTexture(c);
}

export function makeOrrery({ scene, camera, controls, names, maps, stars = null, reduceMotion = false }) {
  const group = new THREE.Group(); scene.add(group);
  const loader = new THREE.TextureLoader(), geo = new THREE.SphereGeometry(1, 64, 40), globes = {}, trails = {};
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;
  for (const n of names) {
    const uni = { uMap: { value: blank }, uHas: { value: 0 }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uAir: { value: new THREE.Vector3(...(AIR[n] || [0.6, 0.6, 0.6])) } };
    if (maps[n]) loader.load(maps[n], (t) => { t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; uni.uMap.value = t; uni.uHas.value = 1; });
    const tilt = new THREE.Group(), ball = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vert, fragmentShader: globeFrag }));
    tilt.rotation.z = TILT[n] * DEG; tilt.add(ball); group.add(tilt);
    if (n === 'Saturn') {
      const rg = new THREE.RingGeometry(1.24, 2.27, 128, 1), p = rg.attributes.position, uv = rg.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, (Math.hypot(p.getX(k), p.getY(k)) - 1.24) / 1.03, 0.5);
      const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: ringTexture(), color: 0xc4bba8, transparent: true, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = Math.PI / 2; tilt.add(ring);
    }
    globes[n] = { tilt, ball, uni, px: 0 };
    const tg = new THREE.BufferGeometry(), line = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); line.frustumCulled = false; group.add(line); trails[n] = { line, pts: null, at: -1 };
  }
  const uT = { value: 0 }, sun = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uTime: uT }, vertexShader: vert, fragmentShader: sunFrag })); group.add(sun);
  const glow = (stops, o) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(stops), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: o })); group.add(s); return s; };
  const corona = glow([[0, 'rgba(255,230,170,1)'], [0.22, 'rgba(255,190,90,.55)'], [0.5, 'rgba(255,140,50,.14)'], [1, 'rgba(255,120,40,0)']], 0.95);
  if (stars) { // the real stars, far behind everything (they move with the camera, as truly distant things do)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(stars.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(stars.col, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })); pts.scale.setScalar(1500); pts.frustumCulled = false; pts.renderOrder = -1;
    pts.onBeforeRender = () => { pts.position.copy(camera.position); pts.updateMatrixWorld(); }; group.add(pts);
  }
  let focus = null, swing = 0, grow = 0, last = performance.now(), home = null;
  const tmp = new THREE.Vector3(), pxPerUnit = (p) => innerHeight / (2 * Math.tan(camera.fov * DEG / 2) * Math.max(1e-6, camera.position.distanceTo(p)));

  function colourTrail(t, hex, at) { // bright just behind the planet, fading round the orbit
    const n = t.pts.length, col = t.line.geometry.attributes.color.array, c = new THREE.Color(hex);
    for (let k = 0; k < n; k++) { const behind = ((at - k) % (n - 1) + (n - 1)) % (n - 1), f = 0.1 + 0.8 * Math.pow(1 - behind / (n - 1), 3); col[k * 3] = c.r * f; col[k * 3 + 1] = c.g * f; col[k * 3 + 2] = c.b * f; }
    t.line.geometry.attributes.color.needsUpdate = true; t.at = at;
  }
  return {
    group, globes,
    get focused() { return focus; },
    setOrbit(n, pts) { const t = trails[n]; t.pts = pts; t.line.geometry.dispose(); t.line.geometry = new THREE.BufferGeometry().setFromPoints(pts); t.line.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pts.length * 3), 3)); t.at = -1; },
    flyTo(name) { // null returns to the view you came from
      if (name && !focus) home = { d: camera.position.distanceTo(controls.target) };
      focus = name; swing = name ? (reduceMotion ? 0.1 : 1.6) : 0; // seconds of turning towards the planet; after that you are free to drag around it
    },
    update(pos) { // pos: { Mercury: Vector3, ... } in scene units (AU); the Sun is at the origin
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 3.2);
      if (!reduceMotion) uT.value += dt;
      const goal = focus === 'Sun' ? tmp.set(0, 0, 0) : focus ? pos[focus] : null;
      if (focus || home) { // move the point we orbit, and the camera with it, smoothly
        const to = goal || new THREE.Vector3(0, 0, 0), shift = to.clone().sub(controls.target).multiplyScalar(k); controls.target.add(shift); camera.position.add(shift);
        // close in, and swing round to see the globe mostly lit, with the Sun and the other orbits well away from it
        const want = !focus ? home.d : focus === 'Sun' ? 3 : Math.max(0.42, Math.min(4, pos[focus].length() * 0.45)), off = camera.position.clone().sub(controls.target), d = off.length();
        if (focus && focus !== 'Sun' && swing > 0) { const sunward = pos[focus].clone().multiplyScalar(-1).normalize(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(up, sunward).normalize(), dir = side.multiplyScalar(0.8).addScaledVector(sunward, 0.75).addScaledVector(up, 0.32).normalize(); off.setLength(1).lerp(dir, k).normalize(); swing -= dt; }
        camera.position.copy(controls.target).add(off.setLength(d + (want - d) * k));
        if (!focus && Math.abs(d - want) < 0.05 && controls.target.length() < 0.02) home = null;
      }
      grow += ((focus && focus !== 'Sun' ? 1 : 0) - grow) * k;
      const origin = tmp.set(0, 0, 0), merc = pos.Mercury ? pos.Mercury.length() * pxPerUnit(origin) : 40, big = Math.min(innerWidth, innerHeight) * 0.17;
      const sunPx = focus === 'Sun' ? big : Math.max(4.5, Math.min(18, merc * 0.55));
      sun.scale.setScalar(sunPx / pxPerUnit(sun.position)); corona.scale.setScalar(sun.scale.x * 7);
      for (const n of names) {
        const gl = globes[n], p = pos[n]; if (!p) continue; gl.tilt.position.copy(p);
        const ppu = pxPerUnit(p), r = globeRadiusPx(GLOBE_PX[n], p.length() * ppu, focus === n ? grow : 0, big); gl.px = r; gl.tilt.scale.setScalar(r / ppu);
        gl.uni.uSun.value.copy(p).multiplyScalar(-1).normalize(); if (!reduceMotion) gl.ball.rotation.y += SPIN[n] * dt;
        const t = trails[n]; t.line.visible = !(focus === n && grow > 0.4); if (t.pts) { let at = 0, best = Infinity; for (let i = 0; i < t.pts.length - 1; i++) { const d = t.pts[i].distanceToSquared(p); if (d < best) { best = d; at = i; } } if (at !== t.at) colourTrail(t, TRAIL[n], at); }
      }
    },
    pick(x, y) { // the globe under a tap (with a finger's margin), or 'Sun', or null
      const hit = (p, r) => { const v = p.clone().project(camera); if (v.z > 1) return Infinity; const d = Math.hypot((v.x + 1) * innerWidth / 2 - x, (1 - v.y) * innerHeight / 2 - y); return d <= Math.max(18, r + 6) ? d : Infinity; };
      let best = null, bd = Infinity; for (const n of names) { const d = hit(globes[n].tilt.position, globes[n].px); if (d < bd) { bd = d; best = n; } }
      const s = hit(sun.position, sun.scale.x * pxPerUnit(sun.position)); return s < bd ? 'Sun' : best;
    },
  };
}
