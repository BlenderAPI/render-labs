/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/color/tone-mapping#lab
 *
 * Third-party attributions (see ../../THIRD_PARTY_NOTICES.md):
 * - ACES Hill RRT+ODT fit & matrices: Stephen Hill, MJP & David Neubelt (BakingLab ACES.hlsl, MIT).
 * - AgX inset/outset & 6th-order polynomial fit: Troy Sobotka / Benjamin Wrensch (Minimal AgX, MIT).
 */
/**
 * Tone mapping operator atlas math. Pure TypeScript with no DOM access, so the
 * Node tests, the server render, and the canvas renderer share one code path.
 *
 * Every operator takes scene-linear Rec.709 radiance in [0, inf) and returns
 * display-encoded sRGB in [0, 1]. Exposure is applied first as `rgb * 2^ev`.
 */

export type Vec3 = [number, number, number]

export type ToneOperatorId =
  | 'agx'
  | 'agx-punchy'
  | 'khronos-pbr-neutral'
  | 'aces-hill'
  | 'aces-narkowicz'
  | 'filmic'
  | 'hable'
  | 'reinhard-jodie'
  | 'standard'

/** `linear`: the curve returns display light and still needs the sRGB OETF. `encoded`: the curve returns display code values. */
type OutputStage = 'linear' | 'encoded'

export interface BlenderViewMapping {
  /** `scene.view_settings.view_transform` identifier (Blender 5.x). */
  readonly view: string
  /** `scene.view_settings.look` identifier. */
  readonly look: string
  /** True when Blender ships this operator itself; false when the view is the closest built-in. */
  readonly exact: boolean
  /** View to use on Blender 4.x when the 5.x view does not exist there. */
  readonly view4x?: string
}

export interface ToneOperator {
  readonly id: ToneOperatorId
  readonly label: string
  readonly origin: string
  readonly method: string
  readonly bestFor: string
  readonly blender: BlenderViewMapping
  readonly stage: OutputStage
  /** Writes the pre-encoding display value into `out`. Inputs are finite and >= 0. */
  readonly curve: (r: number, g: number, b: number, out: Vec3) => void
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export function srgbOetf(linear: number): number {
  const x = clamp01(linear)
  return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055
}

export function srgbEotf(encoded: number): number {
  const x = clamp01(encoded)
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
}

export const REC709_LUMA: Vec3 = [0.2126, 0.7152, 0.0722]
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/* ------------------------------------------------------------------ AgX */

/** log2(0.18 * 2^-10) and log2(0.18 * 2^+6.5): a 16.5-stop window around middle gray. */
export const AGX_MIN_EV = -12.47393
export const AGX_MAX_EV = 4.026069
const AGX_RANGE = AGX_MAX_EV - AGX_MIN_EV

/** Sobotka AgX primary inset matrix (row-major, applied as M * rgb). */
export const AGX_INSET: readonly number[] = [
  0.842479062253094, 0.0784335999999992, 0.0792237451477643,
  0.0423282422610123, 0.878468636469772, 0.0791661274605434,
  0.0423756549057051, 0.0784336, 0.879142973793104,
]

/** Inverse of the inset matrix (row-major). */
export const AGX_OUTSET: readonly number[] = [
  1.19687900512017, -0.0980208811401368, -0.0990297440797205,
  -0.0528968517574562, 1.15190312990417, -0.0989611768448433,
  -0.0529716355144438, -0.0980434501171241, 1.15107367264116,
]

/** 6th-order polynomial fit of the AgX default contrast sigmoid over the normalized log2 domain. */
export function agxSigmoid(x: number): number {
  const x2 = x * x
  const x4 = x2 * x2
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232
}

function agxShape(v: number): number {
  const t = (Math.log2(v > 1e-10 ? v : 1e-10) - AGX_MIN_EV) / AGX_RANGE
  return agxSigmoid(t < 0 ? 0 : t > 1 ? 1 : t)
}

/** AgX Punchy look: ASC CDL power 1.35 then saturation 1.4 around the pre-power Rec.709 luma. */
export const AGX_PUNCHY = { power: 1.35, saturation: 1.4 } as const

function agxCurve(punchy: boolean) {
  const m = AGX_INSET
  const o = AGX_OUTSET
  return (r: number, g: number, b: number, out: Vec3) => {
    let x = agxShape(m[0] * r + m[1] * g + m[2] * b)
    let y = agxShape(m[3] * r + m[4] * g + m[5] * b)
    let z = agxShape(m[6] * r + m[7] * g + m[8] * b)
    if (punchy) {
      // Clamp the sigmoid's slightly negative toe first so black stays exactly black.
      x = x > 0 ? x : 0
      y = y > 0 ? y : 0
      z = z > 0 ? z : 0
      const l = luma(x, y, z)
      const p = AGX_PUNCHY.power
      const s = AGX_PUNCHY.saturation
      x = l + s * (Math.pow(x, p) - l)
      y = l + s * (Math.pow(y, p) - l)
      z = l + s * (Math.pow(z, p) - l)
    }
    out[0] = o[0] * x + o[1] * y + o[2] * z
    out[1] = o[3] * x + o[4] * y + o[5] * z
    out[2] = o[6] * x + o[7] * y + o[8] * z
  }
}

/* ---------------------------------------------------- Khronos PBR Neutral */

export const KHRONOS_START_COMPRESSION = 0.8 - 0.04
export const KHRONOS_DESATURATION = 0.15

function khronosCurve(r: number, g: number, b: number, out: Vec3) {
  const x = Math.min(r, g, b)
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04
  r -= offset
  g -= offset
  b -= offset
  const peak = Math.max(r, g, b)
  if (peak < KHRONOS_START_COMPRESSION) {
    out[0] = r
    out[1] = g
    out[2] = b
    return
  }
  const d = 1 - KHRONOS_START_COMPRESSION
  const newPeak = 1 - (d * d) / (peak + d - KHRONOS_START_COMPRESSION)
  const k = newPeak / peak
  const mix = 1 - 1 / (KHRONOS_DESATURATION * (peak - newPeak) + 1)
  out[0] = r * k + (newPeak - r * k) * mix
  out[1] = g * k + (newPeak - g * k) * mix
  out[2] = b * k + (newPeak - b * k) * mix
}

/* ------------------------------------------------------------------ ACES */

/** Stephen Hill's sRGB -> ACES AP1 (RRT_SAT applied) input matrix, row-major. */
export const ACES_INPUT: readonly number[] = [
  0.59719, 0.35458, 0.04823,
  0.076, 0.90834, 0.01566,
  0.0284, 0.13383, 0.83777,
]

/** ODT_SAT -> XYZ -> D60 to D65 -> sRGB output matrix, row-major. */
export const ACES_OUTPUT: readonly number[] = [
  1.60475, -0.53108, -0.07367,
  -0.10208, 1.10813, -0.00605,
  -0.00327, -0.07276, 1.07602,
]

const rrtOdtFit = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081)

function acesHillCurve(r: number, g: number, b: number, out: Vec3) {
  const m = ACES_INPUT
  const o = ACES_OUTPUT
  const x = rrtOdtFit(m[0] * r + m[1] * g + m[2] * b)
  const y = rrtOdtFit(m[3] * r + m[4] * g + m[5] * b)
  const z = rrtOdtFit(m[6] * r + m[7] * g + m[8] * b)
  out[0] = o[0] * x + o[1] * y + o[2] * z
  out[1] = o[3] * x + o[4] * y + o[5] * z
  out[2] = o[6] * x + o[7] * y + o[8] * z
}

export const NARKOWICZ = { a: 2.51, b: 0.03, c: 2.43, d: 0.59, e: 0.14 } as const
const narkowicz = (x: number) => (x * (NARKOWICZ.a * x + NARKOWICZ.b)) / (x * (NARKOWICZ.c * x + NARKOWICZ.d) + NARKOWICZ.e)

function acesNarkowiczCurve(r: number, g: number, b: number, out: Vec3) {
  out[0] = narkowicz(r)
  out[1] = narkowicz(g)
  out[2] = narkowicz(b)
}

/* ---------------------------------------------------------------- Filmic */

/**
 * Blender's Filmic neutral response, measured on Blender 5.3.1 (Filmic view, look None, sRGB display)
 * at half-stop steps from 0.18 * 2^-10 to 0.18 * 2^+6.5. Same 16.5-stop log2 window as AgX.
 * The first sample (measured 0.00002) is pinned to 0 so black maps to black.
 */
export const FILMIC_NEUTRAL_LUT: readonly number[] = [
  0, 0.00191, 0.0043, 0.00737, 0.01125, 0.01614, 0.02235, 0.03015, 0.03996, 0.05222, 0.06748, 0.08635,
  0.10948, 0.13761, 0.17134, 0.21128, 0.25768, 0.31054, 0.36936, 0.43311, 0.50021, 0.56774, 0.63444, 0.69818,
  0.75708, 0.80981, 0.85557, 0.8941, 0.92558, 0.95053, 0.96968, 0.98378, 0.99365, 1.0,
]
const FILMIC_LAST = FILMIC_NEUTRAL_LUT.length - 1

function filmicShape(v: number): number {
  const t = (Math.log2(v > 1e-10 ? v : 1e-10) - AGX_MIN_EV) / AGX_RANGE
  if (t <= 0) return FILMIC_NEUTRAL_LUT[0]
  if (t >= 1) return FILMIC_NEUTRAL_LUT[FILMIC_LAST]
  const f = t * FILMIC_LAST
  const i = Math.floor(f)
  const a = FILMIC_NEUTRAL_LUT[i]
  return a + (FILMIC_NEUTRAL_LUT[i + 1] - a) * (f - i)
}

function filmicCurve(r: number, g: number, b: number, out: Vec3) {
  out[0] = filmicShape(r)
  out[1] = filmicShape(g)
  out[2] = filmicShape(b)
}

/* ----------------------------------------------------------------- Hable */

export const HABLE = { A: 0.15, B: 0.5, C: 0.1, D: 0.2, E: 0.02, F: 0.3, W: 11.2, exposureBias: 2 } as const
const hable = (x: number) =>
  (x * (HABLE.A * x + HABLE.C * HABLE.B) + HABLE.D * HABLE.E) / (x * (HABLE.A * x + HABLE.B) + HABLE.D * HABLE.F) - HABLE.E / HABLE.F
const HABLE_WHITE_SCALE = 1 / hable(HABLE.W)

function hableCurve(r: number, g: number, b: number, out: Vec3) {
  out[0] = hable(HABLE.exposureBias * r) * HABLE_WHITE_SCALE
  out[1] = hable(HABLE.exposureBias * g) * HABLE_WHITE_SCALE
  out[2] = hable(HABLE.exposureBias * b) * HABLE_WHITE_SCALE
}

/* -------------------------------------------------------------- Reinhard */

/** Reinhard-Jodie: luminance Reinhard `c / (1 + L)` blended toward per-channel `c / (1 + c)` as each channel brightens. */
function reinhardJodieCurve(r: number, g: number, b: number, out: Vec3) {
  const s = 1 / (1 + luma(r, g, b))
  const tr = r / (1 + r)
  const tg = g / (1 + g)
  const tb = b / (1 + b)
  out[0] = r * s + (tr - r * s) * tr
  out[1] = g * s + (tg - g * s) * tg
  out[2] = b * s + (tb - b * s) * tb
}

function standardCurve(r: number, g: number, b: number, out: Vec3) {
  out[0] = r
  out[1] = g
  out[2] = b
}

/* -------------------------------------------------------------- registry */

export const TONE_OPERATORS: readonly ToneOperator[] = [
  {
    id: 'agx',
    label: 'AgX',
    origin: 'Troy Sobotka, Blender 4.0+ default',
    method: 'Inset matrix, 16.5-stop log2 shaper, 6th-order sigmoid fit, outset matrix',
    bestFor: 'Photoreal and cinematic renders with bright saturated lights',
    blender: { view: 'AgX', look: 'None', exact: true },
    stage: 'encoded',
    curve: agxCurve(false),
  },
  {
    id: 'agx-punchy',
    label: 'AgX Punchy',
    origin: 'AgX with the Punchy look',
    method: 'AgX sigmoid, then CDL power 1.35 and saturation 1.4, then outset',
    bestFor: 'Stylized product and motion graphics that want more contrast',
    blender: { view: 'AgX', look: 'AgX - Punchy', exact: true },
    stage: 'encoded',
    curve: agxCurve(true),
  },
  {
    id: 'khronos-pbr-neutral',
    label: 'Khronos PBR Neutral',
    origin: 'Khronos Group, 2024',
    method: 'Toe offset, pass-through below 0.76, hue-preserving shoulder, 0.15 desaturation',
    bestFor: 'E-commerce and glTF product shots where base colors must hold',
    blender: { view: 'Khronos PBR Neutral', look: 'None', exact: true },
    stage: 'linear',
    curve: khronosCurve,
  },
  {
    id: 'aces-hill',
    label: 'ACES Hill',
    origin: 'Stephen Hill fit of ACES 1.0 RRT + sRGB ODT',
    method: 'AP1 input matrix, rational RRT + ODT fit, sRGB output matrix',
    bestFor: 'Matching real-time engines that ship the fitted ACES curve',
    blender: { view: 'ACES 1.3', look: 'None', exact: false, view4x: 'Filmic' },
    stage: 'linear',
    curve: acesHillCurve,
  },
  {
    id: 'aces-narkowicz',
    label: 'ACES Narkowicz',
    origin: 'Krzysztof Narkowicz, 2016',
    method: 'Five-coefficient rational curve per channel, no matrices',
    bestFor: 'Cheapest filmic shoulder for mobile and web shaders',
    blender: { view: 'ACES 1.3', look: 'None', exact: false, view4x: 'Filmic' },
    stage: 'linear',
    curve: acesNarkowiczCurve,
  },
  {
    id: 'filmic',
    label: 'Filmic',
    origin: 'Troy Sobotka, Blender 2.79 to 3.6 default',
    method: '16.5-stop log2 shaper and S-curve per channel, no inset matrix',
    bestFor: 'Reopening legacy Blender 2.8 to 3.6 scenes as they were graded',
    blender: { view: 'Filmic', look: 'None', exact: true },
    stage: 'encoded',
    curve: filmicCurve,
  },
  {
    id: 'hable',
    label: 'Hable',
    origin: 'John Hable, Uncharted 2 (2010)',
    method: 'Toe and shoulder rational curve per channel, white point 11.2',
    bestFor: 'Game-style contrast with a long, soft shoulder',
    blender: { view: 'Filmic', look: 'None', exact: false },
    stage: 'linear',
    curve: hableCurve,
  },
  {
    id: 'reinhard-jodie',
    label: 'Reinhard-Jodie',
    origin: 'Erik Reinhard (2002), luminance blend by Jodie',
    method: 'Luminance Reinhard L / (1 + L) blended toward per-channel Reinhard',
    bestFor: 'Simple shaders that need no white point and never clip',
    blender: { view: 'Khronos PBR Neutral', look: 'None', exact: false },
    stage: 'linear',
    curve: reinhardJodieCurve,
  },
  {
    id: 'standard',
    label: 'Standard',
    origin: 'No tone mapping, sRGB transfer only',
    method: 'Clamp each channel to [0, 1], then sRGB encode',
    bestFor: 'Textures, UI, and data passes, never HDR beauty renders',
    blender: { view: 'Standard', look: 'None', exact: true },
    stage: 'linear',
    curve: standardCurve,
  },
]

export const TONE_OPERATOR_IDS: readonly ToneOperatorId[] = TONE_OPERATORS.map((o) => o.id)
const OPERATOR_BY_ID = new Map(TONE_OPERATORS.map((o) => [o.id, o]))

export function getToneOperator(id: unknown): ToneOperator {
  return OPERATOR_BY_ID.get(id as ToneOperatorId) ?? TONE_OPERATORS[0]
}

export function isToneOperatorId(id: unknown): id is ToneOperatorId {
  return OPERATOR_BY_ID.has(id as ToneOperatorId)
}

/* ------------------------------------------------------------- transform */

/** Clamp hostile radiance to a finite, non-negative range. */
export function sanitizeRadiance(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  if (Number.isNaN(n) || n <= 0) return 0
  return n > 1e9 ? 1e9 : n
}

export function exposureScale(ev: number): number {
  const e = Number.isFinite(ev) ? Math.max(-16, Math.min(16, ev)) : 0
  return Math.pow(2, e)
}

const scratch: Vec3 = [0, 0, 0]

/** Scene-linear Rec.709 in, display-encoded sRGB in [0, 1] out. */
export function toneMap(id: ToneOperatorId, rgb: readonly unknown[], ev = 0): Vec3 {
  const op = getToneOperator(id)
  const k = exposureScale(ev)
  op.curve(sanitizeRadiance(rgb[0]) * k, sanitizeRadiance(rgb[1]) * k, sanitizeRadiance(rgb[2]) * k, scratch)
  if (op.stage === 'linear') return [srgbOetf(scratch[0]), srgbOetf(scratch[1]), srgbOetf(scratch[2])]
  return [clamp01(scratch[0]), clamp01(scratch[1]), clamp01(scratch[2])]
}

/* ------------------------------------------------------- 8-bit fast path */

const OETF_LUT_SIZE = 8192
let oetfLut: Uint8Array | null = null

/** linear [0, 1] -> 8-bit sRGB code, 8192 entries (under half an 8-bit level of error near black). */
export function srgbOetfLut(): Uint8Array {
  if (oetfLut) return oetfLut
  const lut = new Uint8Array(OETF_LUT_SIZE + 1)
  for (let i = 0; i <= OETF_LUT_SIZE; i++) lut[i] = Math.round(srgbOetf(i / OETF_LUT_SIZE) * 255)
  oetfLut = lut
  return lut
}

export const CLIP_THRESHOLD = 0.99

export interface ToneRowsResult {
  /** Pixels with any display channel above 0.99. */
  clipped: number
}

/**
 * Tone map rows [y0, y1) of a float RGB plate into RGBA bytes.
 * `falseColor` paints clipped pixels solid magenta so the clip area reads at a glance.
 */
export function toneMapRows(
  id: ToneOperatorId,
  plate: Float32Array,
  width: number,
  y0: number,
  y1: number,
  ev: number,
  rgba: Uint8ClampedArray,
  falseColor: boolean,
): ToneRowsResult {
  const op = getToneOperator(id)
  const curve = op.curve
  const linear = op.stage === 'linear'
  const lut = srgbOetfLut()
  const k = exposureScale(ev)
  const out: Vec3 = [0, 0, 0]
  const clipCode = Math.round(CLIP_THRESHOLD * 255)
  let clipped = 0
  for (let y = y0; y < y1; y++) {
    let p = y * width * 3
    let q = y * width * 4
    for (let x = 0; x < width; x++, p += 3, q += 4) {
      curve(plate[p] * k, plate[p + 1] * k, plate[p + 2] * k, out)
      let r: number
      let g: number
      let b: number
      if (linear) {
        r = lut[(clamp01(out[0]) * OETF_LUT_SIZE + 0.5) | 0]
        g = lut[(clamp01(out[1]) * OETF_LUT_SIZE + 0.5) | 0]
        b = lut[(clamp01(out[2]) * OETF_LUT_SIZE + 0.5) | 0]
      } else {
        r = (clamp01(out[0]) * 255 + 0.5) | 0
        g = (clamp01(out[1]) * 255 + 0.5) | 0
        b = (clamp01(out[2]) * 255 + 0.5) | 0
      }
      if (r > clipCode || g > clipCode || b > clipCode) {
        clipped++
        if (falseColor) {
          r = 255
          g = 0
          b = 200
        }
      }
      rgba[q] = r
      rgba[q + 1] = g
      rgba[q + 2] = b
      rgba[q + 3] = 255
    }
  }
  return { clipped }
}

/* ----------------------------------------------------------------- OKLab */

export function linearSrgbToOklab(r: number, g: number, b: number): Vec3 {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

export interface Lch {
  L: number
  C: number
  /** Hue angle in degrees, [0, 360). */
  h: number
}

export function oklchFromLinear(r: number, g: number, b: number): Lch {
  const [L, a, bb] = linearSrgbToOklab(r, g, b)
  const h = (Math.atan2(bb, a) * 180) / Math.PI
  return { L, C: Math.hypot(a, bb), h: h < 0 ? h + 360 : h }
}

export function oklchFromDisplay(rgb: readonly number[]): Lch {
  return oklchFromLinear(srgbEotf(rgb[0]), srgbEotf(rgb[1]), srgbEotf(rgb[2]))
}

export function hueDelta(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** OKLab distance x 100 between two display-encoded colors. */
export function deltaEOk(a: readonly number[], b: readonly number[]): number {
  const p = linearSrgbToOklab(srgbEotf(a[0]), srgbEotf(a[1]), srgbEotf(a[2]))
  const q = linearSrgbToOklab(srgbEotf(b[0]), srgbEotf(b[1]), srgbEotf(b[2]))
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 100
}

/* ------------------------------------------------------------ emitters */

export interface Emitter {
  readonly id: 'r' | 'y' | 'g' | 'c' | 'b' | 'm'
  readonly label: string
  /** Scene-linear Rec.709 color with its brightest channel at 1.0 (0 EV). Slightly off-axis like real LEDs and gels. */
  readonly rgb: Vec3
}

export const NOTORIOUS_SIX: readonly Emitter[] = [
  { id: 'r', label: 'Red', rgb: [1, 0.05, 0.02] },
  { id: 'y', label: 'Yellow', rgb: [1, 0.72, 0.03] },
  { id: 'g', label: 'Green', rgb: [0.04, 1, 0.06] },
  { id: 'c', label: 'Cyan', rgb: [0.03, 0.75, 1] },
  { id: 'b', label: 'Blue', rgb: [0.04, 0.06, 1] },
  { id: 'm', label: 'Magenta', rgb: [0.85, 0.04, 1] },
]

/** Dielectric specular reflectance at normal incidence (glTF default F0). */
export const BRAND_F0 = 0.04

/**
 * Radiance of a matte dielectric of this albedo under a uniform white environment of radiance 1.0:
 * diffuse (1 - F0) * albedo plus F0 of white specular. This is the scene Khronos PBR Neutral is built around.
 */
export function brandRadiance(albedo: readonly number[]): Vec3 {
  return [(1 - BRAND_F0) * albedo[0] + BRAND_F0, (1 - BRAND_F0) * albedo[1] + BRAND_F0, (1 - BRAND_F0) * albedo[2] + BRAND_F0]
}

/** Brand base colors (linear albedo, 0.5 peak channel). The reference is the albedo shown without tone mapping. */
export const BRAND_SWATCHES: readonly { readonly label: string; readonly rgb: Vec3 }[] = [
  { label: 'Signal red', rgb: [0.5, 0.03, 0.02] },
  { label: 'Orange', rgb: [0.5, 0.2, 0.01] },
  { label: 'Teal', rgb: [0.03, 0.5, 0.42] },
  { label: 'Cobalt', rgb: [0.03, 0.08, 0.5] },
  { label: 'Lime', rgb: [0.25, 0.5, 0.01] },
  { label: 'Violet', rgb: [0.3, 0.04, 0.5] },
]

/** Below this OKLCh chroma an output reads as near-white, so its hue angle carries no visible skew. */
export const HUE_CHROMA_FLOOR = 0.04

export interface HuePoint {
  ev: number
  h: number
  C: number
  L: number
  /** Hue error vs the scene color, or 0 when the output is below the chroma floor. */
  drift: number
}

export function emitterHue(e: Emitter): number {
  return oklchFromLinear(e.rgb[0], e.rgb[1], e.rgb[2]).h
}

export function huePoint(id: ToneOperatorId, e: Emitter, ev: number): HuePoint {
  const out = oklchFromDisplay(toneMap(id, e.rgb, ev))
  return { ev, h: out.h, C: out.C, L: out.L, drift: out.C < HUE_CHROMA_FLOOR ? 0 : hueDelta(out.h, emitterHue(e)) }
}

export function hueTrail(id: ToneOperatorId, e: Emitter, evMin = -4, evMax = 7, step = 0.25): HuePoint[] {
  const pts: HuePoint[] = []
  const n = Math.round((evMax - evMin) / step)
  for (let i = 0; i <= n; i++) pts.push(huePoint(id, e, evMin + i * step))
  return pts
}

/* ---------------------------------------------------------- diagnostics */

export const MIDDLE_GRAY = 0.18
export const HEADROOM_CLIP = 0.98
export const HEADROOM_CAP_STOPS = 20
export const HUE_DRIFT_EV: readonly [number, number] = [0, 5]

export interface OperatorDiagnostics {
  readonly id: ToneOperatorId
  /** Display code value for 0.18 linear gray. */
  readonly middleGray: number
  /** Largest OKLCh hue error over the six emitters from 0 to +5 EV. */
  readonly maxHueDriftDeg: number
  readonly worstEmitter: Emitter['id']
  /** Stops above 0.18 before a neutral reaches 0.98 display; HEADROOM_CAP_STOPS means it never clips in range. */
  readonly headroomStops: number
  /** Mean OKLab Delta E x 100 between the rendered swatch (albedo plus 4% specular) and its albedo shown without tone mapping. */
  readonly brandDeltaE: number
}

const grayOut = (id: ToneOperatorId, stops: number) => toneMap(id, [MIDDLE_GRAY, MIDDLE_GRAY, MIDDLE_GRAY], stops)[1]

function headroomStops(id: ToneOperatorId): number {
  if (grayOut(id, HEADROOM_CAP_STOPS) < HEADROOM_CLIP) return HEADROOM_CAP_STOPS
  let lo = -8
  let hi = HEADROOM_CAP_STOPS
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2
    if (grayOut(id, mid) >= HEADROOM_CLIP) hi = mid
    else lo = mid
  }
  return hi
}

const diagCache = new Map<ToneOperatorId, OperatorDiagnostics>()

export function computeDiagnostics(id: ToneOperatorId): OperatorDiagnostics {
  const key = getToneOperator(id).id
  const hit = diagCache.get(key)
  if (hit) return hit
  let maxDrift = 0
  let worst: Emitter['id'] = 'r'
  for (const e of NOTORIOUS_SIX) {
    for (const p of hueTrail(key, e, HUE_DRIFT_EV[0], HUE_DRIFT_EV[1], 0.25)) {
      if (p.drift > maxDrift) {
        maxDrift = p.drift
        worst = e.id
      }
    }
  }
  let brand = 0
  for (const s of BRAND_SWATCHES) {
    const reference: Vec3 = [srgbOetf(s.rgb[0]), srgbOetf(s.rgb[1]), srgbOetf(s.rgb[2])]
    brand += deltaEOk(toneMap(key, brandRadiance(s.rgb)), reference)
  }
  const d: OperatorDiagnostics = {
    id: key,
    middleGray: grayOut(key, 0),
    maxHueDriftDeg: maxDrift,
    worstEmitter: worst,
    headroomStops: headroomStops(key),
    brandDeltaE: brand / BRAND_SWATCHES.length,
  }
  diagCache.set(key, d)
  return d
}

/* ----------------------------------------------------------- tone curve */

/** Neutral response: x = stops relative to 0.18, y = display code value. */
export function toneCurve(id: ToneOperatorId, minStops = -6, maxStops = 6, step = 0.125): [number, number][] {
  const n = Math.round((maxStops - minStops) / step)
  const pts: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const s = minStops + i * step
    pts.push([s, grayOut(id, s)])
  }
  return pts
}

/* ---------------------------------------------------------------- probe */

export interface ProbeReading {
  linearIn: Vec3
  display: Vec3
  code8: Vec3
  hex: string
  hueIn: number
  hueOut: number
  driftDeg: number
  chromaOut: number
}

export function probeReading(id: ToneOperatorId, rgb: readonly unknown[], ev: number): ProbeReading {
  const base: Vec3 = [sanitizeRadiance(rgb[0]), sanitizeRadiance(rgb[1]), sanitizeRadiance(rgb[2])]
  const k = exposureScale(ev)
  const display = toneMap(id, base, ev)
  const code8: Vec3 = [Math.round(display[0] * 255), Math.round(display[1] * 255), Math.round(display[2] * 255)]
  const inLch = oklchFromLinear(base[0], base[1], base[2])
  const outLch = oklchFromDisplay(display)
  const neutralIn = inLch.C < 1e-4
  return {
    linearIn: [base[0] * k, base[1] * k, base[2] * k],
    display,
    code8,
    hex: `#${code8.map((c) => c.toString(16).padStart(2, '0')).join('')}`,
    hueIn: inLch.h,
    hueOut: outLch.h,
    driftDeg: neutralIn || outLch.C < HUE_CHROMA_FLOOR ? 0 : hueDelta(outLch.h, inLch.h),
    chromaOut: outLch.C,
  }
}

/* ---------------------------------------------------------- formatting */

export const fmtEv = (ev: number) => `${ev > 0 ? '+' : ev < 0 ? '−' : ''}${Math.abs(ev).toFixed(1)} EV`
export const fmtStops = (s: number) => (s >= HEADROOM_CAP_STOPS ? 'no clip' : `${s >= 0 ? '+' : '−'}${Math.abs(s).toFixed(1)}`)
