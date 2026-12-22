/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab
 */
/**
 * Physics for the Fresnel & Microfacet GGX BRDF Explorer.
 *
 * Pure and DOM-free, so the server render and the browser agree bit for bit: exact dielectric and
 * conductor Fresnel (s, p, unpolarized), Schlick and the F82 edge tint, GGX and Beckmann normal
 * distributions, Smith height-correlated masking-shadowing, the white-furnace directional albedo by a
 * deterministic VNDF quadrature, the V-groove cross-section, and the Blender 5.x bpy script.
 */
import { MEASURED_CONDUCTORS, OPTICAL_SAMPLE_NM, type Rgb } from './pbrOpticalConstants.ts'

export type { Rgb }

const DEG = Math.PI / 180
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const num = (x: unknown, fallback: number) => (typeof x === 'number' && Number.isFinite(x) ? x : fallback)
const map3 = (f: (i: 0 | 1 | 2) => number): Rgb => [f(0), f(1), f(2)]

/** Rec.709 luminance weights, used to fold R, G, B reflectance into one lobe and one readout. */
export const LUMA: Rgb = [0.2126, 0.7152, 0.0722]
export const luma = (c: Rgb) => c[0] * LUMA[0] + c[1] * LUMA[1] + c[2] * LUMA[2]

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

export type DielectricId = 'water' | 'crown-glass' | 'plastic' | 'diamond' | 'custom'
export type ConductorId = 'gold' | 'copper' | 'silver' | 'aluminum' | 'chrome' | 'titanium'
export type FgxMaterialId = DielectricId | ConductorId

export interface DielectricPreset {
  readonly kind: 'dielectric'
  readonly id: DielectricId
  readonly label: string
  readonly chip: string
  readonly ior: number
  /** Principled Base Color, linear Rec.709. Clear materials use it as the transmission tint. */
  readonly base: Rgb
  readonly transmission: 0 | 1
}

export interface ConductorPreset {
  readonly kind: 'conductor'
  readonly id: ConductorId
  readonly label: string
  readonly chip: string
  /** Key into the measured optical constants shared with the PBR material database. */
  readonly nkKey: keyof typeof MEASURED_CONDUCTORS
}

export const DIELECTRICS: readonly DielectricPreset[] = [
  { kind: 'dielectric', id: 'water', label: 'Water', chip: 'Water', ior: 1.333, base: [1, 1, 1], transmission: 1 },
  { kind: 'dielectric', id: 'crown-glass', label: 'Crown Glass', chip: 'Glass', ior: 1.52, base: [1, 1, 1], transmission: 1 },
  { kind: 'dielectric', id: 'plastic', label: 'Plastic / Paint', chip: 'Plastic', ior: 1.46, base: [0.42, 0.045, 0.03], transmission: 0 },
  { kind: 'dielectric', id: 'diamond', label: 'Diamond', chip: 'Diamond', ior: 2.417, base: [1, 1, 1], transmission: 1 },
  { kind: 'dielectric', id: 'custom', label: 'Custom IOR', chip: 'Custom', ior: 1.5, base: [0.18, 0.18, 0.18], transmission: 0 },
]

export const CONDUCTORS: readonly ConductorPreset[] = [
  { kind: 'conductor', id: 'gold', label: 'Gold', chip: 'Gold', nkKey: 'gold' },
  { kind: 'conductor', id: 'copper', label: 'Copper', chip: 'Copper', nkKey: 'copper' },
  { kind: 'conductor', id: 'silver', label: 'Silver', chip: 'Silver', nkKey: 'silver' },
  { kind: 'conductor', id: 'aluminum', label: 'Aluminum', chip: 'Aluminum', nkKey: 'aluminum' },
  { kind: 'conductor', id: 'chrome', label: 'Chrome', chip: 'Chrome', nkKey: 'chromium' },
  { kind: 'conductor', id: 'titanium', label: 'Titanium', chip: 'Titanium', nkKey: 'titanium' },
]

export const MATERIAL_IDS: readonly FgxMaterialId[] = [...DIELECTRICS.map((d) => d.id), ...CONDUCTORS.map((c) => c.id)]

export const FGX_LIMITS = {
  ior: { min: 1, max: 2.6 },
  roughness: { min: 0.04, max: 1 },
  theta: { min: 5, max: 85 },
} as const

export type GgxMode = 'single' | 'multi' | 'split'
export type ConductorFresnel = 'PHYSICAL_CONDUCTOR' | 'F82'
export const GGX_MODES: readonly GgxMode[] = ['single', 'multi', 'split']
export const CONDUCTOR_FRESNEL_TYPES: readonly ConductorFresnel[] = ['PHYSICAL_CONDUCTOR', 'F82']

export interface FgxState {
  readonly material: FgxMaterialId
  readonly customIor: number
  readonly roughness: number
  readonly thetaDeg: number
  readonly mode: GgxMode
  readonly schlick: boolean
  readonly polarized: boolean
  readonly beckmann: boolean
  readonly conductorFresnel: ConductorFresnel
}

export const DEFAULT_FGX_STATE: FgxState = {
  material: 'gold',
  customIor: 1.5,
  roughness: 0.35,
  thetaDeg: 60,
  mode: 'multi',
  schlick: true,
  polarized: false,
  beckmann: false,
  conductorFresnel: 'PHYSICAL_CONDUCTOR',
}

const pick = <T>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback)

/** Clamp and sanitize any input (URL, storage, hostile tests) into a valid state. */
export function normalizeFgxState(input: unknown): FgxState {
  const s = (input && typeof input === 'object' ? input : {}) as Partial<Record<keyof FgxState, unknown>>
  const d = DEFAULT_FGX_STATE
  return {
    material: pick(s.material, MATERIAL_IDS, d.material),
    customIor: clamp(num(s.customIor, d.customIor), FGX_LIMITS.ior.min, FGX_LIMITS.ior.max),
    roughness: clamp(num(s.roughness, d.roughness), FGX_LIMITS.roughness.min, FGX_LIMITS.roughness.max),
    thetaDeg: clamp(num(s.thetaDeg, d.thetaDeg), FGX_LIMITS.theta.min, FGX_LIMITS.theta.max),
    mode: pick(s.mode, GGX_MODES, d.mode),
    schlick: typeof s.schlick === 'boolean' ? s.schlick : d.schlick,
    polarized: typeof s.polarized === 'boolean' ? s.polarized : d.polarized,
    beckmann: typeof s.beckmann === 'boolean' ? s.beckmann : d.beckmann,
    conductorFresnel: pick(s.conductorFresnel, CONDUCTOR_FRESNEL_TYPES, d.conductorFresnel),
  }
}

export interface ResolvedMaterial {
  readonly kind: 'dielectric' | 'conductor'
  readonly id: FgxMaterialId
  readonly label: string
  /** Real part per channel. Dielectrics repeat their IOR. */
  readonly n: Rgb
  /** Extinction per channel. Zero for dielectrics. */
  readonly k: Rgb
  readonly f0: Rgb
  readonly base: Rgb
  readonly transmission: 0 | 1
  /** Blender F82 Edge Tint (exact reflectance at cos = 1/7 over Schlick there). Conductors only. */
  readonly edgeTint: Rgb | null
  readonly dataset: string | null
}

export function resolveMaterial(id: FgxMaterialId, customIor = DEFAULT_FGX_STATE.customIor): ResolvedMaterial {
  const c = CONDUCTORS.find((x) => x.id === id)
  if (c) {
    const nk = MEASURED_CONDUCTORS[c.nkKey]
    const n: Rgb = [nk.n[0], nk.n[1], nk.n[2]]
    const k: Rgb = [nk.k[0], nk.k[1], nk.k[2]]
    const f0 = map3((i) => f0Conductor(n[i], k[i]))
    return {
      kind: 'conductor',
      id: c.id,
      label: c.label,
      n,
      k,
      f0,
      base: f0,
      transmission: 0,
      edgeTint: map3((i) => f82EdgeTint(n[i], k[i])),
      dataset: nk.dataset,
    }
  }
  const d = DIELECTRICS.find((x) => x.id === id) ?? DIELECTRICS[0]
  const ior = d.id === 'custom' ? clamp(num(customIor, d.ior), FGX_LIMITS.ior.min, FGX_LIMITS.ior.max) : d.ior
  const f0 = f0Dielectric(ior)
  return { kind: 'dielectric', id: d.id, label: d.label, n: [ior, ior, ior], k: [0, 0, 0], f0: [f0, f0, f0], base: d.base, transmission: d.transmission, edgeTint: null, dataset: null }
}

// ---------------------------------------------------------------------------
// Fresnel
// ---------------------------------------------------------------------------

export interface Polarized {
  readonly s: number
  readonly p: number
  readonly avg: number
}

/** Normal-incidence reflectance of a dielectric in air. */
export const f0Dielectric = (n: number) => ((n - 1) / (n + 1)) ** 2

/** Normal-incidence reflectance of a conductor with complex index n + ik. */
export const f0Conductor = (n: number, k: number) => ((n - 1) ** 2 + k * k) / ((n + 1) ** 2 + k * k)

/**
 * Exact Fresnel reflectance from air into a dielectric of index n, split into s and p polarization.
 * n = 1 means no interface, so nothing reflects at any angle.
 */
export function fresnelDielectric(cosI: number, n: number): Polarized {
  const c = clamp(num(cosI, 1), 0, 1)
  if (!(n > 1)) return { s: 0, p: 0, avg: 0 }
  const cosT = Math.sqrt(1 - (1 - c * c) / (n * n))
  const rs = (c - n * cosT) / (c + n * cosT)
  const rp = (n * c - cosT) / (n * c + cosT)
  const s = rs * rs
  const p = rp * rp
  return { s, p, avg: 0.5 * (s + p) }
}

/** Exact Fresnel reflectance from air onto a conductor with complex index n + ik, s and p polarization. */
export function fresnelConductor(cosI: number, n: number, k: number): Polarized {
  const c = clamp(num(cosI, 1), 0, 1)
  const c2 = c * c
  const s2 = 1 - c2
  const re = n * n - k * k - s2
  const ab = Math.sqrt(re * re + 4 * n * n * k * k)
  const a = Math.sqrt(Math.max(0, 0.5 * (ab + re)))
  const sum = ab + c2
  const twoAc = 2 * a * c
  const s = sum + twoAc > 0 ? (sum - twoAc) / (sum + twoAc) : 1
  const q = c2 * ab + s2 * s2
  const qa = twoAc * s2
  const p = q + qa > 0 ? s * ((q - qa) / (q + qa)) : s
  return { s, p, avg: 0.5 * (s + p) }
}

export function fresnelRgb(m: ResolvedMaterial, cosI: number): readonly [Polarized, Polarized, Polarized] {
  if (m.kind === 'dielectric') {
    const f = fresnelDielectric(cosI, m.n[0])
    return [f, f, f]
  }
  return [fresnelConductor(cosI, m.n[0], m.k[0]), fresnelConductor(cosI, m.n[1], m.k[1]), fresnelConductor(cosI, m.n[2], m.k[2])]
}

export const schlick = (f0: number, cosI: number) => f0 + (1 - f0) * (1 - clamp(cosI, 0, 1)) ** 5

/** Brewster's angle from air: tan(theta_B) = n2 / n1, where p-polarized reflectance vanishes. */
export const brewsterDeg = (n: number) => Math.atan(n) / DEG

/** Cycles evaluates the F82 edge tint at cos(theta) = 1/7, theta = 81.79 degrees. */
export const F82_COS = 1 / 7
export const F82_DEG = Math.acos(F82_COS) / DEG

/** Blender Edge Tint for one channel: exact conductor reflectance at cos = 1/7 over Schlick's value there. */
export const f82EdgeTint = (n: number, k: number) => fresnelConductor(F82_COS, n, k).avg / schlick(f0Conductor(n, k), F82_COS)

/** The F82-Tint curve Cycles uses for Metallic BSDF in F82 mode: Schlick minus b * cos * (1 - cos)^6. */
export function f82Model(f0: number, tint: number, cosI: number): number {
  const f = 6 / 7
  const f5 = f ** 5
  const b = (f0 + (1 - f0) * f5) * (7 / (f5 * f)) * (1 - tint)
  const c = clamp(cosI, 0, 1)
  return schlick(f0, c) - b * c * (1 - c) ** 6
}

export interface FresnelSeries {
  readonly deg: readonly number[]
  /** [channel][sample] */
  readonly avg: readonly (readonly number[])[]
  readonly s: readonly (readonly number[])[]
  readonly p: readonly (readonly number[])[]
  readonly schlick: readonly (readonly number[])[]
}

/** Sample R(theta) from 0 to 90 degrees. Dielectrics fill all three channels with the same curve. */
export function fresnelSeries(m: ResolvedMaterial, stepDeg = 0.5): FresnelSeries {
  const steps = Math.round(90 / stepDeg)
  const deg: number[] = []
  const avg: number[][] = [[], [], []]
  const s: number[][] = [[], [], []]
  const p: number[][] = [[], [], []]
  const sch: number[][] = [[], [], []]
  for (let i = 0; i <= steps; i++) {
    const t = Math.min(90, i * stepDeg)
    const cos = Math.cos(t * DEG)
    const f = fresnelRgb(m, cos)
    deg.push(t)
    for (let c = 0; c < 3; c++) {
      avg[c].push(f[c].avg)
      s[c].push(f[c].s)
      p[c].push(f[c].p)
      sch[c].push(schlick(m.f0[c], cos))
    }
  }
  return { deg, avg, s, p, schlick: sch }
}

export interface SchlickError {
  /** Largest |Schlick - exact| in percentage points. */
  readonly pp: number
  /** Schlick minus exact at the peak, in percentage points (negative: Schlick reads too dark). */
  readonly signedPp: number
  readonly deg: number
  readonly channel: 0 | 1 | 2
}

export function maxSchlickError(m: ResolvedMaterial, stepDeg = 0.05): SchlickError {
  let best: SchlickError = { pp: 0, signedPp: 0, deg: 0, channel: 1 }
  const steps = Math.round(90 / stepDeg)
  const channels: readonly (0 | 1 | 2)[] = m.kind === 'dielectric' ? [1] : [0, 1, 2]
  for (let i = 0; i <= steps; i++) {
    const t = i * stepDeg
    const cos = Math.cos(t * DEG)
    const f = fresnelRgb(m, cos)
    for (const c of channels) {
      const d = (schlick(m.f0[c], cos) - f[c].avg) * 100
      if (Math.abs(d) > best.pp + 1e-12) best = { pp: Math.abs(d), signedPp: d, deg: t, channel: c }
    }
  }
  return best
}

export interface EdgeDip {
  readonly tint: Rgb
  readonly exact: Rgb
  readonly schlick: Rgb
  /** Largest Schlick minus exact at 81.79 degrees, in percentage points. */
  readonly dipPp: number
  readonly channel: 0 | 1 | 2
}

export function f82EdgeDip(m: ResolvedMaterial): EdgeDip | null {
  if (m.kind !== 'conductor' || !m.edgeTint) return null
  const f = fresnelRgb(m, F82_COS)
  const exact = map3((i) => f[i].avg)
  const sch = map3((i) => schlick(m.f0[i], F82_COS))
  let channel: 0 | 1 | 2 = 0
  for (const c of [1, 2] as const) if (Math.abs(sch[c] - exact[c]) > Math.abs(sch[channel] - exact[channel])) channel = c
  return { tint: m.edgeTint, exact, schlick: sch, dipPp: (sch[channel] - exact[channel]) * 100, channel }
}

// ---------------------------------------------------------------------------
// Microfacet distribution and masking-shadowing
// ---------------------------------------------------------------------------

export type NdfKind = 'ggx' | 'beckmann'

/** Cycles squares the artist roughness: alpha = r^2. */
export const alphaFromRoughness = (r: number) => {
  const x = clamp(num(r, DEFAULT_FGX_STATE.roughness), FGX_LIMITS.roughness.min, FGX_LIMITS.roughness.max)
  return x * x
}

/** Normal distribution D(h) for a microfacet normal at cos(theta_h) from the macro normal. */
export function ndf(kind: NdfKind, cosH: number, alpha: number): number {
  if (!(cosH > 0)) return 0
  const c2 = Math.min(1, cosH * cosH)
  const a2 = alpha * alpha
  if (kind === 'ggx') {
    const d = (a2 - 1) * c2 + 1
    return a2 / (Math.PI * d * d)
  }
  return Math.exp(-(1 - c2) / (c2 * a2)) / (Math.PI * a2 * c2 * c2)
}

/** Abramowitz and Stegun 7.1.26, absolute error below 1.5e-7. */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1
  const ax = Math.abs(x)
  const u = 1 / (1 + 0.3275911 * ax)
  const y = 1 - ((((1.061405429 * u - 1.453152027) * u + 1.421413741) * u - 0.284496736) * u + 0.254829592) * u * Math.exp(-ax * ax)
  return sign * y
}

/** Smith Lambda for a direction at cos(theta) from the macro normal. */
export function smithLambda(kind: NdfKind, cos: number, alpha: number): number {
  const c = clamp(cos, 1e-9, 1)
  const tan2 = (1 - c * c) / (c * c)
  if (kind === 'ggx') return (-1 + Math.sqrt(1 + alpha * alpha * tan2)) / 2
  if (tan2 <= 0) return 0
  const a = 1 / (alpha * Math.sqrt(tan2))
  return Math.max(0, (erf(a) - 1) / 2 + Math.exp(-a * a) / (2 * a * Math.sqrt(Math.PI)))
}

export const smithG1 = (kind: NdfKind, cos: number, alpha: number) => (cos > 0 ? 1 / (1 + smithLambda(kind, cos, alpha)) : 0)

/** Height-correlated Smith masking-shadowing: 1 / (1 + Lambda(l) + Lambda(v)). */
export const smithG2 = (kind: NdfKind, cosL: number, cosV: number, alpha: number) =>
  cosL > 0 && cosV > 0 ? 1 / (1 + smithLambda(kind, cosL, alpha) + smithLambda(kind, cosV, alpha)) : 0

/** Gauss-Legendre nodes and weights on [-1, 1] by Newton iteration on P_n. */
export function gaussLegendre(n: number): { x: Float64Array; w: Float64Array } {
  const x = new Float64Array(n)
  const w = new Float64Array(n)
  const m = Math.floor((n + 1) / 2)
  for (let i = 0; i < m; i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5))
    let pp = 0
    for (let iter = 0; iter < 100; iter++) {
      let p1 = 1
      let p2 = 0
      for (let j = 1; j <= n; j++) {
        const p3 = p2
        p2 = p1
        p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j
      }
      pp = (n * (z * p1 - p2)) / (z * z - 1)
      const z1 = z
      z = z1 - p1 / pp
      if (Math.abs(z - z1) < 1e-15) break
    }
    x[i] = -z
    x[n - 1 - i] = z
    w[i] = 2 / ((1 - z * z) * pp * pp)
    w[n - 1 - i] = w[i]
  }
  return { x, w }
}

const GL64 = gaussLegendre(64)

/**
 * Projected area of the microfacets, the integral of D(h) cos(theta_h) over the hemisphere. Equals 1
 * for any valid NDF. The substitution tan(theta) = alpha tan(psi) unfolds the narrow peak, so 64
 * Gauss-Legendre nodes reach machine precision even at alpha = 0.0016.
 */
export function ndfProjectedArea(kind: NdfKind, alpha: number): number {
  const half = Math.PI / 4
  let sum = 0
  for (let i = 0; i < GL64.x.length; i++) {
    const psi = half * (GL64.x[i] + 1)
    const tp = Math.tan(psi)
    const theta = Math.atan(alpha * tp)
    const dTheta = (alpha / Math.cos(psi) ** 2) / (1 + alpha * alpha * tp * tp)
    const c = Math.cos(theta)
    sum += GL64.w[i] * ndf(kind, c, alpha) * c * Math.sin(theta) * dTheta
  }
  return 2 * Math.PI * half * sum
}

/** Isotropic GGX visible-normal sample (Heitz 2018) for a view vector in the xz plane. */
export function sampleGgxVndf(vx: number, vz: number, alpha: number, u1: number, u2: number): [number, number, number] {
  let hx = alpha * vx
  let hz = vz
  const len = Math.sqrt(hx * hx + hz * hz)
  hx /= len
  hz /= len
  // View in the xz plane: T1 = (0, sign, 0) and T2 = cross(Vh, T1) = sign * (-hz, 0, hx).
  const sign = hx >= 0 ? 1 : -1
  const r = Math.sqrt(u1)
  const phi = 2 * Math.PI * u2
  const p1 = r * Math.cos(phi)
  let p2 = r * Math.sin(phi)
  const s = 0.5 * (1 + hz)
  p2 = (1 - s) * Math.sqrt(Math.max(0, 1 - p1 * p1)) + s * p2
  const p3 = Math.sqrt(Math.max(0, 1 - p1 * p1 - p2 * p2))
  const nx = -p2 * hz * sign + p3 * hx
  const ny = p1 * sign
  const nz = p2 * hx * sign + p3 * hz
  const ex = alpha * nx
  const ey = alpha * ny
  const ez = Math.max(1e-7, nz)
  const el = Math.sqrt(ex * ex + ey * ey + ez * ez)
  return [ex / el, ey / el, ez / el]
}

export interface AlbedoTable {
  readonly alpha: number
  /** cos(theta_o) of each row, ascending from 0.02 to 1. */
  readonly mu: readonly number[]
  /** Single-scatter white-furnace albedo E(mu) with F = 1. */
  readonly ess: readonly number[]
  /** Single-scatter albedo with the material's Fresnel, per channel: [channel][row]. */
  readonly essF: readonly (readonly number[])[]
  /** Cosine-weighted hemispherical average, 2 * integral of E(mu) mu dmu. */
  readonly avg: number
  readonly avgF: Rgb
}

export const ALBEDO_MU_ROWS = 25
export const ALBEDO_GRID = 40
const MU_MIN = 0.02

/**
 * Directional albedo by deterministic VNDF quadrature (Heitz 2018 visible normals): a midpoint grid over
 * the sample square, each cell weighted F * G2(l, v) / G1(v). Fresnel = 1 gives the white-furnace test.
 */
export function directionalAlbedo(mu: number, alpha: number, m: ResolvedMaterial | null = null, grid = ALBEDO_GRID): { white: number; rgb: Rgb } {
  const cv = clamp(mu, 1e-4, 1)
  const vx = Math.sqrt(1 - cv * cv)
  const g1v = smithG1('ggx', cv, alpha)
  const lv = smithLambda('ggx', cv, alpha)
  let white = 0
  let r = 0
  let g = 0
  let b = 0
  for (let i = 0; i < grid; i++) {
    // u1 = 1 - (1 - x)^3 packs rows toward u1 = 1, where GGX's long tail of steep facets lives.
    const x = (i + 0.5) / grid
    const u1 = 1 - (1 - x) ** 3
    const jac = (3 * (1 - x) ** 2) / grid
    for (let j = 0; j < grid; j++) {
      const [hx, , hz] = sampleGgxVndf(vx, cv, alpha, u1, (j + 0.5) / grid)
      const vh = vx * hx + cv * hz
      const lz = 2 * vh * hz - cv
      if (lz <= 0 || vh <= 0) continue
      const w = (jac / (1 + lv + smithLambda('ggx', lz, alpha))) / g1v
      white += w
      if (m) {
        const f = fresnelRgb(m, vh)
        r += w * f[0].avg
        g += w * f[1].avg
        b += w * f[2].avg
      }
    }
  }
  const inv = 1 / grid
  return { white: white * inv, rgb: m ? [r * inv, g * inv, b * inv] : [white * inv, white * inv, white * inv] }
}

export function albedoTable(m: ResolvedMaterial | null, alpha: number, rows = ALBEDO_MU_ROWS, grid = ALBEDO_GRID): AlbedoTable {
  const mu: number[] = []
  const ess: number[] = []
  const essF: number[][] = [[], [], []]
  for (let j = 0; j < rows; j++) {
    const u = MU_MIN + ((1 - MU_MIN) * j) / (rows - 1)
    const e = directionalAlbedo(u, alpha, m, grid)
    mu.push(u)
    ess.push(e.white)
    for (let c = 0; c < 3; c++) essF[c].push(e.rgb[c])
  }
  const avgOf = (col: readonly number[]) => {
    // Trapezoid on rows, holding the first row flat down to mu = 0.
    let acc = col[0] * MU_MIN * MU_MIN * 0.5
    for (let j = 1; j < rows; j++) acc += 0.5 * (col[j] * mu[j] + col[j - 1] * mu[j - 1]) * (mu[j] - mu[j - 1])
    return 2 * acc
  }
  return { alpha, mu, ess, essF, avg: avgOf(ess), avgF: map3((c) => avgOf(essF[c])) }
}

/** Linear lookup of a table column at cos(theta_o). */
export function lookupAlbedo(t: AlbedoTable, col: readonly number[], mu: number): number {
  const rows = t.mu.length
  const x = ((clamp(mu, MU_MIN, 1) - MU_MIN) / (1 - MU_MIN)) * (rows - 1)
  const j = Math.min(rows - 2, Math.floor(x))
  const f = x - j
  return col[j] * (1 - f) + col[j + 1] * f
}

/**
 * Multiscatter GGX by albedo scaling (Turquin 2019): the single-scatter lobe times
 * 1 + F0 (1 - E(mu)) / E(mu). With F = 1 the scaled albedo is exactly 1, the white-furnace result.
 */
export const multiscatterScale = (f0: number, ess: number) => 1 + (f0 * (1 - ess)) / Math.max(1e-6, ess)

export interface EnergyReport {
  readonly normal: { readonly single: number; readonly multi: number }
  readonly grazing: { readonly single: number; readonly multi: number; readonly mu: number }
  readonly avgSingle: number
  /** Share of light the single-scatter lobe loses, cosine-weighted over the hemisphere, 0..1. */
  readonly avgLoss: number
  readonly worstLoss: number
}

export function energyReport(t: AlbedoTable): EnergyReport {
  const n = t.ess.length
  const worst = Math.min(...t.ess)
  return {
    normal: { single: t.ess[n - 1], multi: t.ess[n - 1] * multiscatterScale(1, t.ess[n - 1]) },
    grazing: { single: t.ess[0], multi: t.ess[0] * multiscatterScale(1, t.ess[0]), mu: t.mu[0] },
    avgSingle: t.avg,
    avgLoss: 1 - t.avg,
    worstLoss: 1 - worst,
  }
}

/**
 * Single-scatter GGX white-furnace albedo by roughness: [roughness, head-on E(mu = 1), cosine-weighted
 * average]. Precomputed with albedoTable so the page pays nothing at runtime; the tests recompute every row.
 */
export const FURNACE_BY_ROUGHNESS: readonly (readonly [number, number, number])[] = [
  [0.04, 0.9998, 0.9998],
  [0.08, 0.9998, 0.9996],
  [0.12, 0.9997, 0.9989],
  [0.16, 0.9992, 0.9971],
  [0.20, 0.9979, 0.9938],
  [0.24, 0.9963, 0.9889],
  [0.28, 0.9932, 0.9813],
  [0.32, 0.9873, 0.9707],
  [0.36, 0.9798, 0.9574],
  [0.40, 0.9674, 0.9402],
  [0.44, 0.9513, 0.9198],
  [0.48, 0.9291, 0.8956],
  [0.52, 0.9006, 0.8678],
  [0.56, 0.8661, 0.8370],
  [0.60, 0.8239, 0.8027],
  [0.64, 0.7774, 0.7661],
  [0.68, 0.7246, 0.7273],
  [0.72, 0.6698, 0.6868],
  [0.76, 0.6125, 0.6456],
  [0.80, 0.5543, 0.6039],
  [0.84, 0.4989, 0.5625],
  [0.88, 0.4455, 0.5218],
  [0.92, 0.3953, 0.4824],
  [0.96, 0.3489, 0.4446],
  [1.00, 0.3066, 0.4086],
]

// ---------------------------------------------------------------------------
// Polar lobe in the plane of incidence
// ---------------------------------------------------------------------------

export interface LobeSeries {
  /** Signed outgoing angle from the normal, light on the negative side. */
  readonly deg: readonly number[]
  /** f(l, v) cos(theta_o), luminance-weighted Fresnel. */
  readonly single: readonly number[]
  readonly multi: readonly number[]
  readonly beckmann: readonly number[]
  readonly peakDeg: number
  readonly mirrorDeg: number
}

export function lobeSeries(m: ResolvedMaterial, alpha: number, thetaDeg: number, table: AlbedoTable | null, stepDeg = 1): LobeSeries {
  const ti = clamp(thetaDeg, FGX_LIMITS.theta.min, FGX_LIMITS.theta.max)
  const cosI = Math.cos(ti * DEG)
  const f0 = luma(m.f0)
  const lambdaI = smithLambda('ggx', cosI, alpha)
  const lambdaIB = smithLambda('beckmann', cosI, alpha)
  const deg: number[] = []
  const single: number[] = []
  const multi: number[] = []
  const beck: number[] = []
  let peak = 0
  let peakDeg = ti
  for (let t = -89; t <= 89 + 1e-9; t += stepDeg) {
    const cosO = Math.cos(t * DEG)
    const cosH = Math.cos(((t - ti) / 2) * DEG)
    const vh = Math.cos(((t + ti) / 2) * DEG)
    const f = fresnelRgb(m, vh)
    const fl = f[0].avg * LUMA[0] + f[1].avg * LUMA[1] + f[2].avg * LUMA[2]
    const g2 = 1 / (1 + lambdaI + smithLambda('ggx', cosO, alpha))
    const ss = (fl * ndf('ggx', cosH, alpha) * g2) / (4 * cosI)
    const ms = table ? ss * multiscatterScale(f0, lookupAlbedo(table, table.ess, cosO)) : ss
    const g2b = 1 / (1 + lambdaIB + smithLambda('beckmann', cosO, alpha))
    deg.push(t)
    single.push(ss)
    multi.push(ms)
    beck.push((fl * ndf('beckmann', cosH, alpha) * g2b) / (4 * cosI))
    if (ss > peak) {
      peak = ss
      peakDeg = t
    }
  }
  return { deg, single, multi, beckmann: beck, peakDeg, mirrorDeg: ti }
}

// ---------------------------------------------------------------------------
// V-groove microfacet cross-section
// ---------------------------------------------------------------------------

export const STRIP_SEED = 4319
export const STRIP_FACETS = 36
export const STRIP_RAYS = 9
export const STRIP_W = 720
export const STRIP_H = 150
const STRIP_FACET_W = 22
const STRIP_BASE_Y = 96
const MAX_BOUNCES = 4

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled(n: number, rnd: () => number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    const tmp = idx[i]
    idx[i] = idx[j]
    idx[j] = tmp
  }
  return idx
}

/**
 * Facet slopes for one period: stratified quantiles of the GGX slope distribution (a Student t with
 * two degrees of freedom, CDF 1/2 (1 + x / sqrt(alpha^2 + x^2))), alternating up and down so the
 * profile forms V-grooves. Every slope scales linearly with alpha, so facets tilt smoothly with
 * roughness, and the up and down sets match, so the profile closes into a period.
 */
export function stripSlopes(alpha: number, facets = STRIP_FACETS, seed = STRIP_SEED): number[] {
  const half = facets / 2
  const mags = Array.from({ length: half }, (_, i) => {
    const q = (2 * i + 1) / facets
    return (alpha * q) / Math.sqrt(1 - q * q)
  })
  const rnd = mulberry32(seed)
  const up = shuffled(half, rnd)
  const down = shuffled(half, rnd)
  const out: number[] = []
  for (let i = 0; i < half; i++) out.push(mags[up[i]], -mags[down[i]])
  return out
}

type Pt = readonly [number, number]

export interface StripFacet {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
  readonly state: 'lit' | 'shadowed' | 'masked'
}

export interface StripRay {
  /** Polyline in SVG space (y down): source, each hit, exit. */
  readonly points: readonly Pt[]
  readonly bounces: number
  readonly kind: 'single' | 'multi' | 'trapped'
}

export interface MicrofacetStrip {
  readonly width: number
  readonly height: number
  /** Profile polyline across the visible width, SVG space. */
  readonly profile: readonly Pt[]
  readonly facets: readonly StripFacet[]
  readonly rays: readonly StripRay[]
  readonly single: number
  readonly multi: number
  /** Share of facet length both lit and visible in the mirror direction, 0..1. */
  readonly visibleLit: number
}

interface Seg {
  readonly ax: number
  readonly ay: number
  readonly bx: number
  readonly by: number
  readonly nx: number
  readonly ny: number
}

/** First hit of a ray (y up) against the segments, skipping one index. */
function castRay(ox: number, oy: number, dx: number, dy: number, segs: readonly Seg[], skip: number): { t: number; i: number } | null {
  let best: { t: number; i: number } | null = null
  for (let i = 0; i < segs.length; i++) {
    if (i === skip) continue
    const s = segs[i]
    const ex = s.bx - s.ax
    const ey = s.by - s.ay
    const den = dx * ey - dy * ex
    if (Math.abs(den) < 1e-12) continue
    const wx = s.ax - ox
    const wy = s.ay - oy
    const t = (wx * ey - wy * ex) / den
    const u = (wx * dy - wy * dx) / den
    if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && (!best || t < best.t)) best = { t, i }
  }
  return best
}

export function microfacetStrip(alpha: number, thetaDeg: number): MicrofacetStrip {
  const ti = clamp(thetaDeg, FGX_LIMITS.theta.min, FGX_LIMITS.theta.max) * DEG
  const slopes = stripSlopes(clamp(alpha, 0, 1))
  // Scale so the tallest V-groove at alpha = 1 still fits; scaling x and y together keeps true angles.
  const worst = stripSlopes(1)
  let hh = 0
  let lo = 0
  let hi = 0
  for (const sl of worst) {
    hh += sl
    lo = Math.min(lo, hh)
    hi = Math.max(hi, hh)
  }
  const w = Math.min(STRIP_FACET_W, (STRIP_H * 0.56) / Math.max(1e-6, hi - lo))
  const period = slopes.length * w
  // Heights (y up) for one period, centered on their range so the surface sits on the baseline.
  const ys = [0]
  for (const sl of slopes) ys.push(ys[ys.length - 1] + sl * w)
  const mean = (Math.min(...ys) + Math.max(...ys)) / 2
  const segs: Seg[] = []
  const reps = Math.ceil(STRIP_W / period) + 2
  for (let r = -1; r < reps; r++) {
    for (let i = 0; i < slopes.length; i++) {
      const ax = r * period + i * w
      const bx = ax + w
      const ay = ys[i] - mean
      const by = ys[i + 1] - mean
      const len = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2)
      segs.push({ ax, ay, bx, by, nx: -(by - ay) / len, ny: (bx - ax) / len })
    }
  }
  const toSvg = (x: number, y: number): Pt => [x, STRIP_BASE_Y - y]
  // Light travels down and to the right; the mirror (viewer) direction leaves up and to the right.
  const dx = Math.sin(ti)
  const dy = -Math.cos(ti)
  const vx = Math.sin(ti)
  const vy = Math.cos(ti)

  const visible = segs.filter((s) => s.bx > 0 && s.ax < STRIP_W)
  let litLen = 0
  let totLen = 0
  const facets: StripFacet[] = visible.map((s) => {
    const mx = (s.ax + s.bx) / 2
    const my = (s.ay + s.by) / 2
    const idx = segs.indexOf(s)
    const facesLight = -(dx * s.nx + dy * s.ny) > 0
    const facesView = vx * s.nx + vy * s.ny > 0
    const shadowed = !facesLight || castRay(mx + s.nx * 1e-6, my + s.ny * 1e-6, -dx, -dy, segs, idx) !== null
    const masked = !facesView || castRay(mx + s.nx * 1e-6, my + s.ny * 1e-6, vx, vy, segs, idx) !== null
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay)
    totLen += len
    if (!shadowed && !masked) litLen += len
    const [x0, y0] = toSvg(s.ax, s.ay)
    const [x1, y1] = toSvg(s.bx, s.by)
    return { x0, y0, x1, y1, state: shadowed ? 'shadowed' : masked ? 'masked' : 'lit' }
  })

  const rays: StripRay[] = []
  let single = 0
  let multi = 0
  const top = STRIP_BASE_Y
  for (let k = 0; k < STRIP_RAYS; k++) {
    const tx = STRIP_W * (0.1 + (0.8 * k) / (STRIP_RAYS - 1))
    // Start each ray just inside the top of the strip so the incoming light reads as short stubs.
    const back = (top - 24) / -dy
    let ox = tx - dx * back
    let oy = -dy * back
    let rdx = dx
    let rdy = dy
    const pts: Pt[] = [toSvg(ox, oy)]
    let skip = -1
    let bounces = 0
    let escaped = false
    while (bounces <= MAX_BOUNCES) {
      const hit = castRay(ox, oy, rdx, rdy, segs, skip)
      if (!hit) {
        const run = (top + 30 - oy) / Math.max(0.05, rdy)
        pts.push(toSvg(ox + rdx * Math.min(run, 260), oy + rdy * Math.min(run, 260)))
        escaped = true
        break
      }
      const s = segs[hit.i]
      ox += rdx * hit.t
      oy += rdy * hit.t
      pts.push(toSvg(ox, oy))
      const dn = rdx * s.nx + rdy * s.ny
      rdx -= 2 * dn * s.nx
      rdy -= 2 * dn * s.ny
      skip = hit.i
      bounces++
    }
    const kind = !escaped ? 'trapped' : bounces <= 1 ? 'single' : 'multi'
    if (kind === 'single') single++
    else multi++
    rays.push({ points: pts, bounces, kind })
  }
  const visiblePts: Pt[] = []
  for (const s of visible) {
    if (!visiblePts.length) visiblePts.push(toSvg(s.ax, s.ay))
    visiblePts.push(toSvg(s.bx, s.by))
  }
  return { width: STRIP_W, height: STRIP_H, profile: visiblePts, facets, rays, single, multi, visibleLit: totLen > 0 ? litLen / totLen : 0 }
}

// ---------------------------------------------------------------------------
// Readouts
// ---------------------------------------------------------------------------

export interface FgxResult {
  readonly state: FgxState
  readonly material: ResolvedMaterial
  readonly alpha: number
  readonly at: readonly [Polarized, Polarized, Polarized]
  readonly schlickAt: Rgb
  readonly brewster: number | null
  readonly edge: EdgeDip | null
  readonly schlickError: SchlickError
  /** Smith terms for the mirror configuration at the incident angle (l and v both at theta_i). */
  readonly g1: number
  readonly g2: number
  /** D at the macro normal, 1 / (pi alpha^2). */
  readonly dPeak: number
}

export function computeFgx(input: unknown): FgxResult {
  const state = normalizeFgxState(input)
  const material = resolveMaterial(state.material, state.customIor)
  const alpha = alphaFromRoughness(state.roughness)
  const cos = Math.cos(state.thetaDeg * DEG)
  return {
    state,
    material,
    alpha,
    at: fresnelRgb(material, cos),
    schlickAt: map3((i) => schlick(material.f0[i], cos)),
    brewster: material.kind === 'dielectric' && material.n[0] > 1 ? brewsterDeg(material.n[0]) : null,
    edge: f82EdgeDip(material),
    schlickError: maxSchlickError(material),
    g1: smithG1('ggx', cos, alpha),
    g2: smithG2('ggx', cos, cos, alpha),
    dPeak: ndf('ggx', 1, alpha),
  }
}

// ---------------------------------------------------------------------------
// Formatting and Blender script
// ---------------------------------------------------------------------------

export const fmtNum = (x: number, d: number) => (Number.isFinite(x) ? x.toFixed(d) : '0')
const py = (x: number, d = 4) => {
  const s = fmtNum(x, d)
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '.0') : `${s}.0`
}
const pyVec = (v: Rgb, d = 4) => `(${py(v[0], d)}, ${py(v[1], d)}, ${py(v[2], d)})`
const pyRgba = (v: Rgb, d = 4) => `(${py(v[0], d)}, ${py(v[1], d)}, ${py(v[2], d)}, 1.0)`

export const BLENDER_DISTRIBUTION: Record<GgxMode, 'GGX' | 'MULTI_GGX'> = { single: 'GGX', multi: 'MULTI_GGX', split: 'MULTI_GGX' }

export function materialName(r: FgxResult): string {
  const m = r.material
  const what = m.id === 'custom' ? `IOR ${fmtNum(m.n[0], 2)}` : m.label
  return `BlenderAPI ${what} r${fmtNum(r.state.roughness, 2)}`
}

/** Self-contained Blender 5.x script: builds the material and assigns it to the active mesh. */
export function buildFgxBpyScript(input: unknown, energy?: EnergyReport | null): string {
  const r = computeFgx(input)
  const m = r.material
  const s = r.state
  const dist = BLENDER_DISTRIBUTION[s.mode]
  const metal = m.kind === 'conductor'
  const f82 = metal && s.conductorFresnel === 'F82'
  const lines: string[] = [
    `# ${materialName(r)}: roughness ${fmtNum(s.roughness, 2)} (GGX alpha ${fmtNum(r.alpha, 4)}), ${dist === 'MULTI_GGX' ? 'Multiscatter GGX' : 'single-scatter GGX'}`,
  ]
  if (metal) {
    lines.push(
      f82
        ? `# Metallic BSDF, F82: Base Color = F0, Edge Tint = exact reflectance at 81.79 deg over Schlick`
        : `# Metallic BSDF, Physical Conductor: complex IOR n + ik at ${OPTICAL_SAMPLE_NM.r} / ${OPTICAL_SAMPLE_NM.g} / ${OPTICAL_SAMPLE_NM.b} nm (${m.dataset})`,
    )
  } else {
    lines.push(`# Principled BSDF: IOR ${fmtNum(m.n[0], 3)}, F0 ${fmtNum(m.f0[0] * 100, 2)}%${r.brewster !== null ? `, Brewster angle ${fmtNum(r.brewster, 2)} deg` : ''}`)
  }
  lines.push(
    '# https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer',
    'import bpy',
    '',
    `MAT_NAME = "${materialName(r)}"`,
    `ROUGHNESS = ${py(s.roughness, 3)}`,
    '',
    'def set_input(node, name, value):',
    '    sock = node.inputs.get(name)',
    '    if sock is None:',
    '        print(f"[BlenderAPI] {node.bl_idname} has no input {name!r} in Blender {bpy.app.version_string}; skipped")',
    '        return',
    '    sock.default_value = value',
    '',
    'mat = bpy.data.materials.get(MAT_NAME) or bpy.data.materials.new(MAT_NAME)',
    'if bpy.app.version < (5, 0, 0):',
    '    mat.use_nodes = True',
    'nodes = mat.node_tree.nodes',
    'links = mat.node_tree.links',
    'nodes.clear()',
    'out = nodes.new("ShaderNodeOutputMaterial")',
    'out.location = (320, 0)',
  )
  if (metal) {
    lines.push('bsdf = nodes.new("ShaderNodeBsdfMetallic")', 'bsdf.location = (0, 0)', `bsdf.distribution = "${dist}"`)
    if (f82) {
      lines.push(
        'bsdf.fresnel_type = "F82"',
        `set_input(bsdf, "Base Color", ${pyRgba(m.f0)})`,
        `set_input(bsdf, "Edge Tint", ${pyRgba(m.edgeTint ?? [1, 1, 1])})`,
      )
    } else {
      lines.push('bsdf.fresnel_type = "PHYSICAL_CONDUCTOR"', `set_input(bsdf, "IOR", ${pyVec(m.n)})`, `set_input(bsdf, "Extinction", ${pyVec(m.k)})`)
    }
    lines.push('set_input(bsdf, "Roughness", ROUGHNESS)')
  } else {
    lines.push(
      'bsdf = nodes.new("ShaderNodeBsdfPrincipled")',
      'bsdf.location = (0, 0)',
      `bsdf.distribution = "${dist}"`,
      `set_input(bsdf, "Base Color", ${pyRgba(m.base)})`,
      'set_input(bsdf, "Metallic", 0.0)',
      'set_input(bsdf, "Roughness", ROUGHNESS)',
      `set_input(bsdf, "IOR", ${py(m.n[0], 3)})`,
      'set_input(bsdf, "Specular IOR Level", 0.5)  # 0.5 = no change: F0 comes from IOR',
    )
    if (m.transmission) lines.push('set_input(bsdf, "Transmission Weight", 1.0)')
  }
  lines.push(
    'links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])',
    '',
    'obj = bpy.context.active_object',
    'if obj is not None and getattr(obj.data, "materials", None) is not None:',
    '    if obj.data.materials:',
    '        obj.data.materials[0] = mat',
    '    else:',
    '        obj.data.materials.append(mat)',
  )
  const f0Note = metal ? `F0 ${pyVec(m.f0, 3)}` : `F0 ${fmtNum(m.f0[0] * 100, 2)}%`
  const eNote = energy ? `, single-scatter albedo ${fmtNum(energy.normal.single, 3)} head-on` : ''
  lines.push(`print(f"[BlenderAPI] Created {mat.name}: ${f0Note}${eNote}")`, '')
  return lines.join('\n')
}
