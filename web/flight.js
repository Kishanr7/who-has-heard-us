// A message to a star, as a short film: the note folds into an envelope, the envelope sets off along a line toward the star while a counter
// climbs in light-years, and on arrival the words are printed on the star's surface. Nothing is transmitted; the closing line says so.
// The timing and the arithmetic are exported and unit-tested (tests/flight.test.mjs); the drawing is checked by tests/uat.e2e.mjs.

export const TIMES = { fold: 1.9, launch: 0.8, travel: 6, arrive: 1.7, printMin: 1.2, printMax: 3.4 };
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2); // ease in and out, cubic
export const lyToGo = (ly, p) => ly * (1 - ease(clamp01(p))); // light-years still to go at progress p of the trip: the full distance at the start, 0 on arrival
export const fmtLy = (x) => (x < 100 ? x.toFixed(1) : Math.round(x).toLocaleString('en-US'));
export const printSeconds = (len) => Math.min(TIMES.printMax, Math.max(TIMES.printMin, len * 0.055));
export function schedule(len) { // start time of each phase, and the total
  const fold = 0, launch = fold + TIMES.fold, travel = launch + TIMES.launch, arrive = travel + TIMES.travel, print = arrive + TIMES.arrive, done = print + printSeconds(len);
  return { fold, launch, travel, arrive, print, done };
}
export function phaseAt(t, len) { const s = schedule(len); return t >= s.done ? 'done' : t >= s.print ? 'print' : t >= s.arrive ? 'arrive' : t >= s.travel ? 'travel' : t >= s.launch ? 'launch' : 'fold'; }
export function wrapLines(measure, text, maxW) { // measure(str) -> width; breaks at spaces, and inside a word only when the word alone is too wide
  const out = []; let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word;
    while (measure(w) > maxW && w.length > 1) { let k = w.length - 1; while (k > 1 && measure(w.slice(0, k)) > maxW) k--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); }
    if (line && measure(line + ' ' + w) > maxW) { out.push(line); line = w; } else line = line ? line + ' ' + w : w;
  }
  if (line) out.push(line); return out;
}
// Where the envelope flies to: the star's place on screen when it is far enough from the centre to show a journey, else a point in its direction.
export function aimPoint(w, h, star, exact = false) { // exact: the star is really on the screen (the sky is showing behind), so fly to the very spot
  const cx = w / 2, cy = h / 2, minD = 0.26 * Math.min(w, h), maxD = 0.42 * Math.min(w, h);
  let dx = 0, dy = -1, dist = maxD, on = false;
  if (star && isFinite(star.x) && isFinite(star.y)) {
    dx = star.x - cx; dy = star.y - cy; const d = Math.hypot(dx, dy);
    if (d > 1e-6) { dx /= d; dy /= d; } else { dx = 0; dy = -1; }
    on = star.x > 0 && star.x < w && star.y > 0 && star.y < h;
    dist = on ? Math.max(minD, Math.min(d, Math.min(w, h) * 0.46)) : maxD;
    if (exact && on) return { x: star.x, y: star.y, angle: Math.atan2(dy, dx), on };
  }
  return { x: cx + dx * dist, y: cy + dy * dist, angle: Math.atan2(dy, dx), on };
}
const mix = (a, b, t) => a + (b - a) * t;
const rgba = (c, a, k = 1) => `rgba(${Math.round(Math.min(1, c[0] * k) * 255)},${Math.round(Math.min(1, c[1] * k) * 255)},${Math.round(Math.min(1, c[2] * k) * 255)},${a})`;

function grain() { // a tile of soft light and dark blobs: the churning surface of the star
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) {
    const x = r() * 256, y = r() * 256, rad = 3 + r() * 9, light = r() > 0.45;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad); gr.addColorStop(0, light ? 'rgba(255,240,200,.14)' : 'rgba(120,40,0,.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2); }
  }
  return c;
}

export function playFlight(o) {
  const { name, text, to = '', ly, year, target = null, onSave, onClose } = o; let reduceMotion = !!o.reduceMotion; const onSky = !!o.onSky && !!target; // onSky: the real sky is showing behind, and the envelope flies to the star's true place in it
  const lum = (o.rgb || [1, 0.86, 0.55]).reduce((a, b) => a + b, 0) / 3, rgb = (o.rgb || [1, 0.86, 0.55]).map((c) => clamp01(lum + (c - lum) * 2.1)); // the catalogue's colours are pale tints; the star here is drawn closer
  const prevFocus = document.activeElement, speed = +o.speed || +window.__flightSpeed || 1;
  const root = document.createElement('div'); root.id = 'flight'; root.dataset.phase = 'fold'; if (onSky) { root.dataset.sky = '1'; root.style.background = 'transparent'; } root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', `Your message travelling to ${name}`);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  root.innerHTML = `<canvas></canvas><button class="fl-skip" type="button">Skip</button><div class="fl-live" aria-live="polite"></div>
    <div class="fl-end" hidden><p class="fl-line">${to ? `For <b>${esc(to)}</b>, on ` : 'On '}<b>${esc(name)}</b>, ${fmtLy(ly)} light-years away. A real message sent today would get there around <b>${year}</b>.</p><p class="fl-fine">A keepsake: nothing was sent. Reached, not necessarily heard.</p><div class="fl-btns">${reduceMotion ? '<button type="button" data-a="replay">Watch it travel</button>' : ''}<button type="button" class="go" data-a="save">Save the card</button><button type="button" data-a="close">Close</button></div></div>`;
  document.body.appendChild(root); document.body.classList.add('flighting'); // the page's own controls step aside while the film runs
  const cv = root.querySelector('canvas'), g = cv.getContext('2d'), live = root.querySelector('.fl-live'), end = root.querySelector('.fl-end'), skipBtn = root.querySelector('.fl-skip');
  let W = 0, H = 0, dpr = 1, t = 0, last = performance.now(), raf = 0, closed = false, lastPhase = '';
  const stars = [], sched = schedule(text.length), serif = 'Fraunces, Georgia, serif', sans = 'Nunito, system-ui, sans-serif';
  const size = () => { W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px'; if (lastPhase) draw(); };
  size(); addEventListener('resize', size);
  let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 90; i++) stars.push({ x: rnd(), y: rnd(), z: 0.3 + rnd() * 0.9, tw: rnd() * 6 });
  let surface = reduceMotion ? null : grain();
  const say = { fold: 'Your message is being folded into an envelope.', launch: `The envelope is leaving Earth for ${name}.`, travel: `Travelling to ${name}, ${fmtLy(ly)} light-years away, with the distance to go counting down.`, arrive: `Arriving at ${name}.`, print: `Your message is being printed on the surface of ${name}.`, done: `Arrived at ${name}. Your message reads: ${text}` };

  function envelope(cx, cy, w, h, fold, seal, a) { // fold 0..1: the note slides in, then the flap closes
    const bodyTop = cy - h / 2, bx = cx - w / 2;
    g.save(); g.globalAlpha = a;
    g.fillStyle = '#d9c9a6'; g.fillRect(bx, bodyTop, w, h); // the back of the envelope
    const slide = clamp01(fold / 0.55), paperH = h * 1.05, py = mix(bodyTop - paperH * 0.78, bodyTop + h * 0.06, ease(slide));
    g.save(); g.beginPath(); g.rect(bx, bodyTop - h * 2, w, h * 2 + h * 0.98); g.clip();
    g.fillStyle = '#fbf6e9'; g.fillRect(bx + w * 0.07, py, w * 0.86, paperH);
    g.fillStyle = 'rgba(70,50,30,.55)'; for (let i = 0; i < 4; i++) g.fillRect(bx + w * 0.14, py + paperH * (0.14 + i * 0.13), w * (0.58 - (i % 2) * 0.12), Math.max(1.5, h * 0.025));
    g.restore();
    g.fillStyle = '#e6d7b4'; g.beginPath(); g.moveTo(bx, bodyTop + h); g.lineTo(cx, bodyTop + h * 0.46); g.lineTo(bx + w, bodyTop + h); g.closePath(); g.fill(); // the front
    g.fillStyle = '#efe1c0'; g.beginPath(); g.moveTo(bx, bodyTop); g.lineTo(cx, bodyTop + h * 0.52); g.lineTo(bx, bodyTop + h); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(bx + w, bodyTop); g.lineTo(cx, bodyTop + h * 0.52); g.lineTo(bx + w, bodyTop + h); g.closePath(); g.fill();
    const close = ease(clamp01((fold - 0.55) / 0.45)), tip = mix(-h * 0.5, h * 0.54, close); // the flap swings from open (pointing up) to closed (pointing down)
    g.fillStyle = close > 0.5 ? '#f1e4c4' : '#c8b88f'; g.beginPath(); g.moveTo(bx, bodyTop); g.lineTo(cx, bodyTop + tip); g.lineTo(bx + w, bodyTop); g.closePath(); g.fill();
    if (seal > 0) { g.fillStyle = `rgba(255,201,120,${seal})`; g.beginPath(); g.arc(cx, bodyTop + h * 0.54, Math.max(2, w * 0.055) * (0.6 + 0.4 * seal), 0, 7); g.fill(); }
    g.restore();
  }
  function star(x, y, r, k, tt) { // k 0..1: how much of the surface texture to show; a glow always
    const glow = g.createRadialGradient(x, y, r * 0.15, x, y, r * 2.6); glow.addColorStop(0, rgba(rgb, 0.4)); glow.addColorStop(0.35, rgba(rgb, 0.1)); glow.addColorStop(1, rgba(rgb, 0));
    g.fillStyle = glow; g.beginPath(); g.arc(x, y, r * 2.6, 0, 7); g.fill();
    const d = g.createRadialGradient(x - r * 0.18, y - r * 0.18, 0, x, y, r); d.addColorStop(0, rgba(rgb, 1, 1.25)); d.addColorStop(0.62, rgba(rgb, 1, 1)); d.addColorStop(1, rgba(rgb, 1, 0.55));
    g.fillStyle = d; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    if (surface && r > 36 && k > 0) { g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.globalAlpha = k; const sc = r / 120, ox = (tt * 6) % 256; g.translate(x - r, y - r); g.scale(sc, sc); for (let i = -1; i < 4; i++) for (let j = -1; j < 4; j++) g.drawImage(surface, i * 256 - ox, j * 256); g.restore(); }
  }
  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, m = Math.min(W, H), ph = phaseAt(t, text.length), aim = aimPoint(W, H, target, onSky), tx = aim.x, ty = aim.y;
    const ox = cx, oy = onSky ? H * 0.74 : cy; // where the envelope is made and sets off from
    const pTravel = clamp01((t - sched.travel) / TIMES.travel), pe = ease(pTravel);
    const heading = Math.atan2(ty - oy, tx - ox), arrive = ease(clamp01((t - sched.arrive) / TIMES.arrive));
    if (onSky) { g.fillStyle = `rgba(3,5,11,${arrive * 0.97})`; g.fillRect(0, 0, W, H); }
    // the sky behind: points that stream past while the envelope speeds up
    const streak = (!onSky && t >= sched.launch && t < sched.arrive) ? Math.sin(Math.PI * clamp01((t - sched.launch) / (TIMES.launch + TIMES.travel))) : 0, ux = Math.cos(heading), uy = Math.sin(heading);
    if (!onSky) for (const p of stars) {
      const flow = Math.max(0, t - sched.launch) * m * 0.08 * p.z, x = ((p.x * W - ux * flow) % W + W) % W, y = ((p.y * H - uy * flow) % H + H) % H, a = (0.25 + 0.35 * Math.sin(t * 1.3 + p.tw)) * (1 - arrive * 0.9);
      g.strokeStyle = `rgba(232,236,247,${Math.max(0.05, a)})`; g.lineWidth = p.z * 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x - ux * streak * 22 * p.z, y - uy * streak * 22 * p.z); g.stroke();
      if (streak < 0.05) { g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(x, y, p.z, 0, 7); g.fill(); }
    }
    if (t >= sched.launch) {
      // the target star: with the real sky behind, a ring marks the true place until we arrive; otherwise a point that grows. It ends up large in the middle.
      const r0 = Math.max(3.5, m * 0.012) * (1 + 0.5 * pe), R = m * 0.34, sx = mix(tx, cx, arrive), sy = mix(ty, cy, arrive), r = mix(r0, R, arrive * arrive);
      if (onSky && arrive === 0) { const pulse = (t * 0.9) % 1; g.strokeStyle = rgba(rgb, 0.9 * (1 - pulse)); g.lineWidth = 2; g.beginPath(); g.arc(tx, ty, 10 + pulse * 22, 0, 7); g.stroke(); g.strokeStyle = 'rgba(232,236,247,.75)'; g.lineWidth = 1.4; g.beginPath(); g.arc(tx, ty, 9, 0, 7); g.stroke(); }
      else star(sx, sy, r, clamp01(arrive * 1.4), t);
      if (arrive < 1) { g.fillStyle = `rgba(232,236,247,${0.9 * (1 - arrive)})`; g.font = `600 ${Math.round(m * 0.026)}px ${sans}`; g.textAlign = 'center'; g.fillText(name, sx, sy - (onSky ? 20 : r0 * 3.2) - 8); }
      // the line the envelope follows, and the envelope itself, small and pointing along it
      const ex = mix(ox, tx, pe), ey = mix(oy, ty, pe), la = 1 - arrive, q = ease(clamp01((t - sched.launch) / TIMES.launch)), openK = clamp01(arrive / 0.55); // openK: the envelope opens once it has arrived
      const grd = g.createLinearGradient(ox, oy, tx, ty); grd.addColorStop(0, 'rgba(255,201,120,0)'); grd.addColorStop(0.5, 'rgba(255,201,120,.8)'); grd.addColorStop(1, rgba(rgb, 0.95));
      g.save(); g.globalAlpha = onSky ? 1 - arrive : la; g.strokeStyle = grd; g.lineWidth = 2.2; g.setLineDash([3, 8]); g.lineDashOffset = -t * 18; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ex, ey); g.stroke(); g.restore();
      if (arrive < 0.97) {
        const base = Math.min(m * 0.5, 300), ew = base * mix(1, mix(0.2, onSky ? 0.42 : 0.3, openK), q), eh = ew * 0.64, vis = openK < 0.85 ? 1 : 1 - (openK - 0.85) / 0.15;
        const gl = g.createRadialGradient(ex, ey, 0, ex, ey, ew * 1.6); gl.addColorStop(0, 'rgba(255,214,150,.45)'); gl.addColorStop(1, 'rgba(255,214,150,0)'); g.save(); g.globalAlpha = vis * clamp01((t - sched.launch) / 0.4); g.fillStyle = gl; g.beginPath(); g.arc(ex, ey, ew * 1.6, 0, 7); g.fill(); g.restore();
        g.save(); g.translate(ex, ey); g.rotate(q * (1 - openK) * (heading + Math.PI / 2)); g.translate(-ex, -ey); envelope(ex, ey, ew, eh, mix(1, 0.15, ease(openK)), 1 - openK, vis); g.restore(); // opening: the flap lifts and the note slides out
      }
    } else {
      const f = clamp01(t / sched.launch), w = Math.min(m * 0.62, 340), h = w * 0.64;
      envelope(ox, oy, w, h, ease(f), clamp01((f - 0.88) / 0.12), 1);
      if (f < 0.55) { g.fillStyle = `rgba(232,236,247,${0.9 * (1 - f / 0.55)})`; g.font = `500 ${Math.round(m * 0.026)}px ${sans}`; g.textAlign = 'center'; g.fillText('Folding your message…', ox, oy - h * 1.12); }
    }
    // the counter: the distance still to go, falling to zero as the envelope arrives
    if (t >= sched.launch && t < sched.arrive + 0.5) {
      const a = (1 - clamp01((t - sched.arrive) / 0.5)) * clamp01((t - sched.launch) / 0.5), now = lyToGo(ly, pTravel), by = onSky ? H * 0.9 : H - Math.max(92, H * 0.17);
      g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.fillStyle = '#e8ecf7'; g.font = `600 ${Math.round(Math.min(64, m * 0.11))}px ${serif}`; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 8; g.fillText(fmtLy(now), cx, by);
      g.fillStyle = '#c4cae0'; g.font = `500 ${Math.round(Math.min(18, m * 0.034))}px ${sans}`; g.fillText(`light-years to go to ${name}`, cx, by + 28); g.restore();
    }
    // the words, printed on the star
    if (t >= sched.print) {
      const R = m * 0.34, quoted = text, shown = ph === 'done' ? quoted.length : Math.floor(quoted.length * clamp01((t - sched.print) / printSeconds(text.length)));
      let fs = Math.round(R * 0.17), lines = [], lh = fs;
      for (; fs >= 13; fs -= 1) { g.font = `italic 400 ${fs}px ${serif}`; lines = wrapLines((x) => g.measureText(x).width, quoted, R * 1.35); lh = fs * 1.36; if (lines.length * lh <= R * 1.0) break; }
      g.font = `italic 400 ${fs}px ${serif}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      let left = shown; const y0 = cy - ((lines.length - 1) * lh) / 2 - (to ? fs * 0.45 : 0);
      lines.forEach((ln, i) => { if (left <= 0) return; const part = ln.slice(0, left); left -= ln.length + 1; g.fillStyle = 'rgba(255,245,220,.28)'; g.fillText(part, cx + 0.6, y0 + i * lh + 1); g.fillStyle = '#3a1f0a'; g.fillText(part, cx, y0 + i * lh); });
      if (to && shown >= quoted.length) { g.font = `500 ${Math.max(11, Math.round(fs * 0.58))}px ${sans}`; g.fillStyle = 'rgba(58,31,10,.75)'; g.fillText(`for ${to}`, cx, y0 + (lines.length - 1) * lh + lh * 1.25); }
      g.textBaseline = 'alphabetic';
    }
  }
  function setPhase(ph) { if (ph === lastPhase) return; lastPhase = ph; root.dataset.phase = ph; live.textContent = say[ph] || ''; if (ph === 'done') { end.hidden = false; skipBtn.hidden = true; end.querySelector('.go').focus(); } }
  function tick(now) {
    if (closed) return; const dt = Math.min(0.1, (now - last) / 1000) * speed; last = now; t = Math.min(sched.done, t + dt);
    setPhase(phaseAt(t, text.length)); root.dataset.ly = fmtLy(lyToGo(ly, (t - sched.travel) / TIMES.travel)); draw();
    if (t < sched.done) raf = requestAnimationFrame(tick);
  }
  function skip() { if (t < sched.done) { t = sched.done; cancelAnimationFrame(raf); setPhase('done'); root.dataset.ly = fmtLy(0); draw(); } }
  function close() { if (closed) return; closed = true; cancelAnimationFrame(raf); removeEventListener('resize', size); removeEventListener('keydown', key, true); root.remove(); document.body.classList.remove('flighting'); if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* the element is gone */ } } if (onClose) onClose(); }
  function key(e) { if (e.key !== 'Escape') return; e.stopPropagation(); e.preventDefault(); if (t < sched.done) skip(); else close(); }
  addEventListener('keydown', key, true);
  root.addEventListener('click', (e) => { const a = e.target.dataset && e.target.dataset.a; if (a === 'close') close(); else if (a === 'save') { if (onSave) onSave(); } else if (a === 'replay') { reduceMotion = false; surface = surface || grain(); t = 0; last = performance.now(); lastPhase = ''; end.hidden = true; skipBtn.hidden = false; root.querySelector('[data-a=replay]').remove(); skipBtn.focus(); raf = requestAnimationFrame((n) => { last = n; tick(n); }); } else if (e.target === skipBtn || (e.target === cv && t < sched.done)) skip(); });
  skipBtn.focus();
  if (reduceMotion) { t = sched.done; setPhase('done'); root.dataset.ly = fmtLy(0); draw(); } else raf = requestAnimationFrame((n) => { last = n; tick(n); });
  function seek(sec) { cancelAnimationFrame(raf); t = clamp01(sec / sched.done) * sched.done; setPhase(phaseAt(t, text.length)); root.dataset.ly = fmtLy(lyToGo(ly, (t - sched.travel) / TIMES.travel)); draw(); } // jump to a moment and hold there (used by the tests)
  const api = { skip, close, seek, root, get t() { return t; } }; root.__api = api; return api;
}
