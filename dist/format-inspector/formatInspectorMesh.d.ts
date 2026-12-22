/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
import { type ParsedBody, type ParseInput } from './formatInspectorCore.ts';
export declare function parseStl({ bytes, fileSize }: ParseInput): ParsedBody;
export declare function parseObj({ bytes, fileSize }: ParseInput): ParsedBody;
