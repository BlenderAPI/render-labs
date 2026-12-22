/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
import { BoundsBuilder, formatBytes, formatCount, latin1, verdictFromNotes, verdictSummary, } from "./formatInspectorCore.js";
const SCALARS = {
    char: { canonical: 'int8', bytes: 1, kind: 'int' },
    int8: { canonical: 'int8', bytes: 1, kind: 'int' },
    uchar: { canonical: 'uint8', bytes: 1, kind: 'uint' },
    uint8: { canonical: 'uint8', bytes: 1, kind: 'uint' },
    short: { canonical: 'int16', bytes: 2, kind: 'int' },
    int16: { canonical: 'int16', bytes: 2, kind: 'int' },
    ushort: { canonical: 'uint16', bytes: 2, kind: 'uint' },
    uint16: { canonical: 'uint16', bytes: 2, kind: 'uint' },
    int: { canonical: 'int32', bytes: 4, kind: 'int' },
    int32: { canonical: 'int32', bytes: 4, kind: 'int' },
    uint: { canonical: 'uint32', bytes: 4, kind: 'uint' },
    uint32: { canonical: 'uint32', bytes: 4, kind: 'uint' },
    float: { canonical: 'float32', bytes: 4, kind: 'float' },
    float32: { canonical: 'float32', bytes: 4, kind: 'float' },
    double: { canonical: 'float64', bytes: 8, kind: 'float' },
    float64: { canonical: 'float64', bytes: 8, kind: 'float' },
};
const scalarType = (name) => name !== undefined && Object.hasOwn(SCALARS, name) ? SCALARS[name] : undefined;
const POSITION = new Set(['x', 'y', 'z']);
const NORMAL = new Set(['nx', 'ny', 'nz', 'normal_x', 'normal_y', 'normal_z']);
const COLOR = new Set(['red', 'green', 'blue', 'alpha', 'r', 'g', 'b', 'a', 'diffuse_red', 'diffuse_green', 'diffuse_blue']);
const UV = new Set(['s', 't', 'u', 'v', 'texture_u', 'texture_v', 'texture_s', 'texture_t']);
const FACE_INDEX = new Set(['vertex_indices', 'vertex_index']);
function propertyMeaning(element, p) {
    const n = p.name;
    if (p.countType) {
        const per = `${p.countType.bytes} B count + N x ${p.type.bytes} B`;
        if (FACE_INDEX.has(n))
            return `Face corner list: ${p.countType.canonical} count then N ${p.type.canonical} vertex indices (${per} per record).`;
        return `Variable-length list: ${p.countType.canonical} count then N ${p.type.canonical} items (${per}).`;
    }
    const w = `${p.type.canonical}, ${p.type.bytes} B`;
    if (element === 'vertex') {
        if (POSITION.has(n))
            return `Position ${n.toUpperCase()} (${w}). PLY never says which axis is up or what the unit is.`;
        if (NORMAL.has(n))
            return `Normal component (${w}).`;
        if (COLOR.has(n))
            return `Vertex color channel (${w}). Raw numbers: sRGB or linear is not declared.`;
        if (UV.has(n))
            return `Texture coordinate (${w}). UVs are a convention, not part of the core spec.`;
        if (/^f_dc_\d+$/.test(n))
            return `Gaussian splat base color, spherical harmonic degree 0 (${w}).`;
        if (/^f_rest_\d+$/.test(n))
            return `Gaussian splat higher-order spherical harmonic coefficient (${w}).`;
        if (n === 'opacity')
            return `Gaussian splat opacity, stored before the sigmoid (${w}).`;
        if (/^scale_\d+$/.test(n))
            return `Gaussian splat log-scale on one axis (${w}).`;
        if (/^rot_\d+$/.test(n))
            return `Gaussian splat rotation quaternion component (${w}).`;
        if (n === 'intensity')
            return `Scanner return intensity (${w}). Custom: many mesh readers drop it.`;
    }
    return `Custom property (${w}). Readers that do not know it may silently drop it.`;
}
function findHeaderEnd(bytes) {
    const limit = Math.min(bytes.length, 1 << 20);
    const needle = 'end_header';
    outer: for (let i = 0; i + needle.length <= limit; i++) {
        for (let j = 0; j < needle.length; j++) {
            if (bytes[i + j] !== needle.charCodeAt(j))
                continue outer;
        }
        let k = i + needle.length;
        while (k < bytes.length && (bytes[k] === 32 || bytes[k] === 9))
            k++;
        if (bytes[k] === 13)
            k++;
        if (bytes[k] === 10)
            return k + 1;
        return -1;
    }
    return -1;
}
function readScalar(view, off, t, le) {
    switch (t.canonical) {
        case 'int8':
            return view.getInt8(off);
        case 'uint8':
            return view.getUint8(off);
        case 'int16':
            return view.getInt16(off, le);
        case 'uint16':
            return view.getUint16(off, le);
        case 'int32':
            return view.getInt32(off, le);
        case 'uint32':
            return view.getUint32(off, le);
        case 'float32':
            return view.getFloat32(off, le);
        default:
            return view.getFloat64(off, le);
    }
}
function newWalk() {
    return {
        scannedRecords: 0,
        complete: true,
        limited: false,
        endOffset: 0,
        faceSizes: new Map(),
        badIndices: 0,
        firstBadIndex: null,
        tokenErrors: 0,
        binaryEquivalentBytes: 0,
    };
}
const MAX_RECORDS = 30_000_000;
function walkBinary(bytes, start, elements, le, bb) {
    const w = newWalk();
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const vertexCount = elements.find((e) => e.name === 'vertex')?.count ?? 0;
    let off = start;
    for (const el of elements) {
        const hasList = el.properties.some((p) => p.countType);
        const xyz = el.name === 'vertex' ? ['x', 'y', 'z'].map((n) => el.properties.findIndex((p) => p.name === n)) : [-1, -1, -1];
        const wantXyz = xyz.every((i) => i >= 0);
        if (!hasList) {
            const stride = el.properties.reduce((s, p) => s + p.type.bytes, 0);
            const offsets = [];
            el.properties.reduce((s, p) => (offsets.push(s), s + p.type.bytes), 0);
            const fits = Math.max(0, Math.min(el.count, Math.floor((bytes.length - off) / Math.max(stride, 1))));
            if (wantXyz) {
                const [ix, iy, iz] = xyz;
                const [tx, ty, tz] = [el.properties[ix].type, el.properties[iy].type, el.properties[iz].type];
                for (let r = 0; r < fits; r++) {
                    const base = off + r * stride;
                    bb.add(readScalar(view, base + offsets[ix], tx, le), readScalar(view, base + offsets[iy], ty, le), readScalar(view, base + offsets[iz], tz, le));
                }
            }
            w.scannedRecords += fits;
            if (fits < el.count) {
                w.complete = false;
                w.endOffset = off + fits * stride;
                return w;
            }
            off += el.count * stride;
            continue;
        }
        for (let r = 0; r < el.count; r++) {
            if (w.scannedRecords >= MAX_RECORDS) {
                w.complete = false;
                w.limited = true;
                w.endOffset = off;
                return w;
            }
            for (const p of el.properties) {
                if (p.countType) {
                    if (off + p.countType.bytes > bytes.length) {
                        w.complete = false;
                        w.endOffset = off;
                        return w;
                    }
                    const n = readScalar(view, off, p.countType, le);
                    off += p.countType.bytes;
                    if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n) || off + n * p.type.bytes > bytes.length) {
                        w.complete = false;
                        w.endOffset = off;
                        return w;
                    }
                    if (el.name === 'face' && FACE_INDEX.has(p.name)) {
                        w.faceSizes.set(n, (w.faceSizes.get(n) ?? 0) + 1);
                        for (let k = 0; k < n; k++) {
                            const idx = readScalar(view, off + k * p.type.bytes, p.type, le);
                            if (idx < 0 || idx >= vertexCount) {
                                w.badIndices++;
                                if (w.firstBadIndex === null)
                                    w.firstBadIndex = idx;
                            }
                        }
                    }
                    off += n * p.type.bytes;
                }
                else {
                    if (off + p.type.bytes > bytes.length) {
                        w.complete = false;
                        w.endOffset = off;
                        return w;
                    }
                    off += p.type.bytes;
                }
            }
            w.scannedRecords++;
        }
    }
    w.endOffset = off;
    return w;
}
const ASCII_PAYLOAD_LIMIT = 96 * 1024 * 1024;
function walkAscii(bytes, start, elements, bb) {
    const w = newWalk();
    const end = Math.min(bytes.length, start + ASCII_PAYLOAD_LIMIT);
    const text = latin1(bytes, start, end);
    const truncatedRead = end < bytes.length;
    let pos = 0;
    const len = text.length;
    const next = () => {
        while (pos < len) {
            const c = text.charCodeAt(pos);
            if (c === 32 || c === 9 || c === 10 || c === 13)
                pos++;
            else
                break;
        }
        if (pos >= len)
            return null;
        const s = pos;
        while (pos < len) {
            const c = text.charCodeAt(pos);
            if (c === 32 || c === 9 || c === 10 || c === 13)
                break;
            pos++;
        }
        return text.slice(s, pos);
    };
    const vertexCount = elements.find((e) => e.name === 'vertex')?.count ?? 0;
    for (const el of elements) {
        const xyzIdx = el.name === 'vertex' ? ['x', 'y', 'z'].map((n) => el.properties.findIndex((p) => p.name === n)) : [-1, -1, -1];
        const wantXyz = xyzIdx.every((i) => i >= 0);
        const vals = [0, 0, 0];
        for (let r = 0; r < el.count; r++) {
            if (w.scannedRecords >= MAX_RECORDS) {
                w.complete = false;
                w.limited = true;
                return w;
            }
            for (let pi = 0; pi < el.properties.length; pi++) {
                const p = el.properties[pi];
                const tok = next();
                if (tok === null) {
                    w.complete = false;
                    w.limited = truncatedRead;
                    return w;
                }
                if (p.countType) {
                    const n = Number(tok);
                    if (!Number.isInteger(n) || n < 0) {
                        w.tokenErrors++;
                        w.complete = false;
                        return w;
                    }
                    w.binaryEquivalentBytes += p.countType.bytes + n * p.type.bytes;
                    const isFace = el.name === 'face' && FACE_INDEX.has(p.name);
                    if (isFace)
                        w.faceSizes.set(n, (w.faceSizes.get(n) ?? 0) + 1);
                    for (let k = 0; k < n; k++) {
                        const t = next();
                        if (t === null) {
                            w.complete = false;
                            w.limited = truncatedRead;
                            return w;
                        }
                        if (isFace) {
                            const idx = Number(t);
                            if (!Number.isInteger(idx) || idx < 0 || idx >= vertexCount) {
                                w.badIndices++;
                                if (w.firstBadIndex === null)
                                    w.firstBadIndex = idx;
                            }
                        }
                    }
                }
                else {
                    w.binaryEquivalentBytes += p.type.bytes;
                    if (wantXyz) {
                        const slot = xyzIdx.indexOf(pi);
                        if (slot >= 0)
                            vals[slot] = Number(tok);
                    }
                }
            }
            if (wantXyz)
                bb.add(vals[0], vals[1], vals[2]);
            w.scannedRecords++;
        }
    }
    w.endOffset = start + pos;
    return w;
}
function describeFaceSizes(sizes) {
    const parts = [];
    const tri = sizes.get(3) ?? 0;
    const quad = sizes.get(4) ?? 0;
    let ngon = 0;
    let degenerate = 0;
    for (const [n, c] of sizes) {
        if (n > 4)
            ngon += c;
        if (n < 3)
            degenerate += c;
    }
    if (tri)
        parts.push(`${formatCount(tri)} tris`);
    if (quad)
        parts.push(`${formatCount(quad)} quads`);
    if (ngon)
        parts.push(`${formatCount(ngon)} n-gons`);
    if (degenerate)
        parts.push(`${formatCount(degenerate)} with fewer than 3 corners`);
    return parts.join(', ') || 'none';
}
export function parsePly({ bytes, fileSize }) {
    const notes = [];
    const anatomy = [];
    const stats = [];
    const fail = (text) => {
        notes.push({ level: 'error', text });
        return {
            kind: 'ply',
            label: 'PLY (invalid header)',
            matrixId: 'ply',
            stats,
            anatomy,
            bounds: null,
            blender: { verdict: 'fails', operator: 'bpy.ops.wm.ply_import', summary: verdictSummary('fails', '') },
            notes,
        };
    };
    const headerEnd = findHeaderEnd(bytes);
    if (headerEnd < 0)
        return fail('No end_header line found in the first 1 MB, so the header never closes.');
    const headerText = latin1(bytes, 0, headerEnd);
    const lines = headerText.split(/\r?\n/).filter((l, i, arr) => !(i === arr.length - 1 && l === ''));
    const crlf = headerText.includes('\r\n');
    if (lines[0]?.trim() !== 'ply')
        return fail('First line must be exactly "ply".');
    anatomy.push({ at: 'line 1', code: 'ply', note: 'Magic line. Every PLY file starts with these 3 bytes plus a newline.' });
    let encoding = null;
    let version = '';
    const elements = [];
    const comments = [];
    for (let i = 1; i < lines.length; i++) {
        const raw = lines[i];
        const parts = raw.trim().split(/\s+/);
        const at = `line ${i + 1}`;
        const keyword = parts[0];
        if (keyword === 'format') {
            const enc = parts[1];
            if (enc !== 'ascii' && enc !== 'binary_little_endian' && enc !== 'binary_big_endian')
                return fail(`Unknown encoding "${enc}" on ${at}.`);
            encoding = enc;
            version = parts[2] ?? '';
            const note = enc === 'ascii'
                ? 'ASCII payload: whitespace-separated numbers, one record per line. Easy to diff, larger and slower to parse.'
                : enc === 'binary_little_endian'
                    ? 'Binary little-endian payload: least-significant byte first, native byte order on x86-64 and ARM64.'
                    : 'Binary big-endian payload: most-significant byte first, so every value is byte-swapped on x86-64 and ARM64.';
            anatomy.push({ at, code: raw, note });
        }
        else if (keyword === 'comment' || keyword === 'obj_info') {
            comments.push(raw.replace(/^\s*(comment|obj_info)\s?/, ''));
            anatomy.push({ at, code: raw, note: keyword === 'comment' ? 'Comment. Readers ignore it; producers often sign the file here.' : 'obj_info line: free-form object metadata.' });
        }
        else if (keyword === 'element') {
            const count = Number(parts[2]);
            if (!parts[1] || !Number.isInteger(count) || count < 0)
                return fail(`Malformed element line on ${at}: "${raw}".`);
            elements.push({ name: parts[1], count, properties: [] });
            const note = parts[1] === 'vertex'
                ? `Declares ${formatCount(count)} vertex records. Every property line below belongs to this element until the next element line.`
                : parts[1] === 'face'
                    ? `Declares ${formatCount(count)} face records.`
                    : `Declares ${formatCount(count)} "${parts[1]}" records (non-standard element).`;
            anatomy.push({ at, code: raw, note });
        }
        else if (keyword === 'property') {
            const el = elements[elements.length - 1];
            if (!el)
                return fail(`Property before any element on ${at}.`);
            let prop;
            if (parts[1] === 'list') {
                const countType = scalarType(parts[2]);
                const itemType = scalarType(parts[3]);
                if (!countType || !itemType || !parts[4])
                    return fail(`Malformed list property on ${at}: "${raw}".`);
                if (countType.kind === 'float')
                    return fail(`List count type must be an integer on ${at}.`);
                prop = { name: parts[4], type: itemType, countType };
            }
            else {
                const t = scalarType(parts[1]);
                if (!t || !parts[2])
                    return fail(`Unknown scalar type "${parts[1]}" on ${at}.`);
                prop = { name: parts[2], type: t };
            }
            el.properties.push(prop);
            anatomy.push({ at, code: raw, note: propertyMeaning(el.name, prop) });
        }
        else if (keyword === 'end_header') {
            anatomy.push({ at, code: raw, note: `Header ends at byte ${formatCount(headerEnd)}. The payload starts on the very next byte.` });
        }
        else if (raw.trim() !== '') {
            return fail(`Unknown header keyword "${keyword}" on ${at}.`);
        }
    }
    if (!encoding)
        return fail('Missing "format" line.');
    if (version !== '1.0')
        notes.push({ level: 'warn', text: `Version "${version}" is unusual; readers expect 1.0.` });
    const vertex = elements.find((e) => e.name === 'vertex');
    const face = elements.find((e) => e.name === 'face');
    const bb = new BoundsBuilder();
    const le = encoding === 'binary_little_endian';
    const walk = encoding === 'ascii' ? walkAscii(bytes, headerEnd, elements, bb) : walkBinary(bytes, headerEnd, elements, le, bb);
    const fullyRead = bytes.length >= fileSize;
    const encLabel = encoding === 'ascii' ? 'ASCII' : encoding === 'binary_little_endian' ? 'binary little-endian' : 'binary big-endian';
    stats.push({ label: 'Encoding', value: `${encLabel} ${version}${crlf ? ' (CRLF header)' : ''}` });
    stats.push({ label: 'Header', value: `${formatCount(headerEnd)} B, ${lines.length} lines` });
    stats.push({ label: 'Vertices', value: vertex ? formatCount(vertex.count) : 'none declared' });
    stats.push({ label: 'Faces', value: face ? `${formatCount(face.count)} (${walk.faceSizes.size ? describeFaceSizes(walk.faceSizes) : 'list not walked'})` : 'none (point cloud)' });
    for (const el of elements) {
        if (el.name === 'vertex' || el.name === 'face')
            continue;
        stats.push({ label: `Element "${el.name}"`, value: formatCount(el.count) });
    }
    const vprops = vertex?.properties.map((p) => p.name) ?? [];
    const has = (set) => vprops.some((n) => set.has(n));
    const fRest = vprops.filter((n) => /^f_rest_\d+$/.test(n)).length;
    const isSplat = vprops.includes('opacity') && vprops.some((n) => /^f_dc_\d+$/.test(n)) && vprops.some((n) => /^scale_\d+$/.test(n)) && vprops.some((n) => /^rot_\d+$/.test(n));
    const attrs = [];
    if (has(POSITION))
        attrs.push('position');
    if (has(NORMAL))
        attrs.push('normal');
    if (has(COLOR)) {
        const colorType = vertex?.properties.find((p) => COLOR.has(p.name))?.type.canonical;
        attrs.push(`color (${vprops.includes('alpha') || vprops.includes('a') ? 'RGBA' : 'RGB'} ${colorType})`);
    }
    if (has(UV))
        attrs.push('UV');
    const known = new Set([...POSITION, ...NORMAL, ...COLOR, ...UV]);
    const custom = vprops.filter((n) => !known.has(n));
    if (custom.length)
        attrs.push(`${custom.length} custom`);
    if (vertex)
        stats.push({ label: 'Vertex attributes', value: attrs.join(', ') || 'none' });
    if (vertex && !vertex.properties.some((p) => p.countType)) {
        stats.push({ label: 'Vertex stride', value: `${vertex.properties.reduce((s, p) => s + p.type.bytes, 0)} B per vertex` });
    }
    if (isSplat) {
        const degree = Math.sqrt(fRest / 3 + 1) - 1;
        stats.push({ label: '3D Gaussian splat', value: Number.isInteger(degree) ? `yes, spherical harmonics degree ${degree} (${fRest} f_rest coefficients)` : `yes (${fRest} f_rest coefficients)` });
    }
    const payloadAvailable = fileSize - headerEnd;
    if (encoding !== 'ascii') {
        if (walk.complete) {
            const declared = walk.endOffset - headerEnd;
            stats.push({ label: 'Payload', value: `${formatBytes(declared)} declared, ${formatBytes(payloadAvailable)} on disk` });
            if (fullyRead && walk.endOffset < fileSize)
                notes.push({ level: 'warn', text: `${formatCount(fileSize - walk.endOffset)} trailing bytes after the last declared record. Some readers reject the file; others ignore the tail.` });
            else if (walk.endOffset === fileSize)
                notes.push({ level: 'ok', text: 'Payload length matches the header exactly: every declared record is present.' });
        }
        else if (fullyRead && !walk.limited) {
            notes.push({ level: 'error', text: `File ends after ${formatCount(walk.scannedRecords)} records, before the header's declared counts are met. The payload is truncated or the scalar types are wrong.` });
        }
        else {
            notes.push({ level: 'info', text: `Large file: scanned the first ${formatBytes(bytes.length)}; counts past that point come from the header.` });
        }
    }
    else {
        if (walk.tokenErrors > 0 || (!walk.complete && fullyRead && !walk.limited)) {
            notes.push({ level: 'error', text: `ASCII payload runs out after ${formatCount(walk.scannedRecords)} records; the header declares more.` });
        }
        else if (walk.complete) {
            const asciiBytes = walk.endOffset - headerEnd;
            const saved = asciiBytes > 0 ? Math.round((1 - walk.binaryEquivalentBytes / asciiBytes) * 100) : 0;
            stats.push({ label: 'Payload', value: `${formatBytes(asciiBytes)} ASCII; binary would be ${formatBytes(walk.binaryEquivalentBytes)}${saved > 0 ? ` (${saved}% smaller)` : ''}` });
        }
        else {
            notes.push({ level: 'info', text: `Large ASCII file: walked the first ${formatCount(walk.scannedRecords)} records.` });
        }
    }
    if (walk.badIndices > 0) {
        notes.push({ level: 'error', text: `${formatCount(walk.badIndices)} face indices fall outside 0..${vertex ? vertex.count - 1 : 0} (first bad value ${walk.firstBadIndex}). Importers reject or corrupt these faces.` });
    }
    if (bb.nonFinite > 0)
        notes.push({ level: 'warn', text: `${formatCount(bb.nonFinite)} vertices have NaN or infinite coordinates.` });
    if (!face && vertex)
        notes.push({ level: 'info', text: 'No face element: Blender imports loose vertices, a point-cloud mesh with no faces.' });
    if (has(COLOR)) {
        notes.push({ level: 'info', text: 'Vertex colors are raw numbers with no color-space tag. Blender reads them as sRGB by default (import_colors="SRGB"); use "LINEAR" if the producer wrote linear values.' });
    }
    if (isSplat) {
        notes.push({ level: 'warn', text: 'Blender has no built-in Gaussian splat renderer: this file imports as a point cloud, with splat fields kept as named attributes.' });
    }
    if (custom.length) {
        const sample = custom.slice(0, 4).join(', ') + (custom.length > 4 ? `, +${custom.length - 4} more` : '');
        notes.push({ level: 'info', text: `Custom properties (${sample}) become named attributes in Blender (import_attributes defaults to True). Generic mesh readers may drop them.` });
    }
    if (vertex?.properties.some((p) => POSITION.has(p.name) && p.type.canonical === 'float64')) {
        notes.push({ level: 'warn', text: 'Positions are float64. Blender stores float32 positions, so coordinates far from the origin lose precision; recenter first.' });
    }
    const box = bb.build('file space');
    if (box && Math.max(...box.max.map(Math.abs), ...box.min.map(Math.abs)) > 1e5) {
        notes.push({ level: 'warn', text: 'Coordinates exceed 100,000 units, typical of georeferenced scans. Recenter before import to keep float32 precision.' });
    }
    if (face?.properties.some((p) => p.name === 'vertex_index')) {
        notes.push({ level: 'info', text: 'Face list is named vertex_index, an older spelling. Some strict readers only accept vertex_indices.' });
    }
    notes.push({ level: 'info', text: 'PLY declares no units, up-axis, or handedness. Blender assumes forward Y, up Z (its importer defaults); record the producer convention in a sidecar.' });
    if (comments.length)
        stats.push({ label: 'Comments', value: comments.slice(0, 2).join(' | ') + (comments.length > 2 ? ` (+${comments.length - 2})` : '') });
    const verdict = verdictFromNotes(notes);
    return {
        kind: 'ply',
        label: `PLY, ${encLabel}`,
        matrixId: 'ply',
        stats,
        anatomy,
        bounds: box,
        blender: {
            verdict,
            operator: 'bpy.ops.wm.ply_import',
            summary: verdictSummary(verdict, face ? 'Imports as a mesh with the attributes listed.' : 'Imports as a point cloud with the attributes listed.'),
        },
        notes,
    };
}
