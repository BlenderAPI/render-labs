import test from 'node:test'
import assert from 'node:assert/strict'
import {
  REC709_LUMA,
  TONE_OPERATORS,
  computeDiagnostics,
  srgbEotf,
  srgbOetf,
  toneMap,
} from '../packages/tone-mapping/index.ts'

function luma(rgb: readonly [number, number, number]): number {
  return rgb[0] * REC709_LUMA[0] + rgb[1] * REC709_LUMA[1] + rgb[2] * REC709_LUMA[2]
}

test('tone-mapping: exact sRGB OETF/EOTF round-trip across 1,001 points', () => {
  assert.equal(srgbOetf(0), 0)
  assert.equal(srgbEotf(0), 0)
  assert.ok(Math.abs(srgbOetf(1) - 1) < 1e-9)
  assert.ok(Math.abs(srgbEotf(1) - 1) < 1e-9)
  for (let i = 0; i <= 1000; i++) {
    const x = i / 1000
    const rt = srgbEotf(srgbOetf(x))
    assert.ok(Math.abs(rt - x) < 1e-6, `round-trip drift at ${x}: ${rt}`)
  }
})

test('tone-mapping: all 9 operators are monotone in EV and safe under NaN/Inf/extreme radiance', () => {
  assert.equal(TONE_OPERATORS.length, 9)

  const hostileInputs: readonly (readonly [unknown, unknown, unknown])[] = [
    [NaN, 0.5, 0.5],
    [Infinity, Infinity, Infinity],
    [-Infinity, -100, -1],
    [1e9, 0, 1e-12],
    [undefined, null, 'bad'],
  ]

  for (const op of TONE_OPERATORS) {
    let prev = -1
    for (let ev = -8; ev <= 8; ev += 0.5) {
      const out = toneMap(op.id, [0.18, 0.18, 0.18], ev)
      for (const ch of out) {
        assert.ok(Number.isFinite(ch) && ch >= 0 && ch <= 1, `${op.id} out of [0,1] at ${ev} EV: ${ch}`)
      }
      const y = luma(out)
      assert.ok(y + 1e-6 >= prev, `${op.id} non-monotone at ${ev} EV: ${y} < ${prev}`)
      prev = y
    }

    for (const bad of hostileInputs) {
      const out = toneMap(op.id, bad, 0)
      assert.equal(out.length, 3)
      for (const ch of out) {
        assert.ok(Number.isFinite(ch) && ch >= 0 && ch <= 1, `${op.id} unsafe on hostile input: ${ch}`)
      }
    }
  }
})

test('tone-mapping: AgX provides higher highlight headroom and lower hue skew than Standard clip', () => {
  const agx = computeDiagnostics('agx')
  const std = computeDiagnostics('standard')
  assert.ok(agx.headroomStops > std.headroomStops, `expected AgX headroom (${agx.headroomStops}) > Standard (${std.headroomStops})`)
  assert.ok(agx.maxHueDriftDeg < std.maxHueDriftDeg, `expected AgX maxHueDriftDeg (${agx.maxHueDriftDeg}) < Standard (${std.maxHueDriftDeg})`)
})
