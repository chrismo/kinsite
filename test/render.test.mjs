import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esc, yr, life, when, Renderer } from '../lib/render.mjs'
import { CSS } from '../lib/css.mjs'
import { Kin } from '../lib/kin.mjs'
import { anonymize } from '../lib/living.mjs'
import { CONTACT } from '../lib/redact.mjs'

test('esc matches Python html.escape', () => {
  assert.equal(esc(`<a href="x">Salt & Pepper's</a>`),
    '&lt;a href=&quot;x&quot;&gt;Salt &amp; Pepper&#x27;s&lt;/a&gt;')
  assert.equal(esc(null), '')
  assert.equal(esc(undefined), '')
})

test('yr takes the first four-digit run', () => {
  assert.equal(yr('BET 3 SEP 2061 AND 9 OCT 2062'), '2061')
  assert.equal(yr('ABT 190'), '')
  assert.equal(yr(undefined), '')
})

test('life joins birth and death years', () => {
  assert.equal(life({ birt: { date: '1890' }, deat: { date: '4 MAR 1960' } }), '1890–1960')
  assert.equal(life({ birt: {}, deat: { date: '1960' } }), '–1960')
  assert.equal(life({ birt: {}, deat: {} }), '')
  assert.equal(life({ birt: { date: '1890', resn: 'PRIVACY' }, deat: { date: '1960' } }), '–1960')
})

test('when shows the date, its phrase in parentheses, or the phrase alone', () => {
  assert.equal(when({ date: '17 FEB 2058', phrase: 'day smudged' }), '17 FEB 2058 (day smudged)')
  assert.equal(when({ date: '', phrase: 'about 1960' }), 'about 1960')
  assert.equal(when({ date: '1960' }), '1960')
  assert.equal(when({}), '')
})

test('when spells out GEDCOM ranges and qualifiers', () => {
  assert.equal(when({ date: 'BET 2071 AND 2072', phrase: '2071/72' }), '2071 – 2072')
  assert.equal(when({ date: 'BET 2083 AND 2084', phrase: '2083/4' }), '2083 – 2084')
  assert.equal(when({ date: 'FEB 2089', phrase: 'FEB 2088/89' }), 'FEB 2089 (FEB 2088/89)')
  assert.equal(when({ date: '', phrase: '2077/78' }), '2077/78')
  assert.equal(when({ date: 'BET 3 SEP 2061 AND 9 SEP 2061' }), '3 SEP 2061 – 9 SEP 2061')
  assert.equal(when({ date: 'FROM 2052 TO 2069' }), '2052 – 2069')
  assert.equal(when({ date: 'FROM 2066', phrase: 'still ongoing' }), 'from 2066 (still ongoing)')
  assert.equal(when({ date: 'TO 1950' }), 'to 1950')
  assert.equal(when({ date: 'ABT 1890' }), 'about 1890')
  assert.equal(when({ date: 'BEF 1900' }), 'before 1900')
  assert.equal(when({ date: 'AFT 1900' }), 'after 1900')
  assert.equal(when({ date: 'CAL 1850' }), 'calculated 1850')
  assert.equal(when({ date: 'EST 1850' }), 'estimated 1850')
  assert.equal(when({ date: '6 JUN 2047' }), '6 JUN 2047')
})

test('eventsHtml orders birth, baptism, other events by year, then death and burial; an EVEN of type Living reads Residence', () => {
  const r = new Renderer({})
  const html = r.eventsHtml({ events: [
    { tag: 'BURI', val: '', plac: 'Saltmere churchyard' },
    { tag: 'RESI', val: 'Rooms above the bakery', date: '1900' },
    { tag: 'DEAT', val: 'Y' },
    { tag: 'EVEN', val: 'Blue ribbon', type: 'Harvest show' },
    { tag: 'EVEN', val: '', type: 'Living', date: '1970' },
    { tag: 'CHR', val: '', date: '1891' },
    { tag: 'BIRT', val: '', date: '1890', plac: 'Marrowby, QX, ' },
    { tag: 'OCCU', val: 'Wheelwright' },
    { tag: 'EMIG', val: '', date: '1880' },
  ] })
  const lines = html.split('</div>').filter(Boolean).map(d => d.replace(/<[^>]+>/g, ''))
  assert.deepEqual(lines, [
    'Born 1890 &middot; Marrowby, QX',
    'Christened 1891',
    'Emigrated 1880',
    'Residence Rooms above the bakery &middot; 1900',
    'Residence 1970',
    'Harvest show Blue ribbon',
    'Occupation Wheelwright',
    'Died date unknown',
    'Buried Saltmere churchyard',
  ])
})

test('evtHtml filters street addresses from places and contact details from payloads', () => {
  const r = new Renderer({})
  const text = e => r.evtHtml('Residence', e).replace(/<[^>]+>/g, '')
  assert.equal(text({ tag: 'RESI', val: '', plac: '12 Lantern Ave, Marrowby, QX' }), 'Residence Marrowby, QX')
  assert.equal(text({ tag: 'RESI', val: 'call 555-555-0142' }), 'Residence call [phone]')
})

test('events and marriages restricted with RESN PRIVACY or CONFIDENTIAL are not shown', () => {
  const r = new Renderer({})
  assert.equal(r.eventsHtml({ events: [
    { tag: 'OCCU', val: 'Ferryman', resn: 'CONFIDENTIAL, LOCKED' },
    { tag: 'BURI', val: '', resn: 'PRIVACY', plac: 'Quietbrook' },
    { tag: 'DEAT', val: '', resn: 'LOCKED', date: '1960' },
    { tag: 'CHR', val: '', resn: 'privacy', date: '1891' },
    { tag: 'EVEN', val: '', resn: 'NOTPRIVACY', date: '1900' },
  ] }).replace(/<[^>]+>/g, ''), 'Event 1900Died 1960')
  assert.equal(when({ resn: 'PRIVACY', date: '1915' }), '1915')
  assert.equal(r.marriageHtml([{ resn: 'PRIVACY', date: '1915', plac: 'Marrowby' }]), '')
  assert.equal(r.marriageHtml([{ date: '1915', plac: 'Marrowby' }]), ' <span class=yr>(m. 1915 Marrowby)</span>')
})

test('a place or payload of just "?" is hidden; a birth or death with nothing to show reads date unknown, other events are dropped', () => {
  const r = new Renderer({})
  const text = (label, e) => r.evtHtml(label, e).replace(/<[^>]+>/g, '')
  assert.equal(text('Died', { tag: 'DEAT', val: '', plac: '?' }), 'Died date unknown')
  assert.equal(text('Born', { tag: 'BIRT', val: '', date: '1890', plac: ' ? ' }), 'Born 1890')
  assert.equal(text('Born', { tag: 'BIRT', val: '' }), 'Born date unknown')
  assert.equal(text('Buried', { tag: 'BURI', val: '' }), '')
  assert.equal(text('Residence', { tag: 'RESI', val: '?' }), '')
  assert.equal(text('Died', { tag: 'DEAT', val: '', plac: 'Tansy Shire, Westmarch ?' }), 'Died Tansy Shire, Westmarch ?')
  assert.equal(r.marriageHtml([{ plac: '?' }]), '')
  assert.equal(r.marriageHtml([{ date: '1910', plac: '?' }]), ' <span class=yr>(m. 1910)</span>')
})

const person = (id, giv, date, famc = null, fams = []) => [id, {
  id, giv, surn: 'Zed', name: `${giv} Zed`, sex: '', famc, fams,
  birt: date ? { date } : {}, deat: {}, events: [], media: [], notes: [],
}]

test('personPage lists siblings, children and descendants by birth year, undated last', () => {
  const indi = new Map([
    person('I1', 'Ash', '1950', 'F1', ['F2']), person('I2', 'Bay', '1960', 'F1'),
    person('I3', 'Cal', 'ABT 1940', 'F1'), person('I4', 'Dee', '', 'F1'),
    person('I5', 'Eli', '1980', 'F2', ['F3']), person('I6', 'Fen', '1975', 'F2'),
    person('I8', 'Gus', '2005', 'F3'), person('I9', 'Hal', '2001', 'F3'),
  ])
  const fam = new Map([
    ['F1', { id: 'F1', husb: null, wife: null, chil: ['I2', 'I1', 'I4', 'I3'], marrs: [] }],
    ['F2', { id: 'F2', husb: 'I1', wife: null, chil: ['I5', 'I6'], marrs: [] }],
    ['F3', { id: 'F3', husb: 'I5', wife: null, chil: ['I8', 'I9'], marrs: [] }],
  ])
  const kin = new Kin(indi, fam, 'I1')
  const { html } = new Renderer({ indi, fam, kin, copied: new Map() }).personPage('I1')
  const names = section => html.split(section)[1].split(/<h[23]>/)[0].match(/>[A-Z][a-z]+ Zed</g).map(s => s.slice(1, -1))
  assert.deepEqual(names('<h3>Siblings</h3>'), ['Cal Zed', 'Bay Zed', 'Dee Zed'])
  assert.deepEqual(names('<h3>Spouse &amp; children</h3>'), ['Fen Zed', 'Eli Zed'])
  assert.deepEqual(names('<h2>Descendants</h2>'), ['Fen Zed', 'Eli Zed', 'Hal Zed', 'Gus Zed'])
})

test('personPage puts the chart before the photos and facts, whatever their length', () => {
  const [id, p] = person('I1', 'Ash', '1950')
  p.events = [{ tag: 'OCCU', val: 'Wheelwright' }]
  p.media = [{ file: 'ash.jpg', title: 'Ash at the fair' }]
  const indi = new Map([[id, p]])
  const kin = new Kin(indi, new Map(), 'I1')
  const copied = new Map([['ash.jpg', 'photos/ash.jpg']])
  const { html } = new Renderer({ indi, fam: new Map(), kin, copied }).personPage('I1')
  const chart = html.indexOf('<h2>Family tree</h2>')
  assert.ok(chart > 0)
  assert.ok(html.indexOf('class="photos"') > chart)
  assert.ok(html.indexOf('class=card') > chart)
})

test('a cropped photo shows just its region, linked to the whole image and captioned by the photo and the link', () => {
  const [id, p] = person('I1', 'Ash', '1950')
  p.media = [
    { file: 'picnic.png', title: 'The picnic', caption: 'Second from left', crop: { left: 250, top: 100, width: 200, height: 300 } },
    { file: 'picnic.png', title: 'The picnic', crop: { left: 5000 } },
    { file: 'odd.png', title: 'Unknown size', crop: { left: 10, width: 20, height: 20 } },
  ]
  const indi = new Map([[id, p]])
  const copied = new Map([['picnic.png', 'media/picnic.png'], ['odd.png', 'media/odd.png']])
  const sizes = new Map([['picnic.png', { width: 1000, height: 600 }]])
  const { html } = new Renderer({ indi, fam: new Map(), kin: new Kin(indi, new Map(), 'I1'), copied, sizes }).personPage('I1')
  const figures = html.match(/<figure>.*?<\/figure>/g).map(f => f.replace(/<svg [^]*?<\/svg>/, '<svg>'))
  const tab = '<a class=tab href="media/picnic.png" target=_blank rel=noopener aria-label="Open in new tab" title="Open in new tab"><svg></a>'
  assert.equal(figures[0], '<figure><div class=pic style="width:min(100%,173px)"><a class="crop zoom" href="media/picnic.png" style="aspect-ratio:200/300">' +
    `<img src="media/picnic.png" alt="Ash Zed in The picnic" style="width:500%;left:-125%;top:-33.333%"></a>${tab}</div>` +
    '<figcaption>The picnic<span class=cn>Second from left</span></figcaption></figure>')
  assert.equal(figures[1], `<figure><div class=pic><a class=zoom href="media/picnic.png"><img src="media/picnic.png" alt="The picnic"></a>${tab}</div>` +
    '<figcaption>The picnic</figcaption></figure>')
  assert.match(figures[2], /^<figure><div class=pic><a class=zoom href="media\/odd.png"><img src="media\/odd.png" alt="Unknown size"><\/a>/)
})

const picnic = (crop, caption) => ({ obje: 'O7', file: 'picnic.png', title: 'The picnic', ...(caption && { caption }), ...(crop && { crop }) })
function picnicSite() {
  const indi = new Map([
    person('I1', 'Ash', '1950'), person('I2', 'Bay', '1955'), person('I3', 'Cal', '1960'), person('I4', 'Dee', '1965'),
    person('I5', 'Eli', '1970'), person('I6', 'Fay', '1975'),
  ])
  indi.get('I1').media = [picnic({ left: 600, top: 100, width: 200, height: 300 }, 'Right, in the hat (unconfirmed)')]
  indi.get('I2').media = [picnic({ left: 100, top: 150, width: 150, height: 300 })]
  indi.get('I3').media = [picnic()]
  indi.get('I4').media = [picnic({ left: 5000 })]
  indi.get('I5').media = [{ obje: 'O8', file: 'eli.png', title: 'Eli alone' }]
  indi.get('I6').media = [{ obje: 'O9', file: 'fay.png', title: 'Fay, cropped', crop: { left: 10, top: 10, width: 50, height: 50 } }]
  const copied = new Map([['picnic.png', 'media/picnic.png'], ['eli.png', 'media/eli.png'], ['fay.png', 'media/fay.png']])
  const sizes = new Map([['picnic.png', { width: 1000, height: 600 }], ['fay.png', { width: 100, height: 100 }]])
  return new Renderer({ indi, fam: new Map(), kin: new Kin(indi, new Map(), 'I1'), copied, sizes })
}

test('a photo gets its own page when two or more people share it, or anyone has a crop of it', () => {
  assert.deepEqual([...picnicSite().photos.keys()], ['O7', 'O9'])
})

test("a shared photo's thumbnail links to its photo page; a photo of one person still links to the file", () => {
  const r = picnicSite()
  assert.match(r.personPage('I1').html, /<figure><div class=pic [^>]*><a class=crop href="O7.html" /)
  assert.match(r.personPage('I3').html, /<figure><div class=pic><a href="O7.html"><img src="media\/picnic.png"/)
  assert.match(r.personPage('I5').html, /<figure><div class=pic><a class=zoom href="media\/eli.png">/)
})

test("every thumbnail has a new-tab icon in its upper right that opens the image file, even one linking to its photo page", () => {
  const r = picnicSite()
  for (const [pid, file] of [['I1', 'picnic'], ['I3', 'picnic'], ['I5', 'eli']]) {
    assert.match(r.personPage(pid).html, new RegExp(`</a><a class=tab href="media/${file}.png" target=_blank rel=noopener aria-label="Open in new tab" title="Open in new tab"><svg [^]*?</svg></a></div><figcaption>`))
  }
  assert.match(CSS, /\.photos \.pic\{[^}]*position:relative/)
  assert.match(CSS, /\n\.tab\{position:absolute;top:6px;right:6px;[^}]*background:rgba\(0,0,0,\.35\)/, 'see-through, to hide less of the photo')
})

test('a photo page outlines each placed person, numbered left to right, and lists who is not yet placed', () => {
  const html = picnicSite().photoPage('O7')
  assert.match(html, /<title>The picnic<\/title>/)
  assert.match(html, /<h1>The picnic<\/h1>/)
  assert.match(html, /<div class=stage><a class=zoom href="media\/picnic.png"><img src="media\/picnic.png" alt="The picnic"><\/a>/)
  const boxes = html.match(/<a class="who[^"]*" href="I\d.html"[^>]*>.*?<\/a>/g)
  assert.deepEqual(boxes, [
    '<a class="who" href="I2.html" style="left:10%;top:25%;width:15%;height:50%"><b>1</b><span>Bay Zed</span></a>',
    '<a class="who r" href="I1.html" style="left:60%;top:16.667%;width:20%;height:50%"><b>2</b><span>Ash Zed · Right, in the hat (unconfirmed)</span></a>',
  ])
  const placed = html.match(/<ol class=placed>(.*?)<\/ol>/)[1]
  assert.equal(placed, '<li><a href="I2.html">Bay Zed</a> <span class=yr>(1955–)</span></li>' +
    '<li><a href="I1.html">Ash Zed</a> <span class=yr>(1950–)</span> <span class=cn>Right, in the hat (unconfirmed)</span></li>')
  const unplaced = html.match(/<h2>Also in this photo \(not yet placed\)<\/h2><ul class=rel>(.*?)<\/ul>/)[1]
  assert.equal(unplaced, '<li><a href="I3.html">Cal Zed</a> <span class=yr>(1960–)</span></li>' +
    '<li><a href="I4.html">Dee Zed</a> <span class=yr>(1965–)</span></li>')
})

test('a photo page with outlines has a checked box under the photo that hides them all when unticked', () => {
  const html = picnicSite().photoPage('O7')
  assert.match(html, /<\/div><label class=outlines><input type=checkbox checked> Show outlines<\/label><h2>In this photo/)
  assert.match(CSS, /\.stage:has\(\+ \.outlines input:not\(:checked\)\) a\.who:not\(\.on\)\{display:none\}/)
  const r = picnicSite()
  r.sizes.delete('picnic.png')
  assert.doesNotMatch(r.photoPage('O7'), /class=outlines/)
})

test('hovering a name in "In this photo" lights its outline, and hovering an outline lights its name', () => {
  const html = picnicSite().photoPage('O7')
  const fake = () => {
    const on = new Set(), h = {}
    return { on, h, classList: { toggle: (c, v) => v ? on.add(c) : on.delete(c) }, addEventListener: (t, f) => { h[t] = f } }
  }
  const W = [fake(), fake()], P = [fake(), fake()], win = {}
  const all = { '.stage a.who': W, 'ol.placed li': P }
  new Function('document', 'addEventListener', html.match(/<script>([^]*?)<\/script>/)[1])(
    { querySelectorAll: sel => all[sel] }, (t, f) => { win[t] = f })
  const lit = () => [...W, ...P].map(e => +e.on.has('on')).join('')
  P[1].h.mouseenter()
  assert.equal(lit(), '0101')
  P[1].h.mouseleave()
  assert.equal(lit(), '0000')
  W[0].h.mouseenter()
  assert.equal(lit(), '1010')
  P[0].h.focusin({ target: { matches: () => true } })
  win.pageshow()
  assert.equal(lit(), '0000', 'Back to a page left mid-hover starts with nothing lit')
  P[1].h.focusin({ target: { matches: sel => sel !== ':focus-visible' } })
  assert.equal(lit(), '0000', 'a mouse click focusing a name does not light it')
  P[1].h.focusin({ target: { matches: sel => sel === ':focus-visible' } })
  assert.equal(lit(), '0101')
  P[1].h.focusout()
  assert.equal(lit(), '0000')
  assert.match(CSS, /\.stage a\.who\.on span[,{]/)
  assert.match(CSS, /\.stage:has\(\+ \.outlines input:not\(:checked\)\) a\.who:not\(\.on\)\{display:none\}/)
  assert.match(CSS, /ol\.placed li\.on\{/)
})

test('a photo page without a readable size lists everyone as not yet placed', () => {
  const r = picnicSite()
  r.sizes.delete('picnic.png')
  const html = r.photoPage('O7')
  assert.doesNotMatch(html, /class="who|<ol class=placed>/)
  assert.equal(html.match(/<h2>Also in this photo \(not yet placed\)<\/h2><ul class=rel>(.*?)<\/ul>/)[1].match(/<li>/g).length, 4)
})

test('a photo shared with a living person gets no page under anonymizeLiving', () => {
  const r = picnicSite()
  const indi = new Map(r.indi)
  indi.set('I7', { ...person('I7', 'Gus', '2010')[1], media: [picnic({ left: 0, width: 10, height: 10 })] })
  const a = anonymize(indi, new Map(), 2090)
  const { photos } = new Renderer({ ...r, indi: a.indi, kin: new Kin(a.indi, new Map(), 'I1') })
  assert.deepEqual([...photos.keys()], ['O9'])
})

test('indexPage marks people with photos and offers a photos-only filter', () => {
  const p = (id, giv, media = []) => ({ id, giv, surn: 'Thistle', name: `${giv} Thistle`, media, birt: {}, deat: {} })
  const indi = new Map([
    ['I1', p('I1', 'Ada', [{ file: 'a.jpg', title: 'Ada' }])],
    ['I2', p('I2', 'Bram', [{ file: 'lost.jpg', title: 'Bram' }])],
    ['I3', p('I3', 'Cy', [{ file: 'cy.pdf', title: 'letter' }])],
  ])
  const copied = new Map([['a.jpg', 'media/a.jpg'], ['cy.pdf', 'media/cy.pdf']])
  const kin = { primary: null, parentsOf: () => [null, null] }
  const html = new Renderer({ indi, fam: new Map(), kin, copied }).indexPage()
  const items = html.match(/<li [^]*?<\/li>/g)
  assert.match(items[0], /data-photo/)
  assert.match(items[0], /class=cam/)
  for (const li of items.slice(1)) assert.doesNotMatch(li, /data-photo|class=cam/)
  assert.match(html, /1 with photos/)
  assert.match(html, /<input type=checkbox id=photos>/)
})

test('title and source come from the caller; neither is baked in', () => {
  const indi = new Map([person('I1', 'Ash', '1950')])
  const kin = new Kin(indi, new Map(), 'I1')
  const r = new Renderer({ indi, fam: new Map(), kin, copied: new Map(), title: 'The Zed Family', source: 'zed.ged' })
  const index = r.indexPage()
  assert.match(index, /<title>The Zed Family<\/title>/)
  assert.match(index, /<h1>The Zed Family<\/h1>/)
  assert.match(index, /<footer>Generated from <code>zed\.ged<\/code> by <a href="[^"]+">kinsite<\/a> /)
  assert.match(r.personPage('I1').html, /<code>zed\.ged<\/code>/)

  const bare = new Renderer({ indi, fam: new Map(), kin, copied: new Map() }).indexPage()
  assert.match(bare, /<h1>Family Tree<\/h1>/)
  assert.match(bare, /<footer>Generated by <a href="[^"]+">kinsite<\/a> /)
})

test('escapes a title and source that contain markup', () => {
  const indi = new Map([person('I1', 'Ash', '1950')])
  const kin = new Kin(indi, new Map(), 'I1')
  const html = new Renderer({ indi, fam: new Map(), kin, copied: new Map(), title: 'A & <B>', source: '<x>.ged' }).indexPage()
  assert.match(html, /<h1>A &amp; &lt;B&gt;<\/h1>/)
  assert.match(html, /<code>&lt;x&gt;\.ged<\/code>/)
})

test('the footer links to the kinsite project', () => {
  const indi = new Map([person('I1', 'Ash', '1950')])
  const r = new Renderer({ indi, fam: new Map(), kin: new Kin(indi, new Map(), 'I1'), copied: new Map() })
  for (const html of [r.indexPage(), r.personPage('I1').html]) {
    assert.match(html, /by <a href="https:\/\/github\.com\/chrismo\/kinsite">kinsite<\/a>/)
  }
})

const sortedIndex = () => {
  const p = (id, giv, date, resn) => ({ id, giv, surn: 'Thistle', name: `${giv} Thistle`, media: [], birt: { date, resn }, deat: {} })
  const indi = new Map([
    ['I1', p('I1', 'Ada', '1900')],
    ['I2', p('I2', 'Bram', undefined)],
    ['I3', p('I3', 'Cy', 'ABT 1850')],
    ['I4', p('I4', 'Dot', 'ABT 190')],
    ['I5', p('I5', 'Eli', '1900')],
    ['I6', p('I6', 'Fay', '1800', 'PRIVACY')],
  ])
  const kin = { primary: null, parentsOf: () => [null, null] }
  return new Renderer({ indi, fam: new Map(), kin, copied: new Map() }).indexPage()
}
const given = li => li.match(/Thistle, (\w+)</)[1]

test('indexPage lists people A-Z by default, with birth years and a JS-only sort-by menu', () => {
  const html = sortedIndex()
  const items = html.match(/<li [^]*?<\/li>/g)
  assert.deepEqual(items.map(given), ['Ada', 'Bram', 'Cy', 'Dot', 'Eli', 'Fay'])
  assert.match(items[2], /^<li data-n="cy thistle" data-b=1850>/)
  for (const i of [1, 3, 5]) assert.doesNotMatch(items[i], /data-b/)
  assert.match(html, /<label id=sortby hidden>Sort by <select id=sort>/)
  assert.deepEqual([...html.matchAll(/<option value=(\w+)( selected)?>([^<]*)</g)].map(m => [m[1], !!m[2], m[3]]), [
    ['name', true, 'Name (A–Z)'], ['old', false, 'Birth year, oldest first'], ['new', false, 'Birth year, newest first']])
})

test('the sort-by menu reorders by name, oldest first or newest first, undated always last', () => {
  const html = sortedIndex()
  const el = (attrs = {}, text = '') => ({ attrs, textContent: text, hidden: true, style: {}, handlers: {}, children: [],
    getAttribute: k => attrs[k] ?? null, hasAttribute: k => k in attrs,
    addEventListener(t, fn) { this.handlers[t] = fn } })
  const list = el()
  list.appendChild = e => { const i = list.children.indexOf(e); if (i > -1) list.children.splice(i, 1); list.children.push(e) }
  list.children = html.match(/<li [^]*?<\/li>/g).map(li => {
    const attrs = { 'data-n': li.match(/data-n="([^"]*)"/)[1] }
    const b = li.match(/data-b=(\d+)/)
    if (b) attrs['data-b'] = b[1]
    return Object.assign(el(attrs), { name: given(li) })
  })
  const byId = { sortby: el(), q: Object.assign(el(), { value: '' }), photos: Object.assign(el(), { checked: false }), list, sort: Object.assign(el(), { value: 'name' }) }
  new Function('document', html.match(/<script>([^]*?)<\/script>/)[1])({ getElementById: id => byId[id] })
  const order = () => list.children.map(e => e.name).join(' ')
  const pick = v => { byId.sort.value = v; byId.sort.handlers.change() }
  assert.equal(byId.sortby.hidden, false)
  assert.equal(order(), 'Ada Bram Cy Dot Eli Fay')
  pick('old')
  assert.equal(order(), 'Cy Ada Eli Bram Dot Fay')
  pick('new')
  assert.equal(order(), 'Ada Eli Cy Bram Dot Fay')
  pick('name')
  assert.equal(order(), 'Ada Bram Cy Dot Eli Fay')
})

test('a living person renders as Private on their own page and wherever they are linked', () => {
  const raw = new Map([person('I1', 'Ash', '1890', null, ['F1']), person('I2', 'Wren', '2061', 'F1')])
  raw.get('I1').deat = { tag: 'DEAT', date: '1950' }
  const wren = raw.get('I2')
  Object.assign(wren, { sex: 'F', notes: ['Keeps bees'], media: [{ file: 'wren.png', title: 'Wren at the mill' }] })
  wren.birt = { tag: 'BIRT', val: '', date: '2061', plac: 'Glimmerholt' }
  wren.events = [wren.birt]
  const fam0 = new Map([['F1', { id: 'F1', husb: 'I1', wife: null, chil: ['I2'], marrs: [] }]])
  const { indi, fam } = anonymize(raw, fam0, 2026)
  const kin = new Kin(indi, fam, 'I1')
  const r = new Renderer({ indi, fam, kin, copied: new Map([['wren.png', 'media/wren.png']]) })
  const own = r.personPage('I2').html
  assert.match(own, /<title>Private<\/title>/)
  assert.match(own, /<h1>Private<\/h1>/)
  assert.doesNotMatch(own, /Wren|Zed|2061|Glimmerholt|bees|wren\.png|Female|<h2>/)
  const parent = r.personPage('I1').html
  assert.match(parent, /<a href="I2\.html">Private<\/a>/)
  assert.doesNotMatch(parent, /Wren|2061/)
  const index = r.indexPage()
  assert.match(index, /<li data-n="private"><a href="I2\.html">Private<\/a><\/li>/)
  assert.doesNotMatch(index, /Wren|2061/)
})

const evidence = html => html.split(/<\/?div[^>]*>/).map(s => s.replace(/<[^>]+>/g, '')).filter(s => s.trim())

test('repeated birth, baptism, death or burial reads as one fact: the first preferred, the rest alternates', () => {
  const r = new Renderer({})
  const html = r.eventsHtml({ events: [
    { tag: 'DEAT', val: '', date: '3 MAR 1901', plac: 'Fernhollow, Wexmoor' },
    { tag: 'BIRT', val: '', date: '1841' },
    { tag: 'RESI', val: '', plac: 'Marrowby' },
    { tag: 'DEAT', val: '', date: '1902' },
    { tag: 'RESI', val: '', plac: 'Saltmere' },
    { tag: 'DEAT', val: '', date: '1903', resn: 'PRIVACY' },
    { tag: 'BURI', val: '', plac: 'Saltmere churchyard' },
  ] })
  assert.deepEqual(evidence(html), [
    'Born 1841',
    'Residence Marrowby',
    'Residence Saltmere',
    'Died 3 MAR 1901 &middot; Fernhollow, Wexmoor preferred',
    ' 1902 alternate',
    'Buried Saltmere churchyard',
  ])
  assert.match(html, /<div class="evt"><span class="lbl"><\/span> 1902 <span class=pref>alternate<\/span><\/div>/)
})

test('a repeat with nothing to show is not counted as a version', () => {
  const r = new Renderer({})
  const text = events => evidence(r.eventsHtml({ events }))
  assert.deepEqual(text([{ tag: 'BURI', val: '' }, { tag: 'BURI', val: '', plac: 'Saltmere' }]), ['Buried Saltmere'])
  assert.deepEqual(text([{ tag: 'CHR', val: '', date: '1891' }, { tag: 'CHR', val: '', plac: '?' }]), ['Christened 1891'])
  assert.deepEqual(text([{ tag: 'DEAT', val: 'Y' }, { tag: 'DEAT', val: '', date: '1911' }]), ['Died 1911'])
  assert.deepEqual(text([{ tag: 'BIRT', val: '' }, { tag: 'BIRT', val: '', plac: '?' }]), ['Born date unknown'])
  assert.deepEqual(text([{ tag: 'DEAT', val: '', date: '1911' }, { tag: 'DEAT', val: '', notes: ['Said to be 1912'] }]),
    ['Died 1911 preferred', ' alternate notes', 'Said to be 1912'])
})

test('event notes and citations show under their event, numbered, with contact details redacted', () => {
  const r = new Renderer({})
  const html = r.eventsHtml({ events: [
    { tag: 'DEAT', val: '', date: '3 MAR 1901',
      notes: ['The Bible says March;\nask at 555-555-0142', ' '],
      sources: [{ title: 'Quill family Bible', page: 'p. 12', text: 'Abner Quill, d. 3rd March 1901', notes: [] }] },
    { tag: 'BURI', val: '', sources: [
      { title: '', page: '', text: '', notes: [] },
      { title: 'Letter from 12 Lantern Ave', page: 'kept by ann@example.com', text: '', notes: ['Call 555-555-0199'] },
    ] },
    { tag: 'OCCU', val: '', notes: [''] },
  ] })
  assert.deepEqual(evidence(html), [
    'Died 3 MAR 1901 1 source · notes',
    'The Bible says March;\nask at [phone]',
    '[1] Quill family Bible, p. 12 — Abner Quill, d. 3rd March 1901',
    'Buried 1 source · notes',
    '[2] Letter from [address], kept by [email]',
    'Call [phone]',
  ])
  assert.match(html, /<q>Abner Quill, d\. 3rd March 1901<\/q>/)
  assert.doesNotMatch(html, CONTACT)
})

const sourced = () => {
  const [id, p] = person('I1', 'Ash', '1950')
  p.events = [{ tag: 'DEAT', val: '', date: '2001', notes: ['Stone recut'],
    sources: [{ title: 'Parish register', page: 'f. 3', text: '', notes: [] }] }]
  p.notes = ['Person note']
  p.sources = [{ title: 'Census of 1951', page: 'Kettleby, sheet 4', text: '', notes: [] },
    { title: '', page: '', text: '', notes: [] }, { title: 'Ledger', page: 'call 555-555-0142', text: '', notes: [] }]
  const indi = new Map([[id, p]])
  return { indi, kin: new Kin(indi, new Map(), 'I1') }
}

test('citations on the person and name go in a Sources list after the notes, numbered on from the events', () => {
  const { indi, kin } = sourced()
  const { html } = new Renderer({ indi, fam: new Map(), kin, copied: new Map() }).personPage('I1')
  assert.match(html, /\[1\]<\/span> Parish register, f\. 3/)
  const foot = html.split('<h2>Sources</h2>')[1].split('</section>')[0]
  assert.ok(html.indexOf('<h2>Notes</h2>') < html.indexOf('<h2>Sources</h2>'))
  assert.deepEqual(evidence(foot.split('<footer>')[0]), ['[2] Census of 1951, Kettleby, sheet 4', '[3] Ledger, call [phone]'])
})

test('with citations off, events keep their notes but no citation or Sources list is shown', () => {
  const { indi, kin } = sourced()
  const { html } = new Renderer({ indi, fam: new Map(), kin, copied: new Map(), citations: false }).personPage('I1')
  assert.match(html, /Stone recut/)
  assert.doesNotMatch(html, /Parish register|Census|Ledger|Sources|class=cite/)
})

test('with notes off, person and event notes are not shown but citations and their own notes are', () => {
  const { indi, kin } = sourced()
  indi.get('I1').events[0].sources[0].notes = ['Entry is faded']
  const { html } = new Renderer({ indi, fam: new Map(), kin, copied: new Map(), notes: false }).personPage('I1')
  assert.doesNotMatch(html, /Stone recut|Person note|<h2>Notes<\/h2>|class=note/)
  assert.match(html, /\[1\]<\/span> Parish register, f\. 3<div class=enote>Entry is faded<\/div>/)
  assert.match(html, /<h2>Sources<\/h2>/)
})

test('with notes off, a version that has only a note is not shown as an alternate', () => {
  const r = new Renderer({ notes: false })
  assert.deepEqual(evidence(r.eventsHtml({ events: [{ tag: 'DEAT', val: '', date: '1911' },
    { tag: 'DEAT', val: '', notes: ['Said to be 1912'] }, { tag: 'OCCU', val: '', notes: ['Miller'] }] })), ['Died 1911'])
})

test('a photo is captioned by its title, then the link\'s caption; alt text describes the image, not the caption', () => {
  const [id, p] = person('I1', 'Ash', '1950')
  p.media = [
    { file: 'picnic.png', title: 'The picnic', caption: 'Second from the left, per Aunt Wenna', crop: { left: 250, top: 100, width: 200, height: 300 } },
    { file: 'picnic.png', title: 'The picnic', caption: 'Not placed: the back of the print doesn\'t settle which one' },
    { file: 'picnic-print.png', title: 'The picnic', caption: 'The picnic' },
    { file: 'odd.png', title: '', caption: 'Ash, far right', crop: { left: 10, width: 20, height: 20 } },
  ]
  const indi = new Map([[id, p]])
  const copied = new Map([['picnic.png', 'media/picnic.png'], ['picnic-print.png', 'media/picnic-print.png'], ['odd.png', 'media/odd.png']])
  const sizes = new Map([['picnic.png', { width: 1000, height: 600 }]])
  const { html } = new Renderer({ indi, fam: new Map(), kin: new Kin(indi, new Map(), 'I1'), copied, sizes }).personPage('I1')
  const figures = html.match(/<figure>.*?<\/figure>/g)
  const alt = f => f.match(/alt="(.*?)"/)[1], caption = f => f.match(/<figcaption>(.*?)<\/figcaption>/)[1]
  assert.deepEqual(figures.map(alt), ['Ash Zed in The picnic', 'The picnic', 'The picnic', 'Ash, far right'])
  assert.deepEqual(figures.map(caption), [
    'The picnic<span class=cn>Second from the left, per Aunt Wenna</span>',
    'The picnic<span class=cn>Not placed: the back of the print doesn&#x27;t settle which one</span>',
    'The picnic',
    'Ash, far right',
  ])
})

test('the page name stays at the top while the page scrolls, above photo labels, and links to a #section land below it', () => {
  const h1 = CSS.match(/(?:^|\n|\})h1\{([^}]*)\}/)[1]
  assert.match(h1, /position:sticky/)
  assert.match(h1, /top:0/)
  assert.match(h1, /background:var\(--bg\)/)
  const z = Number(h1.match(/z-index:(\d+)/)?.[1])
  assert.ok(z > Math.max(...[...CSS.matchAll(/z-index:(\d+)/g)].map(m => Number(m[1])).filter(n => n !== z)), 'above every other layer')
  assert.match(CSS, /html\{[^}]*scroll-padding-top:/)
})

test('long words such as URLs wrap instead of widening the page on a phone', () => {
  assert.match(CSS, /\bbody\{[^}]*overflow-wrap:break-word/)
})

test('a clicked link does not keep its hover-only label after Back; keyboard focus still shows it', () => {
  assert.doesNotMatch(CSS, /:focus\b(?!-)/)
  assert.match(CSS, /\.stage a\.who:focus-visible span[,{]/)
})

const dialogOf = html => html.match(/<dialog id=zoom[^]*?<\/dialog>/)?.[0]
const zoomScript = html => [...html.matchAll(/<script>([^]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes("'zoom'"))

test('a link to an image file opens it in a dialog; links to a photo page do not, and pages without one have no dialog', () => {
  const r = picnicSite()
  for (const html of [r.personPage('I5').html, r.photoPage('O7')]) {
    assert.equal(html.match(/<dialog id=zoom/g).length, 1)
    assert.ok(zoomScript(html))
    assert.ok(html.indexOf('<dialog id=zoom') < html.indexOf('<footer>'))
  }
  for (const html of [r.personPage('I1').html, r.personPage('I3').html, r.indexPage()]) {
    assert.doesNotMatch(html, /<dialog|class="?[^>]*zoom/)
  }
})

test('the image dialog has a close button, the caption, and Share, Copy link and new-tab controls drawn inline', () => {
  const d = dialogOf(picnicSite().personPage('I5').html)
  assert.match(d, /<button type=button class=x aria-label=Close title=Close><svg /)
  assert.match(d, /<p class=cap><\/p>/)
  assert.match(d, /<button type=button class=share><svg [^]*?<\/svg>Share<\/button>/)
  assert.match(d, /<button type=button class=copy><svg [^]*?<\/svg>Copy link<\/button>/)
  assert.match(d, /<div class=frame><div class=pic><img alt=""><a class=tab target=_blank rel=noopener aria-label="Open in new tab" title="Open in new tab"><svg [^]*?<\/svg><\/a><\/div><\/div>/, 'an icon on the image itself')
  assert.match(d, /Copy link<\/button><a class=newtab target=_blank rel=noopener><svg [^]*?<\/svg>Open in new tab<\/a>/, 'and a labeled button in the footer')
  assert.match(d, /<input class=url readonly hidden aria-label="Link to this image">/)
  assert.match(d, /<span class=msg role=status><\/span>/)
  assert.doesNotMatch(d, /https?:|src=/)
})

test('the image dialog nearly fills the screen with room for its footer, and its buttons are big enough to tap', () => {
  assert.match(CSS, /#zoom\[open\]\{display:flex;flex-direction:column\}/)
  assert.match(CSS, /#zoom\{[^}]*width:96vw;height:96vh;height:96dvh;max-width:none;max-height:none/)
  assert.match(CSS, /#zoom \.frame\{flex:1 1 0;min-height:0;container-type:size;[^}]*padding:56px 16px 16px\}/, 'fills the space above the footer, below the ×')
  assert.match(CSS, /#zoom \.pic\{position:relative\}/)
  assert.match(CSS, /#zoom img\{display:block;max-width:100cqw;max-height:100cqh\}/, 'as big as fits but never past its own size, so the icon sits on its corner')
  assert.match(CSS, /#zoom \.tab\{top:8px;right:8px;width:40px;height:40px\}/)
  assert.match(CSS, /#zoom::backdrop\{/)
  assert.match(CSS, /#zoom \.x\{[^}]*width:40px;height:40px/)
  assert.match(CSS, /#zoom \.acts button,#zoom \.acts a\{[^}]*min-height:40px/)
  assert.match(CSS, /#zoom \.cap \.cn\{display:block;font-style:italic\}/)
})

function zoomPage(html, { share, clipboard, opener = 'figure' } = {}) {
  const el = (props = {}) => {
    const h = {}
    return { h, ...props, addEventListener: (t, f) => { h[t] = f } }
  }
  const cap = { innerHTML: 'The picnic<span class=cn>Eli alone</span>' }
  const link = el({ focused: 0, focus() { this.focused++ }, getAttribute: k => ({ href: 'media/eli.png' })[k],
    querySelector: () => ({ alt: 'Eli alone' }), closest: s => (s === 'figure' && opener === 'figure' ? { querySelector: () => cap } : null) })
  const parts = { img: el(), '.cap': el({ innerHTML: '' }), '.frame': el(), 'a.tab': el(), 'a.newtab': el(), '.url': el({ hidden: true, selected: false, select() { this.selected = true }, focus() {} }),
    '.msg': el({ textContent: '' }), '.share': el(), '.copy': el(), '.x': el() }
  const D = el({ open: false, querySelector: s => parts[s], querySelectorAll: s => (s === 'a.tab,a.newtab' ? [parts['a.tab'], parts['a.newtab']] : []),
    showModal() { this.open = true }, close() { if (this.open) { this.open = false; this.h.close?.() } } })
  const win = {}, nav = {}
  if (share) nav.share = share
  if (clipboard) nav.clipboard = clipboard
  const timers = []
  new Function('document', 'addEventListener', 'navigator', 'location', 'setTimeout', 'clearTimeout', zoomScript(html))(
    { getElementById: id => (id === 'zoom' ? D : null), querySelectorAll: s => (s === 'a.zoom' ? [link] : []),
      querySelector: s => (s === 'h1' ? { innerHTML: 'The picnic' } : null) },
    (t, f) => { win[t] = f }, nav, { href: 'https://kin.example/fam/I5.html' }, f => timers.push(f), () => {})
  return { D, link, parts, win, timers }
}
const click = (keys = {}) => ({ button: 0, ...keys, preventDefault() { this.prevented = true } })

test('clicking an image link opens the dialog on that image; the image, ×, the backdrop, the new-tab link and Back each close it and focus returns', () => {
  const { D, link, parts, win } = zoomPage(picnicSite().personPage('I5').html)
  const ev = click()
  link.h.click(ev)
  assert.ok(ev.prevented)
  assert.ok(D.open)
  assert.equal(parts.img.src, 'https://kin.example/fam/media/eli.png')
  assert.equal(parts.img.alt, 'Eli alone')
  assert.equal(parts['.cap'].innerHTML, 'The picnic<span class=cn>Eli alone</span>')
  assert.equal(parts['a.tab'].href, 'https://kin.example/fam/media/eli.png')
  assert.equal(parts['a.newtab'].href, 'https://kin.example/fam/media/eli.png')
  D.h.click({ target: parts['.cap'] })
  assert.ok(D.open, 'a click in the footer leaves it open')
  D.h.click({ target: parts.img })
  assert.ok(!D.open, 'a click on the image closes it, since the backdrop is only a thin edge')
  assert.equal(link.focused, 1)
  link.h.click(click())
  D.h.click({ target: D })
  assert.ok(!D.open, 'a click on the backdrop closes it')
  link.h.click(click())
  D.h.click({ target: parts['.frame'] })
  assert.ok(!D.open, 'a click beside the image closes it')
  link.h.click(click())
  parts['.x'].h.click({})
  assert.ok(!D.open)
  assert.equal(link.focused, 4)
  for (const tab of ['a.tab', 'a.newtab']) {
    link.h.click(click())
    parts[tab].h.click({})
    assert.ok(!D.open, 'opening the image in a new tab leaves this page without the dialog')
  }
  link.h.click(click())
  win.pageshow()
  assert.ok(!D.open, 'a page restored by Back starts with the dialog closed')
})

test('a Cmd, Ctrl, Shift or Alt click on an image link is left to the browser, to open it in a new tab or window', () => {
  const { D, link } = zoomPage(picnicSite().personPage('I5').html)
  for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) {
    const ev = click({ [key]: true })
    link.h.click(ev)
    assert.ok(!ev.prevented, key)
    assert.ok(!D.open, key)
  }
})

test('on a photo page the dialog is captioned by the heading', () => {
  const { link, parts } = zoomPage(picnicSite().photoPage('O7'), { opener: 'stage' })
  link.h.click(click())
  assert.equal(parts['.cap'].innerHTML, 'The picnic')
})

test('without dialog support the image link opens the file as before', () => {
  const { D, link } = zoomPage(picnicSite().personPage('I5').html)
  delete D.showModal
  const ev = click()
  link.h.click(ev)
  assert.ok(!ev.prevented)
  assert.ok(!D.open)
})

test('Copy link copies the absolute image URL and says so; without a clipboard it shows the link selected', async () => {
  const html = picnicSite().personPage('I5').html
  const copied = []
  let page = zoomPage(html, { clipboard: { writeText: async u => { copied.push(u) } } })
  page.link.h.click(click())
  page.parts['.copy'].h.click({})
  await new Promise(setImmediate)
  assert.deepEqual(copied, ['https://kin.example/fam/media/eli.png'])
  assert.equal(page.parts['.msg'].textContent, 'Copied')
  assert.ok(page.parts['.url'].hidden)
  page.timers.at(-1)()
  assert.equal(page.parts['.msg'].textContent, '')

  for (const clipboard of [undefined, { writeText: async () => { throw new Error('denied') } }]) {
    page = zoomPage(html, { clipboard })
    page.link.h.click(click())
    page.parts['.copy'].h.click({})
    await new Promise(setImmediate)
    const url = page.parts['.url']
    assert.equal(url.hidden, false)
    assert.equal(url.value, 'https://kin.example/fam/media/eli.png')
    assert.ok(url.selected)
    page.link.h.click(click())
    assert.ok(url.hidden, 'the fallback link is hidden again the next time the dialog opens')
  }
})

test('Share uses the system share sheet when there is one, and copies the link otherwise', async () => {
  const html = picnicSite().personPage('I5').html
  const shared = []
  let page = zoomPage(html, { share: async d => { shared.push(d) } })
  page.link.h.click(click())
  page.parts['.share'].h.click({})
  await new Promise(setImmediate)
  assert.deepEqual(shared, [{ url: 'https://kin.example/fam/media/eli.png' }])

  const copied = []
  page = zoomPage(html, { clipboard: { writeText: async u => { copied.push(u) } } })
  page.link.h.click(click())
  page.parts['.share'].h.click({})
  await new Promise(setImmediate)
  assert.deepEqual(copied, ['https://kin.example/fam/media/eli.png'])
  assert.equal(page.parts['.msg'].textContent, 'Copied')
})

test('a spouse line shows the first marriage as preferred and the rest as alternates, leaving out restricted and empty ones', () => {
  const r = new Renderer({})
  assert.equal(r.marriageHtml([
    { tag: 'MARR', date: '16 JUL 1900', plac: 'Springfield' },
    { tag: 'MARR', date: '1899', resn: 'PRIVACY' },
    { tag: 'MARR' },
    { tag: 'MARR', date: '5 JUL 1900', phrase: '(9)?', plac: 'Springfield' },
  ]), ' <span class=yr>(m. 16 JUL 1900 Springfield)</span><span class=pref>preferred</span>' +
    '<div class=yr>m. 5 JUL 1900 ((9)?) Springfield<span class=pref>alternate</span></div>')
  assert.equal(r.marriageHtml([{ tag: 'MARR', date: '1899', resn: 'PRIVACY' }, { tag: 'MARR', date: '1900' }]),
    ' <span class=yr>(m. 1900)</span>', 'one shown marriage needs no label')
  assert.equal(r.marriageHtml([]), '')
})
