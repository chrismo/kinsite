// What's new: the owner's narrative entries, and the change records stamped at each deploy.
import fs from 'node:fs'
import path from 'node:path'
import { restricted, familyEvents } from './gedcom.mjs'
import { diffTrees, describe, readGedcom } from './diff.mjs'
import { esc, URL_RE } from './html.mjs'
import { redact } from './redact.mjs'
import { outline, TOC_SCRIPT } from './render.mjs'

export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const INLINE = new RegExp(String.raw`\*\*(?!\s)(.+?)(?<!\s)\*\*|\*(?!\s)(.+?)(?<!\s)\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(${URL_RE.source})|@(\w+)@`, 'g')

function inline(s, mention) {
  let html = '', at = 0
  for (const m of s.matchAll(INLINE)) {
    const [all, strong, em, text, href, url, xref] = m
    html += esc(s.slice(at, m.index))
    at = m.index + all.length
    if (strong) html += `<strong>${inline(strong, mention)}</strong>`
    else if (em) html += `<em>${inline(em, mention)}</em>`
    else if (href) html += `<a href="${esc(href)}">${esc(text)}</a>`
    else if (url) html += `<a href="${esc(url)}">${esc(url)}</a>`
    else html += mention(xref) ?? esc(all)
  }
  return html + esc(s.slice(at))
}

// The documented subset: a `# Title` first line, paragraphs, *em*, **strong**, http(s) links and @xref@ mentions.
// mention(id) returns the HTML for a person, or null to leave the mention as written.
export function markdown(text, mention) {
  const lines = redact(text).replace(/\r\n?/g, '\n').split('\n')
  const title = lines[0].match(/^# (.+)/)?.[1].trim()
  const paras = (title ? lines.slice(1) : lines).join('\n').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
  return { title: title ? inline(title, mention) : '', html: paras.map(p => `<p>${inline(p, mention)}</p>`).join('') }
}

const STAMP = /^(\d{4}-\d{2}-\d{2})(?:-(\d+))?\.changes\.json$/

export function readNews(dir) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []
  const entries = new Map(files.filter(f => f.endsWith('.md')).map(f => [f.slice(0, -3), fs.readFileSync(path.join(dir, f), 'utf8')]))
  const order = f => {
    const [, date, n = '1'] = f.match(STAMP)
    return `${date} ${n.padStart(6, '0')}`
  }
  const deploys = files.filter(f => STAMP.test(f)).map(file => {
    try {
      return { entries: [], changes: [], ...JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), file }
    } catch (e) {
      throw new Error(`${path.join(dir, file)}: ${e.message}`)
    }
  }).sort((a, b) => order(b.file).localeCompare(order(a.file)))
  const stamped = new Set(deploys.flatMap(d => d.entries))
  return { entries, deploys, pending: [...entries.keys()].filter(e => !stamped.has(e)) }
}

const localDate = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-')

export function stampNews(config, oldFile, { today = new Date(), log = console.log } = {}) {
  if (!config.news) throw new Error('the config has no "news" directory to stamp')
  const changes = diffTrees(readGedcom(oldFile), readGedcom(config.gedcom))
  const { pending: entries } = readNews(config.news)
  if (!changes.length && !entries.length) {
    log('Nothing to stamp: no changes and no new entries.')
    return null
  }
  const date = localDate(today)
  fs.mkdirSync(config.news, { recursive: true })
  let file = path.join(config.news, `${date}.changes.json`)
  for (let n = 2; fs.existsSync(file); n++) file = path.join(config.news, `${date}-${n}.changes.json`)
  // A citation shares its source record's details; they are not part of the change.
  fs.writeFileSync(file, JSON.stringify({ date, entries, changes }, (k, v) => (k === 'source' ? undefined : v), 2) + '\n')
  log(`Wrote ${path.relative(process.cwd(), file)}: ${count(entries.length, 'entry', 'entries')}, ${count(changes.length, 'change')}`)
  return file
}

// A fact restricted in today's GEDCOM drops out of past entries, and so do its earlier versions. Walking back from
// today, a fact changed to a hidden or restricted version, or removed while restricted, is hidden in older deploys.
const FACT = ['tag', 'type', 'val', 'date', 'phrase', 'plac']
const sameFact = (a, b) => FACT.every(k => (a[k] ?? '') === (b[k] ?? ''))
const FACTS = new Set(['event', 'preferred', 'marriage'])
function unrestricted(deploys, tree) {
  const hidden = new Map()
  const hide = (key, f) => hidden.set(key, [...(hidden.get(key) ?? []), f])
  const isHidden = (key, f) => !!f && !!hidden.get(key)?.some(v => sameFact(v, f))
  const key = r => (r.spouses ? r.fam : r.id)
  for (const [id, p] of tree.indi) for (const e of p.events.filter(restricted)) hide(id, e)
  for (const [id, f] of tree.fam) for (const e of familyEvents(f).filter(restricted)) hide(id, e)
  return deploys.map(d => {
    const kept = d.changes.filter(r => ![r.event, ...(FACTS.has(r.kind) ? [r.from, r.to, r.marr] : [])].some(f => isHidden(key(r), f)))
    for (const r of d.changes) {
      if (r.op === 'added' || !['event', 'marriage'].includes(r.kind)) continue
      const earlier = r.from ?? r.marr, later = r.op === 'changed' ? r.to : earlier
      if (restricted(later) || isHidden(key(r), later)) hide(key(r), earlier)
    }
    return kept
  })
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const longDate = (d, len) => {
  const [y, m, day] = (d ?? '').split('-').map(Number)
  return MONTHS[m - 1] && day ? `${day} ${MONTHS[m - 1].slice(0, len)} ${y}` : d ?? ''
}

// Each deploy's What's new section, and the people it changed or mentioned under this build's rules.
// indi is the built (possibly anonymized) tree; tree is the parsed GEDCOM the records are described against.
export function newsSections(news, indi, tree, config, warn) {
  const shown = id => indi.has(id) && !indi.get(id).private
  const mention = (file, people) => id => {
    const p = indi.get(id)
    if (!p) {
      warn(`news ${file}: @${id}@ is not in the tree`)
      return null
    }
    if (p.private) return 'Private'
    people.add(id)
    return `<a href="${id}.html">${esc(p.name || '(unnamed)')}</a>`
  }
  // The preview, when there is one, is newer than every deploy.
  const all = [news.preview, ...news.deploys].filter(Boolean)
  // People removed since keep the snapshot their newest removal recorded, so older records can still name them.
  const snapshots = all.flatMap(d => d.changes).filter(c => c.kind === 'person' && c.op === 'removed').map(c => [c.id, c.was]).reverse()
  const past = { indi: new Map([...tree.indi, ...snapshots.filter(([id]) => !tree.indi.has(id))]), fam: tree.fam }
  const linked = i => {
    const p = indi.get(i.id), label = shown(i.id) ? redact(`${p.name || '(unnamed)'} (${i.id})`) : null
    const at = label ? i.text.indexOf(label) : -1
    if (at < 0) return esc(i.text)
    return esc(i.text.slice(0, at)) + `<a href="${i.id}.html">${esc(label)}</a>` + esc(i.text.slice(at + label.length))
  }
  const kept = unrestricted(all, tree)
  const sections = all.map((d, n) => {
    const people = new Set()
    const stories = [...d.entries].sort().flatMap(e => {
      if (!news.entries.has(e)) {
        warn(`news ${d.file}: ${e}.md not found`)
        return []
      }
      const { title, html } = markdown(news.entries.get(e), mention(`${e}.md`, people))
      return title || html ? [`<div class=card>${title ? `<h3>${title}</h3>` : ''}${html}</div>`] : []
    })
    const items = describe(kept[n], past, config)
    for (const i of items) if (shown(i.id)) people.add(i.id)
    const pending = d === news.preview
    const anchor = pending ? 'pending' : path.basename(d.file, '.changes.json')
    const list = items.map(i => `<li>${linked(i)}` +
      (i.lines.length ? `<ul>${i.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '') + '</li>').join('')
    const body = stories.join('') + (list ? `<ul class=changes>${list}</ul>` : '')
    const label = esc(pending ? 'Not yet published' : longDate(d.date))
    const self = pending ? '' : `<a class=self href="#${anchor}" aria-label="Link to ${label}">#</a>`
    const heading = `<h2 id=${anchor}>${label}${self}</h2>`
    const html = body ? heading + body : pending ? `${heading}<p class=sub>Nothing yet.</p>` : ''
    // A later deploy on the same day keeps its stamp's ordinal, so the outline's links differ.
    const nth = pending ? undefined : path.basename(d.file).match(STAMP)?.[2]
    const short = esc(pending ? 'Not yet published' : longDate(d.date, 3) + (nth ? ` (${nth})` : ''))
    return { anchor, year: pending ? null : anchor.slice(0, 4), date: d.date, pending, short, html, people }
  })
  const newest = sections.find(s => s.html && !s.pending)?.year
  for (const s of sections) s.page = s.pending || s.year === newest ? LANDING : `whats-new-${s.year}.html`
  return sections
}

const LANDING = 'whats-new.html'

// For each person changed or mentioned: the latest stamped section, and whether the preview has them.
// Sections are newest first.
export function lastUpdated(sections) {
  const updated = new Map()
  for (const s of sections) {
    for (const id of s.people) {
      const u = updated.get(id) ?? {}
      if (s.pending) u.pending = true
      else if (!u.date) Object.assign(u, { page: s.page, anchor: s.anchor, date: longDate(s.date, 3) })
      updated.set(id, u)
    }
  }
  return updated
}

// Sends a link to a deploy that has since moved from the landing page on to its year's page.
const moved = years => `<script>(function(){var Y=${JSON.stringify(years)};function go(){var y=location.hash.slice(1,5);` +
  "if(Y.indexOf(y)>=0)location.replace('whats-new-'+y+'.html'+location.hash);}addEventListener('hashchange',go);go();})();</script>"

// The landing page, then one page per older year, as [file, html].
export function whatsNewPages(sections, r) {
  const shown = sections.filter(s => s.html)
  const pages = [...new Set([LANDING, ...shown.map(s => s.page)])]
  const year = f => shown.find(s => s.page === f && !s.pending)?.year
  const years = here => (pages.length > 1
    ? `<nav class=years aria-label="Years">${pages.map(f => `<a href="${f}"${f === here ? ' aria-current=page' : ''}>${year(f)}</a>`).join('')}</nav>`
    : '')
  return pages.map(f => {
    const title = f === LANDING ? "What's new" : `What's new in ${year(f)}`
    const mine = shown.filter(s => s.page === f)
    const nav = mine.length > 2 ? outline(mine.map(s => ({ id: s.anchor, label: s.short }))) : ''
    return [f, r.page(title, (f === LANDING && pages.length > 1 ? moved(pages.slice(1).map(year)) : '') +
      `<p class=back><a href="index.html">&larr; All people</a></p><h1>${esc(title)}</h1>` + years(f) + nav +
      (mine.map(s => s.html).join('') || '<p class=sub>Nothing yet.</p>') + (nav && TOC_SCRIPT))]
  })
}
