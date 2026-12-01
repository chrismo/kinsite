// Person events (#95): every GEDCOM 7 individual event and attribute shows in Life events; SSN and IDNO never do.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseGedcom } from '../lib/gedcom.mjs'
import { Kin } from '../lib/kin.mjs'
import { Renderer } from '../lib/render.mjs'
import { buildSite } from '../lib/build.mjs'
import { diffTrees, describe, formatChanges } from '../lib/diff.mjs'
import { piiValues, findLeaks } from '../lib/pii.mjs'

// Invented, from the issue.
const GED = `0 HEAD
1 GEDC
2 VERS 7.0
0 @I1@ INDI
1 NAME Ada /Quill/
1 SEX F
1 BIRT
2 DATE 1961
1 EDUC Riverbend State College
2 DATE 1983
2 PLAC Fairhaven, Colorado
1 GRAD
2 DATE 1983
1 RELI Quaker
1 PROP Farm, 80 acres
1 CENS
2 DATE 1970
2 PLAC Fairhaven, Colorado
1 IMMI
2 DATE 1965
1 RETI
2 DATE 2021
0 TRLR
`
const ada = lines => GED.replace('0 TRLR', `${lines}0 TRLR`)

const page = (ged, opts = {}) => {
  const { indi, fam } = parseGedcom(ged)
  return new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map(), ...opts }).personPage('I1').html
}
const section = (html, h2) => html.split(`<h2>${h2}</h2>`)[1]?.split('</section>')[0] ?? ''
const plain = html => html.replace(/<[^>]+>/g, '').replaceAll('&middot;', '·').replace(/\s+/g, ' ').trim()
const lifeEvents = html => [...section(html, 'Life events').matchAll(/<(?:div|details) class="evt[^"]*">(?:<summary>)?(.*?)(?:<\/summary>|<\/div>)/g)]
  .map(m => plain(m[1]))

test('the example from the issue: Ada\'s page shows every fact, by year, undated ones last', () => {
  assert.deepEqual(lifeEvents(page(GED)), [
    'Born 1961',
    'Immigrated 1965',
    'Census 1970 · Fairhaven, Colorado',
    'Education Riverbend State College · 1983 · Fairhaven, Colorado',
    'Graduated 1983',
    'Retired 2021',
    'Religion Quaker',
    'Property Farm, 80 acres',
  ])
})

test('every GEDCOM 7 individual event and attribute is read and labeled', () => {
  const tags = {
    ADOP: 'Adopted', BARM: 'Bar mitzvah', BASM: 'Bat mitzvah', BLES: 'Blessed', CHRA: 'Christened as an adult',
    CONF: 'Confirmed', FCOM: 'First communion', NATU: 'Naturalized', ORDN: 'Ordained', WILL: 'Will',
    CAST: 'Caste', DSCR: 'Description', NATI: 'Nationality', NCHI: 'Number of children', NMR: 'Number of marriages',
    TITL: 'Title',
  }
  const lines = Object.keys(tags).map((t, i) => `1 ${t}${i >= 10 ? ` value ${i}` : ''}\n2 DATE ${1970 + i}\n`).join('')
  const ged = GED.replace(/1 EDUC[\s\S]*?(?=0 TRLR)/, lines)
  assert.deepEqual(parseGedcom(ged).indi.get('I1').events.map(e => e.tag), ['BIRT', ...Object.keys(tags)])
  assert.deepEqual(lifeEvents(page(ged)), ['Born 1961', ...Object.values(tags).map((label, i) => `${label}${i >= 10 ? ` value ${i} ·` : ''} ${1970 + i}`)])
})

test('a FACT is labeled by its TYPE, or "Fact" without one', () => {
  const html = page(ada('1 FACT Red\n2 TYPE Hair color\n1 FACT Left-handed\n'))
  assert.deepEqual(lifeEvents(html).slice(-2), ['Hair color Red', 'Fact Left-handed'])
})

test('a will comes by year; a cremation goes with the burial, and probate after them', () => {
  const html = page(ada('1 PROB\n2 DATE 2031\n1 CREM\n2 DATE 2030\n1 DEAT\n2 DATE 2030\n1 WILL\n2 DATE 2019\n'))
  assert.deepEqual(lifeEvents(html).slice(5), ['Will 2019', 'Retired 2021', 'Religion Quaker', 'Property Farm, 80 acres',
    'Died 2030', 'Cremated 2030', 'Probate 2031'])
})

test('a new fact keeps its notes and citations, and a restricted one is left out', () => {
  const ged = ada('1 OCCU Teacher\n').replace('1 RELI Quaker\n', '1 RELI Quaker\n2 RESN PRIVACY\n')
    .replace('2 PLAC Fairhaven, Colorado\n1 GRAD', '2 PLAC Fairhaven, Colorado\n2 NOTE Studied agronomy.\n2 SOUR @S1@\n3 PAGE class of 1983\n1 GRAD')
    .replace('0 TRLR', '0 @S1@ SOUR\n1 TITL Riverbend yearbook\n0 TRLR')
  const html = page(ged)
  assert.ok(lifeEvents(html).includes('Education Riverbend State College · 1983 · Fairhaven, Colorado 1 source · notes'))
  assert.match(html, /Studied agronomy\./)
  assert.match(section(html, 'Sources'), /Riverbend yearbook<div class=uses>Cited for: <a href="#cite-1-1">Education<\/a>/)
  assert.doesNotMatch(html, /Quaker|Religion/)
})

test('SSN and IDNO never reach a page, and the privacy check looks for them', () => {
  const ged = ada('1 SSN 555-00-1234\n1 IDNO 8812-QX\n2 TYPE Union card\n')
  assert.deepEqual(parseGedcom(ged).indi.get('I1').events.map(e => e.tag).filter(t => t === 'SSN' || t === 'IDNO'), [])
  assert.deepEqual(piiValues(ged).sort(), ['555-00-1234', '8812-QX'])
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinsite-indi-'))
  fs.writeFileSync(path.join(dir, 'tree.ged'), ged)
  const out = path.join(dir, 'site')
  buildSite({ gedcom: path.join(dir, 'tree.ged'), out, mediaRoot: dir }, { log: () => {} })
  assert.match(fs.readFileSync(path.join(out, 'I1.html'), 'utf8'), /Riverbend State College/)
  assert.deepEqual(findLeaks(piiValues(ged), out), [])
  fs.writeFileSync(path.join(out, 'I1.html'), 'Union card 8812-QX')
  assert.deepEqual(findLeaks(piiValues(ged), out), [{ file: 'I1.html', value: '8812-QX' }])
  fs.rmSync(dir, { recursive: true })
})

const PUBLIC = { anonymizeLiving: true, citations: false, notes: false }
function changes(oldGed, newGed, config = {}) {
  const cur = parseGedcom(newGed)
  return formatChanges(describe(diffTrees(parseGedcom(oldGed), cur), cur, config, { year: 2100 }))
}

test('What\'s new describes the new facts, and tells FACTs apart by TYPE', () => {
  const old = ada('1 FACT Red\n2 TYPE Hair color\n1 WILL\n2 DATE 2019\n')
  const cur = ada('1 FACT Red\n2 TYPE Hair color\n1 FACT Green\n2 TYPE Eye color\n1 NATU\n2 DATE 1972\n2 PLAC Denver, Colorado\n')
    .replace('1 RELI Quaker', '1 RELI Methodist')
  assert.equal(changes(old, cur), `Ada Quill (I1)
  Removed: religion Quaker
  Added: religion Methodist
  Removed: will 2019
  Added: Eye color Green
  Added: naturalization 1972, Denver, Colorado`, 'an undated fact pairs with nothing, as an occupation does')
  assert.match(changes(old, cur, PUBLIC), /Removed a will record/)
})

test('a value on several lines keeps them: line breaks on the page, "; " in What\'s new', () => {
  const ged = ada('1 DSCR Brown hair\n2 CONT Blue eyes\n2 DATE 1990\n')
  assert.equal(parseGedcom(ged).indi.get('I1').events.at(-1).val, 'Brown hair\nBlue eyes')
  assert.match(section(page(ged), 'Life events'), /<span class="lbl">Description<\/span> Brown hair<br>Blue eyes &middot; 1990/)
  assert.match(changes(GED, ged), /Added: description Brown hair; Blue eyes, 1990/)
})

test('a family event\'s value keeps its CONT lines too', () => {
  const ged = `0 @I1@ INDI\n1 NAME Ada /Quill/\n1 FAMS @F1@\n0 @F1@ FAM\n1 WIFE @I1@\n1 EVEN Moved west\n2 CONT by wagon\n2 TYPE Journey\n0 TRLR\n`
  assert.equal(parseGedcom(ged).fam.get('F1').events[0].val, 'Moved west\nby wagon')
})

test('the sample shows an education, a description on two lines, a business, a religion, a naturalization and probate', () => {
  const sample = fs.readFileSync(new URL('../sample/quill-rook.ged', import.meta.url), 'utf8')
  const { indi, fam } = parseGedcom(sample)
  const html = pid => new Renderer({ indi, fam, kin: new Kin(indi, fam, pid), copied: new Map() }).personPage(pid).html
  const events = pid => lifeEvents(html(pid))
  assert.ok(events('I10').includes('Education Saltmere Grammar School · 1920 · Saltmere, Tansy Shire, Westmarch'))
  assert.match(html('I10'), /<span class="lbl">Description<\/span> Tall and red-haired,<br>with a burn scar on the left hand from the forge</)
  assert.ok(events('I3').includes('Business Quill &amp; Son, wheelwrights · 1895 – 1930 · Fenwick Hollow, Tansy Shire, Westmarch'))
  assert.ok(events('I6').includes('Religion Lanternfield Chapel'))
  assert.ok(events('I8').includes('Naturalized 1907 · Port Ashby'))
  assert.equal(events('I1').at(-1), 'Probate 1911 · Saltmere, Tansy Shire, Westmarch')
})
