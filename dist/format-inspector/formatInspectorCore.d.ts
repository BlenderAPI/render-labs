/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
export type FormatId = 'ply' | 'obj' | 'fbx' | 'gltf' | 'usd' | 'alembic' | 'stl';
/** Shared result model for the in-browser 3D file header inspector. Every parser is pure: bytes in, result out. */
export type SniffedKind = 'ply' | 'stl' | 'obj' | 'gltf' | 'glb' | 'fbx' | 'usda' | 'usdc' | 'usdz' | 'abc' | 'unknown';
export type NoteLevel = 'ok' | 'info' | 'warn' | 'error';
export type BlenderVerdict = 'imports' | 'caveats' | 'fails';
export interface InspectNote {
    readonly level: NoteLevel;
    readonly text: string;
}
export interface InspectStat {
    readonly label: string;
    readonly value: string;
}
/** One row of the byte/line anatomy view: where it sits, the raw text, and what it means. */
export interface AnatomyRow {
    readonly at: string;
    readonly code: string;
    readonly note: string;
}
export interface Bounds {
    readonly min: readonly [number, number, number];
    readonly max: readonly [number, number, number];
    readonly space: string;
}
export interface InspectResult {
    readonly kind: SniffedKind;
    readonly label: string;
    readonly matrixId: FormatId | null;
    readonly fileName: string;
    readonly fileSize: number;
    readonly bytesScanned: number;
    readonly magicHex: string;
    readonly stats: readonly InspectStat[];
    readonly anatomy: readonly AnatomyRow[];
    readonly bounds: Bounds | null;
    readonly blender: {
        readonly verdict: BlenderVerdict;
        readonly operator: string;
        readonly summary: string;
    };
    readonly notes: readonly InspectNote[];
}
/** What a format parser fills in; the dispatcher adds the file identity fields. */
export type ParsedBody = Omit<InspectResult, 'fileName' | 'fileSize' | 'bytesScanned' | 'magicHex'>;
export interface ParseInput {
    readonly bytes: Uint8Array;
    readonly fileSize: number;
    readonly fileName: string;
}
export declare function latin1(bytes: Uint8Array, start?: number, end?: number): string;
export declare function utf8(bytes: Uint8Array, start?: number, end?: number): string;
export declare function startsWithAscii(bytes: Uint8Array, text: string, offset?: number): boolean;
export declare function hexPreview(bytes: Uint8Array, count?: number): string;
export declare function formatBytes(n: number): string;
export declare function formatCount(n: number): string;
export declare function formatBounds(b: Bounds): string;
export declare function boundsSize(b: Bounds): [number, number, number];
export declare function formatSize(b: Bounds): string;
/** Incremental axis-aligned bounds accumulator. */
export declare class BoundsBuilder {
    private minX;
    private minY;
    private minZ;
    private maxX;
    private maxY;
    private maxZ;
    nonFinite: number;
    count: number;
    add(x: number, y: number, z: number): void;
    build(space: string): Bounds | null;
}
/** Verdict follows the worst note: any error means the import is not expected to succeed. */
export declare function verdictFromNotes(notes: readonly InspectNote[]): BlenderVerdict;
export declare function verdictSummary(verdict: BlenderVerdict, okText: string): string;
export declare function isMostlyText(bytes: Uint8Array, sample?: number): boolean;
