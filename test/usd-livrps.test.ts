import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ARCS,
  ATTRS,
  FILES,
  LOOKS,
  allComposeStates,
  layerText,
  resolveAll,
  usdzExtraSize,
  usdzLayout,
  type Arc,
  type ZipEntry,
} from '../packages/usd-livrps/index.ts'

test('usd-livrps: exhaustive 384-state LIVRPS dominance and non-empty #usda 1.0 layers', () => {
  const states = allComposeStates()
  assert.equal(states.length, 384)

  const rank: Record<Arc, number> = { L: 0, I: 1, V: 2, R: 3, P: 4, S: 5 }

  for (const state of states) {
    const { stack, resolved } = resolveAll(state)
    // Stack must never carry opinions from a muted arc or unloaded payload (root shot.usda always remains as empty anchor)
    for (const entry of stack) {
      if (state.muted.has(entry.arc)) {
        assert.equal(Object.keys(entry.opinions).length, 0, `muted arc ${entry.arc} contributed opinions from ${entry.file}`)
      }
      if (!state.loaded) assert.notEqual(entry.arc, 'P', 'unloaded payload leaked into stack')
    }
    // Every resolved winner must be the strongest (lowest index in stack, strictly following LIVRPS order)
    for (const attr of ATTRS) {
      const r = resolved[attr]
      if (r.opinions.length > 0) {
        assert.equal(r.winner, r.opinions[0])
        const winnerArc = stack[r.winner].arc
        for (const idx of r.opinions.slice(1)) {
          assert.ok(rank[winnerArc] <= rank[stack[idx].arc], `LIVRPS violation on ${attr}: ${winnerArc} vs ${stack[idx].arc}`)
        }
      } else {
        assert.equal(r.winner, -1)
      }
    }
  }

  for (const f of FILES) {
    for (const look of LOOKS) {
      const usda = layerText(f, look)
      assert.ok(usda.startsWith('#usda 1.0'), `missing #usda 1.0 header on ${f}/${look}`)
    }
  }
})

test('usd-livrps: 1,000 randomized USDZ layouts enforce strict 64-byte data alignment & zero overlap', () => {
  let seed = 4339
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed
  }

  for (let trial = 0; trial < 1000; trial++) {
    const count = 1 + (rand() % 12)
    const entries: ZipEntry[] = []
    for (let i = 0; i < count; i++) {
      const nameLen = 4 + (rand() % 140)
      const name = `assets/t${trial}_${i}_` + 'a'.repeat(nameLen) + '.usdc'
      const size = rand() % 500_000
      entries.push({ name, size })
    }
    const layout = usdzLayout(entries)
    assert.equal(layout.records.length, count)
    let cursor = 0
    for (const rec of layout.records) {
      assert.equal(rec.data % 64, 0, `USDZ alignment broken: data=${rec.data} on ${rec.name}`)
      assert.ok(rec.header >= cursor, `overlapping record: header=${rec.header} < cursor=${cursor}`)
      assert.ok(rec.data > rec.header)
      cursor = rec.data + rec.size
    }
    assert.ok(layout.central >= cursor)
    assert.ok(layout.total > layout.central)
  }

  for (let off = 0; off < 256; off++) {
    const extra = usdzExtraSize(off)
    assert.equal((off + extra) % 64, 0)
  }
})
