// The Sun as a living ball of gas, used by all three views: a turning surface of boiling granules and sunspots, darker towards the limb,
// inside a corona with slow streamers and flames that rise and fall along the edge. Radius 1; scale it to size.
import * as THREE from 'three';

const NOISE = `
float h(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return vn(p) * 0.55 + vn(p * 2.13) * 0.3 + vn(p * 4.41) * 0.15; }
`;
// colours are chosen as they should look on screen, then handed to three.js as linear so every render path shows the same Sun
const OUT = 'gl_FragColor = vec4(pow(max(c, 0.0), vec3(2.2)), a);\n#include <colorspace_fragment>\n';

const discVert = 'varying vec3 vO, vN, vP; void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const discFrag = `uniform float uTime, uBlaze; uniform vec3 uTint; varying vec3 vO, vN, vP; ${NOISE}
void main(){
  float mu = max(dot(normalize(vN), normalize(cameraPosition - vP)), 0.0);
  float s = sin(uTime * 0.14), k = cos(uTime * 0.14); vec3 o = vec3(k * vO.x + s * vO.z, vO.y, k * vO.z - s * vO.x);
  vec3 warp = vec3(fbm(o * 3.0 + uTime * 0.11), fbm(o * 3.0 - uTime * 0.09), fbm(o * 3.0 + 7.0 + uTime * 0.07)) - 0.5;
  float cells = fbm(o * 5.0 + warp * 2.6), grain = fbm(o * 19.0 + warp * 3.0 + vec3(0.0, uTime * 0.45, 0.0));
  float heat = smoothstep(0.28, 0.74, cells * 0.62 + grain * 0.38);
  vec3 c = mix(vec3(0.86, 0.25, 0.02), vec3(1.0, 0.62, 0.07), smoothstep(0.0, 0.55, heat));
  c = mix(c, vec3(1.0, 0.93, 0.55), smoothstep(0.55, 1.0, heat));
  float spot = smoothstep(0.69, 0.80, fbm(o * 2.6 + 11.0)) * (1.0 - smoothstep(0.35, 0.65, abs(o.y)));
  c = mix(c, vec3(0.36, 0.09, 0.01), spot * 0.9);
  c *= 0.62 + 0.48 * pow(mu, 0.55);
  c += vec3(1.0, 0.42, 0.04) * pow(1.0 - mu, 3.0) * 0.75;
  c = mix(c, vec3(1.0, 0.97, 0.86) * (0.93 + 0.07 * mu), uBlaze);
  c *= uTint; float a = 1.0;
  ${OUT}}`;

const coronaVert = 'varying vec2 vXY; void main(){ vXY = position.xy; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * mv; }';
const coronaFrag = `uniform float uTime, uGlow; uniform vec3 uTint; varying vec2 vXY; ${NOISE}
void main(){
  float r = length(vXY); if (r < 0.97 || r > 4.0) discard;
  vec2 d = vXY / r; float out1 = r - 1.0;
  float rays = fbm(vec3(d * 4.0, uTime * 0.09 - out1 * 0.5));
  float flame = fbm(vec3(d * 8.0, out1 * 5.0 - uTime * 0.55));
  float rim = exp(-out1 * 9.0), halo = exp(-out1 * 1.9) * (0.25 + 1.1 * rays * rays);
  float tongue = smoothstep(0.48, 0.75, flame) * exp(-out1 * 5.5);
  vec3 c = vec3(1.0, 0.80, 0.36) * rim * 0.85 + vec3(1.0, 0.50, 0.10) * halo * 0.55 + vec3(1.0, 0.36, 0.05) * tongue * 1.2;
  c *= uTint * uGlow * (1.0 - smoothstep(2.6, 4.0, r));
  float a = 1.0;
  ${OUT}}`;

export function makeSun() {
  const uniforms = { uTime: { value: 0 }, uBlaze: { value: 0 }, uGlow: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) } };
  const disc = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({ uniforms, vertexShader: discVert, fragmentShader: discFrag }));
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShaderMaterial({ uniforms, vertexShader: coronaVert, fragmentShader: coronaFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  corona.frustumCulled = false; disc.add(corona); disc.userData = uniforms;
  return disc;
}
