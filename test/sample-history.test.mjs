import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

test("the sample's stamps before 2026 are what sample/history.mjs writes", () => {
  const run = spawnSync(process.execPath, ['sample/history.mjs', '--check'], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
})
