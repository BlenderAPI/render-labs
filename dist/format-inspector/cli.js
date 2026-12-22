#!/usr/bin/env node
/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab
 */
import fs from 'node:fs';
import path from 'node:path';
import { FULL_SCAN_LIMIT, inspectBytes, formatBytes } from "./formatInspector.js";
import { INSPECTOR_SAMPLES } from "./formatInspectorSamples.js";
function sanitizeTerminal(s) {
    // Strip ANSI CSI/OSC escape sequences and ASCII control characters (except space) from untrusted file text
    return s
        .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
        .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
        .replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
}
function fail(message) {
    process.stderr.write(message + '\n');
    process.exit(2);
}
function main() {
    const args = process.argv.slice(2);
    const jsonMode = args.includes('--json');
    const helpMode = args.includes('--help') || args.includes('-h') || args.length === 0;
    const sampleIdx = args.indexOf('--sample');
    const sampleId = sampleIdx >= 0 ? args[sampleIdx + 1] : undefined;
    const fileArg = args.find((a, i) => !a.startsWith('-') && (sampleIdx < 0 || i !== sampleIdx + 1));
    if (helpMode) {
        process.stdout.write([
            'inspect-3d - zero-dependency 3D binary/ASCII header inspector',
            '',
            'Usage:',
            '  inspect-3d <file> [--json]',
            '  inspect-3d --sample <id> [--json]',
            '',
            'Samples: ' + INSPECTOR_SAMPLES.map((s) => s.id).join(', '),
            '',
            'Built by BlenderAPI | Full writeup & browser lab:',
            '  https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab',
            '',
        ].join('\n'));
        process.exit(0);
    }
    let bytes;
    let fileSize;
    let fileName;
    if (sampleIdx >= 0) {
        if (!sampleId || sampleId.startsWith('-')) {
            fail('Missing value for --sample. Available: ' + INSPECTOR_SAMPLES.map((s) => s.id).join(', '));
        }
        const sample = INSPECTOR_SAMPLES.find((s) => s.id === sampleId);
        if (!sample) {
            fail(`Unknown sample "${sampleId}". Available: ${INSPECTOR_SAMPLES.map((s) => s.id).join(', ')}`);
        }
        bytes = sample.build();
        fileSize = bytes.length;
        fileName = sample.fileName;
    }
    else if (fileArg) {
        let stat;
        try {
            stat = fs.statSync(fileArg);
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            fail(`Cannot read "${fileArg}": ${msg}`);
        }
        if (!stat.isFile()) {
            fail(`Not a regular file: "${fileArg}"`);
        }
        fileSize = stat.size;
        fileName = path.basename(fileArg);
        const readLen = Math.min(fileSize, FULL_SCAN_LIMIT);
        if (readLen === 0) {
            bytes = new Uint8Array(0);
        }
        else {
            const buf = Buffer.allocUnsafe(readLen);
            const fd = fs.openSync(fileArg, 'r');
            try {
                const actuallyRead = fs.readSync(fd, buf, 0, readLen, 0);
                bytes = new Uint8Array(buf.buffer, buf.byteOffset, actuallyRead);
            }
            finally {
                fs.closeSync(fd);
            }
        }
    }
    else {
        fail('Provide a file path or --sample <id>. Run with --help for usage.');
    }
    let result;
    try {
        result = inspectBytes(bytes, fileSize, fileName);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        fail(`Failed to inspect "${fileName}": ${msg}`);
    }
    if (jsonMode) {
        process.stdout.write(JSON.stringify(result, null, 2) + '\n');
        process.exit(0);
    }
    const lines = [
        `${sanitizeTerminal(result.fileName)}  [${sanitizeTerminal(result.label)}]  (${formatBytes(result.fileSize)})`,
        `Verdict: ${result.blender.verdict.toUpperCase()}  |  Operator: ${sanitizeTerminal(result.blender.operator)}`,
        `Magic:   ${result.magicHex || '(empty)'}`,
    ];
    for (const s of result.stats) {
        lines.push(`  ${sanitizeTerminal(s.label).padEnd(22)} ${sanitizeTerminal(s.value)}`);
    }
    if (result.notes.length > 0) {
        lines.push('Notes:');
        for (const n of result.notes) {
            lines.push(`  [${n.level.toUpperCase()}] ${sanitizeTerminal(n.text)}`);
        }
    }
    lines.push('', 'Built by BlenderAPI | https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab');
    process.stdout.write(lines.join('\n') + '\n');
}
main();
