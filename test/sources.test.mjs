// A source record's author, publication, text and note (#76) show once per page, in a numbered list of sources that its citations link to (#79).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseGedcom } from '../lib/gedcom.mjs'
import { Renderer } from '../lib/render.mjs'
import { Kin } from '../lib/kin.mjs'
import { CONTACT } from '../lib/redact.mjs'

const GED = `0 HEAD
1 GEDC
2 VERS 7.0
0 @I1@ INDI
1 NAME Edna /Pollard/
1 DEAT
2 DATE 3 MAR 2019
2 SOUR @S1@
1 BIRT
2 DATE 9 JUL 1931
2 PLAC Fernhollow, Wexmoor
2 SOUR @S1@
3 PAGE Paragraph 2
3 NOTE Gives the hospital.
1 RESI
2 DATE 1950
2 SOUR @S2@
1 SOUR @S3@
0 @S1@ SOUR
1 TITL Obituary of Edna Pollard
1 AUTH Pollard family
1 PUBL Fernhollow Courier, posted online 10 Mar 2019,
2 CONT accessed 2 Feb 2025
1 TEXT Edna was born in Fernhollow
2 CONT and kept bees.
1 NOTE Found by a web search for the name and town.
1 NOTE @N1@
1 OBJE @O1@
0 @S2@ SOUR
1 TITL Fernhollow directory
1 PUBL Printed for the Courier, 12 Mill Rd, call 555-555-0142
0 @S3@ SOUR
1 AUTH Wexmoor Historical Society.
1 NOTE Untitled typescript
0 @N1@ NOTE Shared notes are not read
0 TRLR
`

const tree = () => parseGedcom(GED)

const page = (opts = {}) => {
  const { indi, fam } = tree()
  return new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map(), ...opts }).personPage('I1').html
}

const strip = s => s.replace(/<[^>]+>/g, '')
// Each citation under an event, as text, with its own notes after a bar.
const citeText = html => [...html.matchAll(/<div class=cite id=([\w-]+)>([^]*?)<\/div>(?=<div class=cite |<\/div>|$)/g)]
  .map(m => `${m[1]}: ${strip(m[2].replace(/<div[^>]*>/g, ' | '))}`)
const list = html => html.split('<ol class=sources>')[1].split('</ol>')[0]
const entries = html => list(html).split('</li>').filter(Boolean)

test('a citation of a source record carries its author, publication, text and own notes; shared notes are skipped', () => {
  const p = tree().indi.get('I1')
  const [deat, birt, resi] = p.events
  const obituary = {
    auth: 'Pollard family',
    publ: 'Fernhollow Courier, posted online 10 Mar 2019,\naccessed 2 Feb 2025',
    text: 'Edna was born in Fernhollow\nand kept bees.',
    notes: ['Found by a web search for the name and town.'],
  }
  assert.deepEqual(deat.sources[0].source, obituary)
  assert.equal(birt.sources[0].source, deat.sources[0].source, 'one record, shared by its citations')
  assert.deepEqual(resi.sources[0].source, { auth: '', publ: 'Printed for the Courier, 12 Mill Rd, call 555-555-0142', text: '', notes: [] })
  assert.deepEqual(p.sources[0].source, { auth: 'Wexmoor Historical Society.', publ: '', text: '', notes: ['Untitled typescript'] })
})

test('a source record with only a title adds nothing to its citations', () => {
  const p = parseGedcom('0 @I1@ INDI\n1 SOUR @S1@\n0 @S1@ SOUR\n1 TITL Bible\n').indi.get('I1')
  assert.deepEqual(p.sources, [{ sour: 'S1', title: 'Bible', page: '', text: '', notes: [] }])
})

test('under an event, a citation shows only its own page, text and notes, numbered by its source in page order', () => {
  assert.deepEqual(citeText(page()), [
    'cite-1-1: [1] Paragraph 2 | Gives the hospital.',
    'cite-2-1: [2] Fernhollow directory',
    'cite-1-2: [1] Obituary of Edna Pollard',
  ])
})

test('each citation number links to its source in the list, and the list links back to each citation by event', () => {
  const html = page()
  assert.match(html, /<div class=cite id=cite-1-1><a class=cn href="#src-1">\[1\]<\/a> Paragraph 2/)
  assert.match(html, /<li id=src-1>Obituary of Edna Pollard[^<]*<div class=uses>Cited for: <a href="#cite-1-1">Born<\/a> · <a href="#cite-1-2">Died<\/a><\/div>/)
  const ids = [...html.matchAll(/ id=([\w-]+)/g)].map(m => m[1])
  assert.equal(new Set(ids).size, ids.length, 'ids are unique')
  for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) assert.ok(ids.includes(id), `#${id} has a target`)
})

test('the Sources list gives each source record once: title, author and publication, back-links, folded text, then its note', () => {
  const html = page()
  assert.equal(html.match(/Pollard family/g).length, 1, 'details print once')
  assert.equal(html.match(/kept bees/g).length, 1)
  assert.deepEqual(entries(html), [
    '<li id=src-1>Obituary of Edna Pollard. Pollard family. Fernhollow Courier, posted online 10 Mar 2019,\naccessed 2 Feb 2025' +
      '<div class=uses>Cited for: <a href="#cite-1-1">Born</a> · <a href="#cite-1-2">Died</a></div>' +
      '<details class=stext><summary>Source text</summary><q>Edna was born in Fernhollow\nand kept bees.</q></details>' +
      '<div class=enote>Found by a web search for the name and town.</div>',
    '<li id=src-2>Fernhollow directory. Printed for the Courier, [address], call [phone]' +
      '<div class=uses>Cited for: <a href="#cite-2-1">Residence</a></div>',
    '<li id=src-3>Wexmoor Historical Society.<div class=use>For this person</div><div class=enote>Untitled typescript</div>',
  ])
  assert.ok(html.indexOf('<h2>Sources</h2>') < html.indexOf('<ol class=sources>'))
})

test('source details are redacted like citation text', () => {
  assert.doesNotMatch(page(), CONTACT)
})

test('an event\'s fold counts the distinct sources it cites, and notes means only its own and its citations\' notes', () => {
  const html = page()
  assert.match(html, /<span class="lbl">Born<\/span> 9 JUL 1931 &middot; Fernhollow, Wexmoor <span class=more>1 source · notes<\/span>/)
  assert.match(html, /<span class="lbl">Died<\/span> 3 MAR 2019 <span class=more>1 source<\/span>/)
  const ged = `0 @I1@ INDI
1 NAME Edna /Pollard/
1 BIRT
2 DATE 1931
2 SOUR @S1@
3 PAGE Paragraph 1
2 SOUR @S1@
3 PAGE Paragraph 4
2 SOUR @S2@
0 @S1@ SOUR
1 TITL Obituary
0 @S2@ SOUR
1 TITL Census
0 TRLR
`
  const { indi, fam } = parseGedcom(ged)
  const twice = new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map() }).personPage('I1').html
  assert.match(twice, /<span class="lbl">Born<\/span> 1931 <span class=more>2 sources<\/span>/)
  assert.deepEqual(citeText(twice), ['cite-1-1: [1] Paragraph 1', 'cite-1-2: [1] Paragraph 4', 'cite-2-1: [2] Census'])
  assert.equal(twice.match(/<div class=uses>.*?<\/div>/)[0], '<div class=uses>Cited for: <a href="#cite-1-1">Born</a></div>',
    'one back-link per event, to its first citation of the source')
})

test('with notes off, the source note is hidden but its author, publication and text still show', () => {
  const html = page({ notes: false })
  assert.doesNotMatch(html, /Found by a web search|Untitled typescript/)
  assert.match(html, /Pollard family\. Fernhollow Courier/)
  assert.match(html, /kept bees/)
  assert.match(html, /<li id=src-3>Wexmoor Historical Society\.<div class=use>For this person<\/div><\/li>/)
})

test('with notes off, a citation of a source with only a note is not shown, and does not show its event', () => {
  const ged = `0 @I1@ INDI
1 NAME Edna /Pollard/
1 RESI
2 SOUR @S1@
1 SOUR @S1@
0 @S1@ SOUR
1 NOTE Untitled typescript
0 TRLR
`
  const { indi, fam } = parseGedcom(ged)
  const render = notes => new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map(), notes }).personPage('I1').html
  assert.match(render(true), /Untitled typescript/)
  const html = render(false)
  assert.doesNotMatch(html, /class=cite|Residence|Sources|src-/)
})

test('with citations off, no source details or list show', () => {
  assert.doesNotMatch(page({ citations: false }), /Pollard family|Courier|kept bees|web search|Historical Society|class=sources|src-/)
})

test('a citation on the person or on the name shown is a use in its source\'s entry, with its own page, text, scans and notes', () => {
  const ged = `0 @I1@ INDI
1 NAME Edna /Pollard/
2 SOUR @S2@
1 BIRT
2 DATE 1931
2 SOUR @S1@
3 PAGE Paragraph 1
1 SOUR @S1@
2 PAGE Paragraph 5
2 DATA
3 TEXT survived by her sister Wenna
2 NOTE Names her sister.
2 OBJE @O1@
1 SOUR @S3@
0 @S1@ SOUR
1 TITL Obituary of Edna Pollard
0 @S2@ SOUR
1 TITL Family Bible
0 @S3@ SOUR
1 TITL Baptism roll
0 @O1@ OBJE
1 FILE scan.png
0 TRLR
`
  const { indi, fam } = parseGedcom(ged)
  const html = new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map([['scan.png', 'media/scan.png']]) }).personPage('I1').html
  assert.deepEqual(entries(html), [
    '<li id=src-1>Obituary of Edna Pollard<div class=uses>Cited for: <a href="#cite-1-1">Born</a></div>' +
      '<div class=use>For this person: Paragraph 5 — <q>survived by her sister Wenna</q> ' +
      '<span class=scans><a class="scan zoom" href="media/scan.png" title="Obituary of Edna Pollard">scan</a></span>' +
      '<div class=enote>Names her sister.</div></div>',
    '<li id=src-2>Family Bible<div class=use>For this person</div>',
    '<li id=src-3>Baptism roll<div class=use>For this person</div>',
  ])
})

test('an inline source has its own entry each time, since there is no record to share', () => {
  const ged = `0 @I1@ INDI
1 NAME Edna /Pollard/
1 BIRT
2 DATE 1931
2 SOUR Told by Aunt Wenna
1 DEAT
2 DATE 2019
2 SOUR Told by Aunt Wenna
0 TRLR
`
  const { indi, fam } = parseGedcom(ged)
  const html = new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map() }).personPage('I1').html
  assert.deepEqual(citeText(html), ['cite-1-1: [1] Told by Aunt Wenna', 'cite-2-1: [2] Told by Aunt Wenna'])
  assert.deepEqual(entries(html).map(strip), ['Told by Aunt WennaCited for: Born', 'Told by Aunt WennaCited for: Died'])
})

test('back-links to events sharing a label add the year', () => {
  const ged = `0 @I1@ INDI
1 NAME Edna /Pollard/
1 BIRT
2 DATE 1931
2 SOUR @S1@
1 RESI
2 DATE 1950
2 SOUR @S1@
1 RESI
2 DATE 1960
2 SOUR @S1@
1 DEAT
2 DATE ABT 2019
2 SOUR @S1@
1 DEAT
2 DATE 2020
2 SOUR @S1@
0 @S1@ SOUR
1 TITL Directory
0 TRLR
`
  const { indi, fam } = parseGedcom(ged)
  const html = new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map() }).personPage('I1').html
  assert.equal(strip(html.match(/<div class=uses>.*?<\/div>/)[0]), 'Cited for: Born · Residence 1950 · Residence 1960 · Died 2019 · Died 2020')
})

test('the outline script comes with a Sources list, so its links can open folded events', () => {
  assert.match(page(), /<script>\(function\(\)\{var L=document\.querySelectorAll\('nav\.toc a'\)/)
})

test('a back-link to an event whose type holds a URL is plain text inside the link, not a link in a link', () => {
  const ged = `0 @I1@ INDI
1 NAME Edna /Pollard/
1 EVEN Joined
2 TYPE See https://example.com/clubs
2 SOUR @S1@
0 @S1@ SOUR
1 TITL Club roll
0 TRLR
`
  const { indi, fam } = parseGedcom(ged)
  const html = new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map() }).personPage('I1').html
  assert.match(html, /<span class="lbl">See <a href="https:\/\/example\.com\/clubs">/, 'the event line still links the URL')
  assert.equal(html.match(/<div class=uses>.*?<\/div>/)[0], '<div class=uses>Cited for: <a href="#cite-1-1">See https://example.com/clubs</a></div>')
})

test('repeated labels that the year cannot tell apart are numbered', () => {
  const ged = `0 @I1@ INDI
1 NAME Edna /Pollard/
1 RESI
2 DATE 1950
2 SOUR @S1@
1 RESI
2 DATE 1950
2 SOUR @S1@
1 RESI
2 DATE 1960
2 SOUR @S1@
1 RESI
2 SOUR @S1@
0 @S1@ SOUR
1 TITL Directory
0 TRLR
`
  const { indi, fam } = parseGedcom(ged)
  const html = new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map() }).personPage('I1').html
  assert.equal(strip(html.match(/<div class=uses>.*?<\/div>/)[0]),
    'Cited for: Residence 1950 (1) · Residence 1950 (2) · Residence 1960 · Residence (4)')
})

test('two events that end up with the same back-link name each keep their back-link', () => {
  const ged = `0 @I1@ INDI
1 NAME Edna /Pollard/
1 EVEN
2 TYPE Residence 1950 (1)
2 SOUR @S1@
1 RESI
2 DATE 1950
2 SOUR @S1@
1 RESI
2 DATE 1950
2 SOUR @S1@
0 @S1@ SOUR
1 TITL Directory
0 TRLR
`
  const { indi, fam } = parseGedcom(ged)
  const html = new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map() }).personPage('I1').html
  assert.equal(strip(html.match(/<div class=uses>.*?<\/div>/)[0]), 'Cited for: Residence 1950 (1) · Residence 1950 (2) · Residence 1950 (1)')
})
