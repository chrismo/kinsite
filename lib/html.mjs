const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' }
export const esc = s => (s || '').replace(/[&<>"']/g, c => ESCAPES[c])

// A plain http(s) URL, leaving trailing punctuation and enclosing quotes or brackets outside.
export const URL_RE = /https?:\/\/[^\s<>"]*[^\s<>".,;:!?)'\]]/

export function linkify(s) {
  let html = '', at = 0
  s ||= ''
  for (const m of s.matchAll(new RegExp(URL_RE, 'g'))) {
    html += `${esc(s.slice(at, m.index))}<a href="${esc(m[0])}">${esc(m[0])}</a>`
    at = m.index + m[0].length
  }
  return html + esc(s.slice(at))
}
