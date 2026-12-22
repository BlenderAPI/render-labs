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
import { UV_MESH_IDS, UV_SEAM_MODES, type UvCharts, type UvMesh, type UvMeshId, type UvSeamMode } from './uvUnwrapMesh.ts';
export { UV_MESH_IDS, UV_SEAM_MODES, type UvMeshId, type UvSeamMode };
export type UvSolver = 'abf' | 'lscm' | 'slim';
export type UvOverlay = 'angle' | 'area' | 'checker';
export type UvTexSize = 512 | 1024 | 2048 | 4096;
export type UvPresetId = 'box-trap' | 'cube' | 'cylinder' | 'cup' | 'dome';
export declare const UV_SOLVERS: readonly UvSolver[];
export declare const UV_OVERLAYS: readonly UvOverlay[];
export declare const UV_TEX_SIZES: readonly UvTexSize[];
export declare const UV_SEED = 4325;
export declare const SLIM_MAX_ITER = 20;
export declare const UV_LIMITS: {
    readonly slimIterations: {
        readonly min: 0;
        readonly max: 20;
    };
    readonly zScale: {
        readonly min: 1;
        readonly max: 4;
    };
    readonly margin: {
        readonly min: 0;
        readonly max: 0.032;
    };
};
/** Blender RNA identifiers for the three solvers. */
export declare const SOLVER_METHOD: Record<UvSolver, 'ANGLE_BASED' | 'CONFORMAL' | 'MINIMUM_STRETCH'>;
export interface UvState {
    preset: UvPresetId | null;
    mesh: UvMeshId;
    solver: UvSolver;
    slimIterations: number;
    seams: UvSeamMode;
    overlay: UvOverlay;
    applyScale: boolean;
    zScale: number;
    margin: number;
    texSize: UvTexSize;
}
export interface UvPreset {
    id: UvPresetId;
    label: string;
    chip: string;
    state: Omit<UvState, 'preset' | 'overlay' | 'texSize' | 'margin'>;
}
export declare const UV_PRESETS: readonly UvPreset[];
export declare const UV_PRESET_IDS: UvPresetId[];
export declare const DEFAULT_UV_STATE: UvState;
export declare function applyPreset(prev: UvState, id: UvPresetId): UvState;
/** Clamp hostile or partial input into a valid state. */
export declare function normalizeUvState(input: unknown): UvState;
export interface UnwrapResult {
    mesh: UvMesh;
    charts: UvCharts;
    /** Per-chart UVs in chart-local vertex order, scaled so UV area equals the unwrapped 3D area. */
    chartUv: Float64Array[];
    seams: [number, number][];
    /** ABF fell back to LSCM on at least one chart (Blender's 20-iteration limit). */
    abfFallback: boolean;
    abfIterations: number;
}
/** Geometry the unwrapper sees: local coordinates until the scale is applied. */
export declare const unwrapScale: (s: Pick<UvState, "applyScale" | "zScale">) => number;
export declare function unwrap(s: Pick<UvState, 'mesh' | 'seams' | 'solver' | 'slimIterations' | 'applyScale' | 'zScale'>): UnwrapResult;
export interface PackedIsland {
    chart: number;
    /** Rotation applied (radians), then offset, then the global scale. */
    angle: number;
    x: number;
    y: number;
    w: number;
    h: number;
    area: number;
}
export interface PackResult {
    /** UV per wedge in the 0..1 tile. */
    uv: Float64Array;
    islands: PackedIsland[];
    scale: number;
    /** Share of the tile covered by islands. */
    efficiency: number;
}
/**
 * Pack islands into the 0..1 tile: rotate each to its smallest box, sort by height, shelf-pack with
 * every island padded by `margin` on each side (Blender's Fraction margin: the gap between islands
 * is twice the margin), and scale everything uniformly as large as fits.
 */
export declare function packIslands(r: UnwrapResult, margin: number): PackResult;
/** Blender's UV Editor angle stretch for one corner: 1 - (1 - |uv angle - 3D angle| / pi)^2. */
export declare const angleStretch: (angle3d: number, angleUv: number) => number;
/** Blender's area stretch: 1 - min(r, 1/r) with r = (uv area / 3D area) normalized by the totals. */
export declare function areaStretch(uvArea: number, area3d: number, totalRatio: number): number;
export interface UvMetrics {
    /** Per polygon corner (flattened like cornerWedge): angle stretch 0..1. */
    cornerAngle: Float64Array;
    /** Per polygon: area stretch 0..1. */
    polyArea: Float64Array;
    angleMean: number;
    angleMax: number;
    areaMean: number;
    areaMax: number;
    /** Triangles with a flipped (mirrored) UV orientation. */
    flipped: number;
    /** Share of covered UV texels claimed by two or more triangles. */
    overlap: number;
    meshVerts: number;
    uvVerts: number;
    islands: number;
    seams: number;
    /** Sum of angle deficits over all interior mesh vertices, radians (discrete Gaussian curvature). */
    curvature: number;
    /** Angle deficit at vertices left inside an island: zero means every island can flatten exactly. */
    trapped: number;
}
/** Rasterize UV triangles on a grid and count texels covered more than once. */
export declare function overlapShare(r: UnwrapResult, uv: Float64Array, res?: number): number;
export declare function uvMetrics(r: UnwrapResult, uv: Float64Array, world: Float64Array): UvMetrics;
/** Texel stretch of one polygon on the world surface: singular values of world -> UV, normalized to the mesh average. */
export declare function faceStretch(r: UnwrapResult, uv: Float64Array, world: Float64Array, f: number, densityNorm: number): {
    aspect: number;
    density: number;
};
export interface UvResult {
    state: UvState;
    unwrapped: UnwrapResult;
    packed: PackResult;
    /** World-space positions: local times the object scale (1, 1, z). */
    world: Float64Array;
    metrics: UvMetrics;
    /** Gap between neighboring islands, texels (twice the per-island padding). */
    gutterPx: number;
    /** Padding every island owns on each side, texels. */
    paddingPx: number;
    /** Deepest mip level at which every island keeps at least one texel of its own padding; -1 when none. */
    safeMip: number;
    safeMipSize: number;
    /** GPU vertices added by UV seams (each split vertex is duplicated in the vertex buffer). */
    splitVerts: number;
    /** Multiplies packed UV lengths into world-relative units so the mesh-average texel density is 1. */
    densityNorm: number;
    /** Non-uniform object scale that the unwrapper never saw. */
    scaleTrap: boolean;
}
export declare function safeMipLevel(margin: number, size: number): number;
export declare function computeUv(input: UvState): UvResult;
export declare function fmtNum(x: number, d?: number): string;
export declare const fmtPct: (x: number, d?: number) => string;
export declare const fmtDeg: (rad: number) => string;
export declare const fmtTex: (n: UvTexSize) => string;
export declare const SOLVER_LABEL: Record<UvSolver, string>;
export declare const SOLVER_SHORT: Record<UvSolver, string>;
export declare const SEAM_LABEL: Record<UvSeamMode, string>;
export declare const MESH_LABEL: Record<UvMeshId, string>;
/** What each seam mode cuts, per mesh. */
export declare const SEAM_NOTE: Record<UvMeshId, Record<UvSeamMode, string>>;
export declare function uvSummary(r: UvResult): string;
export declare const uvObjectName: (s: Pick<UvState, "mesh">) => string;
/**
 * A runnable Blender 5.3.1 script: builds the mesh, sets the object scale, marks the seams, applies
 * the scale when asked, unwraps with the chosen method, and packs with a Fraction margin.
 */
export declare function buildUvBpyScript(input: unknown): string;
