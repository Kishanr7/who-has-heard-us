// What to load first. A new visitor (or a shared birthday link) gets the birthday screen at once; the 3D sky
// follows only after the result is showing, and only where the device can take it. Older or slow devices,
// and browsers without WebGL 2, get the text view instead, with a button to load the 3D sky anyway.
(function () {
  // The web fonts load without holding up the first paint (the page shows system fonts until they arrive).
  const fonts = document.getElementById('fontsCss'); if (fonts) fonts.media = 'all';
  const hint = document.getElementById('hint'), params = new URLSearchParams(location.search), hash = location.hash;
  let gl;
  try { gl = document.createElement('canvas').getContext('webgl2'); } catch { /* Use text mode. */ }
  const canGL = !!gl && !!window.HTMLScriptElement?.supports?.('importmap');
  if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();
  // Slow: Data Saver on, a 2G or 3G connection, or 4 GB of memory or less (browsers that report it). ?3d forces the sky.
  const net = navigator.connection || {}, mem = navigator.deviceMemory;
  const slow = !params.has('3d') && !params.has('drive') && (net.saveData === true || /^(slow-2g|2g|3g)$/.test(net.effectiveType || '') || (Number.isFinite(mem) && mem <= 4));

  let skyPromise = null;
  function load3d() {
    if (skyPromise) return skyPromise.then(() => document.body.classList.remove('text-sky'));
    const wait = setTimeout(() => { if (hint.isConnected) hint.textContent = 'Still loading the sky…'; }, 12000);
    skyPromise = import('./app.js').then(() => { document.body.classList.remove('text-sky'); document.body.dataset.skyReady = '1'; dispatchEvent(new Event('heard-ready')); })
      .finally(() => clearTimeout(wait));
    skyPromise.catch(error => {
      skyPromise = null;
      console.error('Sky initialization failed', error);
      const message = String(error?.message || '');
      boot.problem = /webgl|context lost|graphics/i.test(message)
        ? 'The browser could not create a 3D graphics context.'
        : /fetch|module|load failed|network/i.test(message)
          ? 'A sky file could not load. Check the connection to this site.'
          : 'The 3D sky stopped during startup.';
    });
    return skyPromise;
  }
  async function textSky(reason, ymd, eventId) {
    document.body.classList.add('text-sky');
    document.getElementById('textReason').textContent = reason;
    const more = document.getElementById('textLoad3d');
    more.hidden = !canGL;
    more.disabled = false;
    more.textContent = 'Load the 3D sky';
    more.onclick = async () => {
      more.disabled = true;
      more.textContent = 'Loading the 3D sky…';
      try {
        await load3d();
        if (eventId) document.querySelector('#events [data-id="' + eventId + '"]')?.click();
        else if (ymd) dispatchEvent(new CustomEvent('heard-birthday', { detail: { ymd } }));
      } catch {
        // A rejected dynamic module import stays cached for this document.
        document.getElementById('textReason').textContent = boot.problem || reason;
        more.textContent = '3D unavailable · reload to try again';
        more.disabled = false;
        more.onclick = () => location.reload();
      }
    };
    try { const module = await import('./text-sky.js'); await module.startTextSky(ymd, eventId); }
    catch {
      if (!document.body.classList.contains('text-sky')) return; // the 3D sky arrived first
      document.body.classList.replace('text-sky', 'no-start');
      document.body.append(hint); // app.js may have removed it
      hint.hidden = false;
      hint.setAttribute('role', 'alert');
      offerReload('The page', hint);
    }
  }
  // The browser can remember a failed import() until the page reloads, so pressing the same button again may never work: offer the reload.
  let offered = 0;
  function offerReload(what, place) {
    let box = place || document.getElementById('toast');
    if (!box) { box = document.createElement('div'); box.id = 'toast'; box.className = 'glass'; box.setAttribute('role', 'status'); document.body.append(box); }
    const again = document.createElement('button');
    again.type = 'button'; again.className = 'linkbtn'; again.textContent = 'Reload the page'; again.onclick = () => location.reload();
    box.replaceChildren(what + ' could not load. Check the connection first. ', again, '. If that does not help, open the page in a new tab.');
    if (place) return;
    box.classList.add('on');
    clearTimeout(offered); offered = setTimeout(() => box.classList.remove('on'), 20000);
  }
  // Runs `use` with start.js, from any button or link that needs it.
  const withStart = (what, use) => import('./start.js').then(use, () => offerReload(what));
  const boot = window.heardBoot = { canGL, slow, load3d, textSky, offerReload, withStart };

  let seen = false; try { seen = localStorage.getItem('heard-us-intro-seen') === '1'; } catch { /* Treat as new. */ }
  const shared = /^#(?:m=|star=)/.test(hash);
  const welcome = (/^#[by]=/.test(hash) || (!seen && !shared)) && !params.has('drive');
  // A birthday or Daily Ping link opened while the sky is already up.
  const isPing = (h) => /^#ping(?:=|$)/.test(h); // "#ping=…" also carries a friend's round
  const ping = () => withStart('Daily Ping', (m) => m.openPing());
  addEventListener('hashchange', () => { if (/^#[by]=/.test(location.hash)) withStart('The birthday page', (m) => m.reopen(boot)); else if (isPing(location.hash)) ping(); });
  if (isPing(hash) && !welcome) ping();
  if (welcome) {
    // Fetch the small star index and the birthday modules side by side, not one after another.
    boot.index = Promise.all(['birthday', 'birthday-hyg'].map((f) => fetch(`data/${f}.json?v=20261212c`).then((r) => { if (!r.ok) throw Error('index ' + r.status); return r.json(); })));
    boot.index.catch(() => {});
    for (const m of ['birthday.js?v=20261213d', 'signal.js?v=20261214a', 'share.js']) { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = m; document.head.appendChild(l); }
    // Show the date field now; a date entered before start.js arrives is kept and used as soon as it does.
    document.body.classList.add('welcome'); hint.hidden = true;
    const form = document.getElementById('wForm'), early = (e) => { e.preventDefault(); boot.pending = document.getElementById('wDate').value; };
    form.addEventListener('submit', early); boot.dropEarly = () => form.removeEventListener('submit', early);
    import('./start.js').then((m) => m.startWelcome(boot)).catch(() => { document.body.classList.remove('welcome'); textSky('The page could not start fully. Your dates and star counts are available here.'); }); return; }
  if (!canGL) { textSky('The 3D view needs WebGL 2 and a recent browser. Explore your dates and the star catalogue here.'); return; }
  if (slow) { textSky('The 3D sky is a large download, so on this device it waits until you ask. Your dates and the star catalogue are here.'); return; }
  load3d().catch(() => textSky(boot.problem + ' Your dates and star counts are available here.'));
})();
