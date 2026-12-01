import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parseGedcom } from '../lib/gedcom.mjs'
import { Kin } from '../lib/kin.mjs'
import { Renderer } from '../lib/render.mjs'
import { anonymize } from '../lib/living.mjs'

// Invented. Ada and Bram had Cora but never married (NO MARR); Ada later married Dell, Cora's stepfather.
const ged = (f1 = '1 NO MARR\n') => `0 HEAD
1 GEDC
2 VERS 7.0
0 @I1@ INDI
1 NAME Ada /Quill/
1 SEX F
1 BIRT
2 DATE 1860
1 FAMS @F1@
1 FAMS @F2@
0 @I2@ INDI
1 NAME Bram /Fenwick/
1 SEX M
1 FAMS @F1@
0 @I3@ INDI
1 NAME Cora /Fenwick/
1 SEX F
1 BIRT
2 DATE 1888
1 FAMC @F1@
2 PEDI BIRTH
1 FAMC @F2@
2 PEDI OTHER
3 PHRASE stepdaughter
0 @I4@ INDI
1 NAME Dell /Marsh/
1 SEX M
1 FAMS @F2@
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I1@
1 CHIL @I3@
${f1}0 @F2@ FAM
1 HUSB @I4@
1 WIFE @I1@
1 CHIL @I3@
1 MARR
2 DATE 27 JUN 1898
0 TRLR
`

const page = (text, pid = 'I1') => {
  const { indi, fam } = parseGedcom(text)
  return new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1') }).personPage(pid).html
}
const plain = html => html.replace(/<[^>]+>/g, '')
const families = html => [...html.matchAll(/<h3>([^<]*)<\/h3><ul class=rel>(.*?)<\/ul>/g)]
  .map(([, h, items]) => [h, ...[...items.matchAll(/<li>(.*?)<\/li>/g)].map(m => plain(m[1].replace(/<div class="card fam">.*/, '')))])

test('NO MARR is read as a family non-event, with its date, phrase and RESN', () => {
  const { fam } = parseGedcom(ged('1 NO MARR\n2 DATE TO 24 MAR 1880\n3 PHRASE as of the census\n2 RESN PRIVACY\n'))
  assert.deepEqual(fam.get('F1').events, [{ tag: 'NO MARR', date: 'TO 24 MAR 1880', phrase: 'as of the census', resn: 'PRIVACY' }])
  assert.deepEqual(fam.get('F1').marrs, [])
  assert.deepEqual(fam.get('F2').events, [])
  assert.deepEqual(parseGedcom(ged('1 NO DEAT\n')).fam.get('F1').events, [], 'other NO tags are not marriages')
})

test('a couple with an undated NO MARR and no MARR are partners, not spouses', () => {
  assert.deepEqual(families(page(ged())), [
    ['Partner &amp; children', 'Bram Fenwick (not married)', 'Cora Fenwick (1888–)'],
    ['Spouse &amp; children', 'Dell Marsh (m. 27 JUN 1898)', 'Cora Fenwick (1888–) (stepdaughter; main parents: Bram Fenwick and Ada Quill)'],
  ])
  assert.deepEqual(families(page(ged(), 'I2'))[0], ['Partner &amp; children', 'Ada Quill (1860–) (not married)', 'Cora Fenwick (1888–)'])
})

test('a family with neither MARR nor NO MARR stays "Spouse & children"', () => {
  assert.deepEqual(families(page(ged('')))[0], ['Spouse &amp; children', 'Bram Fenwick', 'Cora Fenwick (1888–)'])
})

test('a dated NO MARR says "not married as of" and keeps "Spouse & children"', () => {
  const as = (f1, want) => assert.deepEqual(families(page(ged(f1)))[0].slice(0, 2), ['Spouse &amp; children', `Bram Fenwick (${want})`], f1)
  as('1 NO MARR\n2 DATE TO 24 MAR 1880\n', 'not married as of 24 MAR 1880')
  as('1 NO MARR\n2 DATE TO 1880\n3 PHRASE census day\n', 'not married as of 1880 (census day)')
  as('1 NO MARR\n2 DATE FROM 1875 TO 1880\n', 'not married from 1875 to 1880')
  as('1 NO MARR\n2 DATE FROM 1875\n', 'not married from 1875')
  as('1 NO MARR\n2 DATE 1880\n', 'not married as of 1880')
})

test('a MARR outweighs an undated NO MARR, and a dated one shows under the marriage', () => {
  assert.deepEqual(families(page(ged('1 NO MARR\n2 DATE TO 1880\n1 MARR\n2 DATE 1885\n')))[0].slice(0, 2),
    ['Spouse &amp; children', 'Bram Fenwick (m. 1885)not married as of 1880'])
  assert.deepEqual(families(page(ged('1 NO MARR\n1 MARR\n2 DATE 1885\n')))[0].slice(0, 2),
    ['Spouse &amp; children', 'Bram Fenwick (m. 1885)'])
  assert.deepEqual(families(page(ged('1 NO MARR\n1 MARR\n2 RESN PRIVACY\n')))[0].slice(0, 2),
    ['Spouse &amp; children', 'Bram Fenwick'], 'a restricted marriage is still a marriage')
})

test('a restricted NO MARR is left out', () => {
  assert.deepEqual(families(page(ged('1 NO MARR\n2 RESN PRIVACY\n')))[0].slice(0, 2), ['Spouse &amp; children', 'Bram Fenwick'])
})

test('the sample has a partner beside a spouse on one page, and a partner alone on another', () => {
  const sample = fs.readFileSync(new URL('../sample/quill-rook.ged', import.meta.url), 'utf8')
  const heads = pid => families(page(sample, pid)).filter(([h]) => h.endsWith('children')).map(([h, partner]) => [h, partner])
  assert.deepEqual(heads('I3'), [
    ['Partner &amp; children', 'Rue Thatcher (1873–1940) (not married)'],
    ['Spouse &amp; children', 'Fennel Rook (1876–1958) (m. 17 OCT 1897 Lanternfield Chapel, Upper Fennel)'],
  ])
  assert.deepEqual(heads('I8'), [['Partner &amp; children', 'Maren Sallow (1884–1951) (not married)']])
})

test('with anonymizeLiving a living couple keeps no NO MARR', () => {
  const { indi, fam } = parseGedcom(ged().replace('2 DATE 1860', '2 DATE 1990'))
  assert.deepEqual(anonymize(indi, fam, 2026).fam.get('F1').events, [])
})
