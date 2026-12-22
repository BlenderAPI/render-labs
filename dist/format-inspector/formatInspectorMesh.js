/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
import { BoundsBuilder, boundsSize, formatBytes, formatCount, latin1, startsWithAscii, verdictFromNotes, verdictSummary, } from "./formatInspectorCore.js";
/** STL (binary + ASCII) and Wavefront OBJ readers. */
const WELD_TRIANGLE_CAP = 1_500_000;
/** Exact-position weld + undirected edge census: unique vertices, boundary edges, non-manifold edges. */
class TopologyCensus {
    ids = new Map();
    edges = new Map();
    tris = 0;
    degenerate = 0;
    addTriangle(a, b, c) {
        const ia = this.id(a);
        const ib = this.id(b);
        const ic = this.id(c);
        this.tris++;
        if (ia === ib || ib === ic || ia === ic) {
            this.degenerate++;
            return;
        }
        this.edge(ia, ib);
        this.edge(ib, ic);
        this.edge(ic, ia);
    }
    id(key) {
        let v = this.ids.get(key);
        if (v === undefined) {
            v = this.ids.size;
            this.ids.set(key, v);
        }
        return v;
    }
    edge(a, b) {
        const key = a < b ? a * 8_388_608 + b : b * 8_388_608 + a;
        this.edges.set(key, (this.edges.get(key) ?? 0) + 1);
    }
    summary() {
        let boundary = 0;
        let nonManifold = 0;
        for (const c of this.edges.values()) {
            if (c === 1)
                boundary++;
            else if (c > 2)
                nonManifold++;
        }
        return { unique: this.ids.size, boundary, nonManifold, triangles: this.tris };
    }
}
function stlNotes(notes, stats, census, bb, triangles) {
    if (census) {
        const t = census.summary();
        stats.push({ label: 'Unique positions', value: `${formatCount(t.unique)} (file stores ${formatCount(triangles * 3)}; STL repeats every shared vertex)` });
        if (t.boundary === 0 && t.nonManifold === 0 && census.degenerate === 0) {
            notes.push({ level: 'ok', text: 'Watertight: every edge is shared by exactly 2 triangles, which slicers need for a printable solid.' });
        }
        else {
            const parts = [];
            if (t.boundary)
                parts.push(`${formatCount(t.boundary)} open (boundary) edges`);
            if (t.nonManifold)
                parts.push(`${formatCount(t.nonManifold)} non-manifold edges`);
            if (census.degenerate)
                parts.push(`${formatCount(census.degenerate)} degenerate triangles`);
            notes.push({ level: 'warn', text: `Not watertight: ${parts.join(', ')}. Slicers may refuse it or guess how to close the holes.` });
        }
    }
    else if (triangles > WELD_TRIANGLE_CAP) {
        notes.push({ level: 'info', text: `Watertight check skipped above ${formatCount(WELD_TRIANGLE_CAP)} triangles to keep the tab responsive.` });
    }
    const box = bb.build('file units');
    if (box) {
        const size = boundsSize(box);
        const largest = Math.max(...size);
        stats.push({ label: 'Size', value: `${size.map((v) => Number(v.toFixed(3))).join(' x ')} units` });
        if (largest >= 2 && largest <= 2000) {
            notes.push({ level: 'warn', text: `STL has no unit field. Blender's default global_scale=1.0 reads 1 unit as 1 m, so if these are millimeters the part arrives ${Number(largest.toFixed(1))} m wide. Import with global_scale=0.001 for mm.` });
        }
        else {
            notes.push({ level: 'info', text: 'STL has no unit field: record millimeters or inches next to the file (inches drift by 25.4x).' });
        }
    }
    notes.push({ level: 'info', text: 'STL carries triangles only: no UVs, vertex colors, materials, hierarchy, or animation survive.' });
}
export function parseStl({ bytes, fileSize }) {
    const notes = [];
    const stats = [];
    const anatomy = [];
    const bb = new BoundsBuilder();
    const binaryCount = fileSize >= 84 && bytes.length >= 84 ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true) : -1;
    const binarySizeMatches = binaryCount >= 0 && 84 + 50 * binaryCount === fileSize;
    const looksAscii = startsWithAscii(bytes, 'solid') && /facet|endsolid/.test(latin1(bytes, 0, 2048));
    if (binarySizeMatches || (!looksAscii && binaryCount >= 0)) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const headerText = latin1(bytes, 0, 80).replace(/[^\x20-\x7e]+/g, ' ').trim();
        anatomy.push({ at: 'bytes 0-79', code: headerText ? `"${headerText.slice(0, 60)}"` : '(80 zero bytes)', note: 'Free-form 80-byte header. Not a unit or format field; readers ignore it.' });
        anatomy.push({ at: 'bytes 80-83', code: `uint32 LE = ${formatCount(binaryCount)}`, note: 'Triangle count.' });
        anatomy.push({ at: 'each triangle', code: 'normal 3 x f32 | v1 v2 v3 9 x f32 | attr u16', note: '50 bytes per facet: 12 B normal + 36 B corners + 2 B attribute byte count.' });
        anatomy.push({ at: 'expected size', code: `84 + 50 x ${formatCount(binaryCount)} = ${formatCount(84 + 50 * binaryCount)} B`, note: binarySizeMatches ? 'Matches the file size exactly.' : `File is ${formatCount(fileSize)} B, which does not match.` });
        if (!binarySizeMatches) {
            notes.push({ level: 'error', text: `Binary STL size mismatch: header promises ${formatCount(binaryCount)} triangles (${formatCount(84 + 50 * binaryCount)} B) but the file is ${formatCount(fileSize)} B.` });
        }
        else if (startsWithAscii(bytes, 'solid')) {
            notes.push({ level: 'warn', text: 'Binary file whose header starts with "solid". Readers that sniff only the first 5 bytes mistake it for ASCII STL.' });
        }
        const available = Math.min(binaryCount, Math.floor((bytes.length - 84) / 50));
        const census = binaryCount <= WELD_TRIANGLE_CAP ? new TopologyCensus() : null;
        let attrNonZero = 0;
        let zeroNormals = 0;
        for (let i = 0; i < available; i++) {
            const o = 84 + i * 50;
            const nx = view.getFloat32(o, true);
            const ny = view.getFloat32(o + 4, true);
            const nz = view.getFloat32(o + 8, true);
            if (nx === 0 && ny === 0 && nz === 0)
                zeroNormals++;
            const keys = [];
            for (let k = 0; k < 3; k++) {
                const vo = o + 12 + k * 12;
                bb.add(view.getFloat32(vo, true), view.getFloat32(vo + 4, true), view.getFloat32(vo + 8, true));
                if (census)
                    keys.push(`${view.getUint32(vo, true)},${view.getUint32(vo + 4, true)},${view.getUint32(vo + 8, true)}`);
            }
            if (census)
                census.addTriangle(keys[0], keys[1], keys[2]);
            if (view.getUint16(o + 48, true) !== 0)
                attrNonZero++;
        }
        stats.push({ label: 'Encoding', value: 'binary (little-endian)' });
        stats.push({ label: 'Triangles', value: formatCount(binaryCount) });
        stats.push({ label: 'File size', value: `${formatBytes(fileSize)} (${binarySizeMatches ? 'matches 84 + 50 x n' : 'mismatch'})` });
        if (attrNonZero)
            notes.push({ level: 'info', text: `${formatCount(attrNonZero)} triangles carry non-zero attribute bytes, which some CAD tools use for color. It is non-standard; do not rely on it surviving.` });
        if (zeroNormals === available && available > 0)
            notes.push({ level: 'info', text: 'All facet normals are zero. That is legal: readers recompute normals from winding order.' });
        stlNotes(notes, stats, available === binaryCount ? census : null, bb, binaryCount);
        const verdict = verdictFromNotes(notes);
        return {
            kind: 'stl',
            label: 'STL, binary',
            matrixId: 'stl',
            stats,
            anatomy,
            bounds: bb.build('file units'),
            blender: { verdict, operator: 'bpy.ops.wm.stl_import', summary: verdictSummary(verdict, 'Imports as one triangle mesh.') },
            notes,
        };
    }
    // ASCII STL
    const text = latin1(bytes, 0, Math.min(bytes.length, 128 * 1024 * 1024));
    const solidName = /^\s*solid[ \t]*([^\r\n]*)/.exec(text)?.[1]?.trim() ?? '';
    const census = new TopologyCensus();
    const vertexRe = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
    let facets = 0;
    let corner = [];
    let m;
    while ((m = vertexRe.exec(text)) !== null) {
        const x = Number(m[1]);
        const y = Number(m[2]);
        const z = Number(m[3]);
        bb.add(x, y, z);
        corner.push(`${x},${y},${z}`);
        if (corner.length === 3) {
            facets++;
            if (facets <= WELD_TRIANGLE_CAP)
                census.addTriangle(corner[0], corner[1], corner[2]);
            corner = [];
        }
    }
    const declaredFacets = (text.match(/facet\s+normal/g) ?? []).length;
    anatomy.push({ at: 'line 1', code: `solid ${solidName}`.trim(), note: 'Opens an ASCII solid. The name is free text.' });
    anatomy.push({ at: 'per facet', code: 'facet normal nx ny nz / outer loop / vertex x y z (x3) / endloop / endfacet', note: '7 text lines per triangle, roughly 5x the size of binary STL.' });
    anatomy.push({ at: 'last line', code: /endsolid/.test(text.slice(-512)) ? 'endsolid' : '(missing endsolid)', note: 'Closes the solid.' });
    stats.push({ label: 'Encoding', value: 'ASCII' });
    stats.push({ label: 'Triangles', value: formatCount(facets) });
    stats.push({ label: 'Binary size', value: `${formatBytes(84 + 50 * facets)} vs ${formatBytes(fileSize)} as ASCII` });
    if (declaredFacets !== facets)
        notes.push({ level: 'error', text: `${formatCount(declaredFacets)} facet records but ${formatCount(facets)} complete vertex triplets.` });
    if (!/endsolid/.test(text.slice(-512)) && bytes.length >= fileSize)
        notes.push({ level: 'warn', text: 'No closing endsolid line: the file may be truncated.' });
    stlNotes(notes, stats, facets <= WELD_TRIANGLE_CAP ? census : null, bb, facets);
    const verdict = verdictFromNotes(notes);
    return {
        kind: 'stl',
        label: 'STL, ASCII',
        matrixId: 'stl',
        stats,
        anatomy,
        bounds: bb.build('file units'),
        blender: { verdict, operator: 'bpy.ops.wm.stl_import', summary: verdictSummary(verdict, 'Imports as one triangle mesh.') },
        notes,
    };
}
const OBJ_KEYWORDS = {
    v: 'Vertex position (x y z, optional w or r g b).',
    vt: 'Texture coordinate (u v). OBJ allows one UV set per file.',
    vn: 'Vertex normal.',
    f: 'Face: 1-based v/vt/vn index triplets. Negative indices count back from the latest vertex.',
    l: 'Polyline.',
    p: 'Point record.',
    o: 'Object name. Names only: no transform or parent.',
    g: 'Group name.',
    s: 'Smoothing group.',
    usemtl: 'Switch to a material defined in the .mtl sidecar.',
    mtllib: 'Material library sidecar file. It must travel with the .obj.',
    cstype: 'Free-form curve or surface type.',
    curv: 'Free-form curve.',
    surf: 'Free-form surface.',
};
export function parseObj({ bytes, fileSize }) {
    const notes = [];
    const stats = [];
    const anatomy = [];
    const bb = new BoundsBuilder();
    const text = latin1(bytes, 0, Math.min(bytes.length, 192 * 1024 * 1024));
    const partial = bytes.length < fileSize;
    let v = 0;
    let vt = 0;
    let vn = 0;
    let faces = 0;
    let lines = 0;
    let points = 0;
    let colored = 0;
    let freeform = 0;
    let badRefs = 0;
    const faceSizes = new Map();
    const objects = new Set();
    const groups = new Set();
    const materials = new Set();
    const mtllibs = [];
    const anatomySeen = new Set();
    let lineNo = 0;
    let pos = 0;
    const len = text.length;
    while (pos < len) {
        let nl = text.indexOf('\n', pos);
        if (nl < 0)
            nl = len;
        const raw = text.slice(pos, nl).replace(/\r$/, '');
        pos = nl + 1;
        lineNo++;
        const line = raw.trim();
        if (!line || line.startsWith('#'))
            continue;
        const sp = line.search(/\s/);
        const key = sp < 0 ? line : line.slice(0, sp);
        const rest = sp < 0 ? '' : line.slice(sp + 1).trim();
        if (!anatomySeen.has(key) && Object.hasOwn(OBJ_KEYWORDS, key) && anatomy.length < 14) {
            anatomySeen.add(key);
            anatomy.push({ at: `line ${lineNo}`, code: raw.length > 72 ? `${raw.slice(0, 72)}...` : raw, note: OBJ_KEYWORDS[key] });
        }
        switch (key) {
            case 'v': {
                const parts = rest.split(/\s+/);
                bb.add(Number(parts[0]), Number(parts[1]), Number(parts[2]));
                if (parts.length >= 6)
                    colored++;
                v++;
                break;
            }
            case 'vt':
                vt++;
                break;
            case 'vn':
                vn++;
                break;
            case 'f': {
                const corners = rest.split(/\s+/);
                faces++;
                faceSizes.set(corners.length, (faceSizes.get(corners.length) ?? 0) + 1);
                for (const c of corners) {
                    const [a, b, n] = c.split('/');
                    const check = (s, count) => {
                        if (!s)
                            return;
                        const idx = Number(s);
                        const resolved = idx < 0 ? count + idx + 1 : idx;
                        if (!Number.isInteger(idx) || idx === 0 || resolved < 1 || resolved > count)
                            badRefs++;
                    };
                    check(a, v);
                    check(b, vt);
                    check(n, vn);
                }
                break;
            }
            case 'l':
                lines++;
                break;
            case 'p':
                points++;
                break;
            case 'o':
                objects.add(rest);
                break;
            case 'g':
                groups.add(rest);
                break;
            case 'usemtl':
                materials.add(rest);
                break;
            case 'mtllib':
                mtllibs.push(rest);
                break;
            case 'cstype':
            case 'curv':
            case 'surf':
                freeform++;
                break;
            default:
                break;
        }
    }
    const tri = faceSizes.get(3) ?? 0;
    const quad = faceSizes.get(4) ?? 0;
    let ngon = 0;
    for (const [n, c] of faceSizes)
        if (n > 4)
            ngon += c;
    stats.push({ label: 'Encoding', value: 'ASCII text (Wavefront OBJ)' });
    stats.push({ label: 'Vertices', value: `${formatCount(v)} positions, ${formatCount(vt)} UVs, ${formatCount(vn)} normals` });
    stats.push({ label: 'Faces', value: `${formatCount(faces)} (${[tri && `${formatCount(tri)} tris`, quad && `${formatCount(quad)} quads`, ngon && `${formatCount(ngon)} n-gons`].filter(Boolean).join(', ') || 'none'})` });
    if (lines || points)
        stats.push({ label: 'Lines / points', value: `${formatCount(lines)} / ${formatCount(points)}` });
    stats.push({ label: 'Objects / groups', value: `${formatCount(objects.size)} / ${formatCount(groups.size)}` });
    stats.push({ label: 'Materials', value: materials.size ? `${materials.size} (${[...materials].slice(0, 3).join(', ')}${materials.size > 3 ? ', ...' : ''})` : 'none' });
    if (mtllibs.length) {
        stats.push({ label: 'Sidecar files', value: mtllibs.join(', ') });
        notes.push({ level: 'warn', text: `References ${mtllibs.join(', ')}. Ship it beside the .obj with its textures (export with path_mode="COPY"), or materials load gray on the next machine.` });
    }
    if (colored)
        notes.push({ level: 'info', text: `${formatCount(colored)} vertices use the non-standard "v x y z r g b" color extension. Blender's importer reads it; strict parsers ignore it.` });
    if (badRefs)
        notes.push({ level: 'error', text: `${formatCount(badRefs)} face corners point at vertex, UV, or normal indices that do not exist.` });
    if (freeform)
        notes.push({ level: 'info', text: `${formatCount(freeform)} free-form curve or surface records. Most mesh pipelines ignore them.` });
    if (partial)
        notes.push({ level: 'info', text: `Large file: scanned the first ${formatBytes(bytes.length)}.` });
    notes.push({ level: 'info', text: 'OBJ has no armature, skin weights, shape keys, or animation: nothing in this file can carry a rig.' });
    notes.push({ level: 'info', text: 'No units or up-axis in OBJ. Blender assumes forward -Z, up Y (its importer defaults).' });
    const verdict = verdictFromNotes(notes);
    return {
        kind: 'obj',
        label: 'OBJ, ASCII',
        matrixId: 'obj',
        stats,
        anatomy,
        bounds: bb.build('file space'),
        blender: { verdict, operator: 'bpy.ops.wm.obj_import', summary: verdictSummary(verdict, 'Imports as static mesh objects.') },
        notes,
    };
}
