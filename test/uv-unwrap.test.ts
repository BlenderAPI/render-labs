import test from 'node:test'
import assert from 'node:assert/strict'
import {
  UV_MESH_IDS,
  UV_SEAM_MODES,
  UV_SOLVERS,
  computeUv,
  normalizeUvState,
  packIslands,
  safeMipLevel,
  unwrap,
} from '../packages/uv-unwrap/index.ts'

test('uv-unwrap: exhaustive 36-config matrix (4 meshes x 3 solvers x 3 seam modes) has zero NaNs and valid [0,1] packing', () => {
  let combos = 0
  for (const mesh of UV_MESH_IDS) {
    for (const solver of UV_SOLVERS) {
      for (const seams of UV_SEAM_MODES) {
        combos++
        const res = unwrap({
          mesh,
          seams,
          solver,
          slimIterations: 6,
          applyScale: false,
          zScale: 1,
        })
        assert.ok(res.charts.charts.length >= 1, `no charts for ${mesh}/${solver}/${seams}`)
        const packed = packIslands(res, 0.02)
        assert.ok(packed.uv.length > 0 && packed.uv.length % 2 === 0)
        assert.ok(packed.efficiency > 0 && packed.efficiency <= 1, `bad efficiency ${packed.efficiency}`)
        for (let i = 0; i < packed.uv.length; i++) {
          const v = packed.uv[i]
          assert.ok(Number.isFinite(v), `non-finite UV on ${mesh}/${solver}/${seams}`)
          assert.ok(v >= -1e-6 && v <= 1 + 1e-6, `UV out of [0,1] on ${mesh}/${solver}/${seams}: ${v}`)
        }
      }
    }
  }
  assert.equal(combos, 36)
})

test('uv-unwrap: full computeUv pipeline + safeMipLevel monotonicity', () => {
  const base = normalizeUvState({ mesh: 'cylinder', seams: 'clean', solver: 'lscm', applyScale: false, zScale: 3 })
  const fixed = normalizeUvState({ mesh: 'cylinder', seams: 'clean', solver: 'slim', applyScale: true, zScale: 3, slimIterations: 10 })
  const rBase = computeUv(base)
  const rFixed = computeUv(fixed)

  assert.ok(Number.isFinite(rBase.metrics.areaMean) && Number.isFinite(rFixed.metrics.areaMean))
  assert.ok(rFixed.metrics.areaMean < rBase.metrics.areaMean, 'applying scale + SLIM should lower area stretch on 3x stretched cylinder')

  assert.ok(safeMipLevel(0.02, 2048) >= safeMipLevel(0.02, 512))
  assert.ok(safeMipLevel(0.04, 1024) >= safeMipLevel(0.005, 1024))
})
