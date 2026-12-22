# @blenderapi/format-inspector

Zero-dependency binary and ASCII 3D file header inspector supporting 10 formats (`PLY`, `STL`, `OBJ`, `glTF`, `GLB`, `FBX`, `USDA`, `USDC`, `USDZ`, `Alembic`) with automatic 3D Gaussian Splatting spherical harmonics degree detection, truncation checks, Blender import verdicts, and a standalone CLI.

[![3D File Formats & PLY Inspector interactive browser lab demo](../../assets/format-inspector.webp)](https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab)

Built by **[BlenderAPI](https://blenderapi.com)** · [View full 3D File Formats & PLY Inspector writeup & lab](https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab)

## Usage (CI-Verified)

```ts
import { inspectBytes, INSPECTOR_SAMPLES } from './packages/format-inspector/index.ts'

const splat = INSPECTOR_SAMPLES.find((s) => s.id === 'ply-splat')!
const bytes = splat.build()
const res = inspectBytes(bytes, bytes.length, splat.fileName)

console.log({ kind: res.kind, verdict: res.blender.verdict, operator: res.blender.operator, stats: res.stats.slice(0, 4) })
```

## CLI Usage (Zero Dependencies)

```bash
# Inspect any local .ply, .stl, .obj, .gltf, .glb, .fbx, .usd(a/c/z), or .abc file
node packages/format-inspector/cli.ts ./scan.ply

# Machine-readable JSON (100% pure stdout for pipelines and agents)
node packages/format-inspector/cli.ts ./splat.ply --json

# Run against built-in 3D Gaussian Splatting sample
node packages/format-inspector/cli.ts --sample ply-splat
```

Example output on a binary 3DGS splat file:

```text
splats_sh3.ply  [PLY, binary little-endian]  (125.6 KB)
Verdict: CAVEATS  |  Operator: bpy.ops.wm.ply_import
Magic:   70 6c 79 0a 66 6f 72 6d 61 74 20 62 69 6e 61 72
  Encoding               binary little-endian 1.0
  Header                 1,605 B, 67 lines
  Vertices               512
  Vertex stride          248 B per vertex
  3D Gaussian splat      yes, spherical harmonics degree 3 (45 f_rest coefficients)
  Payload                124.0 KB declared, 124.0 KB on disk
```

## Verified Invariants

| Property | Measured Guarantee |
| --- | --- |
| **10/10 format sniff coverage** | Verified against real headers for PLY, STL, OBJ, glTF, GLB, FBX, USDA, USDC, USDZ, and Alembic Ogawa |
| **500+ adversarial fuzz inputs** | Zero crashes on empty, random, truncated, corrupt JSON, and 4.29B-triangle (`0xFFFFFFFF`) OOM-trap STL headers |
| **Real-disk CLI E2E** | Verified on temp files across all 6 sample formats; `--json` emits pure JSON; invalid paths exit with code `2` |

## Key Exports

`inspectBytes` · `inspectFile` · `sniffKind` · `INSPECTOR_SAMPLES` · `formatBytes` · `formatBounds` · `type InspectResult` · `type SniffedKind`

Zero runtime dependencies. Checked with `tsc --noEmit --strict` and verified on Node 22+ and Node 24+.

## License

MIT. Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)).
