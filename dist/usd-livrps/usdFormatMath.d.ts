/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/usd-file-format#lab
 */
/**
 * Number formatting the way OpenUSD writes .usda, the .usdz ZIP layout rule, and the root transform
 * Blender's USD exporter writes for convert_orientation and convert_scene_units. Pure: no DOM, no clock.
 */
export declare const USD_SEED = 4339;
export type Vec3 = readonly [number, number, number];
/** Shortest decimal that reads back as the same float32, as OpenUSD prints float, float3 and color3f. */
export declare function usdFloat(x: number): string;
/** Shortest decimal that reads back as the same float64, as OpenUSD prints double and double3. */
export declare const usdDouble: (x: number) => string;
export declare const usdTuple: (v: readonly number[], fmt?: (x: number) => string) => string;
export declare const fmtInt: (n: number) => string;
export declare const fmtNum: (x: number, d?: number) => string;
/** Decimal units (1 KB = 1,000 B), as file browsers show them. */
export declare function fmtBytes(n: number): string;
export interface ZipEntry {
    readonly name: string;
    readonly size: number;
}
export interface ZipRecord extends ZipEntry {
    /** Offset of the local file header. */
    readonly header: number;
    /** Length of the padding extra field (0 when the data already lands on 64). */
    readonly extra: number;
    /** Offset of the first data byte. */
    readonly data: number;
}
export interface ZipLayout {
    readonly records: readonly ZipRecord[];
    readonly central: number;
    readonly centralSize: number;
    readonly total: number;
}
/**
 * OpenUSD's usdz writer (Sdf ZipFileWriter): files are stored uncompressed and each file's data starts on a
 * 64-byte boundary. The gap is filled with an extra field (id 0x1986) whose 4-byte header must fit, so a
 * gap smaller than 4 bytes grows by a whole 64. The central directory repeats each extra field.
 */
export declare function usdzExtraSize(offsetAfterName: number): number;
export declare function usdzLayout(entries: readonly ZipEntry[]): ZipLayout;
export type Units = 'm' | 'cm';
export declare const METERS_PER_UNIT: Record<Units, number>;
/** Root xformOps Blender 5.3.1 writes on /root: rotateXYZ (-90, -0, 0) for Y up, scale 100 for centimeters. */
export declare function rootOps(yUp: boolean, units: Units): {
    rotateX: number;
    scale: number;
};
/** Blender world point to USD stage coordinates through the root xform: rotate X by -90 maps (x, y, z) to (x, z, -y). */
export declare function toStage(p: Vec3, yUp: boolean, units: Units): Vec3;
/** World-space bounds of a point set. */
export declare function bounds(points: readonly Vec3[]): {
    lo: Vec3;
    hi: Vec3;
};
/** Round to 4 decimals and clear negative zero, for comparing against Blender's printed bounds. */
export declare const r4: (x: number) => number;
