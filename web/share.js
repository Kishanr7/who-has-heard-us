// A message to a star as a link: the star's name, the words and the name it is for are packed into the part of the address after the "#".
// That part is never sent to a server (the browser keeps it), so nothing leaves the two devices: whoever opens the link plays the same film.
// Pure functions (no DOM), unit-tested in tests/share.test.mjs.
export const MAX_TEXT = 140, MAX_TO = 24, MAX_STAR = 48, HASH_KEY = 'm';
const clean = (s, max) => (typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : ''); // control characters and any run of spaces or line breaks (\s includes the Unicode line separators) become one space
const toB64 = (s) => { const bytes = new TextEncoder().encode(s); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64 = (p) => { const b = atob(p.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((p.length + 3) % 4)); const bytes = Uint8Array.from(b, (c) => c.charCodeAt(0)); return new TextDecoder('utf-8', { fatal: true }).decode(bytes); };
export function encodeMessage({ star, text, to = '' }) { // -> the text after "#m="
  const m = { v: 1, s: clean(star, MAX_STAR), t: clean(text, MAX_TEXT), n: clean(to, MAX_TO) };
  if (!m.s || !m.t) throw new Error('a message needs a star and some words');
  if (!m.n) delete m.n; return toB64(JSON.stringify(m));
}
// A link that is sent to someone must be one they can open and trust: a copy running without https (on your own computer, say) points at the public site instead.
export const SITE = 'https://who-has-heard-us-kish.netlify.app/';
export const publicBase = (href) => (/^https:\/\//i.test(href) ? href : SITE);
export const shareUrl = (base, msg) => `${base.replace(/#.*$/, '')}#${HASH_KEY}=${encodeMessage(msg)}`;
export function decodeMessage(hash) { // "#m=..." (or just the payload) -> { star, text, to } or null when it is not a message we made
  if (typeof hash !== 'string') return null; const m = hash.match(/^#?m=([A-Za-z0-9_-]{1,2400})$/); if (!m) return null;
  try { const o = JSON.parse(fromB64(m[1])); if (!o || o.v !== 1) return null; const star = clean(o.s, MAX_STAR), text = clean(o.t, MAX_TEXT), to = clean(o.n, MAX_TO); return star && text ? { star, text, to } : null; } catch (_) { return null; }
}
