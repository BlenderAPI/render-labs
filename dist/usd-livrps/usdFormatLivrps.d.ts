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
import { type Vec3 } from './usdFormatMath.ts';
export type Arc = 'L' | 'I' | 'V' | 'R' | 'P' | 'S';
export declare const ARCS: readonly Arc[];
export declare const ARC_NAME: Record<Arc, string>;
/** pxr Pcp arc type for each lane, as Usd.PrimCompositionQuery reports it. */
export declare const ARC_PCP: Record<Arc, string>;
export type Look = 'clean' | 'weathered' | 'hero';
export declare const LOOKS: readonly Look[];
export type AttrId = 'displayColor' | 'roughness' | 'subdivisionScheme' | 'translate' | 'points';
export declare const ATTRS: readonly AttrId[];
export declare const ATTR_USD: Record<AttrId, string>;
export type Value = {
    kind: 'color';
    v: Vec3;
} | {
    kind: 'float';
    v: number;
} | {
    kind: 'token';
    v: string;
} | {
    kind: 'double3';
    v: Vec3;
} | {
    kind: 'points';
    v: readonly Vec3[];
};
/** Layer that holds each arc's opinions; muting it switches the arc off. */
export declare const ARC_FILE: Record<Arc, string>;
export declare const FILES: readonly ["shot.usda", "layout.usda", "looks.usda", "classes.usda", "base.usda", "herobot.usda", "herobot_geo.usda"];
export type LayerFile = (typeof FILES)[number];
export declare const BOT_POINTS: readonly Vec3[];
export declare const BOT_FACES: readonly number[];
export declare const BOT_EXTENT: readonly [Vec3, Vec3];
export declare const LOOK_OPINIONS: Record<Look, Partial<Record<AttrId, Value>>>;
export declare const LAYOUT_OPINIONS: Partial<Record<AttrId, Value>>;
export declare const CLASS_OPINIONS: Partial<Record<AttrId, Value>>;
export declare const BASE_OPINIONS: Partial<Record<AttrId, Value>>;
export declare const REF_OPINIONS: Partial<Record<AttrId, Value>>;
export declare const PAYLOAD_OPINIONS: Partial<Record<AttrId, Value>>;
/** UsdGeomMesh schema fallback: a Mesh with no subdivisionScheme opinion is a Catmull-Clark surface. */
export declare const FALLBACK: Partial<Record<AttrId, Value>>;
export declare function valueText(v: Value): string;
/** The .usda text of one layer, byte for byte what Sdf.Layer.ExportToString() returns (ends with a blank line). */
export declare function layerText(name: LayerFile, look: Look): string;
export interface ComposeState {
    /** Arcs whose layer is muted (stage.MuteLayer). */
    muted: ReadonlySet<Arc>;
    look: Look;
    /** Payload loaded (Usd.Stage.LoadAll) or not (LoadNone). */
    loaded: boolean;
}
export interface StackEntry {
    arc: Arc;
    file: LayerFile;
    path: string;
    opinions: Partial<Record<AttrId, Value>>;
}
/** prim.GetPrimStack() for /World/HeroBot: every prim spec that contributes, strongest first. */
export declare function primStack(s: ComposeState): StackEntry[];
/** Composition arcs with specs, as Usd.PrimCompositionQuery lists them (one per lane that contributes). */
export declare function arcsWithSpecs(stack: readonly StackEntry[]): Arc[];
export interface Resolved {
    attr: AttrId;
    value: Value | null;
    /** Index into the prim stack of the winning spec, or -1 for the schema fallback / no value. */
    winner: number;
    /** Every spec that has an opinion, strongest first (attr.GetPropertyStack()). */
    opinions: number[];
}
export declare function resolve(stack: readonly StackEntry[], attr: AttrId): Resolved;
export declare function resolveAll(s: ComposeState): {
    stack: StackEntry[];
    resolved: Record<AttrId, Resolved>;
};
/** Every combination pxr is checked on: 2^6 layer mutes x 3 looks x payload loaded or not. */
export declare function allComposeStates(): ComposeState[];
/** Short display of a resolved value. */
export declare function valueLabel(v: Value | null): string;
