// Keep the point beneath the mouse or the centre of a pinch fixed as the altitude changes.
const D = Math.PI / 180;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const wrap = lon => lon - 360 * Math.floor((lon + 180) / 360);

// Intersect an off-axis camera ray with a unit sphere, in local east, north, radial axes.
// The rationalized near root stays accurate even when the camera is close to the ground.
function ray(h, x, y) {
  const delta = h * (2 + h), disc = 1 - delta * (x*x + y*y);
  if (disc < 0) return null;
  const t = delta / (1 + h + Math.sqrt(disc));
  return [x*t, y*t, 1+h-t];
}
export function zoomAt(view, h, x, y) {
  const before = ray(view.h, x, y), after = ray(h, x, y);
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

export function navigation(canvas, camera, view, listen, moved, reduced, streets) {
  const $ = id => document.getElementById(id);
  const pointers = new Map();
  const span = 2 * Math.tan(camera.fov * D / 2);
  let goal, min, max, home, anchor = [0,0], offline = false;
  const scale = () => span / Math.max(1, canvas.clientHeight);
  function aim(e) {
    const box = canvas.getBoundingClientRect();
    return [(e.clientX-box.left-box.width/2)*scale(), (box.top+box.height/2-e.clientY)*scale()];
  }
  let closestSince = 0;
  function zoom(factor, at = [0,0]) {
    if (factor < 1 && closestSince && performance.now() - closestSince > 350) {
      streets();
      return;
    }
    goal = clamp((goal ?? view.h) * factor, min, max);
    anchor = at;
    moved();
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
  listen($('earthIn'), 'click', () => closestSince ? streets() : zoom(.5));
  listen($('earthOut'), 'click', () => zoom(2));
  listen(canvas, 'wheel', e => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    zoom(Math.exp(clamp(e.deltaY * unit * (e.ctrlKey ? .012 : .0028), -.9, .9)), aim(e));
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
    else zoom(e.key === '-' ? 2 : .5);
  });
  listen(canvas, 'pointerdown', e => {
    if (e.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
    goal = undefined;
    moved();
  });
  listen(canvas, 'pointermove', e => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    pointers.set(e.pointerId,e);
    const dx = e.clientX - last.clientX, dy = e.clientY - last.clientY;
    if (pointers.size === 1) { orbit(dx,dy); return; }
    const other = [...pointers.values()].find(p => p !== e);
    const distance = p => Math.max(5, Math.hypot(other.clientX-p.clientX,other.clientY-p.clientY));
    const mid = { clientX: (other.clientX+e.clientX)/2, clientY: (other.clientY+e.clientY)/2 };
    orbit(dx/2,dy/2);
    if (closestSince && performance.now() - closestSince > 350 && distance(e) > distance(last)) {
      pointers.clear();
      streets();
    } else zoomAt(view, clamp(view.h * distance(last)/distance(e), min, max), ...aim(mid));
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    listen(canvas,event,e => pointers.delete(e.pointerId));
  }
  function limit() {
    // Limit magnification to about 8 m per CSS pixel. Sentinel-2 has 10 m source pixels.
    min = offline ? .54 : Math.max(.00035, 8 / (6371000 * scale()));
    if (goal != null) goal = clamp(goal, min, max);
    view.h = clamp(view.h, min, max);
  }
  return {
    suspend() { goal = undefined; pointers.clear(); closestSince = 0; },
    offline(blocked) {
      offline = blocked;
      limit();
    },
    fit(h) {
      home = h; max = (h + 1) * 2.35 - 1;
      limit();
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
      const closest = view.h <= min * 1.001;
      const more = closest && !offline && Math.abs(view.lat) < 85;
      closestSince = more ? closestSince || performance.now() : 0;
      $('earthIn').disabled = closest && !more;
      $('earthIn').toggleAttribute('data-street-ready', more);
      $('earthIn').title = more ? 'Explore 3D streets' : 'Zoom in';
      $('earthIn').setAttribute('aria-label', $('earthIn').title);
      $('earthOut').disabled = view.h >= max * .999;
    },
  };
}
