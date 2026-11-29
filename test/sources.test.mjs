// A source record's author, publication, text and note show with each citation of it (#76).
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

const citeText = html => [...html.matchAll(/<div class=cite>([^]*?)<\/div>(?=<div class=cite>|<\/div>|$)/g)]
  .map(m => m[1].replace(/<div[^>]*>/g, ' | ').replace(/<[^>]+>/g, ''))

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

test('each citation shows the title, author and publication, its own page, text and notes, then the source text and note', () => {
  assert.deepEqual(citeText(page()), [
    '[1] Obituary of Edna Pollard. Pollard family. Fernhollow Courier, posted online 10 Mar 2019,\naccessed 2 Feb 2025, Paragraph 2' +
      ' | Gives the hospital. | Edna was born in Fernhollow\nand kept bees. | Found by a web search for the name and town.',
    '[2] Fernhollow directory. Printed for the Courier, [address], call [phone]',
    '[3] Obituary of Edna Pollard. Pollard family. Fernhollow Courier, posted online 10 Mar 2019,\naccessed 2 Feb 2025' +
      ' | Edna was born in Fernhollow\nand kept bees. | Found by a web search for the name and town.',
    '[4] Wexmoor Historical Society. | Untitled typescript',
  ])
})

test('the source text is quoted, like a citation\'s own text', () => {
  assert.match(page(), /<div class=enote><q>Edna was born in Fernhollow\nand kept bees\.<\/q><\/div>/)
})

test('source details are redacted like citation text', () => {
  assert.doesNotMatch(page(), CONTACT)
})

test('an event whose citation has only a source note says it holds notes', () => {
  assert.match(page(), /<span class="lbl">Died<\/span> 3 MAR 2019 <span class=more>1 source · notes<\/span>/)
})

test('with notes off, the source note is hidden but its author, publication and text still show', () => {
  const html = page({ notes: false })
  assert.doesNotMatch(html, /Found by a web search|Untitled typescript/)
  assert.match(html, /Pollard family\. Fernhollow Courier/)
  assert.match(html, /kept bees/)
  assert.match(html, /\[4\]<\/span> Wexmoor Historical Society\./)
  assert.match(html, /<span class="lbl">Died<\/span> 3 MAR 2019 <span class=more>1 source<\/span>/)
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
  assert.doesNotMatch(html, /class=cite|Residence|Sources/)
})

test('with citations off, no source details show', () => {
  assert.doesNotMatch(page({ citations: false }), /Pollard family|Courier|kept bees|web search|Historical Society/)
})
