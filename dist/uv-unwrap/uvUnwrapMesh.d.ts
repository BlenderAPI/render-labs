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
export type UvMeshId = 'cube' | 'cylinder' | 'cup' | 'dome';
export type UvSeamMode = 'clean' | 'few' | 'split';
export declare const UV_MESH_IDS: readonly UvMeshId[];
export declare const UV_SEAM_MODES: readonly UvSeamMode[];
/** Mesh resolution shared with the generated script. */
export declare const MESH_SPEC: {
    readonly cube: {
        readonly half: 1;
        readonly cells: 2;
    };
    readonly cylinder: {
        readonly segments: 16;
        readonly rings: 2;
        readonly radius: 1;
        readonly z0: -1;
        readonly z1: 1;
    };
    readonly cup: {
        readonly segments: 16;
        readonly rings: 3;
        readonly r0: 0.55;
        readonly r1: 1;
        readonly z0: -0.8;
        readonly z1: 0.8;
    };
    readonly dome: {
        readonly segments: 16;
        readonly rings: 6;
        readonly stepDeg: 15;
        readonly reliefRings: 3;
    };
};
export interface UvMesh {
    id: UvMeshId;
    /** Local positions, xyz interleaved, before any object scale. */
    pos: Float64Array;
    polys: readonly (readonly number[])[];
    /** Unique edges (a < b) in first-use order. */
    edges: readonly (readonly [number, number])[];
}
export declare function buildMesh(id: UvMeshId): UvMesh;
/** Object scale (1, 1, z) applied to local positions. */
export declare function scaledPositions(pos: Float64Array, zScale: number): Float64Array;
/** Seam edges for a mesh and seam mode, as (a < b) vertex pairs in edge order. */
export declare function seamEdges(mesh: UvMesh, mode: UvSeamMode): [number, number][];
export interface UvChart {
    /** Polygons of this island, as mesh polygon indices. */
    polys: number[];
    /** Chart vertices: the wedge id of each local vertex. */
    wedges: number[];
    /** Mesh vertex of each local vertex. */
    verts: number[];
    /** Triangles in local vertex indices (quads split the way Blender's unwrapper splits them). */
    tris: Int32Array;
    /** Mesh polygon of each triangle. */
    triPoly: Int32Array;
    boundary: Uint8Array;
}
export interface UvCharts {
    /** Wedge (UV vertex) of each polygon corner, flattened in polygon order. */
    cornerWedge: Int32Array;
    /** Offset of each polygon's first corner in cornerWedge. */
    polyStart: Int32Array;
    wedgeVert: Int32Array;
    wedgeCount: number;
    /** Island of each polygon. */
    polyIsland: Int32Array;
    charts: UvChart[];
    seamCount: number;
}
/**
 * Split seams into UV vertices (wedges) and islands, then triangulate each island. `pos` is the
 * geometry the unwrapper sees: local coordinates, or scaled ones once the scale is applied.
 */
export declare function buildCharts(mesh: UvMesh, seams: readonly (readonly [number, number])[], pos: Float64Array): UvCharts;
