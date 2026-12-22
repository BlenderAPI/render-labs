/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab
 */
/**
 * Deterministic BVH engine for the BVH construction and traversal lab.
 *
 * Educational model, not a renderer measurement: scenes are 2D triangles drawn on the
 * canvas, each extruded into a prism with a fixed height so every split can be scored
 * twice. The 2D perimeter is the analog of surface area for 2D rays (the chance that a
 * random line crosses a convex region is proportional to its perimeter), and the 3D box
 * surface area is the measure a production builder uses.
 *
 * Layout follows the compact index-pool style: one flat node pool with capacity 2N - 1,
 * children allocated in pairs (right = left + 1), and leaves referencing a contiguous
 * slice of a primitive index array.
 */
export declare const BVH_LAB_SEED = 4302;
export declare const WORLD_W = 640;
export declare const WORLD_H = 360;
export declare const GRID_COLS = 32;
export declare const GRID_ROWS = 18;
export declare const LEAF_MAX_PRIMS = 2;
export declare const MAX_DEPTH = 12;
export declare const COST_TRAV = 1;
export declare const COST_ISECT = 1;
export declare const NODE_BYTES = 32;
export type Axis = 'x' | 'y';
export type BuildStrategy = 'sah' | 'midpoint';
export type TraversalStrategy = BuildStrategy | 'flat';
export type CostMeasure = 'perimeter2d' | 'surface3d';
export type BinCount = 8 | 16;
export type SceneId = 'clustered' | 'diagonal' | 'uniform';
export interface Vec2 {
    readonly x: number;
    readonly y: number;
}
export interface Aabb {
    readonly minX: number;
    readonly minY: number;
    readonly minZ: number;
    readonly maxX: number;
    readonly maxY: number;
    readonly maxZ: number;
}
export interface Tri {
    readonly id: number;
    readonly a: Vec2;
    readonly b: Vec2;
    readonly c: Vec2;
    readonly bounds: Aabb;
    readonly cx: number;
    readonly cy: number;
}
export interface Scene {
    readonly id: SceneId;
    readonly label: string;
    readonly blurb: string;
    readonly tris: readonly Tri[];
    readonly defaultOrigin: Vec2;
    readonly defaultTarget: Vec2;
}
export declare const SCENES: Readonly<Record<SceneId, Scene>>;
export declare const SCENE_ORDER: readonly SceneId[];
export declare function unionAabb(a: Aabb, b: Aabb): Aabb;
export declare function isEmptyAabb(b: Aabb): boolean;
export declare function boundsOf(tris: readonly Tri[], ids: readonly number[]): Aabb;
/** 2D perimeter of the box footprint, the surface-area analog for rays confined to the plane. */
export declare function perimeter2d(b: Aabb): number;
/** Full 3D box surface area of the extruded prism bounds. */
export declare function surfaceArea3d(b: Aabb): number;
export declare function measureOf(measure: CostMeasure, b: Aabb): number;
export declare function area2d(b: Aabb): number;
export declare function overlap2d(a: Aabb, b: Aabb): Aabb | null;
export interface CostTerms {
    readonly saL: number;
    readonly saR: number;
    readonly saP: number;
    readonly cost: number;
}
/** C = C_trav + (N_L * SA_L + N_R * SA_R) / SA_P * C_isect */
export declare function sahCost(nL: number, saL: number, nR: number, saR: number, saP: number): number;
export declare function leafCost(primCount: number): number;
export interface PartitionEval {
    readonly axis: Axis;
    readonly position: number;
    readonly rule: 'binned-sah' | 'node-midpoint' | 'centroid-midpoint';
    readonly plane: number | null;
    readonly leftIds: readonly number[];
    readonly rightIds: readonly number[];
    readonly leftBounds: Aabb;
    readonly rightBounds: Aabb;
    readonly perimeter: CostTerms;
    readonly surface: CostTerms;
}
export declare function costIn(measure: CostMeasure, p: {
    readonly perimeter: CostTerms;
    readonly surface: CostTerms;
}): CostTerms;
/** Midpoint split: halve the node box on its longest axis, partition by centroid. Falls back to the centroid-bounds midpoint when one side would be empty. */
export declare function midpointPartition(tris: readonly Tri[], ids: readonly number[], bounds: Aabb): PartitionEval | null;
export interface BinStat {
    readonly index: number;
    readonly count: number;
    readonly bounds: Aabb;
}
export interface SplitCandidate {
    readonly axis: Axis;
    readonly plane: number;
    readonly position: number;
    readonly leftCount: number;
    readonly rightCount: number;
    readonly leftBounds: Aabb;
    readonly rightBounds: Aabb;
    readonly empty: boolean;
    readonly perimeter: CostTerms;
    readonly surface: CostTerms;
}
export interface AxisBins {
    readonly axis: Axis;
    readonly centroidMin: number;
    readonly centroidMax: number;
    readonly degenerate: boolean;
    readonly bins: readonly BinStat[];
    readonly candidates: readonly SplitCandidate[];
}
export interface SahWorkbench {
    readonly binCount: BinCount;
    readonly x: AxisBins;
    readonly y: AxisBins;
}
export declare function binnedSah(tris: readonly Tri[], ids: readonly number[], parent: Aabb, binCount: BinCount): SahWorkbench;
export declare function bestCandidate(wb: SahWorkbench, measure: CostMeasure): SplitCandidate | null;
export interface FlatNode {
    readonly index: number;
    readonly depth: number;
    readonly parent: number;
    readonly bounds: Aabb;
    readonly isLeaf: boolean;
    /** Index of the left child; the right child is always leftChild + 1. -1 for leaves. */
    readonly leftChild: number;
    /** Start of this node's slice in the primitive index pool (subtree range for interior nodes). */
    readonly firstPrimIdx: number;
    /** Stored primitive count: the leaf size, or 0 for interior nodes, as in the packed layout. */
    readonly primCount: number;
    readonly subtreePrimCount: number;
    readonly splitAxis: Axis | null;
    readonly splitPos: number | null;
    /** Sibling overlap area / node area in 2D. 0 for leaves. */
    readonly overlapRatio: number;
    readonly stepIndex: number;
}
export type LeafReason = 'leaf-size' | 'max-depth' | 'degenerate';
export interface BuildStep {
    readonly index: number;
    readonly nodeIndex: number;
    readonly depth: number;
    readonly parent: number;
    readonly bounds: Aabb;
    readonly primIds: readonly number[];
    readonly decision: 'split' | 'leaf';
    readonly leafReason: LeafReason | null;
    readonly chosen: PartitionEval | null;
    readonly midpoint: PartitionEval | null;
    readonly sahBest: PartitionEval | null;
    readonly workbench: SahWorkbench | null;
    readonly leafCost: number;
}
export interface Bvh {
    readonly strategy: BuildStrategy;
    readonly measure: CostMeasure;
    readonly binCount: BinCount;
    readonly scene: Scene;
    readonly nodes: readonly FlatNode[];
    readonly primIdx: readonly number[];
    readonly poolCapacity: number;
    readonly steps: readonly BuildStep[];
    readonly firstSahWinStep: number | null;
}
export declare function buildBvh(scene: Scene, strategy: BuildStrategy, binCount: BinCount, measure: CostMeasure): Bvh;
export interface Ray {
    readonly ox: number;
    readonly oy: number;
    readonly dx: number;
    readonly dy: number;
}
export declare function makeRay(origin: Vec2, target: Vec2): Ray;
export interface SlabInterval {
    readonly tNear: number;
    readonly tFar: number;
}
/** Kay-Kajiya slab test on the 2D footprint. Returns the entry/exit interval or null on a miss. */
export declare function slabTest(ray: Ray, b: Aabb): SlabInterval | null;
/** First parametric distance where the ray crosses the triangle boundary. */
export declare function intersectTri(ray: Ray, tri: Tri): number | null;
export type NodeVisitState = 'entered' | 'missed' | 'culled';
export type TraceEvent = {
    readonly kind: 'slab';
    readonly node: number;
    readonly hit: boolean;
    readonly tNear: number;
    readonly tFar: number;
    readonly stack: readonly number[];
}
/** `pop`: a stack entry popped after a closer hit was found (no box test). `child`: a child box hit beyond the closest hit (one box test, never pushed). */
 | {
    readonly kind: 'cull';
    readonly via: 'pop' | 'child';
    readonly node: number;
    readonly tNear: number;
    readonly closestT: number;
    readonly stack: readonly number[];
} | {
    readonly kind: 'leaf';
    readonly node: number;
    readonly tests: number;
    readonly closestT: number | null;
    readonly closestTri: number | null;
    readonly stack: readonly number[];
};
export interface TraceResult {
    readonly aabbVisits: number;
    readonly triTests: number;
    readonly closestT: number | null;
    readonly closestTri: number | null;
    readonly nodeState: ReadonlyMap<number, NodeVisitState>;
    readonly testedTris: ReadonlySet<number>;
    readonly events: readonly TraceEvent[];
    readonly maxStackDepth: number;
}
/**
 * Ordered stack traversal: test both children, push the farther hit first so the nearer
 * child pops next (the left child wins a tie), and cull any popped entry whose tNear is beyond
 * the closest hit so far.
 * One AABB visit = one slab test.
 */
export declare function traverseBvh(bvh: Bvh, ray: Ray, recordEvents?: boolean): TraceResult;
/** Flat O(N) scan: zero boxes, every triangle tested. Doubles as the brute-force oracle. */
export declare function traverseFlat(scene: Scene, ray: Ray): TraceResult;
export interface ChildTest {
    readonly node: number;
    readonly outcome: 'hit' | 'miss' | 'cull';
    /** Raw slab entry and exit; NaN on a miss. */
    readonly tNear: number;
    readonly tFar: number;
}
/** One iteration of the traversal loop: the initial root test, or one pop and what it led to. */
export type LoopStep = {
    readonly kind: 'root';
    readonly node: number;
    readonly hit: boolean;
    readonly tNear: number;
    readonly tFar: number;
    readonly stack: readonly number[];
} | {
    readonly kind: 'cull';
    readonly node: number;
    readonly tNear: number;
    readonly closestT: number;
    readonly stack: readonly number[];
} | {
    readonly kind: 'leaf';
    readonly node: number;
    readonly tests: number;
    readonly closestT: number | null;
    readonly closestTri: number | null;
    readonly stack: readonly number[];
} | {
    readonly kind: 'interior';
    readonly node: number;
    readonly children: readonly [ChildTest, ChildTest];
    /** Push order: the farther hit first, so the nearer child sits on top and pops next. */
    readonly pushed: readonly number[];
    readonly stack: readonly number[];
};
/** Regroups a recorded trace into loop iterations, the granularity of the IntersectBVH loop. */
export declare function loopSteps(bvh: Bvh, trace: TraceResult): readonly LoopStep[];
export type ReplayNodeState = NodeVisitState | 'queued';
export interface ReplayState {
    readonly nodeState: ReadonlyMap<number, ReplayNodeState>;
    readonly testedTris: ReadonlySet<number>;
    readonly aabbVisits: number;
    readonly triTests: number;
    readonly closestT: number | null;
    readonly closestTri: number | null;
    /** Entry distance stored with each pushed node, max(tNear, 0). */
    readonly pushT: ReadonlyMap<number, number>;
}
/** Replays loop steps 0..upto. At the final step this reproduces traverseBvh's counters and node states exactly. */
export declare function replayLoop(bvh: Bvh, steps: readonly LoopStep[], upto: number): ReplayState;
export interface BundleCell {
    readonly col: number;
    readonly row: number;
    readonly target: Vec2;
    readonly aabbVisits: number;
    readonly triTests: number;
    readonly hit: boolean;
}
export interface BundleStats {
    readonly cells: readonly BundleCell[];
    readonly meanVisits: number;
    readonly p95Visits: number;
    readonly maxVisits: number;
    readonly meanTriTests: number;
    readonly p95TriTests: number;
    readonly maxTriTests: number;
    readonly hitRate: number;
}
export declare function percentile(values: readonly number[], p: number): number;
export declare function cellCenter(col: number, row: number): Vec2;
/** Fan of GRID_COLS x GRID_ROWS rays from the origin, one aimed through the center of each viewport cell. */
export declare function rayBundle(origin: Vec2, trace: (ray: Ray) => TraceResult): BundleStats;
export interface OverlapRegion {
    readonly node: number;
    readonly rect: Aabb;
    readonly area: number;
}
export declare function largestSiblingOverlap(bvh: Bvh): OverlapRegion | null;
/** The bundle ray that misses every triangle yet still pays the most box tests. */
export declare function costliestMiss(bundle: BundleStats): BundleCell | null;
export declare function deepestNodeAt(bvh: Bvh, p: Vec2): number;
export interface NodeMemoryField {
    readonly offset: number;
    readonly size: number;
    readonly name: string;
    readonly value: string;
}
/** 32-byte node: float3 aabbMin, uint leftFirst, float3 aabbMax, uint primCount. */
export declare function nodeMemoryLayout(node: FlatNode): readonly NodeMemoryField[];
export declare const CACHE_LINE_BYTES = 64;
/** Pool slot of node `index`. Skipping slot 1 moves every child pair (always allocated at odd indices) onto an even slot. */
export declare function nodeSlot(index: number, skipSlot1: boolean): number;
export interface CacheLineReport {
    readonly pairs: number;
    readonly pairsInOneLine: number;
    readonly slotsReserved: number;
}
/** How many child pairs (left, left + 1) land in a single 64-byte line, assuming a 64-byte-aligned pool. */
export declare function cacheLineReport(bvh: Bvh, skipSlot1: boolean): CacheLineReport;
export interface SceneScore {
    readonly scene: SceneId;
    readonly sahMean: number;
    readonly midMean: number;
    /** (SAH - Midpoint) / Midpoint mean box visits; negative means SAH tests fewer boxes. */
    readonly delta: number;
}
/** SAH vs Midpoint mean box visits over the 32x18 bundle from each scene's default origin. */
export declare function sceneScoreboard(binCount: BinCount, measure: CostMeasure): readonly SceneScore[];
