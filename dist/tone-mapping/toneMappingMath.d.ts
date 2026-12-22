/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/color/tone-mapping#lab
 *
 * Third-party attributions (see ../../THIRD_PARTY_NOTICES.md):
 * - ACES Hill RRT+ODT fit & matrices: Stephen Hill, MJP & David Neubelt (BakingLab ACES.hlsl, MIT).
 * - AgX inset/outset & 6th-order polynomial fit: Troy Sobotka / Benjamin Wrensch (Minimal AgX, MIT).
 */
/**
 * Tone mapping operator atlas math. Pure TypeScript with no DOM access, so the
 * Node tests, the server render, and the canvas renderer share one code path.
 *
 * Every operator takes scene-linear Rec.709 radiance in [0, inf) and returns
 * display-encoded sRGB in [0, 1]. Exposure is applied first as `rgb * 2^ev`.
 */
export type Vec3 = [number, number, number];
export type ToneOperatorId = 'agx' | 'agx-punchy' | 'khronos-pbr-neutral' | 'aces-hill' | 'aces-narkowicz' | 'filmic' | 'hable' | 'reinhard-jodie' | 'standard';
/** `linear`: the curve returns display light and still needs the sRGB OETF. `encoded`: the curve returns display code values. */
type OutputStage = 'linear' | 'encoded';
export interface BlenderViewMapping {
    /** `scene.view_settings.view_transform` identifier (Blender 5.x). */
    readonly view: string;
    /** `scene.view_settings.look` identifier. */
    readonly look: string;
    /** True when Blender ships this operator itself; false when the view is the closest built-in. */
    readonly exact: boolean;
    /** View to use on Blender 4.x when the 5.x view does not exist there. */
    readonly view4x?: string;
}
export interface ToneOperator {
    readonly id: ToneOperatorId;
    readonly label: string;
    readonly origin: string;
    readonly method: string;
    readonly bestFor: string;
    readonly blender: BlenderViewMapping;
    readonly stage: OutputStage;
    /** Writes the pre-encoding display value into `out`. Inputs are finite and >= 0. */
    readonly curve: (r: number, g: number, b: number, out: Vec3) => void;
}
export declare function srgbOetf(linear: number): number;
export declare function srgbEotf(encoded: number): number;
export declare const REC709_LUMA: Vec3;
/** log2(0.18 * 2^-10) and log2(0.18 * 2^+6.5): a 16.5-stop window around middle gray. */
export declare const AGX_MIN_EV = -12.47393;
export declare const AGX_MAX_EV = 4.026069;
/** Sobotka AgX primary inset matrix (row-major, applied as M * rgb). */
export declare const AGX_INSET: readonly number[];
/** Inverse of the inset matrix (row-major). */
export declare const AGX_OUTSET: readonly number[];
/** 6th-order polynomial fit of the AgX default contrast sigmoid over the normalized log2 domain. */
export declare function agxSigmoid(x: number): number;
/** AgX Punchy look: ASC CDL power 1.35 then saturation 1.4 around the pre-power Rec.709 luma. */
export declare const AGX_PUNCHY: {
    readonly power: 1.35;
    readonly saturation: 1.4;
};
export declare const KHRONOS_START_COMPRESSION: number;
export declare const KHRONOS_DESATURATION = 0.15;
/** Stephen Hill's sRGB -> ACES AP1 (RRT_SAT applied) input matrix, row-major. */
export declare const ACES_INPUT: readonly number[];
/** ODT_SAT -> XYZ -> D60 to D65 -> sRGB output matrix, row-major. */
export declare const ACES_OUTPUT: readonly number[];
export declare const NARKOWICZ: {
    readonly a: 2.51;
    readonly b: 0.03;
    readonly c: 2.43;
    readonly d: 0.59;
    readonly e: 0.14;
};
/**
 * Blender's Filmic neutral response, measured on Blender 5.3.1 (Filmic view, look None, sRGB display)
 * at half-stop steps from 0.18 * 2^-10 to 0.18 * 2^+6.5. Same 16.5-stop log2 window as AgX.
 * The first sample (measured 0.00002) is pinned to 0 so black maps to black.
 */
export declare const FILMIC_NEUTRAL_LUT: readonly number[];
export declare const HABLE: {
    readonly A: 0.15;
    readonly B: 0.5;
    readonly C: 0.1;
    readonly D: 0.2;
    readonly E: 0.02;
    readonly F: 0.3;
    readonly W: 11.2;
    readonly exposureBias: 2;
};
export declare const TONE_OPERATORS: readonly ToneOperator[];
export declare const TONE_OPERATOR_IDS: readonly ToneOperatorId[];
export declare function getToneOperator(id: unknown): ToneOperator;
export declare function isToneOperatorId(id: unknown): id is ToneOperatorId;
/** Clamp hostile radiance to a finite, non-negative range. */
export declare function sanitizeRadiance(v: unknown): number;
export declare function exposureScale(ev: number): number;
/** Scene-linear Rec.709 in, display-encoded sRGB in [0, 1] out. */
export declare function toneMap(id: ToneOperatorId, rgb: readonly unknown[], ev?: number): Vec3;
/** linear [0, 1] -> 8-bit sRGB code, 8192 entries (under half an 8-bit level of error near black). */
export declare function srgbOetfLut(): Uint8Array;
export declare const CLIP_THRESHOLD = 0.99;
export interface ToneRowsResult {
    /** Pixels with any display channel above 0.99. */
    clipped: number;
}
/**
 * Tone map rows [y0, y1) of a float RGB plate into RGBA bytes.
 * `falseColor` paints clipped pixels solid magenta so the clip area reads at a glance.
 */
export declare function toneMapRows(id: ToneOperatorId, plate: Float32Array, width: number, y0: number, y1: number, ev: number, rgba: Uint8ClampedArray, falseColor: boolean): ToneRowsResult;
export declare function linearSrgbToOklab(r: number, g: number, b: number): Vec3;
export interface Lch {
    L: number;
    C: number;
    /** Hue angle in degrees, [0, 360). */
    h: number;
}
export declare function oklchFromLinear(r: number, g: number, b: number): Lch;
export declare function oklchFromDisplay(rgb: readonly number[]): Lch;
export declare function hueDelta(a: number, b: number): number;
/** OKLab distance x 100 between two display-encoded colors. */
export declare function deltaEOk(a: readonly number[], b: readonly number[]): number;
export interface Emitter {
    readonly id: 'r' | 'y' | 'g' | 'c' | 'b' | 'm';
    readonly label: string;
    /** Scene-linear Rec.709 color with its brightest channel at 1.0 (0 EV). Slightly off-axis like real LEDs and gels. */
    readonly rgb: Vec3;
}
export declare const NOTORIOUS_SIX: readonly Emitter[];
/** Dielectric specular reflectance at normal incidence (glTF default F0). */
export declare const BRAND_F0 = 0.04;
/**
 * Radiance of a matte dielectric of this albedo under a uniform white environment of radiance 1.0:
 * diffuse (1 - F0) * albedo plus F0 of white specular. This is the scene Khronos PBR Neutral is built around.
 */
export declare function brandRadiance(albedo: readonly number[]): Vec3;
/** Brand base colors (linear albedo, 0.5 peak channel). The reference is the albedo shown without tone mapping. */
export declare const BRAND_SWATCHES: readonly {
    readonly label: string;
    readonly rgb: Vec3;
}[];
/** Below this OKLCh chroma an output reads as near-white, so its hue angle carries no visible skew. */
export declare const HUE_CHROMA_FLOOR = 0.04;
export interface HuePoint {
    ev: number;
    h: number;
    C: number;
    L: number;
    /** Hue error vs the scene color, or 0 when the output is below the chroma floor. */
    drift: number;
}
export declare function emitterHue(e: Emitter): number;
export declare function huePoint(id: ToneOperatorId, e: Emitter, ev: number): HuePoint;
export declare function hueTrail(id: ToneOperatorId, e: Emitter, evMin?: number, evMax?: number, step?: number): HuePoint[];
export declare const MIDDLE_GRAY = 0.18;
export declare const HEADROOM_CLIP = 0.98;
export declare const HEADROOM_CAP_STOPS = 20;
export declare const HUE_DRIFT_EV: readonly [number, number];
export interface OperatorDiagnostics {
    readonly id: ToneOperatorId;
    /** Display code value for 0.18 linear gray. */
    readonly middleGray: number;
    /** Largest OKLCh hue error over the six emitters from 0 to +5 EV. */
    readonly maxHueDriftDeg: number;
    readonly worstEmitter: Emitter['id'];
    /** Stops above 0.18 before a neutral reaches 0.98 display; HEADROOM_CAP_STOPS means it never clips in range. */
    readonly headroomStops: number;
    /** Mean OKLab Delta E x 100 between the rendered swatch (albedo plus 4% specular) and its albedo shown without tone mapping. */
    readonly brandDeltaE: number;
}
export declare function computeDiagnostics(id: ToneOperatorId): OperatorDiagnostics;
/** Neutral response: x = stops relative to 0.18, y = display code value. */
export declare function toneCurve(id: ToneOperatorId, minStops?: number, maxStops?: number, step?: number): [number, number][];
export interface ProbeReading {
    linearIn: Vec3;
    display: Vec3;
    code8: Vec3;
    hex: string;
    hueIn: number;
    hueOut: number;
    driftDeg: number;
    chromaOut: number;
}
export declare function probeReading(id: ToneOperatorId, rgb: readonly unknown[], ev: number): ProbeReading;
export declare const fmtEv: (ev: number) => string;
export declare const fmtStops: (s: number) => string;
export {};
