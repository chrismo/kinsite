// Writes the sample's invented deploy history before 2026: sample/news/<date>.changes.json for each step below.
// It walks the GEDCOM back in time from the tree before the 2026 deploys, then replays it forward through the real
// stampNews, so each file is what `kinsite news stamp` would have written that day. To add a scenario, add a step
// (and its entry in sample/news), run `node sample/history.mjs`, then re-pin the golden hashes:
// UPDATE_GOLDEN=1 node --test test/golden.test.mjs. With --check it writes nothing and fails when the stamps in
// sample/news differ from what it would write; the test suite runs that.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { diffTrees, readGedcom } from '../lib/diff.mjs'
import { stampNews } from '../lib/news.mjs'

const check = process.argv.includes('--check')
const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const sampleNews = path.join(repo, 'sample/news')

// --- record helpers -------------------------------------------------------------------------------------------
const split = text => {
  const recs = text.split(/^(?=0 )/m)
  return recs.map(r => ({ id: r.match(/^0 @(\w+)@/)?.[1] ?? null, text: r }))
}
const get = (text, id) => split(text).find(r => r.id === id)?.text
// A record the walk back brings back goes just before TRLR; the diff matches records by xref, not position.
function set(text, id, rec) {
  const recs = split(text)
  const i = recs.findIndex(r => r.id === id)
  if (rec === null) {
    if (i < 0) throw new Error(`set ${id}: not there to remove`)
    recs.splice(i, 1)
  } else if (i >= 0) recs[i] = { id, text: rec }
  else recs.splice(recs.length - 1, 0, { id, text: rec })
  return recs.map(r => r.text).join('')
}
const cut = (rec, s) => {
  if (rec.split(s).length !== 2) throw new Error(`cut: ${JSON.stringify(s)} is not in the record exactly once:\n${rec}`)
  return rec.replace(s, '')
}
const swap = (rec, a, b) => {
  if (rec.split(a).length !== 2) throw new Error(`swap: ${JSON.stringify(a)} is not in the record exactly once:\n${rec}`)
  return rec.replace(a, b)
}

// --- the deploys stamped since 2026, undone to get the tree as it was before them; a new stamp needs its undo here
const today = fs.readFileSync(path.join(repo, 'sample/quill-rook.ged'), 'utf8')
let s0 = today
s0 = set(s0, 'I1', cut(get(s0, 'I1'), '1 OCCU Wheelwright\n'))
s0 = set(s0, 'I8', cut(get(s0, 'I8'), '1 OCCU Lamplighter\n'))
s0 = set(s0, 'I6', cut(get(s0, 'I6'), '1 DEAT\n2 DATE 1958\n'))
s0 = set(s0, 'I10', swap(get(s0, 'I10'), '2 DATE 8 NOV 1906\n3 PHRASE day smudged in the register\n', '2 DATE 1906\n'))

// --- the invented history, oldest first -----------------------------------------------------------------------
// Each step's `before` gives, for each record it touches, that record's text before the deploy (null: not yet in
// the file), as a function of its text after. Walking the steps newest first from s0 gives every earlier tree.
const EMPTY = '0 HEAD\n1 GEDC\n2 VERS 7.0\n0 TRLR\n'

const steps = [
  { date: '2021-03-14', entries: ['starting-out'], before: 'EMPTY',
    adds: ['I3', 'I6', 'I9', 'I10', 'I12', 'I13', 'I14', 'F3', 'F4', 'O1', 'O2', 'O3', 'S1', 'S2', 'S3'] },
  // 2022: only the confidential occupation changes, so both deploys drop off the page and 2022 gets none.
  { date: '2022-02-06', before: { I13: r => cut(r, '2 RESN CONFIDENTIAL\n') } },
  { date: '2022-09-18', before: { I13: r => swap(r, '1 OCCU Lighthouse keeper\n', '1 OCCU Lightkeeper\n') } },
  // 2023: exactly two deploys, so no outline.
  {
    date: '2023-04-02', entries: ['rook-side'],
    before: { I4: () => null, I5: () => null, F2: () => null, I7: () => null, I6: r => cut(r, '1 FAMC @F2@\n') },
  },
  {
    date: '2023-10-29',
    before: {
      I3: r => cut(r, '1 OBJE @O2@\n2 CROP\n3 TOP 100\n3 LEFT 100\n3 HEIGHT 180\n3 WIDTH 140\n2 TITL Corwin, far left\n'),
      I6: r => cut(r, '1 OBJE @O2@\n2 CROP\n3 TOP 125\n3 LEFT 310\n3 HEIGHT 180\n3 WIDTH 140\n'),
      I9: r => cut(r, '1 OBJE @O2@\n'),
      I10: r => cut(cut(r, '1 OBJE @O1@\n1 OBJE @O2@\n2 CROP\n3 TOP 245\n3 LEFT 500\n3 HEIGHT 155\n3 WIDTH 120\n2 TITL Gideon, front, in the blue coat\n'),
        '1 NOTE Kept the family ledger.\n'),
      F3: r => cut(r, '1 MARR\n2 DATE 17 OCT 1897\n2 PLAC Lanternfield Chapel, Upper Fennel\n'),
    },
  },
  // 2024: a long year, to give the outline more links than fit in the window.
  {
    date: '2024-01-07', entries: ['quill-elders'],
    before: { I1: () => null, I2: () => null, F1: () => null, I3: r => cut(r, '1 FAMC @F1@\n') },
  },
  {
    date: '2024-01-21',
    before: {
      I1: r => cut(cut(cut(r, '1 DEAT\n2 DATE 1911\n2 PLAC Saltmere, Tansy Shire, Westmarch\n2 SOUR @S2@\n3 PAGE Plot 14\n'),
        '1 BURI\n2 PLAC Saltmere churchyard\n2 SOUR @S2@\n3 PAGE Plot 14\n'), '1 PROB\n2 DATE 1911\n2 PLAC Saltmere, Tansy Shire, Westmarch\n'),
    },
  },
  {
    // The Bible's date goes first again, with its note and citation.
    date: '2024-02-11', entries: ['family-bible'],
    before: {
      I1: r => {
        const bible = '1 DEAT\n2 DATE ABT 1910\n2 PLAC Marrowby, Tansy Shire, Westmarch\n'
        const extra = '2 NOTE The family Bible gives the winter of 1910; the stone in Saltmere reads\n3 CONT 1911 and may have been recut.\n' +
          '2 SOUR @S1@\n3 PAGE p. 12\n3 DATA\n4 TEXT Abner Quill, wheelwright, went to his rest in the snow of 1910\n'
        const saltmere = '1 DEAT\n2 DATE 1911\n2 PLAC Saltmere, Tansy Shire, Westmarch\n2 SOUR @S2@\n3 PAGE Plot 14\n'
        return swap(r, bible + extra + saltmere, saltmere + bible)
      },
    },
  },
  { date: '2024-03-03', entries: ['another-hollis'], before: { I8: () => null, F2: r => cut(r, '1 CHIL @I8@\n') } },
  { date: '2024-03-03', before: { I8: r => cut(r, '1 EMIG\n2 DATE 1901\n') } },
  {
    date: '2024-03-17',
    before: {
      I10: r => cut(swap(r, '1 NAME Gideon Osric /Quill/\n', '1 NAME Gideon /Quill/\n'),
        '1 EDUC Saltmere Grammar School\n2 DATE 1920\n2 PLAC Saltmere, Tansy Shire, Westmarch\n'),
    },
  },
  {
    date: '2024-04-14', entries: ['one-hollis'],
    before: {
      I7: () => '0 @I7@ INDI\n1 NAME Hollis /Rooke/\n1 SEX M\n1 BIRT\n2 DATE 1879\n1 FAMC @F2@\n',
      F2: r => swap(r, '1 CHIL @I6@\n', '1 CHIL @I6@\n1 CHIL @I7@\n'),
      I8: r => cut(r, '1 NOTE Wrote home twice a year.\n'),
    },
  },
  { date: '2024-05-05', before: { I5: r => cut(r, '1 CHR\n2 DATE 20 JUN 1852\n2 PLAC Lanternfield Chapel, Upper Fennel\n') } },
  {
    date: '2024-05-19',
    before: {
      I3: r => cut(swap(r, '2 DATE 12 MAY 1872\n2 PLAC Marrowby, Tansy Shire, Westmarch\n', '2 DATE 12 MAY 1872\n'),
        '1 RESI\n2 DATE FROM 1895 TO 1930\n2 PLAC 44 Quillon Ave, Fenwick Hollow, Tansy Shire, Westmarch\n'),
    },
  },
  { date: '2024-06-09', entries: ['harvest-show'], before: { I10: r => cut(r, '1 EVEN Blue ribbon\n2 TYPE Harvest show\n') } },
  { date: '2024-06-09', before: { I1: r => swap(r, 'in the deep snow of 1910', 'in the snow of 1910') } },
  { date: '2024-07-14', entries: ['census-1851'], before: { I1: r => cut(r, '1 SOUR @S3@\n2 PAGE Marrowby, 1851, sheet 4\n2 OBJE @O3@\n') } },
  // The first deploy of 25 Aug touches only the confidential occupation, so the outline has a lone "(2)".
  { date: '2024-08-25', before: { I13: r => swap(r, '2 DATE 1960\n2 RESN', '2 DATE 1960\n2 PLAC Saltmere Light\n2 RESN') } },
  {
    date: '2024-08-25',
    before: { I14: r => swap(r, '2 DATE 1928\n2 PLAC Marrowby, Tansy Shire, Westmarch\n', '2 DATE 1928\n') },
  },
  { date: '2024-09-08', entries: ['a-stranger'], before: { I15: () => null } },
  // Corwin's partner and son before his marriage: a partner and a spouse on one page.
  {
    date: '2024-09-29', entries: ['before-fennel'],
    before: {
      I11: () => null, F3: r => cut(r, '1 CHIL @I11@\n'),
      I3: r => cut(r, '1 FAMS @F6@\n'), I18: () => null, I19: () => null, F6: () => null,
    },
  },
  {
    date: '2024-10-13',
    before: {
      I12: r => cut(swap(r, 'Quietbrook, Tansy Shire', 'Quiet Brook, Tansy Shire'), '1 DEAT\n2 DATE 1990\n'),
      I10: r => swap(r, '1 NOTE Kept the family ledger. The ledger lists the shop telephone as\n2 CONT 555-555-0177 and the shop at 9 Brindle St.\n',
        '1 NOTE Kept the family ledger.\n'),
    },
  },
  // Gideon and Saffron's marriage year corrected, and their divorce: "divorced 1952" on the spouse line.
  {
    date: '2024-11-03',
    before: { F4: r => cut(swap(r, '2 DATE 1927\n', '2 DATE 1928\n'), '1 DIV\n2 DATE 1952\n2 PLAC Saltmere, Tansy Shire, Westmarch\n') },
  },
  { date: '2024-11-17', before: { I2: r => swap(r, '2 DATE 9 OCT 1921\n', '2 DATE 1921\n') } },
  {
    date: '2024-12-01',
    before: {
      I4: r => cut(r, '1 DEAT\n2 DATE BEF 1899\n'),
      I10: r => swap(r, '2 DATE 14 AUG 1979\n2 PLAC Marrowby,', '2 DATE 14 AUG 1979\n2 PLAC Fenwick Hollow,'),
    },
  },
  { date: '2024-12-01', entries: ['december-notes'], before: {} },
  { date: '2024-12-01', before: { I9: r => cut(r, '1 DEAT\n2 DATE 1987\n') } },
  { date: '2024-12-29', entries: ['year-end-2024'], before: {} },
  // 2025: exactly three deploys, the fewest that get an outline.
  // Hollis's partner and son: a family with NO MARR, so his page reads "Partner & children".
  {
    date: '2025-02-02', entries: ['hollis-overseas'],
    before: {
      I8: r => cut(cut(cut(r, '1 DEAT\n2 DATE\n3 PHRASE after 1920, overseas\n'), '1 FAMS @F5@\n'), '1 NATU\n2 DATE 1907\n2 PLAC Port Ashby\n'),
      I16: () => null, I17: () => null, F5: () => null,
    },
  },
  // Corwin and Fennel's banns and license, and a note and citation on their marriage: family events on both pages.
  {
    date: '2025-05-18', entries: ['chapel-register'],
    before: {
      F3: r => cut(cut(r, '1 MARB\n2 DATE SEP 1897\n2 PLAC Lanternfield Chapel, Upper Fennel\n1 MARL\n2 DATE 12 OCT 1897\n' +
        '2 PLAC Upper Fennel, Brindle Shire, Westmarch\n2 SOUR @S4@\n3 PAGE No. 211\n3 OBJE @O4@\n'),
      "2 NOTE Fennel's brother Hollis stood as witness.\n2 SOUR @S5@\n3 PAGE 1897, entry 14\n"),
      O4: () => null, S4: () => null, S5: () => null,
      I8: r => swap(r, '1 NOTE Wrote home twice a year. His last letter asked for replies to\n2 CONT hollis.rook@example.org.\n',
        '1 NOTE Wrote home twice a year.\n'),
    },
  },
  { date: '2025-08-10', entries: ['four-years'], before: {} },
]

if (steps[0].before !== 'EMPTY') throw new Error('the first step must start from the empty tree')

// --- walk back from s0 ----------------------------------------------------------------------------------------
const after = []
let cur = s0
for (let i = steps.length - 1; i >= 0; i--) {
  after[i] = cur
  const { before } = steps[i]
  if (before === 'EMPTY') {
    // What's left is what the first deploy adds. A record here that isn't in its list was added by a later step
    // that forgot to remove it (() => null) on the way back.
    const ids = split(cur).map(r => r.id).filter(id => id && id !== 'SUB1')
    if (ids.join() !== steps[i].adds.join()) throw new Error(`the first deploy would add ${ids}, not ${steps[i].adds}`)
    cur = EMPTY
    continue
  }
  for (const [id, f] of Object.entries(before)) {
    const was = get(cur, id)
    // A step that edits a record (r => ...) needs it there. One that brings a removed record back (() => text)
    // needs it gone, and one that removes it (() => null) needs it there, which set checks.
    if (!was && f.length) throw new Error(`${steps[i].date}: ${id} is not in the tree at this point`)
    const rec = f(was ?? null)
    if (was && !f.length && rec !== null) throw new Error(`${steps[i].date}: ${id} is already in the tree`)
    cur = set(cur, id, rec)
  }
}

// --- replay forward through stampNews, in a scratch directory -------------------------------------------------
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kinsite-history-'))
const news = path.join(out, 'news'), geds = path.join(out, 'geds')
fs.mkdirSync(news)
fs.mkdirSync(geds)
try {
  let prev = path.join(geds, '00-empty.ged')
  fs.writeFileSync(prev, EMPTY)
  steps.forEach((s, i) => {
    for (const e of s.entries ?? []) fs.copyFileSync(path.join(sampleNews, `${e}.md`), path.join(news, `${e}.md`))
    const ged = path.join(geds, `${String(i + 1).padStart(2, '0')}-${s.date}.ged`)
    fs.writeFileSync(ged, after[i])
    const [y, m, d] = s.date.split('-').map(Number)
    const file = stampNews({ news, gedcom: ged }, prev, { today: new Date(y, m - 1, d, 12), log: () => {} })
    if (!file) throw new Error(`${s.date}: nothing stamped`)
    prev = ged
  })

  // --- the newest invented tree must lead into the 2026 deploys already stamped ----------------------------------
  // One diff across them all is compared with their changes put together, which holds while no fact changes in
  // more than one of them.
  const strip = c => JSON.stringify(c, (k, v) => (k === 'source' ? undefined : v))
  const want = fs.readdirSync(sampleNews).filter(f => /^\d{4}-.*\.changes\.json$/.test(f) && f >= '2026').flatMap(f =>
    JSON.parse(fs.readFileSync(path.join(sampleNews, f), 'utf8')).changes).map(strip).sort()
  const old = path.join(geds, 's0.ged'), now = path.join(geds, 'today.ged')
  fs.writeFileSync(old, s0)
  fs.writeFileSync(now, today)
  const got = diffTrees(readGedcom(old), readGedcom(now)).map(strip).sort()
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    throw new Error('the deploys stamped since 2026 do not follow from the invented history. After stamping a new ' +
      `deploy on the sample, undo its changes where s0 is made, near the top.\nwant ${want.join('\n')}\ngot ${got.join('\n')}`)
  }

  // --- replace the sample's stamps from before 2026 with the new ones, or with --check compare them -------------
  const stamp = /^\d{4}-\d{2}-\d{2}(-\d+)?\.changes\.json$/
  const older = f => stamp.test(f) && f < '2026'
  const made = fs.readdirSync(news).filter(older), had = fs.readdirSync(sampleNews).filter(older)
  if (check) {
    const read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8')
    const stale = [...new Set([...had, ...made])].filter(f => !had.includes(f) || !made.includes(f) || read(news, f) !== read(sampleNews, f))
    if (stale.length) throw new Error(`sample/news differs from what sample/history.mjs writes: ${stale.join(', ')}`)
  } else {
    for (const f of made) fs.copyFileSync(path.join(news, f), path.join(sampleNews, f))
    for (const f of had.filter(f => !made.includes(f))) fs.rmSync(path.join(sampleNews, f))
    console.log(`Wrote ${made.length} deploys to sample/news; the 2026 deploys follow from them.`)
  }
} finally {
  fs.rmSync(out, { recursive: true, force: true })
}
