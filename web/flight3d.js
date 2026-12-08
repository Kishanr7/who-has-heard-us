// The message film, drawn in 3D: a paper envelope (with a flap, a wax seal, a letter and an address) is made beside the Earth, leaves it, and flies
// the whole way to the star through the real star field (the catalogue's stars, turned so the star we are heading for is dead ahead). The star grows
// until it fills the view, the envelope opens, the letter flies into it, and the words are written on its surface.
// Timing and arithmetic live in flight.js (unit-tested); this file only draws. Nothing is transmitted.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TIMES, clamp01, ease, lyToGo, fmtLy, printSeconds, schedule, phaseAt, wrapLines, moveProgress, stillToGo, warpAt, dustPhase } from './flight.js';

const serif = 'Fraunces, Georgia, serif', sans = 'Nunito, system-ui, sans-serif';
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); }, D2R = Math.PI / 180, lerp = (a, b, k) => a + (b - a) * k, seg = (t, a, b) => clamp01((t - a) / (b - a));
const DW = 2000, R_STAR = 12, R_STOP = 44, SHELL = 4000, EW = 1.6, EH = 1.0; // world: the star is DW units ahead; we stop R_STOP from its centre; the envelope is EW x EH

const NOISE = `float h31(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5, s=0.; for(int k=0;k<5;k++){ s+=a*vn(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }`;

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function paper(g, w, h, base = '#efe4cb') { // paper: a flat colour with fibres and fine grain
  g.fillStyle = base; g.fillRect(0, 0, w, h); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < w * h / 90; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,250,235' : '120,95,60'},${0.02 + r() * 0.05})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < w * h / 2500; i++) { g.strokeStyle = `rgba(120,95,60,${0.03 + r() * 0.05})`; g.lineWidth = 0.6; const x = r() * w, y = r() * h, a = r() * 6.3, l = 6 + r() * 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
}
const star5 = (g, x, y, R, r = R * 0.42) => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r : R; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };

function addressTexture(name, ly, to) { // the front of the envelope: an air-mail border, a stamp, "From Earth", and who it is for
  return canvasTex(1024, 640, (g, w, h) => {
    paper(g, w, h, '#f1e7cf');
    const bw = 22; g.save(); g.beginPath(); g.rect(0, 0, w, h); g.rect(bw, bw, w - 2 * bw, h - 2 * bw); g.clip('evenodd'); // red and blue slanted stripes round the edge
    for (let x = -h; x < w + h; x += 46) { g.fillStyle = (x / 46 | 0) % 2 ? '#b8453a' : '#3f5d9b'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 30, 0); g.lineTo(x + 30 - h, h); g.lineTo(x - h, h); g.fill(); g.beginPath(); g.moveTo(x, h); g.lineTo(x + 30, h); g.lineTo(x + 30 + h, 0); g.lineTo(x + h, 0); }
    g.fillStyle = 'rgba(241,231,207,.9)'; g.fillRect(0, 0, w, h); g.restore();
    g.save(); g.beginPath(); g.rect(0, 0, w, h); g.rect(bw, bw, w - 2 * bw, h - 2 * bw); g.clip('evenodd'); for (let x = -h; x < w + h; x += 46) { g.fillStyle = (x / 46 | 0) % 2 ? '#b8453a' : '#3f5d9b'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 22, 0); g.lineTo(x + 22 - h, h); g.lineTo(x - h, h); g.fill(); } g.restore();
    g.fillStyle = '#4a3b2a'; g.textAlign = 'left'; g.font = `500 22px ${sans}`; g.fillText('FROM', 70, 100); g.font = `italic 400 54px ${serif}`; g.fillText('Earth', 70, 158); g.font = `400 20px ${sans}`; g.fillStyle = '#7a6a54'; g.fillText('third planet from the Sun', 70, 192);
    const sx = w - 250, sy = 72; g.fillStyle = '#e9c46a'; g.fillRect(sx, sy, 150, 180); g.strokeStyle = '#f1e7cf'; g.setLineDash([6, 8]); g.lineWidth = 8; g.strokeRect(sx, sy, 150, 180); g.setLineDash([]); // a postage stamp with a star on it
    g.fillStyle = '#1d2a55'; g.fillRect(sx + 14, sy + 14, 122, 152); g.fillStyle = '#ffe9a8'; star5(g, sx + 75, sy + 84, 42); g.fill(); g.font = `500 18px ${sans}`; g.textAlign = 'center'; g.fillText('STAR MAIL', sx + 75, sy + 150);
    g.strokeStyle = 'rgba(60,50,40,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(sx - 30, sy + 80, 54, 0, 7); g.stroke(); for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(sx - 110, sy + 50 + k * 18); g.lineTo(sx - 70 + 90, sy + 50 + k * 18); g.stroke(); }
    g.textAlign = 'center'; g.fillStyle = '#7a6a54'; g.font = `500 24px ${sans}`; g.fillText(to ? `FOR ${to.toUpperCase()}, ON` : 'TO', w / 2, 330); g.fillStyle = '#2e2418';
    let fs = 96; g.font = `italic 400 ${fs}px ${serif}`; while (g.measureText(name).width > w - 220 && fs > 40) { fs -= 4; g.font = `italic 400 ${fs}px ${serif}`; } g.fillText(name, w / 2, 330 + fs * 0.95);
    g.fillStyle = '#7a6a54'; g.font = `400 28px ${sans}`; g.fillText(`${fmtLy(ly)} light-years, by the long way round`, w / 2, 330 + fs * 0.95 + 56);
  });
}
function pocketTexture() { // the front of the pocket on the other side: the creases of the folded flaps
  return canvasTex(1024, 640, (g, w, h) => {
    paper(g, w, h, '#eadfc3'); const ax = w / 2, ay = h * 0.48;
    const tri = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); };
    tri([[0, 0], [ax, ay], [0, h]], 'rgba(120,95,60,.10)'); tri([[w, 0], [ax, ay], [w, h]], 'rgba(120,95,60,.14)'); tri([[0, h], [ax, ay], [w, h]], 'rgba(255,250,235,.12)');
    g.strokeStyle = 'rgba(90,70,40,.42)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(ax, ay); g.lineTo(w, 0); g.moveTo(0, h); g.lineTo(ax, ay); g.lineTo(w, h); g.stroke();
  });
}
function linerTexture() { return canvasTex(512, 320, (g, w, h) => { g.fillStyle = '#22305f'; g.fillRect(0, 0, w, h); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,233,168,${0.25 + r() * 0.5})`; star5(g, r() * w, r() * h, 2 + r() * 5); g.fill(); } }); } // the lining: a night sky
function flapTexture() { return canvasTex(1024, 400, (g, w, h) => { paper(g, w, h, '#efe4cb'); g.strokeStyle = 'rgba(90,70,40,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(w / 2, h); g.lineTo(w, 0); g.stroke(); }); }
function letterTexture(text, to) {
  return canvasTex(512, 330, (g, w, h) => {
    paper(g, w, h, '#fbf6e8'); g.fillStyle = '#3a2a1a'; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = 44, lines = [];
    for (; fs >= 14; fs -= 2) { g.font = `italic 400 ${fs}px ${serif}`; lines = wrapLines((x) => g.measureText(x).width, text, w - 90); if (lines.length * fs * 1.3 <= h - (to ? 110 : 70)) break; }
    const y0 = h / 2 - ((lines.length - 1) * fs * 1.3) / 2 + (to ? 10 : 0); lines.forEach((l, i) => g.fillText(l, w / 2, y0 + i * fs * 1.3));
    if (to) { g.font = `500 20px ${sans}`; g.fillStyle = '#7a6a54'; g.fillText(`for ${to}`, w / 2, 40); } g.textBaseline = 'alphabetic';
  });
}
function glowTexture() { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); }

function makeEnvelope(textures) {
  const grp = new THREE.Group(), mats = [], mat = (o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.FrontSide, ...o }); mats.push(m); return m; };
  const bump = canvasTex(256, 256, (g, w, h) => paper(g, w, h, '#808080'), true); bump.colorSpace = THREE.NoColorSpace;
  const addr = new THREE.Mesh(new THREE.PlaneGeometry(EW, EH), mat({ map: textures.addr, bumpMap: bump, bumpScale: 0.6 })); addr.rotation.y = Math.PI; addr.position.z = -0.007; grp.add(addr);
  const liner = new THREE.Mesh(new THREE.PlaneGeometry(EW, EH), mat({ map: textures.liner, emissiveMap: textures.liner, emissive: 0xffffff, emissiveIntensity: 0.5 })); liner.position.z = -0.0035; grp.add(liner);
  const letter = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.9), mat({ map: textures.letter, bumpMap: bump, bumpScale: 0.4, side: THREE.DoubleSide })); letter.position.set(0, 0, 0); grp.add(letter);
  const shape = new THREE.Shape(); shape.moveTo(-EW / 2, -EH / 2); shape.lineTo(EW / 2, -EH / 2); shape.lineTo(EW / 2, EH / 2); shape.lineTo(0, EH * 0.03); shape.lineTo(-EW / 2, EH / 2); shape.closePath(); // the pocket: a V is open at the top
  const pg = new THREE.ShapeGeometry(shape), pos = pg.attributes.position, uv = pg.attributes.uv; for (let k = 0; k < pos.count; k++) uv.setXY(k, (pos.getX(k) + EW / 2) / EW, (pos.getY(k) + EH / 2) / EH);
  const pocket = new THREE.Mesh(pg, mat({ map: textures.pocket, bumpMap: bump, bumpScale: 0.6 })); pocket.position.z = 0.004; grp.add(pocket);
  const pivot = new THREE.Group(); pivot.position.set(0, EH / 2, 0.007); grp.add(pivot); // the flap swings about the top edge
  const fg = new THREE.BufferGeometry(), fh = EH * 0.62; fg.setAttribute('position', new THREE.Float32BufferAttribute([-EW / 2, 0, 0, 0, -fh, 0, EW / 2, 0, 0], 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0.5, 0, 1, 1], 2)); fg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const flapOut = new THREE.Mesh(fg, mat({ map: textures.flap, bumpMap: bump, bumpScale: 0.6 })), flapIn = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: textures.liner, side: THREE.BackSide })); pivot.add(flapOut, flapIn);
  const sealM = mat({ color: 0xb23a2c, roughness: 0.35, metalness: 0.05 }), seal = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.022, 36), sealM); seal.rotation.x = Math.PI / 2; seal.position.set(0, -fh * 0.82, 0.012);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.01, 10, 36), sealM); ring.position.z = 0.012; seal.add(ring); pivot.add(seal); // (the seal turns with the flap)
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, (g) => { g.fillStyle = 'rgba(255,214,150,.9)'; star5(g, 32, 34, 26); g.fill(); }), transparent: true, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.y = 0.0125; seal.add(mark);
  mats.push(mark.material, flapIn.material);
  return { grp, pivot, letter, seal, mats, setFlap: (k) => { pivot.rotation.x = lerp(-1.06 * Math.PI, 0, k); }, setOpacity: (a) => mats.forEach((m) => { if (m === letter.material) return; m.transparent = a < 1; m.opacity = a; }) }; // (the letter fades on its own, as it flies to the star)
}

export function playFlight(o) {
  const { name, text, to = '', ly, year, field = null, onSave, onLink, onReply, onClose } = o, received = !!o.received, calm = !!o.reduceMotion;
  const rgb0 = o.rgb || [1, 0.86, 0.55], lum = rgb0.reduce((a, b) => a + b, 0) / 3, rgb = rgb0.map((c) => clamp01(lum + (c - lum) * 2.1)); // the catalogue's colours are pale tints; the star here is drawn closer
  const prevFocus = document.activeElement, speed = +o.speed || +window.__flightSpeed || 1, sched = schedule(text.length);
  const root = document.createElement('div'); root.id = 'flight'; root.dataset.phase = 'fold'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', `Your message travelling to ${name}`);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  root.innerHTML = `<button class="fl-skip" type="button">Skip</button><button class="fl-sound" type="button" aria-label="Flight sound" aria-pressed="false">Sound</button><div class="fl-live" aria-live="polite"></div><div class="fl-count" aria-hidden="true"><div class="fl-num">${fmtLy(ly)}</div><div class="fl-cap">light-years to go to ${esc(name)}</div></div>
    <div class="fl-end" hidden><p class="fl-line">${to ? `For <b>${esc(to)}</b>, on ` : 'On '}<b>${esc(name)}</b>, ${fmtLy(ly)} light-years away. A real message sent ${o.sentLabel ? 'on ' + esc(o.sentLabel) : 'today'} would get there around <b>${year}</b>.</p><p class="fl-fine">${received ? 'This message travelled inside a link, not by radio. Reached, not necessarily heard.' : 'A keepsake: nothing was sent into space. Reached, not necessarily heard.'}</p><div class="fl-btns">${received ? '<button type="button" class="go" data-a="reply">Send one of your own</button>' : '<button type="button" class="go" data-a="save">Save the card</button><button type="button" data-a="link">Share a link</button>'}<button type="button" data-a="close">Close</button></div></div>`;
  document.body.appendChild(root); document.body.classList.add('flighting'); // the page's own controls step aside while the film runs
  const live = root.querySelector('.fl-live'), end = root.querySelector('.fl-end'), skipBtn = root.querySelector('.fl-skip'), numEl = root.querySelector('.fl-num'), countEl = root.querySelector('.fl-count');
  const say = { fold: 'Your message is being folded into an envelope.', launch: `The envelope is leaving Earth for ${name}.`, travel: `Travelling to ${name}, ${fmtLy(ly)} light-years away, with the distance to go counting down.`, arrive: `Arriving at ${name}.`, print: `Your message is being written on the surface of ${name}.`, done: `Arrived at ${name}. Your message reads: ${text}` };
  let t = 0, last = performance.now(), raf = 0, closed = false, lastPhase = '', gl = null;

  const audioButton = root.querySelector('.fl-sound');
  function syncSound() {
    audioButton.hidden = !o.sound;
    audioButton.textContent = o.sound?.enabled ? 'Sound on' : 'Sound off';
    audioButton.setAttribute('aria-pressed', String(!!o.sound?.enabled));
  }
  audioButton.onclick = () => { o.sound?.toggle(); syncSound(); };
  syncSound();
  function setPhase(ph) { if (ph === lastPhase) return; lastPhase = ph; o.sound?.cue(ph); root.dataset.phase = ph; live.textContent = say[ph] || ''; if (ph === 'done') { end.hidden = false; skipBtn.hidden = true; end.querySelector('.go').focus(); } }
  function counter() { const p = clamp01((t - sched.travel) / TIMES.travel), now = lyToGo(ly, p); root.dataset.ly = fmtLy(now); numEl.textContent = fmtLy(now); countEl.style.opacity = String(clamp01((sched.arrive + 0.6 - t) / 0.6) * clamp01((t - sched.launch - 0.5) / 0.5)); }
  function finish() { setPhase('done'); counter(); end.hidden = false; skipBtn.hidden = true; }
  function close() { if (closed) return; closed = true; o.sound?.close(); cancelAnimationFrame(raf); removeEventListener('resize', size); removeEventListener('keydown', key, true); if (gl) gl.dispose(); root.remove(); document.body.classList.remove('flighting'); if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* the element is gone */ } } if (onClose) onClose(); }
  function key(e) { if (e.key !== 'Escape') return; e.stopPropagation(); e.preventDefault(); if (t < sched.done) skip(); else close(); }
  function skip() { if (t < sched.done) { t = sched.done; cancelAnimationFrame(raf); setPhase('done'); counter(); if (gl) gl.frame(); else finish(); raf = gl ? requestAnimationFrame(loop) : 0; } }
  root.addEventListener('click', (e) => { const a = e.target.dataset && e.target.dataset.a; if (a === 'close') close(); else if (a === 'save') { if (onSave) onSave(); } else if (a === 'link') { if (onLink) onLink(e.target); } else if (a === 'reply') { if (onReply) onReply(); } else if (e.target === skipBtn) skip(); });
  addEventListener('keydown', key, true);
  const size = () => { if (gl) gl.resize(); }; addEventListener('resize', size);

  try { gl = scene3d(); } catch (err) { gl = null; } // no WebGL: no film, just the arrival card
  const api = { skip, close, root, get t() { return t; }, seek(sec) { cancelAnimationFrame(raf); t = clamp01(sec / sched.done) * sched.done; setPhase(phaseAt(t, text.length)); counter(); if (gl) gl.frame(); } }; // seek: jump to a moment and hold there (used by the tests)
  root.__api = api; skipBtn.focus();
  function loop(now) { if (closed) return; const dt = Math.min(0.1, (now - last) / 1000) * speed; last = now; t = Math.min(sched.done, t + dt); setPhase(phaseAt(t, text.length)); counter(); gl.frame(); raf = requestAnimationFrame(loop); }
  if (!gl) { t = sched.done; finish(); countEl.style.display = 'none'; } else raf = requestAnimationFrame((n) => { last = n; loop(n); });
  return api;

  function scene3d() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.setClearColor(0x02030a, 1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
    const cv = renderer.domElement; root.insertBefore(cv, root.firstChild); const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(52, 1, 0.05, 9000);
    const tf = new THREE.Group(); scene.add(tf); // everything that travels with the envelope
    // lights: a warm sun from the upper left, and a cool fill, like the light on the Earth below
    const sun = new THREE.Vector3(-0.55, 0.4, 0.62).normalize(), key = new THREE.DirectionalLight(0xfff0d8, 1.9); key.position.copy(sun).multiplyScalar(50); scene.add(key);
    const fill = new THREE.HemisphereLight(0x5f7cc0, 0x15122a, 0.55); scene.add(fill);
    // the star field: the catalogue's stars, turned so the star we are going to is dead ahead, with north kept upwards as it is from Earth
    let pos, col, sz, n; if (field && field.pos && field.pos.length) { n = field.pos.length / 3; pos = new Float32Array(field.pos); col = field.col; sz = new Float32Array(n); for (let k = 0; k < n; k++) sz[k] = clamp01((7.4 - field.mag[k]) / 6.4) * 3.4 + 1.1; } else { n = 2500; pos = new Float32Array(n * 3); col = new Float32Array(n * 3).fill(0.85); sz = new Float32Array(n); let s = 4; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let k = 0; k < n; k++) { const z = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - z * z); pos.set([q * Math.cos(a), q * Math.sin(a), z], k * 3); sz[k] = 1.2 + r() * r() * 3; } }
    if (o.aim) { const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(...o.aim), new THREE.Vector3(0, 0, 1)), inv = m.clone().invert(), v = new THREE.Vector3(); for (let k = 0; k < n; k++) { v.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]).applyMatrix4(inv); pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; } }
    const shell = new THREE.Group(); scene.add(shell);
    const pts = new THREE.BufferGeometry(); const pp = new Float32Array(n * 3); for (let k = 0; k < n * 3; k++) pp[k] = pos[k] * SHELL; pts.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pts.setAttribute('col', new THREE.BufferAttribute(col instanceof Float32Array ? col : new Float32Array(col), 3)); pts.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    const uPR = { value: 1 };
    const starPts = new THREE.Points(pts, new THREE.ShaderMaterial({ uniforms: { uPR }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 col; attribute float size; uniform float uPR; varying vec3 vC; void main(){ vC=col; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=size*uPR; }', fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.05,d); gl_FragColor=vec4(vC*a*1.15,a); }' })); starPts.frustumCulled = false; shell.add(starPts);
    const sl = new THREE.BufferGeometry(), lp = new Float32Array(n * 6), lc = new Float32Array(n * 6), lt = new Float32Array(n * 2); for (let k = 0; k < n; k++) { for (let e = 0; e < 2; e++) { lp.set(pp.subarray(k * 3, k * 3 + 3), (k * 2 + e) * 3); lc.set([col[k * 3], col[k * 3 + 1], col[k * 3 + 2]], (k * 2 + e) * 3); lt[k * 2 + e] = e; } }
    sl.setAttribute('position', new THREE.BufferAttribute(lp, 3)); sl.setAttribute('col', new THREE.BufferAttribute(lc, 3)); sl.setAttribute('tail', new THREE.BufferAttribute(lt, 1));
    const uWarp = { value: 0 }, starLines = new THREE.LineSegments(sl, new THREE.ShaderMaterial({ uniforms: { uWarp }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec3 col; attribute float tail; uniform float uWarp; varying vec4 vC;
      void main(){ vec3 p=normalize(position), f=vec3(0.,0.,-1.); float c=dot(p,f), s=sqrt(max(0.,1.-c*c)); vec3 tg=normalize(c*p-f+vec3(1e-5)); vec3 q=normalize(p-tail*uWarp*s*tg); vC=vec4(col,(1.-tail)*clamp(uWarp*6.,0.,1.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(q*${SHELL}.,1.); }`, fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor=vec4(vC.rgb*vC.a*0.9, vC.a); }' })); starLines.frustumCulled = false; shell.add(starLines);
    // dust that streams past the envelope: it gives the sense of speed and of depth that the far stars cannot
    const ND = calm ? 220 : 650, DL = 70, dp = new Float32Array(ND * 6), dt2 = new Float32Array(ND * 2); { let s = 21; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let k = 0; k < ND; k++) { const a = r() * 6.2832, rad = 1.3 + Math.pow(r(), 0.7) * 16, z = r() * DL; for (let e = 0; e < 2; e++) { dp.set([Math.cos(a) * rad, Math.sin(a) * rad, z], (k * 2 + e) * 3); dt2[k * 2 + e] = e; } } }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('tail', new THREE.BufferAttribute(dt2, 1)); const uPh = { value: 0 }, uLen = { value: 0 };
    const dust = new THREE.LineSegments(dg, new THREE.ShaderMaterial({ uniforms: { uPh, uLen }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute float tail; uniform float uPh, uLen; varying float vA;
      void main(){ vec3 p=position; float z=mod(p.z+uPh,${DL}.); float fade=smoothstep(0.,6.,z)*smoothstep(${DL}.,${DL * 0.55},z); p.z=z-${DL}.+9.-tail*uLen; vA=fade*(1.-tail*0.9)*clamp(uLen*0.5,0.,1.)*0.55; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`, fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(vec3(.8,.88,1.)*vA, vA); }' })); dust.frustumCulled = false; tf.add(dust);
    // the Earth, off to one side, so that the envelope visibly leaves it behind
    const uT = { value: 0 }, uEA = { value: 0 }, earth = new THREE.Group(); scene.add(earth); // the Earth is a huge ground at first and shrinks to a ball as the envelope rises
    const eMat = new THREE.ShaderMaterial({ transparent: true, uniforms: { uSun: { value: sun }, uTime: uT, uA: uEA }, vertexShader: 'varying vec3 vObj, vW, vN; void main(){ vObj=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `${NOISE} uniform vec3 uSun; uniform float uTime, uA; varying vec3 vObj, vW, vN;
      void main(){ vec3 n=normalize(vN), o=normalize(vObj), V=normalize(cameraPosition-vW); float lat=abs(o.y);
        float land=smoothstep(.5,.535,fbm(o*2.3+3.)); vec3 ocean=mix(vec3(.012,.07,.2),vec3(.03,.2,.42),fbm(o*7.)); ocean=mix(ocean,vec3(.85,.93,1.),smoothstep(.86,.95,lat));
        vec3 lc=mix(vec3(.14,.32,.11),vec3(.5,.42,.25),smoothstep(.4,.7,fbm(o*5.+9.))); lc=mix(lc,vec3(.9),smoothstep(.8,.93,lat)); vec3 alb=mix(ocean,lc,land);
        float cl=smoothstep(.5,.8,fbm(o*3.6+vec3(uTime*.012,4.,1.))); alb=mix(alb,vec3(1.),cl*.9);
        float nd=dot(n,uSun), dif=smoothstep(-.08,.5,nd); vec3 Hh=normalize(uSun+V); float spec=pow(max(dot(n,Hh),0.),70.)*(1.-land)*(1.-cl)*.9;
        vec3 c=alb*dif*1.35+spec*vec3(1.,.95,.8)+alb*.02; float night=smoothstep(.1,-.2,nd); c+=vec3(1.,.72,.3)*night*land*(1.-cl)*smoothstep(.64,.7,fbm(o*16.))*.8;
        float tw=smoothstep(.25,-.05,nd)*smoothstep(-.35,0.,nd); c+=vec3(1.,.5,.25)*tw*.05; float fr=pow(1.-max(dot(n,V),0.),3.); c+=vec3(.25,.5,1.)*fr*(.12+.9*dif);
        gl_FragColor=vec4(c,uA); }` });
    const eBall = new THREE.Mesh(new THREE.SphereGeometry(10, 96, 64), eMat); eBall.rotation.z = 0.41; earth.add(eBall);
    const atm = new THREE.Mesh(new THREE.SphereGeometry(10.55, 64, 48), new THREE.ShaderMaterial({ uniforms: { uSun: { value: sun }, uA: uEA }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN, vW; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform vec3 uSun; uniform float uA; varying vec3 vN, vW; void main(){ vec3 V=normalize(cameraPosition-vW); float i=pow(clamp(.62-dot(-vN,V)*.62+0.0,0.,1.),2.6); float lit=clamp(dot(vN,uSun)*.8+.35,0.,1.); gl_FragColor=vec4(vec3(.3,.55,1.)*i*lit*1.6*uA,1.); }' })); earth.add(atm);
    // the star we are going to
    const sc = new THREE.Color(rgb[0], rgb[1], rgb[2]), starGroup = new THREE.Group(); starGroup.position.set(0, 0, -DW); scene.add(starGroup); const uCol = { value: new THREE.Vector3(rgb[0], rgb[1], rgb[2]) };
    const starMat = new THREE.ShaderMaterial({ uniforms: { uCol, uTime: uT }, vertexShader: 'varying vec3 vObj, vW, vN; void main(){ vObj=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `${NOISE} uniform vec3 uCol; uniform float uTime; varying vec3 vObj, vW, vN;
      void main(){ vec3 n=normalize(vN), V=normalize(cameraPosition-vW), o=normalize(vObj); float mu=max(dot(n,V),0.); vec3 q=o*3.2; float w=fbm(q+vec3(uTime*.04)); float g=fbm(q*2.4+w*1.6+vec3(0.,uTime*.06,0.)); float spots=smoothstep(.62,.7,fbm(o*2.1+7.));
        float limb=pow(mu,.6); vec3 tint=pow(uCol,vec3(1.35)); float white=min(uCol.r,min(uCol.g,uCol.b))/max(max(uCol.r,max(uCol.g,uCol.b)),.001); /* white-hot stars show fine bright granulation and no dark patches, so they do not look like a moon */ float fine=fbm(q*7.+w*2.5+vec3(0.,uTime*.12,0.)); float gr=mix(g,fine,.55*white+.15); tint=mix(tint,tint*vec3(.82,.93,1.12),white); vec3 c=mix(tint*mix(.7,.8,white),tint*mix(1.5,1.32,white),smoothstep(.3,.8,gr))*(.58+.7*limb); c*=1.-.4*spots*(1.-.9*white); c+=normalize(uCol+.05)*pow(1.-mu,2.5)*.34*(.4+.6*white); gl_FragColor=vec4(c*(.62+.1*white),1.); }` });
    const starBall = new THREE.Mesh(new THREE.SphereGeometry(R_STAR, 96, 64), starMat); starGroup.add(starBall);
    const gt = glowTexture(), glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: sc, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); glow.material.opacity = 0.62; glow.scale.setScalar(R_STAR * 6.5); starGroup.add(glow);
    const glow2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.38 })); glow2.scale.setScalar(R_STAR * 2.8); starGroup.add(glow2);
    // the words, written on the star: a patch of its surface, so the letters bend round it
    const CAP = 0.78, capCanvas = document.createElement('canvas'); capCanvas.width = capCanvas.height = 1024; const capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.SRGBColorSpace; capTex.anisotropy = 4;
    const capG = new THREE.PlaneGeometry(1, 1, 28, 28); { const p = capG.attributes.position, tn = Math.tan(CAP); for (let k = 0; k < p.count; k++) { const v = new THREE.Vector3(p.getX(k) * 2 * tn, p.getY(k) * 2 * tn, 1).normalize().multiplyScalar(R_STAR * 1.004); p.setXYZ(k, v.x, v.y, v.z); } capG.computeVertexNormals(); }
    const cap = new THREE.Mesh(capG, new THREE.MeshBasicMaterial({ map: capTex, transparent: true, depthWrite: false, toneMapped: false })); cap.visible = false; starGroup.add(cap);
    const faceW = 2 * R_STAR * Math.sin(CAP) * 0.9; let shownLast = -1; // the writing, in plain text, is also given to the screen reader through #fl-live
    function writeCap(frac) {
      const shown = Math.floor(text.length * frac); if (shown === shownLast) return; shownLast = shown; const g = capCanvas.getContext('2d'), S = 1024; g.clearRect(0, 0, S, S); if (shown <= 0) { capTex.needsUpdate = true; return; }
      let fs = 118, lines = []; for (; fs >= 36; fs -= 4) { g.font = `italic 400 ${fs}px ${serif}`; lines = wrapLines((x) => g.measureText(x).width, text, S * 0.66); if (lines.length * fs * 1.3 <= S * 0.46) break; }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 400 ${fs}px ${serif}`; let left = shown; const y0 = S / 2 - ((lines.length - 1) * fs * 1.3) / 2 - (to ? fs * 0.45 : 0);
      lines.forEach((ln, i) => { if (left <= 0) return; const part = ln.slice(0, left); left -= ln.length + 1; g.fillStyle = 'rgba(255,246,222,.18)'; g.fillText(part, S / 2 + 2, y0 + i * fs * 1.3 + 3); g.fillStyle = '#1c0e04'; g.fillText(part, S / 2, y0 + i * fs * 1.3); g.fillText(part, S / 2 + 1.1, y0 + i * fs * 1.3); g.fillText(part, S / 2, y0 + i * fs * 1.3 + 1.1); });
      if (to && shown >= text.length) { g.font = `500 ${Math.max(28, Math.round(fs * 0.5))}px ${sans}`; g.fillStyle = 'rgba(28,14,4,.9)'; g.fillText(`for ${to}`, S / 2, y0 + (lines.length - 1) * fs * 1.3 + fs * 1.15); }
      capTex.needsUpdate = true;
    }
    // the ground where you are: dark grass under the stars, which falls away as the envelope rises
    const uGF = { value: 1 }, ground = new THREE.Mesh(new THREE.CircleGeometry(140, 64), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uF: uGF, uTime: uT }, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `${NOISE} uniform float uF, uTime; varying vec3 vW;
      void main(){ float d=length(vW.xz-cameraPosition.xz); float g=fbm(vec3(vW.x*1.6,0.,vW.z*1.6))*.6+fbm(vec3(vW.x*9.,0.,vW.z*9.))*.4; vec3 c=mix(vec3(.012,.03,.028),vec3(.05,.1,.07),g); c+=vec3(.08,.14,.2)*smoothstep(25.,140.,d)*.5; float a=uF*(1.-smoothstep(60.,140.,d)); gl_FragColor=vec4(c,a); }` }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const NS = 70, sp0 = new Float32Array(NS * 3), spa = new Float32Array(NS * 3); { let s = 33; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let k = 0; k < NS; k++) { spa.set([(r() - 0.5) * EW * 0.9, (r() - 0.5) * EH * 0.9, 0], k * 3); const a = r() * 6.28, b = Math.acos(r() * 2 - 1), q = 1.2 + r() * 1.6; sp0.set([Math.sin(b) * Math.cos(a) * q, Math.cos(b) * q * 0.8, Math.sin(b) * Math.sin(a) * q], k * 3); } }
    const spG = new THREE.BufferGeometry(), spPos = new Float32Array(NS * 3); spG.setAttribute('position', new THREE.BufferAttribute(spPos, 3)); const sparks = new THREE.Points(spG, new THREE.PointsMaterial({ map: gt, size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2b0 })); sparks.frustumCulled = false; tf.add(sparks); // sparks of light gather into the envelope
    // the envelope
    const env = makeEnvelope({ addr: addressTexture(name, ly, to), pocket: pocketTexture(), liner: linerTexture(), flap: flapTexture(), letter: letterTexture(text, to) }); tf.add(env.grp);
    const trail = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: 0xffd9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); tf.add(trail);
    const qFlap = new THREE.Quaternion(), qAddr = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)), qTravel = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))).multiply(qAddr);
    const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), lookV = new THREE.Vector3();
    const composer = new EffectComposer(renderer), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), calm ? 0.2 : 0.3, 0.45, 1.0); composer.addPass(new RenderPass(scene, cam)); composer.addPass(bloom); composer.addPass(new OutputPass());
    function resize() { const W = innerWidth, H = innerHeight, pr = Math.min(devicePixelRatio || 1, W < 720 ? 1.5 : 1.75); renderer.setPixelRatio(pr); renderer.setSize(W, H); composer.setPixelRatio(pr); composer.setSize(W, H); cam.aspect = W / H; cam.fov = W / H < 0.8 ? 64 : 52; cam.updateProjectionMatrix(); uPR.value = pr; bloom.resolution.set(W / 2, H / 2); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; }
    resize(); const wall0 = performance.now();
    function frame() {
      const wall = (performance.now() - wall0) / 1000; uT.value = wall;
      const pm = moveProgress(t, sched), dEnv = R_STOP + (DW - R_STOP) * stillToGo(pm), zTf = -(DW - dEnv), warp = warpAt(t, sched) * (calm ? 0.35 : 1);
      tf.position.set(0, 0, zTf); uWarp.value = warp * 0.05; uLen.value = warp * 9; uPh.value = dustPhase(t, sched, 95);
      const born = ease(seg(t, 0, 0.8)), s = ease(seg(t, sched.launch - 0.15, sched.launch + TIMES.launch)); // born: the envelope forms where you stand; s: the ascent from the ground
      const fold = seg(t, 0.35, sched.launch - 0.05), kFlip = ease(seg(t, sched.launch, sched.launch + 0.9)), kLay = ease(seg(t, sched.launch + 0.45, sched.launch + 1.9)), kArr = ease(seg(t, sched.arrive - 0.15, sched.arrive + 0.65));
      // the envelope: made, turned to show its address, laid along the line of flight, then turned back and opened
      const closeK = ease(seg(fold, 0.35, 0.95)), openK = ease(seg(t, sched.arrive + 0.1, sched.arrive + 0.6)); // the flap closes while the envelope is made, and lifts again on arrival
      env.setFlap(t < sched.arrive + 0.1 ? closeK : 1 - openK);
      env.letter.position.set(0, lerp(1.05, 0, ease(seg(fold, 0, 0.5))), 0);
      env.seal.scale.setScalar(ease(seg(fold, 0.88, 1.0)) * (1 - ease(seg(t, sched.arrive + 0.1, sched.arrive + 0.3))) + 1e-4);
      const R = 10 * Math.pow(60, 1 - s), gap = 1.4 + 3.1 * Math.pow(s, 1.5);
      earth.scale.setScalar(R / 10); earth.position.set(-8 * s * s, -gap - R, -14 * s * s); uEA.value = smooth(0.18, 0.5, s); ground.position.y = -gap; uGF.value = 1 - smooth(0.12, 0.5, s); ground.visible = uGF.value > 0.01;
      for (let k = 0; k < NS; k++) { const c = ease(seg(t, 0.05, 0.95)), w = 1 - c; spPos[k * 3] = lerp(sp0[k * 3], spa[k * 3], c) + 0.03 * Math.sin(wall * 3 + k) * w; spPos[k * 3 + 1] = lerp(sp0[k * 3 + 1], spa[k * 3 + 1], c); spPos[k * 3 + 2] = lerp(sp0[k * 3 + 2], spa[k * 3 + 2], c); } spG.attributes.position.needsUpdate = true; sparks.material.opacity = (1 - seg(t, 0.95, 1.5)) * seg(t, 0, 0.2); sparks.visible = sparks.material.opacity > 0.01;
      const bob = calm ? 0 : Math.sin(wall * 1.3) * 0.02;
      tmpQ.copy(qFlap).slerp(qAddr, kFlip); tmpQ.slerp(qTravel, kLay); tmpQ.slerp(qFlap, kArr); env.grp.quaternion.copy(tmpQ);
      const tilt = (1 - kFlip) * (1 - kArr) * 0.18; env.grp.rotateY(tilt * Math.sin(Math.min(1, t) * 1.2)); env.grp.rotateX(-0.07 * (1 - kLay)); env.grp.position.set(0, bob * (1 - kLay), 0); env.grp.scale.setScalar(lerp(0.35, 1, born)); env.setOpacity(born < 1 ? Math.max(0.01, born) : 1);
      const out = ease(seg(t, sched.arrive + 0.55, sched.arrive + TIMES.arrive + 0.15)), fly = ease(seg(t, sched.print, sched.print + Math.min(1.0, printSeconds(text.length) * 0.55)));
      if (t >= sched.arrive + 0.55) { env.letter.position.set(0, lerp(0, 0.78, out), lerp(0, 0.1, out)); }
      if (fly > 0) { const dz = (dEnv - R_STAR - 1.4) * fly; env.letter.position.set(0, lerp(0.78, 0.35, fly), 0.1 - dz); env.letter.scale.setScalar(1 - 0.35 * fly); env.letter.material.opacity = 1 - clamp01((fly - 0.7) / 0.3); env.letter.material.transparent = true; env.letter.visible = env.letter.material.opacity > 0.02; } else { env.letter.visible = true; env.letter.scale.setScalar(1); env.letter.material.opacity = 1; env.letter.material.transparent = false; }
      // (the envelope is gone a little early, so no pale ghost of it hangs under the star)
      const fade = ease(seg(t, sched.print + 0.1, sched.print + 0.45)); env.grp.visible = fade < 0.85; if (fade > 0) { env.grp.position.y -= fade * 0.9; env.grp.position.z += fade * 1.5; env.setOpacity(1 - fade); }
      trail.material.opacity = (calm ? 0.12 : 0.28) * Math.min(1, warp * 1.6); trail.scale.setScalar(1.2 + warp * 1.0); trail.position.set(0, 0, 0.4);
      // the cameras: face-on while it is made, then swinging round behind it, then in close to the star as the envelope opens
      const kg = ease(seg(t, sched.launch - 0.1, sched.launch + 1.0)), kc = ease(seg(t, sched.launch + 0.5, sched.launch + 2.5)), ka = ease(seg(t, sched.arrive - 0.2, sched.arrive + 1.1)), kp = ease(seg(t, sched.print, sched.done));
      const front = tmpV.set(0.05 * Math.sin(t * 0.7), 0.22, 4.5), chase = new THREE.Vector3(0.95, 1.55, 5.6), close = new THREE.Vector3(0, 0.25, 5.2 - 1.8 * kp);
      const cp = new THREE.Vector3(0.1, -0.35, 4.9).lerp(front, kg).lerp(chase, kc).lerp(close, ka); const wide = cam.aspect < 0.8 ? 1.25 : 1; cp.multiplyScalar(wide);
      const lookAhead = lookV.set(0, 0.05 + 0.15 * (1 - kg), -2 * kc).multiplyScalar(1 - ka).add(new THREE.Vector3(0, 0, -6 * ka));
      const shake = calm ? 0 : warp * 0.012; cam.position.set(cp.x + shake * Math.sin(wall * 41), cp.y + shake * Math.sin(wall * 37), cp.z + zTf); cam.lookAt(lookAhead.x, lookAhead.y, lookAhead.z + zTf);
      cam.rotateZ(calm ? 0 : -0.06 * kc * (1 - ka) * Math.sin(wall * 0.6)); shell.position.copy(cam.position);
      // the star: a point at first, then a disc, then a sun filling the view
      starBall.rotation.y = wall * 0.02; const near = clamp01(dEnv / 300); glow.material.opacity = 0.25 + 0.65 * near; glow2.material.opacity = 0.05 + 0.5 * near; glow.scale.setScalar(R_STAR * (4.5 + 18 * clamp01(dEnv / 700)));
      earth.visible = zTf > -300; eBall.rotation.y = wall * 0.03;
      cap.visible = t >= sched.print + 0.2; writeCap(seg(t, sched.print + 0.2, sched.print + 0.2 + printSeconds(text.length) * 0.7)); // finishes before the film does, so the whole message is on the star at the end
      root.dataset.written = String(Math.max(0, shownLast)); // how many letters are on the star (read by the tests)
      composer.render();
    }
    return { frame, resize, dispose() { composer.dispose(); renderer.dispose(); scene.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) { const ms = Array.isArray(m.material) ? m.material : [m.material]; ms.forEach((x) => { if (x.map) x.map.dispose(); x.dispose(); }); } }); cv.remove(); } };
  }
}
