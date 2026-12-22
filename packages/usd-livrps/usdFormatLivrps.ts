/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/usd-file-format#lab
 */
/**
 * A seven-layer OpenUSD shot that uses all six composition arcs on one prim, /World/HeroBot, the .usda text
 * of every layer exactly as Sdf.Layer.ExportToString() writes it, and a LIVRPS resolver that returns the
 * prim stack and each attribute's winning opinion. Checked against OpenUSD 26.08 (pxr.Usd.Stage) for all
 * 384 mute, variant and payload combinations. Pure: no DOM, no clock.
 */
import { usdDouble, usdFloat, usdTuple, type Vec3 } from './usdFormatMath.ts'

export type Arc = 'L' | 'I' | 'V' | 'R' | 'P' | 'S'
export const ARCS: readonly Arc[] = ['L', 'I', 'V', 'R', 'P', 'S']
export const ARC_NAME: Record<Arc, string> = { L: 'Local', I: 'Inherits', V: 'VariantSets', R: 'References', P: 'Payloads', S: 'Specializes' }
/** pxr Pcp arc type for each lane, as Usd.PrimCompositionQuery reports it. */
export const ARC_PCP: Record<Arc, string> = { L: 'Root', I: 'Inherit', V: 'Variant', R: 'Reference', P: 'Payload', S: 'Specialize' }

export type Look = 'clean' | 'weathered' | 'hero'
export const LOOKS: readonly Look[] = ['clean', 'weathered', 'hero']

export type AttrId = 'displayColor' | 'roughness' | 'subdivisionScheme' | 'translate' | 'points'
export const ATTRS: readonly AttrId[] = ['displayColor', 'roughness', 'subdivisionScheme', 'translate', 'points']
export const ATTR_USD: Record<AttrId, string> = {
  displayColor: 'primvars:displayColor',
  roughness: 'primvars:roughness',
  subdivisionScheme: 'subdivisionScheme',
  translate: 'xformOp:translate',
  points: 'points',
}

export type Value = { kind: 'color'; v: Vec3 } | { kind: 'float'; v: number } | { kind: 'token'; v: string } | { kind: 'double3'; v: Vec3 } | { kind: 'points'; v: readonly Vec3[] }

/** Layer that holds each arc's opinions; muting it switches the arc off. */
export const ARC_FILE: Record<Arc, string> = {
  L: 'layout.usda',
  I: 'classes.usda',
  V: 'looks.usda',
  R: 'herobot.usda',
  P: 'herobot_geo.usda',
  S: 'base.usda',
}
export const FILES = ['shot.usda', 'layout.usda', 'looks.usda', 'classes.usda', 'base.usda', 'herobot.usda', 'herobot_geo.usda'] as const
export type LayerFile = (typeof FILES)[number]

/* ---------------------------------------------------------------- geometry */

/** Low-poly bot in the payload: a body box and a head box, Blender Z up, meters. */
const BOXES: readonly [Vec3, Vec3][] = [
  [
    [-0.3, -0.2, 0],
    [0.3, 0.2, 1.2],
  ],
  [
    [-0.2, -0.17, 1.3],
    [0.2, 0.17, 1.75],
  ],
]
export const BOT_POINTS: readonly Vec3[] = BOXES.flatMap(([lo, hi]) => {
  const out: Vec3[] = []
  for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) out.push([x, y, z])
  return out
})
/** Quads per box, outward winding, Blender's cube order. */
const BOX_FACES = [0, 1, 3, 2, 4, 6, 7, 5, 0, 4, 5, 1, 2, 3, 7, 6, 0, 2, 6, 4, 1, 5, 7, 3]
export const BOT_FACES: readonly number[] = [...BOX_FACES, ...BOX_FACES.map((i) => i + 8)]
export const BOT_EXTENT: readonly [Vec3, Vec3] = [
  [-0.3, -0.2, 0],
  [0.3, 0.2, 1.75],
]

/* ---------------------------------------------------------------- opinions */

const color = (r: number, g: number, b: number): Value => ({ kind: 'color', v: [r, g, b] })
const float = (v: number): Value => ({ kind: 'float', v })

export const LOOK_OPINIONS: Record<Look, Partial<Record<AttrId, Value>>> = {
  clean: { displayColor: color(0.82, 0.84, 0.86), roughness: float(0.2) },
  hero: { displayColor: color(0.95, 0.71, 0.13), subdivisionScheme: { kind: 'token', v: 'catmullClark' } },
  weathered: { displayColor: color(0.42, 0.27, 0.17), roughness: float(0.85) },
}

export const LAYOUT_OPINIONS: Partial<Record<AttrId, Value>> = { translate: { kind: 'double3', v: [0, 0, 0.35] } }
export const CLASS_OPINIONS: Partial<Record<AttrId, Value>> = { roughness: float(0.35) }
export const BASE_OPINIONS: Partial<Record<AttrId, Value>> = { displayColor: color(0.2, 0.2, 0.2), roughness: float(0.6) }
export const REF_OPINIONS: Partial<Record<AttrId, Value>> = { displayColor: color(0.5, 0.5, 0.5), roughness: float(0.5), translate: { kind: 'double3', v: [0, 0, 0] } }
export const PAYLOAD_OPINIONS: Partial<Record<AttrId, Value>> = { points: { kind: 'points', v: BOT_POINTS }, subdivisionScheme: { kind: 'token', v: 'none' } }

/** UsdGeomMesh schema fallback: a Mesh with no subdivisionScheme opinion is a Catmull-Clark surface. */
export const FALLBACK: Partial<Record<AttrId, Value>> = { subdivisionScheme: { kind: 'token', v: 'catmullClark' } }

/* ------------------------------------------------------------------ .usda */

const I = (n: number) => '    '.repeat(n)

export function valueText(v: Value): string {
  switch (v.kind) {
    case 'color':
      return `[${usdTuple(v.v)}]`
    case 'float':
      return usdFloat(v.v)
    case 'token':
      return `"${v.v}"`
    case 'double3':
      return usdTuple(v.v, usdDouble)
    case 'points':
      return `[${v.v.map((p) => usdTuple(p)).join(', ')}]`
  }
}

const DECL: Record<AttrId, string> = {
  displayColor: 'color3f[] primvars:displayColor',
  roughness: 'float primvars:roughness',
  subdivisionScheme: 'uniform token subdivisionScheme',
  translate: 'double3 xformOp:translate',
  points: 'point3f[] points',
}

/** Sdf sorts property specs by name in .usda; this matches for every name this shot uses. */
const PROPERTY_ORDER: readonly string[] = ['extent', 'faceVertexCounts', 'faceVertexIndices', 'points', 'primvars:displayColor', 'primvars:roughness', 'subdivisionScheme', 'xformOp:translate', 'xformOpOrder']

function props(ops: Partial<Record<AttrId, Value>>, extra: Record<string, string>, depth: number): string[] {
  const lines = new Map<string, string>(Object.entries(extra))
  for (const id of ATTRS) {
    const v = ops[id]
    if (v) lines.set(ATTR_USD[id], `${DECL[id]} = ${valueText(v)}`)
  }
  return PROPERTY_ORDER.filter((k) => lines.has(k)).map((k) => `${I(depth)}${lines.get(k)}`)
}

const block = (head: string, body: string[], depth: number, meta?: string[]) => [
  meta ? `${I(depth)}${head} (` : `${I(depth)}${head}`,
  ...(meta ? [...meta.map((m) => `${I(depth + 1)}${m}`), `${I(depth)})`] : []),
  `${I(depth)}{`,
  ...body,
  `${I(depth)}}`,
]

const file = (lines: string[], header?: string[]) => ['#usda 1.0', ...(header ? ['(', ...header.map((h) => `${I(1)}${h}`), ')'] : []), '', ...lines, '', ''].join('\n')

/** The .usda text of one layer, byte for byte what Sdf.Layer.ExportToString() returns (ends with a blank line). */
export function layerText(name: LayerFile, look: Look): string {
  switch (name) {
    case 'shot.usda':
      return file(
        block(
          'def Xform "World"',
          block(
            'def Mesh "HeroBot"',
            [],
            1,
            ['inherits = </_class_Bot>', 'payload = @./herobot_geo.usda@</HeroBot>', 'references = @./herobot.usda@</HeroBot>', 'specializes = </_base_Bot>', 'variants = {', `${I(1)}string look = "${look}"`, '}'],
          ),
          0,
        ),
        ['defaultPrim = "World"', 'subLayers = [', `${I(1)}@./layout.usda@,`, `${I(1)}@./looks.usda@,`, `${I(1)}@./classes.usda@,`, `${I(1)}@./base.usda@`, ']'],
      )
    case 'layout.usda':
      return file(block('over "World"', block('over "HeroBot"', props(LAYOUT_OPINIONS, {}, 2), 1), 0))
    case 'looks.usda': {
      const variants = (['clean', 'hero', 'weathered'] as const).flatMap((k) => [`${I(3)}"${k}" {`, ...props(LOOK_OPINIONS[k], {}, 4), '', `${I(3)}}`])
      return file(block('over "World"', block('over "HeroBot"', [`${I(2)}variantSet "look" = {`, ...variants, `${I(2)}}`], 1, ['prepend variantSets = "look"']), 0))
    }
    case 'classes.usda':
      return file(block('class "_class_Bot"', props(CLASS_OPINIONS, {}, 1), 0))
    case 'base.usda':
      return file(block('class "_base_Bot"', props(BASE_OPINIONS, {}, 1), 0))
    case 'herobot.usda':
      return file(
        block(
          'def Mesh "HeroBot"',
          props(REF_OPINIONS, { extent: `float3[] extent = [${BOT_EXTENT.map((p) => usdTuple(p)).join(', ')}]`, xformOpOrder: 'uniform token[] xformOpOrder = ["xformOp:translate"]' }, 1),
          0,
        ),
        ['defaultPrim = "HeroBot"'],
      )
    case 'herobot_geo.usda':
      return file(
        block(
          'def Mesh "HeroBot"',
          props(PAYLOAD_OPINIONS, { faceVertexCounts: `int[] faceVertexCounts = [${Array(BOT_FACES.length / 4).fill(4).join(', ')}]`, faceVertexIndices: `int[] faceVertexIndices = [${BOT_FACES.join(', ')}]` }, 1),
          0,
        ),
        ['defaultPrim = "HeroBot"'],
      )
  }
}

/* ---------------------------------------------------------------- resolver */

export interface ComposeState {
  /** Arcs whose layer is muted (stage.MuteLayer). */
  muted: ReadonlySet<Arc>
  look: Look
  /** Payload loaded (Usd.Stage.LoadAll) or not (LoadNone). */
  loaded: boolean
}

export interface StackEntry {
  arc: Arc
  file: LayerFile
  path: string
  opinions: Partial<Record<AttrId, Value>>
}

/** prim.GetPrimStack() for /World/HeroBot: every prim spec that contributes, strongest first. */
export function primStack(s: ComposeState): StackEntry[] {
  const on = (a: Arc) => !s.muted.has(a)
  const out: StackEntry[] = [{ arc: 'L', file: 'shot.usda', path: '/World/HeroBot', opinions: {} }]
  if (on('L')) out.push({ arc: 'L', file: 'layout.usda', path: '/World/HeroBot', opinions: LAYOUT_OPINIONS })
  if (on('V')) out.push({ arc: 'L', file: 'looks.usda', path: '/World/HeroBot', opinions: {} })
  if (on('I')) out.push({ arc: 'I', file: 'classes.usda', path: '/_class_Bot', opinions: CLASS_OPINIONS })
  if (on('V')) out.push({ arc: 'V', file: 'looks.usda', path: `/World/HeroBot{look=${s.look}}`, opinions: LOOK_OPINIONS[s.look] })
  if (on('R')) out.push({ arc: 'R', file: 'herobot.usda', path: '/HeroBot', opinions: REF_OPINIONS })
  if (on('P') && s.loaded) out.push({ arc: 'P', file: 'herobot_geo.usda', path: '/HeroBot', opinions: PAYLOAD_OPINIONS })
  if (on('S')) out.push({ arc: 'S', file: 'base.usda', path: '/_base_Bot', opinions: BASE_OPINIONS })
  return out
}

/** Composition arcs with specs, as Usd.PrimCompositionQuery lists them (one per lane that contributes). */
export function arcsWithSpecs(stack: readonly StackEntry[]): Arc[] {
  const seen: Arc[] = []
  for (const e of stack) if (!seen.includes(e.arc)) seen.push(e.arc)
  return seen
}

export interface Resolved {
  attr: AttrId
  value: Value | null
  /** Index into the prim stack of the winning spec, or -1 for the schema fallback / no value. */
  winner: number
  /** Every spec that has an opinion, strongest first (attr.GetPropertyStack()). */
  opinions: number[]
}

export function resolve(stack: readonly StackEntry[], attr: AttrId): Resolved {
  const opinions = stack.flatMap((e, i) => (e.opinions[attr] ? [i] : []))
  if (opinions.length) return { attr, value: stack[opinions[0]].opinions[attr] ?? null, winner: opinions[0], opinions }
  return { attr, value: FALLBACK[attr] ?? null, winner: -1, opinions }
}

export function resolveAll(s: ComposeState): { stack: StackEntry[]; resolved: Record<AttrId, Resolved> } {
  const stack = primStack(s)
  const resolved = Object.fromEntries(ATTRS.map((a) => [a, resolve(stack, a)])) as Record<AttrId, Resolved>
  return { stack, resolved }
}

/** Every combination pxr is checked on: 2^6 layer mutes x 3 looks x payload loaded or not. */
export function allComposeStates(): ComposeState[] {
  const out: ComposeState[] = []
  for (let bits = 0; bits < 64; bits++)
    for (const look of LOOKS)
      for (const loaded of [true, false]) out.push({ muted: new Set(ARCS.filter((_, i) => bits & (1 << i))), look, loaded })
  return out
}

/** Short display of a resolved value. */
export function valueLabel(v: Value | null): string {
  if (!v) return 'no value'
  switch (v.kind) {
    case 'color':
      return usdTuple(v.v)
    case 'float':
      return usdFloat(v.v)
    case 'token':
      return v.v
    case 'double3':
      return usdTuple(v.v, usdDouble)
    case 'points':
      return `${v.v.length} points`
  }
}
