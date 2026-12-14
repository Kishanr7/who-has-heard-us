// Keep the point beneath the mouse or the centre of a pinch fixed as the altitude changes.
const D = Math.PI / 180;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const wrap = lon => lon - 360 * Math.floor((lon + 180) / 360);

// Intersect an off-axis camera ray with a unit sphere, in local east, north, radial axes.
// The rationalized near root stays accurate even when the camera is close to the ground.
export function ray(h, x, y) {
  const delta = h * (2 + h), disc = 1 - delta * (x*x + y*y);
  if (disc < 0) return null;
  const t = delta / (1 + h + Math.sqrt(disc));
  return [x*t, y*t, 1+h-t];
}
export function zoomAt(view, h, x, y, oldX = x, oldY = y) {
  const before = ray(view.h, oldX, oldY), after = ray(h, x, y);
  if (before && after) {
    const [e,n,r] = before, [e2,n2,r2] = after, a = view.lat * D;
    const s = r * Math.sin(a) + n * Math.cos(a);
    const b = Math.asin(clamp(s / Math.hypot(n2,r2), -1, 1)) - Math.atan2(n2,r2);
    const dl = Math.atan2(e, r*Math.cos(a) - n*Math.sin(a)) - Math.atan2(e2, r2*Math.cos(b) - n2*Math.sin(b));
    view.lat = clamp(b / D, -89.999, 89.999);
    view.lon = wrap(view.lon + dl / D);
  }
  view.h = h;
}

const radius = 6371000;
const scaleAt = (lat, fov, height) => 40075016.686 * Math.cos(lat * D) /
  (512 * radius * (2 * Math.tan(fov * D / 2) / Math.max(1, height)));
export const streetZoom = (view, fov, height) => clamp(Math.log2(scaleAt(view.lat, fov, height) / view.h), 12, 16);
export const globeHeight = (lat, zoom, fov, height) => scaleAt(lat, fov, height) / 2 ** zoom;

// A burst belongs to the view where it began, even when momentum crosses a limit.
export const wheelGap = 250;
export const wheelPixels = (e, height) => e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1);
export const wheelThreshold = e => e.ctrlKey ? 10 : 40;

export function navigation(canvas, camera, view, listen, moved, reduced, streets, retry = () => {}) {
  const $ = id => document.getElementById(id);
  const viewer = $('earthViewer');
  const pointers = new Map();
  const span = 2 * Math.tan(camera.fov * D / 2);
  let goal, min, max, home, anchor = [0,0], offline = false;
  const scale = () => span / Math.max(1, canvas.clientHeight);
  const closest = () => view.h <= min * 1.001 && (goal == null || goal <= min * 1.001);
  const canEnter = () => closest() && !offline && Math.abs(view.lat) < 85;
  const interactive = e => viewer.hasAttribute?.('data-street') || e.target?.closest?.('button, input, select, a, #streetView');
  function aim(e) {
    const box = canvas.getBoundingClientRect();
    return [(e.clientX-box.left-box.width/2)*scale(), (box.top+box.height/2-e.clientY)*scale()];
  }
  function zoom(factor, at = [0,0]) {
    if (factor < 1) { retry(); if (offline) return; }
    goal = clamp((goal ?? view.h) * factor, min, max);
    anchor = at;
    moved();
  }
  function zoomIn(repeat) {
    if (canEnter()) { if (!repeat) streets(); }
    else zoom(.5);
  }
  function orbit(dx,dy) {
    const angle = Math.min(.008, view.h * scale()) / D;
    view.lon = wrap(view.lon - dx * angle / Math.max(.00002,Math.cos(view.lat*D)));
    view.lat = clamp(view.lat + dy * angle, -89.999, 89.999);
    moved();
  }
  function reset() { goal = home; anchor = [0,0]; moved(); }
  listen($('earthHome'), 'click', reset);
  listen($('earthExitDetail'), 'click', () => { reset(); $('earthHome').focus(); });
  listen($('earthIn'), 'click', () => zoomIn(false));
  listen($('earthIn'), 'keydown', e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
  listen($('earthOut'), 'click', () => zoom(2));
  let lastWheel = -Infinity, entryDelta = null, pinchStart, safariScale;
  listen(viewer, 'wheel', e => {
    if (interactive(e) || min == null) return;
    e.preventDefault();
    const delta = wheelPixels(e, canvas.clientHeight);
    const now = e.timeStamp ?? performance.now();
    const fresh = now - lastWheel >= wheelGap;
    lastWheel = now;
    if (fresh) entryDelta = delta < 0 && canEnter() ? 0 : null;
    if (delta >= 0) entryDelta = null;
    if (delta < 0 && canEnter()) {
      if (entryDelta != null && (entryDelta -= delta) >= wheelThreshold(e)) {
        entryDelta = null;
        streets();
      }
      return;
    }
    if (fresh || !offline || delta > 0) zoom(Math.exp(clamp(delta * (e.ctrlKey ? .012 : .0028), -.9, .9)), aim(e));
  });
  listen(canvas, 'dblclick', e => zoom(.4, aim(e)));
  listen(canvas, 'keydown', e => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(e.key)) return;
    e.preventDefault();
    const step = Math.min(50, canvas.clientHeight * .12);
    if (e.key === 'ArrowLeft') orbit(step,0);
    else if (e.key === 'ArrowRight') orbit(-step,0);
    else if (e.key === 'ArrowUp') orbit(0,step);
    else if (e.key === 'ArrowDown') orbit(0,-step);
    else if (e.key === 'Home') reset();
    else if (e.key === '-') zoom(2);
    else zoomIn(e.repeat);
  });

  function beginPinch(distance) {
    goal = undefined;
    pinchStart = canEnter() ? distance : null;
    retry();
  }
  function pinch(previous, distance, at, from = at) {
    if (distance < previous) pinchStart = null;
    if (pinchStart && distance >= pinchStart * 1.06 && canEnter()) {
      pinchStart = null;
      streets();
      return;
    }
    const floor = offline ? view.h : min;
    // The old midpoint can move as either finger changes position.
    zoomAt(view, clamp(view.h * previous / distance, floor, max), ...at, ...from);
    moved();
  }
  // WebKit sends trackpad pinches as cumulative GestureEvent scales.
  for (const event of ['gesturestart','gesturechange','gestureend']) listen(viewer,event,e => {
    if (interactive(e) || min == null) return;
    e.preventDefault();
    if (pointers.size >= 2) return;
    if (event === 'gesturestart') {
      safariScale = e.scale || 1;
      beginPinch(safariScale);
    } else if (event === 'gestureend') safariScale = null;
    else if (safariScale && e.scale > 0) {
      const previous = safariScale;
      safariScale = e.scale;
      pinch(previous, e.scale, aim(e));
    }
  });
  for (const event of ['touchstart','touchmove']) listen(viewer, event, e => {
    if (pointers.size === 2 && !interactive(e)) e.preventDefault();
  });
  const distance = (a,b) => Math.max(5, Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
  listen(viewer, 'pointerdown', e => {
    if (interactive(e) || e.button !== 0 || pointers.size >= 2 || min == null) return;
    if (e.target !== canvas && e.pointerType !== 'touch') return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
    goal = undefined;
    if (pointers.size === 2) beginPinch(distance(...pointers.values()));
    moved();
  });
  listen(viewer, 'pointermove', e => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    pointers.set(e.pointerId,e);
    if (pointers.size === 1) {
      if (last.target === canvas) orbit(e.clientX-last.clientX,e.clientY-last.clientY);
      return;
    }
    const other = [...pointers.values()].find(p => p !== e);
    const mid = p => aim({ clientX: (other.clientX+p.clientX)/2, clientY: (other.clientY+p.clientY)/2 });
    pinch(distance(last,other), distance(e,other), mid(e), mid(last));
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    listen(viewer,event,e => pointers.delete(e.pointerId));
  }
  return {
    suspend() { goal = undefined; pointers.clear(); pinchStart = safariScale = entryDelta = null; },
    offline(blocked) {
      offline = blocked;
      if (blocked && goal < view.h) goal = undefined;
    },
    fit(h) {
      home = h; max = (h + 1) * 2.35 - 1;
      min = Math.max(.00035, 8 / (radius * scale()));
      if (goal != null) goal = clamp(goal, min, max);
      view.h = clamp(view.h, min, max);
    },
    tick(dt) {
      if (goal == null) return;
      const next = Math.log(goal/view.h);
      if (reduced || Math.abs(next) < .003) {
        zoomAt(view,goal,...anchor); goal = undefined;
      } else zoomAt(view, view.h * Math.exp(next * (1 - Math.exp(-16*dt))), ...anchor);
      moved();
    },
    buttons() {
      const more = canEnter(), button = $('earthIn');
      button.disabled = closest() && !more && !offline;
      button.toggleAttribute('data-street-ready', more);
      button.title = offline ? 'Retry satellite imagery' : more ? 'Open 3D streets here' : 'Zoom in';
      button.setAttribute('aria-label', button.title);
      $('earthZoomHint').hidden = !more;
      $('earthOut').disabled = view.h >= max * .999;
    },
  };
}
