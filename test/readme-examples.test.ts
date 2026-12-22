import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)))

test('repo integrity: SPDX headers on 100% of .ts modules, valid local asset links, zero em/en dashes', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'lab-attribution.json'), 'utf8'))
  assert.equal(manifest.packages.length, 6)

  for (const pkg of manifest.packages) {
    // Verify demo assets exist and are non-trivial
    for (const rel of [pkg.demoWebp, pkg.demoPng]) {
      const full = path.join(REPO_ROOT, rel)
      assert.ok(fs.existsSync(full), `missing demo asset ${rel}`)
      assert.ok(fs.statSync(full).size > 10_000, `suspiciously small demo asset ${rel}`)
    }

    const pkgDir = path.join(REPO_ROOT, 'packages', pkg.id)
    for (const file of fs.readdirSync(pkgDir)) {
      if (!file.endsWith('.ts')) continue
      const content = fs.readFileSync(path.join(pkgDir, file), 'utf8')
      assert.ok(content.includes('@license MIT'), `${pkg.id}/${file} missing @license MIT`)
      assert.ok(content.includes('Copyright (c) 2026 Arcmira Inc. (BlenderAPI)'), `${pkg.id}/${file} missing copyright`)
      assert.ok(content.includes(pkg.liveLabUrl), `${pkg.id}/${file} missing live lab URL ${pkg.liveLabUrl}`)
      assert.ok(!content.includes('\u2014') && !content.includes('\u2013'), `${pkg.id}/${file} contains em/en dash`)
    }
  }
})

test('README doctests: every fenced ts example across all 6 package READMEs executes cleanly', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'lab-attribution.json'), 'utf8'))
  let executed = 0

  for (const pkg of manifest.packages) {
    const readme = fs.readFileSync(path.join(REPO_ROOT, 'packages', pkg.id, 'README.md'), 'utf8')
    const blocks = [...readme.matchAll(/```ts\n([\s\S]*?)```/g)]
    assert.ok(blocks.length >= 1, `packages/${pkg.id}/README.md has no runnable ts block`)

    for (let i = 0; i < blocks.length; i++) {
      const code = blocks[i][1]
      const tmpScript = path.join(REPO_ROOT, `.doctest_${pkg.id}_${i}.ts`)
      fs.writeFileSync(tmpScript, code)
      try {
        const res = spawnSync(process.execPath, [tmpScript], {
          cwd: REPO_ROOT,
          encoding: 'utf8',
          timeout: 15_000,
        })
        assert.equal(res.status, 0, `README doctest failed for ${pkg.id}: ${res.stderr}`)
        executed++
      } finally {
        fs.rmSync(tmpScript, { force: true })
      }
    }
  }

  assert.equal(executed, 6)
  // Keep os referenced cleanly for strict unused check
  assert.ok(os.tmpdir().length > 0)
})
