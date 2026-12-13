// Place bar and sheets behaviour. Kept in its own file: the page's content security policy only allows scripts from this site.
// phones: tap the place bar to open its controls, tap the stat card to read all of it
const bar = document.getElementById('settings'), more = document.getElementById('moreBtn');
const sync = () => { const o = bar.classList.contains('open'); more.textContent = o ? 'Date & options ▴' : 'Date & options ▾'; more.setAttribute('aria-expanded', o); };
new MutationObserver(sync).observe(bar, { attributes: true, attributeFilter: ['class'] });
more.addEventListener('click', () => { bar.classList.toggle('open'); if (bar.classList.contains('open')) document.getElementById('dtPick').open = true; });
new MutationObserver(() => { if (document.getElementById('info').classList.contains('on') && (innerWidth <= 720 || innerHeight <= 520)) bar.classList.remove('open'); }).observe(document.getElementById('info'), { attributes: true, attributeFilter: ['class'] }); // the details sheet and the open bar share a phone screen: the sheet wins
bar.addEventListener('click', (e) => { if (!e.target.closest('button, a, label, input, select, summary, details')) bar.classList.toggle('open'); });
const summary = document.getElementById('summaryToggle');
summary.onclick = () => {
  const open = document.getElementById('stat').classList.toggle('open');
  summary.setAttribute('aria-expanded', String(open));
};
document.getElementById('home').onclick = () => {
  if (document.body.classList.contains('text-sky')) { document.getElementById('textBirthday').click(); return; }
  document.getElementById('birthdayBtn').click();
};

// the ? button slides next to the eye while the controls are hidden: its travel is the width of the view tabs plus the gap
const views = document.querySelector('.views'), help = () => document.getElementById('helpBtn');
const setSlide = () => { const v = views.getBoundingClientRect(), h = help(); if (!h) return; const gap = parseFloat(getComputedStyle(views.parentElement).columnGap) || 8; document.documentElement.style.setProperty('--slide', Math.round(v.width + gap) + 'px'); };
setSlide(); addEventListener('resize', setSlide); setTimeout(setSlide, 600);
new MutationObserver(setSlide).observe(document.body, { attributes: true, attributeFilter: ['class'] });

const forgetButtons = document.querySelectorAll('[data-forget-place]');
function showForget(show) {
  for (const button of forgetButtons) button.hidden = !show;
}
try { showForget(!!localStorage.getItem('heard-us-pos')); } catch { /* No storage. */ }
addEventListener('heard-place-active', () => showForget(true));
for (const button of forgetButtons) button.onclick = () => {
  let cleared = true;
  try { localStorage.removeItem('heard-us-pos'); } catch { cleared = false; }
  dispatchEvent(new Event('heard-forget'));
  showForget(!cleared);
  const message = cleared ? 'Location removed. The sky now uses an approximate place.' : 'Location reset for this session. Browser storage could not be cleared.';
  for (const id of ['geoStatus','wPlaceMsg']) document.getElementById(id).textContent = message;
};

// Keep the texture downloads and WebGL context off the first screen until requested.
const earthDialog = document.getElementById('earthViewer');
const photosFallback = document.getElementById('earthFailurePhotos');
if (new URLSearchParams(location.search).has('photos')) {
  import('./photos.js').then(m => m.openPhotos());
}
for (const opener of document.querySelectorAll('[data-open-photos]')) {
  opener.onclick = async () => (await import('./photos.js')).openPhotos();
}
document.getElementById('earthBack').onclick = () => earthDialog.close();
let visit = 0;
earthDialog.addEventListener('close', () => { visit++; });
for (const opener of document.querySelectorAll('[data-earth]')) {
  opener.addEventListener('click', async () => {
    const id = ++visit;
    photosFallback.hidden = true;
    const message = document.getElementById('earthLoading');
    message.textContent = 'Loading satellite imagery…';
    earthDialog.showModal();
    try {
      if (!window.heardBoot.canGL) throw Error('WebGL unavailable');
      const viewer = await import('./earth-view.js');
      if (id === visit && earthDialog.open) viewer.viewEarth();
    } catch {
      if (id === visit) {
        message.textContent = 'The globe needs WebGL 2 and its local files. You can still explore photos.';
        photosFallback.hidden = false;
      }
    }
  });
}
