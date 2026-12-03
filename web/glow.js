// The Milky Way's diffuse light: the summed glow of the ~1.8 billion Gaia stars too faint to draw one by one.
// Rendered from a computed surface-brightness grid (data/glow.bin, see pipeline/build_glow.py) with
// cubic B-spline filtering, so it stays smooth at any zoom. No photograph involved.
import * as THREE from 'three';

const VERT = `varying vec3 vEq; varying float vAlt;
  void main(){ vEq = normalize(position); vec4 w = modelMatrix * vec4(position, 1.0); vAlt = w.y / length(w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `
  uniform sampler2D uGlow; uniform sampler2D uColours; uniform vec2 uSize; uniform float uMu0; uniform float uGain;
  varying vec3 vEq; varying float vAlt;
  const float PI = 3.141592653589793;
  // cubic B-spline sampling built from 4 bilinear taps (smooth, no visible cells)
  vec4 cubic(float v){ vec4 n = vec4(1.0,2.0,3.0,4.0) - v; vec4 s = n*n*n; float x = s.x; float y = s.y - 4.0*s.x;
    float z = s.z - 4.0*s.y + 6.0*s.x; float w = 6.0 - x - y - z; return vec4(x,y,z,w) * (1.0/6.0); }
  vec4 bspline(sampler2D tex, vec2 uv){
    vec2 px = uv * uSize - 0.5; vec2 f = fract(px); px -= f;
    vec4 xc = cubic(f.x), yc = cubic(f.y);
    vec4 c = px.xxyy + vec2(-0.5, 1.5).xyxy; vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
    vec4 off = (c + vec4(xc.yw, yc.yw) / s) / uSize.xxyy;
    vec4 a = texture2D(tex, off.xz), b = texture2D(tex, off.yz), cc = texture2D(tex, off.xw), d = texture2D(tex, off.yw);
    float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
    return mix(mix(d, cc, sx), mix(b, a, sx), sy);
  }
  void main(){
    vec3 e = normalize(vEq);
    vec2 uv = vec2(fract(atan(e.y, e.x) / (2.0*PI)), (asin(clamp(e.z,-1.0,1.0)) + 0.5*PI) / PI);
    vec4 g = bspline(uGlow, uv);
    float mu = 26.0 - g.r * 255.0 / 25.0;                  // G mag per square arcsecond
    float I = pow(10.0, -0.4 * (mu - uMu0));               // relative surface brightness
    float q = pow(I, 0.6); float v = q / (1.0 + q);         // compressive tone mapping: the bright core keeps its gradients instead of clipping to white
    vec3 col = texture2D(uColours, vec2(g.g, 0.5)).rgb;     // colour of the summed starlight
    float horizon = smoothstep(-0.01, 0.18, vAlt);         // atmosphere dims it near the horizon
    gl_FragColor = vec4(col * v * uGain * horizon, 1.0);
  }`;

export async function makeGlow(group, radius, coloursForBprp, manifest) {
  if (!manifest.glow) return null; // not in this build: don't request it
  const res = await fetch(`data/glow.bin?v=${manifest.build}`);
  if (!res.ok) return null;
  const buf = new Uint8Array(await res.arrayBuffer());
  const W = 1440, H = 720;
  const tex = new THREE.DataTexture(buf, W, H, THREE.RGFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.needsUpdate = true;
  // colour lookup indexed by the glow's BP-RP code (byte/60 - 0.5)
  const lut = new Uint8Array(256 * 4);
  for (let k = 0; k < 256; k++) { const rgb = coloursForBprp(k === 255 ? 1.0 : k / 60 - 0.5); lut.set([rgb[0] * 255, rgb[1] * 255, rgb[2] * 255, 255], k * 4); }
  const lutTex = new THREE.DataTexture(lut, 256, 1); lutTex.needsUpdate = true; lutTex.magFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uGlow: { value: tex }, uColours: { value: lutTex }, uSize: { value: new THREE.Vector2(W, H) }, uMu0: { value: 20.0 }, uGain: { value: 0.55 } },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 160, 80), mat);
  mesh.renderOrder = -1;
  group.add(mesh);
  return mesh;
}
