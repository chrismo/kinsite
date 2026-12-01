// Family events (#66): every FAM event, with notes, citations and scans, under the spouse line on both partners' pages.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseGedcom } from '../lib/gedcom.mjs'
import { Kin } from '../lib/kin.mjs'
import { Renderer } from '../lib/render.mjs'
import { anonymize } from '../lib/living.mjs'
import { buildSite } from '../lib/build.mjs'

// Invented. Ada and Jonas married in 1890 and divorced in 1902.
const GED = `0 HEAD
1 GEDC
2 VERS 7.0
0 @I1@ INDI
1 NAME Ada /Fenwick/
1 SEX F
1 BIRT
2 DATE 1868
2 SOUR @S3@
3 PAGE p. 4
1 FAMS @F1@
0 @I2@ INDI
1 NAME Jonas /Pell/
1 SEX M
1 BIRT
2 DATE 1865
1 FAMS @F1@
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I1@
1 DIV
2 DATE 1902
1 MARL
2 DATE 2 JUN 1890
2 PLAC Fernhollow, Wexmoor
2 SOUR @S1@
3 PAGE vol. 4, p. 112
3 OBJE @O1@
1 MARR
2 DATE 4 JUN 1890
2 PLAC Fernhollow, Wexmoor
2 NOTE Banns read three Sundays before.
2 SOUR @S2@
3 PAGE entry 31
1 EVEN
2 TYPE Moved to the coast
2 DATE 1895
1 CENS
2 DATE 1891
2 PLAC Fernhollow
2 RESN PRIVACY
2 SOUR @S2@
3 PAGE census
3 OBJE @O2@
0 @O1@ OBJE
1 FILE license-1890.png
2 FORM image/png
3 MEDI MANUSCRIPT
2 TITL Marriage license, 1890
0 @O2@ OBJE
1 FILE census-1891.png
2 FORM image/png
0 @S1@ SOUR
1 TITL Wexmoor County marriage licenses
0 @S2@ SOUR
1 TITL Fernhollow parish register
0 @S3@ SOUR
1 TITL Fenwick family Bible
0 TRLR
`
const FILES = ['license-1890.png', 'census-1891.png']

const renderer = (ged = GED, opts = {}) => {
  const { indi, fam } = parseGedcom(ged)
  return new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map(FILES.map(f => [f, `media/${f}`])), ...opts })
}
const section = (html, h2) => html.split(`<h2>${h2}</h2>`)[1]?.split('</section>')[0] ?? ''
const plain = html => html.replace(/<[^>]+>/g, '').replaceAll('&middot;', '·').replace(/\s+/g, ' ').trim()
// Each event line in Close family, as text.
const famEvents = html => [...section(html, 'Close family').matchAll(/<(?:div|details) class="evt[^"]*">(?:<summary>)?(.*?)(?:<\/summary>|<\/div>)/g)]
  .map(m => plain(m[1]))

test('every family event tag is read, with notes, citations, scans and RESN; MARR stays in marrs', () => {
  const f = parseGedcom(GED).fam.get('F1')
  assert.deepEqual(f.events.map(e => e.tag), ['DIV', 'MARL', 'EVEN', 'CENS'])
  const marl = f.events[1]
  assert.equal(marl.sources[0].page, 'vol. 4, p. 112')
  assert.deepEqual(marl.sources[0].media.map(md => md.obje), ['O1'])
  assert.equal(f.events[2].type, 'Moved to the coast')
  assert.equal(f.events[3].resn, 'PRIVACY')
  assert.deepEqual(f.marrs[0].notes, ['Banns read three Sundays before.'])
  assert.equal(f.marrs[0].sources[0].page, 'entry 31')
  const tags = 'ENGA MARB MARC MARS DIVF ANUL RESI'.split(' ')
  const all = parseGedcom(GED.replace('1 DIV\n', tags.map(t => `1 ${t}\n2 DATE 1900\n`).join('') + '1 DIV\n')).fam.get('F1')
  assert.deepEqual(all.events.map(e => e.tag), [...tags, 'DIV', 'MARL', 'EVEN', 'CENS'])
})

test('both partners\' pages show the family events under the spouse line, folded, in date order; restricted ones are left out', () => {
  for (const pid of ['I1', 'I2']) {
    assert.deepEqual(famEvents(renderer().personPage(pid).html), [
      'Marriage license 2 JUN 1890 · Fernhollow, Wexmoor 1 source · 1 scan',
      'Married 4 JUN 1890 · Fernhollow, Wexmoor 1 source · notes',
      'Moved to the coast 1895',
      'Divorced 1902',
    ], pid)
  }
  assert.doesNotMatch(renderer().personPage('I1').html, /1891|census-1891/)
})

test('a divorce or annulment marks the spouse line', () => {
  const line = ged => plain(section(renderer(ged).personPage('I1').html, 'Close family').match(/<li>(.*?)<(?:div|details) class="?evt/)?.[1] ?? '')
  assert.equal(line(GED), 'Jonas Pell (1865–) (m. 4 JUN 1890 Fernhollow, Wexmoor; divorced 1902)')
  assert.equal(line(GED.replace('1 DIV\n2 DATE 1902\n', '1 ANUL\n')), 'Jonas Pell (1865–) (m. 4 JUN 1890 Fernhollow, Wexmoor; annulled)')
  assert.equal(line(GED.replace('1 DIV\n2 DATE 1902\n', '1 DIV\n2 DATE 1902\n2 RESN PRIVACY\n')),
    'Jonas Pell (1865–) (m. 4 JUN 1890 Fernhollow, Wexmoor)')
})

test('a family with only a plain marriage shows no event list, as before', () => {
  const ged = GED.replace(/1 DIV\n[\s\S]*?(?=1 MARR\n)/, '').replace(/2 NOTE Banns.*\n2 SOUR @S2@\n3 PAGE entry 31\n/, '')
    .replace(/1 EVEN\n[\s\S]*?(?=0 @O1@)/, '')
  const html = renderer(ged).personPage('I1').html
  assert.deepEqual(famEvents(html), [])
  assert.match(plain(section(html, 'Close family')), /Jonas Pell \(1865–\) \(m\. 4 JUN 1890 Fernhollow, Wexmoor\)$/)
})

test('a NO MARR with a note shows in the list as "Not married"', () => {
  const ged = GED.replace(/1 DIV\n[\s\S]*?(?=0 @O1@)/, '1 NO MARR\n2 NOTE Lived together at the mill.\n')
  const html = renderer(ged).personPage('I1').html
  assert.deepEqual(famEvents(html), ['Not married notes'])
  assert.match(html, /<h3>Partner &amp; children<\/h3>/)
})

test('family citations share the page\'s numbering, in order down the page, and link back by event and spouse', () => {
  const html = renderer().personPage('I1').html
  const cites = [...html.matchAll(/<div class=cite id=(cite-\d+-\d+)><a class=cn href="#src-(\d+)">/g)].map(m => [m[1], m[2]])
  assert.deepEqual(cites, [['cite-1-1', '1'], ['cite-2-1', '2'], ['cite-3-1', '3']], 'license, marriage, then the birth')
  const sources = section(html, 'Sources')
  assert.match(sources, /<li id=src-1>Wexmoor County marriage licenses<div class=uses>Cited for: <a href="#cite-1-1">Marriage license \(Jonas Pell\)<\/a>/)
  assert.match(sources, /<li id=src-3>Fenwick family Bible<div class=uses>Cited for: <a href="#cite-3-1">Born<\/a>/)
  assert.match(html, /<button type=button class=all/)
})

test('a family citation\'s scan shows in the citation and in Records on both pages', () => {
  for (const pid of ['I1', 'I2']) {
    const html = renderer().personPage(pid).html
    assert.match(html, /vol\. 4, p\. 112 <span class=scans><a class="scan zoom" href="media\/license-1890.png"/, pid)
    assert.match(section(html, 'Records'), /<img src="media\/license-1890.png"/, pid)
    assert.match(html, /<dialog id=zoom/, pid)
  }
})

test('citations: false and notes: false cover family events too', () => {
  const off = renderer(GED, { citations: false }).personPage('I1').html
  assert.doesNotMatch(off, /license-1890|class=cite|Sources/)
  assert.deepEqual(famEvents(off).slice(0, 2), ['Marriage license 2 JUN 1890 · Fernhollow, Wexmoor', 'Married 4 JUN 1890 · Fernhollow, Wexmoor notes'])
  const quiet = renderer(GED, { notes: false }).personPage('I1').html
  assert.doesNotMatch(quiet, /Banns read/)
})

test('two spouses: each family\'s events go under its own spouse line', () => {
  const ged = GED.replace('1 FAMS @F1@\n0 @I2@', '1 FAMS @F1@\n1 FAMS @F2@\n0 @I2@').replace('0 @O1@ OBJE', `0 @I3@ INDI
1 NAME Silas /Marsh/
1 FAMS @F2@
0 @F2@ FAM
1 HUSB @I3@
1 WIFE @I1@
1 ENGA
2 DATE 1904
1 MARR
2 DATE 1905
0 @O1@ OBJE`)
  const kin = section(renderer(ged).personPage('I1').html, 'Close family')
  const [, second] = kin.split('<h3>Spouse &amp; children</h3>').slice(1)
  assert.deepEqual(famEvents(`<h2>Close family</h2>${second}`), ['Engaged 1904', 'Married 1905'])
})

test('anonymizeLiving: a family with a living partner keeps no events', () => {
  const { indi, fam } = parseGedcom(GED.replace('2 DATE 1868', '2 DATE 1990'))
  const f = anonymize(indi, fam, 2026).fam.get('F1')
  assert.deepEqual([f.marrs, f.events], [[], []])
})

function build(ged, config = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinsite-fam-'))
  fs.writeFileSync(path.join(dir, 'tree.ged'), ged)
  for (const f of FILES) fs.writeFileSync(path.join(dir, f), f)
  const lines = []
  buildSite({ gedcom: path.join(dir, 'tree.ged'), out: path.join(dir, 'site'), mediaRoot: dir, ...config }, { log: s => lines.push(s) })
  const media = fs.readdirSync(path.join(dir, 'site', 'media')).sort()
  fs.rmSync(dir, { recursive: true })
  return { lines, media }
}

test('a family citation image is copied and counts as linked; a restricted event\'s image is not copied', () => {
  const { lines, media } = build(GED)
  assert.deepEqual(media, ['license-1890.png'])
  assert.ok(!lines.some(l => /linked from nothing/.test(l)), lines.join('\n'))
})

test('nothing from a living couple\'s family events is copied, even where another page links the file', () => {
  const living = GED.replace('2 DATE 1868', '2 DATE 1990').replace('1 FAMS @F1@\n0 @I2@', '1 FAMS @F1@\n0 @I2@')
    .replace('2 DATE 1865\n', '2 DATE 1865\n1 OBJE @O1@\n')
  assert.deepEqual(build(living, { anonymizeLiving: true }).media, [])
  assert.deepEqual(build(GED, { citations: false }).media, [])
})

test('the sample shows a divorce on the spouse line and in the list, on both partners\' pages', () => {
  const sample = fs.readFileSync(new URL('../sample/quill-rook.ged', import.meta.url), 'utf8')
  for (const [pid, other] of [['I10', 'Saffron Vale (1906–1990)'], ['I12', 'Gideon Osric Quill (1906–1979)']]) {
    const html = renderer(sample).personPage(pid).html
    assert.match(plain(section(html, 'Close family')), new RegExp(`${other.replace(/[()]/g, '\\$&')} \\(m\\. 1927 Quietbrook, Tansy Shire, Westmarch; divorced 1952\\)`), pid)
    assert.deepEqual(famEvents(html), ['Married 1927 · Quietbrook, Tansy Shire, Westmarch', 'Divorced 1952 · Saltmere, Tansy Shire, Westmarch'], pid)
  }
})
