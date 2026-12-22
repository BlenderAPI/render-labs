/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
import { type ParsedBody, type ParseInput } from './formatInspectorCore.ts';
/** glTF 2.0 / GLB, FBX, OpenUSD (usda, usdc, usdz), and Alembic header readers. */
/**
 * Extensions Blender 5.0.1's glTF importer manages (io_scene_gltf2/io/imp/gltf2_io_gltf.py,
 * `extensions_managed`). A file that lists anything else in extensionsRequired fails with
 * "Extension ... is not available on this addon version".
 */
export declare const BLENDER_GLTF_IMPORT_EXTENSIONS: readonly string[];
export declare function parseGlb({ bytes, fileSize }: ParseInput): ParsedBody;
export declare function parseGltfJson({ bytes }: ParseInput): ParsedBody;
export declare function parseFbx({ bytes, fileSize }: ParseInput): ParsedBody;
export declare function parseUsd({ bytes, fileSize, fileName }: ParseInput): ParsedBody;
export declare function parseAlembic({ bytes }: ParseInput): ParsedBody;
