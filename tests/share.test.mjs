// Checks for the message link (web/share.js): the words survive the trip in the address, odd or hostile input is refused or tidied, and links stay a sensible length.
import { encodeMessage, decodeMessage, shareUrl, publicBase, SITE, MAX_TEXT, MAX_TO } from '../web/share.js';
let pass = 0, fail = 0; const ok = (n, c, x = '') => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + ' ' + x); } };
const rt = (m) => decodeMessage('#m=' + encodeMessage(m));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
ok('plain message round-trips', same(rt({ star: 'Sirius', text: 'Hello from Earth.', to: 'Mum' }), { star: 'Sirius', text: 'Hello from Earth.', to: 'Mum' }));
ok('no recipient round-trips to an empty name', same(rt({ star: 'Vega', text: 'Hi' }), { star: 'Vega', text: 'Hi', to: '' }));
const uni = 'Happy birthday, Zoë! 你好 🌟 — always, Ñandú';
ok('accents, other scripts and emoji survive', rt({ star: 'Tau Ceti', text: uni, to: 'Zoë' }).text === uni && rt({ star: 'Tau Ceti', text: uni, to: 'Zoë' }).to === 'Zoë');
const long = 'x'.repeat(500), r = rt({ star: 'Sirius', text: long, to: 'y'.repeat(100) });
ok('words are cut to the box limit (140) and the name to 24', r.text.length === MAX_TEXT && r.to.length === MAX_TO);
ok('a full-length message in a full-length emoji worst case stays a short link', shareUrl(SITE, { star: 'Alpha Centauri', text: '🌟'.repeat(70), to: '🌟'.repeat(12) }).length < 1200);
ok('a typical message makes a link under 400 characters', shareUrl(SITE, { star: 'Sirius', text: 'Happy birthday, Mum. I hope you see this one. Always.', to: 'Mum' }).length < 400);
ok('a copy without https shares the public https address', publicBase('http://127.0.0.1:8770/') === SITE && SITE === 'https://heard.kishanr7.com/');
ok('Pages previews share the public address', publicBase('https://branch.example.pages.dev/') === SITE);
ok('an https copy shares its own address', publicBase('https://x.test/a') === 'https://x.test/a');
ok('an existing hash on the base address is replaced, not stacked', (shareUrl('https://x.test/a#old', { star: 'Sirius', text: 'Hi' }).match(/#/g) || []).length === 1);
ok('line breaks and control characters become spaces', rt({ star: 'Sirius', text: 'a\nb\u0000c\td' }).text === 'a b c d');
ok('a message without words or star cannot be made', (() => { let n = 0; for (const m of [{ star: '', text: 'x' }, { star: 'Sirius', text: '   ' }]) try { encodeMessage(m); } catch (_) { n++; } return n === 2; })());
for (const [n, h] of [['empty', ''], ['no key', '#x=abc'], ['not base64', '#m=@@@@'], ['not json', '#m=' + btoa('hello').replace(/=/g, '')], ['wrong version', '#m=' + btoa(JSON.stringify({ v: 2, s: 'a', t: 'b' })).replace(/=/g, '')], ['null', null], ['too long', '#m=' + 'A'.repeat(2500)], ['missing words', '#m=' + btoa(JSON.stringify({ v: 1, s: 'Sirius' })).replace(/=/g, '')]]) ok('refused: ' + n, decodeMessage(h) === null);
ok('invalid UTF-8 is refused, not guessed', decodeMessage('#m=_-8') === null);
const urlsafe = (x) => btoa(x).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const evil = decodeMessage('#m=' + urlsafe(JSON.stringify({ v: 1, s: '<img src=x onerror=alert(1)>', t: '<script>alert(1)</script>', n: '"><b>' })));
ok('markup is kept as plain text (callers must still escape it when they put it in HTML)', evil && evil.text === '<script>alert(1)</script>');
ok('the payload uses only address-safe characters', /^[A-Za-z0-9_-]+$/.test(encodeMessage({ star: 'Sirius', text: 'a?b/c+d=e&f#g' })));
// a pasted link shows a picture: the preview tag must point at a file we ship, on the same public address the app shares
{ const { readFileSync } = await import('node:fs'); const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8'), src = (html.match(/property="og:image" content="([^"]+)"/) || [])[1] || '';
  ok('the canonical and Open Graph URLs match the public address', html.includes(`rel="canonical" href="${SITE}"`) && html.includes(`property="og:url" content="${SITE}"`));
  ok('both preview tags use the same image', html.includes(`name="twitter:image" content="${src}"`));
  ok('robots points to the public sitemap', readFileSync(new URL('../web/robots.txt', import.meta.url), 'utf8').includes('Sitemap: ' + SITE + 'sitemap.xml'));
  ok('the sitemap lists the public address', readFileSync(new URL('../web/sitemap.xml', import.meta.url), 'utf8').includes(`<loc>${SITE}</loc>`));
  ok('the preview picture is on the public address and is a file in web/', src.startsWith(SITE) && readFileSync(new URL('../web/' + src.slice(SITE.length), import.meta.url)).subarray(0, 2).toString('hex') === 'ffd8'); }
// Daily Ping links have their own address, so chat apps show the game and not the birthday page.
{ const { readFileSync } = await import('node:fs'); const web = (f) => readFileSync(new URL('../web/' + f, import.meta.url)), html = web('ping/index.html').toString(), tag = (n) => (html.match(new RegExp(`(?:property|name)="${n}" content="([^"]+)"`)) || [])[1] || '';
  ok('the Daily Ping page names itself in its preview', tag('og:url') === SITE + 'ping/' && /Daily Ping/.test(tag('og:title')) && /<title>Daily Ping/.test(html) && tag('og:description') && tag('twitter:card') === 'summary_large_image');
  ok('both Daily Ping preview tags use the same shipped picture', tag('og:image') === SITE + 'ping/share.jpg' && tag('twitter:image') === tag('og:image'));
  const jpg = web('ping/share.jpg'); let i = 2; while (jpg[i] === 0xff && ![0xc0, 0xc2].includes(jpg[i + 1])) i += 2 + jpg.readUInt16BE(i + 2);
  ok('the Daily Ping picture is a 1200 x 630 JPEG small enough for chat apps', jpg.subarray(0, 2).toString('hex') === 'ffd8' && jpg.readUInt16BE(i + 7) === 1200 && jpg.readUInt16BE(i + 5) === 630 && jpg.length < 300000, `${jpg.readUInt16BE(i + 7)}x${jpg.readUInt16BE(i + 5)}, ${jpg.length} bytes`);
  ok('the Daily Ping page stays out of search, and crawlers may still read it', tag('robots') === 'noindex' && !web('sitemap.xml').toString().includes('/ping') && !/Disallow:\s*\S/.test(web('robots.txt').toString()));
  ok('the Daily Ping page has no inline script (the site policy blocks it) and links to the game', !/<script(?![^>]*\bsrc=)/.test(html) && !/\son\w+=/.test(html) && html.includes('<a href="../#ping">')); }
console.log(`\nshare.test: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
