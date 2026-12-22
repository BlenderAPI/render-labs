/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
import {
  BoundsBuilder,
  formatBytes,
  formatCount,
  latin1,
  startsWithAscii,
  utf8,
  verdictFromNotes,
  verdictSummary,
  type AnatomyRow,
  type InspectNote,
  type InspectStat,
  type ParsedBody,
  type ParseInput,
} from './formatInspectorCore.ts'

/** glTF 2.0 / GLB, FBX, OpenUSD (usda, usdc, usdz), and Alembic header readers. */

/**
 * Extensions Blender 5.0.1's glTF importer manages (io_scene_gltf2/io/imp/gltf2_io_gltf.py,
 * `extensions_managed`). A file that lists anything else in extensionsRequired fails with
 * "Extension ... is not available on this addon version".
 */
export const BLENDER_GLTF_IMPORT_EXTENSIONS: readonly string[] = [
  'KHR_materials_pbrSpecularGlossiness',
  'KHR_lights_punctual',
  'KHR_materials_unlit',
  'KHR_texture_transform',
  'KHR_materials_clearcoat',
  'KHR_mesh_quantization',
  'EXT_mesh_gpu_instancing',
  'KHR_draco_mesh_compression',
  'KHR_materials_variants',
  'KHR_materials_emissive_strength',
  'KHR_materials_transmission',
  'KHR_materials_specular',
  'KHR_materials_sheen',
  'KHR_materials_ior',
  'KHR_animation_pointer',
  'KHR_materials_volume',
  'EXT_texture_webp',
  'KHR_materials_anisotropy',
]

interface GltfAccessor {
  count?: number
  min?: number[]
  max?: number[]
}
interface GltfPrimitive {
  attributes?: Record<string, number>
  indices?: number
  mode?: number
  targets?: unknown[]
  extensions?: Record<string, unknown>
}
interface GltfDoc {
  asset?: { version?: string; generator?: string; minVersion?: string }
  scenes?: unknown[]
  nodes?: unknown[]
  meshes?: { primitives?: GltfPrimitive[] }[]
  accessors?: GltfAccessor[]
  materials?: unknown[]
  textures?: unknown[]
  images?: { uri?: string; bufferView?: number }[]
  buffers?: { uri?: string; byteLength?: number }[]
  skins?: { joints?: unknown[] }[]
  animations?: { channels?: unknown[] }[]
  cameras?: unknown[]
  extensionsUsed?: string[]
  extensionsRequired?: string[]
}

function asArr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : []
}

function analyzeGltf(doc: GltfDoc, notes: InspectNote[], stats: InspectStat[], isGlb: boolean): BoundsBuilder {
  const bb = new BoundsBuilder()
  const version = typeof doc.asset?.version === 'string' ? doc.asset.version : undefined
  stats.push({ label: 'glTF version', value: version ?? 'missing' })
  if (typeof doc.asset?.generator === 'string' && doc.asset.generator) stats.push({ label: 'Generator', value: doc.asset.generator })
  if (version !== '2.0') notes.push({ level: 'error', text: `Blender's importer requires asset.version "2.0" (this file says ${version ? `"${version}"` : 'nothing'}).` })

  const accessors = asArr<NonNullable<GltfDoc['accessors']>[number]>(doc.accessors)
  const meshes = asArr<NonNullable<GltfDoc['meshes']>[number]>(doc.meshes)
  const scenes = asArr<unknown>(doc.scenes)
  const nodes = asArr<unknown>(doc.nodes)
  const materials = asArr<unknown>(doc.materials)
  const textures = asArr<unknown>(doc.textures)
  const cameras = asArr<unknown>(doc.cameras)
  const seenPos = new Set<number>()
  let vertices = 0
  let triangles = 0
  let pointPrims = 0
  let primitives = 0
  let targets = 0
  let draco = 0
  for (const mesh of meshes) {
    if (!mesh || typeof mesh !== 'object') continue
    for (const prim of asArr<NonNullable<NonNullable<GltfDoc['meshes']>[number]['primitives']>[number]>(mesh.primitives)) {
      if (!prim || typeof prim !== 'object') continue
      primitives++
      const posIdx = prim.attributes && typeof prim.attributes === 'object' ? prim.attributes.POSITION : undefined
      const pos = typeof posIdx === 'number' && Number.isInteger(posIdx) && posIdx >= 0 ? accessors[posIdx] : undefined
      if (typeof posIdx === 'number' && pos && typeof pos === 'object' && !seenPos.has(posIdx)) {
        seenPos.add(posIdx)
        vertices += typeof pos.count === 'number' ? pos.count : 0
        if (Array.isArray(pos.min) && Array.isArray(pos.max) && pos.min.length >= 3 && pos.max.length >= 3) {
          bb.add(pos.min[0], pos.min[1], pos.min[2])
          bb.add(pos.max[0], pos.max[1], pos.max[2])
        }
      }
      const mode = typeof prim.mode === 'number' ? prim.mode : 4
      const idxAcc = typeof prim.indices === 'number' && Number.isInteger(prim.indices) && prim.indices >= 0 ? accessors[prim.indices] : undefined
      const idxCount = prim.indices !== undefined ? (idxAcc && typeof idxAcc === 'object' && typeof idxAcc.count === 'number' ? idxAcc.count : 0) : (pos && typeof pos === 'object' && typeof pos.count === 'number' ? pos.count : 0)
      if (mode === 4) triangles += Math.floor(idxCount / 3)
      else if (mode === 5 || mode === 6) triangles += Math.max(0, idxCount - 2)
      else if (mode === 0) pointPrims++
      targets += Array.isArray(prim.targets) ? prim.targets.length : 0
      if (prim.extensions && typeof prim.extensions === 'object' && prim.extensions.KHR_draco_mesh_compression) draco++
    }
  }
  const images = asArr<NonNullable<GltfDoc['images']>[number]>(doc.images).filter((im): im is NonNullable<GltfDoc['images']>[number] => Boolean(im && typeof im === 'object'))
  const buffers = asArr<NonNullable<GltfDoc['buffers']>[number]>(doc.buffers).filter((b): b is NonNullable<GltfDoc['buffers']>[number] => Boolean(b && typeof b === 'object'))
  const skins = asArr<NonNullable<GltfDoc['skins']>[number]>(doc.skins).filter((sk): sk is NonNullable<GltfDoc['skins']>[number] => Boolean(sk && typeof sk === 'object'))
  const animations = asArr<NonNullable<GltfDoc['animations']>[number]>(doc.animations).filter((a): a is NonNullable<GltfDoc['animations']>[number] => Boolean(a && typeof a === 'object'))
  const embedded = images.filter((im) => im.bufferView !== undefined || (typeof im.uri === 'string' && im.uri.startsWith('data:'))).length
  const externalImages = images.filter((im) => typeof im.uri === 'string' && im.uri.length > 0 && !im.uri.startsWith('data:')).map((im) => im.uri as string)
  const externalBuffers = buffers.filter((b) => typeof b.uri === 'string' && b.uri.length > 0 && !b.uri.startsWith('data:')).map((b) => b.uri as string)
  const joints = skins.reduce((s, sk) => s + (Array.isArray(sk.joints) ? sk.joints.length : 0), 0)
  const channels = animations.reduce((s, a) => s + (Array.isArray(a.channels) ? a.channels.length : 0), 0)

  const plural = (n: number, word: string) => `${formatCount(n)} ${word}${n === 1 ? '' : word.endsWith('sh') ? 'es' : 's'}`
  stats.push({ label: 'Scene graph', value: `${plural(scenes.length, 'scene')}, ${plural(nodes.length, 'node')}, ${plural(meshes.length, 'mesh')} (${plural(primitives, 'primitive')})` })
  stats.push({ label: 'Vertices', value: formatCount(vertices) })
  stats.push({ label: 'Triangles', value: `${formatCount(triangles)}${pointPrims ? `, plus ${pointPrims} point primitives` : ''}` })
  stats.push({ label: 'Materials / textures', value: `${formatCount(materials.length)} / ${formatCount(textures.length)} (${embedded} images embedded, ${externalImages.length} external)` })
  if (skins.length) stats.push({ label: 'Skins', value: `${skins.length} (${formatCount(joints)} joints)` })
  if (animations.length) stats.push({ label: 'Animations', value: `${animations.length} clips, ${formatCount(channels)} channels` })
  if (targets) stats.push({ label: 'Shape-key targets', value: formatCount(targets) })
  if (cameras.length) stats.push({ label: 'Cameras', value: formatCount(cameras.length) })
  const used = asArr<unknown>(doc.extensionsUsed).filter((e): e is string => typeof e === 'string')
  const required = asArr<unknown>(doc.extensionsRequired).filter((e): e is string => typeof e === 'string')
  if (used.length) stats.push({ label: 'Extensions used', value: used.join(', ') })
  if (required.length) stats.push({ label: 'Extensions required', value: required.join(', ') })

  for (const ext of required) {
    if (!used.includes(ext)) notes.push({ level: 'error', text: `${ext} is in extensionsRequired but not extensionsUsed, which the spec forbids and Blender rejects.` })
    else if (!BLENDER_GLTF_IMPORT_EXTENSIONS.includes(ext)) notes.push({ level: 'error', text: `Requires ${ext}, which Blender 5.0.1's glTF importer does not manage. Import stops with "Extension ${ext} is not available on this addon version".` })
  }
  const ignored = used.filter((e) => !required.includes(e) && !BLENDER_GLTF_IMPORT_EXTENSIONS.includes(e))
  if (ignored.length) notes.push({ level: 'warn', text: `Optional extensions Blender 5.0.1 ignores: ${ignored.join(', ')}. The file opens, but that data is dropped.` })
  if (draco) notes.push({ level: 'info', text: `${draco} primitives use Draco mesh compression. Blender decodes it; some engines need a decoder plugin.` })
  if (!isGlb && (externalBuffers.length || externalImages.length)) {
    const all = [...externalBuffers, ...externalImages]
    notes.push({ level: 'warn', text: `Needs ${all.length} companion files (${all.slice(0, 3).join(', ')}${all.length > 3 ? ', ...' : ''}). This inspector only sees the file you dropped; package them or export GLB.` })
  }
  if (isGlb && externalImages.length) notes.push({ level: 'warn', text: `${externalImages.length} images are still external URIs inside the GLB, so the "single file" breaks on another machine.` })
  if (vertices && !bb.count) notes.push({ level: 'warn', text: 'POSITION accessors lack min/max, which the spec requires.' })
  notes.push({ level: 'info', text: 'glTF is right-handed Y-up in meters. Blender converts to Z-up on import and back with export_yup=True.' })
  return bb
}

export function parseGlb({ bytes, fileSize }: ParseInput): ParsedBody {
  const notes: InspectNote[] = []
  const stats: InspectStat[] = []
  const anatomy: AnatomyRow[] = []
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const fail = (text: string): ParsedBody => {
    notes.push({ level: 'error', text })
    return { kind: 'glb', label: 'GLB (invalid)', matrixId: 'gltf', stats, anatomy, bounds: null, blender: { verdict: 'fails', operator: 'bpy.ops.import_scene.gltf', summary: verdictSummary('fails', '') }, notes }
  }
  if (bytes.length < 20) return fail('File is shorter than the 12-byte GLB header plus one chunk header.')
  const version = view.getUint32(4, true)
  const length = view.getUint32(8, true)
  anatomy.push({ at: 'bytes 0-3', code: 'glTF', note: 'Magic: ASCII "glTF" (0x46546C67).' })
  anatomy.push({ at: 'bytes 4-7', code: `uint32 = ${version}`, note: 'Container version. Must be 2.' })
  anatomy.push({ at: 'bytes 8-11', code: `uint32 = ${formatCount(length)}`, note: length === fileSize ? 'Total length, matches the file size.' : `Total length, but the file is ${formatCount(fileSize)} B.` })
  if (version !== 2) return fail(`GLB container version ${version}; Blender only reads version 2.`)
  const jsonLen = view.getUint32(12, true)
  const jsonType = view.getUint32(16, true)
  if (jsonType !== 0x4e4f534a) return fail('First chunk is not JSON (type 0x4E4F534A).')
  anatomy.push({ at: 'chunk 0', code: `JSON, ${formatCount(jsonLen)} B`, note: 'Scene description: nodes, meshes, accessors, materials. Padded with spaces to 4 bytes.' })
  if (20 + jsonLen > bytes.length) return fail('JSON chunk runs past the end of the scanned bytes.')
  let parsed: unknown
  try {
    parsed = JSON.parse(utf8(bytes, 20, 20 + jsonLen))
  } catch (e) {
    return fail(`JSON chunk does not parse: ${(e as Error).message}`)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fail('GLB JSON chunk root must be an object.')
  }
  const doc = parsed as GltfDoc
  const binStart = 20 + jsonLen
  let binLen: number | null = null
  if (binStart + 8 <= bytes.length && view.getUint32(binStart + 4, true) === 0x004e4942) {
    binLen = view.getUint32(binStart, true)
    anatomy.push({ at: 'chunk 1', code: `BIN, ${formatCount(binLen)} B`, note: 'Vertex buffers, indices, and embedded images, zero-padded to 4 bytes.' })
  }
  if (length !== fileSize) notes.push({ level: 'warn', text: `Header length ${formatCount(length)} B does not match the file size ${formatCount(fileSize)} B.` })
  const bb = analyzeGltf(doc, notes, stats, true)
  stats.push({ label: 'Chunks', value: `JSON ${formatBytes(jsonLen)}${binLen !== null ? `, BIN ${formatBytes(binLen)}` : ', no BIN chunk'}` })
  const verdict = verdictFromNotes(notes)
  return {
    kind: 'glb',
    label: 'glTF 2.0, binary GLB',
    matrixId: 'gltf',
    stats,
    anatomy,
    bounds: bb.build('POSITION accessor min/max, mesh space'),
    blender: { verdict, operator: 'bpy.ops.import_scene.gltf', summary: verdictSummary(verdict, 'Imports meshes, materials, skins, and animation.') },
    notes,
  }
}

export function parseGltfJson({ bytes }: ParseInput): ParsedBody {
  const notes: InspectNote[] = []
  const stats: InspectStat[] = []
  let parsed: unknown
  try {
    parsed = JSON.parse(utf8(bytes).replace(/^﻿/, ''))
  } catch (e) {
    notes.push({ level: 'error', text: `JSON does not parse: ${(e as Error).message}` })
    return { kind: 'gltf', label: 'glTF (invalid JSON)', matrixId: 'gltf', stats, anatomy: [], bounds: null, blender: { verdict: 'fails', operator: 'bpy.ops.import_scene.gltf', summary: verdictSummary('fails', '') }, notes }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    notes.push({ level: 'error', text: 'glTF root JSON value must be an object.' })
    return { kind: 'gltf', label: 'glTF (invalid root)', matrixId: 'gltf', stats, anatomy: [], bounds: null, blender: { verdict: 'fails', operator: 'bpy.ops.import_scene.gltf', summary: verdictSummary('fails', '') }, notes }
  }
  const doc = parsed as GltfDoc
  const safeBuffers = asArr<unknown>(doc.buffers).filter((b): b is { uri?: unknown } => Boolean(b && typeof b === 'object'))
  const anatomy: AnatomyRow[] = [
    { at: 'asset', code: JSON.stringify(doc.asset ?? {}).slice(0, 80), note: 'Required asset block: version and optional generator.' },
    { at: 'buffers', code: safeBuffers.map((b) => (typeof b.uri === 'string' ? b.uri : '(GLB chunk)')).map((u) => (u.startsWith('data:') ? 'data: URI' : u)).join(', ') || '(none)', note: 'Binary payloads. External .bin files must travel with the .gltf.' },
    { at: 'accessors', code: `${formatCount(asArr(doc.accessors).length)} accessors`, note: 'Typed views into buffers: POSITION, NORMAL, TEXCOORD_n, COLOR_n, JOINTS_n, WEIGHTS_n.' },
  ]
  const bb = analyzeGltf(doc, notes, stats, false)
  const verdict = verdictFromNotes(notes)
  return {
    kind: 'gltf',
    label: 'glTF 2.0, JSON',
    matrixId: 'gltf',
    stats,
    anatomy,
    bounds: bb.build('POSITION accessor min/max, mesh space'),
    blender: { verdict, operator: 'bpy.ops.import_scene.gltf', summary: verdictSummary(verdict, 'Imports once its companion files sit next to it.') },
    notes,
  }
}

/* ------------------------------- FBX ------------------------------- */

interface FbxNode {
  name: string
  props: (string | number | bigint | null)[]
  children: FbxNode[]
}

function readFbxNodes(view: DataView, bytes: Uint8Array, start: number, end: number, wide: boolean, depth: number, budget: { n: number }): FbxNode[] {
  const nodes: FbxNode[] = []
  let off = start
  const headerLen = wide ? 25 : 13
  while (off + headerLen <= end && budget.n-- > 0) {
    const endOffset = wide ? Number(view.getBigUint64(off, true)) : view.getUint32(off, true)
    const numProps = wide ? Number(view.getBigUint64(off + 8, true)) : view.getUint32(off + 4, true)
    const nameLen = view.getUint8(off + (wide ? 24 : 12))
    if (endOffset === 0) break
    if (endOffset > end || endOffset > bytes.length || endOffset <= off + headerLen) break
    if (off + headerLen + nameLen > endOffset) break
    const name = latin1(bytes, off + headerLen, off + headerLen + nameLen)
    let p = off + headerLen + nameLen
    const props: FbxNode['props'] = []
    for (let i = 0; i < numProps && p < endOffset; i++) {
      const t = String.fromCharCode(bytes[p])
      p++
      if (t === 'S' || t === 'R') {
        if (p + 4 > endOffset) break
        const l = view.getUint32(p, true)
        if (p + 4 + l > endOffset) break
        props.push(t === 'S' ? latin1(bytes, p + 4, p + 4 + l) : null)
        p += 4 + l
      } else if (t === 'I') {
        if (p + 4 > endOffset) break
        props.push(view.getInt32(p, true))
        p += 4
      } else if (t === 'D') {
        if (p + 8 > endOffset) break
        props.push(view.getFloat64(p, true))
        p += 8
      } else if (t === 'F') {
        if (p + 4 > endOffset) break
        props.push(view.getFloat32(p, true))
        p += 4
      } else if (t === 'L') {
        if (p + 8 > endOffset) break
        props.push(view.getBigInt64(p, true))
        p += 8
      } else if (t === 'Y') {
        if (p + 2 > endOffset) break
        props.push(view.getInt16(p, true))
        p += 2
      } else if (t === 'C') {
        if (p + 1 > endOffset) break
        props.push(view.getUint8(p))
        p += 1
      } else if ('fdlib'.includes(t)) {
        if (p + 12 > endOffset) break
        const compressedLen = view.getUint32(p + 8, true)
        if (p + 12 + compressedLen > endOffset) break
        props.push(null)
        p += 12 + compressedLen
      } else {
        break
      }
    }
    const children = depth < 3 && p < endOffset ? readFbxNodes(view, bytes, p, endOffset, wide, depth + 1, budget) : []
    nodes.push({ name, props, children })
    off = endOffset
  }
  return nodes
}

function fbxProp70(settings: FbxNode | undefined, key: string): string | number | bigint | null | undefined {
  const p70 = settings?.children.find((c) => c.name === 'Properties70')
  const p = p70?.children.find((c) => c.name === 'P' && c.props[0] === key)
  return p?.props[4]
}

export function parseFbx({ bytes, fileSize }: ParseInput): ParsedBody {
  const notes: InspectNote[] = []
  const stats: InspectStat[] = []
  const anatomy: AnatomyRow[] = []
  if (startsWithAscii(bytes, '; FBX')) {
    const first = latin1(bytes, 0, 200).split(/\r?\n/)[0]
    anatomy.push({ at: 'line 1', code: first, note: 'ASCII FBX: a text variant written by the Autodesk SDK.' })
    stats.push({ label: 'Encoding', value: 'ASCII' })
    notes.push({ level: 'error', text: 'Blender\'s FBX importer rejects ASCII FBX ("ASCII FBX files are not supported"). Re-save as binary FBX in the source tool.' })
    return { kind: 'fbx', label: 'FBX, ASCII', matrixId: 'fbx', stats, anatomy, bounds: null, blender: { verdict: 'fails', operator: 'bpy.ops.import_scene.fbx', summary: verdictSummary('fails', '') }, notes }
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const version = bytes.length >= 27 ? view.getUint32(23, true) : 0
  anatomy.push({ at: 'bytes 0-20', code: '"Kaydara FBX Binary  " + 0x00', note: 'Magic string from FBX\'s original developer.' })
  anatomy.push({ at: 'bytes 21-22', code: '0x1A 0x00', note: 'Fixed marker bytes.' })
  anatomy.push({ at: 'bytes 23-26', code: `uint32 = ${version}`, note: `FBX version ${(version / 1000).toFixed(1)}. Version 7500 and later use 64-bit node offsets.` })
  stats.push({ label: 'Encoding', value: 'binary' })
  stats.push({ label: 'FBX version', value: `${version} (FBX ${(version / 1000).toFixed(1)})` })
  if (version < 7100) notes.push({ level: 'error', text: `Blender's FBX importer requires version 7100 or later ("Version ${version} unsupported, must be 7100 or later").` })

  const nodes = readFbxNodes(view, bytes, 27, bytes.length, version >= 7500, 0, { n: 20000 })
  if (nodes.length) anatomy.push({ at: 'top-level nodes', code: nodes.map((n) => n.name).join(', ').slice(0, 120), note: 'Node records: header, settings, object type counts, objects, and connections.' })
  const creator = nodes.find((n) => n.name === 'Creator')?.props[0]
  if (typeof creator === 'string') stats.push({ label: 'Creator', value: creator })
  const settings = nodes.find((n) => n.name === 'GlobalSettings')
  const upAxis = fbxProp70(settings, 'UpAxis')
  const upSign = fbxProp70(settings, 'UpAxisSign')
  const unitScale = fbxProp70(settings, 'UnitScaleFactor')
  if (upAxis !== undefined) {
    const axis = ['X', 'Y', 'Z'][Number(upAxis)] ?? String(upAxis)
    stats.push({ label: 'Up axis', value: `${Number(upSign) < 0 ? '-' : '+'}${axis}` })
  }
  if (typeof unitScale === 'number') {
    const label = unitScale === 1 ? '1.0 (centimeters)' : unitScale === 100 ? '100.0 (meters)' : `${unitScale} (${unitScale} cm per unit)`
    stats.push({ label: 'UnitScaleFactor', value: label })
    notes.push({ level: 'info', text: `UnitScaleFactor ${unitScale}: one file unit = ${unitScale} cm. A 100x size jump means this factor was applied twice; set one scale policy (global_scale, apply_unit_scale) and keep it.` })
  }
  const defs = nodes.find((n) => n.name === 'Definitions')
  const types = defs?.children.filter((c) => c.name === 'ObjectType') ?? []
  const counts = types
    .map((t) => ({ type: String(t.props[0]), count: Number(t.children.find((c) => c.name === 'Count')?.props[0] ?? 0) }))
    .filter((t) => t.type !== 'GlobalSettings' && t.count > 0)
  if (counts.length) stats.push({ label: 'Object types', value: counts.map((c) => `${c.type} ${formatCount(c.count)}`).join(', ') })
  const deformers = counts.find((c) => c.type === 'Deformer')?.count ?? 0
  if (deformers) notes.push({ level: 'info', text: `${formatCount(deformers)} deformers (skin clusters or blend shapes): bake IK and constraints to keys before export so they survive.` })
  if (!nodes.length && bytes.length >= fileSize) notes.push({ level: 'warn', text: 'Could not walk the node records; the file may be damaged.' })
  const verdict = verdictFromNotes(notes)
  return {
    kind: 'fbx',
    label: 'FBX, binary',
    matrixId: 'fbx',
    stats,
    anatomy,
    bounds: null,
    blender: { verdict, operator: 'bpy.ops.import_scene.fbx', summary: verdictSummary(verdict, 'Imports meshes, armatures, skin weights, and baked animation.') },
    notes,
  }
}

/* ------------------------------- USD ------------------------------- */

function usdaFacts(text: string, notes: InspectNote[], stats: InspectStat[], anatomy: AnatomyRow[]): void {
  const meta = (key: string) => new RegExp(`\\b${key}\\s*=\\s*("?)([^"\\n]+)\\1`).exec(text.slice(0, 8192))?.[2]?.trim()
  const up = meta('upAxis')
  const mpu = meta('metersPerUnit')
  const fps = meta('timeCodesPerSecond') ?? meta('framesPerSecond')
  const start = meta('startTimeCode')
  const end = meta('endTimeCode')
  const def = meta('defaultPrim')
  anatomy.push({ at: 'line 1', code: text.split(/\r?\n/)[0], note: 'USDA magic and version: a human-readable layer.' })
  if (up) anatomy.push({ at: 'layer metadata', code: `upAxis = "${up}"`, note: 'Stage up axis. Blender is Z-up; most DCCs default to Y-up.' })
  if (mpu) anatomy.push({ at: 'layer metadata', code: `metersPerUnit = ${mpu}`, note: 'Scene unit. 1 = meters, 0.01 = centimeters.' })
  if (def) anatomy.push({ at: 'layer metadata', code: `defaultPrim = "${def}"`, note: 'Prim that references to this layer land on.' })
  stats.push({ label: 'Up axis', value: up ?? 'not authored (USD falls back to Y)' })
  stats.push({ label: 'metersPerUnit', value: mpu ?? 'not authored (USD falls back to 0.01, centimeters)' })
  if (start || end) stats.push({ label: 'Time range', value: `${start ?? '?'} to ${end ?? '?'}${fps ? ` at ${fps} fps` : ''}` })
  const prims = new Map<string, number>()
  for (const m of text.matchAll(/\bdef\s+([A-Za-z]+)\s+"/g)) prims.set(m[1], (prims.get(m[1]) ?? 0) + 1)
  if (prims.size) stats.push({ label: 'Prims', value: [...prims].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, c]) => `${t} ${c}`).join(', ') })
  const samples = (text.match(/\.timeSamples\b/g) ?? []).length
  if (samples) stats.push({ label: 'Animated attributes', value: `${formatCount(samples)} with timeSamples` })
  if (/\bvariantSet\b|\bvariantSets\b/.test(text)) stats.push({ label: 'Variants', value: 'variant sets present' })
  if (!up || !mpu) notes.push({ level: 'warn', text: 'Stage metadata is incomplete. Author upAxis and metersPerUnit explicitly, or each tool applies its own fallback.' })
}

export function parseUsd({ bytes, fileSize, fileName }: ParseInput): ParsedBody {
  const notes: InspectNote[] = []
  const stats: InspectStat[] = []
  const anatomy: AnatomyRow[] = []
  let kind: 'usda' | 'usdc' | 'usdz' = 'usda'
  if (startsWithAscii(bytes, '#usda')) {
    usdaFacts(latin1(bytes, 0, Math.min(bytes.length, 64 * 1024 * 1024)), notes, stats, anatomy)
    stats.unshift({ label: 'Encoding', value: 'USDA text layer' })
  } else if (startsWithAscii(bytes, 'PXR-USDC')) {
    kind = 'usdc'
    const v = `${bytes[8]}.${bytes[9]}.${bytes[10]}`
    anatomy.push({ at: 'bytes 0-7', code: 'PXR-USDC', note: 'Crate magic: binary USD.' })
    anatomy.push({ at: 'bytes 8-10', code: v, note: 'Crate file format version.' })
    stats.push({ label: 'Encoding', value: `USDC binary crate ${v}` })
    notes.push({ level: 'info', text: 'Crate sections are compressed; prim counts need the OpenUSD library. Save as .usda to diff it by eye.' })
  } else {
    kind = 'usdz'
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let off = 0
    const entries: { name: string; method: number; size: number; dataOffset: number }[] = []
    while (off + 30 <= bytes.length && view.getUint32(off, true) === 0x04034b50 && entries.length < 500) {
      const method = view.getUint16(off + 8, true)
      const size = view.getUint32(off + 18, true)
      const nameLen = view.getUint16(off + 26, true)
      const extraLen = view.getUint16(off + 28, true)
      const name = latin1(bytes, off + 30, off + 30 + nameLen)
      const dataOffset = off + 30 + nameLen + extraLen
      entries.push({ name, method, size, dataOffset })
      off = dataOffset + size
    }
    stats.push({ label: 'Encoding', value: 'USDZ package (zip)' })
    stats.push({ label: 'Entries', value: `${entries.length}: ${entries.slice(0, 4).map((e) => e.name).join(', ')}${entries.length > 4 ? ', ...' : ''}` })
    for (const e of entries.slice(0, 6)) {
      anatomy.push({ at: `offset ${formatCount(e.dataOffset)}`, code: `${e.name} (${formatBytes(e.size)})`, note: `${e.method === 0 ? 'stored' : 'COMPRESSED'}, data ${e.dataOffset % 64 === 0 ? 'is' : 'is NOT'} 64-byte aligned` })
    }
    const compressed = entries.filter((e) => e.method !== 0)
    const misaligned = entries.filter((e) => e.dataOffset % 64 !== 0)
    if (!entries.length) notes.push({ level: 'error', text: 'No zip entries found.' })
    else if (!/\.usd[ac]?$/i.test(entries[0].name)) notes.push({ level: 'error', text: `First entry is ${entries[0].name}; USDZ requires the root layer (.usd, .usda, .usdc) first.` })
    if (compressed.length) notes.push({ level: 'error', text: `${compressed.length} entries are compressed. USDZ requires stored (uncompressed) entries so viewers can map them in place.` })
    if (misaligned.length) notes.push({ level: 'warn', text: `${misaligned.length} entries start off a 64-byte boundary; the USDZ spec asks for 64-byte alignment.` })
    if (entries.length && !compressed.length && !misaligned.length) notes.push({ level: 'ok', text: 'Every entry is stored and 64-byte aligned, as the USDZ spec requires.' })
    const root = entries[0]
    if (root && root.method === 0 && root.dataOffset + 8 <= bytes.length) {
      if (startsWithAscii(bytes, '#usda', root.dataOffset)) usdaFacts(latin1(bytes, root.dataOffset, root.dataOffset + root.size), notes, stats, anatomy)
      else if (startsWithAscii(bytes, 'PXR-USDC', root.dataOffset)) stats.push({ label: 'Root layer', value: `USDC crate ${bytes[root.dataOffset + 8]}.${bytes[root.dataOffset + 9]}.${bytes[root.dataOffset + 10]}` })
    }
  }
  if (bytes.length < fileSize) notes.push({ level: 'info', text: `Large file: scanned the first ${formatBytes(bytes.length)}.` })
  const verdict = verdictFromNotes(notes)
  return {
    kind,
    label: kind === 'usda' ? 'OpenUSD, USDA text' : kind === 'usdc' ? 'OpenUSD, USDC binary' : 'OpenUSD, USDZ package',
    matrixId: 'usd',
    stats,
    anatomy,
    bounds: null,
    blender: { verdict, operator: 'bpy.ops.wm.usd_import', summary: verdictSummary(verdict, `Imports with wm.usd_import (${fileName.split('.').pop()?.toLowerCase() ?? 'usd'} is supported).`) },
    notes,
  }
}

/* ----------------------------- Alembic ----------------------------- */

export function parseAlembic({ bytes }: ParseInput): ParsedBody {
  const notes: InspectNote[] = []
  const stats: InspectStat[] = []
  const anatomy: AnatomyRow[] = []
  if (startsWithAscii(bytes, 'Ogawa')) {
    anatomy.push({ at: 'bytes 0-4', code: 'Ogawa', note: 'Ogawa container magic: the current Alembic back end.' })
    stats.push({ label: 'Container', value: 'Ogawa' })
    if (bytes.length < 8) {
      notes.push({ level: 'error', text: 'Truncated Ogawa header: fewer than 8 bytes (missing frozen flag and version).' })
    } else {
      const frozen = bytes[5]
      const version = (bytes[6] << 8) | bytes[7]
      anatomy.push({ at: 'byte 5', code: `0x${frozen.toString(16).padStart(2, '0')}`, note: frozen === 0xff ? 'Frozen flag: the writer closed the archive cleanly.' : 'Frozen flag is not 0xFF: the writer never finished.' })
      anatomy.push({ at: 'bytes 6-7', code: `version ${version}`, note: 'Ogawa format version.' })
      if (frozen !== 0xff) notes.push({ level: 'error', text: 'Archive was not closed cleanly while being written. Blender reports "Ogawa file not cleanly closed while being written" and refuses it.' })
    }
    notes.push({ level: 'info', text: 'Object hierarchy and samples need the Alembic library to list; the header is verified here.' })
    notes.push({ level: 'info', text: 'Alembic is a baked cache, not a rig: lock frame range, fps, and shutter (sh_open, sh_close) in the handoff.' })
  } else {
    anatomy.push({ at: 'bytes 0-7', code: '0x89 HDF \\r \\n 0x1A \\n', note: 'HDF5 signature: the legacy Alembic back end.' })
    stats.push({ label: 'Container', value: 'HDF5 (legacy)' })
    notes.push({ level: 'error', text: 'Blender reads Ogawa archives only and reports this file "is in the obsolete HDF5 format, unable to read". Re-export as Ogawa.' })
  }
  const verdict = verdictFromNotes(notes)
  return {
    kind: 'abc',
    label: startsWithAscii(bytes, 'Ogawa') ? 'Alembic, Ogawa' : 'Alembic, HDF5',
    matrixId: 'alembic',
    stats,
    anatomy,
    bounds: null,
    blender: { verdict, operator: 'bpy.ops.wm.alembic_import', summary: verdictSummary(verdict, 'Imports as a mesh sequence cache.') },
    notes,
  }
}
