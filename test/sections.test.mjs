// Person page layout (#62): tagged, collapsible sections in a fixed order, folded events, an outline nav.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Renderer } from '../lib/render.mjs'
import { Kin } from '../lib/kin.mjs'

const person = (id, giv, date, extra = {}) => [id, {
  id, giv, surn: 'Wren', name: `${giv} Wren`, sex: '', famc: null, fams: [], parentFams: [],
  birt: date ? { date } : {}, deat: {}, events: [], media: [], notes: [], sources: [], ...extra,
}]

function busy(opts = {}) {
  const indi = new Map([
    person('I1', 'Ada', '1890', {
      fams: ['F2'], famc: 'F1', parentFams: [{ fam: 'F1', pedi: '', phrase: '', stat: '' }],
      events: [
        { tag: 'BIRT', val: '', date: '1890' },
        { tag: 'RESI', val: '', date: '1920', plac: 'Kettleby', notes: ['Lodger'], sources: [
          { title: 'Census', page: 'Sheet 4', text: '', notes: [], media: [{ obje: 'O3', file: 'census.jpg', title: 'Census sheet' }] },
          { title: 'Directory', page: 'p. 9', text: '', notes: [] },
        ] },
        { tag: 'OCCU', val: 'Weaver' },
      ],
      media: [{ obje: 'O1', file: 'ada.jpg', title: 'Ada' }, { obje: 'O2', file: 'card.jpg', title: 'Card', medi: 'CARD' }, { obje: 'O4', file: 'will.pdf', title: 'Will' }],
      notes: ['Kept bees.'],
      sources: [{ title: 'Parish chest', page: '', text: '', notes: [] }],
    }),
    person('I2', 'Bo', '1860', { fams: ['F1'] }),
    person('I3', 'Cy', '1892', { famc: 'F1', parentFams: [{ fam: 'F1', pedi: '', phrase: '', stat: '' }] }),
    person('I4', 'Di', '1888', { fams: ['F2'] }),
    person('I5', 'Ed', '1915', { famc: 'F2', parentFams: [{ fam: 'F2', pedi: '', phrase: '', stat: '' }] }),
  ])
  const fam = new Map([
    ['F1', { id: 'F1', husb: 'I2', wife: null, chil: ['I1', 'I3'], marrs: [], media: [] }],
    ['F2', { id: 'F2', husb: 'I4', wife: 'I1', chil: ['I5'], marrs: [], media: [] }],
  ])
  const copied = new Map(['ada.jpg', 'card.jpg', 'census.jpg', 'will.pdf'].map(f => [f, `media/${f}`]))
  return new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied, ...opts })
}

const sections = html => [...html.matchAll(/<section id=(\w+) class=sec><details open><summary><h2>([^<]+)<\/h2><\/summary>/g)].map(m => [m[1], m[2]])

test('each part of a person page is a section with one heading, in a fixed order', () => {
  const { html } = busy().personPage('I1')
  assert.deepEqual(sections(html), [
    ['tree', 'Family tree'], ['photos', 'Photos'], ['kin', 'Close family'], ['events', 'Life events'],
    ['records', 'Records'], ['notes', 'Notes'], ['descendants', 'Descendants'], ['documents', 'Documents'], ['sources', 'Sources'],
  ])
  assert.equal(html.match(/<h2>/g).length, 9)
  assert.equal(html.match(/<section /g).length, html.match(/<\/section>/g).length)
})

test('parents, spouse and children, and siblings are sub-headings under Close family', () => {
  const { html } = busy().personPage('I1')
  const kin = html.split('<section id=kin ')[1].split('</section>')[0]
  assert.deepEqual([...kin.matchAll(/<h3>(.*?)<\/h3>/g)].map(m => m[1]), ['Parents', 'Spouse &amp; children', 'Siblings'])
})

test('sections with nothing to show are left out', () => {
  const indi = new Map([person('I1', 'Ada', '1890')])
  const { html } = new Renderer({ indi, fam: new Map(), kin: new Kin(indi, new Map(), 'I1'), copied: new Map() }).personPage('I1')
  assert.deepEqual(sections(html).map(s => s[0]), ['tree'])
})

test('an outline nav links each section in order; a page of two sections or fewer has none', () => {
  const { html } = busy().personPage('I1')
  const nav = html.match(/<nav class=toc aria-label="On this page">(.*?)<\/nav>/)[1]
  assert.deepEqual([...nav.matchAll(/<a href="#(\w+)">([^<]+)<\/a>/g)].map(m => [m[1], m[2]]), sections(html))
  assert.ok(html.indexOf('<nav class=toc') < html.indexOf('<section '))
  const indi = new Map([person('I1', 'Ada', '1890')])
  const plain = new Renderer({ indi, fam: new Map(), kin: new Kin(indi, new Map(), 'I1'), copied: new Map() }).personPage('I1').html
  assert.doesNotMatch(plain, /<nav|toc/)
})

test('an event with sources or notes folds to one line that says what it holds', () => {
  const html = busy().personPage('I1').html
  assert.match(html, /<details class="evt fold"><summary><span class="lbl">Residence<\/span> 1920 &middot; Kettleby <span class=more>2 sources · 1 scan · notes<\/span><\/summary><div class=ev>/)
  assert.match(html, /<div class="evt"><span class="lbl">Occupation<\/span> Weaver<\/div>/)
  assert.match(html, /<div class="evt"><span class="lbl">Born<\/span> 1890<\/div>/)
})

test('the fold note follows the citations and notes settings', () => {
  assert.match(busy({ citations: false }).personPage('I1').html, /Kettleby <span class=more>notes<\/span>/)
  assert.match(busy({ notes: false }).personPage('I1').html, /Kettleby <span class=more>2 sources · 1 scan<\/span>/)
  const bare = busy({ citations: false, notes: false }).personPage('I1').html
  assert.match(bare, /<div class="evt"><span class="lbl">Residence<\/span> 1920 &middot; Kettleby<\/div>/)
  assert.doesNotMatch(bare, /class=all/)
})

test('a Show all sources button, hidden until the script runs, opens and closes every folded event', () => {
  const html = busy().personPage('I1').html
  assert.match(html, /<section id=events class=sec><details open><summary><h2>Life events<\/h2><\/summary><button type=button class=all aria-pressed=false hidden>Show all sources<\/button>/)
  const { B, folds } = run(html)
  assert.equal(B.hidden, false)
  B.h.click()
  assert.ok(folds.every(d => d.open))
  assert.equal(B.textContent, 'Hide all sources')
  assert.equal(B.getAttribute('aria-pressed'), 'true')
  B.h.click()
  assert.ok(folds.every(d => !d.open))
  assert.equal(B.textContent, 'Show all sources')
})

test('the outline marks the section in view, and following a link or a #hash opens a folded section', () => {
  const html = busy().personPage('I1').html
  assert.deepEqual(run(html, { tops: { tree: -900, photos: -500, kin: 100, events: 600 } }).on(), ['kin'])
  const page = run(html, { hash: '#notes', tops: { tree: -900, photos: -500, kin: 100, events: 600 } })
  assert.ok(page.secs.notes.open, 'a hash on load opens its section')
  page.secs.kin.open = false
  page.links.find(a => a.href === '#kin').h.click()
  assert.ok(page.secs.kin.open)
  page.secs.sources.open = false
  page.loc.hash = '#sources'
  page.win.hashchange()
  assert.ok(page.secs.sources.open)
  page.loc.hash = '#not a selector>'
  assert.doesNotThrow(() => page.win.hashchange())
})

test('at the bottom of the page the outline marks the last section, even a short one', () => {
  const html = busy().personPage('I1').html
  const ids = sections(html).map(s => s[0])
  const last = ids.at(-1), before = ids.at(-2)
  const page = run(html, { tops: { [before]: 100, [last]: 700 } })
  assert.deepEqual(page.on(), [before], 'away from the bottom, the section past 30% of the window')
  page.doc.bottom = 1000
  page.win.scroll()
  assert.deepEqual(page.on(), [last], 'scrolled all the way down')
  page.doc.bottom = 1300
  page.win.scroll()
  assert.deepEqual(page.on(), [before], 'part way into the last screenful, the line has only moved part way')
})

test('at the top of a short page the outline marks the first section in view, not one lower down', () => {
  const html = busy().personPage('I1').html
  const page = run(html, { tops: { tree: 60, photos: 500, kin: 900 }, doc: { height: 1200, bottom: 1200 } })
  assert.deepEqual(page.on(), ['tree'])
})

test('a followed link stays marked until the reader scrolls again after the jump', () => {
  const html = busy().personPage('I1').html
  const ids = sections(html).map(s => s[0])
  const last = ids.at(-1), before = ids.at(-2)
  const page = run(html, { tops: { [before]: 2000, [last]: 2300 } })
  page.links.find(a => a.href === `#${before}`).h.click()
  assert.deepEqual(page.on(), [before], 'marked straight away')
  Object.assign(page.tops, { [before]: 90, [last]: 390 })
  page.doc.bottom = 1000
  page.win.scroll()
  page.settle()
  assert.deepEqual(page.on(), [before], 'the page cannot scroll far enough to bring it to the line')
  Object.assign(page.tops, { [ids.at(-3)]: 100, [before]: 700, [last]: 1000 })
  page.doc.bottom = 1610
  page.win.scroll()
  assert.deepEqual(page.on(), [ids.at(-3)], 'scrolling again goes back to the usual rule, though it is still on screen')
})

test('a #hash on load is marked until the reader scrolls', () => {
  const html = busy().personPage('I1').html
  const page = run(html, { hash: '#notes', tops: { kin: -800, notes: 90, sources: 200 } })
  assert.deepEqual(page.on(), ['notes'])
  page.settle()
  page.win.scroll()
  assert.deepEqual(page.on(), ['sources'])
})

test('a margin outline too long for the window scrolls itself to keep the marked link in view', () => {
  const html = busy().personPage('I1').html
  const ids = sections(html).map(s => s[0])
  const page = run(html, { tops: { tree: -900 }, nav: { top: 100, height: 60 } })
  assert.deepEqual(page.on(), ['tree'])
  assert.equal(page.nav.scrollTop, 0, 'the first link is already in view')
  page.tops[ids[4]] = 100
  page.win.scroll()
  assert.equal(page.nav.scrollTop, 90, 'scrolled down just far enough to show the fifth link')
  page.nav.scrollTop = 0
  page.win.scroll()
  assert.equal(page.nav.scrollTop, 0, 'the reader can scroll the outline while the mark stays put')
  page.tops[ids[4]] = 2000
  page.nav.scrollTop = 200
  page.win.scroll()
  assert.equal(page.nav.scrollTop, 0, 'scrolled back up to the first link')
})

test('on a page with the Show all sources button but no outline, the script still runs', () => {
  const { B } = run(busy().personPage('I1').html, { noOutline: true })
  assert.equal(B.hidden, false)
})

test('a #hash to a citation opens its folded event, scrolls to it, and marks it', () => {
  const html = busy().personPage('I1').html
  const page = run(html, { hash: '#cite-1-1' })
  assert.ok(page.folds[0].open, 'the folded event opens')
  assert.ok(page.secs.events.open)
  const t = page.target('cite-1-1')
  assert.equal(t.scrolled, 1, 'scrolled to, since it was hidden when the browser jumped')
  assert.ok(t.cls.has('hit'))
})

test('following a citation number or a back-link opens a closed section or fold on the way and marks where it lands', () => {
  const html = busy().personPage('I1').html
  const page = run(html)
  page.secs.sources.open = false
  page.jumps.find(a => a.href === '#src-1').h.click()
  assert.ok(page.secs.sources.open, 'the Sources section opens before the browser jumps')
  assert.equal(page.target('src-1').hits, 1)
  assert.equal(page.target('src-1').scrolled, 0, 'the browser does the jump')
  page.jumps.find(a => a.href === '#cite-1-1').h.click()
  assert.ok(page.folds[0].open)
  page.loc.hash = '#cite-1-1'
  page.win.hashchange()
  assert.equal(page.target('cite-1-1').scrolled, 0, 'nothing was closed, so no extra scroll')
  assert.equal(page.target('cite-1-1').hits, 2, 'marked again')
  page.loc.hash = '#src-none'
  assert.doesNotThrow(() => page.win.hashchange())
  page.loc.hash = '#zoom'
  page.win.hashchange()
  assert.equal(page.target('zoom').hits, 0, 'only citations and sources are marked')
})

// Runs the page's outline script against a small stand-in for the DOM.
// doc is the page's own box: height, and bottom (how far the page runs below the top of the window).
// nav is the outline's box; each link in it is 30px tall.
function run(html, { hash = '', tops = {}, doc = { height: 10000, bottom: 5000 }, nav: box = { top: 0, height: 10000 }, noOutline = false } = {}) {
  const script = [...html.matchAll(/<script>([^]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('nav.toc'))
  assert.ok(script, 'the page has the outline script')
  const ids = sections(html).map(s => s[0])
  const el = (props = {}) => { const h = {}; return { h, ...props, addEventListener: (t, f) => { h[t] = f } } }
  const secs = Object.fromEntries(ids.map(id => [id, { tagName: 'DETAILS', open: true, parentElement: { tagName: 'SECTION', parentElement: null } }]))
  const sectionEl = id => ({ getBoundingClientRect: () => ({ top: tops[id] ?? 2000 }), querySelector: s => (s === 'details' ? secs[id] : null) })
  const nav = { scrollTop: 0, getBoundingClientRect: () => ({ top: box.top, bottom: box.top + box.height }) }
  const linkBox = i => { const top = box.top + 30 * i - nav.scrollTop; return { top, bottom: top + 30 } }
  const links = ids.map((id, i) => el({ href: `#${id}`, on: false, parentNode: nav, getBoundingClientRect: () => linkBox(i), getAttribute: () => `#${id}`, classList: { toggle(c, v) { if (c === 'on') links.find(a => a.href === `#${id}`).on = v } } }))
  const attrs = { 'aria-pressed': 'false' }
  const B = el({ hidden: true, textContent: 'Show all sources', getAttribute: k => attrs[k], setAttribute: (k, v) => { attrs[k] = String(v) } })
  const folds = (html.match(/<details class="evt fold">/g) ?? []).map(() => ({ tagName: 'DETAILS', open: false, parentElement: { tagName: 'DIV', parentElement: secs.events } }))
  // A citation sits in the first folded event; a source in the Sources section.
  const targets = {}, target = id => (targets[id] ??= {
    hits: 0, scrolled: 0, cls: new Set(), parentElement: { tagName: 'DIV', parentElement: id.startsWith('cite-') ? folds[0] : secs.sources },
    classList: { add(c) { if (c === 'hit') targets[id].hits++; targets[id].cls.add(c) }, remove(c) { targets[id].cls.delete(c) } },
    scrollIntoView() { targets[id].scrolled++ },
    querySelector: () => null,
  })
  const jumps = [...html.matchAll(/<a (?:class=cn )?href="#((?:src|cite)-[\w-]+)"/g)].map(m => el({ href: `#${m[1]}`, getAttribute: () => `#${m[1]}` }))
  const win = {}, loc = { hash }, timers = new Map()
  let n = 0
  const setTimeout = f => (timers.set(++n, f), n), clearTimeout = t => timers.delete(t)
  const settle = () => { for (const [t, f] of [...timers]) { timers.delete(t); f() } }
  new Function('document', 'addEventListener', 'location', 'innerHeight', 'setTimeout', 'clearTimeout', script)({
    querySelectorAll: s => (s === 'nav.toc a' ? (noOutline ? [] : links) : s === 'details.fold' ? folds : s === 'a.cn,.uses a' ? jumps : []),
    querySelector: s => (s === 'button.all' && html.includes('class=all') ? B : null),
    getElementById: id => (ids.includes(id) ? sectionEl(id) : /^((src|cite)-\d|zoom$)/.test(id) ? target(id) : null),
    documentElement: { getBoundingClientRect: () => doc },
  }, (t, f) => { win[t] = f }, loc, 1000, setTimeout, clearTimeout)
  const on = () => links.filter(a => a.on).map(a => a.href.slice(1))
  return { B, folds, secs, links, nav, win, loc, on, tops, doc, settle, target, jumps }
}

test('life events run in date order between births and deaths; undated ones come last among them', () => {
  const r = new Renderer({})
  const html = r.eventsHtml({ events: [
    { tag: 'DEAT', val: '', date: '1960' },
    { tag: 'OCCU', val: 'Weaver' },
    { tag: 'RESI', val: '', date: 'FROM 1940 TO 1950' },
    { tag: 'EVEN', val: 'Enlisted', type: 'Military', date: '1918' },
    { tag: 'RESI', val: '', date: '1920' },
    { tag: 'BIRT', val: '', date: '1890' },
    { tag: 'EMIG', val: '', date: 'ABT 1920' },
  ] })
  assert.deepEqual(html.split('</div>').filter(Boolean).map(d => d.replace(/<[^>]+>/g, '')), [
    'Born 1890', 'Military Enlisted &middot; 1918', 'Residence 1920', 'Emigrated about 1920',
    'Residence 1940 – 1950', 'Occupation Weaver', 'Died 1960',
  ])
})
