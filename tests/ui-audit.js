// Layout audit: paste into the browser console (or run through a browser tool) at a given viewport.
// Lists visible fixed UI boxes that overlap each other, leave the screen, or are too small to tap.
(() => {
  const sels = ['.brand', '#helpBtn', '.views', '.eye', '.settings', '#legend', '#solarPanel', '.credits', '#info', '#raceBtn', '#raceHud', '.timeline', '.stat', '.events', '#zoomRead', '#eyeCap'];
  const vw = innerWidth, vh = innerHeight, out = { size: `${vw}x${vh}`, boxes: [], overlaps: [], offscreen: [], small: [] };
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
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i].r, b = els[j].r;
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 2 && h > 2 && !els[i].el.contains(els[j].el) && !els[j].el.contains(els[i].el)) out.overlaps.push(`${els[i].name} x ${els[j].name} (${Math.round(w)}x${Math.round(h)})`);
  }
  for (const el of document.querySelectorAll('button, summary, select, input, a.linkbtn, .chip')) {
    const cs = getComputedStyle(el); if (cs.display === 'none' || +cs.opacity === 0) continue;
    const box = el.closest('.settings:not(.open)'); if (box && el.id !== 'where') continue;
    if (el.type === 'checkbox') continue; // its label is the tap target
    const r = el.getBoundingClientRect(); if (!r.width || r.top > vh || r.bottom < 0) continue;
    if (matchMedia('(pointer: coarse)').matches && r.height < 30 && r.width < 44) out.small.push(`${el.id || el.textContent.trim().slice(0, 18)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return out;
})()
