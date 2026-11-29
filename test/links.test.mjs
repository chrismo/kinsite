// Plain http(s) URLs in notes, citations, captions and event values are links (#77).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { linkify } from '../lib/html.mjs'
import { parseGedcom } from '../lib/gedcom.mjs'
import { Renderer } from '../lib/render.mjs'
import { Kin } from '../lib/kin.mjs'

const a = url => `<a href="${url}">${url}</a>`

test('linkify escapes text and makes each http(s) URL a link, trailing punctuation outside', () => {
  assert.equal(linkify('See also https://example.com/pollard-family.'), `See also ${a('https://example.com/pollard-family')}.`)
  assert.equal(linkify('(http://example.com/x), then'), `(${a('http://example.com/x')}), then`)
  assert.equal(linkify('Two: https://a.example/1, https://b.example/2!'), `Two: ${a('https://a.example/1')}, ${a('https://b.example/2')}!`)
  assert.equal(linkify('https://example.org/ark:/99999/1:1:ABCD-123'), a('https://example.org/ark:/99999/1:1:ABCD-123'))
  assert.equal(linkify('Tom & Jerry <b>'), 'Tom &amp; Jerry &lt;b&gt;')
  assert.equal(linkify(''), '')
  assert.equal(linkify(undefined), '')
})

test('linkify escapes the href and the text, so a URL cannot carry markup', () => {
  assert.equal(linkify('https://example.org/q?a=1&b=2'), a('https://example.org/q?a=1&amp;b=2'))
  assert.equal(linkify('"https://example.org/x"onmouseover=alert(1)'),
    `&quot;${a('https://example.org/x')}&quot;onmouseover=alert(1)`)
  assert.equal(linkify('<https://example.org/x>'), `&lt;${a('https://example.org/x')}&gt;`)
  assert.equal(linkify("https://example.org/it's"), a('https://example.org/it&#x27;s'))
})

test('a URL keeps parentheses it opens itself, and only those', () => {
  assert.equal(linkify('See https://en.wikipedia.org/wiki/Foo_(bar).'), `See ${a('https://en.wikipedia.org/wiki/Foo_(bar)')}.`)
  assert.equal(linkify('(see https://en.wikipedia.org/wiki/Foo_(bar))'), `(see ${a('https://en.wikipedia.org/wiki/Foo_(bar)')})`)
  assert.equal(linkify('https://example.org/a_(b)_c, next'), `${a('https://example.org/a_(b)_c')}, next`)
  assert.equal(linkify('https://example.org/a(b'), `${a('https://example.org/a')}(b`)
})

test('linkify cleans each piece; a URL the cleaning changes is shown cleaned, not linked', () => {
  const clean = s => s.replace(/\d{3}-\d{3}-\d{4}/g, '[phone]')
  assert.equal(linkify('Call 555-555-0142 or see https://example.com/x', clean), `Call [phone] or see ${a('https://example.com/x')}`)
  assert.equal(linkify('https://example.com/rec?id=555-123-4567 here', clean), 'https://example.com/rec?id=[phone] here')
})

test('linkify leaves other schemes and bare hosts as text', () => {
  for (const s of ['javascript:alert(1)', 'ftp://example.org/x', 'mailto:x', 'example.org/x', 'https://', 'see https:// here']) {
    assert.doesNotMatch(linkify(s), /<a /, s)
  }
})

const GED = `0 HEAD
1 GEDC
2 VERS 7.0
0 @I1@ INDI
1 NAME Edna /Pollard/
1 NOTE See also https://example.com/pollard-family.
1 OBJE @O1@
2 TITL Edna at https://example.com/caption
1 BIRT
2 DATE 1931
1 OCCU Beekeeper, https://example.com/bees
1 EVEN
2 TYPE Memorial https://example.com/type
2 DATE 2020
2 NOTE Pictured at https://example.com/event-note
1 BURI
2 PLAC Fernhollow, Wexmoor
2 SOUR @S1@
3 PAGE https://example.com/memorial/12345/edna-pollard
3 DATA
4 TEXT Copied from https://example.com/text
3 NOTE Record link: https://example.org/ark:/99999/1:1:ABCD-123
0 @O1@ OBJE
1 FILE edna.jpg
2 TITL Edna, from https://example.com/title
0 @S1@ SOUR
1 TITL Find a Grave
1 PUBL https://example.com/memorial
1 NOTE Indexed at https://example.com/source-note
0 TRLR
`

const page = (opts = {}) => {
  const { indi, fam } = parseGedcom(GED)
  const copied = new Map([['edna.jpg', 'media/edna.jpg']])
  return new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied, ...opts }).personPage('I1').html
}

test('URLs in person and event notes, citations, source details, captions, event values and TYPE are links', () => {
  const html = page()
  assert.match(html, new RegExp(`<div class=note>See also ${a('https://example.com/pollard-family')}\\.</div>`))
  for (const url of [
    'https://example.com/caption', 'https://example.com/title', 'https://example.com/bees', 'https://example.com/type',
    'https://example.com/event-note', 'https://example.com/memorial/12345/edna-pollard', 'https://example.com/text',
    'https://example.org/ark:/99999/1:1:ABCD-123', 'https://example.com/memorial', 'https://example.com/source-note',
  ]) assert.ok(html.includes(a(url)), url)
})

test('alt text and titles keep URLs as plain text', () => {
  const html = page()
  for (const m of html.matchAll(/(?:alt|title)="([^"]*)"/g)) assert.doesNotMatch(m[1], /<a /)
  assert.match(html, /alt="Edna, from https:\/\/example\.com\/title"/)
})

test('a photo page lists a caption with a URL as a link, but the outline label stays text', () => {
  const ged = GED.replace('1 OBJE @O1@\n2 TITL Edna at https://example.com/caption',
    '1 OBJE @O1@\n2 TITL Edna at https://example.com/caption\n2 CROP\n3 TOP 1\n3 LEFT 1\n3 HEIGHT 5\n3 WIDTH 5')
  const { indi, fam } = parseGedcom(ged)
  const r = new Renderer({ indi, fam, kin: new Kin(indi, fam, 'I1'), copied: new Map([['edna.jpg', 'media/edna.jpg']]),
    sizes: new Map([['edna.jpg', { width: 10, height: 10 }]]) })
  const html = r.photoPage('O1')
  assert.ok(html.includes(`<span class=cn>Edna at ${a('https://example.com/caption')}</span>`))
  const label = html.match(/<a class="who[^>]*>(.*?)<\/a>/)[1]
  assert.doesNotMatch(label, /<a /)
})
