/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab
 */
/**
 * The three unwrap solvers Blender ships, on one triangulated chart. Pure and deterministic.
 *
 * - LSCM: Levy et al. 2002 in Blender's angle-based form: per triangle, v3 - v1 = (sin a2 / sin a3)
 *   R(a1) (v2 - v1), least squares, two pinned vertices picked at the extremes of the longest axis.
 * - ABF: Sheffer et al. 2005 (ABF++). Newton iterations on the corner angles with triangle, planarity,
 *   and wheel (sine) constraints until converged, then the LSCM step above on those angles.
 * - SLIM: Rabinovich et al. 2017 on the symmetric Dirichlet energy: mean-value Tutte embedding inside
 *   a circle, then reweighted local/global iterations with a flip-free backtracking line search.
 */
/** Solves A x = b in place by Gaussian elimination with partial pivoting. Returns null when singular. */
export declare function solveDense(A: Float64Array, b: Float64Array, n: number): Float64Array | null;
/** Cholesky solve for a symmetric positive definite matrix. Falls back to pivoting on failure. */
export declare function solveSpd(A: Float64Array, b: Float64Array, n: number): Float64Array | null;
export interface ChartGeom {
    /** Local vertex positions, xyz interleaved. */
    pos: Float64Array;
    tris: Int32Array;
    boundary: Uint8Array;
}
/** The three corner angles of every triangle, in 3D. */
export declare function triangleAngles(g: ChartGeom): Float64Array;
/** Blender's fallback pins: the extreme vertices along the axis with the longest extent. */
export declare function extremaPins(pos: Float64Array): [number, number];
/**
 * Angle-based LSCM exactly as Blender's parametrizer writes it: each triangle is rotated so the
 * corner with the largest sine is v3, then v3 - v1 = (sin a2 / sin a3) R(a1) (v2 - v1) in least squares.
 */
export declare function lscm(nv: number, tris: Int32Array, angles: Float64Array, pins: readonly [number, number]): Float64Array;
export interface AbfResult {
    angles: Float64Array;
    iterations: number;
    converged: boolean;
}
/**
 * ABF++ on one chart. Returns the flattened corner angles, or converged=false when Blender would
 * give up (20 Newton steps or a singular system) and fall back to plain LSCM.
 */
export declare function abf(g: ChartGeom): AbfResult;
/** Boundary loops in triangle winding order, longest (by 3D length) first. */
export declare function boundaryLoops(g: ChartGeom): number[][];
/** Mean-value (Floater) Tutte embedding with the outer boundary on a unit circle by arc length. */
export declare function mvcCircle(g: ChartGeom): Float64Array;
/** Closed-form 2x2 SVD: J = R(phi) diag(s1, s2) R(theta); s2 < 0 when J flips orientation. */
export declare function svd2(a: number, b: number, c: number, d: number): {
    s1: number;
    s2: number;
    phi: number;
    rot: number;
};
export interface SlimState {
    uv: Float64Array;
    energy: number;
}
interface SlimPre {
    n: number;
    T: number;
    area: Float64Array;
    /** Per triangle: Dx and Dy coefficients over its three vertices. */
    dx: Float64Array;
    dy: Float64Array;
    tris: Int32Array;
}
/** Area-weighted symmetric Dirichlet energy; Infinity once any triangle flips. */
export declare function symmetricDirichlet(p: SlimPre, uv: Float64Array): number;
/**
 * SLIM iterates, computed lazily and kept: at(0) is the mean-value circle embedding, at(k) the
 * result after k iterations. Stepping a slider by one iteration costs one solve.
 */
export declare class SlimRun {
    private readonly pre;
    private state;
    private readonly steps;
    constructor(g: ChartGeom);
    at(k: number): Float64Array;
    /** Symmetric Dirichlet energy after k iterations, per unit of surface area (4 at an isometry). */
    energyAt(k: number): number;
}
export {};
