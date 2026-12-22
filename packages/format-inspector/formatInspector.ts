/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
import { hexPreview, isMostlyText, latin1, startsWithAscii, type InspectResult, type ParsedBody, type ParseInput, type SniffedKind } from './formatInspectorCore.ts'
import { parseObj, parseStl } from './formatInspectorMesh.ts'
import { parsePly } from './formatInspectorPly.ts'
import { parseAlembic, parseFbx, parseGlb, parseGltfJson, parseUsd } from './formatInspectorScene.ts'

export { formatBounds, formatBytes, formatSize } from './formatInspectorCore.ts'
export type { AnatomyRow, BlenderVerdict, InspectNote, InspectResult, InspectStat, NoteLevel } from './formatInspectorCore.ts'

/** Files larger than this are inspected from their first bytes only; header counts still come from the header. */
export const FULL_SCAN_LIMIT = 256 * 1024 * 1024
const PREFIX_SCAN_BYTES = 64 * 1024 * 1024

export const INSPECTOR_ACCEPT = '.ply,.obj,.stl,.gltf,.glb,.fbx,.usd,.usda,.usdc,.usdz,.abc'

const extOf = (name: string) => name.toLowerCase().split('.').pop() ?? ''

/** Identify the container from magic bytes first and fall back to the extension only for plain-text formats. */
export function sniffKind(bytes: Uint8Array, fileSize: number, fileName: string): SniffedKind {
  const ext = extOf(fileName)
  if (startsWithAscii(bytes, 'ply') && (bytes[3] === 10 || bytes[3] === 13)) return 'ply'
  if (startsWithAscii(bytes, 'glTF')) return 'glb'
  if (startsWithAscii(bytes, 'Kaydara FBX Binary') || startsWithAscii(bytes, '; FBX')) return 'fbx'
  if (startsWithAscii(bytes, 'PXR-USDC')) return 'usdc'
  if (startsWithAscii(bytes, '#usda')) return 'usda'
  if (startsWithAscii(bytes, 'PK\x03\x04') && (ext === 'usdz' || /\.usd[ac]?$/i.test(latin1(bytes, 30, 30 + (bytes[26] | (bytes[27] << 8)))))) return 'usdz'
  if (startsWithAscii(bytes, 'Ogawa') || startsWithAscii(bytes, '\x89HDF\r\n\x1a\n')) return 'abc'
  if (fileSize >= 84 && bytes.length >= 84) {
    const tris = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true)
    if (84 + 50 * tris === fileSize) return 'stl'
  }
  if (startsWithAscii(bytes, 'solid') && /facet|endsolid/.test(latin1(bytes, 0, 2048))) return 'stl'
  if (ext === 'stl' && fileSize >= 84) return 'stl'
  if (isMostlyText(bytes)) {
    const head = latin1(bytes, 0, 65536)
    if (/^﻿?\s*\{/.test(head) && head.includes('"asset"')) return 'gltf'
    if (ext === 'obj' || /^(v|vn|vt|f|o|g|mtllib|usemtl)\s/m.test(head)) return 'obj'
  }
  return 'unknown'
}

function parseUnknown(input: ParseInput): ParsedBody {
  const ext = extOf(input.fileName)
  return {
    kind: 'unknown',
    label: `Unrecognized${ext ? ` .${ext}` : ''} file`,
    matrixId: null,
    stats: [{ label: 'First bytes', value: latin1(input.bytes, 0, 24).replace(/[^\x20-\x7e]/g, '.') }],
    anatomy: [],
    bounds: null,
    blender: { verdict: 'fails', operator: 'n/a', summary: 'No PLY, OBJ, STL, glTF, GLB, FBX, USD, or Alembic signature found.' },
    notes: [{ level: 'error', text: 'Magic bytes match none of the 7 formats this page covers. Check the extension and whether the file is compressed (zip, gz).' }],
  }
}

/** Pure entry point: inspect a (possibly truncated) byte prefix of a file. */
export function inspectBytes(bytes: Uint8Array, fileSize: number, fileName: string): InspectResult {
  const input: ParseInput = { bytes, fileSize, fileName }
  const kind = sniffKind(bytes, fileSize, fileName)
  const body =
    kind === 'ply'
      ? parsePly(input)
      : kind === 'stl'
        ? parseStl(input)
        : kind === 'obj'
          ? parseObj(input)
          : kind === 'glb'
            ? parseGlb(input)
            : kind === 'gltf'
              ? parseGltfJson(input)
              : kind === 'fbx'
                ? parseFbx(input)
                : kind === 'usda' || kind === 'usdc' || kind === 'usdz'
                  ? parseUsd(input)
                  : kind === 'abc'
                    ? parseAlembic(input)
                    : parseUnknown(input)
  return { ...body, fileName, fileSize, bytesScanned: bytes.length, magicHex: hexPreview(bytes) }
}

export interface InspectTiming {
  readonly readMs: number
  readonly parseMs: number
}

/** Reads a local File (never uploaded) and inspects it. Large files are read as a prefix. */
export async function inspectFile(file: File): Promise<{ result: InspectResult; timing: InspectTiming }> {
  const t0 = performance.now()
  const slice = file.size > FULL_SCAN_LIMIT ? file.slice(0, PREFIX_SCAN_BYTES) : file
  const bytes = new Uint8Array(await slice.arrayBuffer())
  const t1 = performance.now()
  const result = inspectBytes(bytes, file.size, file.name)
  const t2 = performance.now()
  return { result, timing: { readMs: t1 - t0, parseMs: t2 - t1 } }
}
