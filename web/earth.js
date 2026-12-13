// Earth-fixed coordinates. SphereGeometry puts Greenwich on +X and 90° E on -Z.
import * as THREE from 'three';
import { subSolarPoint } from './solar.js';

const D = Math.PI / 180;
export function vectorAt(lat, lon, out = new THREE.Vector3()) {
  const r = Math.cos(lat * D);
  return out.set(r * Math.cos(lon * D), Math.sin(lat * D), -r * Math.sin(lon * D));
}

const vertexShader = `
  varying vec2 surfaceUV;
  varying vec3 worldNormal, eye;
  void main(){
    surfaceUV = uv;
    vec4 p = modelMatrix * vec4(position, 1.);
    worldNormal = normalize(mat3(modelMatrix) * normal);
    eye = cameraPosition - p.xyz;
    gl_Position = projectionMatrix * viewMatrix * p;
  }`;

const ground = `
  varying vec2 surfaceUV;
  varying vec3 worldNormal, eye;
  uniform vec3 uSun;
  uniform sampler2D uMap, nightMap, cloudMap;
  uniform float lights, clouds, uHas, daylight;
  void main() {
    vec3 N = normalize(worldNormal), V = normalize(eye), L = normalize(uSun);
    float mu = max(0., dot(N, V)), cosSun = dot(N, L);
    float day = smoothstep(-.09,.12,cosSun);
    vec3 ocean = vec3(.033,.14,.265);
    vec3 base = mix(ocean, texture2D(uMap, surfaceUV).rgb, uHas);
    // Estimate water from Blue Marble's blue channel for the broad sun glitter.
    float water = smoothstep(.03,.13,base.b-base.r) * smoothstep(.01,.09,base.b-base.g);
    base = mix(base, base * vec3(.57,.78,.96), water);
    float diffuse = sqrt(max(0.,cosSun));
    float shadow = texture2D(cloudMap,surfaceUV + vec2(.00065,.00018)).r;
    vec3 rgb = base * (.085 + .25*day + .88*diffuse) * (1.-.29*clouds*shadow);
    vec3 H = normalize(L + V);
    float shine = pow(max(0.,dot(N,H)),85.) * water * day;
    rgb += vec3(.61,.72,.76) * shine * (.18 + .6*pow(1.-mu,2.));
    vec3 night = texture2D(nightMap, surfaceUV).rgb;
    // Preserve the actual spatial distribution of night lights, suppress the base map.
    float cities = pow(max(0.,night.r-.11),1.25);
    rgb += lights * (1.-smoothstep(-.22,.03,cosSun)) * cities * vec3(1.55,1.07,.55);
    rgb += vec3(.015,.037,.09) * (1.-day);
    // The slanted optical path grows longer near the limb.
    float haze = pow(1.-mu,3.4);
    float twilight = smoothstep(-.25,.17,cosSun);
    rgb = mix(rgb,vec3(.25,.56,1.),haze*(.07+.63*twilight));
    rgb += vec3(.32,.72,1.) * pow(1.-mu,10.) * (.1+.75*twilight);
    gl_FragColor = vec4(mix(rgb, base, daylight),1.);
  }`;

const clouds = `
  varying vec2 surfaceUV;
  varying vec3 worldNormal, eye;
  uniform vec3 uSun;
  uniform float clouds, daylight;
  uniform sampler2D cloudMap;
  void main() {
    vec3 N=normalize(worldNormal);
    float d=dot(N,normalize(uSun)), cover=texture2D(cloudMap,surfaceUV).r;
    float c=pow(smoothstep(.035,.95,cover),1.25);
    float twilight=smoothstep(-.08,.15,d);
    vec3 light=mix(vec3(.12,.18,.31),vec3(.97,.985,1.),.36*twilight+.64*sqrt(max(0.,d)));
    light += vec3(.24,.075,.015)*exp(-abs(d)*17.);
    gl_FragColor=vec4(light,(1.-daylight)*clouds*c*(.23+.74*twilight));
  }`;

const air = `
  varying vec3 worldNormal, eye;
  uniform float daylight;
  uniform vec3 uSun;
  void main() {
    vec3 N=normalize(worldNormal);
    float mu=abs(dot(N,normalize(eye)));
    float dawn=dot(N,uSun);
    float light=smoothstep(-.32,.22,dawn);
    float falloff=pow(clamp(mu/.285,0.,1.),4.2);
    vec3 tint=mix(vec3(.075,.33,.93),vec3(.34,.82,1.),falloff);
    gl_FragColor=vec4(tint,(1.-daylight)*falloff*(.08+.63*light));
  }`;

// Shared by the close-up Earth viewer and Planets. The cloud layer is a composite, not live weather.
export function makeEarth(detail = true) {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, detail ? 192 : 80, detail ? 128 : 48);
  const loader = new THREE.TextureLoader();
  const uniforms = {
    uSun: { value: new THREE.Vector3(1,0,0) }, uHas: { value: 0 },
    uMap: { value: null }, nightMap: { value: null }, cloudMap: { value: null },
    lights: { value: 1 }, clouds: { value: 1 }, daylight: { value: 0 },
  };
  const layer = (fragmentShader, scale, extra = {}) => {
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, ...extra }));
    mesh.scale.setScalar(scale);
    group.add(mesh);
    return mesh;
  };
  const surface = layer(ground, 1);
  const cloud = layer(clouds, 1.0016, { transparent: true, depthWrite: false });
  const haze = layer(air, 1.042, { transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending });
  const maps = [];
  const load = (key, file) => {
    let done;
    const ready = new Promise((resolve) => { done = resolve; });
    const map = loader.load('assets/earth-' + file + '.webp', () => {
      if (key === 'uMap') uniforms.uHas.value = 1;
      done(true);
    }, undefined, () => done(false));
    map.wrapS = THREE.RepeatWrapping;
    map.anisotropy = 4;
    uniforms[key].value = map;
    maps.push(map);
    return ready;
  };
  const ready = Promise.all([load('uMap','day'), load('nightMap','night'), load('cloudMap','clouds')]);
  return {
    group, surface, uniforms, ready,
    setDaylight(amount) {
      uniforms.daylight.value = amount;
      cloud.visible = haze.visible = amount < 1;
    },
    illuminate(jd) {
      const sun = subSolarPoint(jd);
      vectorAt(sun.latDeg, sun.lonDeg, uniforms.uSun.value);
      return sun;
    },
    dispose() {
      maps.forEach((map) => map.dispose());
      group.children.forEach((mesh) => mesh.material.dispose());
      geo.dispose();
    },
  };
}
