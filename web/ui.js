// Place bar and sheets behaviour. Kept in its own file: the page's content security policy only allows scripts from this site.
// phones: tap the place bar to open its controls, tap the stat card to read all of it
const bar = document.getElementById('settings'), more = document.getElementById('moreBtn');
const sync = () => { const o = bar.classList.contains('open'); more.textContent = o ? 'Date & options ▴' : 'Date & options ▾'; more.setAttribute('aria-expanded', o); };
new MutationObserver(sync).observe(bar, { attributes: true, attributeFilter: ['class'] });
more.addEventListener('click', () => { bar.classList.toggle('open'); if (bar.classList.contains('open')) document.getElementById('dtPick').open = true; });
new MutationObserver(() => { if (document.getElementById('info').classList.contains('on') && (innerWidth <= 720 || innerHeight <= 520)) bar.classList.remove('open'); }).observe(document.getElementById('info'), { attributes: true, attributeFilter: ['class'] }); // the details sheet and the open bar share a phone screen: the sheet wins
bar.addEventListener('click', (e) => { if (!e.target.closest('button, a, label, input, select, summary, details')) bar.classList.toggle('open'); });
document.getElementById('stat').addEventListener('click', e => { if (!e.target.closest('a,button')) e.currentTarget.classList.toggle('open'); });

// the ? button slides next to the eye while the controls are hidden: its travel is the width of the view tabs plus the gap
const views = document.querySelector('.views'), help = () => document.getElementById('helpBtn');
const setSlide = () => { const v = views.getBoundingClientRect(), h = help(); if (!h) return; const gap = parseFloat(getComputedStyle(views.parentElement).columnGap) || 8; document.documentElement.style.setProperty('--slide', Math.round(v.width + gap) + 'px'); };
setSlide(); addEventListener('resize', setSlide); setTimeout(setSlide, 600);
new MutationObserver(setSlide).observe(document.body, { attributes: true, attributeFilter: ['class'] });
