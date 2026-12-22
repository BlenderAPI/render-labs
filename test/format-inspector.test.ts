import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import {
  INSPECTOR_SAMPLES,
  inspectBytes,
  type SniffedKind,
} from '../packages/format-inspector/index.ts'

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const CLI_PATH = path.join(REPO_ROOT, 'packages/format-inspector/cli.ts')

function runCli(args: readonly string[]) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 15_000,
  })
}

test('format-inspector: real disk round-trip across all 6 built-in samples + CLI --json and pretty output', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bapi-fmt-e2e-'))
  try {
    for (const sample of INSPECTOR_SAMPLES) {
      const bytes = sample.build()
      const filePath = path.join(tmpDir, sample.fileName)
      fs.writeFileSync(filePath, bytes)

      const direct = inspectBytes(bytes, bytes.length, sample.fileName)
      assert.notEqual(direct.kind, 'unknown', `sample ${sample.id} sniffed as unknown`)
      assert.ok(direct.stats.length > 0)

      const jsonRun = runCli([filePath, '--json'])
      assert.equal(jsonRun.status, 0, `CLI --json failed on ${sample.fileName}: ${jsonRun.stderr}`)
      assert.equal(jsonRun.stderr, '')
      const parsed = JSON.parse(jsonRun.stdout)
      assert.equal(parsed.kind, direct.kind)
      assert.equal(parsed.fileName, sample.fileName)
      assert.equal(parsed.fileSize, bytes.length)

      const prettyRun = runCli([filePath])
      assert.equal(prettyRun.status, 0, `CLI pretty failed on ${sample.fileName}: ${prettyRun.stderr}`)
      assert.ok(prettyRun.stdout.includes(sample.fileName))
      assert.ok(prettyRun.stdout.includes('Built by BlenderAPI'))
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('format-inspector: sniffs all 10 supported 3D formats via real header signatures', () => {
  const enc = (s: string) => new TextEncoder().encode(s)
  const cases: readonly { name: string; bytes: Uint8Array; expected: SniffedKind }[] = [
    { name: 'mesh.ply', bytes: enc('ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n'), expected: 'ply' },
    { name: 'mesh.stl', bytes: enc('solid tri\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid tri\n'), expected: 'stl' },
    { name: 'mesh.obj', bytes: enc('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'), expected: 'obj' },
    { name: 'scene.gltf', bytes: enc('{"asset":{"version":"2.0"},"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}]}'), expected: 'gltf' },
    { name: 'scene.glb', bytes: INSPECTOR_SAMPLES.find((s) => s.id === 'glb-cube')!.build(), expected: 'glb' },
    { name: 'rig.fbx', bytes: new Uint8Array([...enc('Kaydara FBX Binary  \0\x1a\0'), 0xe8, 0x1c, 0x00, 0x00, 0, 0, 0, 0]), expected: 'fbx' },
    { name: 'shot.usda', bytes: enc('#usda 1.0\n(\n    upAxis = "Z"\n)\ndef Xform "World" {}\n'), expected: 'usda' },
    { name: 'hero.usdc', bytes: new Uint8Array([...enc('PXR-USDC'), 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), expected: 'usdc' },
    { name: 'asset.usdz', bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new Array(60).fill(0)]), expected: 'usdz' },
    { name: 'sim.abc', bytes: new Uint8Array([...enc('Ogawa'), 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), expected: 'abc' },
  ]
  for (const c of cases) {
    const res = inspectBytes(c.bytes, c.bytes.length, c.name)
    assert.equal(res.kind, c.expected, `expected ${c.expected} for ${c.name}, got ${res.kind}`)
  }
})

test('format-inspector: adversarial binary fuzzing (500+ hostile, truncated, OOM-trap inputs) never crashes', () => {
  const hostile: { name: string; bytes: Uint8Array; declaredSize?: number }[] = [
    { name: 'empty.ply', bytes: new Uint8Array(0) },
    { name: 'one.bin', bytes: new Uint8Array([0xff]) },
    { name: 'no_end_header.ply', bytes: new TextEncoder().encode('ply\nformat binary_little_endian 1.0\nelement vertex 999999999\n') },
    { name: 'corrupt.gltf', bytes: new TextEncoder().encode('{ "asset": broken json [[[') },
  ]

  // Lying binary STL header claiming 0xFFFFFFFF (4.29 billion) triangles inside 90 bytes: must NOT OOM
  const oomStl = new Uint8Array(90)
  new DataView(oomStl.buffer).setUint32(80, 0xffffffff, true)
  hostile.push({ name: 'oom_trap.stl', bytes: oomStl })

  // Truncate every built-in sample at multiple cut points
  for (const sample of INSPECTOR_SAMPLES) {
    const full = sample.build()
    for (const cut of [1, 3, 4, 8, 12, 24, 64, Math.floor(full.length / 2), Math.max(0, full.length - 1)]) {
      hostile.push({ name: sample.fileName, bytes: full.subarray(0, Math.min(cut, full.length)) })
    }
  }

  // Regression cases for crafted malformed glTF/GLB, truncated FBX, 5-byte Ogawa, and negative PLY list counts
  const enc = (s: string) => new TextEncoder().encode(s)
  hostile.push(
    { name: 'short_ogawa.abc', bytes: enc('Ogawa') },
    { name: 'gltf_bad_meshes.gltf', bytes: enc(JSON.stringify({ asset: { version: '2.0' }, meshes: 42 })) },
    { name: 'gltf_null_image.gltf', bytes: enc(JSON.stringify({ asset: { version: '2.0' }, images: [null] })) },
    { name: 'gltf_bad_prims.gltf', bytes: enc(JSON.stringify({ asset: { version: '2.0' }, meshes: [{ primitives: 'bad' }] })) },
    { name: 'gltf_null_skin.gltf', bytes: enc(JSON.stringify({ asset: { version: '2.0' }, skins: [null], animations: [null], buffers: [null] })) },
    { name: 'gltf_bad_ext.gltf', bytes: enc(JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: 'KHR_lights', extensionsRequired: 123 })) },
  )
  // Negative binary PLY list count (must not move offset negative)
  {
    const hdr = enc('ply\nformat binary_little_endian 1.0\nelement face 2\nproperty list int uchar vertex_indices\nend_header\n')
    const plyNeg = new Uint8Array(hdr.length + 12)
    plyNeg.set(hdr)
    new DataView(plyNeg.buffer).setInt32(hdr.length, -2147483648, true)
    hostile.push({ name: 'neg_list.ply', bytes: plyNeg })
  }
  // Truncated binary FBX node with 'D' property tag (fewer than 8 bytes remaining)
  {
    const fbxMagic = enc('Kaydara FBX Binary  \0\x1a\0')
    const fbxTrunc = new Uint8Array(fbxMagic.length + 4 + 13 + 3 + 2)
    fbxTrunc.set(fbxMagic, 0)
    const dv = new DataView(fbxTrunc.buffer)
    dv.setUint32(fbxMagic.length, 7400, true) // non-wide v7400
    const off = fbxMagic.length + 4
    dv.setUint32(off, fbxTrunc.length, true) // endOffset
    dv.setUint32(off + 4, 1, true) // numProps = 1
    dv.setUint8(off + 12, 3) // nameLen = 3
    fbxTrunc.set(enc('Foo'), off + 13)
    fbxTrunc[off + 16] = 'D'.charCodeAt(0) // double tag with only 1 byte left
    hostile.push({ name: 'trunc_prop.fbx', bytes: fbxTrunc })
  }

  // 450 deterministic pseudo-random blobs + signature-prefixed structured fuzz across every format
  const exts = ['.ply', '.stl', '.obj', '.gltf', '.glb', '.fbx', '.usda', '.usdc', '.usdz', '.abc', '.bin']
  const prefixes = [
    enc('ply\nformat binary_little_endian 1.0\nend_header\n'),
    enc('Kaydara FBX Binary  \0\x1a\0'),
    enc('Ogawa'),
    enc('PXR-USDC'),
    enc('{"asset":{"version":"2.0"},'),
  ]
  for (let i = 0; i < 450; i++) {
    const len = (i * 37) % 512
    const bytes = new Uint8Array(crypto.randomBytes(len))
    if (i < prefixes.length * 10) {
      const pref = prefixes[i % prefixes.length]
      const merged = new Uint8Array(pref.length + bytes.length)
      merged.set(pref, 0)
      merged.set(bytes, pref.length)
      hostile.push({ name: `pref_fuzz_${i}${exts[i % exts.length]}`, bytes: merged })
    } else {
      hostile.push({ name: `fuzz_${i}${exts[i % exts.length]}`, bytes })
    }
  }

  assert.ok(hostile.length >= 500)
  for (const h of hostile) {
    const res = inspectBytes(h.bytes, h.declaredSize ?? h.bytes.length, h.name)
    assert.equal(typeof res.kind, 'string')
    assert.equal(typeof res.blender.verdict, 'string')
    assert.ok(Array.isArray(res.notes))
  }

  // Prototype-chain keys in PLY scalar types and OBJ keywords must never hang or leak functions
  const plyProtoHeader = new TextEncoder().encode(
    'ply\nformat binary_little_endian 1.0\nelement face 2\nproperty list toString uint vertex_indices\nend_header\n',
  )
  const plyProtoBuf = new Uint8Array(plyProtoHeader.length + 20)
  plyProtoBuf.set(plyProtoHeader, 0)
  const plyProtoRes = inspectBytes(plyProtoBuf, plyProtoBuf.length, 'proto-hang.ply')
  assert.equal(plyProtoRes.blender.verdict, 'fails')

  for (const badType of ['constructor', 'valueOf', '__proto__', 'hasOwnProperty']) {
    const scalarBuf = new TextEncoder().encode(`ply\nformat ascii 1.0\nelement vertex 1\nproperty ${badType} x\nend_header\n0\n`)
    const scalarRes = inspectBytes(scalarBuf, scalarBuf.length, `proto-${badType}.ply`)
    assert.equal(scalarRes.blender.verdict, 'fails')
  }

  const objProtoBuf = new TextEncoder().encode('toString 1 2 3\nconstructor foo\nv 0 0 0\n')
  const objProtoRes = inspectBytes(objProtoBuf, objProtoBuf.length, 'proto.obj')
  for (const row of objProtoRes.anatomy) {
    assert.equal(typeof row.note, 'string')
  }

  // GLB non-object JSON chunk roots (null, array, string, number) must fail cleanly without throwing
  for (const rawJson of ['null', '[]  ', '"hi"', '123 ']) {
    const jsonBytes = new TextEncoder().encode(rawJson)
    const glb = new Uint8Array(20 + jsonBytes.length)
    const view = new DataView(glb.buffer)
    glb.set([0x67, 0x6c, 0x54, 0x46], 0)
    view.setUint32(4, 2, true)
    view.setUint32(8, glb.length, true)
    view.setUint32(12, jsonBytes.length, true)
    view.setUint32(16, 0x4e4f534a, true)
    glb.set(jsonBytes, 20)
    const glbRes = inspectBytes(glb, glb.length, 'non-object-root.glb')
    assert.equal(glbRes.blender.verdict, 'fails')
  }
})

test('format-inspector CLI: direct shebang execution + --help, empty file, missing file, directory, and bad --sample', () => {
  const directBin = spawnSync(CLI_PATH, ['--sample', 'ply-splat', '--json'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 15_000,
  })
  assert.equal(directBin.status, 0, `Direct shebang exec failed: ${directBin.stderr}`)
  assert.equal(JSON.parse(directBin.stdout).kind, 'ply')

  const help = runCli(['--help'])
  assert.equal(help.status, 0)
  assert.ok(help.stdout.includes('Usage:'))

  const missing = runCli(['/tmp/definitely-does-not-exist-bapi-test.ply'])
  assert.equal(missing.status, 2)
  assert.ok(missing.stderr.includes('Cannot read'))

  const dirRun = runCli([REPO_ROOT])
  assert.equal(dirRun.status, 2)
  assert.ok(dirRun.stderr.includes('Not a regular file'))

  const badSample = runCli(['--sample', 'nonexistent-sample'])
  assert.equal(badSample.status, 2)
  assert.ok(badSample.stderr.includes('Unknown sample'))

  // ANSI escape injection neutralization in pretty terminal output
  const ansiPlyPath = path.join(os.tmpdir(), `bapi-ansi-${Date.now()}.ply`)
  fs.writeFileSync(
    ansiPlyPath,
    'ply\nformat ascii 1.0\ncomment \x1b[31mINJECTED\x1b[0m\x1b]0;PWNED\x07\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n',
  )
  try {
    const prettyAnsi = runCli([ansiPlyPath])
    assert.equal(prettyAnsi.status, 0)
    assert.ok(!prettyAnsi.stdout.includes('\x1b'), 'raw ESC sequence leaked to terminal output')
    assert.ok(!prettyAnsi.stdout.includes('\x07'), 'raw BEL control char leaked to terminal output')
  } finally {
    fs.rmSync(ansiPlyPath, { force: true })
  }

  const emptyPath = path.join(os.tmpdir(), `bapi-empty-${Date.now()}.ply`)
  fs.writeFileSync(emptyPath, new Uint8Array(0))
  try {
    const emptyJson = runCli([emptyPath, '--json'])
    assert.equal(emptyJson.status, 0)
    const parsed = JSON.parse(emptyJson.stdout)
    assert.equal(parsed.fileSize, 0)
    assert.equal(parsed.kind, 'unknown')
  } finally {
    fs.rmSync(emptyPath, { force: true })
  }
})
