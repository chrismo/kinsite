const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' }
export const esc = s => (s || '').replace(/[&<>"']/g, c => ESCAPES[c])

// A plain http(s) URL, leaving trailing punctuation and enclosing quotes or brackets outside;
// parentheses stay in only as a pair the URL opens and closes, as in Wikipedia's Foo_(bar).
export const URL_RE = /https?:\/\/(?:[^\s<>"()]|\([^\s<>"()]*\))*(?:[^\s<>"().,;:!?'\]]|\([^\s<>"()]*\))/

// clean (redact, for the site) runs on each piece; a URL it changes is no longer the URL, so it isn't linked.
export function linkify(s, clean = x => x) {
  let html = '', at = 0
  s ||= ''
  for (const m of s.matchAll(new RegExp(URL_RE, 'g'))) {
    const url = clean(m[0])
    html += esc(clean(s.slice(at, m.index))) + (url === m[0] ? `<a href="${esc(url)}">${esc(url)}</a>` : esc(url))
    at = m.index + m[0].length
  }
  return html + esc(clean(s.slice(at)))
}
