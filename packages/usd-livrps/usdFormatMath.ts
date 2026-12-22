/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/usd-file-format#lab
 */
/**
 * Number formatting the way OpenUSD writes .usda, the .usdz ZIP layout rule, and the root transform
 * Blender's USD exporter writes for convert_orientation and convert_scene_units. Pure: no DOM, no clock.
 */

export const USD_SEED = 4339

export type Vec3 = readonly [number, number, number]

/** Shortest decimal that reads back as the same float32, as OpenUSD prints float, float3 and color3f. */
export function usdFloat(x: number): string {
  const f = Math.fround(x)
  if (Object.is(f, -0)) return '-0'
  if (Number.isInteger(f)) return String(f)
  for (let p = 1; p <= 9; p++) {
    const s = Number(f.toPrecision(p))
    if (Math.fround(s) === f) return String(s)
  }
  return String(f)
}

/** Shortest decimal that reads back as the same float64, as OpenUSD prints double and double3. */
export const usdDouble = (x: number) => (Object.is(x, -0) ? '-0' : String(x))

export const usdTuple = (v: readonly number[], fmt: (x: number) => string = usdFloat) => `(${v.map(fmt).join(', ')})`

export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US')
export const fmtNum = (x: number, d = 2) => x.toFixed(d)

/** Decimal units (1 KB = 1,000 B), as file browsers show them. */
export function fmtBytes(n: number): string {
  if (n < 1000) return `${fmtInt(n)} B`
  if (n < 1e6) return `${(n / 1e3).toFixed(n < 1e4 ? 2 : 1)} KB`
  return `${(n / 1e6).toFixed(2)} MB`
}

/* ------------------------------------------------------------------ .usdz */

export interface ZipEntry {
  readonly name: string
  readonly size: number
}

export interface ZipRecord extends ZipEntry {
  /** Offset of the local file header. */
  readonly header: number
  /** Length of the padding extra field (0 when the data already lands on 64). */
  readonly extra: number
  /** Offset of the first data byte. */
  readonly data: number
}

export interface ZipLayout {
  readonly records: readonly ZipRecord[]
  readonly central: number
  readonly centralSize: number
  readonly total: number
}

const ALIGN = 64
const EXTRA_HEADER = 4

/**
 * OpenUSD's usdz writer (Sdf ZipFileWriter): files are stored uncompressed and each file's data starts on a
 * 64-byte boundary. The gap is filled with an extra field (id 0x1986) whose 4-byte header must fit, so a
 * gap smaller than 4 bytes grows by a whole 64. The central directory repeats each extra field.
 */
export function usdzExtraSize(offsetAfterName: number): number {
  const need = (ALIGN - (offsetAfterName % ALIGN)) % ALIGN
  if (need === 0) return 0
  return need < EXTRA_HEADER ? need + ALIGN : need
}

export function usdzLayout(entries: readonly ZipEntry[]): ZipLayout {
  let at = 0
  const records: ZipRecord[] = []
  for (const e of entries) {
    const nameLen = new TextEncoder().encode(e.name).length
    const extra = usdzExtraSize(at + 30 + nameLen)
    const data = at + 30 + nameLen + extra
    records.push({ ...e, header: at, extra, data })
    at = data + e.size
  }
  const central = at
  const centralSize = records.reduce((n, r) => n + 46 + new TextEncoder().encode(r.name).length + r.extra, 0)
  return { records, central, centralSize, total: central + centralSize + 22 }
}

/* --------------------------------------------------------- axes and units */

export type Units = 'm' | 'cm'
export const METERS_PER_UNIT: Record<Units, number> = { m: 1, cm: 0.01 }

/** Root xformOps Blender 5.3.1 writes on /root: rotateXYZ (-90, -0, 0) for Y up, scale 100 for centimeters. */
export function rootOps(yUp: boolean, units: Units): { rotateX: number; scale: number } {
  return { rotateX: yUp ? -90 : 0, scale: 1 / METERS_PER_UNIT[units] }
}

/** Blender world point to USD stage coordinates through the root xform: rotate X by -90 maps (x, y, z) to (x, z, -y). */
export function toStage(p: Vec3, yUp: boolean, units: Units): Vec3 {
  const s = rootOps(yUp, units).scale
  const [x, y, z] = p
  return yUp ? [x * s, z * s, -y * s] : [x * s, y * s, z * s]
}

/** World-space bounds of a point set. */
export function bounds(points: readonly Vec3[]): { lo: Vec3; hi: Vec3 } {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const p of points)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p[i])
      hi[i] = Math.max(hi[i], p[i])
    }
  return { lo: lo as unknown as Vec3, hi: hi as unknown as Vec3 }
}

/** Round to 4 decimals and clear negative zero, for comparing against Blender's printed bounds. */
export const r4 = (x: number) => {
  const v = Math.round(x * 1e4) / 1e4
  return v === 0 ? 0 : v
}
