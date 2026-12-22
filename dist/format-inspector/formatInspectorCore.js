const LATIN1 = new TextDecoder('latin1');
const UTF8 = new TextDecoder('utf-8');
export function latin1(bytes, start = 0, end = bytes.length) {
    return LATIN1.decode(bytes.subarray(start, Math.min(end, bytes.length)));
}
export function utf8(bytes, start = 0, end = bytes.length) {
    return UTF8.decode(bytes.subarray(start, Math.min(end, bytes.length)));
}
export function startsWithAscii(bytes, text, offset = 0) {
    if (bytes.length < offset + text.length)
        return false;
    for (let i = 0; i < text.length; i++) {
        if (bytes[offset + i] !== text.charCodeAt(i))
            return false;
    }
    return true;
}
export function hexPreview(bytes, count = 16) {
    return Array.from(bytes.subarray(0, count), (b) => b.toString(16).padStart(2, '0')).join(' ');
}
export function formatBytes(n) {
    if (n < 1024)
        return `${n} B`;
    if (n < 1024 * 1024)
        return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024)
        return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
export function formatCount(n) {
    return n.toLocaleString('en-US');
}
function trimNumber(v) {
    if (!Number.isFinite(v))
        return String(v);
    const abs = Math.abs(v);
    if (abs !== 0 && (abs >= 1e6 || abs < 1e-3))
        return v.toExponential(3);
    return Number(v.toFixed(4)).toString();
}
export function formatBounds(b) {
    return `[${b.min.map(trimNumber).join(', ')}] to [${b.max.map(trimNumber).join(', ')}]`;
}
export function boundsSize(b) {
    return [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
}
export function formatSize(b) {
    return boundsSize(b).map(trimNumber).join(' x ');
}
/** Incremental axis-aligned bounds accumulator. */
export class BoundsBuilder {
    minX = Infinity;
    minY = Infinity;
    minZ = Infinity;
    maxX = -Infinity;
    maxY = -Infinity;
    maxZ = -Infinity;
    nonFinite = 0;
    count = 0;
    add(x, y, z) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
            this.nonFinite++;
            return;
        }
        this.count++;
        if (x < this.minX)
            this.minX = x;
        if (y < this.minY)
            this.minY = y;
        if (z < this.minZ)
            this.minZ = z;
        if (x > this.maxX)
            this.maxX = x;
        if (y > this.maxY)
            this.maxY = y;
        if (z > this.maxZ)
            this.maxZ = z;
    }
    build(space) {
        if (this.count === 0)
            return null;
        return { min: [this.minX, this.minY, this.minZ], max: [this.maxX, this.maxY, this.maxZ], space };
    }
}
/** Verdict follows the worst note: any error means the import is not expected to succeed. */
export function verdictFromNotes(notes) {
    if (notes.some((n) => n.level === 'error'))
        return 'fails';
    if (notes.some((n) => n.level === 'warn'))
        return 'caveats';
    return 'imports';
}
export function verdictSummary(verdict, okText) {
    if (verdict === 'fails')
        return 'Not expected to import cleanly: fix the errors below first.';
    if (verdict === 'caveats')
        return `${okText} Read the warnings before you rely on it.`;
    return okText;
}
export function isMostlyText(bytes, sample = 4096) {
    const n = Math.min(bytes.length, sample);
    if (n === 0)
        return false;
    let printable = 0;
    for (let i = 0; i < n; i++) {
        const b = bytes[i];
        if (b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127) || b >= 160)
            printable++;
    }
    return printable / n > 0.97;
}
