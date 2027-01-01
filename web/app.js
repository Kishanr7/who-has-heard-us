// Who has heard us? Prototype.
// Real stars (Gaia/Hipparcos/HYG) + the expanding light-speed shells of real broadcasts.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { precessionMatrix, applyMat, unitVec, julianDate, refractionDeg, airmass, EXT_B, EXT_V, EXT_R } from './astro.js';
import { StarTiles, magLimitForFov, teffFromBprp, tempToRGB } from './tiles.js';
import { makeGlow } from './glow.js';
import { renderBall } from './starball.js';
import { createFlightSound } from './flight-sound.js';
import { playFlight } from './flight3d.js';
import { makeOrrery, closestView } from './orrery.js';
import { vectorAt } from './earth.js';
import { makeSun } from './sun.js';
import { SECONDS, replayPlan, travelled, ringText, arrivalText } from './ping-replay.js';
import { wrapLines } from './flight.js';
import { dateToYear, replyRadius, loadCatalogue, signalStart, nearestIndex, FIRST_SIGNAL } from './signal.js';
import { midyear, setShareDate, sharesExactDate, sharePreview } from './birthday.js';
import { initDatePicker, momentLabel } from './date-picker.js';
import { OCCASIONS, datedOccasions } from './occasions.js';
import { starFor, nextLook, nightOf, spans as upSpans, fmtClock, clockAt, compass as compassOf, eqOfDate, altAz, tonightLine, limitingMag, nextSeen, MIN_ALT, LOOK_ALT } from './nightwatch.js';
import { encodeMessage, shareUrl, publicBase, decodeMessage, dailyUrl, decodeDaily } from './share.js';
import { lookStreak, readCrew } from './looks.js';
import { phaseTime, phaseDisc, elongation } from './moonphase.js';
import { skyRadiance, GLSL as SKY_GLSL } from './skymodel.js';
import { lookFromOrientation } from './orient.js';
import { buildTerrain, terrainChunks, heightGrid, GRID, UNIT_M, EYE_M } from './terrain.js';
import { msRadius } from './radius.js';
import { sunPosition, moonPosition, phaseName, MOON_PARALLAX_KM, planetPositions, planetsInSky, cometsInSky, bodyAxes, orbitalSpeedKmS, gmstDeg, PLANET_NAMES, LIGHT_AU_MIN } from './solar.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const ETZ_DEG = 0.2666;
const OBLIQ = 23.4392911 * DEG;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- time helpers ----------
const nowYear = () => dateToYear(new Date());
function yearToDate(t) {
  const y = Math.floor(t);
  const start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
  return new Date(start + (t - y) * (end - start));
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtWhen(t, width) {
  // width = uncertainty window in years
  if (width == null) return `around ${Math.round(t)}`;
  if (width < 0.12) { const d = yearToDate(t); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }
  if (width < 1.5) return `${Math.round(t)}`;
  return `between ${Math.floor(t - width / 2)} and ${Math.ceil(t + width / 2)}`;
}
const fmtNum = (n) => n.toLocaleString('en-US');

// ---------- load data ----------
const [starsJson, eventsJson, conJson, manifest, broadcastsJson] = await Promise.all([
  loadCatalogue(),
  fetch('data/events.json').then((r) => r.json()),
  fetch('data/constellations.json').then((r) => r.json()),
  fetch('data/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { layers: [], glow: false, build: '0' })),
  fetch('data/broadcasts.json').then((r) => (r.ok ? r.json() : { broadcasts: [] })).catch(() => ({ broadcasts: [] })), // famous broadcasts by calendar day, each with its source
]);
const { columns: C, rows: R } = starsJson;
const N = R.length;
const S = {
  ra: new Float64Array(N + 1), dec: new Float64Array(N + 1), mag: new Float32Array(N + 1), vis: new Uint8Array(N + 1),
  d16: new Float64Array(N + 1), d50: new Float64Array(N + 1), d84: new Float64Array(N + 1), hasErr: new Uint8Array(N + 1),
  etz: new Uint8Array(N + 1), planets: [], name: [], con: [], spect: [], src: [], rgb: new Float32Array((N + 1) * 3),
  absMag: new Float32Array(N + 1), teff: new Float32Array(N + 1), type: [], typeEst: new Uint8Array(N + 1),
};
for (let i = 0; i < N; i++) {
  const r = R[i];
  S.ra[i] = r[C.ra] * DEG; S.dec[i] = r[C.dec] * DEG;
  const v = r[C.mag] ?? (r[C.g] != null ? r[C.g] + 0.4 : 15); // V ~ G + 0.4 for the faint red dwarfs lacking V
  S.mag[i] = v; S.vis[i] = v <= 6.5 ? 1 : 0;
  S.d50[i] = r[C.d50] ?? NaN; // NaN = no reliable distance (parallax too small to measure)
  S.hasErr[i] = r[C.d16] != null ? 1 : 0;
  // no error bar -> use the central value; no distance at all -> NaN everywhere (never 0, which would mean 'reached')
  S.d16[i] = r[C.d16] ?? S.d50[i]; S.d84[i] = r[C.d84] ?? S.d50[i];
  S.etz[i] = r[C.etz]; S.planets[i] = r[C.planets]; S.name[i] = r[C.name];
  S.con[i] = r[C.con]; S.spect[i] = r[C.spect]; S.src[i] = r[C.src];
  S.type[i] = starsJson.types[r[C.type]] || ''; S.typeEst[i] = r[C.typeEst];
  const [cr, cg, cb] = tempToRGB(r[C.teff] || 5000); S.rgb.set([cr, cg, cb], i * 3); // colour from the star's temperature (K)
  S.teff[i] = r[C.teff] || 0; // 0 = unknown; never a made-up temperature
  S.absMag[i] = v - 5 * Math.log10(r[C.d50] / 3.26156 / 10);
}
const nakedTotal = S.vis.reduce((a, b) => a + b, 0);
// slot N is a guest: a streamed Gaia star the user tapped. Loops over the census use i < N, so it is never counted.
const GUEST = N;
S.planets[GUEST] = []; S.name[GUEST] = ''; S.con[GUEST] = ''; S.spect[GUEST] = ''; S.src[GUEST] = 'GDR3'; S.type[GUEST] = '';
let guestWorld = null, guestG = null;

// ---------- events ----------
const events = eventsJson.events.map((e) => ({ ...e, t: e.date ? dateToYear(new Date(e.date)) : null }));
let active = events.find((e) => e.id === 'apollo11');
const starIndexByName = new Map(S.name.map((n, i) => [n, i]));

function arrival(i, ev) {
  if (ev.kind === 'beamed') {
    if (S.name[i] !== ev.target) return null;
    if (ev.targetDistanceLy) { const [lo, hi] = ev.targetDistanceLy; return { t: ev.t + (lo + hi) / 2, lo: ev.t + lo, hi: ev.t + hi, err: 1 }; }
  }
  return { t: ev.t + S.d50[i], lo: ev.t + S.d16[i], hi: ev.t + S.d84[i], err: S.hasErr[i] };
}
// 1 = surely reached, 0.5 = within the uncertainty window, 0 = not yet / never
function reachedState(i, ev, year) {
  if (!ev || ev.t == null) return 0;
  const a = arrival(i, ev);
  if (!a) return 0;
  if (a.hi <= year) return 1;
  if (a.lo <= year) return 0.5;
  return 0;
}

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.localClippingEnabled = true; // lets constellation lines be cut off at the horizon
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
$('scene').appendChild(renderer.domElement);
const DPR = renderer.getPixelRatio();          // the nominal ratio: point sizes are written in units of it (see PXS)
const PXS = { value: 1 };                       // current renderer pixel ratio / DPR; point shaders multiply by it so stars keep their on-screen size when the ratio drops

const starVert = `
  attribute vec3 color; attribute float size; attribute float alpha; attribute float reached; attribute float seed;
  uniform float uTime; uniform float uTwinkle; uniform float uPxScale;
  varying vec3 vColor; varying float vAlpha; varying float vReached;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 1.0 + uTwinkle * 0.12 * sin(uTime * (1.3 + seed * 2.1) + seed * 40.0);
    gl_PointSize = size * tw * uPxScale;
    vColor = color; vAlpha = alpha; vReached = reached;
  }`;
const starFrag = `
  uniform vec3 uRing; uniform float uTint;
  varying vec3 vColor; varying float vAlpha; varying float vReached;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p);
    if (r > 1.0) discard;
    vec3 c = mix(vColor, uRing, step(0.75, vReached) * uTint);
    // bright pinpoint core + soft halo; additive blending multiplies by alpha once
    float core = exp(-r * r * 5.0);
    float halo = exp(-r * 2.6) * 0.45;
    float a = min(1.0, (core + halo) * vAlpha * 1.35);
    gl_FragColor = vec4(c, a);
  }`;
const ringFrag = `
  uniform vec3 uRing;
  varying vec3 vColor; varying float vAlpha; varying float vReached;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p);
    float ring = smoothstep(0.62, 0.72, r) * (1.0 - smoothstep(0.80, 0.92, r));
    float a = ring * (vReached > 0.75 ? 0.55 : 0.25) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uRing, a);
  }`;
function starMaterial(frag) {
  return new THREE.ShaderMaterial({
    vertexShader: starVert, fragmentShader: frag, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uPxScale: PXS, uTime: { value: 0 }, uTwinkle: { value: reduceMotion ? 0 : 1 }, uRing: { value: new THREE.Color('#7fd6ff') }, uTint: { value: 0 } },
  });
}
function makePoints(count, frag) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('reached', new THREE.BufferAttribute(new Float32Array(count), 1));
  const seed = new Float32Array(count); for (let i = 0; i < count; i++) seed[i] = Math.random();
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const pts = new THREE.Points(g, starMaterial(frag));
  pts.frustumCulled = false;
  return pts;
}

// =====================================================================
// SKY VIEW: camera at the observer, stars on the celestial sphere (alt/az)
// =====================================================================
const sky = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 5000) };
sky.scene.background = new THREE.Color('#03050b');
const SKY_R = 1000;
sky.stars = makePoints(N, starFrag);
sky.rings = makePoints(N, ringFrag);
sky.scene.add(sky.stars, sky.rings);
sky.screen = new Float32Array(N * 2); // last projected screen positions for picking
sky.alt = new Float32Array(N + 1);
{
  // ---------- the landscape (generated, not a photo of anywhere real; the credits say so) ----------
  // Night light on the ground: faint sky light plus moonlight (strength set in updateBodies from the Moon's height and phase).
  const walk = sky.walk = { x: 0, z: 0, keys: new Set(), u: { value: new THREE.Vector2() } }; // metres walked from the start, east / south
  sky.light = { amb: { value: new THREE.Vector3(0.022, 0.030, 0.042) }, moonDir: { value: new THREE.Vector3(0, 1, 0) }, moonCol: { value: new THREE.Vector3(0, 0, 0) }, hz: { value: new THREE.Vector3(0.046, 0.060, 0.098) }, time: { value: 0 } };
  const NOISE = `
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }`;
  const LIGHT_U = 'uniform vec3 uAmb; uniform vec3 uMoonDir; uniform vec3 uMoonCol; uniform vec3 uHz;';
  const lightUniforms = () => ({ uAmb: sky.light.amb, uMoonDir: sky.light.moonDir, uMoonCol: sky.light.moonCol, uHz: sky.light.hz });
  // ground: meadow texture in metres (camera 1.6 m above it), streaky like grass, fading into haze at the horizon
  const g = new THREE.SphereGeometry(SKY_R * 0.9, 64, 32, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { ...lightUniforms(), uWalk: walk.u },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `varying vec3 vP; uniform vec2 uWalk; ${LIGHT_U} ${NOISE}
      void main(){
        float d = clamp(-vP.y,0.0,1.0);
        vec2 q = vP.xz / max(d, 0.003) * 1.6 + uWalk;           // position on flat ground, metres
        float broad = vn(q*0.05)*0.6 + vn(q*0.3)*0.4;     // patches of taller / drier grass
        float blades = vn(vec2(q.x*9.0, q.y*2.2)) * 0.5 + vn(vec2(q.x*31.0, q.y*7.0)) * 0.5; // fine streaks
        float tex = mix(0.55, 1.0, blades) * mix(0.7, 1.1, broad);
        vec3 grass = mix(vec3(0.40,0.60,0.26), vec3(0.58,0.62,0.32), broad) * tex;
        vec3 lit = uAmb + uMoonCol * max(uMoonDir.y, 0.0) * 1.6;
        float metres = length(vP.xz) / max(d, 0.003) * 1.6;   // distance from you on the ground
        vec3 col = grass * lit * 3.0 * mix(0.5, 1.0, smoothstep(8.0, 70.0, metres)); // near the feet the soil between blades is in shade, so the 3D blades stand out
        float fade = smoothstep(0.0, 0.018, d);          // far ground melts into the haze
        vec3 haze = uHz * 0.52 + uMoonCol*0.2;
        col = mix(haze, col, fade);
        col = mix(col, col*0.8, smoothstep(0.5, 1.0, d));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  sky.scene.add(new THREE.Mesh(g, m));
  // mountains: a real 3D heightfield (terrain.js), lit by the Sun or Moon with shadowed slopes, rock, scree, forest and snow by height
  // and steepness, with haze that thickens with distance (atmospheric perspective). Generated, not a real place.
  {
    const T = buildTerrain();
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(T.pos, 3)); gg.setAttribute('normal', new THREE.BufferAttribute(T.nor, 3));
    (sky.ridges ??= []).push(T.tops);
    // heights on the mesh grid as a texture, so the shader can march a ray toward the light and find where mountains shade the ground
    const hTex = new THREE.DataTexture(heightGrid(T), GRID.segs + 1, GRID.rings + 1, THREE.RedFormat, THREE.FloatType);
    hTex.minFilter = hTex.magFilter = THREE.NearestFilter; hTex.wrapS = THREE.RepeatWrapping; hTex.wrapT = THREE.ClampToEdgeWrapping; hTex.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...lightUniforms(), uWalk: walk.u, uHeights: { value: hTex }, uShadowOn: (sky.light.shadowOn = { value: 1 }), uFar: (sky.light.far = { value: 1 }), uSteps: (sky.light.shadowSteps = { value: 40 }) },
      vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vW = position; vN = normal; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `varying vec3 vW; varying vec3 vN; uniform vec2 uWalk; uniform sampler2D uHeights; uniform float uShadowOn; uniform float uFar; uniform float uSteps; ${LIGHT_U} ${NOISE}
        // soft shadow: march toward the light over the heightfield (polar grid: log-spaced rings, evenly spaced bearings); 1 = open, 0 = shaded
        float shadowTo(vec3 p0, vec3 L){
          float horiz = length(L.xz); if (L.y > 0.8 || horiz < 1e-3) return 1.0;
          float tmax = min(30000.0, 2100.0 * horiz / max(L.y, 0.02)), t = max(12.0, length(p0.xz) * 0.0015), g = pow(tmax / t, 1.0 / uSteps), res = 1.0;
          for (int i = 0; i < 40; i++) {
            if (float(i) >= uSteps) break;
            vec3 p = p0 + L * t; float r = length(p.xz); if (r > ${GRID.rMax.toFixed(1)}) break;
            float rg = clamp(log(max(r, ${GRID.rMin.toFixed(1)}) / ${GRID.rMin.toFixed(1)}) / ${Math.log(GRID.rMax / GRID.rMin).toFixed(5)}, 0.0, 1.0);
            float az = atan(p.x, -p.z) / 6.2831853; az = fract(az);
            float h = texture2D(uHeights, vec2((az * ${GRID.segs.toFixed(1)} + 0.5) / ${(GRID.segs + 1).toFixed(1)}, (rg * ${GRID.rings.toFixed(1)} + 0.5) / ${(GRID.rings + 1).toFixed(1)})).r;
            res = min(res, clamp(24.0 * (p.y - h - 2.0 - 0.004 * t) / t, 0.0, 1.0));
            if (res <= 0.0) break; t *= g;
          }
          return res;
        }
        float fb(vec2 p){ return vn(p)*0.5 + vn(p*2.1+7.3)*0.3 + vn(p*4.3+3.1)*0.2; }
        void main(){
          vec3 wm = vW * ${UNIT_M.toFixed(1)}; wm.y += ${EYE_M.toFixed(1)};          // metres, east / up from the meadow / south
          float dist = length(wm), alt = wm.y;
          vec3 N = normalize(vN);
          // fine relief: perturb the normal with noise gradients on the ground plane (stronger on steep rock)
          vec2 q = wm.xz * 0.045 + wm.y * 0.02; float e = 0.4;
          float h0 = fb(q), hx = fb(q + vec2(e, 0.0)), hz = fb(q + vec2(0.0, e));
          float steep = 1.0 - N.y;
          float k = (0.5 + 3.0 * steep) * (1.0 - smoothstep(2000.0, 14000.0, dist));       // only resolvable near
          N = normalize(N + vec3(-(hx - h0), 0.0, -(hz - h0)) / e * 0.22 * k);
          // gullies and spurs at the scale of a few hundred metres, so far slopes still show relief (about 10 pixels wide at 20 km)
          vec2 q2 = wm.xz * 0.0045 + wm.y * 0.002; float e2 = 30.0 * 0.0045, h02 = fb(q2), hx2 = fb(q2 + vec2(e2, 0.0)), hz2 = fb(q2 + vec2(0.0, e2));
          float k2 = (0.35 + 2.2 * steep) * (1.0 - smoothstep(35000.0, 70000.0, dist)) * smoothstep(1200.0, 4000.0, dist) * uFar;   // uFar fades the long-range shading out as you zoom in, where it would smear
          N = normalize(N + vec3(-(hx2 - h02), 0.0, -(hz2 - h02)) / e2 * 4.0 * k2);
          float cavity = mix(0.78, 1.08, h02);   // hollows between spurs sit darker than the ridges beside them
          vec2 dn = normalize(N.xz + vec2(1e-4)); vec2 along = vec2(-dn.y, dn.x);        // across the fall line
          float gl = vn(vec2(dot(wm.xz, along) * 0.012, dot(wm.xz, dn) * 0.0018 + alt * 0.0008)), gl2 = vn(vec2(dot(wm.xz, along) * 0.012 + 0.7, dot(wm.xz, dn) * 0.0018 + alt * 0.0008));
          N = normalize(N + vec3(along.x, 0.0, along.y) * (gl - gl2) * 0.9 * smoothstep(0.25, 0.6, steep) * (1.0 - smoothstep(6000.0, 28000.0, dist)));
          // materials
          float grain = fb(wm.xz * 0.2 + 3.0), strata = vn(vec2(wm.x * 0.004 + wm.z * 0.003, alt * 0.05));
          vec3 grass = mix(vec3(0.34,0.50,0.22), vec3(0.52,0.56,0.28), vn(wm.xz*0.01)) * mix(0.7, 1.1, grain);
          vec3 forest = vec3(0.10,0.20,0.10) * mix(0.7, 1.2, grain);
          vec3 rock = mix(vec3(0.34,0.30,0.27), vec3(0.50,0.45,0.40), strata) * mix(0.7, 1.15, grain);
          vec3 scree = vec3(0.46,0.42,0.37) * mix(0.75, 1.1, grain);
          vec3 snow = vec3(0.92,0.94,0.98);
          float slope = 1.0 - clamp(N.y, 0.0, 1.0);
          float patch_ = fb(wm.xz * 0.0011 + 5.0), tree = smoothstep(0.42, 0.62, fb(wm.xz * 0.0028 + 9.0));   // forest and meadow patches, a few hundred metres across
          vec3 alb = mix(grass, forest, smoothstep(250.0, 700.0, alt + 120.0 * fb(wm.xz * 0.002)) * (1.0 - smoothstep(1500.0, 1900.0, alt)));
          alb *= mix(1.0, mix(0.72, 1.18, patch_), uFar); alb = mix(alb, forest * 0.85, tree * 0.55 * (1.0 - smoothstep(1500.0, 1900.0, alt)) * smoothstep(0.0, 0.25, 0.45 - slope));
          alb = mix(alb, scree, smoothstep(1500.0, 2200.0, alt));
          alb = mix(alb, rock, smoothstep(0.30, 0.55, slope) + smoothstep(1800.0, 3000.0, alt) * 0.6);
          float snowLine = 1500.0 + 450.0 * fb(wm.xz * 0.0006) + 220.0 * (vn(wm.xz * 0.004) - 0.5) - 500.0 * smoothstep(0.35, 0.8, slope);   // steep faces hold less snow
          alb = mix(alb, snow, smoothstep(snowLine, snowLine + 260.0, alt) * smoothstep(0.85, 0.45, slope * 1.1));
          // light: main light (Sun or Moon) with a soft terminator, plus sky light from above and a bounce from below
          float ndl = dot(N, uMoonDir);
          float lit = smoothstep(-0.05, 0.35, ndl) * max(ndl, 0.0);
          if (uShadowOn > 0.5 && lit > 0.002 && dot(uMoonCol, vec3(1.0)) > 0.002) lit *= shadowTo(wm, uMoonDir);   // mountains shade each other when the light is low
          vec3 sky_ = uAmb * (0.45 + 0.75 * N.y) * 1.1 + uHz * 0.06 * (1.0 - N.y);
          vec3 lum = vec3(dot(alb, vec3(0.3, 0.5, 0.2)));
          alb = mix(lum, alb, clamp((dot(uAmb, vec3(10.0)) - 0.7) * 1.2, 0.3, 1.0));      // moonlight and starlight wash colour out
          vec3 col = alb * (sky_ * mix(1.0, cavity, k2) + uMoonCol * lit * 1.9 * mix(1.0, cavity, k2 * 0.6)) * 3.0;
          // haze: distance thickens it toward the horizon colour; the valleys hold a little more
          float f = 1.0 - exp(-pow(dist / 90000.0, 1.2));
          float pool = exp(-alt / 220.0) * (0.45 + 0.55 * fb(wm.xz * 0.00035 + 11.0)) * smoothstep(1200.0, 9000.0, dist);   // mist pools in the low ground, patchy
          f = clamp(f + 0.30 * pool * (1.0 - f), 0.0, 0.985);
          vec3 haze = uHz * 0.95 + uMoonCol * 0.25;
          col = mix(col, haze, f);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    // 48 chunks sharing one vertex buffer; the renderer skips the ones out of view (the mesh is 1.4 M triangles)
    for (const c of terrainChunks(T)) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', gg.attributes.position); g.setAttribute('normal', gg.attributes.normal); g.setIndex(new THREE.BufferAttribute(c.idx, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.sphere[0], c.sphere[1], c.sphere[2]), c.sphere[3] * 1.02);
      sky.scene.add(new THREE.Mesh(g, mat));
    }
  }
  // meadow grass around the observer: thousands of blades, bending in a light breeze, lit like the ground
  {
    const COUNT = innerWidth < 720 ? 16000 : 36000;
    const base = new THREE.InstancedBufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.34, 0.5, 0, 0.34, 0.5, 0, 0, 1, 0], 3)); // a blade in two segments, narrowing to a tip
    base.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    const off = new Float32Array(COUNT * 3), prm = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
      const r = 0.7 + 30 * Math.pow(Math.random(), 1.7), a = Math.random() * Math.PI * 2; // denser near the feet
      off.set([Math.cos(a) * r, -1.6, Math.sin(a) * r], i * 3);
      prm.set([0.12 + Math.random() * 0.34 + r * 0.004, Math.random() * Math.PI * 2, Math.random(), 0.012 + Math.random() * 0.02 + r * 0.0012], i * 4); // height, facing, lean seed, width
    }
    base.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
    base.setAttribute('aPrm', new THREE.InstancedBufferAttribute(prm, 4));
    const gm = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...lightUniforms(), uTime: sky.light.time, uWalk: walk.u },
      vertexShader: `attribute vec3 aOff; attribute vec4 aPrm; uniform float uTime; uniform vec2 uWalk; varying float vH; varying float vSeed; varying float vDist; varying vec3 vN;
        void main(){
          float h = aPrm.x, ang = aPrm.y, w = aPrm.w;
          float up = position.y;
          float sway = sin(uTime * 1.3 + aOff.x * 0.9 + aOff.z * 0.7 + aPrm.z * 6.0) * 0.06 * up * up;
          vec2 dir = vec2(cos(ang), sin(ang));
          vec2 rel = mod(aOff.xz - uWalk + 32.0, 64.0) - 32.0;   // the meadow wraps around you as you walk
          vec3 p = vec3(rel.x, aOff.y, rel.y) + vec3(dir.y * position.x * w, up * h, -dir.x * position.x * w);
          p.xz += dir * (up * up * h * (0.35 + aPrm.z * 0.5) + sway * h);  // blades lean over
          vH = up; vSeed = aPrm.z; vDist = length(rel); vN = normalize(vec3(dir.x, 0.45 - 0.5 * up, dir.y)); // faces sideways, curling over toward the tip
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying float vH; varying float vSeed; varying float vDist; varying vec3 vN; ${LIGHT_U}
        void main(){
          // colour: dark root, saturated middle, paler tip; most blades fresh green, some yellow-dry, a few reddish seed heads
          float dry = smoothstep(0.78, 0.96, vSeed), seedy = smoothstep(0.97, 1.0, vSeed);
          vec3 root = vec3(0.07, 0.13, 0.05), mid = mix(vec3(0.20, 0.45, 0.12), vec3(0.34, 0.48, 0.16), vSeed), tip = mix(vec3(0.46, 0.64, 0.26), vec3(0.66, 0.62, 0.30), vSeed);
          vec3 albedo = mix(mix(root, mid, smoothstep(0.0, 0.45, vH)), tip, smoothstep(0.45, 1.0, vH));
          albedo = mix(albedo, vec3(0.62, 0.55, 0.26) * (0.5 + 0.5 * vH), dry * 0.75);
          albedo = mix(albedo, vec3(0.55, 0.30, 0.18), seedy * smoothstep(0.7, 1.0, vH));
          vec3 N = normalize(vN); if (!gl_FrontFacing) N = vec3(-N.x, N.y, -N.z);
          vec3 L = normalize(uMoonDir); float lum = max(L.y, 0.0);
          float diff = max(dot(N, L), 0.0), back = max(dot(-N, L), 0.0) * 0.5; // sunlight shows through the thin blade from behind
          float ao = mix(0.35, 1.0, smoothstep(0.0, 0.6, vH)); // the base sits in shadow
          vec3 lit = uAmb * ao + uMoonCol * lum * (0.25 + 0.9 * diff + 0.8 * back) * 1.6 * ao;
          vec3 col = albedo * lit * 3.0;
          col = mix(col, uHz * 0.9 + uMoonCol*0.25, smoothstep(18.0, 34.0, vDist) * 0.3);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const grass = new THREE.Mesh(base, gm); grass.frustumCulled = false; sky.scene.add(grass); sky.grass = grass;
  }
  // the sky itself: a gradient dome whose colours follow the Sun's height (night, astronomical/nautical/civil twilight, day), with a glow on the Sun's side
  sky.atm = { uZen: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, -1, 0) }, uGlow: { value: new THREE.Vector3() }, uSunAlt: { value: -30 }, uPhys: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY_R * 1.02, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: sky.atm,
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `varying vec3 vP; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uGlow; uniform float uSunAlt; uniform float uPhys; ${SKY_GLSL}
      void main(){
        float y = clamp(vP.y, 0.0, 1.0);
        vec3 col = mix(uZen, uHor, pow(1.0 - y, 3.2));
        float cs = dot(normalize(vP), normalize(uSunDir)), c = max(cs, 0.0);
        col += uGlow * (pow(c, 6.0) * 0.7 + pow(c, 40.0) * 0.5) * (0.35 + 0.65 * pow(1.0 - y, 1.5)); // twilight glow around the Sun, strongest low down
        if (uPhys > 0.0) col = mix(col, skyPhys(uSunAlt, degrees(asin(y)), cs), uPhys);   // by day: single-scattering Rayleigh and haze (skymodel.js)
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  dome.renderOrder = -100; dome.frustumCulled = false; sky.scene.add(dome);
  // sparse clouds (off by default; they hide the stars behind them): a flat layer projected on a dome, drifting slowly, lit by Sun or Moon
  sky.cloud = { uCol: { value: new THREE.Vector3(0.1, 0.1, 0.1) }, uSunDir: sky.atm.uSunDir };
  const cloud = sky.cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(SKY_R * 0.99, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { ...sky.cloud, uTime: sky.light.time, uWalk: walk.u },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `varying vec3 vP; uniform vec3 uCol; uniform vec3 uSunDir; uniform float uTime; ${NOISE}
      float fbm(vec2 p){ return vn(p)*0.5 + vn(p*2.03+5.1)*0.25 + vn(p*4.1+1.7)*0.125 + vn(p*8.3+9.2)*0.0625; }
      void main(){
        if (vP.y < 0.0) discard;
        vec2 q = vP.xz / (vP.y + 0.18) * 1.3 + vec2(uTime * 0.004, uTime * 0.0015);   // a layer a few km up, drifting slowly
        float d = fbm(q);
        float a = smoothstep(0.56, 0.74, d) * smoothstep(0.0, 0.14, vP.y);               // sparse cover (the fraction is not measured)
        float shade = mix(1.0, 0.55, smoothstep(0.56, 0.9, d));                         // thick parts are darker underneath
        float s = max(dot(normalize(vP), normalize(uSunDir)), 0.0);
        vec3 col = uCol * shade * (1.0 + 1.2 * pow(s, 12.0));                            // brighter edges toward the light
        gl_FragColor = vec4(col, a * 0.92);
      }`,
  }));
  cloud.renderOrder = 5; cloud.frustumCulled = false; cloud.visible = false; sky.scene.add(cloud);
}
// compass labels
const compass = [['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([t, az]) => ({ t, v: new THREE.Vector3(Math.sin(az * DEG) * SKY_R, 0, -Math.cos(az * DEG) * SKY_R) }));

// ---------- the celestial sphere: Milky Way + constellation lines, defined in equatorial coordinates ----------
// A group whose matrix rotates equatorial (x = RA 0h, y = RA 6h, z = north pole) into the local sky frame.
const celestial = new THREE.Group();
celestial.matrixAutoUpdate = false;
sky.scene.add(celestial);
// millions of fainter Gaia stars, streamed by zoom and direction (see tiles.js)
const starTiles = new StarTiles(celestial, SKY_R * 0.999, Math.min(devicePixelRatio, 2), manifest);
// the Milky Way's diffuse light, computed from Gaia's faint stars (see glow.js)
let glowMesh = null, glowRequested = false;
{
  // (The Milky Way photo was removed: the Milky Way is to be drawn from real Gaia stars plus a data-derived glow.)

  // constellation lines (d3-celestial, BSD-3-Clause, Olaf Frohn)
  const eq = (raDeg, decDeg, r) => { const a = raDeg * DEG, d = decDeg * DEG; return [Math.cos(d) * Math.cos(a) * r, Math.cos(d) * Math.sin(a) * r, Math.sin(d) * r]; };
  const pts = [];
  for (const segs of Object.values(conJson.lines)) for (const line of segs) for (let k = 0; k + 1 < line.length; k++) pts.push(...eq(line[k][0], line[k][1], SKY_R * 0.997), ...eq(line[k + 1][0], line[k + 1][1], SKY_R * 0.997));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  sky.conLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x6f86c6, transparent: true, opacity: 0.32, depthWrite: false, clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)] })); // nothing is drawn below the horizon
  celestial.add(sky.conLines);
  sky.conNames = conJson.names.filter((c) => c.rank <= 2).map((c) => ({ name: c.name, v: new THREE.Vector3(...eq(c.ra, c.dec, SKY_R * 0.997)) }));
}
function setCelestialMatrix(lst, phi, P) {
  const sL = Math.sin(lst), cL = Math.cos(lst), sp = Math.sin(phi), cp = Math.cos(phi);
  // rows: scene x = east, y = up, z = -north (same as updateSkyPositions); then precession P
  const M = new THREE.Matrix4().set(
    -sL, cL, 0, 0,
    cp * cL, cp * sL, sp, 0,
    sp * cL, sp * sL, -cp, 0,
    0, 0, 0, 1);
  const Pm = new THREE.Matrix4().set(P[0][0], P[0][1], P[0][2], 0, P[1][0], P[1][1], P[1][2], 0, P[2][0], P[2][1], P[2][2], 0, 0, 0, 0, 1);
  celestial.matrix.multiplyMatrices(M, Pm);
  celestial.matrixWorldNeedsUpdate = true;
}
let showLines = true, showMW = true;

// Sun and Moon at their real angular size (about 0.5 deg across: far smaller than most drawings suggest), phase and position
// from solar.js (Meeus low precision, see CHANGELOG for stated accuracy). Placed just beyond the hills so the horizon hides them.
const BODY_R = SKY_R * 0.99;
// the Moon's near side: NASA Goddard / LRO full-Moon image (credits), north up as seen from the northern hemisphere
const moonRelief = new THREE.TextureLoader().load('assets/moon_relief.png'); // surface slopes from LRO LOLA (see pipeline/build_moon_relief.py): red east, green north
const RELIEF_GAIN = 3.0; // display exaggeration of the real slopes (their rms is only about 3 degrees, so the real relief is faint)
const moonTex = new THREE.TextureLoader().load('assets/moon.jpg'); moonTex.colorSpace = THREE.SRGBColorSpace; moonTex.anisotropy = 4;
const bodies = {
  sun: { mesh: makeSun(), dir: new THREE.Vector3(0, -1, 0), alt: -1 },
  moon: {
    mesh: new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uSun: { value: new THREE.Vector3(0, -1, 0) }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uShine: { value: 0 }, uBoost: { value: 1 }, uMap: { value: moonTex }, uRelief: { value: moonRelief }, uGain: { value: RELIEF_GAIN }, uDay: sky.moonDay = { value: 0 }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uLib: { value: new THREE.Vector3(0, 0, 1) }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uToObs: { value: new THREE.Vector3(0, 0, 1) } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vV; uniform vec3 uSun; uniform vec3 uTint; uniform float uShine; uniform float uBoost; uniform sampler2D uMap; uniform sampler2D uRelief; uniform float uGain; uniform float uDay; uniform vec3 uRight; uniform vec3 uLib; uniform vec3 uUp; uniform vec3 uToObs; varying vec3 vN; void main(){ vec3 n = normalize(vN); vec2 pv = vec2(dot(n, uRight), dot(n, uUp)); vec3 zc = normalize(uLib); vec3 xc = normalize(cross(vec3(0.0, 1.0, 0.0), zc)); vec3 yc = cross(zc, xc); vec3 q = pv.x * xc + pv.y * yc + sqrt(max(0.0, 1.0 - dot(pv, pv))) * zc; vec2 uv = 0.5 + 0.5 * q.xy; vec2 sl = (texture2D(uRelief, clamp(uv, 0.0, 1.0)).rg * 255.0 - 128.0) / 255.0; vec3 nv = vec3(pv, sqrt(max(0.0, 1.0 - dot(pv, pv)))); vec3 ev = normalize(cross(vec3(0.0, 1.0, 0.0), nv) + vec3(1e-4, 0.0, 0.0)); vec3 nvh = cross(nv, ev); vec3 nr = normalize(nv - uGain * (sl.x * ev + sl.y * nvh)); vec3 obs = normalize(vV); vec3 nw = nr.x * uRight + nr.y * uUp + nr.z * obs; float l = max(dot(nw, uSun), 0.0); vec3 alb = texture2D(uMap, clamp(uv, 0.0, 1.0)).rgb * 1.1; vec3 c = alb * uTint * (0.02 + 0.98 * l) * uBoost; c += vec3(0.50, 0.62, 0.95) * 0.025 * uShine * (1.0 - smoothstep(0.0, 0.25, l)); c *= 1.0 + 2.6 * uDay * smoothstep(0.0, 0.3, l); float lum = dot(c, vec3(0.3, 0.5, 0.2)); float alpha = mix(1.0, smoothstep(0.02, 0.22, lum), uDay); float rim = dot(n, normalize(vV)); alpha *= smoothstep(0.0, max(fwidth(rim) * 1.5, 1e-4), rim); gl_FragColor = vec4(c, alpha); }   // by day the unlit part is simply the sky',
    })), dir: new THREE.Vector3(0, -1, 0), alt: -1,
  },
};
for (const k of ['sun', 'moon']) { bodies[k].mesh.visible = false; sky.scene.add(bodies[k].mesh); }

let lat = 20.6, lon = 78.9, approximatePlace = true; // default if we can't guess; user can change
try {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const guess = { 'Asia/Kolkata': [20.6, 78.9], 'Asia/Calcutta': [20.6, 78.9], 'Europe/London': [51.5, -0.1], 'America/New_York': [40.7, -74.0], 'America/Los_Angeles': [34.0, -118.2], 'Europe/Berlin': [52.5, 13.4], 'Asia/Singapore': [1.35, 103.8], 'Australia/Sydney': [-33.9, 151.2] }[tz];
  if (guess) [lat, lon] = guess;
} catch (_) { /* keep default */ }
const approximateCoords = [lat, lon];
try { const sv = JSON.parse(localStorage.getItem('heard-us-pos') || 'null'); if (Array.isArray(sv) && sv.length === 2 && sv.every(Number.isFinite) && Math.abs(sv[0]) <= 90 && Math.abs(sv[1]) <= 180) { [lat, lon] = sv; approximatePlace = false; } } catch (_) { /* no saved place */ }
$('lat').value = lat; $('lon').value = lon;

let showFaint = false;
function lstRad(date, lonDeg) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0);
  return (((gmst + lonDeg) % 360) + 360) % 360 * DEG;
}
// Catalogue positions are J2000/ICRS. The sky tonight is turned slightly by precession (~0.37 deg since 2000),
// so every position goes through P (J2000 -> equator of date, tested against Meeus example 21.b), then
// local sidereal time and latitude, then atmospheric refraction near the horizon.
// "Your sky" normally shows tonight. Choosing a moment (an event or your birthday) shows the sky as it was that night at
// 10 pm local mean solar time at the chosen longitude (so no historical time zones are needed).
let skyDate = null;
const skyAt = () => skyDate || new Date();
const skyYear = () => dateToYear(skyAt());
let skyLabel = '', skyMomentEvent = null;
// Every change of time goes through here. A null date is now. `ahead`: the page chose this time itself, so its label stays when the controls fade.
function showSkyAt(date, label = '', ahead = false) {
  skyDate = date; skyLabel = label;
  document.body.classList.toggle('sky-ahead', ahead);
  document.querySelector('.skynote')?.remove(); // it described the sky at the old time
  updateSkyPositions(); updateWhere(); solarResetClock(skyAt().getTime()); globe.viewRA = null; if (view === 'solar') updateSolar();
}
function setSkyMoment(ev) {
  skyMomentEvent = ev;
  if (!ev || ev.t == null || ev.kind === 'now') return showSkyAt(null);
  if (ev.exact) return showSkyAt(ev.exact, ev.exactLabel);
  const d = yearToDate(ev.t);
  showSkyAt(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 22) - (lon / 15) * 3600000), `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, 10 pm local sun time`);
}
// the skyline: how high the mountains reach at a given compass bearing (radians), so labels and taps ignore stars hidden behind them
sky.horizonAlt = (az) => { let m = 0; for (const t of sky.ridges) m = Math.max(m, t[Math.round((((az / (2 * Math.PI)) % 1) + 1) % 1 * (t.length - 1))]); return m; };
sky.hid = new Uint8Array(N + 1);
function updateSkyPositions() {
  const now = skyAt();
  const lst = lstRad(now, lon);
  const P = precessionMatrix(julianDate(now));
  const phi = lat * DEG, sp = Math.sin(phi), cp = Math.cos(phi), sL = Math.sin(lst), cL = Math.cos(lst);
  const pos = sky.stars.geometry.attributes.position.array;
  for (let i = 0; i < N; i++) {
    const e = applyMat(P, unitVec(S.ra[i], S.dec[i]));
    const hx = cL * e[0] + sL * e[1]; // component along the local meridian
    let up = sp * e[2] + cp * hx;
    const north = cp * e[2] - sp * hx;
    const east = -sL * e[0] + cL * e[1];
    // refraction lifts stars near the horizon (about half a degree at the horizon itself)
    const alt = Math.asin(Math.max(-1, Math.min(1, up)));
    const altR = alt + refractionDeg(alt / DEG) * DEG;
    const horiz = Math.hypot(east, north) || 1, k = Math.cos(altR) / horiz;
    up = Math.sin(altR);
    pos[i * 3] = east * k * SKY_R; pos[i * 3 + 1] = up * SKY_R; pos[i * 3 + 2] = -north * k * SKY_R;
    sky.alt[i] = altR;
    sky.hid[i] = altR < sky.horizonAlt(Math.atan2(east, north)) ? 1 : 0; // behind the mountains
  }
  sky.stars.geometry.attributes.position.needsUpdate = true;
  sky.rings.geometry.setAttribute('position', sky.stars.geometry.attributes.position);
  setCelestialMatrix(lst, phi, P);
  updateBodies(now, lst, phi);
  updateSkyStyle();
}
// Sun/Moon: positions are already for the equator of date (no precession). The Moon is shifted for parallax (observer on the
// surface of a spherical Earth, up to ~1 deg), then both are lifted by refraction like the stars.
// ---- sky colour and daylight from the Sun's height. Keyframes are display (sRGB) colours: [Sun altitude deg, zenith, horizon].
const SKY_KEYS = [[-18, [0.012, 0.020, 0.045], [0.26, 0.29, 0.39]], [-12, [0.03, 0.05, 0.13], [0.30, 0.30, 0.45]], [-9, [0.05, 0.08, 0.20], [0.45, 0.35, 0.50]], [-6, [0.08, 0.13, 0.30], [0.65, 0.42, 0.45]],
  [-3, [0.13, 0.22, 0.46], [0.85, 0.50, 0.40]], [0, [0.20, 0.34, 0.62], [0.97, 0.62, 0.40]], [5, [0.22, 0.40, 0.75], [0.90, 0.76, 0.66]], [30, [0.25, 0.50, 0.88], [0.65, 0.80, 0.95]]];
let showDaylight = true;
const lin = (c) => c.map((x) => Math.pow(x, 2.2));
function skyColours(alt) {
  const K = SKY_KEYS; if (alt <= K[0][0]) return [lin(K[0][1]), lin(K[0][2])]; if (alt >= K[K.length - 1][0]) return [lin(K[K.length - 1][1]), lin(K[K.length - 1][2])];
  let k = 1; while (alt > K[k][0]) k++;
  const f = (alt - K[k - 1][0]) / (K[k][0] - K[k - 1][0]), mix = (a, b) => a.map((x, i) => x + (b[i] - x) * f);
  return [lin(mix(K[k - 1][1], K[k][1])), lin(mix(K[k - 1][2], K[k][2]))];
}
sky.limMag = 6.5; sky.day = 0;
// the naked-eye planets as bright points (position and magnitude from solar.js: tested against Meeus; colours and sizes are display choices)
const PLANET_R_KM = { Mercury: 2439.7, Venus: 6051.8, Mars: 3389.5, Jupiter: 71492, Saturn: 60268, Uranus: 25559, Neptune: 24764 }; // IAU 1-bar / equatorial radii
const PLANET_TINT = { Mercury: [0.95, 0.9, 0.85], Venus: [1, 0.97, 0.88], Mars: [1, 0.6, 0.45], Jupiter: [1, 0.94, 0.84], Saturn: [1, 0.9, 0.68], Uranus: [0.7, 0.9, 0.95], Neptune: [0.6, 0.7, 1] };
sky.planets = (() => {
  const g = new THREE.BufferGeometry(), n = 7;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPx: starTiles.shared.uPx },
    vertexShader: 'attribute float aSize; attribute float aFade; attribute vec3 aCol; uniform float uPx; varying vec3 vC; varying float vF; void main(){ vC = aCol; vF = aFade; gl_PointSize = aSize * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vC; varying float vF; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = 1.0 - smoothstep(0.35, 1.0, d); gl_FragColor = vec4(vC * (1.0 + 1.5 * (1.0 - smoothstep(0.0, 0.5, d))), a * vF); }' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 2; sky.scene.add(pts);
  return { pts, shown: [] };
})();
// point size: the brightness-based dot, or the planet's true angular diameter when the view is zoomed enough that it is larger (telescope)
// Planets as textured, lit globes once they are big enough on screen (telescope). Mars: USGS/NASA Viking colorized mosaic; Jupiter: Cassini cylindrical map (a snapshot from
// December 2000). Both are oriented with the IAU pole and prime meridian and lit from the Sun's true direction as seen from the planet, so the phase is right.
const GLOBE_MAPS = { Mercury: 'assets/mercury.jpg', Mars: 'assets/mars.jpg', Jupiter: 'assets/jupiter.jpg', Saturn: 'assets/saturn.jpg', Venus: 'assets/venus.jpg', Uranus: 'assets/uranus.jpg', Neptune: 'assets/neptune.jpg' }, GLOBE_GAIN = { Mercury: 1.1, Mars: 1.3, Jupiter: 0.5, Saturn: 0.32, Venus: 0.75, Uranus: 0.28, Neptune: 0.5 }; // display brightness (Jupiter's pale clouds would otherwise blow out in the glow pass)
// atmosphere haze colour, strength and limb darkening per planet (real limb darkening and haze, tuned by eye; Mercury has no atmosphere)
const GLOBE_ATM = { Mercury: [[0, 0, 0], 0, 0.25], Venus: [[1.0, 0.82, 0.5], 0.5, 0.45], Mars: [[0.95, 0.6, 0.4], 0.12, 0.3], Jupiter: [[0.9, 0.8, 0.65], 0.2, 0.4], Saturn: [[0.9, 0.8, 0.55], 0.25, 0.4], Uranus: [[0.5, 0.9, 1.0], 0.35, 0.4], Neptune: [[0.3, 0.5, 1.0], 0.4, 0.4] };
const globeVS = 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const globeFS = 'varying vec3 vN; varying vec3 vV; uniform sampler2D uMap; uniform vec3 uX; uniform vec3 uY; uniform vec3 uZ; uniform vec3 uSun; uniform float uGain; uniform float uAlpha; uniform vec3 uAtm; uniform float uLimb; void main(){ vec3 n = normalize(vN); float lon = atan(dot(n, uY), dot(n, uX)), lat = asin(clamp(dot(n, uZ), -1.0, 1.0)); vec3 alb = texture2D(uMap, vec2(lon / 6.2831853 + 0.5, lat / 3.14159265 + 0.5)).rgb; float lit = smoothstep(-0.02, 0.18, dot(n, uSun)); float rim = dot(n, normalize(vV)); float lm = mix(1.0 - uLimb, 1.0, pow(clamp(rim, 0.0, 1.0), 0.5)); float haze = pow(1.0 - clamp(rim, 0.0, 1.0), 3.0) * smoothstep(-0.25, 0.5, dot(n, uSun)); gl_FragColor = vec4(alb * lm * (0.012 + uGain * lit) + uAtm * haze * (0.04 + lit), smoothstep(0.0, max(fwidth(rim) * 1.5, 1e-4), rim) * uAlpha); }';

// comets: JPL Small-Body Database elements (a dated snapshot, web/data/comets.json), two-body motion from solar.js; drawn as soft dots with a faint tail pointing away from the Sun
const COMET_N = 160; sky.comets = { list: [], data: [], shown: [], pts: null };
{
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COMET_N * 3), 3)); g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(COMET_N), 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: starTiles.shared.uPx },
    vertexShader: 'attribute float aSize; uniform float uPx; void main(){ gl_PointSize = aSize * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(1.0 - smoothstep(0.0, 1.0, d), 2.0); gl_FragColor = vec4(vec3(0.62, 0.9, 0.82) * (a * 0.7 + 0.8 * a * a * a), a); }' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 2; sky.scene.add(pts); sky.comets.pts = pts;
  fetch('data/comets.json').then((r) => r.json()).then((j) => { sky.comets.list = j.comets; sky.comets.snapshot = j.snapshot; lastCometJd = null; if (sky.lastJd) updateComets(sky.lastJd, ...(sky.lastArgs || [])); }).catch(() => {});
}
// faintest planet or comet drawn: the sky's limit plus a little, and when zoomed in a few magnitudes more (zooming in shows fainter things, as a telescope does; the stars follow magLimitForFov)
function bodyLimMag() { const f = sky.cam.fov; return Math.min(magLimitForFov(f), sky.limMag + 0.5 + Math.min(3, 1.2 * Math.log10(Math.max(1, 10 / f)))); }
// tails: a schematic dust/ion tail pointing away from the Sun, for comets bright enough to have one; its length is a display rule (longer when brighter and nearer the Sun), not a measurement
const TAIL_MAX = 12;
{
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TAIL_MAX * 9), 3)); g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(TAIL_MAX * 3), 1)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(TAIL_MAX * 3), 1)); g.setAttribute('aV', new THREE.BufferAttribute(new Float32Array(TAIL_MAX * 3), 1));
  g.setDrawRange(0, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float aU; attribute float aA; attribute float aV; varying float vU; varying float vA; varying float vV; void main(){ vU = aU; vA = aA; vV = aV; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vU; varying float vA; varying float vV; void main(){ float across = abs(vV) / max(1.0 - vU, 1e-3); float f = pow(1.0 - vU, 2.0) * (1.0 - smoothstep(0.1, 1.0, across)) * 0.5; gl_FragColor = vec4(vec3(0.6, 0.85, 0.9) * f * vA, f * vA); }' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; sky.scene.add(mesh); sky.comets.tails = mesh;
}
function cometTails(all, toScene) {
  const g = sky.comets.tails.geometry, pos = g.attributes.position, au = g.attributes.aU, aa = g.attributes.aA, av = g.attributes.aV; let n = 0;
  for (const q of all) {
    if (n >= TAIL_MAX) break; if (!q.vis || q.mag > 9.5 || q.rAU > 3) continue;
    const L = Math.min(0.6, 0.13 * Math.pow(1.5 / Math.max(q.rAU, 0.3), 1.5) * Math.pow(10, -0.08 * (q.mag - 5)));  // AU
    const e = [q.g[0] + L * q.anti[0], q.g[1] + L * q.anti[1], q.g[2] + L * q.anti[2]], d = Math.hypot(...e);
    const tip = toScene(Math.atan2(e[1], e[0]), Math.asin(e[2] / d)); if (!tip) continue;
    const head = q.v, len = head.distanceTo(tip); if (len < 1e-6) continue;
    const side = new THREE.Vector3().crossVectors(head, tip.clone().sub(head)).normalize().multiplyScalar(len * 0.05);
    const vs = [head.clone().add(side), head.clone().sub(side), tip], us = [0, 0, 1], vv = [-1, 1, 0], al = Math.min(1, 0.35 + 0.12 * (9.5 - q.mag));
    for (let k = 0; k < 3; k++) { pos.setXYZ(n * 3 + k, vs[k].x, vs[k].y, vs[k].z); au.setX(n * 3 + k, us[k]); av.setX(n * 3 + k, vv[k]); aa.setX(n * 3 + k, al); } n++;
  }
  g.setDrawRange(0, n * 3); pos.needsUpdate = au.needsUpdate = aa.needsUpdate = av.needsUpdate = true;
}
let lastCometJd = null;
function updateComets(jd, sp, cp, sL, cL) {
  const c = sky.comets; if (!c.list.length || sp === undefined) return;
  const P = precessionMatrix(jd), g = c.pts.geometry.attributes, lim = bodyLimMag(); c.data = []; c.shown = [];
  const all = cometsInSky(c.list, jd).filter((q) => Math.abs(q.dtPerihelion) < 900).sort((a, b) => a.mag - b.mag).slice(0, COMET_N);
  const toScene = (ra, dec) => {
    const e = applyMat(P, unitVec(ra, dec)), hx = cL * e[0] + sL * e[1], up0 = sp * e[2] + cp * hx, north = cp * e[2] - sp * hx, east = -sL * e[0] + cL * e[1];
    const alt = Math.asin(Math.max(-1, Math.min(1, up0))), altR = alt + refractionDeg(alt / DEG) * DEG, horiz = Math.hypot(east, north) || 1, k = Math.cos(altR) / horiz;
    const v = new THREE.Vector3(east * k * BODY_R * 0.985, Math.sin(altR) * BODY_R * 0.985, -north * k * BODY_R * 0.985); v.alt = altR; return v;
  };
  all.forEach((q, i) => {
    const v = toScene(q.ra, q.dec);
    q.v = v; q.alt = v.alt; q.vis = v.alt > 0 && q.mag < Math.min(lim, 12); g.position.setXYZ(i, v.x, v.y, v.z);
    g.aSize.setX(i, q.vis ? Math.max(12, Math.min(48, 12 + 2.5 * (6 - q.mag))) : 0); c.data.push(q); if (q.vis) c.shown.push(q);
  });
  cometTails(all, toScene);
  for (let i = all.length; i < COMET_N; i++) g.aSize.setX(i, 0);
  g.position.needsUpdate = g.aSize.needsUpdate = true;
}
// Saturn's cloud bands: a schematic (brightness by latitude, a paler equatorial zone and darker belts, softer toward the poles), not a measured map; the bands are not in their exact places
function saturnBands() {
  const H = 128, d = new Uint8Array(4 * H * 4);
  for (let j = 0; j < H; j++) {
    const lat = (j / (H - 1) - 0.5) * 180, a = Math.abs(lat);
    const k = 1 + 0.05 * Math.sin(a * 0.62) * Math.max(0, 1 - a / 80) + (a < 10 ? 0.06 : 0) - (a > 55 ? 0.1 * (a - 55) / 35 : 0), tint = a > 60 ? [0.9, 0.95, 1.0] : [1, 1, 1];
    for (let i = 0; i < 4; i++) { const o = (j * 4 + i) * 4; d[o] = Math.min(255, 218 * k * tint[0]); d[o + 1] = Math.min(255, 198 * k * tint[1]); d[o + 2] = Math.min(255, 150 * k * tint[2]); d[o + 3] = 255; }
  }
  const t = new THREE.DataTexture(d, 4, H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; return t;
}
sky.globes = {};
for (const [name, url] of Object.entries(GLOBE_MAPS)) {
  // Saturn has no map here: a plain pale-gold sphere (bands not drawn), with its rings below; Venus is a plain pale-cream sphere (its cloud tops show almost no markings in visible light)
  const tex = url ? new THREE.TextureLoader().load(url) : (name === 'Saturn' ? saturnBands() : new THREE.DataTexture(new Uint8Array(name === 'Venus' ? [236, 226, 190, 255] : name === 'Uranus' ? [160, 215, 222, 255] : name === 'Neptune' ? [70, 110, 220, 255] : [214, 196, 150, 255]), 1, 1, THREE.RGBAFormat)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: globeVS, fragmentShader: globeFS,
    uniforms: { uMap: { value: tex }, uX: { value: new THREE.Vector3(1, 0, 0) }, uY: { value: new THREE.Vector3(0, 1, 0) }, uZ: { value: new THREE.Vector3(0, 0, 1) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uGain: { value: GLOBE_GAIN[name] }, uAlpha: { value: 1 }, uAtm: { value: new THREE.Vector3(...GLOBE_ATM[name][0]).multiplyScalar(GLOBE_ATM[name][1]) }, uLimb: { value: GLOBE_ATM[name][2] } } }));
  mesh.visible = false; mesh.renderOrder = 2; if (name === 'Saturn') mesh.material.depthWrite = true; sky.scene.add(mesh); sky.globes[name] = { mesh, eq: null, sunEq: null };
}
// Saturn's rings in the planet's equatorial plane. Radii in Saturn radii (60,268 km): C ring from 74,658 km, B ring 91,975 to 117,507 km, Cassini division to 122,340 km,
// A ring to 136,775 km (Cassini-era values as commonly tabulated; brightness steps are a schematic, not a measured profile). Lit by the Sun; Saturn's shadow on the rings is not drawn.
{
  const ring = new THREE.Mesh(new THREE.RingGeometry(74658 / 60268, 136775 / 60268, 160, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uN: { value: new THREE.Vector3(0, 0, 1) }, uAlpha: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 uSun; uniform vec3 uN; uniform float uAlpha; void main(){ float r = length(vP.xy) * 60268.0; float a = r < 91975.0 ? 0.25 : r < 117507.0 ? 0.9 : r < 122340.0 ? 0.04 : 0.6; float lit = abs(dot(uN, uSun)); gl_FragColor = vec4(vec3(0.84, 0.76, 0.60) * (0.02 + 0.6 * lit), a * uAlpha); }' }));
  ring.visible = false; ring.renderOrder = 3; ring.matrixAutoUpdate = true; sky.scene.add(ring); sky.globes.Saturn.ring = ring;
}

function updateGlobes() { // axes and Sun direction are J2000 equatorial; celestial.matrix turns them into scene coordinates
  for (const g of Object.values(sky.globes)) {
    if (g.ring && !g.mesh.visible) g.ring.visible = false;
    if (!g.eq || !g.mesh.visible) continue; const u = g.mesh.material.uniforms, c = (v, out) => out.set(v[0], v[1], v[2]).applyMatrix4(celestial.matrix).normalize();
    c(g.eq.x, u.uX.value); c(g.eq.y, u.uY.value); c(g.eq.z, u.uZ.value); c(g.sunEq, u.uSun.value);
    if (g.ring) { g.ring.visible = true; g.ring.position.copy(g.mesh.position); g.ring.scale.copy(g.mesh.scale); g.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), u.uZ.value); const ru = g.ring.material.uniforms; ru.uSun.value.copy(u.uSun.value); ru.uN.value.copy(u.uZ.value); }
  }
}
{ const nm = $('names'); if (nm) { const set = () => document.body.classList.toggle('names-off', !nm.checked); nm.addEventListener('change', set); set(); } }
function zoomReadout() {
  if (bodies.moon.mesh.visible) moonGlow();
  if (sky.grass) sky.grass.visible = sky.cam.fov > 22; // zoomed in, you are looking through a telescope: the blades at your feet would fill the view as huge flat shapes
  if (sky.light.far) sky.light.far.value = Math.max(0, Math.min(1, (sky.cam.fov - 2) / 18));   // full strength at a 20 degree field, gone by 2 degrees

  const el = $('zoomRead'), f = sky.cam.fov; if (!el) return;
  el.hidden = !(view === 'sky' && f < 20);
  if (!el.hidden) el.textContent = `Field ${f < 1 ? (f * 60).toFixed(0) + ' arcminutes' : f.toFixed(1) + '°'} · the Moon is 31 arcminutes wide`;
}
let lastPlanetFov = 0;
function planetSizes() {
  const d = sky.planets.data; if (!d) return; lastPlanetFov = sky.cam.fov;
  // visible: above the horizon and brighter than the faintest star drawn in this view (Uranus, 5.7, is a naked-eye limit; Neptune, 7.8, needs the telescope)
  const lim = bodyLimMag(); sky.planets.shown = [];
  d.forEach((q) => { q.vis = q.up && q.mag < lim; if (q.vis) sky.planets.shown.push({ name: q.name, v: q.v }); });
  const f = innerHeight / 2 / Math.tan(sky.cam.fov * DEG / 2), a = sky.planets.pts.geometry.attributes.aSize, fd = sky.planets.pts.geometry.attributes.aFade;
  d.forEach((q, i) => {
    // the glowing dot hands over to the lit globe gradually between 14 and 34 pixels across, so nothing pops
    const gl = sky.globes[q.name], px = 2 * q.rad * f, k = Math.min(1, Math.max(0, (px - 14) / 20)), t = k * k * (3 - 2 * k);
    q.sphere = !!gl && q.vis && t > 0;
    a.setX(i, q.vis && !(q.sphere && t >= 1) ? Math.min(120, Math.max(3, Math.min(13, 3.2 + 2.0 * (2.0 - q.mag)), px)) : 0); fd.setX(i, q.sphere ? 1 - t : 1);
    if (gl) { gl.mesh.visible = q.sphere; if (q.sphere) { gl.mesh.material.uniforms.uAlpha.value = t; if (gl.ring) gl.ring.material.uniforms.uAlpha.value = t; gl.mesh.position.copy(q.v); gl.mesh.scale.setScalar(q.v.length() * Math.tan(q.rad)); } }
  }); a.needsUpdate = true; fd.needsUpdate = true;
}
function updatePlanets(jd, sp, cp, sL, cL) {
  const P = precessionMatrix(jd), g = sky.planets.pts.geometry.attributes, shown = [], data = [];
  planetsInSky(jd).forEach((pl, i) => {
    const e = applyMat(P, unitVec(pl.ra, pl.dec)), hx = cL * e[0] + sL * e[1], up0 = sp * e[2] + cp * hx, north = cp * e[2] - sp * hx, east = -sL * e[0] + cL * e[1];
    const alt = Math.asin(Math.max(-1, Math.min(1, up0))), altR = alt + refractionDeg(alt / DEG) * DEG, horiz = Math.hypot(east, north) || 1, k = Math.cos(altR) / horiz;
    const x = east * k * BODY_R * 0.985, y = Math.sin(altR) * BODY_R * 0.985, z = -north * k * BODY_R * 0.985;
    g.position.setXYZ(i, x, y, z);
    const t = PLANET_TINT[pl.name]; g.aCol.setXYZ(i, t[0], t[1], t[2]);
    data.push({ name: pl.name, mag: pl.mag, distAU: pl.distAU, rad: PLANET_R_KM[pl.name] / (pl.distAU * 149597870.7), vis: false, up: altR > 0, alt: altR, v: new THREE.Vector3(x, y, z) });
  });
  for (const pl of planetsInSky(jd)) { const g = sky.globes[pl.name]; if (g) { g.eq = bodyAxes(pl.name, jd); g.sunEq = pl.sunEq; } }
  sky.planets.data = data; sky.lastJd = jd; sky.lastArgs = [sp, cp, sL, cL]; planetSizes(); updateGlobes(); updateComets(jd, sp, cp, sL, cL);
  g.position.needsUpdate = g.aCol.needsUpdate = true;
}
function updateAtmosphere() {
  const alt = showDaylight ? bodies.sun.alt / DEG : -30;
  const [zen, hor] = skyColours(alt);
  sky.atm.uZen.value.set(...zen); sky.atm.uHor.value.set(...hor);
  sky.atm.uSunDir.value.copy(bodies.sun.dir);
  const wp = Math.max(0, Math.min(1, (alt + 5) / 6)); const wph = wp * wp * (3 - 2 * wp);   // the physical model takes over from -5 to +1 degrees
  sky.atm.uSunAlt.value = alt; sky.atm.uPhys.value = wph;
  { // cloud colour: sunlit white by day, warm and dim at sunset, faint grey in moonlight (display values, not photometric)
    const sa = bodies.sun.alt / DEG, sf = Math.max(0, Math.min(1, (sa + 4) / 12)), warm = Math.max(0, Math.min(1, 1 - sa / 14));
    const mf = Math.max(0, bodies.moon.dir.y) * (sky.moonData ? sky.moonData.illum : 0.5) * 0.09, base = 0.015;
    sky.cloud.uCol.value.set(base + 0.85 * sf * (1 - 0.1 * warm) + mf * 0.8, base + 0.85 * sf * (1 - 0.35 * warm) + mf * 0.86, base + 0.88 * sf * (1 - 0.6 * warm) + mf);
  }
  const tw = Math.max(0, Math.min(1, (alt + 14) / 12)) * (1 - Math.max(0, Math.min(1, alt / 14)));   // twilight glow peaks around the Sun's setting
  sky.atm.uGlow.value.set(1.0, 0.45, 0.18).multiplyScalar(tw * 0.55);
  const ph = wph > 0 ? skyRadiance(alt, 2, 90) : hor;      // haze on the land matches the sky at the horizon, side-on to the Sun
  sky.light.hz.value.set(...hor.map((x, i) => (x + (ph[i] - x) * wph) * 0.9));
  sky.limMag = limitingMag(alt);
  if (manifest.glow && showMW && sky.limMag > 2 && !glowRequested) {
    glowRequested = true;
    makeGlow(celestial, SKY_R * 0.996, (bprp) => tempToRGB(teffFromBprp(bprp)), manifest).then((m) => {
      glowMesh = m; if (m) { m.visible = showMW; updateAtmosphere(); }
    }).catch(() => { glowRequested = false; });
  }
  if (glowMesh) glowMesh.material.uniforms.uGain.value = 0.55 * Math.max(0, Math.min(1, (sky.limMag - 2) / 4.5)); // the Milky Way fades with the star limit as the sky brightens
  syncSkyBloom();
  const day = Math.max(0, Math.min(1, (alt + 6) / 12)); sky.day = day; sky.moonDay.value = day;     // 0 at night, 1 with the Sun well up
  sky.light.amb.value.set(0.022, 0.030, 0.042).lerp(new THREE.Vector3(0.050, 0.062, 0.085), day);
  if (alt > -4) { // the Sun is the main light on the landscape
    const e = Math.max(0, Math.sin(Math.max(alt, 0) * DEG)) ** 0.6 * 0.07 * Math.min(1, (alt + 4) / 6);
    const tn = sky.sunTint || [1, 1, 1]; // the same air-mass reddening as the Sun's disc, so sunrise and sunset light the land orange
    sky.light.moonDir.value.copy(bodies.sun.dir); sky.light.moonCol.value.set(tn[0], tn[1], Math.max(0.2, tn[2])).multiplyScalar(e);
  }
}
function updateBodies(now, lst, phi) {
  const jd = julianDate(now), sp = Math.sin(phi), cp = Math.cos(phi), sL = Math.sin(lst), cL = Math.cos(lst);
  const sun = sunPosition(jd), moon = moonPosition(jd);
  sky.sunData = sun; sky.moonData = moon;
  const place = (b, key, dist, parallax) => {
    const e = unitVec(b.ra, b.dec), hx = cL * e[0] + sL * e[1];
    let up = sp * e[2] + cp * hx, north = cp * e[2] - sp * hx, east = -sL * e[0] + cL * e[1];
    let d = dist;
    if (parallax) { up = up * dist - MOON_PARALLAX_KM; north *= dist; east *= dist; d = Math.hypot(east, north, up); up /= d; north /= d; east /= d; }
    const alt = Math.asin(Math.max(-1, Math.min(1, up))), altR = alt + refractionDeg(alt / DEG) * DEG;
    const horiz = Math.hypot(east, north) || 1, k = Math.cos(altR) / horiz;
    const body = bodies[key];
    body.dir.set(east * k, Math.sin(altR), -north * k);
    body.alt = altR; body.rad = Math.asin(Math.min(1, (key === 'sun' ? 695700 : 1737.4) / d));
    body.mesh.position.copy(body.dir).multiplyScalar(BODY_R);
    body.mesh.scale.setScalar(BODY_R * Math.tan(body.rad));
    body.mesh.visible = altR > -body.rad;
    // near the horizon: the air reddens the light (colour ratios from the extinction per air mass, softened for display) and refraction lifts
    // the lower limb more than the upper, so the disc is squashed vertically (apparent height = 2 r - (R(alt - r) - R(alt + r)))
    const X = airmass(altR / DEG), fr = Math.pow(10, -0.4 * (EXT_R - EXT_V) * X), fb = Math.pow(10, -0.4 * (EXT_B - EXT_V) * X), fm = Math.max(fr, 1, fb);
    const tint = [fr / fm, 1 / fm, fb / fm].map((x) => Math.max(0.12, Math.pow(x, 0.4)));
    if (key === 'sun') sky.sunTint = tint;
    if (key === 'sun') body.mesh.userData.uTint.value.set(tint[0], Math.pow(tint[1], 0.6), tint[2]); else body.mesh.material.uniforms.uTint.value.set(tint[0], tint[1], tint[2]);
    const a = alt / DEG, r = body.rad / DEG, sq = 1 - (refractionDeg(a - r) - refractionDeg(a + r)) / (2 * r);
    body.squash = Math.max(0.6, Math.min(1, sq)); body.mesh.scale.y = body.mesh.scale.x * body.squash;
  };
  place(sun, 'sun', sun.distKm, false);
  place(moon, 'moon', moon.distKm, true);
  // moonlight on the landscape: strength from the Moon's height and lit fraction (full moon overhead is about 0.25 in these units)
  const mu = Math.max(0, bodies.moon.dir.y) * moon.illum * moon.illum;
  sky.light.moonDir.value.copy(bodies.moon.dir); sky.light.moonCol.value.set(0.78, 0.86, 1.0).multiplyScalar(0.05 * mu);
  updateAtmosphere();
  bodies.moon.mesh.material.uniforms.uSun.value.copy(bodies.sun.dir); // Sun's direction lights the Moon's phase
  { // near-side orientation: north up on the sky, image right = sky west; the face that looks at us is the one drawn (shifted by the optical libration below)
    const u = bodies.moon.mesh.material.uniforms, r = bodies.moon.dir, P = new THREE.Vector3(0, Math.sin(phi), -Math.cos(phi));
    const right = new THREE.Vector3().crossVectors(r, P).normalize(), up = new THREE.Vector3().crossVectors(right, r).normalize();
    u.uRight.value.copy(right); u.uUp.value.copy(up);
    const lL = moon.libL * DEG, lB = moon.libB * DEG; u.uLib.value.set(Math.cos(lB) * Math.sin(lL), Math.sin(lB), Math.cos(lB) * Math.cos(lL)); // libration: which point of the surface faces us
  }
  updatePlanets(jd, sp, cp, sL, cL);
  moonGlow();
  bodies.moon.mesh.material.uniforms.uShine.value = Math.pow(1 - moon.illum, 1.5);   // earthshine: the Earth seen from the Moon is nearly full when the Moon is new
}
// The Sun is drawn at its true size, the same scale as the Moon. To the eye it is a blaze with no surface to see, so at a wide field it is golden white inside a glare;
// zoom in (as through a solar filter) and the glare fades and the surface with its spots appears.
function sizeSun() {
  const b = bodies.sun, g = sky.sunGlare || (sky.sunGlare = makeGlare()); g.visible = b.mesh.visible; if (!b.mesh.visible) return;
  const px = b.rad * innerHeight / 2 / Math.tan(sky.cam.fov * DEG / 2), blaze = 1 - Math.max(0, Math.min(1, (px - 9) / 36)), u = b.mesh.userData;
  u.uBlaze.value = blaze; u.uGlow.value = 1 - 0.6 * blaze; if (!reduceMotion) u.uTime.value = performance.now() / 1000;
  const covered = Math.max(0, Math.min(1, (b.rad + bodies.moon.rad - b.dir.angleTo(bodies.moon.dir)) / (2 * b.rad))); // the Moon taking the light away in an eclipse
  g.material.opacity = blaze * (1 - covered); g.material.color.setRGB(...(sky.sunTint || [1, 1, 1])); g.position.copy(b.mesh.position).multiplyScalar(0.999); g.scale.setScalar(BODY_R * Math.max(260, 24 * px) / (innerHeight / 2 / Math.tan(sky.cam.fov * DEG / 2))); // never less than 260 pixels across
}
function makeGlare() { // a bright core falling away softly, with the faint rays an eye sees round a very bright light
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, col] of [[0, 'rgba(255,250,225,1)'], [0.06, 'rgba(255,236,170,.85)'], [0.14, 'rgba(255,208,110,.36)'], [0.4, 'rgba(255,196,100,.09)'], [1, 'rgba(255,190,100,0)']]) r.addColorStop(at, col);
  g.fillStyle = r; g.fillRect(0, 0, 256, 256); g.translate(128, 128);
  for (let k = 0; k < 12; k++) { const len = k % 3 ? 62 : 112, ray = g.createLinearGradient(0, 0, len, 0); ray.addColorStop(0, 'rgba(255,232,170,.35)'); ray.addColorStop(1, 'rgba(255,232,170,0)'); g.fillStyle = ray; g.beginPath(); g.moveTo(0, -1.6); g.lineTo(len, 0); g.lineTo(0, 1.6); g.fill(); g.rotate(Math.PI / 6); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.material.map.colorSpace = THREE.SRGBColorSpace; sky.scene.add(s); return s;
}
// To the eye the Moon is dazzling, not a small grey disc: seen at a wide field it is brightened and wears a soft halo as strong as its lit fraction;
// zoomed in (through a telescope) both fade away and the true surface shows.
function moonGlow() {
  const m = bodies.moon, u = m.mesh.material.uniforms, wide = Math.max(0, Math.min(1, (sky.cam.fov - 1.5) / 14)), lit = sky.moonData ? sky.moonData.illum : 0.5;
  u.uBoost.value = 1 + 3.2 * wide;
  if (!sky.moonHalo) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,250,235,.5)'); r.addColorStop(0.09, 'rgba(235,240,255,.38)'); r.addColorStop(0.3, 'rgba(180,200,255,.13)'); r.addColorStop(1, 'rgba(160,185,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    sky.moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sky.scene.add(sky.moonHalo);
  }
  const h = sky.moonHalo; h.visible = m.mesh.visible && wide > 0; h.material.opacity = (0.12 + 0.88 * Math.pow(lit, 1.4)) * wide; h.position.copy(m.mesh.position).multiplyScalar(1.002); h.scale.setScalar(m.mesh.scale.x * 22);
}
function updateSkyStyle() {
  const g = sky.stars.geometry.attributes, rg = sky.rings.geometry.attributes;
  const year = nowYear();
  for (let i = 0; i < N; i++) {
    const m = S.mag[i];
    const visible = S.vis[i] || showFaint;
    const above = sky.alt[i] > -0.5 * DEG;
    // atmospheric extinction: air mass (Kasten & Young) times 0.20 mag per air mass dims the star, and the bluer light is dimmed more (B 0.33, R 0.12)
    const X = airmass(sky.alt[i] / DEG), mEff = m + EXT_V * X;
    let size = Math.max(2.6, 20 * Math.pow(10, -0.12 * (mEff + 1.5)));
    let alpha = Math.min(1, Math.max(0.35, 0.45 + (6.5 - mEff) / 6));
    if (!S.vis[i]) { size = 2.2; alpha = 0.35; }
    alpha *= Math.max(0, Math.min(1, (sky.limMag - mEff) / 1.2 + 0.15)); // daylight and the air drown the fainter stars first
    if (!visible || !above || alpha < 0.01) { size = 0; alpha = 0; }
    g.size.array[i] = size * DPR; g.alpha.array[i] = alpha;
    const fr = Math.pow(10, -0.4 * (EXT_R - EXT_V) * X), fb = Math.pow(10, -0.4 * (EXT_B - EXT_V) * X), fm = Math.max(fr, 1, fb); // colour shift relative to V
    g.color.array[i * 3] = Math.min(1, S.rgb[i * 3] * fr / fm * (fm > 1 ? 1 : 1)); g.color.array[i * 3 + 1] = S.rgb[i * 3 + 1] / fm; g.color.array[i * 3 + 2] = S.rgb[i * 3 + 2] * fb / fm;
    const st = size > 0 ? reachedState(i, active, year) : 0; // rings follow the star: gone when daylight hides it
    g.reached.array[i] = st;
    rg.size.array[i] = st ? Math.max(9, size * 1.9) * DPR : 0;
    rg.alpha.array[i] = 1; rg.reached.array[i] = st;
  }
  for (const k of ['size', 'alpha', 'reached', 'color']) g[k].needsUpdate = true;
  for (const k of ['size', 'alpha', 'reached']) rg[k].needsUpdate = true;
}
// look-around controls
let yaw = 180 * DEG, pitch = 35 * DEG; // start facing south, looking up
// walking: W/S or Up/Down arrows forward/back, A/D or Left/Right arrows sideways (Shift to hurry). The stars, Sun, Moon and mountains
// are effectively at infinity and do not move; the meadow slides past. Pointer drag still turns your head.
let shiftDown = false;
addEventListener('keydown', (e) => { if (e.key === 'Shift') shiftDown = true; });
addEventListener('keyup', (e) => { if (e.key === 'Shift') shiftDown = false; });
const WALK_KEYS = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r' };
addEventListener('keydown', (e) => {
  const k = WALK_KEYS[e.key.toLowerCase()]; if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.matches?.('input, select, textarea, [contenteditable]')) return;
  if (view !== 'sky') return;
  sky.walk.keys.add(k); e.preventDefault();
});
addEventListener('keyup', (e) => { const k = WALK_KEYS[e.key.toLowerCase()]; if (k) sky.walk.keys.delete(k); });
addEventListener('blur', () => sky.walk.keys.clear());
addEventListener('keydown', (e) => { // Escape closes the message box first, then the open star or day panel
  if (e.key !== 'Escape') return;
  if (document.getElementById('flight')) return; // the film handles its own Escape
  const box = document.getElementById('msgBox'); if (box) { box.remove(); return; }
  const info = $('info'); if (info && info.classList.contains('on')) info.classList.remove('on');
});
function stepWalk(dt, fast) {
  const w = sky.walk, K = w.keys; if (!K.size) return;
  const f = (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0), r = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0), v = (fast ? 7 : 2.2) * dt;
  w.x += (Math.sin(yaw) * f + Math.cos(yaw) * r) * v; w.z += (-Math.cos(yaw) * f + Math.sin(yaw) * r) * v;
  w.u.value.set(w.x, w.z);
}
function applySkyCam() {
  pitch = Math.max(-60 * DEG, Math.min(89.9 * DEG, pitch));
  const d = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  sky.cam.position.set(0, 0, 0); sky.cam.lookAt(d);
}
applySkyCam();

// =====================================================================
// SPACE VIEW: the neighbourhood from outside, in light-years
// =====================================================================
const space = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 20000) };
space.scene.background = new THREE.Color('#03050b');
space.cam.position.set(150, 110, 190);
space.controls = new OrbitControls(space.cam, renderer.domElement);
space.controls.enableDamping = true; space.controls.minDistance = 5; space.controls.maxDistance = 2500;
space.controls.enabled = false;
const NEAR_LY = 130;
space.idx = []; for (let i = 0; i < N; i++) if (S.d50[i] <= NEAR_LY) space.idx.push(i);
space.stars = makePoints(space.idx.length, starFrag);
space.rings = makePoints(space.idx.length, ringFrag);
space.stars.material.uniforms.uTint.value = 0.65; // reached stars turn signal-blue
space.stars.material.uniforms.uTwinkle.value = 0;
space.scene.add(space.stars, space.rings);
space.xyz = new Float32Array(space.idx.length * 3);
// equatorial -> scene: x = toward RA 0, y = north celestial pole, z = toward RA 6h (flipped for right-handedness)
function eqVec(ra, dec, d) { return [Math.cos(dec) * Math.cos(ra) * d, Math.sin(dec) * d, -Math.cos(dec) * Math.sin(ra) * d]; }
{
  const p = space.stars.geometry.attributes.position.array;
  space.idx.forEach((i, k) => { const v = eqVec(S.ra[i], S.dec[i], S.d50[i]); p.set(v, k * 3); space.xyz.set(v, k * 3); });
  space.rings.geometry.setAttribute('position', space.stars.geometry.attributes.position);
}
// the Sun / Earth: the Sun itself, held at the same size on screen however far away you are
const spaceSun = makeSun(); space.scene.add(spaceSun);
function sizeSpaceSun() {
  spaceSun.scale.setScalar(8 * space.cam.position.length() * 2 * Math.tan(space.cam.fov * DEG / 2) / innerHeight);
  if (!reduceMotion) spaceSun.userData.uTime.value = performance.now() / 1000;
}
// distance rings on the ecliptic plane + Earth transit zone
const eclNormal = new THREE.Vector3(...eqVec(-Math.PI / 2, Math.PI / 2 - OBLIQ, 1)).normalize(); // ecliptic north pole: RA 18h, Dec +66.56
const eclGroup = new THREE.Group();
eclGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), eclNormal);
space.scene.add(eclGroup);
for (const r of [25, 50, 100]) {
  const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 181 }, (_, k) => new THREE.Vector3(Math.cos(k * 2 * DEG) * r, 0, Math.sin(k * 2 * DEG) * r)));
  eclGroup.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x5a6a99, transparent: true, opacity: 0.28 })));
}
{
  // the transit zone is a very thin wedge (+/-0.27 deg) around the ecliptic plane: drawn as a faint amber sheet
  const g = new THREE.RingGeometry(0.5, NEAR_LY, 128, 1);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color: 0xffc978, transparent: true, opacity: 0.0035, side: THREE.DoubleSide, depthWrite: false });
  eclGroup.add(new THREE.Mesh(g, m));
}
// the expanding wavefront
const shellMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uCol: { value: new THREE.Color('#7fd6ff') } },
  vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float e = 1.0 - abs(dot(vN, vV)); float f = pow(e, 2.5); gl_FragColor = vec4(uCol * 0.8 + vec3(0.25) * pow(e, 8.0), 0.008 + f * 0.26 + pow(e, 10.0) * 0.3); }`, // thin in the middle, bright at the limb: a hollow shell, not a disc
});
const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), shellMat);
space.scene.add(shell);
// The apparent limb of the reply sphere, drawn at half the outward radius.
const replyPoints = Array.from({ length: 192 }, (_, k) => {
  const angle = 2 * Math.PI * k / 192;
  return new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
});
const replyRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(replyPoints),
  new THREE.LineBasicMaterial({ color: '#a7efaf', transparent: true, opacity: 0.95, depthTest: false }));
replyRing.renderOrder = 2;
space.scene.add(replyRing);
// Radio ripples: three faint wavefronts that keep leaving Earth and run out to the edge of the signal, so the bubble reads as something spreading (still with reduced motion).
const ripples = [0, 1, 2].map(() => { const m = new THREE.Mesh(shell.geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uCol: shellMat.uniforms.uCol, uA: { value: 0 } }, vertexShader: shellMat.vertexShader, fragmentShader: 'uniform vec3 uCol; uniform float uA; varying vec3 vN; varying vec3 vV; void main(){ float e = 1.0 - abs(dot(vN, vV)); gl_FragColor = vec4(uCol, uA * pow(e, 5.0)); }' })); m.visible = false; space.scene.add(m); return m; });
function spreadRipples() {
  const t = performance.now() / 5200;
  ripples.forEach((m, k) => { const f = (t + k / 3) % 1; m.visible = shell.visible && !reduceMotion; if (m.visible) { m.scale.setScalar(Math.max(0.001, shell.scale.x * (0.06 + 0.94 * f))); m.material.uniforms.uA.value = 0.5 * Math.sin(Math.PI * f); } });
}
// beamed message: a line toward the target with a pulse
const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineBasicMaterial({ color: 0xffc978 }));
const beamHead = makePoints(1, starFrag);
{ const a = beamHead.geometry.attributes; a.size.array[0] = 16 * DPR; a.alpha.array[0] = 1; a.color.array.set([1, 0.8, 0.5]); }
space.scene.add(beam, beamHead);

// =====================================================================
// SOLAR VIEW: the planets from above the ecliptic. Orbits are to scale (AU); the bodies are dots, not to scale.
// =====================================================================
const solar = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 4000), labels: [], earth: null };
solar.scene.background = new THREE.Color('#03050b');
const SOLAR_FROM = new THREE.Vector3(0, 44, 46); solar.cam.position.copy(SOLAR_FROM); // low enough that the orbits read as a disc in space, not as circles on a page
solar.controls = new OrbitControls(solar.cam, renderer.domElement);
solar.controls.enableDamping = true; solar.controls.minDistance = 0.4; solar.controls.maxDistance = 200; solar.controls.enabled = false;
const PLANET_COL = { Mercury: 0xb5b1a8, Venus: 0xe8cf9a, Earth: 0x6fa8ff, Mars: 0xd8774f, Jupiter: 0xd9b48a, Saturn: 0xe3d3a1, Uranus: 0x9fd6e0, Neptune: 0x6f8cff };
const ecl = (p) => new THREE.Vector3(p[0], p[2], -p[1]); // ecliptic x,y,z (AU) -> scene (y up = ecliptic north)
{
  const eg = solar.scene;
  const sunDot = makePoints(1, starFrag); const a = sunDot.geometry.attributes; a.size.array[0] = 18 * DPR; a.alpha.array[0] = 1; a.color.array.set([1, 0.93, 0.7]);
  eg.add(sunDot); solar.sunDot = sunDot;
  solar.dots = makePoints(PLANET_NAMES.length, starFrag);
  const da = solar.dots.geometry.attributes;
  PLANET_NAMES.forEach((n, k) => { const c = new THREE.Color(PLANET_COL[n]); da.color.array.set([c.r, c.g, c.b], k * 3); da.size.array[k] = (n === 'Earth' ? 14 : 10) * DPR; da.alpha.array[k] = 1; });
  eg.add(solar.dots);
  solar.orbits = PLANET_NAMES.map((n) => { const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x5a6a99, transparent: true, opacity: 0.45 })); eg.add(l); return l; });
  // light-time rings around the Sun in the ecliptic plane: how far a signal travels in 1, 2 and 4 hours
  solar.rings = [1, 2, 4].map((h) => { const r = h * 60 / LIGHT_AU_MIN; const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 181 }, (_, k) => new THREE.Vector3(Math.cos(k * 2 * DEG) * r, 0, Math.sin(k * 2 * DEG) * r))); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x7fd6ff, transparent: true, opacity: 0.22 })); eg.add(l); return { h, r, v: new THREE.Vector3(r, 0, 0) }; });
}
// Simulated clock: starts at the chosen moment (now, or a picked date) and runs at `rate` simulated seconds per real second.
// With reduced motion it advances in whole-second steps instead of smoothly.
solar.clock = { t0: Date.now(), p0: performance.now(), rate: 1 };
solar.signal = null; // { t: ms when sent, c: scene position of Earth then }
solar.signalRing = (() => { const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 181 }, (_, k) => new THREE.Vector3(Math.cos(k * 2 * DEG), 0, Math.sin(k * 2 * DEG)))); const l = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })); l.visible = false; l.frustumCulled = false; solar.scene.add(l); return l; })();
const solarNow = () => { const c = solar.clock, el = performance.now() - c.p0; return c.t0 + (reduceMotion ? Math.floor(el / 1000) * 1000 : el) * c.rate; };
function solarResetClock(ms) { solar.clock.t0 = ms; solar.clock.p0 = performance.now(); }
function solarSetRate(r) { solarResetClock(solarNow()); solar.clock.rate = r; document.querySelectorAll('#solarPanel [data-rate]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.rate === r)); }
const fmtUTC = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
const fmtLT = (m) => m < 90 ? `${m < 10 ? m.toFixed(1) : Math.round(m)} minutes` : `${(m / 60).toFixed(1)} hours`;
let solarOrbitJd = null;
// The globes, the Sun and the stars of the Planets view (orrery.js), built the first time the view is used.
function orrery() {
  if (solar.orrery) return solar.orrery;
  const eps = 23.4393 * DEG, ce = Math.cos(eps), se = Math.sin(eps), sp = [], sc = [];
  for (let i = 0; i < N; i++) if (S.vis[i]) { const u = unitVec(S.ra[i], S.dec[i]), y = u[1] * ce + u[2] * se, z = -u[1] * se + u[2] * ce, v = ecl([u[0], y, z]), b = Math.max(0.18, Math.min(1, (6.6 - S.mag[i]) / 5)); sp.push(v.x, v.y, v.z); sc.push(S.rgb[i * 3] * b, S.rgb[i * 3 + 1] * b, S.rgb[i * 3 + 2] * b); }
  solar.orrery = makeOrrery({ scene: solar.scene, camera: solar.cam, controls: solar.controls, names: PLANET_NAMES, maps: GLOBE_MAPS, stars: { pos: new Float32Array(sp), col: new Float32Array(sc) }, reduceMotion });
  solar.dots.visible = false; solar.sunDot.visible = false; solar.orbits.forEach((l) => { l.visible = false; });
  return solar.orrery;
}
// Tap a globe to fly to it (its card opens); tap empty space to come back.
{
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = view === 'solar' ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || view !== 'solar' || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || performance.now() - down.t > 700) { down = null; return; }
    down = null; solarFocus(orrery().pick(e.clientX, e.clientY));
  });
}
// Small screens fold the panel (atlas.css has the same limits). There the picture is centred in the space that the panel, the figures and a planet's card leave
// free, and until the visitor moves the view it holds the Sun and all the planets.
const smallScreen = matchMedia('(max-width: 720px), (max-height: 520px)');
function fitOrbits(ease) {
  if (view !== 'solar' || $('solarPanel').matches('.open:not(.focused)')) return;
  const cam = solar.cam, w = innerWidth, h = innerHeight;
  if (!smallScreen.matches) { cam.clearViewOffset(); return; }
  const box = (el) => el.getBoundingClientRect(), panel = box($('solarPanel')), card = $('info').classList.contains('on') && $('info'), foot = document.querySelector('footer');
  let left = 0, top = panel.top, right = w, bottom = h;
  if (w > h) { left = panel.right; if (card) right = box(card).left; }
  else { top = panel.bottom; bottom = box(card || (getComputedStyle(foot).visibility === 'hidden' ? $('credits') : foot)).top; }
  solar.shift = [(w - left - right) / 2, (h - top - bottom) / 2];
  if (!ease || !cam.view?.enabled) cam.setViewOffset(w, h, ...solar.shift, w, h);
  if (orrery().focused || (solar.fitted && cam.position.distanceTo(solar.fitted) > 1)) return;
  const edge = 34; // px: half of Saturn with its rings
  solar.fitted = cam.position.copy(closestView(Object.values(solar.pos), SOLAR_FROM, h / 2 / Math.tan(cam.fov * DEG / 2), (right - left) / 2 - edge, (bottom - top) / 2 - edge)).clone();
}
$('solarToggle').onclick = () => { $('solarToggle').setAttribute('aria-expanded', $('solarPanel').classList.toggle('open')); fitOrbits(); };
const destination = $('destination');
for (const name of ['Sun', ...PLANET_NAMES]) destination.add(new Option(name, name));
destination.onchange = () => solarFocus(destination.value || null);
function solarFocus(name) {
  destination.value = name || '';
  $('solarPanel').classList.toggle('focused', !!name);
  $('earthExplore').hidden = name !== 'Earth';
  const o = orrery(); if (!name && !o.focused) return; o.flyTo(name);
  const q = sky.planets.data?.find((x) => x.name === name);
  if (name === 'Sun') showBody('sun'); else if (q) showPlanet(q); else $('info').classList.remove('on');
  fitOrbits(true);
}
function updateSolar(full = true) { // positions every frame; orbit lines and the text a few times a second (orbits shift only ~0.003 AU per century)
  const ms = solarNow(), jd = julianDate(new Date(ms)), P = planetPositions(jd);
  const pos = solar.dots.geometry.attributes.position.array;
  solar.pos = {};
  const redraw = solarOrbitJd == null || Math.abs(jd - solarOrbitJd) > 3650;
  PLANET_NAMES.forEach((n, k) => {
    const v = ecl(P[n].xyz); pos.set([v.x, v.y, v.z], k * 3); solar.pos[n] = v;
    if (redraw) { const op = P[n].orbit(240).map(ecl); solar.orbits[k].geometry.setFromPoints(op); orrery().setOrbit(n, op); }
  });
  if (redraw) solarOrbitJd = jd;
  solar.dots.geometry.attributes.position.needsUpdate = true;
  orrery().update(solar.pos, jd);
  // the signal ring: a circle of radius c * (time since sent), centred where Earth was, in the ecliptic plane
  const sg = solar.signal, ring = solar.signalRing;
  if (sg) {
    const sec = (ms - sg.t) / 1000, rAU = sec / 60 / LIGHT_AU_MIN;
    ring.visible = rAU > 0 && rAU < 400; ring.position.copy(sg.c); ring.scale.set(Math.max(rAU, 1e-9), 1, Math.max(rAU, 1e-9));
    if (full) {
      $('solarRing').hidden = false;
      $('solarRing').textContent = `Signal sent ${fmtUTC(sg.t).slice(5, 16)}: ${fmtLT(sec / 60)} of light travel, ${rAU < 0.01 ? rAU.toFixed(5) : rAU < 10 ? rAU.toFixed(2) : rAU.toFixed(1)} AU out. The ring stays put while Earth moves on.`;
    }
  } else { ring.visible = false; $('solarRing').hidden = true; }
  if (!full) return;
  const E = solar.pos.Earth, lt = (n) => E.distanceTo(solar.pos[n]) * LIGHT_AU_MIN; // light minutes from Earth now
  const y = new Date(ms).getUTCFullYear(), real = solar.clock.rate === 1 && !skyDate;
  $('solarWhen').textContent = real ? 'The planets now' : skyDate && solar.clock.rate === 1 ? `The planets on ${skyLabel}` : 'The planets (simulated time)';
  $('solarClock').textContent = fmtUTC(ms) + (solar.clock.rate > 1 ? `  (${solar.clock.rate === 3600 ? '1 hour' : solar.clock.rate === 86400 ? '1 day' : '10 days'} per second)` : '');
  const sp = orbitalSpeedKmS('Earth', jd);
  const pxAU = 2 * solar.cam.position.distanceTo(solar.controls.target) * Math.tan(solar.cam.fov * DEG / 2) / innerHeight; // AU per screen pixel
  const pxDays = pxAU / (sp.speed * 86400 / 149597870.7);
  $('solarSpeed').innerHTML = `Earth: <b>${sp.speed.toFixed(2)} km/s</b>, ${sp.r.toFixed(4)} AU from the Sun. <span class="muted">At true real time this is nearly invisible: about ${pxDays < 1 ? Math.round(pxDays * 24) + ' hours' : pxDays.toFixed(1) + ' days'} per pixel at this zoom.</span>`;
  $('solarHow').innerHTML = `Speed by the vis-viva equation, v² = GM(2/r − 1/a), from the same Standish elements, with GM☉ = 1.3271244×10²⁰ m³/s² (IAU 2015). We estimate the speed of the Earth–Moon system’s centre of mass. On seven sample dates from 1949 to 2047, the difference from <a href="https://docs.astropy.org/en/stable/coordinates/solarsystem.html" target="_blank" rel="noopener noreferrer">Astropy’s built-in ephemeris</a> was under 0.01 km/s. It varies from about 29.3 km/s in July to 30.3 km/s in January.${reduceMotion ? ' Reduced motion is on, so the clock steps once a second instead of moving smoothly.' : ''}`;
  $('solarLines').innerHTML = `Light from Earth takes about 1.3 seconds to reach the Moon on average. It reaches Mars in ${fmtLT(lt('Mars'))}, Jupiter in ${fmtLT(lt('Jupiter'))} and Neptune in ${fmtLT(lt('Neptune'))} (at these positions; these times change as the planets move). Light travels about 63,241 AU in a Julian year (365.25 days). These are travel times, independent of detectability.${y < 1800 || y > 2050 ? ' <span class="muted">This date is outside the model\'s 1800-2050 range, so positions are extrapolated and less certain.</span>' : ''}`;
}
document.querySelectorAll('#solarPanel [data-rate]').forEach((b) => { b.onclick = () => { solarSetRate(+b.dataset.rate); updateSolar(); }; });
$('solarNow').onclick = () => { globe.viewRA = null; solarSetRate(1); setSkyMoment(null); solarResetClock(Date.now()); updateSolar(); };
$('solarSignal').onclick = () => { if (solar.clock.rate > 3600) solarSetRate(3600); /* faster than this the ring crosses the picture in under a second */ solar.signal = { t: solarNow(), c: solar.pos.Earth.clone() }; updateSolar(); };
// Render the same Earth meshes, textures, spin and sunlight into the Planets locator.
// A second camera on the existing renderer avoids another WebGL context and texture uploads.
const globe = {
  cv: $('globe'), viewRA: null, last: 0,
  scene: new THREE.Scene(), camera: new THREE.OrthographicCamera(-1.06,1.06,1.06,-1.06,.1,10),
};
globe.ctx = globe.cv.getContext('2d');
globe.scene.background = new THREE.Color(0x0a172b);
function drawGlobe(jd) {
  const source = orrery().globes.Earth;
  const { ctx, cv, scene, camera } = globe;
  if (!globe.tilt) {
    globe.tilt = new THREE.Group();
    globe.tilt.quaternion.copy(source.tilt.quaternion);
    const ball = new THREE.Group();
    for (const mesh of source.ball.children) {
      const layer = new THREE.Mesh(mesh.geometry, mesh.material);
      layer.scale.copy(mesh.scale);
      ball.add(layer);
    }
    globe.tilt.add(ball);
    scene.add(globe.tilt);
  }
  const earth = globe.tilt.children[0];
  earth.rotation.copy(source.ball.rotation);
  const sun = sunPosition(jd), sidereal = gmstDeg(jd);
  // Fixed among the stars so rotation is visible. At 10 days/s track the day side
  // instead, avoiding a ten-hertz flash of the night side.
  const fast = solar.clock.rate > 86400;
  if (globe.viewRA == null || fast) globe.viewRA = sun.ra / DEG + 52;
  const tilt = globe.tilt.quaternion;
  vectorAt(16, globe.viewRA, camera.position).applyQuaternion(tilt).multiplyScalar(3);
  camera.up.set(0,1,0).applyQuaternion(tilt);
  camera.lookAt(0,0,0);

  // Copy the small viewport before the full Planets frame replaces it.
  const screen = renderer.domElement, w = Math.min(cv.width,screen.width,screen.height);
  const size = w / renderer.getPixelRatio(), old = renderer.getViewport(new THREE.Vector4());
  renderer.setViewport(0,0,size,size);
  renderer.setScissor(0,0,size,size);
  renderer.setScissorTest(true);
  try {
    renderer.render(scene,camera);
    ctx.drawImage(screen, 0,screen.height-w,w,w, 0,0,cv.width,cv.height);
  } finally {
    renderer.setScissorTest(false);
    renderer.setViewport(old);
  }
  const here = vectorAt(lat,lon + sidereal);
  const altitude = Math.asin(THREE.MathUtils.clamp(here.dot(vectorAt(sun.dec / DEG, sun.ra / DEG)), -1, 1)) / DEG;
  here.applyQuaternion(tilt);
  const visible = here.dot(camera.position) > 0;
  if (visible) {
    here.project(camera);
    const x = cv.width * (1 + here.x) / 2, y = cv.height * (1 - here.y) / 2;
    ctx.beginPath(); ctx.arc(x,y,5,0,Math.PI*2);
    ctx.fillStyle = '#ffd36a'; ctx.fill();
    ctx.strokeStyle = '#20130a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(x,y,9,0,Math.PI*2);
    ctx.strokeStyle = '#ffd36a'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  const place = visible ? 'Gold dot · Your place' : 'Your place is on the far side';
  const note = place + '. Sun ' + Math.abs(altitude).toFixed(0) + '° ' +
    (altitude >= 0 ? 'above' : 'below') + ' your horizon (no refraction).';
  if ($('globeNote').textContent !== note) $('globeNote').textContent = note;
}
// ---------- glow (bloom) per scene ----------
const NO_BLOOM = new URLSearchParams(location.search).has('nobloom'); // debug switch
// Multisampled post-processing buffers cost too much: phones fell to 25-31 fps with 2x (68-70 and later 64 without), and a Windows desktop browser showed 12 fps
// at the lowest pixel ratio with 4x. So the default is none everywhere; the Moon's limb is softened in its shader instead. `?msaa=2|4` turns it on to compare.
const MSAA_Q = parseInt(new URLSearchParams(location.search).get('msaa'));
const MSAA = [0, 2, 4, 8].includes(MSAA_Q) ? MSAA_Q : 0;
function makeComposer(scene, cam, strength) {
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: MSAA }));
  c.addPass(new RenderPass(scene, cam));
  // threshold keeps the dark sky dark; only star cores bloom
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), strength, 0.5, 0.28);
  c.addPass(bloom);
  c.addPass(new OutputPass());
  return c;
}
function syncSkyBloom() {
  if (!sky.composer) return;
  const bloom = sky.composer.passes[1];
  bloom.strength = 0.55 * Math.max(0, Math.min(1, 1 - (sky.atm.uSunAlt.value + 8) / 10));
  bloom.enabled = bloom.strength > 0;
}

// ---------- selection marker (a thin white ring around the chosen star) ----------
function makeMarker() {
  const m = makePoints(1, ringFrag);
  m.material.uniforms.uRing.value = new THREE.Color('#ffffff');
  const a = m.geometry.attributes; a.reached.array[0] = 1; a.alpha.array[0] = 1; a.size.array[0] = 0;
  return m;
}
sky.marker = makeMarker(); sky.scene.add(sky.marker);
space.marker = makeMarker(); space.scene.add(space.marker);
function placeMarker() {
  for (const [v, mk] of [['sky', sky.marker], ['space', space.marker]]) {
    const a = mk.geometry.attributes;
    if (selected == null) { a.size.array[0] = 0; a.size.needsUpdate = true; continue; }
    let p;
    if (v === 'sky') {
      if (selected === GUEST) { if (guestWorld) p = [guestWorld.x, guestWorld.y, guestWorld.z]; }
      else { const s = sky.stars.geometry.attributes.position.array; p = [s[selected * 3], s[selected * 3 + 1], s[selected * 3 + 2]]; }
    } else if (S.d50[selected] <= NEAR_LY) { const k = space.idx.indexOf(selected); if (k >= 0) p = [space.xyz[k * 3], space.xyz[k * 3 + 1], space.xyz[k * 3 + 2]]; }
    if (!p) { a.size.array[0] = 0; a.size.needsUpdate = true; continue; }
    a.position.array.set(p); a.position.needsUpdate = true;
    a.size.array[0] = 30 * DPR; a.size.needsUpdate = true;
  }
}

let spaceYear = nowYear();
function updateSpace() {
  const ev = active;
  const g = space.stars.geometry.attributes, rg = space.rings.geometry.attributes;
  space.idx.forEach((i, k) => {
    const M = S.absMag[i];
    // most neighbours are faint red dwarfs (M ~ 10-16): keep them small and dim so bright stars stand out
    const size = Math.max(1.2, Math.min(6.8, 1.6 + (7 - M) * .41));
    const st = reachedState(i, ev, spaceYear);
    // Briefly illuminate a star when the wave clears its measured distance interval.
    const past = spaceYear - ev.t - S.d84[i];
    const pulse = !reduceMotion && playing && st === 1 && past >= 0 && past < 1.4
      ? Math.pow(1 - past / 1.4, 2) : 0;
    const bright = Math.max(.08, Math.min(.72, .12 + (9 - M) * .062));
    g.size.array[k] = (size + pulse * 4 + (st ? .65 : 0)) * DPR;
    g.alpha.array[k] = Math.min(1, bright * (st ? 1.35 : .6) + pulse * .62);
    g.color.array.set(S.rgb.subarray(i * 3, i * 3 + 3), k * 3);
    g.reached.array[k] = st; rg.reached.array[k] = st; rg.alpha.array[k] = .72;
    // rings only for planetary systems the signal has reached
    rg.size.array[k] = st && S.planets[i].length ? Math.max(8, size * 1.8) * DPR : 0;
  });
  for (const k of ['size', 'alpha', 'reached', 'color']) g[k].needsUpdate = true;
  for (const k of ['size', 'alpha', 'reached']) rg[k].needsUpdate = true;
  const r = ev && ev.t != null ? Math.max(0, spaceYear - ev.t) : 0;
  const leak = ev && ev.kind === 'leak' && ev.t != null;
  shell.visible = leak && r > 0; shell.scale.setScalar(Math.max(r, 0.001));
  $('replyKey').hidden = !leak;
  replyRing.visible = shell.visible && $('replyRing').checked;
  replyRing.scale.setScalar(replyRadius(ev.t, spaceYear));
  const beamed = ev && ev.kind === 'beamed';
  beam.visible = beamHead.visible = beamed && r > 0;
  if (beamed) {
    const ti = starIndexByName.get(ev.target);
    const dir = new THREE.Vector3(...eqVec(S.ra[ti], S.dec[ti], 1));
    const head = dir.clone().multiplyScalar(Math.min(r, S.d50[ti]));
    beam.geometry.setFromPoints([new THREE.Vector3(), head]);
    beamHead.geometry.attributes.position.array.set([head.x, head.y, head.z]);
    beamHead.geometry.attributes.position.needsUpdate = true;
  }
}

// ---------- events UI ----------
const evBar = $('events');
for (const ev of events) {
  const b = document.createElement('button');
  b.className = 'chip'; b.dataset.id = ev.id; b.setAttribute('aria-pressed', ev === active);
  b.textContent = ev.label + (ev.t ? ` · ${ev.id === 'atu2008' ? 2008 : new Date(ev.date).getUTCFullYear()}` : '');
  if (ev.id === 'birthday') {
    b.textContent = 'Your date';   // opens the date and time picker in the settings box (native selects inside a button misbehave on some browsers)
  }
  b.addEventListener('click', () => {
    if (ev.id === 'birthday') {
      if (ev.exact) setView('sky', () => { select(ev); setSkyMoment(ev); showYourDay(ev); });
      else openDatePicker();
      return;
    }
    select(ev); setSkyMoment(ev);
  });
  evBar.appendChild(b);
}
function openDatePicker(save = false) {
  $('info').querySelector('.close')?.click();
  setView('sky', () => {
    $('settings').classList.add('open');
    $('dtPick').open = true;
    if (save) {
      const birthday = events.find(ev => ev.id === 'birthday');
      if (birthday?.moment) fillDatePicker(birthday.moment, birthday.fromWelcome);
      $('savedDates').open = true;
    }
    $(save ? 'savedName' : 'dtD').focus();
  });
}
$('shortSolarDate').onclick = () => openDatePicker();
addEventListener('heard-date', () => openDatePicker());
// From the birthday screen (start.js): light up what the signal from that date has reached, and turn tonight's sky to the star it is passing.
// This comes twice: once behind the card when the sky has loaded, and again with `open` when the visitor closes the card to look.
addEventListener('heard-birthday', (e) => {
  const { ymd, star, play, open } = e.detail || {}, m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || ''); if (!m) return;
  const [y, mo, d] = m.slice(1).map(Number), dt = new Date(Date.UTC(y, mo - 1, d, 12)), bd = events.find((x) => x.id === 'birthday');
  const moment = { y, m: mo, d, h: 12, minute: 0, zone: 'utc', instant: dt.getTime() };
  Object.assign(bd, { moment, fromWelcome: true, t: signalStart(dt), exact: dt, exactLabel: `${d} ${MONTHS[mo - 1]} ${y}`, ymd: [y, mo, d], wiki: null });
  select(bd);
  if (play) { startRace(bd); return; }
  const i = starIndexByName.get(star); if (i != null) setView('sky', () => { if (open) openOnStar(i); else showInSky(i); });
});
const fillDatePicker = initDatePicker(() => lon, (moment) => {
  const { y, m, d, instant } = moment, dt = new Date(instant), label = momentLabel(moment);
  const utc = 'UTC ' + dt.toISOString().slice(0, 16).replace('T', ' ');
  const bd = events.find((e) => e.id === 'birthday');
  if (instant <= Date.now()) {
    setShareDate(null, false);
    Object.assign(bd, { moment, fromWelcome: false, t: signalStart(dt), exact: dt, exactLabel: label, ymd: [y, m, d], wiki: null });
    select(bd); setSkyMoment(bd);
    $('dtMsg').textContent = utc + '. The card shows the signal from this date.';
    showYourDay(bd);
  } else {
    $('info').querySelector('.close')?.click();
    skyMomentEvent = null; showSkyAt(dt, label);
    $('dtMsg').textContent = utc + '. A future date shows the sky at that time.';
  }
});
function select(ev) {
  if (playing || race.on) { playing = false; raceStop(); $('play').textContent = 'Play'; }
  race.hudUntil = 0;
  $('raceHud').hidden = true;
  $('raceBtn').textContent = '▶ Watch the signal spread';
  active = ev;
  $('stat').classList.remove('open');
  $('summaryToggle').setAttribute('aria-expanded','false');
  evBar.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.id === ev.id));
  spaceYear = nowYear();
  // Limit the timeline to the radius drawn in the space view.
  $('year').min = (Math.ceil(ev.t * 10) / 10).toFixed(1); // never before the moment itself (step is 0.1 yr)
  $('year').max = ev.kind === 'beamed' ? Math.ceil(ev.t + 460) : (ev.t + NEAR_LY).toFixed(1);
  $('year').value = spaceYear;
  refresh();
}
function computeStats(ev, year) {
  let all = 0, naked = 0, planetSys = 0, planets = 0, etz = 0, replyStars = 0, replyHosts = 0, latest = -1, latestT = -Infinity;
  const radius = replyRadius(ev.t, year);
  for (let i = 0; i < N; i++) {
    if (reachedState(i, ev, year) !== 1) continue;
    all++; if (S.vis[i]) naked++;
    if (ev.kind === 'leak' && S.d84[i] <= radius) { replyStars++; if (S.planets[i].length) replyHosts++; }
    if (S.planets[i].length) { planetSys++; planets += S.planets[i].length; }
    if (S.etz[i]) etz++;
    const a = arrival(i, ev);
    if ((S.vis[i] || S.planets[i].length) && a.t > latestT && !S.name[i].startsWith('Gaia')) { latestT = a.t; latest = i; }
  }
  return { all, naked, planetSys, planets, etz, latest, latestT, replyStars, replyHosts };
}
let lastRefresh = null;
$('replyRing').addEventListener('change', () => refresh());
function refresh() {
  const ev = active;
  const year = view === 'space' ? spaceYear : nowYear();
  const st = computeStats(ev, year);
  const radius = Math.max(0, year - ev.t); lastRefresh = { st, radius, year };
  const when = view === 'space' ? `By ${Math.floor(year)}` : 'Today';
  const beam = ev.kind === 'beamed';
  $('lightYears').textContent = radius.toFixed(radius > 0 && radius < 10 ? 2 : 1);
  $('reachLabel').textContent = beam ? 'Destination' : st.all === 1 ? 'Star reached' : 'Stars reached';
  $('numReached').textContent = beam ? ev.target : fmtNum(st.all);
  $('worldLabel').textContent = beam ? 'Arrival' : st.planets === 1 ? 'Known planet' : 'Known planets';
  $('numWorlds').textContent = beam ? ev.targetDistanceLy.map((d) => Math.floor(ev.t + d)).join('–') : fmtNum(st.planets);
  const detail = $('signalDetail');
  if (ev.kind === 'beamed') {
    const [dLo, dHi] = ev.targetDistanceLy; const lo = ev.t + dLo, hi = ev.t + dHi; // sourced distance range (events.json)
    detail.innerHTML = `${ev.blurb} ${Math.abs(year - nowYear()) < 0.051 ? 'The message is now' : 'By ' + Math.floor(year) + ', the message is'} <b>${radius.toFixed(1)} light-years</b> out. It reaches ${ev.target} somewhere <b>between ${Math.floor(lo)} and ${Math.floor(hi)}</b>.<span class="caveat">${ev.caveat}</span>`;
  } else if (ev.id === 'birthday' && ev.exact && radius < firstReached) {
    detail.innerHTML = `A signal sent on that date has gone <b>${fmtLightDist(radius)}</b> from Earth. That is still inside our own neighbourhood: it has not reached any star yet. The nearest, ${nearestStarName} (${nearestStarLy.toFixed(2)} light-years), gets it around <b>${Math.floor(ev.t + nearestStarLy)}</b>.`;
  } else {
    const L = st.latest >= 0 ? ` Recent highlight: <b>${S.name[st.latest]}</b> (${fmtWhen(st.latestT, (S.d84[st.latest] - S.d16[st.latest]) || null)}).` : '';
    const edge = radius >= NEAR_LY - 0.05 ? ' <span class="caveat">This timeline stops at 130 light-years. Some faint stars are missing even within this range.</span>' : '';
    detail.innerHTML = `${when}, the ${ev.id === 'birthday' ? 'signals from your date are' : 'signal is'} <b>${radius.toFixed(1)} light-years</b> from Earth. It has passed <b>${fmtNum(st.all)} stars</b>, <b>${fmtNum(st.planetSys)} planetary systems</b> (${fmtNum(st.planets)} known planets) and <b>${st.naked} of the ${fmtNum(nakedTotal)} stars</b> you can see with the naked eye. Of all ${fmtNum(st.all)} reached stars, <b>${st.etz}</b> could see Earth cross the Sun.${L}<span class="caveat">${ev.caveat}</span>${edge}${ev.id === 'birthday' && ev.exact ? ' <button class="linkbtn" id="bdOpen">See your day and share it</button>' : ''}`;
  }
  if (view === 'space' && ev.kind === 'leak' && $('replyRing').checked) {
    const line = document.createElement('div'); line.className = 'replyResult';
    line.textContent = `Immediate light-speed reply · ${replyRadius(ev.t, year).toFixed(1)} light-years · ${fmtNum(st.replyStars)} stars, ${fmtNum(st.replyHosts)} with known planets`;
    detail.prepend(line);
  }
  if (view === 'sky') updateSkyStyle(); else if (view === 'space') updateSpace();
  $('yearLbl').textContent = Math.floor(spaceYear);
  if (selected != null && $('info').classList.contains('on')) showInfo(selected);
}

// ---------- info panel ----------
let selected = null;
const KM_PER_LY = 9.4607e12;
const VOYAGER_YEARS_PER_LY = 17600; // Voyager 1 leaves the Solar System at ~17 km/s
function fmtBig(n) {
  if (n >= 1e12) { const v = n / 1e12; return `${v >= 100 ? fmtNum(Math.round(v)) : v.toFixed(1)} trillion`; }
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} billion`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  // estimates: two significant figures, never false precision like 346,755
  const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1));
  return fmtNum(Math.round(n / p) * p);
}
function fmtErr(errLy) {
  const days = errLy * 365.25;
  if (days < 1) return `${Math.max(1, Math.round(days * 24))} light-hours`;
  if (days < 60) return `${Math.round(days)} light-days`;
  if (errLy < 2) return `${Math.round(errLy * 12)} light-months`;
  return `${errLy.toFixed(errLy < 10 ? 1 : 0)} light-years`;
}
function seasonOf(t) {
  const m = yearToDate(t).getUTCMonth();
  const y = Math.floor(t), yr = y >= 1 ? `${y}` : `${1 - y} BCE`; // astronomical year 0 is 1 BCE
  return `${m < 4 ? 'early' : m < 8 ? 'mid' : 'late'} ${yr}`;
}
// one mini timeline per star: each event's journey from Earth to this star, with the uncertainty
function timelineSvg(i, referenceYear) {
  const rows = events.filter((e) => e.t != null).map((e) => ({ e, a: arrival(i, e) }));
  const ends = rows.filter((r) => r.a).map((r) => r.a.hi);
  const t0 = Math.min(1930, ...rows.map((r) => Math.floor(r.e.t))), t1 = Math.max(Math.ceil(referenceYear) + 5, Math.min(2500, Math.max(2060, ...ends.map((x) => Math.ceil(x / 10) * 10 + 10))));
  const W = 290, H = 22 * rows.length + 26, x = (t) => 8 + (Math.min(t1, Math.max(t0, t)) - t0) / (t1 - t0) * (W - 16);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="When each signal reaches this star">`;
  const now = referenceYear;
  s += `<line x1="${x(now)}" x2="${x(now)}" y1="4" y2="${H - 18}" stroke="#ffffff" stroke-opacity=".35" stroke-dasharray="2 3"/>`;
  s += `<text x="${x(now)}" y="${H - 6}" fill="#8d97b5" font-size="9" text-anchor="middle">${view === 'space' ? Math.floor(now) : 'today'}</text>`;
  s += `<text x="8" y="${H - 6}" fill="#8d97b5" font-size="9">${t0}</text><text x="${W - 8}" y="${H - 6}" fill="#8d97b5" font-size="9" text-anchor="end">${t1}</text>`;
  rows.forEach(({ e, a }, k) => {
    const y = 12 + k * 22;
    if (!a) { s += `<text x="8" y="${y + 3}" fill="#5d6685" font-size="9">${e.label}: not aimed here</text>`; return; }
    const reached = a.hi <= now;
    const col = reached ? '#7fd6ff' : '#ffc978';
    s += `<line x1="${x(e.t)}" x2="${x(a.t)}" y1="${y}" y2="${y}" stroke="${col}" stroke-opacity=".55" stroke-width="2"/>`;
    s += `<circle cx="${x(e.t)}" cy="${y}" r="2.5" fill="#e8ecf7"/>`;
    if (a.err && a.hi - a.lo > 0.3) s += `<rect x="${x(a.lo)}" y="${y - 4}" width="${Math.max(1.5, x(a.hi) - x(a.lo))}" height="8" rx="2" fill="${col}" fill-opacity=".3"/>`;
    s += a.t > t1 ? `<text x="${W - 8}" y="${y + 3}" fill="${col}" font-size="10" text-anchor="end">→</text>` : `<circle cx="${x(a.t)}" cy="${y}" r="3.5" fill="${col}"/>`;
  });
  return s + '</svg>';
}
// stars known only by a catalogue number get a friendly title; the number stays visible underneath
const isCatalogue = (i) => /^(Gaia|HIP |Gl |GJ |LHS|LP |G )/.test(S.name[i]) && !/[a-zA-Z]{4,} /.test(S.name[i].replace(/^(Gaia EDR3|Gaia DR3)/, ''));
function displayName(i) {
  if (!isCatalogue(i)) return S.name[i];
  const t = S.type[i] || '';
  const kind = /white dwarf/.test(t) ? 'white dwarf' : /brown dwarf/.test(t) ? 'brown dwarf' : /red dwarf/.test(t) ? 'red dwarf' : /orange/.test(t) ? 'orange star' : /yellow/.test(t) ? 'yellow star' : 'star';
  return `An unnamed ${kind}`;
}
// Interferometric shapes of the three best-measured fast rotators (all from the table in van Belle 2012, A&ARv 20, 51, which lists the
// original papers): equatorial and polar radius in solar radii, oblateness = Req/Rpole - 1, inclination of the spin axis, spin as a fraction of
// break-up, gravity-darkening exponent beta (Altair measured; Vega fixed at 0.25 by the authors; Regulus 0.25 +- 0.11).
const ROT = {
  Altair: { req: 2.029, rp: 1.634, ob: 0.242, inc: 57.2, om: 0.923, beta: 0.19, ref: 'Monnier et al. 2007, Science 317, 342', err: '0.007, 0.011; inclination 57 +- 2 deg' },
  Vega: { req: 2.873, rp: 2.306, ob: 0.246, inc: 4.54, om: 0.921, beta: 0.25, ref: 'Peterson et al. 2006, Nature 440, 896', err: '0.026, 0.031; we look nearly down its pole, 4.5 +- 0.3 deg' },
  Regulus: { req: 4.16, rp: 3.14, ob: 0.325, inc: 90, om: 0.974, beta: 0.25, ref: 'McAlister et al. 2005, ApJ 628, 439', err: '0.08, 0.06; inclination poorly constrained, near edge-on' },
};
// Real reconstructed images of the few stars big enough on the sky to be resolved (ESO licence CC BY 4.0; credits also under Data and credits)
const REAL = {
  Betelgeuse: { src: 'assets/star_betelgeuse.jpg', what: 'the star in December 2019 (its great dimming), VLT/SPHERE visible light', credit: 'ESO/M. Montargès et al.' },
  Antares: { src: 'assets/star_antares.jpg', what: 'a reconstruction from VLTI/AMBER interferometry in one infrared carbon-monoxide line (2017; the spots are a model-fitted map, not a photograph)', credit: 'ESO/K. Ohnaka' },
  'HIP 21479': { title: 'R Doradus', src: 'assets/star_rdoradus.jpg', what: 'R Doradus (HIP 21479 here), its surface seen by ALMA at radio wavelengths, one of three images from July to August 2023', credit: 'ALMA (ESO/NAOJ/NRAO)/W. Vlemmings et al.' },
};
const ballCache = new Map();
function ballURL(rgb, o) {
  const key = rgb.map((x) => x.toFixed(2)).join() + JSON.stringify(o); if (ballCache.has(key)) return ballCache.get(key);
  const N = 200, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N); img.data.set(renderBall(N, rgb, o)); ctx.putImageData(img, 0, 0);
  const url = cv.toDataURL(); ballCache.set(key, url); return url;
}
// A shaded ball in the star's colour, only where we have a temperature. It is an illustration (see starball.js for exactly what is modelled):
// colour from the temperature, a typical limb darkening, no surface detail; Altair, Vega and Regulus are drawn with their measured flattening.
function starFigure(i) {
  const T = S.teff[i];
  if (!(T > 0)) return '';
  const [r, g, b] = tempToRGB(T), rgb = [Math.min(1, r * 1.15 + 0.04), Math.min(1, g * 1.15 + 0.04), Math.min(1, b * 1.15 + 0.04)];
  const tTxt = (Math.round(T / 100) * 100).toLocaleString('en-US');
  const rot = ROT[S.name[i]];
  // radius only for stars the catalogue calls main-sequence / dwarf (not white or brown dwarfs): from absolute magnitude on the dwarf sequence
  const Mv = S.absMag[i], mainSeq = i !== GUEST && /dwarf|main part of its life|main-sequence/.test(S.type[i] || '') && !/white dwarf|brown dwarf/.test(S.type[i] || '') && Number.isFinite(Mv);
  const R = rot ? rot.req : mainSeq ? msRadius(Mv) : 0;
  const px = R ? Math.max(6, Math.min(100, 40 * R)) : 64;
  const sun = R ? `<span class="ball" title="The Sun, same scale" style="width:40px;height:40px;background:radial-gradient(circle at 38% 34%,#fff4c2,#ffd36b 60%,#c98a2b);opacity:.85"></span>` : '';
  const rTxt = rot ? ` <b>Shape measured by interferometry</b> (${rot.ref}): equatorial radius ${rot.req.toFixed(2)} and polar radius ${rot.rp.toFixed(2)} times the Sun's (uncertainties ${rot.err}), spinning at about ${Math.round(rot.om * 100)}% of break-up speed. The ball is drawn with that flattening and with gravity darkening (poles brighter, beta = ${rot.beta}); the spin axis is drawn vertical, not in its true sky direction${40 * rot.req > 100 ? '; star drawn smaller than true next to the Sun' : ''}.`
    : R ? ` Size from its brightness on the main sequence: about ${R < 0.95 ? R.toFixed(2) : R < 10 ? R.toFixed(1) : Math.round(R)} times the Sun's radius, uncertain by roughly 30% (Sun shown beside it at the same scale${40 * R > 100 ? ', star drawn smaller than true' : ''}).` : ' Size not shown: we have no reliable radius for this star.';
  const real = REAL[S.name[i]];
  if (real) return `<div class="starfig"><img class="ball real" alt="Reconstructed image of ${S.name[i]}" src="${real.src}" style="width:120px;height:120px"><span class="figcap"><b>A real image, not an illustration</b>: ${real.what}. Credit ${real.credit}, CC BY 4.0. The colours are not what an eye would see (one wavelength band, false colour), and these stars are far too small on the sky to show as discs in an ordinary telescope.</span></div>`;
  const ball = `<img class="ball" alt="" src="${ballURL(rgb, rot ? { oblateness: rot.ob, inc: rot.inc, beta: rot.beta } : {})}" style="width:${px}px;height:${px}px;filter:drop-shadow(0 0 10px rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},.4))">`;
  return `<div class="starfig">${sun}${ball}<span class="figcap">Illustration, not a photo. Colour from a temperature of about ${tTxt} K${i === GUEST ? ' (estimated from the star colour, uncertain by roughly 10 to 25%)' : ''}. Edge darkening is a typical value, the same for every star; surface detail is not real.${rTxt}</span></div>`;
}
// a visible star whose distance has not been reliably measured: say so instead of inventing dates
function showNoDistance(i) {
  selected = i; placeMarker();
  const where = view === 'sky' ? (sky.alt[i] > 0 ? `${(sky.alt[i] / DEG).toFixed(0)}° above your horizon ${skyDate ? 'that night' : 'right now'}` : `below your horizon ${skyDate ? 'that night' : 'right now'}`) : '';
  $('info').innerHTML = `<button class="close" aria-label="Close">×</button>
    <h2>${displayName(i)}</h2>
    <div class="sub">${[isCatalogue(i) && S.name[i], S.con[i] && `In ${S.con[i]}`, where].filter(Boolean).join(' · ')}</div>
    ${starFigure(i)}
    ${S.type[i] ? `<p class="type">${S.type[i][0].toUpperCase()}${S.type[i].slice(1)}.</p>` : ''}
    <div><span class="tag">You can see it without a telescope</span></div>
    <div class="dist"><span class="big">?</span> <span>distance not reliably measured</span></div>
    <p class="explain">The satellite measurement of this star's distance is too uncertain to use, so we can't say when, or whether, our broadcasts have reached it. We won't guess.</p>`;
  $('info').classList.add('on');
  $('info').querySelector('.close').onclick = () => { $('info').classList.remove('on'); selected = null; placeMarker(); };
}
// How faint the signal is: one strong TV transmitter (1 megawatt, radiating equally in all directions, about 100 MHz), received by a 100 m dish, spread by the inverse-square law.
// Photons per second = P x dish area / (4 pi d^2 x h x frequency). A real tower beams toward the horizon and the Earth's total leakage is many transmitters not in step, so this is an illustration, not a detection forecast.
function hearHtml(dLy) {
  const d = dLy * KM_PER_LY * 1000, area = Math.PI * 50 * 50, hv = 6.62607015e-34 * 1e8, perSec = 1e6 * area / (4 * Math.PI * d * d * hv);
  const t = perSec >= 10 ? `about <b>${fmtNum(Math.round(perSec))} radio photons every second</b>` : perSec >= 1 ? `about <b>${perSec.toFixed(1)} radio photons a second</b>` : perSec >= 1 / 60 ? `about <b>one radio photon every ${Math.round(1 / perSec)} seconds</b>` : perSec >= 1 / 86400 ? `about <b>one radio photon every ${(1 / perSec / 60).toFixed(0)} minutes</b>` : `about <b>one radio photon every ${fmtBig(1 / perSec / 86400)} days</b>`;
  return `<p class="explain">Picture one strong TV transmitter (a megawatt, sending equally in every direction). Seen from here with a 100-metre dish, its signal would deliver ${t}, from one tower. A real listener would have to tell that from the sky's own radio hiss, which is far louder. Reached, not necessarily heard.</p><p class="explain muted fine">Inverse-square law with a 100 MHz photon (6.6 x 10<sup>-26</sup> joules); real towers beam toward the horizon and many towers are not in step, so this is an illustration.</p>`;
}
const patch = (k, n) => dispatchEvent(new CustomEvent('heard-patch', { detail: { k, n } }));
function showInfo(i) {
  selected = i; patch('star');
  placeMarker();
  if (isNaN(S.d50[i])) return showNoDistance(i);
  const d = S.d50[i], err = S.hasErr[i] ? (S.d84[i] - S.d16[i]) / 2 : null;
  const dTxt = d < 20 ? d.toFixed(2) : d < 100 ? d.toFixed(1) : Math.round(d);
  const tags = [];
  if (i === GUEST) tags.push(`<span class="tag">Gaia brightness G ${guestG.toFixed(1)}: ${guestG <= 6 ? 'just visible from a dark site' : 'needs binoculars or a telescope'}</span>`);
  else tags.push(S.vis[i] ? '<span class="tag">You can see it without a telescope</span>' : '<span class="tag">Too faint to see without a telescope</span>');
  if (S.planets[i].length) tags.push(`<span class="tag hot">${S.planets[i].length} known planet${S.planets[i].length > 1 ? 's' : ''}</span>`);
  if (S.etz[i]) tags.push('<span class="tag hot">Can see Earth cross the Sun</span>');
  const referenceYear = view === 'space' ? spaceYear : nowYear();
  let evHtml = '';
  for (const ev of events) {
    if (ev.t == null) continue;
    const a = arrival(i, ev);
    if (!a) { evHtml += `<div class="ev"><b>${ev.label}</b><br><span class="muted">Beamed at ${ev.target}, not at this star, so it will never arrive here.</span></div>`; continue; }
    const width = a.err ? a.hi - a.lo : null;
    const now = referenceYear;
    const past = (a.err ? a.hi : a.t) <= now, maybe = a.err && a.lo <= now && a.hi > now;
    const when = fmtWhen(a.t, width);
    const ago = Math.round(now - a.t), wait = Math.round(a.t - now);
    const txt = past ? `Reached it <span class="when">${when}</span>${ago >= 1 ? ` <span class="muted">(${ago} year${ago > 1 ? 's' : ''} ago)</span>` : ''}`
      : maybe ? `Arriving <span class="when">right about now</span> <span class="muted">(${when})</span>`
      : `Will reach it <span class="when future">${when}</span> <span class="muted">(in ${wait} year${wait > 1 ? 's' : ''})</span>`;
    evHtml += `<div class="ev"><b>${ev.label}</b> <span class="muted">· ${ev.id === 'birthday' ? 'your date' : new Date(ev.date).getUTCFullYear()}</span><br>${txt}</div>`;
  }
  const where = view === 'sky' ? (sky.alt[i] > 0 ? `${(sky.alt[i] / DEG).toFixed(0)}° above your horizon ${skyDate ? 'that night' : 'right now'}` : `below your horizon ${skyDate ? 'that night' : 'right now'}`) : '';
  const src = S.src[i] === 'GDR3' ? 'Gaia space telescope (ESA), as a distance estimate by Bailer-Jones et al. 2021,' : S.src[i] === 'GCNS' ? 'Gaia space telescope (ESA)' : S.src[i] === 'HIP2' ? 'Hipparcos satellite (ESA)' : S.src[i] === 'CURATED' ? (S.name[i] === 'Polaris' ? 'Gaia measurement of Polaris B (see credits)' : 'Alpha Centauri orbital parallax (see credits)') : 'HYG star catalogue';
  const type = S.type[i] ? `${S.type[i][0].toUpperCase()}${S.type[i].slice(1)}${S.typeEst[i] ? ' (estimated from its brightness)' : ''}.` : '';
  $('info').innerHTML = `<button class="close" aria-label="Close">×</button>
    <h2>${displayName(i)}</h2>
    <div class="sub">${[isCatalogue(i) && S.name[i], S.con[i] && `In ${S.con[i]}`, where].filter(Boolean).join(' · ')}</div>
    <p class="actions"><button class="shareBtn" data-sky="${i}">Show me in the sky</button> <button class="shareBtn" id="msgOpen">Send it a message</button>${(() => { const bd = events.find((e) => e.id === 'birthday'); return bd && bd.exact ? ' <button class="linkbtn" data-day="1">← Back to your day</button>' : ''; })()}</p>
    ${starFigure(i)}
    ${type ? `<p class="type">${type}</p>` : ''}
    <div>${tags.join('')}</div>
    <div class="dist"><span class="big" data-to="${d}" data-dec="${d < 20 ? 2 : d < 100 ? 1 : 0}">${dTxt}</span> <span>light-years away</span></div>
    <p class="explain">A light-year is how far light travels in a year. Light from ${isCatalogue(i) ? 'this star' : S.name[i]} takes ${dTxt} years to reach us, so ${skyDate ? 'that night you would see' : 'tonight you see'} it as it was in <b>${seasonOf(skyYear() - d)}</b>.</p>
    <p class="explain">That is about <b>${fmtBig(d * KM_PER_LY)} km</b>. Voyager 1, the fastest spacecraft leaving the Solar System, would need about <b>${fmtBig(d * VOYAGER_YEARS_PER_LY)} years</b> to get there.</p>
    <p class="explain muted">${err != null ? `Measured by the ${src} to within ± ${fmtErr(err)}.` : `Distance from the ${src}; less precise than Gaia, so arrival dates are approximate.`}</p>
    <h3>When our signals get there${view === 'space' ? ' · as of ' + Math.floor(referenceYear) : ''}</h3>
    ${timelineSvg(i, referenceYear)}
    ${evHtml}
    <h3>Could they hear us?</h3>
    ${hearHtml(d)}
    ${S.planets[i].length ? `<h3>Known planets</h3>${S.name[i] === 'TOI-2267 A' ? '<p class="muted">This point represents the close pair TOI-2267 A and B. The list includes planets in the whole system.</p>' : ''}<p class="explain">${S.planets[i].slice(0, 8).map(escHtml).join(', ')}${S.planets[i].length > 8 ? '…' : ''}</p>` : ''}
    ${S.etz[i] ? `<p class="explain muted">This star sits in Earth's transit zone: from there, Earth passes in front of the Sun once a year, so astronomers there could spot our planet the way we spot theirs.</p>` : ''}`;
  $('info').classList.add('on'); countUp($('info'));
  $('info').querySelector('.close').onclick = () => { $('info').classList.remove('on'); selected = null; placeMarker(); };
}

// Named-object lookup also works without pointing at a canvas pixel.
const lookup = $('findStar');
const knownNames = S.name.slice(0, N).map((name, i) => ({ name, i, lower: name.toLowerCase() }));
function starMatches() {
  const query = lookup.value.trim().toLowerCase();
  if (!query) return [];
  const matches = knownNames.filter((s) => s.lower.includes(query));
  matches.sort((a, b) => Number(b.lower === query) - Number(a.lower === query) || Number(b.lower.startsWith(query)) - Number(a.lower.startsWith(query)) || a.name.localeCompare(b.name));
  return matches;
}
lookup.oninput = () => {
  $('findStatus').textContent = '';
  $('starMatches').replaceChildren(...starMatches().slice(0, 12).map((s) => new Option(s.name, s.name)));
};
function openFoundStar() {
  const matches = starMatches();
  const star = matches.find((s) => s.lower === lookup.value.trim().toLowerCase()) || (matches.length === 1 ? matches[0] : null);
  if (!star) { $('findStatus').textContent = matches.length ? 'Choose a matching star name.' : 'No matching star in this catalogue.'; return; }
  showInfo(star.i); $('info').querySelector('.close').focus();
}
$('findStarGo').onclick = openFoundStar;
lookup.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); openFoundStar(); } };

// ---------- picking ----------
const v3 = new THREE.Vector3();
function nearestStar(x, y, radius) {
  let best = -1, bestD = radius * radius;
  if (view === 'solar') return -1;
  if (view === 'sky') {
    const pos = sky.stars.geometry.attributes.position.array, size = sky.stars.geometry.attributes.size.array;
    for (let i = 0; i < N; i++) {
      if (size[i] === 0 || sky.hid[i]) continue;
      v3.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).project(sky.cam);
      if (v3.z > 1) continue;
      const sx = (v3.x + 1) / 2 * innerWidth, sy = (1 - v3.y) / 2 * innerHeight;
      const dd = (sx - x) ** 2 + (sy - y) ** 2 - (6 - S.mag[i]) * 6; // prefer brighter stars
      if (dd < bestD) { bestD = dd; best = i; }
    }
  } else {
    space.idx.forEach((i, k) => {
      v3.set(space.xyz[k * 3], space.xyz[k * 3 + 1], space.xyz[k * 3 + 2]).project(space.cam);
      if (v3.z > 1) return;
      const sx = (v3.x + 1) / 2 * innerWidth, sy = (1 - v3.y) / 2 * innerHeight;
      const dd = (sx - x) ** 2 + (sy - y) ** 2 - (12 - S.absMag[i]) * 3;
      if (dd < bestD) { bestD = dd; best = i; }
    });
  }
  return best;
}
function pickBody(x, y) {
  if (view !== 'sky') return null;
  const f = innerHeight / 2 / Math.tan(sky.cam.fov * DEG / 2);
  let best = null, bestD = 1e9;
  for (const k of ['sun', 'moon']) {
    const b = bodies[k]; if (!b.mesh.visible) continue;
    v3.copy(b.mesh.position).project(sky.cam);
    if (v3.z > 1) continue;
    const dd = Math.hypot((v3.x + 1) / 2 * innerWidth - x, (1 - v3.y) / 2 * innerHeight - y);
    if (dd < Math.max(b.rad * f, 16) && dd < bestD) { bestD = dd; best = k; }
  }
  return best;
}
// A figure of the Sun, the Moon and the Earth as seen from the Moon at true relative angular size (60 px per degree).
function bodyFigure(sunAng, moonAng, earthAng) {
  const c = (deg, bg) => `<span style="display:inline-block;width:${Math.max(3, deg * 60)}px;height:${Math.max(3, deg * 60)}px;border-radius:50%;background:${bg}"></span>`;
  return `<div class="bodyfig">${c(sunAng, '#ffe9b0')}${c(moonAng, '#d9d5c8')}${c(earthAng, '#5b8fd6')}</div>
    <div class="figcap">Sun, Moon, and Earth as seen from the Moon, at their true relative sizes (60 px per degree).</div>`;
}
// the Moon's cycle: eight phase pictures with the current one marked, its age, and the next quarters (times in UTC, good to about half an hour)
const discCache = new Map();
function discURL(D, flip) {
  const key = D + (flip ? 'f' : ''); if (discCache.has(key)) return discCache.get(key);
  const N = 64, cv = document.createElement('canvas'); cv.width = cv.height = N; const ctx = cv.getContext('2d');
  const im = ctx.createImageData(N, N); im.data.set(phaseDisc(N, D, flip)); ctx.putImageData(im, 0, 0);
  const u = cv.toDataURL(); discCache.set(key, u); return u;
}
function moonCycleHTML() {
  const jd = julianDate(skyAt()), D = elongation(jd), flip = lat < 0, cur = Math.round(D / 45) % 8;
  const names = ['New', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  const when = (t) => { const d = new Date((t - 2440587.5) * 86400000); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`; };
  const discs = names.map((n, k) => `<img src="${discURL(k * 45, flip)}" alt="${n}" title="${n}" class="${k === cur ? 'cur' : ''}">`).join('');
  const age = jd - phaseTime(jd, 0, -1);
  return `<div class="mcycle" role="img" aria-label="Moon phase cycle, now ${names[cur].toLowerCase()}">${discs}</div>
    <p class="explain muted">The phase cycle${flip ? ' as seen from the southern hemisphere (mirrored)' : ''}; now: ${names[cur].toLowerCase()}. Age: about ${age.toFixed(1)} days since the last new Moon (a full cycle averages 29.5 days). Next first quarter ${when(phaseTime(jd, 90))}; next full Moon ${when(phaseTime(jd, 180))}; next last quarter ${when(phaseTime(jd, 270))}; next new Moon ${when(phaseTime(jd, 0))}. Times are computed (Meeus series), good to about half an hour, checked against USNO times for four phases.</p>`;
}
function showBody(k) {
  selected = null; placeMarker(); patch(k);
  const sun = sky.sunData, moon = sky.moonData, RAD = 180 / Math.PI;
  const sunAng = 2 * bodies.sun.rad * RAD, moonAng = 2 * bodies.moon.rad * RAD, earthAng = 2 * moon.earthAngRadius * RAD;
  const when = skyDate ? 'that night' : 'right now';
  const alt = (b) => b.alt > 0 ? `${(b.alt / DEG).toFixed(0)}° above your horizon ${when}` : `below your horizon ${when}`;
  const ph = phaseName(moon.illum, moon.waxing);
  const body = k === 'sun'
    ? `<h3>The Sun</h3><p class="where">${alt(bodies.sun)}</p>
       <p class="explain">About ${sunAng.toFixed(2)}° across, at ${(sun.distKm / 149597870.7).toFixed(3)} AU (${(sun.distKm / 1e6).toFixed(1)} million km). Light from it takes about ${(sun.distKm / 299792.458 / 60).toFixed(1)} minutes to reach you.</p>`
    : `<h3>The Moon</h3><p class="where">${alt(bodies.moon)}</p>
       <p class="explain">${ph[0].toUpperCase() + ph.slice(1)}: about ${(moon.illum * 100).toFixed(0)}% of the face lit${skyDate ? ' that night' : ''}. About ${moonAng.toFixed(2)}° across, ${(Math.round(moon.distKm / 1000) * 1000).toLocaleString('en-US')} km away (it varies between roughly 357,000 and 406,000 km).</p>`;
  $('info').innerHTML = `<button class="close" aria-label="Close">×</button>${body}${k === 'moon' ? moonCycleHTML() : ''}${bodyFigure(sunAng, moonAng, earthAng)}
    <p class="explain">Earth would look about ${earthAng.toFixed(1)}° wide from the Moon, ${(earthAng / moonAng).toFixed(1)} times the Moon's width. Stars within a fraction of a degree of the ecliptic can see Earth cross the Sun; they carry that tag in the star panel.</p>
    <p class="muted fine">Positions and phase are computed from the date (Meeus, <i>Astronomical Algorithms</i>, low-precision series): Sun within about 0.01°, Moon within about 0.2°, lit fraction within about 1 percentage point. Drawn at true angular size, with no surface detail added.</p>`;
  $('info').classList.add('on');
  $('info').querySelector('.close').onclick = () => $('info').classList.remove('on');
}
function pickPlanet(x, y) {
  if (view !== 'sky' || !sky.planets.data) return null;
  let best = null, bestD = 1e9;
  const f = innerHeight / 2 / Math.tan(sky.cam.fov * DEG / 2);
  sky.planets.shown.forEach((pl) => { v3.copy(pl.v).project(sky.cam); if (v3.z > 1) return; const dd = Math.hypot((v3.x + 1) / 2 * innerWidth - x, (1 - v3.y) / 2 * innerHeight - y), q = sky.planets.data.find((r) => r.name === pl.name); if (dd < Math.max(q.rad * f, 18) && dd < bestD) { bestD = dd; best = q; } });
  return best;
}
function showPlanet(q) {
  selected = null; placeMarker();
  const ARCSEC = 180 / Math.PI * 3600, mins = q.distAU * LIGHT_AU_MIN, when = skyDate ? 'that night' : 'right now';
  const map = GLOBE_MAPS[q.name], fig = map ? `<div class="pball${q.name === 'Saturn' ? ' bands' : ''}" role="img" aria-label="${q.name}, turning" style="--map:url(${map})"></div>` : '';
  $('info').innerHTML = `<button class="close" aria-label="Close">×</button><h3>${q.name}</h3>
    <p class="where">${q.alt > 0 ? `${(q.alt / DEG).toFixed(0)}° above your horizon ${when}` : `below your horizon ${when}`}</p>${fig}
    <p class="explain">A planet of our own solar system, about ${q.distAU.toFixed(2)} AU away ${when}. Light, and any radio broadcast, takes about ${mins < 90 ? mins.toFixed(0) + ' minutes' : (mins / 60).toFixed(1) + ' hours'} to reach it, so even signals from yesterday could already have passed it. About ${(2 * q.rad * ARCSEC).toFixed(0)} arcseconds across, magnitude about ${q.mag.toFixed(1)}.</p>
    <p class="muted fine">Position from JPL's approximate elements (checked against Meeus's worked example to about 0.05°); magnitude from the Astronomical Almanac formulas, ignoring Saturn's rings. The ball above is the planet's surface map turned slowly; in the sky it is drawn as a dot or small disc.</p>`;
  $('info').classList.add('on');
  $('info').querySelector('.close').onclick = () => $('info').classList.remove('on');
}
function pickComet(x, y) {
  if (view !== 'sky') return null; let best = null, bestD = 22;
  for (const q of sky.comets.shown) { v3.copy(q.v).project(sky.cam); if (v3.z > 1) continue; const dd = Math.hypot((v3.x + 1) / 2 * innerWidth - x, (1 - v3.y) / 2 * innerHeight - y); if (dd < bestD) { bestD = dd; best = q; } }
  return best;
}
function showComet(q) {
  selected = null; placeMarker(); const mins = q.distAU * LIGHT_AU_MIN, when = skyDate ? 'that night' : 'right now';
  $('info').innerHTML = `<button class="close" aria-label="Close">×</button><h3>${q.name}</h3>
    <p class="where">${(q.alt / DEG).toFixed(0)}° above your horizon ${when}</p>
    <p class="explain">A comet, about ${q.distAU.toFixed(2)} AU from Earth and ${q.rAU.toFixed(2)} AU from the Sun ${when}. Light, and any radio broadcast, takes about ${mins < 90 ? mins.toFixed(0) + ' minutes' : (mins / 60).toFixed(1) + ' hours'} to get here, so Earth's broadcasts have long since passed it (reached, not necessarily heard). Magnitude about ${q.mag.toFixed(1)}; ${q.dtPerihelion < 0 ? Math.round(-q.dtPerihelion) + ' days before' : Math.round(q.dtPerihelion) + ' days after'} its closest approach to the Sun.</p>
    <p class="muted fine">Orbit from NASA/JPL's Small-Body Database (snapshot ${sky.comets.snapshot}), moved as a simple two-body orbit; planets' pull and jets are ignored, so the position can be off by a fraction of a degree or more. Comets brighten and fade unpredictably: the magnitude is a rough guide, often a magnitude or more out. Shown as a dot; brighter comets near the Sun get a schematic tail pointing away from the Sun, whose length is a display rule, not a measurement.</p>`;
  $('info').classList.add('on'); $('info').querySelector('.close').onclick = () => $('info').classList.remove('on');
}
function pick(x, y) {
  const pk = pickPlanet(x, y); if (pk) return showPlanet(pk);
  const ck = pickComet(x, y); if (ck) return showComet(ck);
  const bk = pickBody(x, y);
  if (bk) return showBody(bk);
  const i = nearestStar(x, y, 18);
  if (i >= 0) { showInfo(i); return huntCheck(i); }
  if (view !== 'sky') return;
  const hit = starTiles.pick(x, y, sky.cam, 14); // one of the streamed Gaia stars
  if (hit) showGaiaStar(hit);
}
async function showGaiaStar(hit) {
  const d = await starTiles.distanceOf(hit);
  guestWorld = hit.world; guestG = hit.G;
  sky.alt[GUEST] = Math.asin(Math.min(1, hit.world.y / hit.world.length()));
  S.mag[GUEST] = hit.G; S.vis[GUEST] = 0; S.etz[GUEST] = 0;
  S.name[GUEST] = d ? `Gaia DR3 ${d.id}` : 'A Gaia star';
  const ok = d && isFinite(d.d50) && isFinite(d.d16) && isFinite(d.d84);
  S.teff[GUEST] = hit.bprp == null ? 0 : teffFromBprp(hit.bprp);
  S.d50[GUEST] = ok ? d.d50 : NaN; S.d16[GUEST] = ok ? d.d16 : NaN; S.d84[GUEST] = ok ? d.d84 : NaN; S.hasErr[GUEST] = ok ? 1 : 0;
  if (ok) return showInfo(GUEST);
  selected = GUEST; placeMarker();
  $('info').innerHTML = `<button class="close" aria-label="Close">×</button>
    <h2>${d ? 'An unnamed star' : 'A Gaia star'}</h2>
    <div class="sub">${[d && S.name[GUEST], `Gaia brightness G ${hit.G.toFixed(1)}`].filter(Boolean).join(' · ')}</div>
    <div class="dist"><span class="big">?</span> <span>distance not ${d ? 'reliably measured' : 'loaded yet'}</span></div>
    <p class="explain">${d ? 'Gaia has no parallax for this star, so there is no published distance estimate' : 'Distances for this layer of Gaia stars are not on the site yet'}, so we can't say when, or whether, our broadcasts have reached it. We won't guess.</p>`;
  $('info').classList.add('on');
  $('info').querySelector('.close').onclick = () => { $('info').classList.remove('on'); selected = null; placeMarker(); };
}

// hover: show the star's name next to the cursor (desktop)
const tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip);
let hoverAt = 0;
function hover(e) {
  if (e.pointerType !== 'mouse' || dragging || e.target !== renderer.domElement) { tip.style.display = 'none'; return; } // only over the sky itself, never through a card or button
  const now = performance.now(); if (now - hoverAt < 60) return; hoverAt = now;
  const i = nearestStar(e.clientX, e.clientY, 14);
  renderer.domElement.style.cursor = i >= 0 ? 'pointer' : (view === 'sky' ? 'grab' : 'default');
  if (i < 0) { tip.style.display = 'none'; return; }
  const st = reachedState(i, active, view === 'space' ? spaceYear : nowYear());
  tip.innerHTML = `${escHtml(S.name[i])} <span>${isNaN(S.d50[i]) ? 'distance unknown' : (S.d50[i] < 100 ? S.d50[i].toFixed(1) : Math.round(S.d50[i])) + ' light-years'}${st === 1 ? ' · reached' : ''}</span>`;
  tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px'; tip.style.display = 'block';
}

// ---------- input: drag to look, wheel or pinch to zoom ----------
let dragging = false, moved = false, px = 0, py = 0;
// a flick keeps turning the view and slows to a stop (about 0.4 s time constant); off with reduced motion, and a touch stops it
const coast = { vy: 0, vp: 0, lastT: 0 };
const pointers = new Map(); let pinchD = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  dragging = true; moved = false; px = e.clientX; py = e.clientY; coast.vy = coast.vp = 0;
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]); }
});
addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (!dragging) { hover(e); return; }
  if (view === 'sky' && pointers.size === 2) {
    const [a, b] = [...pointers.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinchD) { if (!scopeOn) sky.cam.fov = Math.max(minFov(), Math.min(100, sky.cam.fov * pinchD / d)); sky.cam.updateProjectionMatrix(); }
    pinchD = d; moved = true; return;
  }
  const dx = e.clientX - px, dy = e.clientY - py;
  if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
  if (view === 'sky' && moved) {
    const k = sky.cam.fov / innerHeight * DEG;
    const now = performance.now(), dtm = Math.max(8, now - (coast.lastT || now - 16)) / 1000; coast.lastT = now;
    const ivy = -dx * k / dtm, ivp = dy * k / dtm; coast.vy = coast.vy * 0.6 + ivy * 0.4; coast.vp = coast.vp * 0.6 + ivp * 0.4;
    yaw -= dx * k; pitch += dy * k; applySkyCam(); px = e.clientX; py = e.clientY;
    if (selected != null) placeMarker();
  }
});
function endPointer(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchD = 0;
  if (dragging && !moved && pointers.size === 0) pick(e.clientX, e.clientY);
  if (pointers.size === 0) { dragging = false; if (reduceMotion || performance.now() - coast.lastT > 90 || pointers.size) coast.vy = coast.vp = 0; coast.lastT = 0; }
}
addEventListener('pointerup', endPointer);
addEventListener('pointercancel', endPointer);
renderer.domElement.addEventListener('wheel', (e) => {
  if (view !== 'sky') return;
  e.preventDefault();
  sky.cam.fov = Math.max(minFov(), Math.min(100, sky.cam.fov * Math.exp(Math.max(-0.3, Math.min(0.3, e.deltaY * 0.0016)))));
  sky.cam.updateProjectionMatrix();
}, { passive: false });

$('tonight').addEventListener('click', () => setSkyMoment(null));
let positionRequest = 0;
function usePlace(latitude, longitude, approximate = false) {
  lat = latitude; lon = longitude; approximatePlace = approximate;
  $('lat').value = lat; $('lon').value = lon;
  if (!approximate) {
    try { localStorage.setItem('heard-us-pos', JSON.stringify([lat, lon])); } catch { /* The current session still has the place. */ }
    dispatchEvent(new Event('heard-place-active'));
  }
  if (skyMomentEvent && !skyMomentEvent.exact) setSkyMoment(skyMomentEvent);
  else if (document.body.classList.contains('sky-ahead')) showSkyAt(skyDate, clockLabel(+skyDate), true); // the same moment, on the new place's clock
  else { updateSkyPositions(); updateWhere(); globe.viewRA = null; }
  if (view === 'solar') updateSolar();
}
function manualPlace() {
  positionRequest++;
  const latitude = $('lat').valueAsNumber, longitude = $('lon').valueAsNumber;
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    $('geoStatus').textContent = 'Enter a latitude from −90 to 90 and longitude from −180 to 180.'; return;
  }
  $('geoStatus').textContent = '';
  usePlace(latitude, longitude);
}
$('lat').addEventListener('change', manualPlace);
$('lon').addEventListener('change', manualPlace);
function locate() {
  const request = ++positionRequest;
  if (!navigator.geolocation) { $('geoStatus').textContent = 'Location is unavailable. Enter coordinates here.'; return; }
  $('geoStatus').textContent = 'Finding your location…';
  navigator.geolocation.getCurrentPosition((p) => {
    if (request !== positionRequest) return;
    $('geoStatus').textContent = '';
    usePlace(+p.coords.latitude.toFixed(2), +p.coords.longitude.toFixed(2));
  }, (err) => {
    if (request === positionRequest) $('geoStatus').textContent = err.code === 1
      ? 'Location permission is off. Enter coordinates or allow location in your browser.'
      : 'Could not determine your location. Enter coordinates or try Locate again.';
  }, { maximumAge: 3600000, timeout: 15000 });
}
$('geo').addEventListener('click', locate);
addEventListener('heard-forget', () => {
  positionRequest++;
  usePlace(...approximateCoords, true);
});
addEventListener('heard-place', (event) => {
  const { lat, lon } = event.detail ?? {};
  if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) usePlace(lat, lon);
});
$('day').addEventListener('change', () => { showDaylight = $('day').checked; updateSkyPositions(); updateWhere(); });
// ---------- point your phone at the sky (device orientation) ----------
// Android Chrome gives an absolute `deviceorientationabsolute` (alpha from north); iOS Safari needs a permission tap and gives webkitCompassHeading
// (compass heading of the phone's top edge), from which alpha = 360 - heading. Portrait only; the view is smoothed so sensor jitter does not shake it.
const gyro = { on: false, yaw: null, pitch: 0, ty: null, tp: 0 };
function gyroStep(dt) { // frame-rate independent easing (time constant 70 ms), so sensor steps become a smooth glide
  if (!gyro.on || gyro.ty == null) return;
  const k = 1 - Math.exp(-dt / 0.07), dy = ((gyro.ty - gyro.yaw + 540) % 360) - 180;
  gyro.yaw = (gyro.yaw + dy * k + 360) % 360; gyro.pitch += (gyro.tp - gyro.pitch) * k;
  yaw = gyro.yaw * DEG; pitch = gyro.pitch * DEG; coast.vy = coast.vp = 0; applySkyCam(); if (selected != null) placeMarker();
}
function onOrient(e) {
  if (!gyro.on || e.beta == null || e.gamma == null) return;
  let alpha = e.alpha;
  if (e.webkitCompassHeading != null) alpha = 360 - e.webkitCompassHeading;
  if (alpha == null) return;
  const v = lookFromOrientation(alpha, e.beta, e.gamma);
  if (gyro.ty == null) { gyro.ty = gyro.yaw = v.yawDeg; gyro.tp = gyro.pitch = v.pitchDeg; return; }
  // dead band: ignore sensor jitter under 0.12 degree, otherwise keep the newest reading as the target (the view eases toward it every frame)
  let dy = ((v.yawDeg - gyro.ty + 540) % 360) - 180; if (Math.abs(dy) > 0.12) gyro.ty = (gyro.ty + dy + 360) % 360;
  if (Math.abs(v.pitchDeg - gyro.tp) > 0.12) gyro.tp = v.pitchDeg;
}
if (matchMedia('(pointer: coarse)').matches && 'DeviceOrientationEvent' in window) $('gyroRow').hidden = false;
$('gyro').addEventListener('change', async () => {
  gyro.on = $('gyro').checked; gyro.ty = null;
  if (!gyro.on) return;
  try { if (typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') throw 0; } catch { gyro.on = $('gyro').checked = false; }
});
addEventListener('deviceorientationabsolute', onOrient);
addEventListener('deviceorientation', (e) => { if (e.webkitCompassHeading != null || !('ondeviceorientationabsolute' in window)) onOrient(e); });
$('faint').addEventListener('change', () => { showFaint = $('faint').checked; updateSkyStyle(); });
$('lines').addEventListener('change', () => { showLines = $('lines').checked; sky.conLines.visible = showLines; });
if (!manifest.glow) $('mw').closest('label').style.display = 'none'; // no glow map in this build: hide its toggle
$('clouds').addEventListener('change', () => { sky.cloudMesh.visible = $('clouds').checked; });
$('mw').addEventListener('change', () => { showMW = $('mw').checked; if (glowMesh) glowMesh.visible = showMW; updateAtmosphere(); });
function updateWhere() {
  const place = `${approximatePlace ? 'Approx. ' : ''}${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
  if (skyDate) $('where').textContent = `The sky on ${skyLabel} · ${place}`;
  else $('where').textContent = `Your sky at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${place}`;
  if (bodies.sun.alt > 0) $('where').textContent += ' · Daytime sky';
  $('tonight').hidden = !skyDate;
  $('skyNote').hidden = !skyDate;
}

// Telescope: a simulated eyepiece with a 50 degree apparent field. True field = 50 / magnification. Stars stay points (as in a
// real telescope); the Moon and Sun grow; stars come from Gaia down to about magnitude 14, so very faint ones are not shown.
let scopeOn = false, savedFov = 70;
const EYE_APPARENT_DEG = 50;
const minFov = () => 0.02; // scroll or pinch all the way in: the old telescope toggle is folded into the zoom
function applyScope() { zoomReadout(); }
let view = 'sky', viewTimer;
function setView(v, ready) {
  clearTimeout(viewTimer);
  const fade = $('fade');
  if (v === view) { fade.classList.remove('on'); ready?.(); return; }
  fade.classList.add('on');
  viewTimer = setTimeout(() => {
    if (v !== 'sky') {
      skyFly++;
      document.querySelectorAll('.skynote,.skyping').forEach((node) => node.remove());
    }
    selected = null;
    $('info').classList.remove('on');
    view = v;
    $('vSky').setAttribute('aria-pressed', v === 'sky'); $('vSpace').setAttribute('aria-pressed', v === 'space'); $('vSolar').setAttribute('aria-pressed', v === 'solar');
    space.controls.enabled = v === 'space'; solar.controls.enabled = v === 'solar';
    if (v !== 'space') { raceStop(); race.hudUntil = 0; playing = false; $('play').textContent = 'Play'; $('raceHud').hidden = true; }
    $('timeline').classList.toggle('on', v === 'space'); $('raceBtn').style.display = v === 'solar' ? 'none' : '';
    $('legend').classList.toggle('on', v === 'space');
    $('solarPanel').classList.toggle('on', v === 'solar');
    if (v === 'solar') { updateSolar(); fitOrbits(); }
    $('settings').style.display = v === 'sky' ? '' : 'none';
    applyScope();
    refresh(); placeMarker();
    fade.classList.remove('on');
    ready?.();
  }, reduceMotion ? 0 : 260);
}
$('vSky').onclick = () => setView('sky');
$('vSpace').onclick = () => setView('space');
$('vSolar').onclick = () => setView('solar');

let playing = false;
$('year').addEventListener('input', () => { spaceYear = +$('year').value; playing = false; raceStop(); $('play').textContent = 'Play'; refresh(); });
$('play').addEventListener('click', () => {
  raceStop(); playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play';
  if (playing && (spaceYear >= +$('year').max - 0.5 || Math.abs(spaceYear - nowYear()) < 0.5)) spaceYear = active.t;
});

// ---------- "your day": facts computed for the moment you picked, and a picture to share (made on this device; nothing is uploaded) ----------
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const SIGN_GLYPH = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
const nearestId = nearestIndex(S.d50, N);
const nearestStarLy = S.d50[nearestId], nearestStarName = S.name[nearestId], firstReached = S.d84[nearestId];
const fmtLightDist = (ly) => { const days = Math.max(0, ly) * 365.25; if (days < 1 / 24) { const minutes = Math.floor(days * 1440); return minutes < 1 ? 'less than one light-minute' : minutes + (minutes === 1 ? ' light-minute' : ' light-minutes'); } const hours = Math.round(days * 24); return days < 1 ? `${hours} light-hour${hours === 1 ? '' : 's'}` : days < 60 ? `${days.toFixed(0)} light-days` : `${ly.toFixed(2)} light-years`; };
const escHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function signOf(lon) { const k = Math.floor(lon / 30) % 12, into = lon - Math.floor(lon / 30) * 30; return { k, name: SIGNS[k], edge: into < 0.5 ? SIGNS[(k + 11) % 12] : into > 29.5 ? SIGNS[(k + 1) % 12] : null }; }
const broadcastOn = (ymd) => { const k = `${ymd[0]}-${String(ymd[1]).padStart(2, '0')}-${String(ymd[2]).padStart(2, '0')}`; return broadcastsJson.broadcasts.find((b) => b.dates.includes(k)) || null; }; // a famous broadcast made on this calendar day, if one is listed
function dayFacts(ev) {
  const jd = ev.exact.getTime() / 86400000 + 2440587.5, sun = sunPosition(jd), moon = moonPosition(jd), st = computeStats(ev, nowYear());
  const ageYears = nowYear() - ev.t; // how far the signal has travelled (dates before the Berlin Olympics broadcast count from 1936)
  let star = null; // the naked-eye star whose light, reaching us now, left it about when you were born (distance in light-years = your age in years)
  if (ageYears > 4.5) { let plain = null; for (let i = 0; i < N; i++) { if (!S.vis[i] || /^(HIP|Gaia|Gl |GJ)/.test(S.name[i]) || !(S.d50[i] > 0)) continue; const df = Math.abs(S.d50[i] - ageYears); if (!star || df < star.df) star = { i, df }; if (!/^\d/.test(S.name[i]) && (!plain || df < plain.df)) plain = { i, df }; } if (plain && plain.df <= Math.max(0.6, 0.03 * ageYears)) star = plain; } // prefer a star with a proper or Bayer name over a bare catalogue number such as "1 Centauri" when both fit
  const [y, m, d] = ev.ymd, wd = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const el = ((moon.lon - sun.lon) % 360 + 360) % 360;
  return { wd, date: `${d} ${MONTHS[m - 1]} ${y}`, longDate: new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }), days: Math.floor((Date.now() - ev.exact.getTime()) / 86400000), sun: signOf(sun.lon), moonSign: signOf(moon.lon),
    phase: phaseName(moon.illum, moon.waxing), illum: Math.round(moon.illum * 100), moonAge: el / 360 * 29.530588, star, ageYears, st, radius: nowYear() - ev.t };
}
// only cheerful or curious events are shown: anything about killing, war, disaster or the like is dropped, and an event must also mention something positive (a launch, discovery, opening, record, premiere...)
const WIKI_BAD = /\b(kill|killed|killing|murder|assassinat|bomb|bombing|attack|massacre|terror|shot|shooting|gunman|war|wars|battle|invasion|invade|genocide|execut|crash|crashed|disaster|earthquake|tsunami|flood|famine|epidemic|pandemic|outbreak|plague|died|dies|death|deaths|dead|hostage|riot|riots|coup|siege|explosion|explodes|suicide|rape|abduct|fire|victims|casualt|violence|violent|hijack|sink|sinks|sank|wreck|collapse|erupt|storm|cyclone|hurricane|typhoon|tornado|injur|wounded|torture|arrest|conflict|rebel|rebels|troops|military|army|soldiers|nuclear|missile|strike|strikes|raid|slaughter|ethnic|persecut|slavery|hanged|lynch|poison|overdose|crime|criminal|convicted|sentenced|prison|jail|stampede|derail|blast|bombard|annex|occupation|crisis|scandal|resign|impeach|ban|banned|sanction|protest|unrest|uprising|revolt|revolution|assault|kidnap|massacred|burned|burnt|fatal|fatally|toll|holocaust|ghetto|dictator|nazi|fascis|concentration|liquidat|depression|regime|junta|taliban|weapon|gulag|apartheid|deport|refugee|abuse|traffick|cult|hunger|slave|genocid|extremis|jihad|isis|hamas|insurg|warlord|ceasefire|truce|mutiny|execution|martyr|bloody|bloodshed|brutal|famine|massacr)/i;
const WIKI_GOOD = /\b(launch|launches|launched|discover|discovers|discovered|first|opens|opened|opening|inaugurat|founded|founds|established|invent|invented|premiere|premieres|released|releases|record|wins|won|awarded|award|nobel|festival|lands|landed|landing|orbit|telescope|satellite|space|spacecraft|probe|mission|rover|expedition|summit|unveil|unveils|debut|broadcast|patent|experiment|cure|vaccine|peace|olympic|olympics|world cup|championship|album|film|concert|bridge|museum|university|library|airport|railway|built|constructed|tunnel|canal|first-ever|publishes|published|elected as|crowned|coronat|married|wedding|born|birth)/i;
const cheerful = (t) => !WIKI_BAD.test(t) && WIKI_GOOD.test(t);
async function loadWiki(ev) { // opt-in: asks Wikipedia's "on this day" service for this month and day only (nothing else is sent)
  const [y, m, d] = ev.ymd, r = await fetch(`https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/events/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`);
  if (!r.ok) throw new Error('wiki ' + r.status); const j = await r.json();
  ev.wiki = (j.events || []).filter((e) => e.text && e.year && cheerful(e.text)).sort((a, b) => Math.abs(a.year - y) - Math.abs(b.year - y)).slice(0, 3).map((e) => ({ year: e.year, text: e.text }));
}
function shareDay(ev, exact) {
  if (exact) return { ...ev };
  const y = ev.ymd[0], date = new Date(midyear(String(y)) + 'T12:00:00Z');
  const start = new Date(Math.min(date.getTime(), Date.now()));
  return { kind: ev.kind, id: ev.id, ymd: [y, 7, 1], exact: start, t: signalStart(start) };
}
function birthdayKey(ev) { return ev.ymd.map(n => String(n).padStart(2, '0')).join('-'); }
function showYourDay(ev) {
  patch('birthday');
  const f = dayFacts(ev), recent = f.radius < firstReached, sg = (x) => `${SIGN_GLYPH[x.k]} ${x.name}${x.edge ? ` (right on the border with ${x.edge})` : ''}`;
  const near = !recent && f.star && S.d16[f.star.i] <= f.radius && f.radius <= S.d84[f.star.i], sn = f.star ? S.name[f.star.i] : '', sdist = f.star ? S.d50[f.star.i].toFixed(S.d50[f.star.i] < 100 ? 1 : 0) : '';
  const bc = broadcastOn(ev.ymd);
  const onday = bc ? `<div class="onday"><h3>On this date</h3><p class="explain"><b>${escHtml(bc.label)}.</b> ${escHtml(bc.blurb)}${bc.kind === 'tv' ? '' : ' The sphere below models a separate signal sent in every direction.'}</p><p class="muted fine">${bc.sources.map((u) => `<a href="${escHtml(u)}" target="_blank" rel="noopener noreferrer">source</a>`).join(' · ')}</p></div>` : '';
  let next = -1;
  for (let i = 0; i < N; i++) {
    if (!S.vis[i] || !S.name[i] || /^(HIP|Gaia|Gl |GJ)\b/.test(S.name[i]) || !(S.d50[i] > f.radius)) continue;
    if (next < 0 || S.d50[i] < S.d50[next]) next = i;
  }
  const milestone = next < 0 ? '' : `<h3>Next bright star along the way</h3><p class="explain"><button class="starlink" data-sky="${next}">${escHtml(S.name[next])}</button> · estimated arrival ${fmtWhen(ev.t + S.d50[next], S.hasErr[next] ? S.d84[next] - S.d16[next] : null)}.</p><p class="explain muted">${escHtml(whenToLook(next))}</p>`;
  const lead = recent ? '' : `<p class="lead">${ev.exact.getTime() < FIRST_SIGNAL ? 'This map starts with the televised Berlin Olympics on 1 August 1936, so this counts from then. ' : 'The TV and radar signals from that day are still travelling. '}${near ? `It may be passing <button class="starlink" data-sky="${f.star.i}">${sn}</button> right now.` : `It is <b>${f.radius.toFixed(0)} light-years</b> out now.`}</p>`;
  const wiki = ev.wiki ? `<h3>On this date in history</h3>${ev.wiki.length ? '' : '<p class="explain muted">Nothing cheerful turned up for this date.</p>'}${ev.wiki.map((e) => `<p class="explain"><b>${e.year}</b> ${escHtml(e.text)}</p>`).join('')}<p class="muted fine">From Wikipedia (CC BY-SA 4.0), shown for the same month and day in the nearest years to yours. Only cheerful or curious events are kept: anything about killing, war or disaster is filtered out (an automatic filter, so a few odd ones may slip through or good ones be missed).</p>` : '<p><button class="linkbtn" id="bdWiki">Look up this day on Wikipedia (sends the month and day)</button></p>';
  selected = null; placeMarker();
  $('info').innerHTML = `<button class="close" aria-label="Close">×</button><h3>${recent ? 'This day' : 'Your day'}</h3><p class="where">${f.wd} ${f.date}</p>${lead}${onday}
    <p class="explain">${f.days < 1 ? 'That is today. ' : recent ? `That was <b>${fmtNum(f.days)}</b> days ago. ` : ''}The Moon was <b>${f.phase}</b> (${f.illum}% lit, about ${f.moonAge.toFixed(0)} days into its cycle) and in <b>${sg(f.moonSign)}</b>. The Sun was in <b>${sg(f.sun)}</b> in the Western (tropical) zodiac, the sign system that astrology uses; the constellation the Sun was actually in differs by about one sign today.</p>
    ${near ? `<p class="explain">${sn} is ${sdist} light-years away, so the light you can see from it tonight left it around ${ev.exact.getTime() < FIRST_SIGNAL ? 'the year of the Berlin Olympics broadcast' : 'the year of that day'}.</p>` : f.star && !recent ? `<p class="explain">A bright star near that distance is <button class="starlink" data-sky="${f.star.i}">${escHtml(sn)}</button>, ${sdist} light-years away.</p>` : ''}
    ${f.star && !recent ? `<p class="actions"><button class="shareBtn" data-sky="${f.star.i}">Show me ${escHtml(sn)} in the sky</button> </p><p class="muted fine">Send ${escHtml(sn)} a message for this date:</p><p class="actions occs">${[['birthday', 'Birthday'], ['anniversary', 'Anniversary'], ['memory', 'In memory'], ['baby', 'New baby'], ['other', 'Something else']].map(([id, lb]) => `<button class="shareBtn" data-msg="${f.star.i}" data-occ="${id}" data-date="${escHtml(f.longDate)}">${lb}</button>`).join(' ')}</p>` : ''}
    ${recent ? `<p class="explain">A signal sent from Earth then has gone <b>${fmtLightDist(f.radius)}</b>: it has not reached any star yet. The nearest, ${nearestStarName} (${nearestStarLy.toFixed(2)} light-years), gets it around <b>${Math.floor(ev.t + nearestStarLy)}</b>. Pick an earlier date, such as a birthday, to see how many stars its signal has passed.</p>` : `<p class="explain">A signal sent from Earth that day has gone <b data-to="${f.radius.toFixed(0)}">${f.radius.toFixed(0)}</b> light-years and passed <b data-to="${f.st.all}">${fmtNum(f.st.all)}</b> stars, <b data-to="${f.st.planetSys}">${fmtNum(f.st.planetSys)}</b> with known planets (passed, not necessarily heard).</p>`}
    ${milestone}${recent ? '' : wiki}
    <label class="bdPrivacy"><input type="checkbox" id="bdExact"> Include my exact date in the picture and text</label>
    <p class="muted" id="bdPreview" role="status"></p>
    <p class="actions"><button id="bdShare" class="shareBtn">Share this as a picture</button> <button id="bdSave" class="shareBtn">Save or edit this date</button></p>
    <p class="muted fine">Moon and Sun positions from the Meeus series used elsewhere on this page (the Moon's sign is good to about half a degree). Astrology is not astronomy: the signs are a convention, not a measurement of anything about you.</p>`;
  const checkbox = $('bdExact'), key = birthdayKey(ev);
  checkbox.checked = sharesExactDate(key);
  const preview = () => {
    setShareDate(key, checkbox.checked);
    const count = checkbox.checked ? f.st.all : computeStats(shareDay(ev, false), nowYear()).all;
    $('bdPreview').textContent = sharePreview(key, count, checkbox.checked);
  };
  checkbox.onchange = preview;
  preview();
  $('info').classList.add('on'); $('info').querySelector('.close').onclick = () => $('info').classList.remove('on'); countUp($('info'));
}
// Numbers in a card that count up from zero when it opens (a short, quiet flourish; the final text is the real value and is what a screen reader reads).
function countUp(root) {
  if (DRIVE) return;
  root.querySelectorAll('[data-to]').forEach((el) => { const to = +el.dataset.to, fin = el.textContent, t0 = performance.now(), D = 900; el.setAttribute('aria-label', fin); const step = (now) => { const k = Math.min(1, (now - t0) / D), v = to * (1 - Math.pow(1 - k, 3)); const dec = +el.dataset.dec || 0; el.textContent = k < 1 ? (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-US')) : fin; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); });
}
const cardFonts = () => Promise.race([Promise.all(['600 40px Fraunces', 'italic 400 32px Fraunces', '400 28px Nunito', '500 28px Nunito', '600 32px Nunito'].map((x) => document.fonts.load(x))), new Promise((r) => setTimeout(r, 2500))]).catch(() => {}); // the picture is drawn on a canvas, which does not wait for web fonts by itself
async function birthdayCard() {
  const selected = events.find((e) => e.id === 'birthday'); if (!selected?.exact) return;
  const exact = sharesExactDate(birthdayKey(selected)) && !!$('bdExact')?.checked;
  const ev = shareDay(selected, exact);
  const f = dayFacts(ev), W = 1080, Hh = 1440, st = f.st; const recent = f.radius < firstReached;
  await cardFonts();
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d');
  g.fillStyle = '#03050b'; g.fillRect(0, 0, W, Hh);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 460; k++) { const x = rnd() * W, y = rnd() * Hh, r = rnd() * 1.6 + 0.3; g.fillStyle = `rgba(232,236,247,${0.25 + rnd() * 0.6})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const cx = W / 2, cy = 615, R = 265, gr = g.createRadialGradient(cx, cy, 20, cx, cy, R); gr.addColorStop(0, 'rgba(127,214,255,.05)'); gr.addColorStop(0.85, 'rgba(127,214,255,.22)'); gr.addColorStop(1, 'rgba(127,214,255,.55)');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  seed = 99; for (let k = 0; k < 130; k++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * R * 0.95; g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rnd() * 2.2 + 0.8, 0, 7); g.fill(); }
  g.fillStyle = '#ffc978'; g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.fill();
  g.textAlign = 'center'; const serif = 'Fraunces, Georgia, serif', sans = 'Nunito, system-ui, sans-serif';
  const wrap = (txt, y, maxW, lh, max) => { const words = txt.split(' '); let line = '', n = 0; for (const w of words) { if (g.measureText(line + w).width > maxW && line) { g.fillText(line.trim(), cx, y); y += lh; line = ''; if (++n >= max) return y; } line += w + ' '; } g.fillText(line.trim(), cx, y); return y + lh; };
  g.fillStyle = '#8d97b5'; g.font = `500 28px ${sans}`; g.fillText(exact ? 'A SIGNAL SENT FROM EARTH ON' : 'A SIGNAL FROM MY BIRTH YEAR', cx, 100);
  g.fillStyle = '#e8ecf7'; g.font = `500 62px ${serif}`; g.fillText(exact ? f.longDate : String(ev.ymd[0]), cx, 175);
  g.fillStyle = '#8d97b5'; g.font = `400 29px ${sans}`; if (exact) {
    g.fillText(`${f.wd} · Moon ${f.phase}, ${f.illum}% lit`, cx, 238);
    g.fillText(`Sun in ${f.sun.name} ${SIGN_GLYPH[f.sun.k]} · Moon in ${f.moonSign.name} ${SIGN_GLYPH[f.moonSign.k]}`, cx, 282);
  } else g.fillText(ev.ymd[0] <= 1936 ? 'Counted from 1 August 1936' : 'Estimated from 1 July · Year only', cx, 238);
  g.fillStyle = '#7fd6ff'; g.font = `500 140px ${serif}`; g.fillText(fmtNum(st.all), cx, 1030);
  g.fillStyle = '#e8ecf7'; g.font = `500 42px ${sans}`; g.fillText('stars passed so far', cx, 1085);
  g.fillStyle = '#8d97b5'; g.font = `400 31px ${sans}`; g.fillText(`${recent ? fmtLightDist(f.radius) : f.radius.toFixed(0) + ' light-years'} out · ${fmtNum(st.planetSys)} stars with known planets`, cx, 1140);
  let y = 1205; g.font = `400 27px ${sans}`;
  const nearC = f.star && S.d16[f.star.i] <= f.radius && f.radius <= S.d84[f.star.i];
  g.fillStyle = '#e8ecf7'; g.font = `italic 400 32px ${serif}`;
  y = wrap(recent ? `The first star, ${nearestStarName}, is about ${nearestStarLy.toFixed(1)} light-years away. The signal reaches it around ${Math.floor(ev.t + nearestStarLy)}.` : `The TV and radar signals from that day are still travelling.${nearC ? ` It may be passing ${S.name[f.star.i]} now.` : ''}`, y, 880, 42, 2);
  const bcc = exact && broadcastOn(ev.ymd);
  g.fillStyle = '#ffc978'; g.font = `400 27px ${sans}`;
  if (bcc) y = wrap(`On this date · ${bcc.label}.`, y + 4, 900, 34, 2);
  else if (ev.wiki && ev.wiki[0]) y = wrap(`${ev.wiki[0].year}, same date: ${ev.wiki[0].text}`, y + 4, 900, 34, 2);
  g.fillStyle = '#8d97b5'; g.font = `400 24px ${sans}`; g.fillText('Passed, not necessarily heard.' + (ev.wiki ? '  On-this-day text: Wikipedia, CC BY-SA 4.0.' : ''), cx, 1352);
  g.fillStyle = '#7fd6ff'; g.font = `600 32px ${sans}`; g.fillText('Who has heard us?  ' + new URL(publicBase(location.href)).host, cx, 1405);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png')), file = new File([blob], 'my-birthday-signal.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Who has heard us?', text: `A signal sent ${exact ? 'on ' + f.longDate : 'in ' + ev.ymd[0]} has passed ${fmtNum(st.all)} stars.` }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
document.addEventListener('click', (e) => {
  const id = e.target && e.target.id; if (id === 'bdShare') birthdayCard();
  else if (id === 'bdSave') openDatePicker(true);
  else if (id === 'bdWiki') { const ev = events.find((x) => x.id === 'birthday'); e.target.textContent = 'Asking Wikipedia…'; loadWiki(ev).then(() => showYourDay(ev)).catch(() => { e.target.textContent = 'Could not reach Wikipedia; try again later'; }); }
  else if (id === 'bdOpen') { const ev = events.find((x) => x.id === 'birthday'); if (ev && ev.exact) showYourDay(ev); }
});

// ---------- the transit hunt: find the naked-eye stars from which Earth can be seen crossing the Sun (found stars are remembered on this device) ----------
const HUNT_KEY = 'heard-us-hunt';
const huntTargets = []; for (let i = 0; i < N; i++) if (S.etz[i] && S.vis[i] && !isNaN(S.d50[i]) && !/^(HIP|Gaia|Gl |GJ)/.test(S.name[i])) huntTargets.push(i);
const huntFound = new Set(); try { for (const nme of JSON.parse(localStorage.getItem(HUNT_KEY) || '[]')) huntFound.add(nme); } catch (e) {}
const huntSave = () => { try { localStorage.setItem(HUNT_KEY, JSON.stringify([...huntFound])); } catch (e) {} };
const huntLeft = () => huntTargets.filter((i) => !huntFound.has(S.name[i]));
function huntUpdateBtn() { const b = $('huntBtn'); if (b) b.textContent = `Transit hunt ${huntTargets.filter((i) => huntFound.has(S.name[i])).length}/${huntTargets.length}`; }
function toast(msg) { let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'glass'; document.body.appendChild(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 4200); }
function huntCheck(i) { // called when a star is tapped
  if (!huntTargets.includes(i) || huntFound.has(S.name[i])) return;
  huntFound.add(S.name[i]); huntSave(); huntUpdateBtn(); patch('hunt', huntFound.size); if (!huntLeft().length) patch('huntAll');
  const left = huntLeft().length; toast(left ? `Found ${S.name[i]}: Earth crosses the Sun as seen from there. ${left} to go.` : `You found them all: every one of these ${huntTargets.length} stars could watch Earth cross the Sun.`);
}
function azAlt(i) { const p = sky.stars.geometry.attributes.position.array, x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], az = (Math.atan2(x, -z) / DEG + 360) % 360, alt = sky.alt[i] / DEG; return { az, alt }; }
const COMPASS8 = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
// "Show me in the sky": turn the sky view smoothly to a star, mark it with a pulsing ring and say where it is. Resolves true when the star is above the horizon.
let skyFly = 0;
// the next animation frame, or a tenth of a second later where the browser holds frames back, so that a turn always finishes
const nextFrame = (fn) => { let done = false; const go = () => { if (!done) { done = true; fn(); } }; requestAnimationFrame(go); setTimeout(go, 100); };
function skyNote(text) { document.querySelector('.skynote')?.remove(); const n = document.createElement('div'); n.className = 'skynote'; n.setAttribute('role', 'status'); n.textContent = text; document.body.appendChild(n); setTimeout(() => n.remove(), Math.max(5200, text.length * 85)); }
async function showInSky(i) {
  document.getElementById('info')?.classList.remove('on'); $('settings')?.classList.remove('open');
  if (view !== 'sky') { setView('sky'); await new Promise((r) => setTimeout(r, 700)); }
  selected = i; placeMarker();
  const a = azAlt(i), up = a.alt > 0, y0 = yaw, p0 = pitch, ty = a.az * DEG, tp = (up ? Math.max(6, Math.min(70, a.alt)) : 6) * DEG;
  const dy = ((ty - y0) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI, id = ++skyFly, T = reduceMotion ? 1 : Math.min(2200, 700 + Math.abs(dy) * 520), t0 = performance.now();
  await new Promise((res) => { const step = () => { if (id !== skyFly) return res(); const k = Math.min(1, (performance.now() - t0) / T), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; yaw = y0 + dy * e; pitch = p0 + (tp - p0) * e; applySkyCam(); placeMarker(); if (k < 1) nextFrame(step); else res(); }; step(); });
  if (skyFly !== id || view !== 'sky') return false;
  if (document.body.classList.contains('welcome')) return up; // the birthday card still covers the sky: openOnStar() has the words
  sawTonight(i, a.alt);
  const dir = COMPASS8[Math.round(a.az / 45) % 8];
  skyNote(up ? `${S.name[i]} is ${Math.round(a.alt)}° above your horizon, toward the ${dir}${skyDate ? ' (on that night)' : ''}.` : `${S.name[i]} is below your horizon ${skyDate ? 'on that night' : 'right now'}, toward the ${dir}. ${skyDate ? 'Try another time of night to see it.' : whenToLook(i)}`);
  if (up) pingStar(i);
  return up;
}
function sawTonight(i, alt) { if (!skyDate && alt >= MIN_ALT && i === dailyPick().i) patch('look', nightOf(Date.now(), lon)); } // you turned the sky to tonight's star while it is really up
function pingStar(i) { const p = !reduceMotion && starOnScreen(i); if (p) { const r = document.createElement('div'); r.className = 'skyping'; r.style.left = p.x + 'px'; r.style.top = p.y + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 3400); } }
// Open the sky on the birthday star. When it cannot be seen now, open at the next time it can, and say that this is not the sky now.
function openOnStar(i) {
  const now = Date.now(), t = nextSeen(S.ra[i], S.dec[i], S.vis[i] ? S.mag[i] : 0, lat, lon, now), name = S.name[i], low = altAzNow(i, now).alt; // a star no eye can see only needs a dark sky
  skyMomentEvent = null;
  if (t === null || t === now) showSkyAt(null);
  else showSkyAt(new Date(t), clockLabel(t), true);
  $('info').classList.remove('on'); $('settings').classList.remove('open');
  const a = azAlt(i), where = `${Math.round(a.alt)}° above your horizon, toward the ${compassOf(a.az)}.${S.vis[i] ? '' : ' It is too faint to see without a telescope, so the ring marks its place.'}`;
  const why = low <= 0 ? `${name} is below your horizon now` : low < LOOK_ALT ? `${name} is too low to see well now` : `The sky is too bright to see ${name} now`;
  skyNote(t === null ? `${name} never gets ${LOOK_ALT}° above your horizon while the sky is dark enough to see it, so there is no good time to look for it from here. It climbs higher farther ${S.dec[i] < lat * DEG ? 'south' : 'north'}.`
    : t === now ? `${name} is ${where}`
    : `${why}, so this is the sky at ${clockWord(t, now)}, ${S.vis[i] ? 'when you can next see it' : 'when it is next up in the dark'}. It is ${where}`);
  skyFly++; selected = i; placeMarker(); // skyFly: this ends any turn, or the opening lift, that is still running
  yaw = a.az * DEG;
  pitch = Math.max(0, a.alt) * DEG + Math.atan((clearMiddle() / innerHeight * 2 - 1) * Math.tan(sky.cam.fov * DEG / 2));
  applySkyCam();
  if (a.alt > 0) pingStar(i);
  sawTonight(i, a.alt);
}
// The height on screen half way between whatever covers the middle of the sky above (the header, the place bar) and below (the caption, the figures, which
// count even while a caption hides them, because they come back).
function clearMiddle() {
  let top = 0, bottom = innerHeight;
  for (const el of document.querySelectorAll('header > *, #settings, footer > *, .skynote')) {
    const r = el.getBoundingClientRect();
    if (!r.height || r.right < innerWidth / 2 - 24 || r.left > innerWidth / 2 + 24) continue;
    if (r.top + r.bottom < innerHeight) top = Math.max(top, r.bottom); else bottom = Math.min(bottom, r.top);
  }
  return (top + bottom) / 2;
}
document.addEventListener('click', (e) => {
  const sk = e.target.closest && e.target.closest('[data-sky]'); if (sk) { showInSky(+sk.dataset.sky); return; }
  const dy = e.target.closest && e.target.closest('[data-day]'); if (dy) { const bd = events.find((x) => x.id === 'birthday'); if (bd && bd.exact) showYourDay(bd); return; }
  const ms = e.target.closest && e.target.closest('[data-msg]'); if (ms) { selected = +ms.dataset.msg; msgBox(selected, ms.dataset.occ || null, ms.dataset.date || ''); }
});
function showHunt() {
  const left = huntLeft(), total = huntTargets.length, done = total - left.length;
  const up = left.filter((i) => sky.alt[i] > 5 * DEG).sort((a, b) => S.mag[a] - S.mag[b]);
  const hint = left.length === 0 ? '' : up.length ? (() => { const i = up[0], a = azAlt(i); return `<p class="explain">Hint: one you have not found is about <b>${Math.round(a.alt)}°</b> above the <b>${COMPASS8[Math.round(a.az / 45) % 8]}</b> horizon in the sky you are looking at now.</p>`; })() : '<p class="explain">None of the stars you still need are above the horizon in this sky. Try another time of night, or another date.</p>';
  selected = null; placeMarker();
  $('info').innerHTML = `<button class="close" aria-label="Close">×</button><h3>Transit hunt</h3><p class="where">${done} of ${total} found</p>
    <p class="explain">From a few stars, Earth passes in front of the Sun once a year, which is how we find planets around other stars. <b>Find the ${total} you can see with the naked eye</b> in "Your sky": tap a star, and if Earth can be seen crossing the Sun from there, it is added here.</p>
    ${hint}${done ? `<h3>Found</h3><p class="explain">${huntTargets.filter((i) => huntFound.has(S.name[i])).map((i) => `${S.name[i]} (${S.d50[i].toFixed(0)} ly)`).join(' · ')}</p>` : ''}
    <p class="muted fine">The list is the naked-eye stars in this page's catalogue that sit in Earth's transit zone (Kaltenegger and Faherty 2021). Your progress is stored only on this device.${done ? ' <button class="linkbtn" id="huntReset">Start again</button>' : ''}</p>`;
  $('info').classList.add('on'); $('info').querySelector('.close').onclick = () => $('info').classList.remove('on');
}
huntUpdateBtn();
document.addEventListener('click', (e) => { const id = e.target && e.target.id; if (id === 'huntBtn') showHunt(); else if (id === 'huntReset') { huntFound.clear(); huntSave(); huntUpdateBtn(); showHunt(); } });

// ---------- star of the day: the same star for everyone on a given UTC day, chosen from named naked-eye stars within 200 light-years ----------
const BROADCASTS = broadcastsJson.broadcasts.filter((b) => b.kind === 'tv').map((b) => {
  const timestamp = events.find((e) => e.id === b.id)?.date ?? b.dates[0] + 'T12:00:00Z';
  return [dateToYear(new Date(timestamp)), escHtml(b.label)];
});
const dailyPool = []; for (let i = 0; i < N; i++) if (S.vis[i] && !isNaN(S.d50[i]) && S.d50[i] > 4 && S.d50[i] < 200 && !/^(HIP|Gaia|Gl |GJ)/.test(S.name[i])) dailyPool.push(i);
const dailyStars = dailyPool.map((i) => ({ ra: S.ra[i], dec: S.dec[i], mag: S.mag[i] }));
// One star a night: the named star that stays up longest in this evening's dark hours where you are, never the same one twice in half a year (nightwatch.js).
function dailyPick(ms = Date.now()) { const pk = starFor(dailyStars, nightOf(ms, lon), lat, lon); return { i: dailyPool[pk.i], win: pk.win, minutes: pk.minutes }; }
const dailyIndex = () => dailyPick().i;
const clockLabel = (ms) => { const { at } = clockAt(ms, lon); return `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}, ${fmtClock(ms, lon)}`; };
const clockWord = (ms, now) => { const { at } = clockAt(ms, lon), day = (d) => Math.floor(d / 86400000), diff = day(at) - day(clockAt(now, lon).at); return `${fmtClock(ms, lon)} ${diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : `on ${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}`}`; };
function whenToLook(i, ms = Date.now()) { // exact times, from the real positions of the Sun and the star at your place
  const nl = nextLook(S.ra[i], S.dec[i], lat, lon, ms, 40), nm = S.name[i];
  if (!nl) return `${nm} does not climb high enough above your horizon in the dark during the next day and a half. From a place nearer the equator or on the other side of it, it may.`;
  const hi = `${Math.round(nl.peakAlt)}° up in the ${compassOf(nl.peakAz)}`;
  if (nl.now) return `${nm} is up and the sky is dark now. Look ${compassOf(altAzNow(i, ms).az)}; it is best around ${fmtClock(nl.peak, lon)} (${hi}) and sinks out of view by ${fmtClock(nl.end, lon)}.`;
  return `Look for it at ${clockWord(nl.start, ms)}: it comes up in the ${compassOf(nl.startAz)}, is highest around ${fmtClock(nl.peak, lon)} (${hi}), and is gone by ${fmtClock(nl.end, lon)}.`;
}
function altAzNow(i, ms) { const e = eqOfDate(S.ra[i], S.dec[i], ms); return altAz(e, ms, lat, lon); }
// The star's height through tonight's dark hours, drawn as a small curve: the stretch above MIN_ALT is shaded, so "when to look" can be seen at a glance.
function nightCurve(i, win) {
  const W = 300, H = 74, e = eqOfDate(S.ra[i], S.dec[i], (win.start + win.end) / 2), pts = []; let nowX = null;
  const x = (t) => 6 + ((t - win.start) / (win.end - win.start)) * (W - 12), top = Math.max(30, ...[0, 0.25, 0.5, 0.75, 1].map((f) => altAz(e, win.start + f * (win.end - win.start), lat, lon).alt + 4)), y = (a) => H - 14 - (Math.max(0, Math.min(top, a)) / top) * (H - 22); // scaled to how high this star gets, so the rise and fall can be seen
  for (let t = win.start; t <= win.end + 1; t += 10 * 60000) pts.push([x(Math.min(t, win.end)), y(altAz(e, t, lat, lon).alt), altAz(e, t, lat, lon).alt]);
  const now = Date.now(); if (now >= win.start && now <= win.end) nowX = x(now);
  const line = pts.map((q, k) => (k ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' '), up = pts.filter((q) => q[2] >= MIN_ALT);
  const shade = up.length > 1 ? 'M' + up[0][0].toFixed(1) + ' ' + y(MIN_ALT).toFixed(1) + ' ' + up.map((q) => 'L' + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ') + ' L' + up[up.length - 1][0].toFixed(1) + ' ' + y(MIN_ALT).toFixed(1) + ' Z' : '';
  return `<svg class="nightcurve" viewBox="0 0 ${W} ${H}" role="img" aria-label="How high ${escHtml(S.name[i])} climbs tonight, from ${fmtClock(win.start, lon)} to ${fmtClock(win.end, lon)}"><line x1="6" x2="${W - 6}" y1="${y(MIN_ALT).toFixed(1)}" y2="${y(MIN_ALT).toFixed(1)}" class="hz"/>${shade ? `<path d="${shade}" class="up"/>` : ''}<path d="${line}" class="ln" pathLength="1"/>${nowX != null ? `<line x1="${nowX.toFixed(1)}" x2="${nowX.toFixed(1)}" y1="6" y2="${H - 14}" class="now"/>` : ''}<text x="6" y="${H - 2}">${fmtClock(win.start, lon)}</text><text x="${W - 6}" y="${H - 2}" text-anchor="end">${fmtClock(win.end, lon)}</text></svg>`;
}
const crewLooks = () => { try { return readCrew(localStorage.getItem('heard-us-crew')).looks; } catch (_) { return []; } };
async function shareTonight(i, date = localDay()) { // one line a friend can use: when and where to look, with the link
  const nl = nextLook(S.ra[i], S.dec[i], lat, lon, Date.now(), 40), text = tonightLine(S.name[i], nl, lon, Date.now()) + ' Who has heard us?', url = dailyUrl(publicBase(location.origin + location.pathname), S.name[i], date);
  if (navigator.share) { try { await navigator.share({ title: 'Star of the day', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text + ' ' + url); toast('Copied: ' + text); } catch (_) { window.prompt('Copy this and send it:', text + ' ' + url); }
}
function localDay() { return new Date((nightOf(Date.now(), lon)) * 86400000).toISOString().slice(0, 10); }
function showDaily(shared) {
  const pick = dailyPick(), i = shared ? starIndexByName.get(shared.star) : pick.i, d = S.d50[i], now = nowYear(), reachedUpTo = now - d; // broadcasts aired up to this year have passed the star
  showInfo(i);
  const last = [...BROADCASTS].reverse().find((b) => b[0] <= reachedUpTo), next = BROADCASTS.find((b) => b[0] > reachedUpTo);
  const story = `<h3>${shared ? 'Shared star · ' + shared.date : 'Star of the day'}</h3><p class="explain"><b>${escHtml(S.name[i])}</b>, ${d.toFixed(d < 20 ? 1 : 0)} light-years away. ${reachedUpTo >= dateToYear(new Date(FIRST_SIGNAL)) ? `At light speed, signals sent by about <b>${Math.floor(reachedUpTo)}</b> have passed it.` : 'Even the 1936 Berlin Olympics broadcast is still travelling toward it.'} ${last ? `The most recent on our short list is ${last[1]} (${Math.floor(last[0])}), which would have passed it around ${Math.floor(last[0] + d)}.` : 'Nothing on our short list has got there yet.'} ${next ? `${next[1][0].toUpperCase() + next[1].slice(1)} (${Math.floor(next[0])}) arrives in ${Math.floor(next[0] + d)}.` : ''}${S.planets[i].length ? ` It has ${S.planets[i].length === 1 ? 'a known planet' : S.planets[i].length + ' known planets'}.` : ''}${S.etz[i] ? ' From there, Earth can be seen crossing the Sun.' : ''}</p>`;
  const why = pick.win.polar === 'day' ? 'The sky does not get properly dark where you are at this time of year, so this is simply the star that is highest around midnight.' : `Picked from the named stars for being up longest after dark tonight where you are: ${Math.floor(pick.minutes / 60)} h ${pick.minutes % 60 ? (pick.minutes % 60) + ' min' : ''} above ${MIN_ALT}°, between ${fmtClock(pick.win.start, lon)} and ${fmtClock(pick.win.end, lon)}. A different star every night, and none comes round again within six months.`;
  const info = $('info'), close = info.querySelector('.close'); close.insertAdjacentHTML('afterend', story + `<p class="explain look"><b>When to look.</b> ${escHtml(whenToLook(i))} <span class="muted">${shared ? 'Viewing times use your current place and night.' : escHtml(why)}</span></p>${pick.win.polar === 'day' ? '' : nightCurve(i, pick.win)}<p class="explain" id="lookLine">${shared ? '' : (() => { const run = lookStreak(crewLooks(), nightOf(Date.now(), lon)); return run >= 2 ? `You have looked for the star of the day ${run} nights in a row. Look again tonight to keep it going.` : run === 1 ? 'You looked for the star of the day last night. Look again tonight to start a streak.' : 'Turn the sky to it while it is up and tonight counts as a look: it earns a patch in the crew log.'; })()}</p><p><button class="linkbtn" id="dailyShare" data-share="${i}" data-share-date="${shared?.date || localDay()}">Send this star to a friend</button></p>`);
  if (view === 'sky') { const a = azAlt(i); if (a.alt > 0) { yaw = a.az * DEG; pitch = Math.max(5, Math.min(70, a.alt)) * DEG; applySkyCam(); } }
}
document.addEventListener('click', (e) => { if (e.target && e.target.id === 'dailyBtn') { window.heardBoot.withStart('Daily Ping', (m) => m.openPing()); } else if (e.target && e.target.id === 'birthdayBtn') { if (location.hash) history.replaceState(null, '', location.pathname + location.search); window.heardBoot.withStart('The birthday page', (m) => m.reopen(window.heardBoot)); } else if (e.target && e.target.dataset && e.target.dataset.share != null) shareTonight(+e.target.dataset.share, e.target.dataset.shareDate); });

// ---------- a message to a star: a keepsake card only. NOTHING is transmitted; the card says when a real message sent today would arrive ----------
function arrivalYears(i, sentAt) {
  const departure = dateToYear(new Date(sentAt)), d = S.d50[i];
  return { year: Math.floor(departure + d), lo: Math.floor(departure + S.d16[i]), hi: Math.ceil(departure + S.d84[i]) };
}
function msgBox(i, occId = null, dateText = '') {
  const OCC = dateText ? datedOccasions(dateText) : OCCASIONS, first = Math.max(0, OCC.findIndex((o) => o.id === occId));
  const { year } = arrivalYears(i, Date.now());
  const box = document.createElement('div'); box.id = 'msgBox';
  box.innerHTML = `<div class="card glass" role="dialog" aria-modal="true" aria-label="Message to a star"><h2>A message to ${escHtml(S.name[i])}</h2>
    <p>Write a few words and watch them travel to the star. Nothing is transmitted: at the end you can save a card (a picture) saying when a real radio message sent today would get there, <b>around ${year}</b>. You can also share a link that plays your message for someone else: the words travel inside the link itself, not to any server.</p>
    <div class="occ" role="group" aria-label="What is it for?">${OCC.map((o, k) => `<button type="button" data-o="${k}" aria-pressed="${k === first}">${o.label}</button>`).join('')}</div><div class="sug" id="msgSug"></div><input id="msgTo" maxlength="24" placeholder="For (a name, if you like)" aria-label="Who the message is for" autocomplete="off"><textarea maxlength="140" rows="3" placeholder="Hello from Earth…" aria-label="Your message"></textarea><div class="muted fine"><span id="msgN">0</span>/140</div>
    <div class="row"><button data-a="x">Cancel</button><button class="go" data-a="go">Send it on its way</button></div></div>`;
  document.body.appendChild(box); const ta = box.querySelector('textarea'); ta.focus();
  const count = () => { box.querySelector('#msgN').textContent = ta.value.length; }, sug = box.querySelector('#msgSug');
  const showOcc = (k) => { box.querySelectorAll('[data-o]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.o === k)); sug.innerHTML = OCC[k].lines.map((l, j) => `<button type="button" data-s="${k}:${j}">${escHtml(l)}</button>`).join(''); };
  showOcc(first); ta.addEventListener('input', count);
  box.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-o],[data-s]'); if (!b) return; if (b.dataset.o != null) showOcc(+b.dataset.o); else { const [k, j] = b.dataset.s.split(':').map(Number); ta.value = OCC[k].lines[j]; count(); ta.focus(); } });
  box.addEventListener('click', async (e) => { const a = e.target.dataset && e.target.dataset.a; if (a === 'x' || e.target === box) box.remove(); else if (a === 'go') { const text = ta.value.trim() || 'Hello from Earth.', to = box.querySelector('#msgTo').value.trim(); box.remove(); await startFlight(i, text, to, Date.now()); } });
}
function starOnScreen(i) { // where a star is on the screen now (even when it is off the edge), or null
  const p = new THREE.Vector3();
  if (view === 'sky') p.set(...sky.stars.geometry.attributes.position.array.slice(i * 3, i * 3 + 3)).project(sky.cam);
  else if (view === 'space') { const k = space.idx.indexOf(i); if (k < 0) return null; p.set(space.xyz[k * 3], space.xyz[k * 3 + 1], space.xyz[k * 3 + 2]).project(space.cam); }
  else return null;
  const flip = p.z > 1 ? -1 : 1; return { x: innerWidth / 2 + flip * p.x * innerWidth / 2, y: innerHeight / 2 - flip * p.y * innerHeight / 2 };
}
async function startFlight(i, text, to, sentAt, received = false) {
  const sound = createFlightSound(); // Open audio during the Send/Open gesture, before fonts finish loading.
  const { year, lo, hi } = arrivalYears(i, sentAt);
  const sentLabel = new Date(sentAt).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) + ' UTC';
  await cardFonts();
  const T = S.teff[i], rgb = T > 0 ? tempToRGB(T) : [1, 0.93, 0.8], pos = [], col = [], mag = []; // the real star field, so the trip passes the same stars the sky shows
  for (let k = 0; k < N; k++) if (S.vis[k]) { pos.push(...unitVec(S.ra[k], S.dec[k])); col.push(S.rgb[k * 3], S.rgb[k * 3 + 1], S.rgb[k * 3 + 2]); mag.push(S.mag[k]); }
  playFlight({ name: S.name[i], text, to, ly: S.d50[i], year, sentLabel, sound, rgb, field: { pos: new Float32Array(pos), col: new Float32Array(col), mag: new Float32Array(mag) }, aim: unitVec(S.ra[i], S.dec[i]), reduceMotion, received, onSave: () => msgCard(i, text, year, lo, hi, to, sentLabel), onLink: () => shareMessage(i, text, to, sentAt), onReply: () => { document.querySelector('#flight [data-a=close]')?.click(); msgBox(i); }, onClose: () => { if (received && decodeMessage(location.hash)) history.replaceState(null, '', location.pathname + location.search); } });
}
// Share a message as a link (share.js): the browser's own share sheet where there is one, otherwise the clipboard.
async function shareMessage(i, text, to, sentAt = Date.now()) {
  const url = shareUrl(publicBase(location.origin + location.pathname), { star: S.name[i], text, to, sentAt }), title = 'Who has heard us?', say = `A message to ${S.name[i]}${to ? ', for ' + to : ''}`;
  if (navigator.share) { try { await navigator.share({ title, text: say, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied. Whoever opens it sees your message travel to ' + S.name[i] + '.'); } catch (_) { window.prompt('Copy this link and send it:', url); }
}
// Opening such a link: a short welcome, then the same film.
function openShared() {
  const day = decodeDaily(location.hash);
  if (day) {
    if (starIndexByName.has(day.star)) showDaily(day); else toast('This catalogue does not contain the shared star.');
    return true;
  }
  const m = decodeMessage(location.hash); if (!m) return false;
  const i = S.name.indexOf(m.star); if (i < 0) { toast('That message is for a star this sky does not know.'); return true; }
  const d = S.d50[i], box = document.createElement('div'); box.id = 'msgBox';
  box.innerHTML = `<div class="card glass" role="dialog" aria-modal="true" aria-label="A message for you"><h2>${m.to ? 'For ' + escHtml(m.to) : 'A message for you'}</h2><p>Someone wrote to <b>${escHtml(S.name[i])}</b>, ${d.toFixed(d < 20 ? 1 : 0)} light-years away, and sent it to you as a link. Watch it travel.</p><div class="row"><button data-a="x">Not now</button><button class="go" data-a="go">Open it</button></div></div>`;
  document.body.appendChild(box); box.querySelector('.go').focus();
  box.addEventListener('click', async (e) => { const a = e.target.dataset && e.target.dataset.a; if (a === 'x' || e.target === box) box.remove(); else if (a === 'go') { box.remove(); await startFlight(i, m.text, m.to, m.sentAt ?? Date.now(), true); } });
  return true;
}
// A star on the keepsake card: a glowing ball with fine, bright granulation and a soft rim (the film's star, painted in 2D).
function drawStarDisc(g, cx, cy, R, rgb) {
  const c = (k, a = 1) => `rgba(${Math.round(255 * Math.min(1, rgb[0] * k))},${Math.round(255 * Math.min(1, rgb[1] * k))},${Math.round(255 * Math.min(1, rgb[2] * k))},${a})`;
  const halo = g.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.7); halo.addColorStop(0, c(1, 0.34)); halo.addColorStop(1, c(1, 0)); g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R * 1.7, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
  const body = g.createRadialGradient(cx - R * 0.15, cy - R * 0.2, R * 0.1, cx, cy, R); body.addColorStop(0, c(1.12)); body.addColorStop(0.7, c(0.95)); body.addColorStop(1, c(0.62)); g.fillStyle = body; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 2600; k++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * R, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, r = 5 + rnd() * 16; g.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.04 + rnd() * 0.05})` : c(0.7, 0.05 + rnd() * 0.05); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const rim = g.createRadialGradient(cx, cy, R * 0.82, cx, cy, R); rim.addColorStop(0, c(0.6, 0)); rim.addColorStop(1, c(0.5, 0.35)); g.fillStyle = rim; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  g.restore();
}
async function msgCard(i, text, year, lo, hi, to = '', sentLabel = '') {
  await cardFonts();
  const W = 1080, Hh = 1350, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d'); g.fillStyle = '#03050b'; g.fillRect(0, 0, W, Hh);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let k = 0; k < 420; k++) { g.fillStyle = `rgba(232,236,247,${0.25 + rnd() * 0.6})`; g.beginPath(); g.arc(rnd() * W, rnd() * Hh, rnd() * 1.6 + 0.3, 0, 7); g.fill(); }
  const serif = 'Fraunces, Georgia, serif', sans = 'Nunito, system-ui, sans-serif', cx = W / 2; g.textAlign = 'center';
  const wrap = (txt, y, maxW, lh) => { let line = ''; for (const w of txt.split(' ')) { if (g.measureText(line + w).width > maxW && line) { g.fillText(line.trim(), cx, y); y += lh; line = ''; } line += w + ' '; } g.fillText(line.trim(), cx, y); return y + lh; };
  g.fillStyle = '#8d97b5'; g.font = `500 28px ${sans}`; g.fillText(to ? `A MESSAGE FOR ${to.toUpperCase()}, TO` : 'A MESSAGE TO', cx, 105);
  g.fillStyle = '#e8ecf7'; g.font = `400 78px ${serif}`; g.fillText(S.name[i], cx, 195);
  g.fillStyle = '#8d97b5'; g.font = `400 30px ${sans}`; g.fillText(`${S.d50[i].toFixed(S.d50[i] < 100 ? 1 : 0)} light-years away`, cx, 247);
  // the star itself, with the words written on it as the film ends
  const T = S.teff[i], c0 = T > 0 ? tempToRGB(T) : [1, 0.93, 0.8], lum = (c0[0] + c0[1] + c0[2]) / 3, rgb = c0.map((v) => Math.max(0, Math.min(1, lum + (v - lum) * 2.1))), R = 285, sy = 600;
  drawStarDisc(g, cx, sy, R, rgb);
  const ink = '#1c0e04'; let fs = 62, lines = []; for (; fs >= 28; fs -= 2) { g.font = `italic 400 ${fs}px ${serif}`; lines = wrapLines((x) => g.measureText(x).width, text, R * 1.22); if (lines.length * fs * 1.28 <= R * 1.2) break; }
  g.font = `italic 400 ${fs}px ${serif}`; g.fillStyle = ink; const y0 = sy - ((lines.length - 1) * fs * 1.28) / 2 + fs * 0.3; lines.forEach((ln, k) => g.fillText(ln, cx, y0 + k * fs * 1.28));
  g.fillStyle = '#8d97b5'; g.font = `400 30px ${sans}`; g.fillText(sentLabel ? 'Sent ' + sentLabel + ' · would arrive around' : 'would arrive around', cx, 1012);
  g.fillStyle = '#7fd6ff'; g.font = `400 140px ${serif}`; g.fillText(String(year), cx, 1150);
  g.fillStyle = '#8d97b5'; g.font = `400 24px ${sans}`; if (hi > lo) g.fillText(`(between ${lo} and ${hi}, given the uncertainty in the distance)`, cx, 1200);
  g.fillText('A keepsake: nothing was sent. Reached, not necessarily heard.', cx, 1250);
  g.fillStyle = '#7fd6ff'; g.font = `600 32px ${sans}`; g.fillText('Who has heard us?  ' + new URL(publicBase(location.href)).host, cx, 1295);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png')), file = new File([blob], 'message-to-a-star.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Who has heard us?', text: `A message to ${S.name[i]} would arrive around ${year}.` }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
document.addEventListener('click', (e) => { if (e.target && e.target.id === 'msgOpen' && selected != null) msgBox(selected); });

// ---------- arriving: the view starts low on the horizon and lifts into the stars (not in test mode, not with reduced motion; any touch, or a turn to a star, takes over) ----------
setTimeout(() => {
  if (DRIVE || reduceMotion || skyFly || view !== 'sky' || /^#m=/.test(location.hash)) return;
  const to = pitch, from = 2 * DEG, T = 3600; let t0 = null, stop = false;
  const end = () => { stop = true; for (const ev of ['pointerdown', 'wheel', 'keydown']) removeEventListener(ev, end, true); };
  for (const ev of ['pointerdown', 'wheel', 'keydown']) addEventListener(ev, end, true);
  const step = (now) => { if (stop || skyFly || view !== 'sky') return end(); if (t0 === null) t0 = now; const k = Math.min(1, (now - t0) / T), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; pitch = from + (to - from) * e; applySkyCam(); if (k < 1) requestAnimationFrame(step); else end(); };
  pitch = from; applySkyCam(); requestAnimationFrame(step);
}, 0);

// ---------- an occasional shooting star across the sky view (never in test mode, never with reduced motion) ----------
setTimeout(() => { if (DRIVE || reduceMotion) return; // after the module has finished loading, when DRIVE exists
  const meteor = () => {
    setTimeout(meteor, 45000 + Math.random() * 60000);
    if (view !== 'sky' || document.hidden || document.getElementById('flight') || document.getElementById('msgBox')) return;
    const m = document.createElement('div'), a = (Math.random() * 40 + 15) * DEG, len = 140 + Math.random() * 120, x = innerWidth * (0.15 + Math.random() * 0.6), y = innerHeight * (0.08 + Math.random() * 0.3);
    m.className = 'meteor'; m.style.cssText = `left:${x}px;top:${y}px;width:${len}px;--dx:${Math.cos(a) * len * 2}px;--dy:${Math.sin(a) * len * 2}px;transform:rotate(${a}rad)`; document.body.appendChild(m); setTimeout(() => m.remove(), 1400);
  };
  setTimeout(meteor, 20000 + Math.random() * 30000);
}, 0);

// ---------- the race: the signal spreading from the Berlin Olympics broadcast to today ----------
const race = { on: false, list: [], k: 0, capAt: 0, hudUntil: 0, follow: false, speed: 7 };
space.controls.addEventListener('start', () => { race.follow = false; });
function followWave() {
  // Keep the shell in view as it grows. A manual drag or zoom hands back the camera.
  const radius = spaceYear - active.t;
  const range = Math.hypot(23, 4.6 * radius / Math.min(space.cam.aspect, 1));
  space.cam.position.setLength(range);
}
function raceBuild(ev) { // moments worth announcing, in time order: bright named stars as the signal passes them, and the later broadcasts going out
  const out = [], now = nowYear();
  for (let i = 0; i < N; i++) { if (!(S.mag[i] < 2.6) || /^(HIP|Gaia|Gl |GJ)/.test(S.name[i]) || !(S.d50[i] > 0)) continue; const t = ev.t + S.d84[i]; if (t <= now) out.push({ t, text: `Passed ${S.name[i]} · ${S.d50[i] < 10 ? S.d50[i].toFixed(1) : Math.round(S.d50[i])} light-years away` }); }
  if (ev.t + S.d84[nearestId] <= now) out.push({ t: ev.t + S.d84[nearestId], big: true, text: 'First star reached · ' + S.name[nearestId] });
  for (const e of events) if (e.kind === 'leak' && e.date && e.t > ev.t && e.t <= now) out.push({ t: e.t, text: `${e.label}: another broadcast goes out`, big: true });
  return out.sort((a, b) => a.t - b.t);
}
function raceHud() {
  const h = $('raceHud'), r = lastRefresh, nowT = performance.now(); if (!r) return;
  if (view !== 'space') { h.hidden = true; return; }
  if (!race.on && nowT > race.hudUntil) { h.hidden = true; race.hudUntil = 0; return; }
  h.hidden = false;
  while (race.on && race.k < race.list.length && race.list[race.k].t <= spaceYear) { const m = race.list[race.k++]; if (m.big || nowT - race.capAt > 700) { $('raceC').textContent = m.text; race.capAt = nowT; } }
  if (nowT - race.capAt > 2600 && race.on) $('raceC').textContent = '';
  $('raceY').textContent = r.year >= nowYear() - 0.05 ? 'Today' : Math.floor(r.year);
  $('raceS').innerHTML = `<b>${r.radius.toFixed(r.radius < 10 ? 1 : 0)}</b> ${r.radius.toFixed(r.radius < 10 ? 1 : 0) === '1' ? 'light-year' : 'light-years'} out · <b>${fmtNum(r.st.all)}</b> stars passed · <b>${fmtNum(r.st.planetSys)}</b> with planets${$('replyRing').checked ? ' · ' + fmtNum(r.st.replyStars) + ' within reply range' : ''}`;
}
function raceStop() { document.body.classList.remove('racing'); if (!race.on) return; race.on = false; race.hudUntil = performance.now() + 2500; $('raceBtn').textContent = '↻ Watch it spread again'; }
function raceDone() { patch('race'); document.body.classList.remove('racing'); race.on = false; race.hudUntil = performance.now() + 9000; $('raceC').textContent = `The wave has reached this far. Detecting a signal also depends on its strength and direction.`; $('raceBtn').textContent = '↻ Watch it spread again'; }
function startRace(ev) {
  if (race.on) { raceStop(); playing = false; $('play').textContent = 'Play'; return; }
  if (!ev) return;
  selected = null; placeMarker();
  $('info').classList.remove('on');
  if (active !== ev) select(ev);
  setView('space', () => {
    spaceYear = ev.t;
    $('year').value = spaceYear;
    race.list = raceBuild(ev);
    race.k = 0;
    race.on = playing = true;
    race.follow = !reduceMotion;
    race.speed = Math.max(.001, (nowYear() - ev.t) / 14);
    space.controls.target.set(0, 0, 0);
    if (race.follow) followWave();
    document.body.classList.add('racing');
    $('play').textContent = 'Pause';
    $('raceBtn').textContent = '■ Stop';
    $('raceC').textContent = ev.id === 'birthday' && ev.exact.getTime() >= FIRST_SIGNAL
      ? 'Your signal leaves Earth · ' + ev.exactLabel
      : 'August 1936 · The Berlin Olympics broadcast leaves Earth';
    race.capAt = performance.now();
    refresh(); raceHud();
  });
}
const berlin = () => events.find((e) => e.id === 'olympics1936');
$('raceBtn').addEventListener('click', () => startRace(active.id === 'birthday' ? active : berlin()));
addEventListener('heard-race', () => startRace(berlin()));

// ---------- Daily Ping replay: after a round, the 1936 signal crosses the player's guesses and stops at the star ----------
let replay = null;
const REPLAY_FOV = 20; // a long lens: the edge of the sphere on screen then agrees with the star's distance to within 2%
addEventListener('heard-ping', (e) => {
  const d = e.detail, i = S.name.findIndex((n, k) => n === d.name && Math.abs(S.d50[k] - d.d50) < 0.02 && S.d50[k] <= NEAR_LY);
  if (i < 0 || replay) return;
  d.started = true;
  const back = { active, view, welcome: document.body.classList.contains('welcome'), pos: space.cam.position.clone(), up: space.cam.up.clone(), fov: space.cam.fov };
  document.body.classList.remove('welcome');
  document.body.classList.add('replaying');
  replay = { back, d, p: -1 };
  select(berlin());
  setView('space', () => {
    const plan = replayPlan(d), star = new THREE.Vector3(...eqVec(S.ra[i], S.dec[i], S.d50[i])), right = star.clone().normalize();
    // Look square-on to the line from Earth to the star, with the star to the right: distances on screen are then true.
    const up = Math.abs(right.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    up.addScaledVector(right, -up.dot(right)).normalize();
    const rings = plan.rings.map((r) => {
      // A friend's rings are violet, dashed and labelled "Friend". The dash is a share of the circle, so it looks the same at any size.
      const ring = new THREE.LineLoop(replyRing.geometry, r.friend ? new THREE.LineDashedMaterial({ color: '#c9a7ff', dashSize: .07, gapSize: .05, transparent: true, depthTest: false }) : new THREE.LineBasicMaterial({ color: '#ffc18c', transparent: true, depthTest: false }));
      if (r.friend) { ring.computeLineDistances(); ring.renderOrder = 1; }
      ring.scale.setScalar(Math.max(r.ly, 0.001)); space.scene.add(ring);
      return { ...r, ring, label: Object.assign(document.createElement('div'), { className: r.friend ? 'pinglabel friend' : 'pinglabel', textContent: r.friend ? `Friend ${r.year}` : r.year }) };
    });
    const marker = makeMarker(); marker.geometry.attributes.position.array.set(star.toArray()); space.scene.add(marker);
    const bar = document.createElement('section');
    bar.id = 'pingReplay'; bar.className = 'glass'; bar.setAttribute('aria-label', 'Daily Ping replay');
    bar.innerHTML = '<p role="status"></p><div><button type="button" class="go">Back to result</button><button type="button" hidden>Play again</button></div>';
    const starLabel = Object.assign(document.createElement('div'), { className: 'pinglabel star', textContent: d.name });
    document.body.append(bar, starLabel, ...rings.map((r) => r.label));
    const [exit, again] = bar.querySelectorAll('button');
    const end = plan.first + plan.d50;
    Object.assign(replay, { plan, star, right, up, rings, marker, starLabel, again, status: bar.querySelector('p'), passes: raceBuild(active).filter((m) => m.t < end) });
    eclGroup.visible = false; space.controls.enabled = false;
    space.cam.fov = REPLAY_FOV; space.cam.updateProjectionMatrix();
    const start = () => { replay.p = reduceMotion ? 1 : 0; replay.landed = 0; replay.k = 0; replay.heldUntil = 0; again.hidden = true; replay.status.textContent = ''; $('raceHud').hidden = false; $('raceC').textContent = 'August 1936 · The Berlin Olympics broadcast leaves Earth'; rings.forEach((r) => { r.lit = false; }); };
    replay.key = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); endReplay(); } };
    addEventListener('keydown', replay.key, true);
    exit.onclick = endReplay;
    again.onclick = () => { start(); exit.focus(); };
    start(); replayStep(0); setTimeout(() => exit.focus()); // after the result dialog has closed and let go of the focus
  });
});
function replayStep(dt) {
  const r = replay, { plan } = r, now = performance.now();
  r.p = Math.min(1, r.p + Math.min(dt, .5) / SECONDS);
  const ly = travelled(r.p, plan.d50), e = ly / plan.d50, done = r.p >= 1;
  if (!r.landed) { spaceYear = plan.first + ly; refresh(); replyRing.visible = false; }
  // The picture widens as the signal travels, and turns slowly about the Earth-star line so the stars show their depth.
  const half = Math.tan(REPLAY_FOV * DEG / 2) * Math.min(.55, space.cam.aspect * .7), range = (8 + Math.max(0, plan.fit - 8) * e) / half;
  const up = r.up.clone().applyAxisAngle(r.right, .5 * (1 - e));
  space.cam.position.crossVectors(r.right, up).multiplyScalar(range); space.cam.up.copy(up); space.cam.lookAt(0, 0, 0);
  space.cam.updateMatrixWorld();
  const place = (el, v) => { v.project(space.cam); const on = Math.abs(v.x) < 1 && Math.abs(v.y) < 1; el.style.display = on ? '' : 'none'; if (on) el.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) translate(var(--shift))`; };
  r.rings.forEach((g) => {
    if (!g.lit && (done || ly >= g.ly)) { g.lit = true; if (!done) { $('raceC').textContent = ringText(g); r.heldUntil = now + 1400; } }
    g.ring.quaternion.copy(space.cam.quaternion); g.ring.material.opacity = g.lit ? .9 : .28;
    g.label.classList.toggle('lit', g.lit);
    const a = (g.friend ? [285, 325, 70][g.n - 1] : 70 + 55 * g.n) * DEG; // spread round the far side from the star, so near-equal guesses stay readable
    place(g.label, r.right.clone().multiplyScalar(Math.cos(a) * g.ly).addScaledVector(up, Math.sin(a) * g.ly));
  });
  place(r.starLabel, r.star.clone());
  while (r.k < r.passes.length && r.passes[r.k].t <= spaceYear) { const m = r.passes[r.k++]; if (now > r.heldUntil && !done) { $('raceC').textContent = m.text; r.heldUntil = now + 700; } }
  if (done && !r.landed) {
    r.landed = now;
    $('raceC').textContent = 'Arrival does not mean anyone heard it.';
    r.status.textContent = arrivalText(r.d.name, plan.d50, r.d.answer, lastRefresh.st.all);
    r.again.hidden = reduceMotion;
  }
  // One soft flash on the star as the signal arrives.
  const flash = r.landed && !reduceMotion ? Math.max(0, 1 - (now - r.landed) / 1200) : 0, a = r.marker.geometry.attributes;
  a.size.array[0] = (26 + 60 * flash) * DPR; a.size.needsUpdate = true;
  r.starLabel.classList.toggle('lit', !!r.landed);
  $('raceY').textContent = Math.floor(spaceYear);
  $('raceS').innerHTML = `<b>${ly.toFixed(ly < 10 ? 1 : 0)}</b> light-years out · <b>${fmtNum(lastRefresh.st.all)}</b> stars passed`;
}
function endReplay() {
  const r = replay; if (!r?.plan) return;
  replay = null;
  removeEventListener('keydown', r.key, true);
  r.rings.forEach((g) => { space.scene.remove(g.ring); g.ring.material.dispose(); g.label.remove(); });
  space.scene.remove(r.marker); r.marker.geometry.dispose(); r.marker.material.dispose();
  r.starLabel.remove(); $('pingReplay').remove();
  eclGroup.visible = true;
  space.cam.position.copy(r.back.pos); space.cam.up.copy(r.back.up); space.cam.fov = r.back.fov; space.cam.updateProjectionMatrix();
  space.controls.enabled = true;
  select(r.back.active); setView(r.back.view);
  document.body.classList.remove('replaying');
  document.body.classList.toggle('welcome', r.back.welcome);
  r.d.back();
}

// keep the canvas and the glow buffers matched to the window; a page loaded while hidden starts at size 0
let sizedW = 0, sizedH = 0;
function fitToWindow() {
  const w = innerWidth, h = innerHeight;
  if (!w || !h) return false;
  if (w === sizedW && h === sizedH) return true;
  sizedW = w; sizedH = h;
  renderer.setSize(w, h);
  if (!sky.composer) {
    // Wait for a real viewport, then use the atmosphere already calculated for this place and time.
    sky.composer = makeComposer(sky.scene, sky.cam, 0);
    space.composer = makeComposer(space.scene, space.cam, 0.22);
    syncSkyBloom();
  }
  sky.composer.setSize(w, h); space.composer.setSize(w, h);
  for (const c of [sky.cam, space.cam, solar.cam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  fitOrbits();
  return true;
}
addEventListener('resize', fitToWindow);

// ---------- labels ----------
const labelsEl = $('labels');
const skyLabelIdx = []; for (let i = 0; i < N; i++) if (S.vis[i] && S.mag[i] < 1.6 && !/^(HIP|Gaia|Gl |GJ)/.test(S.name[i])) skyLabelIdx.push(i);
skyLabelIdx.sort((a, b) => S.mag[a] - S.mag[b]); // brightest first, so they win label collisions
const spaceNamed = ['Proxima Centauri', 'Wolf 359', "Barnard's Star", 'TRAPPIST-1', "Teegarden's Star", "Van Maanen's Star", 'τ Ceti', 'ρ Coronae Borealis'];
const spaceLabelIdx = space.idx.filter((i) => (S.vis[i] && S.mag[i] < 1.8) || spaceNamed.includes(S.name[i]));
const spaceLabelK = new Map(space.idx.map((i, k) => [i, k]));
const ringLabels = [25, 50, 100].map((r) => ({ r, v: new THREE.Vector3(r, 0, 0).applyQuaternion(eclGroup.quaternion) }));
const pool = [];
function drawLabels() {
  let n = 0;
  const boxes = [], bright = view === 'sky' && sky.day > 0; // by day and in twilight each name has a backing, which needs room too
  labelsEl.classList.toggle('bright', bright);
  const put = (x, y, text, cls) => {
    // skip a label whose box would overlap one already placed (earlier calls have priority)
    const w = text.length * (cls === 'con' ? 7.2 : 6.3) + (view === 'space' ? 22 : bright ? 16 : 4), h = view === 'space' ? 30 : bright ? 19 : 14;
    const x0 = cls === 'con' ? x - w / 2 : x + 8, y0 = y - h / 2;
    for (const b of boxes) if (x0 < b[2] && x0 + w > b[0] && y0 < b[3] && y0 + h > b[1]) return;
    boxes.push([x0, y0, x0 + w, y0 + h]);
    let el = pool[n]; if (!el) { el = document.createElement('div'); labelsEl.appendChild(el); pool[n] = el; }
    el.className = 'lbl ' + (cls || ''); el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.display = ''; n++;
  };
  const onScreen = () => !(v3.z > 1 || Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1);
  const sx = () => (v3.x + 1) / 2 * innerWidth, sy = () => (1 - v3.y) / 2 * innerHeight;
  if (view === 'sky') {
    const pos = sky.stars.geometry.attributes.position.array, re = sky.stars.geometry.attributes.reached.array;
    for (const k of ['sun', 'moon']) { const b = bodies[k]; if (!b.mesh.visible) continue; v3.copy(b.mesh.position).project(sky.cam); if (onScreen()) put(sx(), sy() - 8 - b.rad * (innerHeight / 2 / Math.tan(sky.cam.fov * DEG / 2)), k === 'sun' ? 'Sun' : 'Moon', 'reached'); }
    for (const pl of sky.planets.shown) { v3.copy(pl.v).project(sky.cam); if (onScreen()) put(sx(), sy() - 9, pl.name, 'planet'); }
    for (const q of sky.comets.shown.slice(0, 8)) { v3.copy(q.v).project(sky.cam); if (onScreen()) put(sx(), sy() - 12, q.name.replace(/\s*\(.*\)/, ''), 'planet'); }
    for (const c of compass) { v3.copy(c.v).project(sky.cam); if (onScreen()) put(sx() - 4, sy() - 12, c.t, 'compass'); }
    for (const i of skyLabelIdx) {
      if (sky.alt[i] <= 0 || sky.hid[i]) continue;
      v3.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).project(sky.cam);
      if (onScreen()) put(sx() + (i === selected ? 10 : 0), sy(), S.name[i], re[i] ? 'reached' : ''); // clear of the ring round the chosen star
    }
    if (showLines) for (const c of sky.conNames) {
      v3.copy(c.v).applyMatrix4(celestial.matrix);
      if (v3.y < 0.02 * SKY_R) continue; // below the horizon
      v3.project(sky.cam); if (onScreen()) put(sx(), sy(), c.name, 'con');
    }
  } else if (view === 'solar') {
    v3.set(0, 0, 0).project(solar.cam); if (onScreen()) put(sx(), sy(), 'Sun', 'home');
    const beside = (text, gap, cls) => { const wide = text.length * 6.3; put(sx() + gap + 8 + wide > innerWidth ? sx() - gap - 16 - wide : sx() + gap, sy(), text, cls); }; // on the side where it fits
    for (const n of PLANET_NAMES) { // beside the globe, or under the one in focus
      v3.copy(solar.pos[n]).project(solar.cam); if (!onScreen()) continue;
      const r = solar.orrery ? solar.orrery.globes[n].px : 0, cls = n === 'Earth' ? 'reached' : '';
      if (solar.orrery?.focused === n) put(sx(), sy() + r + 14, n, cls); else beside(n, Math.max(0, r - 4), cls);
    }
    for (const r of solar.rings) { v3.copy(r.v).project(solar.cam); if (onScreen()) beside(`${r.h} light-hour${r.h > 1 ? 's' : ''}`, 0, 'ring'); }
  } else {
    v3.set(0, 0, 0).project(space.cam);
    if (onScreen()) put(sx(), sy(), 'Sun & Earth', 'home');
    if (!replay) for (const i of spaceLabelIdx) {
      const k = spaceLabelK.get(i);
      v3.set(space.xyz[k * 3], space.xyz[k * 3 + 1], space.xyz[k * 3 + 2]).project(space.cam);
      if (onScreen() && sy() > (race.on ? 175 : 72) && sy() < innerHeight - (race.on ? 125 : 185)) put(sx(), sy(), S.name[i], reachedState(i, active, spaceYear) ? 'reached' : '');
    }
    if (!race.on && !replay) for (const rl of ringLabels) { v3.copy(rl.v).project(space.cam); if (onScreen()) put(sx(), sy(), `${rl.r} light-years`, 'ring'); }
  }
  for (let k = n; k < pool.length; k++) pool[k].style.display = 'none';
}

// ---------- loop ----------
updateSkyPositions();
updateWhere();
select(active);
$('hint').remove();
const clock = new THREE.Clock();
let lastSkyUpdate = performance.now();
// debug: ?fps shows frames per second, the slowest recent frame, and what was drawn (for checking real devices)
const FPS = new URLSearchParams(location.search).has('fps'), fpsBox = FPS ? Object.assign(document.body.appendChild(document.createElement('div')), { style: 'position:fixed;left:8px;bottom:8px;z-index:20;font:11px monospace;color:#9fe;background:rgba(0,0,0,.55);padding:3px 6px;border-radius:6px;pointer-events:none' }) : null;
const GPU = (() => { try { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)).slice(0, 60); } catch { return 'gpu ?'; } })(); // a software renderer here explains very low fps
const fpsAcc = { n: 0, t0: performance.now(), last: performance.now(), worst: 0 };
if (FPS) renderer.info.autoReset = false; // count every pass of a frame, not just the last
function fpsTick() {
  const now = performance.now(); fpsAcc.calls = renderer.info.render.calls; fpsAcc.tris = renderer.info.render.triangles; renderer.info.reset(); fpsAcc.worst = Math.max(fpsAcc.worst, now - fpsAcc.last); fpsAcc.last = now; fpsAcc.n++;
  if (now - fpsAcc.t0 > 1000) { fpsBox.textContent = `${Math.round(fpsAcc.n * 1000 / (now - fpsAcc.t0))} fps, worst ${Math.round(fpsAcc.worst)} ms, ${fpsAcc.calls} calls, ${(fpsAcc.tris / 1e6).toFixed(2)} M tris (one frame), ratio ${renderer.getPixelRatio().toFixed(2)}, ${GPU}`; fpsAcc.n = 0; fpsAcc.t0 = now; fpsAcc.worst = 0; }
}
// adaptive pixel ratio: if frames run slow, draw fewer pixels (down to 0.7 of the screen's ratio, never below 0.75 device pixels per CSS pixel),
// then creep back up after a long calm spell. A 60 Hz screen caps the frame rate, so a fast frame says little: raises wait 12 s, and wait
// twice as long again after each raise that had to be undone. `?pr=1.5` fixes the ratio; ?drive (scripted checks) and hidden tabs never adapt.
const SHADOW_STEPS = parseInt(new URLSearchParams(location.search).get('shadowsteps')); if (SHADOW_STEPS > 0) sky.light.shadowSteps.value = Math.min(40, SHADOW_STEPS); // debug: compare costs
const PR_FIXED = parseFloat(new URLSearchParams(location.search).get('pr'));
const adapt = { pr: DPR, min: Math.max(0.75, DPR * 0.7), acc: 0, n: 0, last: performance.now(), calmSince: performance.now(), slow: 0, wait: 12000, raisedAt: 0 };
function setPR(pr) {
  adapt.pr = Math.max(0.5, Math.min(DPR, pr)); renderer.setPixelRatio(adapt.pr); renderer.setSize(innerWidth, innerHeight);
  sky.composer?.setPixelRatio(adapt.pr); space.composer?.setPixelRatio(adapt.pr);
  PXS.value = adapt.pr / DPR; starTiles.shared.uPx.value = Math.min(devicePixelRatio, 2);
}
if (PR_FIXED > 0) setPR(PR_FIXED);
function adaptTick() {
  const now = performance.now(), dt = now - adapt.last; adapt.last = now;
  if (DRIVE || document.hidden || dt > 250) { adapt.acc = 0; adapt.n = 0; adapt.calmSince = now; return; }
  adapt.acc += dt; adapt.n++;
  if (adapt.acc < 1000) return;
  const avg = adapt.acc / adapt.n; adapt.acc = 0; adapt.n = 0;
  if (avg > 22 && adapt.pr > adapt.min + 0.01) {                          // under about 45 fps: lower by 15%
    if (now - adapt.raisedAt < 4000) adapt.wait = Math.min(adapt.wait * 2, 192000);
    setPR(Math.max(adapt.min, adapt.pr * 0.85)); adapt.calmSince = now;
  } else if (avg > 22) {                                                  // already at the lowest pixel ratio and still slow: take the cheaper shadow march
    if (++adapt.slow >= 3 && sky.light.shadowSteps.value > 14) sky.light.shadowSteps.value = 14;
  } else if (avg < 19 && adapt.pr < DPR - 0.01 && now - adapt.calmSince > adapt.wait) {
    setPR(Math.min(DPR, adapt.pr * 1.1)); adapt.calmSince = now; adapt.raisedAt = now;
  }
}
function frame() {
  if (document.querySelector('#flight:not([data-sky]), #earthViewer[open]')) { clock.getDelta(); if (!DRIVE) requestAnimationFrame(frame); return; } // the message film covers the sky: do not draw it
  if (FPS) fpsTick();
  if (!(PR_FIXED > 0)) adaptTick();
  if (!fitToWindow()) {
    if (!DRIVE) requestAnimationFrame(frame);
    return;
  }
  const dt = clock.getDelta(), t = clock.elapsedTime;
  for (const m of [sky.stars.material, space.stars.material]) m.uniforms.uTime.value = t;
  sky.light.time.value = t; stepWalk(dt, shiftDown); gyroStep(dt); if (sky.cam.fov !== lastPlanetFov) { zoomReadout(); planetSizes(); if (sky.lastArgs) updateComets(sky.lastJd, ...sky.lastArgs); } updateGlobes();
  if (!dragging && view === 'sky' && (coast.vy || coast.vp)) {
    const dd = Math.min(dt, 0.05); yaw += coast.vy * dd; pitch += coast.vp * dd; applySkyCam(); if (selected != null) placeMarker();
    const f = Math.exp(-dd / 0.4); coast.vy *= f; coast.vp *= f; if (Math.hypot(coast.vy, coast.vp) < 0.004) coast.vy = coast.vp = 0;
  }
  if (view === 'space') {
    if (replay?.plan) replayStep(dt);
    else if (playing) {
      const end = race.on ? Math.min(+$('year').max, nowYear()) : +$('year').max;
      spaceYear = Math.min(end, spaceYear + Math.min(dt, .5) * (race.on ? race.speed : 12));
      if (race.on && race.follow) followWave();
      $('year').value = spaceYear;
      if (spaceYear >= end) { playing = false; $('play').textContent = 'Play'; if (race.on) raceDone(); }
      refresh(); if (race.on || race.hudUntil) raceHud();
    } else if (race.hudUntil) raceHud();
    if (!replay?.plan) space.controls.update();
    replyRing.quaternion.copy(space.cam.quaternion); spreadRipples(); sizeSpaceSun();
    if (NO_BLOOM) renderer.render(space.scene, space.cam); else space.composer.render();
  } else if (view === 'solar') {
    solar.controls.update();
    const off = solar.cam.view, k = reduceMotion ? 1 : 1 - Math.exp(-dt * 3.2); // on a small screen the picture glides to its place while the camera flies
    if (off?.enabled) solar.cam.setViewOffset(innerWidth, innerHeight, off.offsetX + (solar.shift[0] - off.offsetX) * k, off.offsetY + (solar.shift[1] - off.offsetY) * k, innerWidth, innerHeight);
    const nowP = performance.now(), txt = nowP - (solar.lastText || 0) > 250; if (txt) solar.lastText = nowP;
    updateSolar(txt);
    if (!solar.orrery.focused && nowP - globe.last > (solar.clock.rate === 1 && globe.viewRA != null ? 500 : 50)) {
      globe.last = nowP;
      drawGlobe(julianDate(new Date(solarNow())));
    }
    renderer.render(solar.scene, solar.cam);
  } else {
    if (performance.now() - lastSkyUpdate > 30000) { updateSkyPositions(); updateWhere(); placeMarker(); lastSkyUpdate = performance.now(); } // the sky turns
    const camDir = new THREE.Vector3(); sky.cam.getWorldDirection(camDir);
    starTiles.update(camDir, sky.cam.fov * DEG, sky.cam.aspect, celestial.matrix, Math.min(magLimitForFov(sky.cam.fov), sky.limMag + 0.5));
    sizeSun();
    if (NO_BLOOM) renderer.render(sky.scene, sky.cam); else sky.composer.render();
  }
  drawLabels();
  if (!DRIVE) requestAnimationFrame(frame);
}
// debug: ?drive renders on a timer, for automated checks in a background page where animation frames don't fire
const DRIVE = new URLSearchParams(location.search).has('drive');
if (DRIVE) { setInterval(frame, 120); window.__heard = { solarFocus, orrery, openShared, shareMessage, shareTonight, msgCard, dailyPick, whenToLook, dailyPool, showDaily, showBody, showPlanet, showYourDay, coast, setPR, adapt, PXS, bodies, renderer, frame, look: (y, p) => { yaw = y * DEG; pitch = p * DEG; applySkyCam(); }, showInfo, setSkyDate: (d) => { skyDate = d; skyLabel = d.toISOString().slice(0, 16); updateSkyPositions(); updateWhere(); }, S, starTiles, sky, pick, bodies, setSkyMoment, events, solar, setView, applyScope }; } // handles for automated checks
frame();
addEventListener('hashchange', openShared);
openShared(); // a link that carries a message to a star plays it here
