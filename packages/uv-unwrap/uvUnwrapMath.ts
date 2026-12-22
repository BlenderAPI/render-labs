/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab
 */
/**
 * UV unwrapping lab: state, presets, the unwrap pipeline, packing, Blender's stretch metrics, and the
 * generated Blender script. Pure and deterministic (no DOM, no clock); results are memoized.
 *
 * Pipeline, mirroring bpy.ops.uv.unwrap + pack_islands in Blender 5.3.1:
 *   seams -> charts (vertices split along seams) -> per-chart solve (ABF, LSCM, or SLIM) ->
 *   scale every island to its 3D area -> pack with a Fraction margin (each island padded by the margin).
 * Stretch uses the UV Editor's own formulas, measured on world-space geometry (object scale included).
 */
import { MESH_SPEC, UV_MESH_IDS, UV_SEAM_MODES, buildCharts, buildMesh, scaledPositions, seamEdges, type UvCharts, type UvMesh, type UvMeshId, type UvSeamMode } from './uvUnwrapMesh.ts'
import { SlimRun, abf, extremaPins, lscm, triangleAngles, type ChartGeom } from './uvUnwrapSolve.ts'

export { UV_MESH_IDS, UV_SEAM_MODES, type UvMeshId, type UvSeamMode }

export type UvSolver = 'abf' | 'lscm' | 'slim'
export type UvOverlay = 'angle' | 'area' | 'checker'
export type UvTexSize = 512 | 1024 | 2048 | 4096
export type UvPresetId = 'box-trap' | 'cube' | 'cylinder' | 'cup' | 'dome'

export const UV_SOLVERS: readonly UvSolver[] = ['abf', 'lscm', 'slim']
export const UV_OVERLAYS: readonly UvOverlay[] = ['angle', 'area', 'checker']
export const UV_TEX_SIZES: readonly UvTexSize[] = [512, 1024, 2048, 4096]
export const UV_SEED = 4325
export const SLIM_MAX_ITER = 20

export const UV_LIMITS = {
  slimIterations: { min: 0, max: SLIM_MAX_ITER },
  zScale: { min: 1, max: 4 },
  margin: { min: 0, max: 0.032 },
} as const

/** Blender RNA identifiers for the three solvers. */
export const SOLVER_METHOD: Record<UvSolver, 'ANGLE_BASED' | 'CONFORMAL' | 'MINIMUM_STRETCH'> = { abf: 'ANGLE_BASED', lscm: 'CONFORMAL', slim: 'MINIMUM_STRETCH' }

export interface UvState {
  preset: UvPresetId | null
  mesh: UvMeshId
  solver: UvSolver
  slimIterations: number
  seams: UvSeamMode
  overlay: UvOverlay
  applyScale: boolean
  zScale: number
  margin: number
  texSize: UvTexSize
}

export interface UvPreset {
  id: UvPresetId
  label: string
  chip: string
  state: Omit<UvState, 'preset' | 'overlay' | 'texSize' | 'margin'>
}

export const UV_PRESETS: readonly UvPreset[] = [
  { id: 'box-trap', label: 'Scaled box 1 x 1 x 3 with the scale not applied', chip: 'Scaled box 1×1×3', state: { mesh: 'cube', solver: 'abf', slimIterations: 10, seams: 'clean', applyScale: false, zScale: 3 } },
  { id: 'cube', label: 'Cube', chip: 'Cube', state: { mesh: 'cube', solver: 'abf', slimIterations: 10, seams: 'clean', applyScale: true, zScale: 1 } },
  { id: 'cylinder', label: 'Cylinder', chip: 'Cylinder', state: { mesh: 'cylinder', solver: 'abf', slimIterations: 10, seams: 'clean', applyScale: true, zScale: 1 } },
  { id: 'cup', label: 'Tapered cup', chip: 'Tapered cup', state: { mesh: 'cup', solver: 'lscm', slimIterations: 10, seams: 'few', applyScale: true, zScale: 1 } },
  { id: 'dome', label: 'Hemisphere dome', chip: 'Dome', state: { mesh: 'dome', solver: 'slim', slimIterations: 10, seams: 'few', applyScale: true, zScale: 1 } },
]
export const UV_PRESET_IDS = UV_PRESETS.map((p) => p.id)

export const DEFAULT_UV_STATE: UvState = { preset: 'box-trap', ...UV_PRESETS[0].state, overlay: 'area', margin: 0.004, texSize: 2048 }

export function applyPreset(prev: UvState, id: UvPresetId): UvState {
  const p = UV_PRESETS.find((x) => x.id === id)
  return p ? { ...prev, ...p.state, preset: id } : prev
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const num = (x: unknown, fallback: number) => (typeof x === 'number' && Number.isFinite(x) ? x : fallback)
const pickOf = <T,>(list: readonly T[], x: unknown, fallback: T): T => (list.includes(x as T) ? (x as T) : fallback)

/** Clamp hostile or partial input into a valid state. */
export function normalizeUvState(input: unknown): UvState {
  const s = (input && typeof input === 'object' ? input : {}) as Partial<Record<keyof UvState, unknown>>
  const D = DEFAULT_UV_STATE
  return {
    preset: s.preset === null ? null : pickOf(UV_PRESET_IDS, s.preset, D.preset as UvPresetId),
    mesh: pickOf(UV_MESH_IDS, s.mesh, D.mesh),
    solver: pickOf(UV_SOLVERS, s.solver, D.solver),
    slimIterations: Math.round(clamp(num(s.slimIterations, D.slimIterations), 0, SLIM_MAX_ITER)),
    seams: pickOf(UV_SEAM_MODES, s.seams, D.seams),
    overlay: pickOf(UV_OVERLAYS, s.overlay, D.overlay),
    applyScale: typeof s.applyScale === 'boolean' ? s.applyScale : D.applyScale,
    zScale: Math.round(clamp(num(s.zScale, D.zScale), 1, 4) * 100) / 100,
    margin: Math.round(clamp(num(s.margin, D.margin), 0, 0.032) * 1000) / 1000,
    texSize: pickOf(UV_TEX_SIZES, s.texSize, D.texSize),
  }
}

/* ------------------------------------------------------------- unwrap */

export interface UnwrapResult {
  mesh: UvMesh
  charts: UvCharts
  /** Per-chart UVs in chart-local vertex order, scaled so UV area equals the unwrapped 3D area. */
  chartUv: Float64Array[]
  seams: [number, number][]
  /** ABF fell back to LSCM on at least one chart (Blender's 20-iteration limit). */
  abfFallback: boolean
  abfIterations: number
}

const memo = new Map<string, UnwrapResult>()
const slimMemo = new Map<string, SlimRun[]>()
const MEMO_MAX = 40

function remember<T>(map: Map<string, T>, key: string, value: T): T {
  if (map.size >= MEMO_MAX) map.delete(map.keys().next().value as string)
  map.set(key, value)
  return value
}

function chartGeom(charts: UvCharts, c: number, pos: Float64Array): ChartGeom {
  const ch = charts.charts[c]
  const p = new Float64Array(ch.verts.length * 3)
  ch.verts.forEach((v, i) => p.set([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], i * 3))
  return { pos: p, tris: ch.tris, boundary: ch.boundary }
}

function triArea3(P: Float64Array, a: number, b: number, c: number) {
  const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2]
  const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
}
const triArea2 = (U: Float64Array, a: number, b: number, c: number) => ((U[b * 2] - U[a * 2]) * (U[c * 2 + 1] - U[a * 2 + 1]) - (U[c * 2] - U[a * 2]) * (U[b * 2 + 1] - U[a * 2 + 1])) / 2

/** Geometry the unwrapper sees: local coordinates until the scale is applied. */
export const unwrapScale = (s: Pick<UvState, 'applyScale' | 'zScale'>) => (s.applyScale ? s.zScale : 1)

export function unwrap(s: Pick<UvState, 'mesh' | 'seams' | 'solver' | 'slimIterations' | 'applyScale' | 'zScale'>): UnwrapResult {
  const z = unwrapScale(s)
  const it = s.solver === 'slim' ? s.slimIterations : -1
  const key = `${s.mesh}|${s.seams}|${s.solver}|${it}|${z}`
  const hit = memo.get(key)
  if (hit) return hit
  const mesh = buildMesh(s.mesh)
  const seams = seamEdges(mesh, s.seams)
  const pos = z === 1 ? mesh.pos : scaledPositions(mesh.pos, z)
  const charts = buildCharts(mesh, seams, pos)
  let abfFallback = false
  let abfIterations = 0
  let slim: SlimRun[] | undefined
  if (s.solver === 'slim') {
    const sk = `${s.mesh}|${s.seams}|${z}`
    slim = slimMemo.get(sk) ?? remember(slimMemo, sk, charts.charts.map((_, c) => new SlimRun(chartGeom(charts, c, pos))))
  }
  const chartUv = charts.charts.map((ch, c) => {
    const g = chartGeom(charts, c, pos)
    let uv: Float64Array
    if (slim) uv = new Float64Array(slim[c].at(it))
    else {
      let angles = triangleAngles(g)
      if (s.solver === 'abf') {
        const r = abf(g)
        abfIterations = Math.max(abfIterations, r.iterations)
        if (r.converged) angles = r.angles
        else abfFallback = true
      }
      uv = lscm(ch.verts.length, ch.tris, angles, extremaPins(g.pos))
    }
    // Blender averages island scale: UV area matches the 3D area of the unwrapped geometry.
    let a3 = 0
    let a2 = 0
    for (let t = 0; t < ch.tris.length; t += 3) {
      a3 += triArea3(g.pos, ch.tris[t], ch.tris[t + 1], ch.tris[t + 2])
      a2 += triArea2(uv, ch.tris[t], ch.tris[t + 1], ch.tris[t + 2])
    }
    const k = a2 !== 0 ? Math.sqrt(a3 / Math.abs(a2)) : 1
    for (let i = 0; i < uv.length; i++) uv[i] *= k
    return uv
  })
  return remember(memo, key, { mesh, charts, chartUv, seams, abfFallback, abfIterations })
}

/* --------------------------------------------------------------- packing */

export interface PackedIsland {
  chart: number
  /** Rotation applied (radians), then offset, then the global scale. */
  angle: number
  x: number
  y: number
  w: number
  h: number
  area: number
}

export interface PackResult {
  /** UV per wedge in the 0..1 tile. */
  uv: Float64Array
  islands: PackedIsland[]
  scale: number
  /** Share of the tile covered by islands. */
  efficiency: number
}

function hull(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: [number, number][] = []
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop()
    lower.push(q)
  }
  const upper: [number, number][] = []
  for (let i = p.length - 1; i >= 0; i--) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p[i]) <= 0) upper.pop()
    upper.push(p[i])
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

/** Rotation that gives the smallest bounding box (rotating calipers), landscape. */
function bestRotation(pts: [number, number][]): { angle: number; w: number; h: number; x0: number; y0: number } {
  const hl = hull(pts)
  const cands = [0]
  for (let i = 0; i < hl.length; i++) {
    const [a, b] = [hl[i], hl[(i + 1) % hl.length]]
    cands.push(-Math.atan2(b[1] - a[1], b[0] - a[0]))
  }
  let best = { angle: 0, w: 0, h: 0, x0: 0, y0: 0, area: Infinity }
  for (const ang of cands) {
    const c = Math.cos(ang)
    const s = Math.sin(ang)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const [x, y] of hl.length ? hl : pts) {
      const rx = x * c - y * s
      const ry = x * s + y * c
      x0 = Math.min(x0, rx); x1 = Math.max(x1, rx); y0 = Math.min(y0, ry); y1 = Math.max(y1, ry)
    }
    const area = (x1 - x0) * (y1 - y0)
    if (area < best.area - 1e-12) best = { angle: ang, w: x1 - x0, h: y1 - y0, x0, y0, area }
  }
  if (best.h > best.w + 1e-12) {
    // Turn portrait boxes a quarter turn so shelves fill evenly.
    const ang = best.angle + Math.PI / 2
    const c = Math.cos(ang)
    const s = Math.sin(ang)
    let x0 = Infinity, y0 = Infinity
    for (const [x, y] of hl.length ? hl : pts) {
      x0 = Math.min(x0, x * c - y * s)
      y0 = Math.min(y0, x * s + y * c)
    }
    return { angle: ang, w: best.h, h: best.w, x0, y0 }
  }
  return best
}

/** Shelf height needed to place boxes scaled by s, each padded by `margin` on every side, in width 1. */
function shelfHeight(boxes: { w: number; h: number }[], s: number, margin: number): number {
  let x = 0
  let y = 0
  let row = 0
  for (const b of boxes) {
    const w = b.w * s + 2 * margin
    const h = b.h * s + 2 * margin
    if (w > 1 + 1e-12) return Infinity
    if (x + w > 1 + 1e-12) {
      y += row
      x = 0
      row = 0
    }
    x += w
    row = Math.max(row, h)
  }
  return y + row
}

/**
 * Pack islands into the 0..1 tile: rotate each to its smallest box, sort by height, shelf-pack with
 * every island padded by `margin` on each side (Blender's Fraction margin: the gap between islands
 * is twice the margin), and scale everything uniformly as large as fits.
 */
export function packIslands(r: UnwrapResult, margin: number): PackResult {
  const { charts } = r.charts
  const boxes = charts.map((ch, c) => {
    const uv = r.chartUv[c]
    const pts: [number, number][] = []
    for (let i = 0; i < ch.verts.length; i++) pts.push([uv[i * 2], uv[i * 2 + 1]])
    let area = 0
    for (let t = 0; t < ch.tris.length; t += 3) area += Math.abs(triArea2(uv, ch.tris[t], ch.tris[t + 1], ch.tris[t + 2]))
    return { chart: c, ...bestRotation(pts), area }
  })
  const order = [...boxes].sort((a, b) => b.h - a.h || b.w - a.w || a.chart - b.chart)
  let lo = 0
  let hi = 1 / Math.max(1e-9, ...order.map((b) => Math.max(b.w, b.h)))
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2
    if (shelfHeight(order, mid, margin) <= 1) lo = mid
    else hi = mid
  }
  const s = lo
  const islands: PackedIsland[] = []
  let x = 0
  let y = 0
  let row = 0
  for (const b of order) {
    const w = b.w * s + 2 * margin
    const h = b.h * s + 2 * margin
    if (x + w > 1 + 1e-12) {
      y += row
      x = 0
      row = 0
    }
    islands.push({ chart: b.chart, angle: b.angle, x: x + margin, y: y + margin, w: b.w * s, h: b.h * s, area: b.area * s * s })
    x += w
    row = Math.max(row, h)
  }
  islands.sort((a, b) => a.chart - b.chart)
  const out = new Float64Array(r.charts.wedgeCount * 2)
  islands.forEach((isl) => {
    const ch = charts[isl.chart]
    const uv = r.chartUv[isl.chart]
    const box = boxes[isl.chart]
    const c = Math.cos(isl.angle)
    const sn = Math.sin(isl.angle)
    ch.wedges.forEach((w, i) => {
      const rx = uv[i * 2] * c - uv[i * 2 + 1] * sn - box.x0
      const ry = uv[i * 2] * sn + uv[i * 2 + 1] * c - box.y0
      out[w * 2] = isl.x + rx * s
      out[w * 2 + 1] = isl.y + ry * s
    })
  })
  return { uv: out, islands, scale: s, efficiency: islands.reduce((a, b) => a + b.area, 0) }
}

/* --------------------------------------------------------------- metrics */

/** Blender's UV Editor angle stretch for one corner: 1 - (1 - |uv angle - 3D angle| / pi)^2. */
export const angleStretch = (angle3d: number, angleUv: number) => 1 - (1 - Math.abs(angleUv - angle3d) / Math.PI) ** 2

/** Blender's area stretch: 1 - min(r, 1/r) with r = (uv area / 3D area) normalized by the totals. */
export function areaStretch(uvArea: number, area3d: number, totalRatio: number): number {
  if (!(uvArea > 0) || !(area3d > 0)) return 1
  const r = (uvArea / area3d) * totalRatio
  return 1 - (r > 1 ? 1 / r : r)
}

export interface UvMetrics {
  /** Per polygon corner (flattened like cornerWedge): angle stretch 0..1. */
  cornerAngle: Float64Array
  /** Per polygon: area stretch 0..1. */
  polyArea: Float64Array
  angleMean: number
  angleMax: number
  areaMean: number
  areaMax: number
  /** Triangles with a flipped (mirrored) UV orientation. */
  flipped: number
  /** Share of covered UV texels claimed by two or more triangles. */
  overlap: number
  meshVerts: number
  uvVerts: number
  islands: number
  seams: number
  /** Sum of angle deficits over all interior mesh vertices, radians (discrete Gaussian curvature). */
  curvature: number
  /** Angle deficit at vertices left inside an island: zero means every island can flatten exactly. */
  trapped: number
}

function polyAngles(P: Float64Array, idx: readonly number[], dim: 2 | 3): number[] {
  const n = idx.length
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const o = idx[i]
    const a = idx[(i + n - 1) % n]
    const b = idx[(i + 1) % n]
    let dot = 0
    let la = 0
    let lb = 0
    for (let k = 0; k < dim; k++) {
      const p = P[a * dim + k] - P[o * dim + k]
      const q = P[b * dim + k] - P[o * dim + k]
      dot += p * q
      la += p * p
      lb += q * q
    }
    const l = Math.sqrt(la * lb)
    out.push(l > 0 ? Math.acos(Math.max(-1, Math.min(1, dot / l))) : 0)
  }
  return out
}

function polyArea3(P: Float64Array, idx: readonly number[]): number {
  let a = 0
  for (let i = 1; i < idx.length - 1; i++) a += triArea3(P, idx[0], idx[i], idx[i + 1])
  return a
}
function polyArea2(U: Float64Array, idx: readonly number[]): number {
  let a = 0
  for (let i = 0; i < idx.length; i++) {
    const p = idx[i]
    const q = idx[(i + 1) % idx.length]
    a += U[p * 2] * U[q * 2 + 1] - U[q * 2] * U[p * 2 + 1]
  }
  return Math.abs(a) / 2
}

/** Rasterize UV triangles on a grid and count texels covered more than once. */
export function overlapShare(r: UnwrapResult, uv: Float64Array, res = 192): number {
  const cover = new Uint8Array(res * res)
  for (const ch of r.charts.charts) {
    for (let t = 0; t < ch.tris.length; t += 3) {
      const [a, b, c] = [ch.wedges[ch.tris[t]], ch.wedges[ch.tris[t + 1]], ch.wedges[ch.tris[t + 2]]]
      const x = [uv[a * 2] * res, uv[b * 2] * res, uv[c * 2] * res]
      const y = [uv[a * 2 + 1] * res, uv[b * 2 + 1] * res, uv[c * 2 + 1] * res]
      const det = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
      if (Math.abs(det) < 1e-12) continue
      const x0 = Math.max(0, Math.floor(Math.min(...x)))
      const x1 = Math.min(res - 1, Math.ceil(Math.max(...x)))
      const y0 = Math.max(0, Math.floor(Math.min(...y)))
      const y1 = Math.min(res - 1, Math.ceil(Math.max(...y)))
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const qx = px + 0.5
          const qy = py + 0.5
          const w1 = ((qx - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (qy - y[0])) / det
          const w2 = ((x[1] - x[0]) * (qy - y[0]) - (qx - x[0]) * (y[1] - y[0])) / det
          if (w1 >= 0 && w2 >= 0 && w1 + w2 <= 1) cover[py * res + px] = Math.min(255, cover[py * res + px] + 1)
        }
      }
    }
  }
  let any = 0
  let many = 0
  for (const c of cover) {
    if (c) any++
    if (c > 1) many++
  }
  return any ? many / any : 0
}

export function uvMetrics(r: UnwrapResult, uv: Float64Array, world: Float64Array): UvMetrics {
  const { mesh, charts } = r
  const corners = charts.cornerWedge.length
  const cornerAngle = new Float64Array(corners)
  const polyArea = new Float64Array(mesh.polys.length)
  const a3 = mesh.polys.map((p) => polyArea3(world, p))
  const a2 = mesh.polys.map((_, f) => polyArea2(uv, Array.from(charts.cornerWedge.subarray(charts.polyStart[f], charts.polyStart[f + 1]))))
  const tot3 = a3.reduce((s, x) => s + x, 0)
  const tot2 = a2.reduce((s, x) => s + x, 0)
  const ratio = tot2 > 0 ? tot3 / tot2 : 1
  let angleSum = 0
  let angleMax = 0
  let areaSum = 0
  let areaMax = 0
  mesh.polys.forEach((p, f) => {
    const w = Array.from(charts.cornerWedge.subarray(charts.polyStart[f], charts.polyStart[f + 1]))
    const t3 = polyAngles(world, p, 3)
    const t2 = polyAngles(uv, w, 2)
    let mean = 0
    for (let c = 0; c < p.length; c++) {
      const s = angleStretch(t3[c], t2[c])
      cornerAngle[charts.polyStart[f] + c] = s
      mean += s / p.length
      if (s > angleMax) angleMax = s
    }
    const sa = areaStretch(a2[f], a3[f], ratio)
    polyArea[f] = sa
    if (sa > areaMax) areaMax = sa
    angleSum += mean * a3[f]
    areaSum += sa * a3[f]
  })
  let flipped = 0
  for (const ch of charts.charts) {
    for (let t = 0; t < ch.tris.length; t += 3) {
      if (triArea2(uv, ch.wedges[ch.tris[t]], ch.wedges[ch.tris[t + 1]], ch.wedges[ch.tris[t + 2]]) <= 0) flipped++
    }
  }
  // Angle deficit at interior mesh vertices (boundary vertices excluded): discrete Gaussian curvature.
  const nv = mesh.pos.length / 3
  const angleSumAt = new Float64Array(nv)
  const edgeCount = new Map<number, number>()
  mesh.polys.forEach((p) => {
    polyAngles(world, p, 3).forEach((a, c) => (angleSumAt[p[c]] += a))
    for (let c = 0; c < p.length; c++) {
      const k = Math.min(p[c], p[(c + 1) % p.length]) * nv + Math.max(p[c], p[(c + 1) % p.length])
      edgeCount.set(k, (edgeCount.get(k) ?? 0) + 1)
    }
  })
  const onBoundary = new Uint8Array(nv)
  for (const [k, c] of edgeCount) {
    if (c === 1) {
      onBoundary[Math.floor(k / nv)] = 1
      onBoundary[k % nv] = 1
    }
  }
  let curvature = 0
  for (let v = 0; v < nv; v++) if (!onBoundary[v]) curvature += 2 * Math.PI - angleSumAt[v]
  let trapped = 0
  for (const ch of charts.charts) ch.verts.forEach((v, i) => !ch.boundary[i] && !onBoundary[v] && (trapped += 2 * Math.PI - angleSumAt[v]))
  return {
    cornerAngle,
    polyArea,
    angleMean: tot3 > 0 ? angleSum / tot3 : 0,
    angleMax,
    areaMean: tot3 > 0 ? areaSum / tot3 : 0,
    areaMax,
    flipped,
    overlap: overlapShare(r, uv),
    meshVerts: nv,
    uvVerts: charts.wedgeCount,
    islands: charts.charts.length,
    seams: r.seams.length,
    curvature,
    trapped,
  }
}

/** Texel stretch of one polygon on the world surface: singular values of world -> UV, normalized to the mesh average. */
export function faceStretch(r: UnwrapResult, uv: Float64Array, world: Float64Array, f: number, densityNorm: number): { aspect: number; density: number } {
  const p = r.mesh.polys[f]
  const w = Array.from(r.charts.cornerWedge.subarray(r.charts.polyStart[f], r.charts.polyStart[f + 1]))
  // Use the triangle on corners 0, 1, 2 (quads here are planar, so either half gives the same map).
  const e1 = [0, 1, 2].map((k) => world[p[1] * 3 + k] - world[p[0] * 3 + k])
  const e2 = [0, 1, 2].map((k) => world[p[2] * 3 + k] - world[p[0] * 3 + k])
  const l1 = Math.hypot(e1[0], e1[1], e1[2]) || 1e-12
  const x = e1.map((v) => v / l1)
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
  const ln = Math.hypot(n[0], n[1], n[2]) || 1e-12
  const y = [(n[1] * x[2] - n[2] * x[1]) / ln, (n[2] * x[0] - n[0] * x[2]) / ln, (n[0] * x[1] - n[1] * x[0]) / ln]
  const q1x = l1
  const q2x = e2[0] * x[0] + e2[1] * x[1] + e2[2] * x[2]
  const q2y = e2[0] * y[0] + e2[1] * y[1] + e2[2] * y[2] || 1e-12
  const du1 = (uv[w[1] * 2] - uv[w[0] * 2]) * densityNorm
  const dv1 = (uv[w[1] * 2 + 1] - uv[w[0] * 2 + 1]) * densityNorm
  const du2 = (uv[w[2] * 2] - uv[w[0] * 2]) * densityNorm
  const dv2 = (uv[w[2] * 2 + 1] - uv[w[0] * 2 + 1]) * densityNorm
  const a = du1 / q1x
  const c = dv1 / q1x
  const b = (du2 - a * q2x) / q2y
  const d = (dv2 - c * q2x) / q2y
  const E = (a + d) / 2, F = (a - d) / 2, G = (c + b) / 2, H = (c - b) / 2
  const s1 = Math.hypot(E, H) + Math.hypot(F, G)
  const s2 = Math.abs(Math.hypot(E, H) - Math.hypot(F, G))
  return { aspect: s2 > 1e-12 ? s1 / s2 : Infinity, density: Math.sqrt(s1 * s2) }
}

/* ----------------------------------------------------------- full result */

export interface UvResult {
  state: UvState
  unwrapped: UnwrapResult
  packed: PackResult
  /** World-space positions: local times the object scale (1, 1, z). */
  world: Float64Array
  metrics: UvMetrics
  /** Gap between neighboring islands, texels (twice the per-island padding). */
  gutterPx: number
  /** Padding every island owns on each side, texels. */
  paddingPx: number
  /** Deepest mip level at which every island keeps at least one texel of its own padding; -1 when none. */
  safeMip: number
  safeMipSize: number
  /** GPU vertices added by UV seams (each split vertex is duplicated in the vertex buffer). */
  splitVerts: number
  /** Multiplies packed UV lengths into world-relative units so the mesh-average texel density is 1. */
  densityNorm: number
  /** Non-uniform object scale that the unwrapper never saw. */
  scaleTrap: boolean
}

export function safeMipLevel(margin: number, size: number): number {
  const pad = margin * size
  if (!(pad >= 1)) return -1
  return Math.min(Math.floor(Math.log2(pad) + 1e-9), Math.round(Math.log2(size)))
}

export function computeUv(input: UvState): UvResult {
  const state = normalizeUvState(input)
  const unwrapped = unwrap(state)
  const packed = packIslands(unwrapped, state.margin)
  const world = state.zScale === 1 ? unwrapped.mesh.pos : scaledPositions(unwrapped.mesh.pos, state.zScale)
  const metrics = uvMetrics(unwrapped, packed.uv, world)
  let a3 = 0
  for (const p of unwrapped.mesh.polys) a3 += polyArea3(world, p)
  const safeMip = safeMipLevel(state.margin, state.texSize)
  return {
    state,
    unwrapped,
    packed,
    world,
    metrics,
    gutterPx: 2 * state.margin * state.texSize,
    paddingPx: state.margin * state.texSize,
    safeMip,
    safeMipSize: safeMip < 0 ? state.texSize : state.texSize / 2 ** safeMip,
    splitVerts: metrics.uvVerts - metrics.meshVerts,
    densityNorm: packed.efficiency > 0 ? Math.sqrt(a3 / packed.efficiency) : 1,
    scaleTrap: !state.applyScale && state.zScale !== 1,
  }
}

/* -------------------------------------------------------------- formatting */

export function fmtNum(x: number, d = 2): string {
  if (!Number.isFinite(x)) return '0'
  const s = x.toFixed(d)
  return s === `-${(0).toFixed(d)}` ? (0).toFixed(d) : s
}
export const fmtPct = (x: number, d = 1) => `${fmtNum(x * 100, d)}%`
export const fmtDeg = (rad: number) => `${fmtNum((rad * 180) / Math.PI, 0)}°`
export const fmtTex = (n: UvTexSize) => (n >= 1024 ? `${n / 1024}K` : String(n))

export const SOLVER_LABEL: Record<UvSolver, string> = { abf: 'Angle Based', lscm: 'Conformal', slim: 'Minimum Stretch' }
export const SOLVER_SHORT: Record<UvSolver, string> = { abf: 'ABF', lscm: 'LSCM', slim: 'SLIM' }
export const SEAM_LABEL: Record<UvSeamMode, string> = { clean: 'Clean seams', few: 'Too few seams', split: 'Hard edges split' }
export const MESH_LABEL: Record<UvMeshId, string> = { cube: 'cube', cylinder: 'cylinder', cup: 'tapered cup', dome: 'hemisphere dome' }

/** What each seam mode cuts, per mesh. */
export const SEAM_NOTE: Record<UvMeshId, Record<UvSeamMode, string>> = {
  cube: { clean: 'T-net: 7 cube edges, one island', few: 'Belt around the middle only: two cups', split: 'All 12 hard edges: 6 islands' },
  cylinder: { clean: 'Both cap rims plus one side seam', few: 'Side seam only: caps stay attached', split: 'Every faceted edge: 16 strips and 2 caps' },
  cup: { clean: 'Bottom rim plus one side seam', few: 'No seams: one disk', split: 'Every faceted edge: 16 strips and the bottom' },
  dome: { clean: 'Four relief cuts from the rim', few: 'No seams: one disk', split: 'Every faceted edge: 96 islands' },
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function uvSummary(r: UvResult): string {
  const s = r.state
  const m = r.metrics
  const trap = r.scaleTrap ? ` The object scale 1, 1, ${fmtNum(s.zScale, 2)} is not applied, so the unwrap saw the unscaled mesh.` : ''
  return `${SOLVER_LABEL[s.solver]} unwrap of the ${MESH_LABEL[s.mesh]} with ${SEAM_LABEL[s.seams].toLowerCase()}: ${plural(m.islands, 'island')}, ${plural(m.seams, 'seam edge')}, angle stretch mean ${fmtNum(m.angleMean, 3)} and max ${fmtNum(m.angleMax, 3)}, area stretch mean ${fmtNum(m.areaMean, 3)} and max ${fmtNum(m.areaMax, 3)}, ${m.uvVerts} GPU vertices for ${m.meshVerts} mesh vertices, packing ${fmtPct(r.packed.efficiency)}.${trap}`
}

/* --------------------------------------------------------------- bpy script */

function pyNum(x: number): string {
  const s = String(Math.round(x * 1e6) / 1e6)
  return s.includes('.') || s.includes('e') ? s : `${s}.0`
}

function meshPython(id: UvMeshId): string[] {
  if (id === 'cube') {
    return [
      'def build_mesh():',
      '    """Cube of half-size 1, 2 x 2 quads per side, vertices in z, y, x order."""',
      '    idx, verts = {}, []',
      '    for z in (-1, 0, 1):',
      '        for y in (-1, 0, 1):',
      '            for x in (-1, 0, 1):',
      '                if (x, y, z) != (0, 0, 0):',
      '                    idx[(x, y, z)] = len(verts)',
      '                    verts.append((float(x), float(y), float(z)))',
      '    sides = [((0, 0, -1), (1, 0, 0), (0, -1, 0)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)),',
      '             ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((1, 0, 0), (0, 1, 0), (0, 0, 1)),',
      '             ((0, 1, 0), (-1, 0, 0), (0, 0, 1)), ((-1, 0, 0), (0, -1, 0), (0, 0, 1))]',
      '    faces = []',
      '    for n, a, b in sides:',
      '        def at(i, j):',
      '            return idx[tuple(n[k] + (i - 1) * a[k] + (j - 1) * b[k] for k in range(3))]',
      '        for j in range(2):',
      '            for i in range(2):',
      '                faces.append((at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)))',
      '    return verts, faces',
    ]
  }
  if (id === 'dome') {
    const d = MESH_SPEC.dome
    return [
      `SEGMENTS, RINGS, STEP_DEG = ${d.segments}, ${d.rings}, ${pyNum(d.stepDeg)}`,
      '',
      '',
      'def build_mesh():',
      '    """Hemisphere of radius 1: latitude rings from the rim toward the pole, then the pole."""',
      '    verts, faces = [], []',
      '    for k in range(RINGS):',
      '        th = math.radians(90.0 - STEP_DEG * k)',
      '        for i in range(SEGMENTS):',
      '            a = 2 * math.pi * i / SEGMENTS',
      '            verts.append((math.sin(th) * math.cos(a), math.sin(th) * math.sin(a), math.cos(th)))',
      '    pole = len(verts)',
      '    verts.append((0.0, 0.0, 1.0))',
      '    S = SEGMENTS',
      '    for k in range(RINGS - 1):',
      '        for i in range(S):',
      '            j = (i + 1) % S',
      '            faces.append((k * S + i, k * S + j, (k + 1) * S + j, (k + 1) * S + i))',
      '    for i in range(S):',
      '        faces.append(((RINGS - 1) * S + i, (RINGS - 1) * S + (i + 1) % S, pole))',
      '    return verts, faces',
    ]
  }
  const c = id === 'cylinder' ? { ...MESH_SPEC.cylinder, r0: MESH_SPEC.cylinder.radius, r1: MESH_SPEC.cylinder.radius, top: true } : { ...MESH_SPEC.cup, top: false }
  return [
    `SEGMENTS, RINGS = ${c.segments}, ${c.rings}`,
    `R0, R1, Z0, Z1 = ${pyNum(c.r0)}, ${pyNum(c.r1)}, ${pyNum(c.z0)}, ${pyNum(c.z1)}`,
    `TOP_CAP = ${c.top ? 'True' : 'False'}`,
    '',
    '',
    'def build_mesh():',
    `    """${id === 'cylinder' ? 'Capped cylinder' : 'Open tapered cup'}: rings bottom to top, triangle-fan caps."""`,
    '    verts, faces = [], []',
    '    for k in range(RINGS + 1):',
    '        r = R0 + (R1 - R0) * k / RINGS',
    '        z = Z0 + (Z1 - Z0) * k / RINGS',
    '        for i in range(SEGMENTS):',
    '            a = 2 * math.pi * i / SEGMENTS',
    '            verts.append((r * math.cos(a), r * math.sin(a), z))',
    '    bottom = len(verts)',
    '    verts.append((0.0, 0.0, Z0))',
    '    top = len(verts)',
    '    if TOP_CAP:',
    '        verts.append((0.0, 0.0, Z1))',
    '    S = SEGMENTS',
    '    for k in range(RINGS):',
    '        for i in range(S):',
    '            j = (i + 1) % S',
    '            faces.append((k * S + i, k * S + j, (k + 1) * S + j, (k + 1) * S + i))',
    '    for i in range(S):',
    '        faces.append((bottom, (i + 1) % S, i))',
    '    if TOP_CAP:',
    '        for i in range(S):',
    '            faces.append((top, RINGS * S + i, RINGS * S + (i + 1) % S))',
    '    return verts, faces',
  ]
}

function seamPython(pairs: readonly (readonly [number, number])[]): string[] {
  if (pairs.length === 0) return ['SEAM_EDGES = []']
  const out = ['SEAM_EDGES = [']
  for (let i = 0; i < pairs.length; i += 8) out.push(`    ${pairs.slice(i, i + 8).map(([a, b]) => `(${a}, ${b})`).join(', ')},`)
  out.push(']')
  return out
}

export const uvObjectName = (s: Pick<UvState, 'mesh'>) => `UV_Lab_${s.mesh}`

/**
 * A runnable Blender 5.3.1 script: builds the mesh, sets the object scale, marks the seams, applies
 * the scale when asked, unwraps with the chosen method, and packs with a Fraction margin.
 */
export function buildUvBpyScript(input: unknown): string {
  const r = computeUv(normalizeUvState(input))
  const s = r.state
  const m = r.metrics
  const method = SOLVER_METHOD[s.solver]
  const split = s.seams === 'split'
  const lines = [
    `"""BlenderAPI UV unwrapping lab: ${MESH_LABEL[s.mesh]}, ${SEAM_LABEL[s.seams].toLowerCase()}, ${SOLVER_LABEL[s.solver]} (${SOLVER_SHORT[s.solver]}).`,
    `Lab prediction: angle stretch mean ${fmtNum(m.angleMean, 3)} max ${fmtNum(m.angleMax, 3)}, area stretch mean ${fmtNum(m.areaMean, 3)} max ${fmtNum(m.areaMax, 3)},`,
    `${plural(m.islands, 'island')}, ${m.uvVerts} UV vertices for ${m.meshVerts} mesh vertices. Run with RUN_CHECK = True to measure.`,
    '"""',
    'import math',
    '',
    'import bpy',
    '',
    `MESH = "${s.mesh}"`,
    `Z_SCALE = ${pyNum(s.zScale)}  # object scale (1, 1, Z_SCALE)`,
    `APPLY_SCALE = ${s.applyScale ? 'True' : 'False'}  # Ctrl+A > Scale first; unwrap reads unscaled local coordinates`,
    `METHOD = "${method}"  # ANGLE_BASED (ABF), CONFORMAL (LSCM), MINIMUM_STRETCH (SLIM)`,
    `ITERATIONS = ${s.slimIterations}  # SLIM iterations, used by MINIMUM_STRETCH only`,
    `MARGIN = ${pyNum(s.margin)}  # Fraction margin: each island is padded by MARGIN, islands sit 2 * MARGIN apart`,
    `TEXTURE_SIZE = ${s.texSize}  # gutter ${fmtNum(r.gutterPx, 1)} px between islands`,
    `SPLIT_HARD_EDGES = ${split ? 'True' : 'False'}  # True: seam every edge whose faces differ in normal`,
    ...(split ? ['SEAM_EDGES = []'] : seamPython(r.unwrapped.seams)),
    'RUN_CHECK = False  # True: print stretch, islands, UV vertices, and packing as the UV Editor measures them',
    '',
    ...meshPython(s.mesh),
    '',
    '',
    'def hard_edges(me):',
    '    import bmesh',
    '    bm = bmesh.new()',
    '    bm.from_mesh(me)',
    '    bm.normal_update()',
    '    limit = math.radians(1.0)',
    '    out = {tuple(sorted(v.index for v in e.verts)) for e in bm.edges',
    '           if len(e.link_faces) == 2 and e.link_faces[0].normal.angle(e.link_faces[1].normal, 0.0) > limit}',
    '    bm.free()',
    '    return out',
    '',
    '',
    'def report(obj):',
    '    """Blender UV Editor stretch formulas on world-space geometry, area-weighted means."""',
    '    me = obj.data',
    '    uv = me.uv_layers.active.data',
    '    mw = obj.matrix_world',
    '    rows, tot3, tot2 = [], 0.0, 0.0',
    '    for p in me.polygons:',
    '        loops = list(p.loop_indices)',
    '        n = len(loops)',
    '        P = [mw @ me.vertices[me.loops[i].vertex_index].co for i in loops]',
    '        U = [uv[i].uv.copy() for i in loops]',
    '        a3 = sum((P[i] - P[0]).cross(P[i + 1] - P[0]).length for i in range(1, n - 1)) / 2',
    '        a2 = abs(sum(U[i].x * U[(i + 1) % n].y - U[(i + 1) % n].x * U[i].y for i in range(n))) / 2',
    '        corners = []',
    '        for i in range(n):',
    '            t3 = (P[i - 1] - P[i]).angle(P[(i + 1) % n] - P[i], 0.0)',
    '            t2 = (U[i - 1] - U[i]).angle(U[(i + 1) % n] - U[i], 0.0)',
    '            corners.append(1 - (1 - abs(t2 - t3) / math.pi) ** 2)',
    '        rows.append((a3, a2, corners))',
    '        tot3 += a3',
    '        tot2 += a2',
    '    ang = sum(a3 * sum(c) / len(c) for a3, a2, c in rows) / tot3',
    '    ang_max = max(max(c) for a3, a2, c in rows)',
    '    area = []',
    '    for a3, a2, c in rows:',
    '        r = (a2 / a3) * (tot3 / tot2) if a2 > 0 and a3 > 0 else 0.0',
    '        area.append((a3, 1 - (min(r, 1 / r) if r > 0 else 0.0)))',
    '    area_mean = sum(a3 * s for a3, s in area) / tot3',
    '    uv_verts = {(me.loops[i].vertex_index, round(uv[i].uv.x, 5), round(uv[i].uv.y, 5)) for i in range(len(me.loops))}',
    '    print(f"angle stretch mean {ang:.3f} max {ang_max:.3f}, area stretch mean {area_mean:.3f} max {max(s for a, s in area):.3f}")',
    '    print(f"{len(uv_verts)} UV vertices for {len(me.vertices)} mesh vertices, packed {100 * tot2:.1f}% of the tile")',
    '',
    '',
    'if bpy.context.object and bpy.context.object.mode != "OBJECT":',
    '    bpy.ops.object.mode_set(mode="OBJECT")',
    'verts, faces = build_mesh()',
    `me = bpy.data.meshes.new("${uvObjectName(s)}")`,
    'me.from_pydata(verts, [], faces)',
    'me.update()',
    `obj = bpy.data.objects.new("${uvObjectName(s)}", me)`,
    'bpy.context.scene.collection.objects.link(obj)',
    'obj.scale = (1.0, 1.0, Z_SCALE)',
    'for o in bpy.context.view_layer.objects:',
    '    o.select_set(False)',
    'bpy.context.view_layer.objects.active = obj',
    'obj.select_set(True)',
    '',
    'seams = hard_edges(me) if SPLIT_HARD_EDGES else {tuple(sorted(e)) for e in SEAM_EDGES}',
    'for e in me.edges:',
    '    e.use_seam = tuple(sorted(e.vertices)) in seams',
    '',
    'if APPLY_SCALE:',
    '    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)',
    '',
    'bpy.ops.object.mode_set(mode="EDIT")',
    'bpy.ops.mesh.select_all(action="SELECT")',
    'bpy.ops.uv.unwrap(method=METHOD, fill_holes=False, correct_aspect=True, margin_method="FRACTION", margin=MARGIN, iterations=ITERATIONS)',
    'bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=MARGIN)',
    'bpy.ops.object.mode_set(mode="OBJECT")',
    '',
    'if RUN_CHECK:',
    '    report(obj)',
    '',
  ]
  return lines.join('\n')
}
