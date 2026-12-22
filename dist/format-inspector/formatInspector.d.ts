/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
import { type InspectResult, type SniffedKind } from './formatInspectorCore.ts';
export { formatBounds, formatBytes, formatSize } from './formatInspectorCore.ts';
export type { AnatomyRow, BlenderVerdict, InspectNote, InspectResult, InspectStat, NoteLevel } from './formatInspectorCore.ts';
/** Files larger than this are inspected from their first bytes only; header counts still come from the header. */
export declare const FULL_SCAN_LIMIT: number;
export declare const INSPECTOR_ACCEPT = ".ply,.obj,.stl,.gltf,.glb,.fbx,.usd,.usda,.usdc,.usdz,.abc";
/** Identify the container from magic bytes first and fall back to the extension only for plain-text formats. */
export declare function sniffKind(bytes: Uint8Array, fileSize: number, fileName: string): SniffedKind;
/** Pure entry point: inspect a (possibly truncated) byte prefix of a file. */
export declare function inspectBytes(bytes: Uint8Array, fileSize: number, fileName: string): InspectResult;
export interface InspectTiming {
    readonly readMs: number;
    readonly parseMs: number;
}
/** Reads a local File (never uploaded) and inspects it. Large files are read as a prefix. */
export declare function inspectFile(file: File): Promise<{
    result: InspectResult;
    timing: InspectTiming;
}>;
