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

// Share one set of references across the sky panel, About and text mode.
const sources = document.getElementById('sourceDialog');
const list = document.getElementById('sourceList');
function showSources() {
  if (sources.open) return;
  sources.append(list);
  sources.showModal();
  sources.scrollTop = 0;
}
document.getElementById('textCredits').onclick = showSources;
document.addEventListener('heard-credits', showSources);
document.getElementById('closeSources').onclick = () => sources.close();
sources.addEventListener('close', () => {
  document.getElementById('credits').append(list);
  if (document.body.classList.contains('welcome')) {
    const panel = document.getElementById('wResult').hidden ? 'nav' : '#wResult';
    document.querySelector('#welcome ' + panel + ' [data-w="about"]')?.focus();
  }
});
sources.addEventListener('keydown', e => e.stopPropagation());
if (new URLSearchParams(location.search).has('credits')) showSources();

// boot.js starts everything, so without it no other control works. Say so, and offer another try.
if (!window.heardBoot) {
  const hint = document.getElementById('hint'), again = document.createElement('button');
  again.type = 'button'; again.className = 'linkbtn'; again.textContent = 'Reload the page'; again.onclick = () => location.reload();
  document.body.classList.add('no-start');
  hint.setAttribute('role', 'alert');
  hint.replaceChildren('The page could not start. Check the connection first. ', again, '. If that does not help, open it in a new tab.');
}

// Render the same citations that the on-this-date and broadcast cards use.
const historySources = document.getElementById('broadcastSources');
historySources.addEventListener('toggle', async () => {
  const links = historySources.querySelector('ul');
  if (!historySources.open || links.children.length || links.getAttribute('aria-busy') === 'true') return;
  links.setAttribute('aria-busy','true');
  try {
    const response = await fetch('data/broadcasts.json');
    if (!response.ok) throw Error();
    const { broadcasts } = await response.json();
    links.replaceChildren(...broadcasts.map(({ dates, label, sources }) => {
      const item = document.createElement('li');
      const days = document.createElement('span');
      for (const date of dates) {
        const time = document.createElement('time');
        time.dateTime = time.textContent = date;
        if (days.childNodes.length) days.append(' / ');
        days.append(time);
      }
      item.append(days, ' ', label);
      for (const source of sources) {
        const url = new URL(source);
        if (url.protocol !== 'https:') continue;
        const a = document.createElement('a');
        a.href = url.href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = url.hostname.replace(/^www\./,'');
        item.append(' · ', a);
      }
      return item;
    }));
  } catch {
    links.textContent = 'Sources unavailable. Reopen this list when connected.';
  } finally {
    links.removeAttribute('aria-busy');
  }
});

// Keep the texture downloads and WebGL context off the first screen until requested.
const earthDialog = document.getElementById('earthViewer');
document.getElementById('earthBack').onclick = () => earthDialog.close();
let visit = 0;
earthDialog.addEventListener('close', () => { visit++; });
for (const opener of document.querySelectorAll('[data-earth]')) {
  opener.addEventListener('click', async () => {
    const id = ++visit;
    const message = document.getElementById('earthLoading');
    message.textContent = 'Loading satellite imagery…';
    earthDialog.showModal();
    try {
      if (!window.heardBoot.canGL) throw Error('WebGL unavailable');
      const viewer = await import('./earth-view.js');
      if (id === visit && earthDialog.open) viewer.viewEarth();
    } catch {
      if (id !== visit) return;
      if (window.heardBoot.canGL) window.heardBoot.offerReload('The globe', message);
      else message.textContent = 'The globe needs WebGL 2. Close this view to return.';
    }
  });
}
