// Site config: a JSON file whose relative paths resolve against its own directory.
import fs from 'node:fs'
import path from 'node:path'
import { DEFAULT_TITLE } from './render.mjs'

export const DEFAULTS = {
  title: DEFAULT_TITLE,
  focus: null,
  out: 'site',
  mediaRoot: '.',
  anonymizeLiving: false,
  citations: true,
  notes: true,
  news: null,
  who: 'who',
  viewers: null,
  identity: '/cdn-cgi/access/get-identity',
}
const PATHS = ['gedcom', 'out', 'mediaRoot', 'who']
const FLAGS = ['anonymizeLiving', 'citations', 'notes']

export function loadConfig(file, overrides = {}) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  for (const k of Object.keys(raw)) {
    if (k !== 'gedcom' && !(k in DEFAULTS)) throw new Error(`unknown config key: ${k} (in ${file})`)
  }
  const set = Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== undefined))
  const c = { ...DEFAULTS, ...raw, ...set }
  if (!c.gedcom) throw new Error(`config needs a "gedcom" path (in ${file})`)
  for (const k of FLAGS) {
    if (typeof c[k] !== 'boolean') throw new Error(`${k} must be true or false, not ${JSON.stringify(c[k])} (in ${file})`)
  }
  if (typeof c.who !== 'string') throw new Error(`who must be a directory path, not ${JSON.stringify(c.who)} (in ${file})`)
  if (c.news !== null && typeof c.news !== 'string') throw new Error(`news must be a directory path, not ${JSON.stringify(c.news)} (in ${file})`)
  if (c.viewers !== null && typeof c.viewers !== 'string') throw new Error(`viewers must be a file path, not ${JSON.stringify(c.viewers)} (in ${file})`)
  if (typeof c.identity !== 'string') throw new Error(`identity must be a URL, not ${JSON.stringify(c.identity)} (in ${file})`)
  const base = path.dirname(path.resolve(file))
  for (const k of PATHS) c[k] = path.resolve(base, c[k])
  if (c.news) c.news = path.resolve(base, c.news)
  if (c.viewers) c.viewers = path.resolve(base, c.viewers)
  return c
}
