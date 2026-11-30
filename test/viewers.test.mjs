import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { loadConfig } from '../lib/config.mjs'
import { buildSite } from '../lib/build.mjs'
import { readViewers, viewerHash, viewerScript } from '../lib/viewers.mjs'

const HERE = path.dirname(new URL(import.meta.url).pathname)
const SAMPLE = path.join(HERE, '../sample/kinsite.config.json')

function tmp(name, content) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinsite-viewers-'))
  const file = path.join(dir, name)
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
  return { dir, file }
}

test('viewerHash ignores case and surrounding space', () => {
  assert.equal(viewerHash(' Abner@Example.org '), viewerHash('abner@example.org'))
  assert.match(viewerHash('abner@example.org'), /^[0-9a-f]{64}$/)
  assert.notEqual(viewerHash('abner@example.org'), viewerHash('briony@example.org'))
})

test('readViewers maps each email hash to a person and warns about unknown people', () => {
  const { dir, file } = tmp('viewers.json', { 'Abner@example.org': 'I1', 'nobody@example.org': 'I99', 'both@example.org': 'I1' })
  const warnings = []
  const v = readViewers(file, new Map([['I1', {}], ['I2', {}]]), w => warnings.push(w))
  assert.deepEqual(v.byHash, { [viewerHash('abner@example.org')]: 'I1', [viewerHash('both@example.org')]: 'I1' })
  assert.deepEqual(v.ids, ['I1'])
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /@I99@/)
  assert.doesNotMatch(warnings[0], /nobody@example\.org/, 'warnings never print an email')
  fs.rmSync(dir, { recursive: true })
})

test('readViewers keeps the default focus for a viewer the build anonymizes, and says so', () => {
  const { dir, file } = tmp('viewers.json', { 'kestrel@example.org': 'I13', 'abner@example.org': 'I1' })
  const warnings = []
  const v = readViewers(file, new Map([['I1', {}], ['I13', { private: true }]]), w => warnings.push(w))
  assert.deepEqual(v.ids, ['I1'])
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /@I13@.*anonymize/)
  assert.doesNotMatch(warnings[0], /kestrel@example\.org/)
  fs.rmSync(dir, { recursive: true })
})

test('readViewers accepts IDs written with @ signs', () => {
  const { dir, file } = tmp('viewers.json', { 'a@example.org': '@I2@' })
  assert.deepEqual(readViewers(file, new Map([['I2', {}]]), () => {}).ids, ['I2'])
  fs.rmSync(dir, { recursive: true })
})

test('readViewers rejects a file that is not an object of strings', () => {
  for (const bad of [['a@example.org'], { 'a@example.org': 3 }]) {
    const { dir, file } = tmp('viewers.json', bad)
    assert.throws(() => readViewers(file, new Map(), () => {}), /viewers/)
    fs.rmSync(dir, { recursive: true })
  }
})

test('config: viewers resolves against the config directory; identity defaults to Cloudflare Access', () => {
  const { dir, file } = tmp('kinsite.config.json', { gedcom: 'x.ged', viewers: 'private/viewers.json' })
  const c = loadConfig(file)
  assert.equal(c.viewers, path.join(dir, 'private/viewers.json'))
  assert.equal(c.identity, '/cdn-cgi/access/get-identity')
  fs.rmSync(dir, { recursive: true })
  const plain = tmp('kinsite.config.json', { gedcom: 'x.ged' })
  assert.equal(loadConfig(plain.file).viewers, null)
  fs.rmSync(plain.dir, { recursive: true })
})

test('config: viewers must be a path and identity a URL string', () => {
  for (const bad of [{ viewers: true }, { identity: 5 }]) {
    const { dir, file } = tmp('kinsite.config.json', { gedcom: 'x.ged', ...bad })
    assert.throws(() => loadConfig(file), /viewers|identity/)
    fs.rmSync(dir, { recursive: true })
  }
})

function sampleBuild(viewers) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kinsite-viewers-site-'))
  const v = viewers && tmp('viewers.json', viewers)
  const logs = []
  buildSite(loadConfig(SAMPLE, { out, viewers: v?.file }), { log: l => logs.push(l) })
  const read = f => fs.readFileSync(path.join(out, f), 'utf8')
  const done = () => { fs.rmSync(out, { recursive: true }); if (v) fs.rmSync(v.dir, { recursive: true }) }
  return { out, read, logs, done }
}

test('without viewers the site has no viewer script and no per-viewer blocks', () => {
  const s = sampleBuild()
  assert.equal(fs.existsSync(path.join(s.out, 'viewer.js')), false)
  assert.doesNotMatch(s.read('index.html'), /data-viewer|viewer\.js/)
  assert.doesNotMatch(s.read('I1.html'), /data-viewer|viewer\.js/)
  s.done()
})

test('with viewers, pages carry each viewer\'s chart and path, and viewer.js holds hashes, never emails', () => {
  // Sample focus is I10 (Gideon). I1 is his grandfather Abner; I13 is his child Kestrel.
  const s = sampleBuild({ 'abner@example.org': 'I1', 'kestrel@example.org': 'I13' })
  const js = s.read('viewer.js')
  assert.doesNotMatch(js, /example\.org/)
  assert.match(js, new RegExp(viewerHash('abner@example.org')))
  assert.match(js, /\/cdn-cgi\/access\/get-identity/)

  const index = s.read('index.html')
  assert.match(index, /<script src=viewer\.js><\/script>/)
  assert.match(index, /<div class=home><h2>Family of Gideon Osric Quill<\/h2>/, 'the focus person stays the default')
  assert.match(index, /<template data-viewer=I1><h2>Family of Abner Quill<\/h2><div class="pedwrap"><svg/)
  assert.match(index, /<template data-viewer=I13><h2>Family of Kestrel Quill<\/h2><div class="pedwrap"><svg/)

  const corwin = s.read('I3.html') // Abner's son, Gideon's father
  assert.match(corwin, /<div class=home><div class=descent><span class=lbl>Path to Gideon Osric Quill/)
  assert.match(corwin, /<template data-viewer=I1><div class=descent><span class=lbl>Path to Abner Quill \(1 steps\)/)

  const abner = s.read('I1.html')
  assert.match(abner, /<template data-viewer=I1><\/template>/, 'a viewer\'s own page has no path')
  assert.match(abner, /<script src=viewer\.js><\/script>/)
  s.done()
})

test('a viewer mapped to an unknown person is left out with a warning', () => {
  const s = sampleBuild({ 'abner@example.org': 'I1', 'gone@example.org': 'I404' })
  assert.ok(s.logs.some(l => /warning: .*@I404@/.test(l)))
  assert.doesNotMatch(s.read('index.html'), /data-viewer=I404/)
  s.done()
})

// Runs viewer.js against a stand-in page: one .home block with a default child and templates.
function fakePage({ email, stored, identityOk = true, status = 200 } = {}) {
  const home = {
    children: [{ id: 'default' }],
    templates: { I1: { content: { cloneNode: () => ({ id: 'abner' }) } } },
    querySelector(sel) { return this.templates[sel.match(/data-viewer="?(\w+)/)[1]] ?? null },
    replaceChildren(...nodes) { this.children = nodes; this.replaced = true },
  }
  const store = new Map(stored ? [['kinsite-viewer', stored]] : [])
  const fetched = []
  const ctx = {
    document: { querySelectorAll: () => [home] },
    sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    fetch: async url => {
      fetched.push(url)
      if (!identityOk) throw new Error('offline')
      return { ok: status < 400, json: async () => ({ email }) }
    },
    crypto: globalThis.crypto, TextEncoder,
  }
  return { home, store, fetched, ctx }
}

const settle = () => new Promise(r => setTimeout(r, 20))

test('viewer.js swaps in the logged-in viewer\'s blocks and remembers them for the session', async () => {
  const page = fakePage({ email: 'Abner@Example.org' })
  vm.runInNewContext(viewerScript({ [viewerHash('abner@example.org')]: 'I1' }, '/who'), page.ctx)
  await settle()
  assert.deepEqual(page.fetched, ['/who'])
  assert.deepEqual(page.home.children, [{ id: 'abner' }])
  assert.equal(page.store.get('kinsite-viewer'), 'I1')
})

test('viewer.js uses the remembered viewer without asking again', async () => {
  const page = fakePage({ stored: 'I1' })
  vm.runInNewContext(viewerScript({}, '/who'), page.ctx)
  await settle()
  assert.deepEqual(page.fetched, [])
  assert.deepEqual(page.home.children[0], { id: 'abner' })
})

test('viewer.js leaves the page alone for an unknown viewer or a failed lookup', async () => {
  const cases = [[{ email: 'stranger@example.org' }, ''], [{}, ''], [{ identityOk: false }, undefined], [{ status: 503 }, undefined]]
  for (const [opts, stored] of cases) {
    const page = fakePage(opts)
    vm.runInNewContext(viewerScript({ [viewerHash('abner@example.org')]: 'I1' }, '/who'), page.ctx)
    await settle()
    assert.equal(page.home.replaced, undefined)
    assert.equal(page.store.get('kinsite-viewer'), stored, 'an answer is remembered; a failed lookup is asked again on the next page')
  }
})
