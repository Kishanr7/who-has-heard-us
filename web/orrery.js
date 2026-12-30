// The solid look of the Planets view: lit globes with their real surface maps, Earth with day and night imagery, a burning Sun, Saturn's rings,
// the catalogue's own stars behind, orbit trails that fade behind each planet, and a camera that flies to the one you tap.
// Positions and orbits are the real ones (app.js passes them in); the globes themselves are far bigger than true scale, or they could not be seen at all.
import * as THREE from 'three';
import { makeEarth } from './earth.js';
import { gmstDeg, bodyAxes } from './solar.js';
import { makeSun } from './sun.js';

const DEG = Math.PI / 180;
export const GLOBE_PX = { Mercury: 5, Venus: 8, Earth: 8.5, Mars: 6.5, Jupiter: 17, Saturn: 14, Uranus: 11, Neptune: 11 }; // radius on screen, in CSS pixels, in the overview
// Convert IAU body axes in equatorial J2000 coordinates to the scene's ecliptic frame.
const obliquity = 23.4393 * DEG, c = Math.cos(obliquity), s = Math.sin(obliquity);
function sceneAxis([x,y,z]) { return new THREE.Vector3(x, z*c - y*s, -y*c - z*s); }
const basis = new THREE.Matrix4();
const AIR = { Venus: [1, 0.85, 0.55], Earth: [0.4, 0.65, 1], Mars: [0.9, 0.55, 0.4], Jupiter: [0.85, 0.75, 0.6], Saturn: [0.9, 0.82, 0.6], Uranus: [0.6, 0.9, 0.95], Neptune: [0.4, 0.55, 1] };
const TRAIL = { Mercury: 0xb5b1a8, Venus: 0xe8cf9a, Earth: 0x6fa8ff, Mars: 0xd8774f, Jupiter: 0xd9b48a, Saturn: 0xe3d3a1, Uranus: 0x9fd6e0, Neptune: 0x6f8cff };
// How big a globe is drawn: its overview size, shrunk where the inner planets crowd the Sun, and grown when it is the one in focus.
export const globeRadiusPx = (base, sunDistPx, grow = 0, focusPx = 90) => { const crowded = Math.min(base, Math.max(2.2, sunDistPx * 0.3)); return crowded + (focusPx - crowded) * grow; };
// Where to put the camera so that every planet falls inside a space of 2 * hw by 2 * hh pixels round the Sun (`f`: the focal length in pixels). It keeps the
// height it looks from and turns to the side from which it can come closest, so that a narrow screen shows Neptune without the inner planets merging into the Sun.
export function closestView(planets, from, f, hw, hh) {
  const { x, y, z } = from.clone().normalize(), out = Math.hypot(x, z); let best = { d: Infinity };
  for (let side = 0; side < 360; side += 10) {
    const s = Math.sin(side * DEG), c = Math.cos(side * DEG);
    const d = Math.max(...planets.map((p) => { const across = Math.abs(p.x * c - p.z * s), near = p.x * s + p.z * c; return near * out + Math.max(across / hw, Math.abs(near) * y / hh) * f; }));
    if (d < best.d) best = { d, s, c };
  }
  return new THREE.Vector3(best.s * out, y, best.c * out).multiplyScalar(Math.max(45, best.d)); // any closer and the outer orbits pass behind the camera
}

const vert = 'varying vec3 vN, vP; varying vec2 vUv; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const globeFrag = `
  uniform sampler2D uMap;
  uniform vec3 uSun, uAir;
  uniform float uHas;
  varying vec3 vN, vP;
  varying vec2 vUv;
  #ifdef RINGS
    uniform vec3 uPole;
    uniform sampler2D uRings;
  #endif
  void main(){
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
    float d = dot(n, uSun), day = smoothstep(-.18, .35, d);
    vec3 base = uHas > .5 ? texture2D(uMap, vUv).rgb : uAir * .7;
    float mu = max(dot(n,v), 0.), direct = .92 * max(d,0.) + .16 * day;
    #ifdef RINGS
      // Intersect the ray from this surface point toward the Sun with the ring plane.
      float elevation = dot(uSun, uPole);
      if (abs(elevation) > .001) {
        float t = -dot(n, uPole) / elevation;
        float r = length(n + t * uSun);
        if (t > 0. && r > 1.24 && r < 2.27)
          direct *= 1. - .76 * texture2D(uRings, vec2((r-1.24)/1.03, .5)).a;
      }
    #endif
    vec3 color = base * (.055 + direct) * (.62 + .38 * pow(mu, .4));
    color += uAir * pow(1.-mu, 2.6) * (.12 + .75 * day);
    gl_FragColor = vec4(color, 1.);
  }`;

function ringMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: `
      varying vec3 ringPoint;
      varying vec2 radialUV;
      void main(){
        radialUV = uv;
        ringPoint = normalize(mat3(modelMatrix) * position) * length(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 ringPoint;
      varying vec2 radialUV;
      uniform sampler2D uRings;
      uniform vec3 uSun;
      void main(){
        // Distance from Saturn's centre to the closest point along the ray to the Sun.
        vec3 closest = ringPoint + uSun * max(0., -dot(ringPoint, uSun));
        float lit = smoothstep(.98, 1.02, length(closest));
        vec4 dust = texture2D(uRings, radialUV);
        float r = length(ringPoint);
        float bands = .94 + .04 * cos(r*127.) + .02 * cos(r*231.);
        gl_FragColor = vec4(dust.rgb * (.12 + .88 * lit) * bands, dust.a);
      }`,
  });
}

function radial(stops) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [o, col] of stops) r.addColorStop(o, col); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
function ringTexture() { // Saturn's rings seen face on: the faint C ring, the bright B ring, the Cassini gap, the A ring with the narrow Encke gap
  const c = document.createElement('canvas'); c.width = 512; c.height = 4; const g = c.getContext('2d'), span = (a, b, col) => { g.fillStyle = col; g.fillRect(((a - 1.24) / (2.27 - 1.24)) * 512, 0, ((b - a) / (2.27 - 1.24)) * 512, 4); };
  span(1.24, 1.53, 'rgba(150,135,110,.22)'); span(1.53, 1.95, 'rgba(226,208,168,.92)'); span(1.66, 1.70, 'rgba(180,160,125,.6)'); span(2.03, 2.27, 'rgba(205,190,158,.72)'); span(2.21, 2.222, 'rgba(0,0,0,0)');
  g.clearRect(((2.21 - 1.24) / 1.03) * 512, 0, 6, 4); return new THREE.CanvasTexture(c);
}
export function makeOrrery({ scene, camera, controls, names, maps, stars = null, reduceMotion = false }) {
  const group = new THREE.Group(); scene.add(group);
  const loader = new THREE.TextureLoader(), geo = new THREE.SphereGeometry(1, 64, 40), globes = {}, trails = {};
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;
  for (const n of names) {
    const earth = n === 'Earth' ? makeEarth(false) : null;
    const uni = earth?.uniforms ?? { uMap: { value: blank }, uHas: { value: 0 }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uAir: { value: new THREE.Vector3(...(AIR[n] || [0.6, 0.6, 0.6])) } };
    if (maps[n]) loader.load(maps[n], (t) => { t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; uni.uMap.value = t; uni.uHas.value = 1; });
    const tilt = new THREE.Group(), ball = earth?.group ?? new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vert, fragmentShader: globeFrag }));
    if (earth) tilt.rotation.x = -23.4393 * DEG; // equatorial north in the ecliptic scene
    tilt.add(ball); group.add(tilt);
    if (n === 'Saturn') {
      ball.material.defines = { RINGS: 1 };
      uni.uPole = { value: new THREE.Vector3() };
      uni.uRings = { value: ringTexture() };
      const rg = new THREE.RingGeometry(1.24, 2.27, 128, 1), p = rg.attributes.position, uv = rg.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, (Math.hypot(p.getX(k), p.getY(k)) - 1.24) / 1.03, 0.5);
      const ring = new THREE.Mesh(rg, ringMaterial(uni)); ring.rotation.x = Math.PI / 2; tilt.add(ring);
    }
    globes[n] = { tilt, ball, uni, px: 0 };
    const tg = new THREE.BufferGeometry(), line = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); line.frustumCulled = false; group.add(line); trails[n] = { line, pts: null, at: -1 };
  }
  const sun = makeSun(); group.add(sun);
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
      if (name && !home) home = camera.position.clone().sub(controls.target);
      focus = name; swing = reduceMotion ? 0.1 : 1.6; // seconds of turning towards the planet, or back; after that you are free to drag around it
    },
    update(pos, jd) { // pos: { Mercury: Vector3, ... } in scene units (AU); the Sun is at the origin
      const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000); last = now; const k = reduceMotion ? 1 : 1 - Math.exp(-dt * 3.2);
      if (!reduceMotion) sun.userData.uTime.value += dt;
      const goal = focus === 'Sun' ? tmp.set(0, 0, 0) : focus ? pos[focus] : null;
      if (focus || home) { // move the point we orbit, and the camera with it, smoothly
        const to = goal || new THREE.Vector3(0, 0, 0), shift = to.clone().sub(controls.target).multiplyScalar(k); controls.target.add(shift); camera.position.add(shift);
        // close in, and swing round to see the globe mostly lit, with the Sun and the other orbits well away from it
        const want = !focus ? home.length() : focus === 'Sun' ? 1.1 : Math.max(0.42, Math.min(4, pos[focus].length() * 0.45)), off = camera.position.clone().sub(controls.target), d = off.length();
        if (focus && focus !== 'Sun' && swing > 0) { const sunward = pos[focus].clone().multiplyScalar(-1).normalize(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(up, sunward).normalize(), dir = side.multiplyScalar(0.8).addScaledVector(sunward, 0.75).addScaledVector(up, 0.32).normalize(); off.setLength(1).lerp(dir, k).normalize(); swing -= dt; }
        if (!focus && swing > 0) { off.setLength(1).lerp(home.clone().normalize(), k).normalize(); swing -= dt; }
        camera.position.copy(controls.target).add(off.setLength(d + (want - d) * k));
        if (!focus && Math.abs(d - want) < 0.05 && controls.target.length() < 0.02) home = null;
      }
      grow += ((focus && focus !== 'Sun' ? 1 : 0) - grow) * k;
      const origin = tmp.set(0, 0, 0), merc = pos.Mercury ? pos.Mercury.length() * pxPerUnit(origin) : 40, big = Math.min(innerWidth, innerHeight) * 0.17;
      const sunPx = focus === 'Sun' ? big : Math.max(5, Math.min(22, merc * 0.55));
      sun.scale.setScalar(sunPx / pxPerUnit(sun.position));
      for (const n of names) {
        const gl = globes[n], p = pos[n]; if (!p) continue; gl.tilt.position.copy(p);
        const ppu = pxPerUnit(p), r = globeRadiusPx(GLOBE_PX[n], p.length() * ppu, focus === n ? grow : 0, big); gl.px = r; gl.tilt.scale.setScalar(r / ppu);
        gl.uni.uSun.value.copy(p).multiplyScalar(-1).normalize(); if (n === 'Earth') gl.ball.rotation.y = gmstDeg(jd) * DEG;
        else {
          const axes = bodyAxes(n, jd), pole = sceneAxis(axes.z);
          // SphereGeometry uses +X for longitude zero and -Z for 90° east.
          gl.tilt.quaternion.setFromRotationMatrix(basis.makeBasis(sceneAxis(axes.x), pole, sceneAxis(axes.y).negate()));
          if (gl.uni.uPole) gl.uni.uPole.value.copy(pole);
        }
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
