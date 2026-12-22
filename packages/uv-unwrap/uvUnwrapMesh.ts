/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab
 */
/**
 * Parametric meshes, seam sets, and UV charts for the UV unwrapping lab. Pure and deterministic:
 * no DOM, no clock. The generated Blender script builds the same vertex order and the same quads,
 * so the lab and Blender unwrap identical geometry.
 */

export type UvMeshId = 'cube' | 'cylinder' | 'cup' | 'dome'
export type UvSeamMode = 'clean' | 'few' | 'split'

export const UV_MESH_IDS: readonly UvMeshId[] = ['cube', 'cylinder', 'cup', 'dome']
export const UV_SEAM_MODES: readonly UvSeamMode[] = ['clean', 'few', 'split']

/** Mesh resolution shared with the generated script. */
export const MESH_SPEC = {
  cube: { half: 1, cells: 2 },
  cylinder: { segments: 16, rings: 2, radius: 1, z0: -1, z1: 1 },
  cup: { segments: 16, rings: 3, r0: 0.55, r1: 1, z0: -0.8, z1: 0.8 },
  dome: { segments: 16, rings: 6, stepDeg: 15, reliefRings: 3 },
} as const

export interface UvMesh {
  id: UvMeshId
  /** Local positions, xyz interleaved, before any object scale. */
  pos: Float64Array
  polys: readonly (readonly number[])[]
  /** Unique edges (a < b) in first-use order. */
  edges: readonly (readonly [number, number])[]
}

const TAU = Math.PI * 2

function finish(id: UvMeshId, verts: number[][], polys: number[][]): UvMesh {
  const pos = new Float64Array(verts.length * 3)
  verts.forEach((v, i) => pos.set(v, i * 3))
  const seen = new Set<number>()
  const edges: [number, number][] = []
  const n = verts.length
  for (const p of polys) {
    for (let c = 0; c < p.length; c++) {
      const a = Math.min(p[c], p[(c + 1) % p.length])
      const b = Math.max(p[c], p[(c + 1) % p.length])
      if (!seen.has(a * n + b)) {
        seen.add(a * n + b)
        edges.push([a, b])
      }
    }
  }
  return { id, pos, polys, edges }
}

/** Cube of half-size 1 split into 2 x 2 quads per side; vertices in z, y, x order. */
function cube(): UvMesh {
  const idx = new Map<string, number>()
  const verts: number[][] = []
  for (const z of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const x of [-1, 0, 1]) {
    if (x === 0 && y === 0 && z === 0) continue
    idx.set(`${x},${y},${z}`, verts.length)
    verts.push([x, y, z])
  }
  // (normal, a, b) with a x b = normal so every quad winds counter-clockwise seen from outside.
  const sides: [number[], number[], number[]][] = [
    [[0, 0, -1], [1, 0, 0], [0, -1, 0]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
    [[-1, 0, 0], [0, -1, 0], [0, 0, 1]],
  ]
  const polys: number[][] = []
  for (const [nrm, a, b] of sides) {
    const at = (i: number, j: number) => idx.get([0, 1, 2].map((k) => nrm[k] + (i - 1) * a[k] + (j - 1) * b[k]).join(','))!
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) polys.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)])
  }
  return finish('cube', verts, polys)
}

/** Rings of `segments` vertices from bottom to top, then the cap centers. */
function lathe(id: 'cylinder' | 'cup', segments: number, rings: number, r0: number, r1: number, z0: number, z1: number, topCap: boolean): UvMesh {
  const verts: number[][] = []
  for (let k = 0; k <= rings; k++) {
    const r = r0 + ((r1 - r0) * k) / rings
    const z = z0 + ((z1 - z0) * k) / rings
    for (let i = 0; i < segments; i++) {
      const ph = (TAU * i) / segments
      verts.push([r * Math.cos(ph), r * Math.sin(ph), z])
    }
  }
  const bottom = verts.length
  verts.push([0, 0, z0])
  const top = verts.length
  if (topCap) verts.push([0, 0, z1])
  const polys: number[][] = []
  for (let k = 0; k < rings; k++) {
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments
      polys.push([k * segments + i, k * segments + j, (k + 1) * segments + j, (k + 1) * segments + i])
    }
  }
  for (let i = 0; i < segments; i++) polys.push([bottom, (i + 1) % segments, i])
  if (topCap) for (let i = 0; i < segments; i++) polys.push([top, rings * segments + i, rings * segments + ((i + 1) % segments)])
  return finish(id, verts, polys)
}

/** Hemisphere of radius 1: latitude rings from the rim (90 degrees) toward the pole, then the pole. */
function dome(): UvMesh {
  const { segments: S, rings: R, stepDeg } = MESH_SPEC.dome
  const verts: number[][] = []
  for (let k = 0; k < R; k++) {
    const th = ((90 - stepDeg * k) * Math.PI) / 180
    for (let i = 0; i < S; i++) {
      const ph = (TAU * i) / S
      verts.push([Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)])
    }
  }
  const pole = verts.length
  verts.push([0, 0, 1])
  const polys: number[][] = []
  for (let k = 0; k < R - 1; k++) {
    for (let i = 0; i < S; i++) {
      const j = (i + 1) % S
      polys.push([k * S + i, k * S + j, (k + 1) * S + j, (k + 1) * S + i])
    }
  }
  for (let i = 0; i < S; i++) polys.push([(R - 1) * S + i, (R - 1) * S + ((i + 1) % S), pole])
  return finish('dome', verts, polys)
}

const MESH_CACHE = new Map<UvMeshId, UvMesh>()

export function buildMesh(id: UvMeshId): UvMesh {
  let m = MESH_CACHE.get(id)
  if (!m) {
    const c = MESH_SPEC.cylinder
    const u = MESH_SPEC.cup
    m =
      id === 'cube'
        ? cube()
        : id === 'cylinder'
          ? lathe('cylinder', c.segments, c.rings, c.radius, c.radius, c.z0, c.z1, true)
          : id === 'cup'
            ? lathe('cup', u.segments, u.rings, u.r0, u.r1, u.z0, u.z1, false)
            : dome()
    MESH_CACHE.set(id, m)
  }
  return m
}

/** Object scale (1, 1, z) applied to local positions. */
export function scaledPositions(pos: Float64Array, zScale: number): Float64Array {
  const out = new Float64Array(pos)
  for (let i = 2; i < out.length; i += 3) out[i] *= zScale
  return out
}

/* ------------------------------------------------------------------ seams */

const edgeKey = (a: number, b: number, n: number) => Math.min(a, b) * n + Math.max(a, b)

function polyNormal(pos: Float64Array, p: readonly number[]): [number, number, number] {
  // Newell's method: exact for planar polygons, robust for slightly warped ones.
  let x = 0
  let y = 0
  let z = 0
  for (let c = 0; c < p.length; c++) {
    const a = p[c] * 3
    const b = p[(c + 1) % p.length] * 3
    x += (pos[a + 1] - pos[b + 1]) * (pos[a + 2] + pos[b + 2])
    y += (pos[a + 2] - pos[b + 2]) * (pos[a] + pos[b])
    z += (pos[a] - pos[b]) * (pos[a + 1] + pos[b + 1])
  }
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

/** Seam edges for a mesh and seam mode, as (a < b) vertex pairs in edge order. */
export function seamEdges(mesh: UvMesh, mode: UvSeamMode): [number, number][] {
  const P = mesh.pos
  const at = (v: number, k: number) => P[v * 3 + k]
  const isEq = (x: number, y: number) => Math.abs(x - y) < 1e-9
  let pick: (a: number, b: number) => boolean
  if (mode === 'split') {
    // Every edge whose two faces disagree in normal: what flat shading splits anyway.
    const faces = new Map<number, number[]>()
    const n = P.length / 3
    mesh.polys.forEach((p, f) => {
      for (let c = 0; c < p.length; c++) {
        const k = edgeKey(p[c], p[(c + 1) % p.length], n)
        const list = faces.get(k)
        if (list) list.push(f)
        else faces.set(k, [f])
      }
    })
    const normals = mesh.polys.map((p) => polyNormal(P, p))
    const cosLimit = Math.cos(Math.PI / 180)
    pick = (a, b) => {
      const fs = faces.get(edgeKey(a, b, n))
      if (!fs || fs.length !== 2) return false
      const [p, q] = [normals[fs[0]], normals[fs[1]]]
      return p[0] * q[0] + p[1] * q[1] + p[2] * q[2] < cosLimit
    }
  } else if (mesh.id === 'cube') {
    const onLine = (v: number, axis: number) => [0, 1, 2].every((k) => k === axis || isEq(Math.abs(at(v, k)), 1))
    const lineAxis = (a: number, b: number) => [0, 1, 2].find((k) => !isEq(at(a, k), at(b, k)))!
    pick =
      mode === 'clean'
        ? (a, b) => {
            // T-net: 4 vertical cube edges plus 3 top edges (all but the front one). 7 cube edges, 14 mesh edges.
            const axis = lineAxis(a, b)
            if (!onLine(a, axis) || !onLine(b, axis)) return false
            if (axis === 2) return true
            return isEq(at(a, 2), 1) && !(axis === 0 && isEq(at(a, 1), -1))
          }
        : (a, b) => isEq(at(a, 2), 0) && isEq(at(b, 2), 0) // belt around the middle: two cups
  } else if (mesh.id === 'dome') {
    const { segments: S, reliefRings } = MESH_SPEC.dome
    // Clean: four relief cuts from the rim toward the pole (orange-peel petals). Few: none.
    pick = mode === 'clean' ? (a, b) => b === a + S && a % (S / 4) === 0 && a < reliefRings * S : () => false
  } else {
    const spec = mesh.id === 'cylinder' ? MESH_SPEC.cylinder : MESH_SPEC.cup
    const S = spec.segments
    const ringVerts = (spec.rings + 1) * S
    const ringOf = (v: number) => (v < ringVerts ? Math.floor(v / S) : -1)
    const sideSeam = (a: number, b: number) => b === a + S && a % S === 0 && b < ringVerts
    const rim = (a: number, b: number, ring: number) => ringOf(a) === ring && ringOf(b) === ring
    if (mesh.id === 'cylinder') {
      pick = mode === 'clean' ? (a, b) => sideSeam(a, b) || rim(a, b, 0) || rim(a, b, spec.rings) : sideSeam
    } else {
      pick = mode === 'clean' ? (a, b) => sideSeam(a, b) || rim(a, b, 0) : () => false
    }
  }
  return mesh.edges.filter(([a, b]) => pick(a, b)).map(([a, b]) => [a, b])
}

/* ----------------------------------------------------------------- charts */

export interface UvChart {
  /** Polygons of this island, as mesh polygon indices. */
  polys: number[]
  /** Chart vertices: the wedge id of each local vertex. */
  wedges: number[]
  /** Mesh vertex of each local vertex. */
  verts: number[]
  /** Triangles in local vertex indices (quads split the way Blender's unwrapper splits them). */
  tris: Int32Array
  /** Mesh polygon of each triangle. */
  triPoly: Int32Array
  boundary: Uint8Array
}

export interface UvCharts {
  /** Wedge (UV vertex) of each polygon corner, flattened in polygon order. */
  cornerWedge: Int32Array
  /** Offset of each polygon's first corner in cornerWedge. */
  polyStart: Int32Array
  wedgeVert: Int32Array
  wedgeCount: number
  /** Island of each polygon. */
  polyIsland: Int32Array
  charts: UvChart[]
  seamCount: number
}

function find(parent: Int32Array, i: number): number {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]]
    i = parent[i]
  }
  return i
}
function union(parent: Int32Array, a: number, b: number) {
  const ra = find(parent, a)
  const rb = find(parent, b)
  if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb)
}

const dist3 = (P: Float64Array, a: number, b: number) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])

/**
 * Split seams into UV vertices (wedges) and islands, then triangulate each island. `pos` is the
 * geometry the unwrapper sees: local coordinates, or scaled ones once the scale is applied.
 */
export function buildCharts(mesh: UvMesh, seams: readonly (readonly [number, number])[], pos: Float64Array): UvCharts {
  const n = mesh.pos.length / 3
  const seamSet = new Set(seams.map(([a, b]) => edgeKey(a, b, n)))
  const polyStart = new Int32Array(mesh.polys.length + 1)
  mesh.polys.forEach((p, f) => (polyStart[f + 1] = polyStart[f] + p.length))
  const corners = polyStart[mesh.polys.length]

  // Edge -> incident (polygon, corner) pairs, to glue corners and polygons across non-seam edges.
  const edgeUses = new Map<number, [number, number][]>()
  mesh.polys.forEach((p, f) => {
    for (let c = 0; c < p.length; c++) {
      const k = edgeKey(p[c], p[(c + 1) % p.length], n)
      const list = edgeUses.get(k)
      if (list) list.push([f, c])
      else edgeUses.set(k, [[f, c]])
    }
  })
  const cornerParent = new Int32Array(corners).map((_, i) => i)
  const polyParent = new Int32Array(mesh.polys.length).map((_, i) => i)
  for (const [k, uses] of edgeUses) {
    if (uses.length !== 2 || seamSet.has(k)) continue
    const [[f, c], [g, d]] = uses
    const p = mesh.polys[f]
    const q = mesh.polys[g]
    union(polyParent, f, g)
    // Edge (p[c], p[c+1]) in f matches (q[d], q[d+1]) in g with opposite direction when wound consistently.
    const a0 = polyStart[f] + c
    const a1 = polyStart[f] + ((c + 1) % p.length)
    const b0 = polyStart[g] + d
    const b1 = polyStart[g] + ((d + 1) % q.length)
    if (p[c] === q[(d + 1) % q.length]) {
      union(cornerParent, a0, b1)
      union(cornerParent, a1, b0)
    } else {
      union(cornerParent, a0, b0)
      union(cornerParent, a1, b1)
    }
  }
  const cornerWedge = new Int32Array(corners)
  const rootId = new Map<number, number>()
  const wedgeVertList: number[] = []
  mesh.polys.forEach((p, f) => {
    for (let c = 0; c < p.length; c++) {
      const r = find(cornerParent, polyStart[f] + c)
      let id = rootId.get(r)
      if (id === undefined) {
        id = wedgeVertList.length
        rootId.set(r, id)
        wedgeVertList.push(p[c])
      }
      cornerWedge[polyStart[f] + c] = id
    }
  })

  const islandOf = new Map<number, number>()
  const polyIsland = new Int32Array(mesh.polys.length)
  const charts: UvChart[] = []
  mesh.polys.forEach((_, f) => {
    const r = find(polyParent, f)
    let id = islandOf.get(r)
    if (id === undefined) {
      id = charts.length
      islandOf.set(r, id)
      charts.push({ polys: [], wedges: [], verts: [], tris: new Int32Array(0), triPoly: new Int32Array(0), boundary: new Uint8Array(0) })
    }
    polyIsland[f] = id
    charts[id].polys.push(f)
  })

  for (const chart of charts) {
    const local = new Map<number, number>()
    const tris: number[] = []
    const triPoly: number[] = []
    const lv = (w: number) => {
      let i = local.get(w)
      if (i === undefined) {
        i = chart.wedges.length
        local.set(w, i)
        chart.wedges.push(w)
        chart.verts.push(wedgeVertList[w])
      }
      return i
    }
    for (const f of chart.polys) {
      const p = mesh.polys[f]
      const w = Array.from({ length: p.length }, (_, c) => lv(cornerWedge[polyStart[f] + c]))
      if (p.length === 3) {
        tris.push(w[0], w[1], w[2])
        triPoly.push(f)
      } else {
        // Blender splits a quad along its shorter diagonal, with a tiny bias toward 1-3 on ties.
        const fac = dist3(pos, p[0], p[2]) * (1 + 1e-6) - dist3(pos, p[1], p[3])
        if (fac <= 0) tris.push(w[0], w[1], w[2], w[0], w[2], w[3])
        else tris.push(w[0], w[1], w[3], w[1], w[2], w[3])
        triPoly.push(f, f)
      }
    }
    chart.tris = Int32Array.from(tris)
    chart.triPoly = Int32Array.from(triPoly)
    const nv = chart.wedges.length
    const count = new Map<number, number>()
    for (let t = 0; t < tris.length; t += 3) {
      for (let c = 0; c < 3; c++) {
        const k = edgeKey(tris[t + c], tris[t + ((c + 1) % 3)], nv)
        count.set(k, (count.get(k) ?? 0) + 1)
      }
    }
    chart.boundary = new Uint8Array(nv)
    for (const [k, c] of count) {
      if (c !== 1) continue
      chart.boundary[Math.floor(k / nv)] = 1
      chart.boundary[k % nv] = 1
    }
  }
  return { cornerWedge, polyStart, wedgeVert: Int32Array.from(wedgeVertList), wedgeCount: wedgeVertList.length, polyIsland, charts, seamCount: seamSet.size }
}
