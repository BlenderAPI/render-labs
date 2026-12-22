/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
/**
 * Built-in sample files for the header inspector. Each builder returns real file bytes, generated in the
 * browser, so the inspector runs the exact same parser path as a dropped file and visitors can download them.
 */
export type SampleId = 'ply-ascii-cube' | 'ply-binary-cloud' | 'ply-splat' | 'stl-binary' | 'obj-ascii' | 'glb-cube';
export interface InspectorSample {
    readonly id: SampleId;
    readonly label: string;
    readonly fileName: string;
    readonly detail: string;
    readonly build: () => Uint8Array;
}
export declare const INSPECTOR_SAMPLES: readonly InspectorSample[];
