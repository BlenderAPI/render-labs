/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab
 */
/**
 * Physics for the Fresnel & Microfacet GGX BRDF Explorer.
 *
 * Pure and DOM-free, so the server render and the browser agree bit for bit: exact dielectric and
 * conductor Fresnel (s, p, unpolarized), Schlick and the F82 edge tint, GGX and Beckmann normal
 * distributions, Smith height-correlated masking-shadowing, the white-furnace directional albedo by a
 * deterministic VNDF quadrature, the V-groove cross-section, and the Blender 5.x bpy script.
 */
import { MEASURED_CONDUCTORS, type Rgb } from './pbrOpticalConstants.ts';
export type { Rgb };
/** Rec.709 luminance weights, used to fold R, G, B reflectance into one lobe and one readout. */
export declare const LUMA: Rgb;
export declare const luma: (c: Rgb) => number;
export type DielectricId = 'water' | 'crown-glass' | 'plastic' | 'diamond' | 'custom';
export type ConductorId = 'gold' | 'copper' | 'silver' | 'aluminum' | 'chrome' | 'titanium';
export type FgxMaterialId = DielectricId | ConductorId;
export interface DielectricPreset {
    readonly kind: 'dielectric';
    readonly id: DielectricId;
    readonly label: string;
    readonly chip: string;
    readonly ior: number;
    /** Principled Base Color, linear Rec.709. Clear materials use it as the transmission tint. */
    readonly base: Rgb;
    readonly transmission: 0 | 1;
}
export interface ConductorPreset {
    readonly kind: 'conductor';
    readonly id: ConductorId;
    readonly label: string;
    readonly chip: string;
    /** Key into the measured optical constants shared with the PBR material database. */
    readonly nkKey: keyof typeof MEASURED_CONDUCTORS;
}
export declare const DIELECTRICS: readonly DielectricPreset[];
export declare const CONDUCTORS: readonly ConductorPreset[];
export declare const MATERIAL_IDS: readonly FgxMaterialId[];
export declare const FGX_LIMITS: {
    readonly ior: {
        readonly min: 1;
        readonly max: 2.6;
    };
    readonly roughness: {
        readonly min: 0.04;
        readonly max: 1;
    };
    readonly theta: {
        readonly min: 5;
        readonly max: 85;
    };
};
export type GgxMode = 'single' | 'multi' | 'split';
export type ConductorFresnel = 'PHYSICAL_CONDUCTOR' | 'F82';
export declare const GGX_MODES: readonly GgxMode[];
export declare const CONDUCTOR_FRESNEL_TYPES: readonly ConductorFresnel[];
export interface FgxState {
    readonly material: FgxMaterialId;
    readonly customIor: number;
    readonly roughness: number;
    readonly thetaDeg: number;
    readonly mode: GgxMode;
    readonly schlick: boolean;
    readonly polarized: boolean;
    readonly beckmann: boolean;
    readonly conductorFresnel: ConductorFresnel;
}
export declare const DEFAULT_FGX_STATE: FgxState;
/** Clamp and sanitize any input (URL, storage, hostile tests) into a valid state. */
export declare function normalizeFgxState(input: unknown): FgxState;
export interface ResolvedMaterial {
    readonly kind: 'dielectric' | 'conductor';
    readonly id: FgxMaterialId;
    readonly label: string;
    /** Real part per channel. Dielectrics repeat their IOR. */
    readonly n: Rgb;
    /** Extinction per channel. Zero for dielectrics. */
    readonly k: Rgb;
    readonly f0: Rgb;
    readonly base: Rgb;
    readonly transmission: 0 | 1;
    /** Blender F82 Edge Tint (exact reflectance at cos = 1/7 over Schlick there). Conductors only. */
    readonly edgeTint: Rgb | null;
    readonly dataset: string | null;
}
export declare function resolveMaterial(id: FgxMaterialId, customIor?: number): ResolvedMaterial;
export interface Polarized {
    readonly s: number;
    readonly p: number;
    readonly avg: number;
}
/** Normal-incidence reflectance of a dielectric in air. */
export declare const f0Dielectric: (n: number) => number;
/** Normal-incidence reflectance of a conductor with complex index n + ik. */
export declare const f0Conductor: (n: number, k: number) => number;
/**
 * Exact Fresnel reflectance from air into a dielectric of index n, split into s and p polarization.
 * n = 1 means no interface, so nothing reflects at any angle.
 */
export declare function fresnelDielectric(cosI: number, n: number): Polarized;
/** Exact Fresnel reflectance from air onto a conductor with complex index n + ik, s and p polarization. */
export declare function fresnelConductor(cosI: number, n: number, k: number): Polarized;
export declare function fresnelRgb(m: ResolvedMaterial, cosI: number): readonly [Polarized, Polarized, Polarized];
export declare const schlick: (f0: number, cosI: number) => number;
/** Brewster's angle from air: tan(theta_B) = n2 / n1, where p-polarized reflectance vanishes. */
export declare const brewsterDeg: (n: number) => number;
/** Cycles evaluates the F82 edge tint at cos(theta) = 1/7, theta = 81.79 degrees. */
export declare const F82_COS: number;
export declare const F82_DEG: number;
/** Blender Edge Tint for one channel: exact conductor reflectance at cos = 1/7 over Schlick's value there. */
export declare const f82EdgeTint: (n: number, k: number) => number;
/** The F82-Tint curve Cycles uses for Metallic BSDF in F82 mode: Schlick minus b * cos * (1 - cos)^6. */
export declare function f82Model(f0: number, tint: number, cosI: number): number;
export interface FresnelSeries {
    readonly deg: readonly number[];
    /** [channel][sample] */
    readonly avg: readonly (readonly number[])[];
    readonly s: readonly (readonly number[])[];
    readonly p: readonly (readonly number[])[];
    readonly schlick: readonly (readonly number[])[];
}
/** Sample R(theta) from 0 to 90 degrees. Dielectrics fill all three channels with the same curve. */
export declare function fresnelSeries(m: ResolvedMaterial, stepDeg?: number): FresnelSeries;
export interface SchlickError {
    /** Largest |Schlick - exact| in percentage points. */
    readonly pp: number;
    /** Schlick minus exact at the peak, in percentage points (negative: Schlick reads too dark). */
    readonly signedPp: number;
    readonly deg: number;
    readonly channel: 0 | 1 | 2;
}
export declare function maxSchlickError(m: ResolvedMaterial, stepDeg?: number): SchlickError;
export interface EdgeDip {
    readonly tint: Rgb;
    readonly exact: Rgb;
    readonly schlick: Rgb;
    /** Largest Schlick minus exact at 81.79 degrees, in percentage points. */
    readonly dipPp: number;
    readonly channel: 0 | 1 | 2;
}
export declare function f82EdgeDip(m: ResolvedMaterial): EdgeDip | null;
export type NdfKind = 'ggx' | 'beckmann';
/** Cycles squares the artist roughness: alpha = r^2. */
export declare const alphaFromRoughness: (r: number) => number;
/** Normal distribution D(h) for a microfacet normal at cos(theta_h) from the macro normal. */
export declare function ndf(kind: NdfKind, cosH: number, alpha: number): number;
/** Smith Lambda for a direction at cos(theta) from the macro normal. */
export declare function smithLambda(kind: NdfKind, cos: number, alpha: number): number;
export declare const smithG1: (kind: NdfKind, cos: number, alpha: number) => number;
/** Height-correlated Smith masking-shadowing: 1 / (1 + Lambda(l) + Lambda(v)). */
export declare const smithG2: (kind: NdfKind, cosL: number, cosV: number, alpha: number) => number;
/** Gauss-Legendre nodes and weights on [-1, 1] by Newton iteration on P_n. */
export declare function gaussLegendre(n: number): {
    x: Float64Array;
    w: Float64Array;
};
/**
 * Projected area of the microfacets, the integral of D(h) cos(theta_h) over the hemisphere. Equals 1
 * for any valid NDF. The substitution tan(theta) = alpha tan(psi) unfolds the narrow peak, so 64
 * Gauss-Legendre nodes reach machine precision even at alpha = 0.0016.
 */
export declare function ndfProjectedArea(kind: NdfKind, alpha: number): number;
/** Isotropic GGX visible-normal sample (Heitz 2018) for a view vector in the xz plane. */
export declare function sampleGgxVndf(vx: number, vz: number, alpha: number, u1: number, u2: number): [number, number, number];
export interface AlbedoTable {
    readonly alpha: number;
    /** cos(theta_o) of each row, ascending from 0.02 to 1. */
    readonly mu: readonly number[];
    /** Single-scatter white-furnace albedo E(mu) with F = 1. */
    readonly ess: readonly number[];
    /** Single-scatter albedo with the material's Fresnel, per channel: [channel][row]. */
    readonly essF: readonly (readonly number[])[];
    /** Cosine-weighted hemispherical average, 2 * integral of E(mu) mu dmu. */
    readonly avg: number;
    readonly avgF: Rgb;
}
export declare const ALBEDO_MU_ROWS = 25;
export declare const ALBEDO_GRID = 40;
/**
 * Directional albedo by deterministic VNDF quadrature (Heitz 2018 visible normals): a midpoint grid over
 * the sample square, each cell weighted F * G2(l, v) / G1(v). Fresnel = 1 gives the white-furnace test.
 */
export declare function directionalAlbedo(mu: number, alpha: number, m?: ResolvedMaterial | null, grid?: number): {
    white: number;
    rgb: Rgb;
};
export declare function albedoTable(m: ResolvedMaterial | null, alpha: number, rows?: number, grid?: number): AlbedoTable;
/** Linear lookup of a table column at cos(theta_o). */
export declare function lookupAlbedo(t: AlbedoTable, col: readonly number[], mu: number): number;
/**
 * Multiscatter GGX by albedo scaling (Turquin 2019): the single-scatter lobe times
 * 1 + F0 (1 - E(mu)) / E(mu). With F = 1 the scaled albedo is exactly 1, the white-furnace result.
 */
export declare const multiscatterScale: (f0: number, ess: number) => number;
export interface EnergyReport {
    readonly normal: {
        readonly single: number;
        readonly multi: number;
    };
    readonly grazing: {
        readonly single: number;
        readonly multi: number;
        readonly mu: number;
    };
    readonly avgSingle: number;
    /** Share of light the single-scatter lobe loses, cosine-weighted over the hemisphere, 0..1. */
    readonly avgLoss: number;
    readonly worstLoss: number;
}
export declare function energyReport(t: AlbedoTable): EnergyReport;
/**
 * Single-scatter GGX white-furnace albedo by roughness: [roughness, head-on E(mu = 1), cosine-weighted
 * average]. Precomputed with albedoTable so the page pays nothing at runtime; the tests recompute every row.
 */
export declare const FURNACE_BY_ROUGHNESS: readonly (readonly [number, number, number])[];
export interface LobeSeries {
    /** Signed outgoing angle from the normal, light on the negative side. */
    readonly deg: readonly number[];
    /** f(l, v) cos(theta_o), luminance-weighted Fresnel. */
    readonly single: readonly number[];
    readonly multi: readonly number[];
    readonly beckmann: readonly number[];
    readonly peakDeg: number;
    readonly mirrorDeg: number;
}
export declare function lobeSeries(m: ResolvedMaterial, alpha: number, thetaDeg: number, table: AlbedoTable | null, stepDeg?: number): LobeSeries;
export declare const STRIP_SEED = 4319;
export declare const STRIP_FACETS = 36;
export declare const STRIP_RAYS = 9;
export declare const STRIP_W = 720;
export declare const STRIP_H = 150;
/**
 * Facet slopes for one period: stratified quantiles of the GGX slope distribution (a Student t with
 * two degrees of freedom, CDF 1/2 (1 + x / sqrt(alpha^2 + x^2))), alternating up and down so the
 * profile forms V-grooves. Every slope scales linearly with alpha, so facets tilt smoothly with
 * roughness, and the up and down sets match, so the profile closes into a period.
 */
export declare function stripSlopes(alpha: number, facets?: number, seed?: number): number[];
type Pt = readonly [number, number];
export interface StripFacet {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
    readonly state: 'lit' | 'shadowed' | 'masked';
}
export interface StripRay {
    /** Polyline in SVG space (y down): source, each hit, exit. */
    readonly points: readonly Pt[];
    readonly bounces: number;
    readonly kind: 'single' | 'multi' | 'trapped';
}
export interface MicrofacetStrip {
    readonly width: number;
    readonly height: number;
    /** Profile polyline across the visible width, SVG space. */
    readonly profile: readonly Pt[];
    readonly facets: readonly StripFacet[];
    readonly rays: readonly StripRay[];
    readonly single: number;
    readonly multi: number;
    /** Share of facet length both lit and visible in the mirror direction, 0..1. */
    readonly visibleLit: number;
}
export declare function microfacetStrip(alpha: number, thetaDeg: number): MicrofacetStrip;
export interface FgxResult {
    readonly state: FgxState;
    readonly material: ResolvedMaterial;
    readonly alpha: number;
    readonly at: readonly [Polarized, Polarized, Polarized];
    readonly schlickAt: Rgb;
    readonly brewster: number | null;
    readonly edge: EdgeDip | null;
    readonly schlickError: SchlickError;
    /** Smith terms for the mirror configuration at the incident angle (l and v both at theta_i). */
    readonly g1: number;
    readonly g2: number;
    /** D at the macro normal, 1 / (pi alpha^2). */
    readonly dPeak: number;
}
export declare function computeFgx(input: unknown): FgxResult;
export declare const fmtNum: (x: number, d: number) => string;
export declare const BLENDER_DISTRIBUTION: Record<GgxMode, 'GGX' | 'MULTI_GGX'>;
export declare function materialName(r: FgxResult): string;
/** Self-contained Blender 5.x script: builds the material and assigns it to the active mesh. */
export declare function buildFgxBpyScript(input: unknown, energy?: EnergyReport | null): string;
