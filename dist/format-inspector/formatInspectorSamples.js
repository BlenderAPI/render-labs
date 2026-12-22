/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
/**
 * Built-in sample files for the header inspector. Each builder returns real file bytes, generated in the
 * browser, so the inspector runs the exact same parser path as a dropped file and visitors can download them.
 */
const encoder = new TextEncoder();
function concat(parts) {
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let off = 0;
    for (const p of parts) {
        out.set(p, off);
        off += p.length;
    }
    return out;
}
const CUBE_VERTS = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
];
const CUBE_QUADS = [
    [0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7],
];
function asciiCubePly() {
    const lines = [
        'ply',
        'format ascii 1.0',
        'comment BlenderAPI sample: 2 m cube with per-vertex color',
        'element vertex 8',
        'property float x',
        'property float y',
        'property float z',
        'property uchar red',
        'property uchar green',
        'property uchar blue',
        'element face 6',
        'property list uchar int vertex_indices',
        'end_header',
        ...CUBE_VERTS.map(([x, y, z]) => `${x} ${y} ${z} ${x > 0 ? 255 : 40} ${y > 0 ? 255 : 40} ${z > 0 ? 255 : 40}`),
        ...CUBE_QUADS.map((q) => `4 ${q.join(' ')}`),
    ];
    return encoder.encode(lines.join('\n') + '\n');
}
function fibonacciSphere(i, n) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const phi = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(phi) * r, y, Math.sin(phi) * r];
}
function binaryPointCloudPly() {
    const n = 4096;
    const header = encoder.encode([
        'ply',
        'format binary_little_endian 1.0',
        'comment BlenderAPI sample: 4096-point scan, 0.5 m sphere, normals + RGB',
        `element vertex ${n}`,
        'property float x',
        'property float y',
        'property float z',
        'property float nx',
        'property float ny',
        'property float nz',
        'property uchar red',
        'property uchar green',
        'property uchar blue',
        'end_header',
    ].join('\n') + '\n');
    const stride = 27;
    const body = new Uint8Array(n * stride);
    const view = new DataView(body.buffer);
    for (let i = 0; i < n; i++) {
        const [x, y, z] = fibonacciSphere(i, n);
        const o = i * stride;
        view.setFloat32(o, x * 0.5, true);
        view.setFloat32(o + 4, y * 0.5, true);
        view.setFloat32(o + 8, z * 0.5 + 0.5, true);
        view.setFloat32(o + 12, x, true);
        view.setFloat32(o + 16, y, true);
        view.setFloat32(o + 20, z, true);
        body[o + 24] = Math.round(127 + 128 * x * 0.99);
        body[o + 25] = Math.round(127 + 128 * y * 0.99);
        body[o + 26] = Math.round(127 + 128 * z * 0.99);
    }
    return concat([header, body]);
}
function gaussianSplatPly() {
    const n = 512;
    const props = [
        'x', 'y', 'z', 'nx', 'ny', 'nz',
        'f_dc_0', 'f_dc_1', 'f_dc_2',
        ...Array.from({ length: 45 }, (_, i) => `f_rest_${i}`),
        'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3',
    ];
    const header = encoder.encode([
        'ply',
        'format binary_little_endian 1.0',
        'comment BlenderAPI sample: 512 Gaussian splats, spherical harmonics degree 3',
        `element vertex ${n}`,
        ...props.map((p) => `property float ${p}`),
        'end_header',
    ].join('\n') + '\n');
    const stride = props.length * 4;
    const body = new Uint8Array(n * stride);
    const view = new DataView(body.buffer);
    for (let i = 0; i < n; i++) {
        const [x, y, z] = fibonacciSphere(i, n);
        const o = i * stride;
        const f = (k, v) => view.setFloat32(o + k * 4, v, true);
        f(0, x * 0.8);
        f(1, y * 0.8);
        f(2, z * 0.8);
        f(6, 0.6 * x);
        f(7, 0.6 * y);
        f(8, 0.6 * z);
        for (let k = 0; k < 45; k++)
            f(9 + k, 0.02 * Math.sin(i * 0.37 + k));
        f(54, 2.2);
        f(55, -4.2);
        f(56, -4.2);
        f(57, -5.0);
        f(58, 1);
    }
    return concat([header, body]);
}
function binaryStlCube() {
    const tris = [];
    for (const q of CUBE_QUADS) {
        tris.push([CUBE_VERTS[q[0]], CUBE_VERTS[q[1]], CUBE_VERTS[q[2]]]);
        tris.push([CUBE_VERTS[q[0]], CUBE_VERTS[q[2]], CUBE_VERTS[q[3]]]);
    }
    const out = new Uint8Array(84 + 50 * tris.length);
    out.set(encoder.encode('BlenderAPI sample: 20 mm calibration cube, binary STL, units = mm'));
    const view = new DataView(out.buffer);
    view.setUint32(80, tris.length, true);
    tris.forEach((t, i) => {
        const o = 84 + i * 50;
        t.forEach((v, k) => {
            view.setFloat32(o + 12 + k * 12, (v[0] + 1) * 10, true);
            view.setFloat32(o + 16 + k * 12, (v[1] + 1) * 10, true);
            view.setFloat32(o + 20 + k * 12, (v[2] + 1) * 10, true);
        });
    });
    return out;
}
function asciiObjCube() {
    const lines = [
        '# BlenderAPI sample: 2 m cube with UVs, normals, and one material',
        'mtllib cube.mtl',
        'o Cube',
        ...CUBE_VERTS.map(([x, y, z]) => `v ${x.toFixed(6)} ${y.toFixed(6)} ${z.toFixed(6)}`),
        'vt 0.0 0.0',
        'vt 1.0 0.0',
        'vt 1.0 1.0',
        'vt 0.0 1.0',
        'vn 0 0 -1',
        'vn 0 0 1',
        'vn 0 -1 0',
        'vn 0 1 0',
        'vn 1 0 0',
        'vn -1 0 0',
        'usemtl Painted_Metal',
        's off',
        ...CUBE_QUADS.map((q, fi) => `f ${q.map((vi, k) => `${vi + 1}/${k + 1}/${fi + 1}`).join(' ')}`),
    ];
    return encoder.encode(lines.join('\n') + '\n');
}
function glbCube() {
    const positions = [];
    const normals = [];
    const indices = [];
    const faceNormals = [[0, 0, -1], [0, 0, 1], [0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0]];
    CUBE_QUADS.forEach((q, fi) => {
        const base = positions.length / 3;
        for (const vi of q) {
            positions.push(...CUBE_VERTS[vi]);
            normals.push(...faceNormals[fi]);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const posBytes = new Uint8Array(new Float32Array(positions).buffer);
    const nrmBytes = new Uint8Array(new Float32Array(normals).buffer);
    const idxBytes = new Uint8Array(new Uint16Array(indices).buffer);
    const bin = concat([posBytes, nrmBytes, idxBytes]);
    const binPadded = concat([bin, new Uint8Array((4 - (bin.length % 4)) % 4)]);
    const json = {
        asset: { version: '2.0', generator: 'BlenderAPI glossary sample' },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ name: 'Cube', mesh: 0 }],
        meshes: [{ name: 'Cube', primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
        materials: [{ name: 'Painted_Metal', pbrMetallicRoughness: { baseColorFactor: [0.59, 1, 0.12, 1], metallicFactor: 0.8, roughnessFactor: 0.35 } }],
        buffers: [{ byteLength: binPadded.length }],
        bufferViews: [
            { buffer: 0, byteOffset: 0, byteLength: posBytes.length, target: 34962 },
            { buffer: 0, byteOffset: posBytes.length, byteLength: nrmBytes.length, target: 34962 },
            { buffer: 0, byteOffset: posBytes.length + nrmBytes.length, byteLength: idxBytes.length, target: 34963 },
        ],
        accessors: [
            { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-1, -1, -1], max: [1, 1, 1] },
            { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
            { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' },
        ],
    };
    let jsonText = JSON.stringify(json);
    while (jsonText.length % 4)
        jsonText += ' ';
    const jsonBytes = encoder.encode(jsonText);
    const total = 12 + 8 + jsonBytes.length + 8 + binPadded.length;
    const head = new Uint8Array(20);
    const hv = new DataView(head.buffer);
    hv.setUint32(0, 0x46546c67, true);
    hv.setUint32(4, 2, true);
    hv.setUint32(8, total, true);
    hv.setUint32(12, jsonBytes.length, true);
    hv.setUint32(16, 0x4e4f534a, true);
    const binHead = new Uint8Array(8);
    const bv = new DataView(binHead.buffer);
    bv.setUint32(0, binPadded.length, true);
    bv.setUint32(4, 0x004e4942, true);
    return concat([head, jsonBytes, binHead, binPadded]);
}
export const INSPECTOR_SAMPLES = [
    { id: 'ply-ascii-cube', label: 'ASCII Cube PLY', fileName: 'cube_ascii.ply', detail: '8 verts, 6 quads, RGB', build: asciiCubePly },
    { id: 'ply-binary-cloud', label: 'Binary Point Cloud PLY', fileName: 'scan_points_le.ply', detail: '4,096 pts, normals + RGB', build: binaryPointCloudPly },
    { id: 'ply-splat', label: 'Gaussian Splat PLY', fileName: 'splats_sh3.ply', detail: '512 splats, SH degree 3', build: gaussianSplatPly },
    { id: 'stl-binary', label: 'Binary STL', fileName: 'calibration_cube_20mm.stl', detail: '12 tris, 20 mm cube', build: binaryStlCube },
    { id: 'obj-ascii', label: 'ASCII OBJ', fileName: 'cube.obj', detail: 'UVs, normals, .mtl ref', build: asciiObjCube },
    { id: 'glb-cube', label: 'Binary GLB', fileName: 'cube.glb', detail: '24 verts, 12 tris, PBR', build: glbCube },
];
