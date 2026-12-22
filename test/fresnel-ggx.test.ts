import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CONDUCTORS,
  DIELECTRICS,
  MEASURED_CONDUCTORS,
  MEASURED_DIELECTRICS,
  brewsterDeg,
  directionalAlbedo,
  f0Conductor,
  f0Dielectric,
  f82EdgeTint,
  fresnelConductor,
  fresnelDielectric,
  ndfProjectedArea,
  sampleGgxVndf,
  schlick,
  smithG1,
  smithG2,
} from '../packages/fresnel-ggx/index.ts'

test('fresnel-ggx: exact dielectric laws (normal incidence, Brewster Rp=0, grazing -> 1, Rs >= Rp)', () => {
  for (const d of DIELECTRICS) {
    if (d.id === 'custom') continue
    const f0 = f0Dielectric(d.ior)
    const normal = fresnelDielectric(1.0, d.ior)
    assert.ok(Math.abs(normal.avg - f0) < 1e-12, `${d.id} normal incidence mismatch`)
    assert.ok(Math.abs(normal.s - normal.p) < 1e-12)

    const bRad = (brewsterDeg(d.ior) * Math.PI) / 180
    const atBrewster = fresnelDielectric(Math.cos(bRad), d.ior)
    assert.ok(atBrewster.p < 1e-12, `${d.id} Rp at Brewster = ${atBrewster.p}`)
    assert.ok(atBrewster.s > 0)

    const graze = fresnelDielectric(1e-6, d.ior)
    assert.ok(graze.avg > 0.9999 && graze.avg <= 1.000001)

    for (let deg = 0; deg <= 89; deg += 5) {
      const pol = fresnelDielectric(Math.cos((deg * Math.PI) / 180), d.ior)
      assert.ok(pol.s + 1e-12 >= pol.p, `${d.id} Rs < Rp at ${deg} deg`)
      assert.ok(pol.avg >= 0 && pol.avg <= 1)
    }
  }
  assert.ok(Object.keys(MEASURED_DIELECTRICS).length >= 25)
})

test('fresnel-ggx: all 26 measured conductors satisfy normal identity, grazing -> 1, Rs >= Rp, and bounded F82', () => {
  const entries = Object.entries(MEASURED_CONDUCTORS)
  assert.ok(entries.length >= 26)
  for (const [id, c] of entries) {
    for (let ch = 0; ch < 3; ch++) {
      const n = c.n[ch]
      const k = c.k[ch]
      const f0 = f0Conductor(n, k)
      const normal = fresnelConductor(1.0, n, k)
      assert.ok(Math.abs(normal.avg - f0) < 1e-12, `${id}[${ch}] normal mismatch`)
      const graze = fresnelConductor(1e-6, n, k)
      assert.ok(graze.avg > 0.999 && graze.avg <= 1.000001)

      for (let deg = 1; deg <= 89; deg += 4) {
        const pol = fresnelConductor(Math.cos((deg * Math.PI) / 180), n, k)
        assert.ok(pol.s + 1e-12 >= pol.p, `${id}[${ch}] Rs < Rp at ${deg} deg`)
        assert.ok(pol.avg >= 0 && pol.avg <= 1.000001)
      }

      const tint = f82EdgeTint(n, k)
      assert.ok(Number.isFinite(tint) && tint > 0 && tint <= 1.15)
    }
  }
  // Verify Schlick monotonicity
  assert.ok(schlick(0.04, 0.1) > schlick(0.04, 0.9))
  assert.ok(CONDUCTORS.length >= 6)
})

test('fresnel-ggx: GGX & Beckmann normalization, Smith masking-shadowing, VNDF sampling, and albedo conservation', () => {
  for (const kind of ['ggx', 'beckmann'] as const) {
    for (const alpha of [0.1, 0.25, 0.5, 0.85, 1.0]) {
      const area = ndfProjectedArea(kind, alpha)
      assert.ok(Math.abs(area - 1) < 2e-3, `${kind} alpha=${alpha} projected area=${area}`)
      for (const cosV of [0.15, 0.5, 0.9]) {
        for (const cosL of [0.15, 0.5, 0.9]) {
          const g1v = smithG1(kind, cosV, alpha)
          const g1l = smithG1(kind, cosL, alpha)
          const g2 = smithG2(kind, cosL, cosV, alpha)
          assert.ok(g2 >= 0 && g2 <= Math.min(g1v, g1l) + 1e-9 && g1v <= 1 + 1e-9)
        }
      }
    }
  }

  // Deterministic 5,000-sample VNDF validity test
  let s = 1337
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return (s + 0.5) / 4294967296
  }
  for (let i = 0; i < 5000; i++) {
    const theta = (0.05 + 0.85 * rand()) * (Math.PI / 2)
    const vx = Math.sin(theta)
    const vz = Math.cos(theta)
    const alpha = 0.05 + 0.95 * rand()
    const [hx, hy, hz] = sampleGgxVndf(vx, vz, alpha, rand(), rand())
    const len = Math.hypot(hx, hy, hz)
    assert.ok(Math.abs(len - 1) < 1e-9, `non-unit VNDF half-vector len=${len}`)
    assert.ok(hz >= -1e-9, `negative hz=${hz}`)
    assert.ok(vx * hx + vz * hz >= -1e-9, 'VNDF sample backfacing view vector')
  }

  // Energy conservation: single-scatter directional albedo stays in (0, 1]
  for (const alpha of [0.08, 0.3, 0.7, 1.0]) {
    for (const mu of [0.15, 0.5, 0.95]) {
      const e = directionalAlbedo(mu, alpha)
      assert.ok(e.white > 0 && e.white <= 1.005, `albedo out of bounds: ${e.white}`)
    }
  }
})
