// Layout audit: paste into the browser console (or run through a browser tool) at a given viewport.
// Lists visible fixed UI boxes that overlap each other, leave the screen, or are too small to tap.
(() => {
  const sels = ['.brand', '#helpBtn', '.views', '.eye', '.settings', '#legend', '#solarPanel', '.credits', '#info', '#raceBtn', '#raceHud', '.timeline', '.stat', '.events', '#zoomRead', '#eyeCap'];
  const vw = innerWidth, vh = innerHeight, out = { size: `${vw}x${vh}`, boxes: [], overlaps: [], offscreen: [], small: [], covered: [] };
  const els = [];
  for (const s of sels) for (const el of document.querySelectorAll(s)) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const name = el.id ? '#' + el.id : s;
    els.push({ name, r, el });
    out.boxes.push(`${name} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.offscreen.push(name);
  }
  // text or controls that something else sits on top of: sample the middle of each visible control and each brand paragraph
  for (const el of document.querySelectorAll('button, summary, select, input, label, .brand p, .brand h1, #where, .stat, .chip')) {
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    if (el.parentElement.closest('details:not([open])') || [...(function* () { for (let n = el; n; n = n.parentElement) yield n; })()].some((n) => +getComputedStyle(n).opacity === 0 || getComputedStyle(n).visibility === 'hidden')) continue; // inside a closed section, or faded out on purpose
    const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= vw || y >= vh) continue; // its middle is off screen (a scrolling row), not covered
    let clipped = false; // scrolled out of a panel that clips it
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n); if (/(auto|scroll|hidden)/.test(o.overflowY + o.overflowX)) { const c = n.getBoundingClientRect(); if (x < c.left || x > c.right || y < c.top || y > c.bottom) { clipped = true; break; } } }
    if (clipped) continue;
    const top = document.elementFromPoint(x, y);
    if (top && !el.contains(top) && !top.contains(el) && !top.closest('label')?.contains(el) && !el.closest('.events, .settings, .views')?.contains(top)) out.covered.push(`${el.id || el.className || el.tagName} (${(el.textContent || '').trim().slice(0, 16)}) under ${top.id || top.className || top.tagName}`);
  }
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i].r, b = els[j].r;
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 2 && h > 2 && !els[i].el.contains(els[j].el) && !els[j].el.contains(els[i].el)) out.overlaps.push(`${els[i].name} x ${els[j].name} (${Math.round(w)}x${Math.round(h)})`);
  }
  // On a touch screen every control is 44 px to a finger, and no neighbour takes part of that: it answers 21 px from its middle each way (22 less 1 for rounding).
  const visible = (el) => { for (let n = el; n; n = n.parentElement) { const o = getComputedStyle(n); if (o.display === 'none' || o.visibility === 'hidden' || +o.opacity === 0) return false; } return !(el.matches('summary') ? el.parentElement.parentElement : el).closest('details:not([open])'); };
  if (matchMedia('(pointer: coarse)').matches) for (const el of document.querySelectorAll('button, summary, select, input:not([type=checkbox]), label:has([type=checkbox])')) { // a box is tapped through its label
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect(), view = { left: 0, top: 0, right: vw, bottom: vh };
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(n).overflow)) { const c = n.getBoundingClientRect(), left = c.left + n.clientLeft, top = c.top + n.clientTop; view.left = Math.max(view.left, left); view.top = Math.max(view.top, top); view.right = Math.min(view.right, left + n.clientWidth); view.bottom = Math.min(view.bottom, top + n.clientHeight); }
    // Half scrolled away in one direction: test the other, in the middle of the part that shows.
    const span = (from, to) => { const a = Math.max(r[from], view[from]), b = Math.min(r[to], view[to]); return { mid: (a + b) / 2, away: b - a < (r[to] - r[from]) / 2, cut: r[from] < view[from] - 1 || r[to] > view[to] + 1 }; };
    const x = span('left', 'right'), y = span('top', 'bottom'); if (x.away || y.away) continue;
    const miss = [...(x.cut ? [] : [['left', -21, 0], ['right', 21, 0]]), ...(y.cut ? [] : [['top', 0, -21], ['bottom', 0, 21]])].filter(([, dx, dy]) => !el.contains(document.elementFromPoint(x.mid + dx, y.mid + dy)));
    if (miss.length) out.small.push(`${el.id || el.textContent.trim().slice(0, 18)} ${Math.round(r.width)}x${Math.round(r.height)} (no tap at its ${miss.map((m) => m[0]).join(', ')})`);
  }
  return out;
})()
