/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
export type FormatId = 'ply' | 'obj' | 'fbx' | 'gltf' | 'usd' | 'alembic' | 'stl'

/** Shared result model for the in-browser 3D file header inspector. Every parser is pure: bytes in, result out. */

export type SniffedKind = 'ply' | 'stl' | 'obj' | 'gltf' | 'glb' | 'fbx' | 'usda' | 'usdc' | 'usdz' | 'abc' | 'unknown'
export type NoteLevel = 'ok' | 'info' | 'warn' | 'error'
export type BlenderVerdict = 'imports' | 'caveats' | 'fails'

export interface InspectNote {
  readonly level: NoteLevel
  readonly text: string
}

export interface InspectStat {
  readonly label: string
  readonly value: string
}

/** One row of the byte/line anatomy view: where it sits, the raw text, and what it means. */
export interface AnatomyRow {
  readonly at: string
  readonly code: string
  readonly note: string
}

export interface Bounds {
  readonly min: readonly [number, number, number]
  readonly max: readonly [number, number, number]
  readonly space: string
}

export interface InspectResult {
  readonly kind: SniffedKind
  readonly label: string
  readonly matrixId: FormatId | null
  readonly fileName: string
  readonly fileSize: number
  readonly bytesScanned: number
  readonly magicHex: string
  readonly stats: readonly InspectStat[]
  readonly anatomy: readonly AnatomyRow[]
  readonly bounds: Bounds | null
  readonly blender: { readonly verdict: BlenderVerdict; readonly operator: string; readonly summary: string }
  readonly notes: readonly InspectNote[]
}

/** What a format parser fills in; the dispatcher adds the file identity fields. */
export type ParsedBody = Omit<InspectResult, 'fileName' | 'fileSize' | 'bytesScanned' | 'magicHex'>

export interface ParseInput {
  readonly bytes: Uint8Array
  readonly fileSize: number
  readonly fileName: string
}

const LATIN1 = new TextDecoder('latin1')
const UTF8 = new TextDecoder('utf-8')

export function latin1(bytes: Uint8Array, start = 0, end = bytes.length): string {
  return LATIN1.decode(bytes.subarray(start, Math.min(end, bytes.length)))
}

export function utf8(bytes: Uint8Array, start = 0, end = bytes.length): string {
  return UTF8.decode(bytes.subarray(start, Math.min(end, bytes.length)))
}

export function startsWithAscii(bytes: Uint8Array, text: string, offset = 0): boolean {
  if (bytes.length < offset + text.length) return false
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false
  }
  return true
}

export function hexPreview(bytes: Uint8Array, count = 16): string {
  return Array.from(bytes.subarray(0, count), (b) => b.toString(16).padStart(2, '0')).join(' ')
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function formatCount(n: number): string {
  return n.toLocaleString('en-US')
}

function trimNumber(v: number): string {
  if (!Number.isFinite(v)) return String(v)
  const abs = Math.abs(v)
  if (abs !== 0 && (abs >= 1e6 || abs < 1e-3)) return v.toExponential(3)
  return Number(v.toFixed(4)).toString()
}

export function formatBounds(b: Bounds): string {
  return `[${b.min.map(trimNumber).join(', ')}] to [${b.max.map(trimNumber).join(', ')}]`
}

export function boundsSize(b: Bounds): [number, number, number] {
  return [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]]
}

export function formatSize(b: Bounds): string {
  return boundsSize(b).map(trimNumber).join(' x ')
}

/** Incremental axis-aligned bounds accumulator. */
export class BoundsBuilder {
  private minX = Infinity
  private minY = Infinity
  private minZ = Infinity
  private maxX = -Infinity
  private maxY = -Infinity
  private maxZ = -Infinity
  nonFinite = 0
  count = 0

  add(x: number, y: number, z: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      this.nonFinite++
      return
    }
    this.count++
    if (x < this.minX) this.minX = x
    if (y < this.minY) this.minY = y
    if (z < this.minZ) this.minZ = z
    if (x > this.maxX) this.maxX = x
    if (y > this.maxY) this.maxY = y
    if (z > this.maxZ) this.maxZ = z
  }

  build(space: string): Bounds | null {
    if (this.count === 0) return null
    return { min: [this.minX, this.minY, this.minZ], max: [this.maxX, this.maxY, this.maxZ], space }
  }
}

/** Verdict follows the worst note: any error means the import is not expected to succeed. */
export function verdictFromNotes(notes: readonly InspectNote[]): BlenderVerdict {
  if (notes.some((n) => n.level === 'error')) return 'fails'
  if (notes.some((n) => n.level === 'warn')) return 'caveats'
  return 'imports'
}

export function verdictSummary(verdict: BlenderVerdict, okText: string): string {
  if (verdict === 'fails') return 'Not expected to import cleanly: fix the errors below first.'
  if (verdict === 'caveats') return `${okText} Read the warnings before you rely on it.`
  return okText
}

export function isMostlyText(bytes: Uint8Array, sample = 4096): boolean {
  const n = Math.min(bytes.length, sample)
  if (n === 0) return false
  let printable = 0
  for (let i = 0; i < n; i++) {
    const b = bytes[i]
    if (b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127) || b >= 160) printable++
  }
  return printable / n > 0.97
}
