# @blenderapi/uv-unwrap

Self-contained UV parameterization engine implementing Angle-Based Flattening (ABF), Least Squares Conformal Maps (LSCM), and Scalable Locally Injective Mappings (SLIM), paired with island packing, mip bleed math, and angle/area stretch metrics.

[![UV Unwrapping (LSCM, ABF, SLIM) interactive browser lab demo](../../assets/uv-unwrap.webp)](https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab)

Built by **[BlenderAPI](https://blenderapi.com)** · [View full UV Unwrapping (LSCM, ABF, SLIM) writeup & lab](https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab)

## Usage (CI-Verified)

```ts
import { unwrap, packIslands, computeUv, normalizeUvState } from './packages/uv-unwrap/index.ts'

const solved = unwrap({ mesh: 'cube', seams: 'clean', solver: 'slim', slimIterations: 6, applyScale: false, zScale: 1 })
const packed = packIslands(solved, 0.02)
const report = computeUv(normalizeUvState({ mesh: 'cylinder', seams: 'clean', solver: 'slim', applyScale: true, zScale: 3 }))

console.log({ charts: solved.charts.charts.length, efficiency: Number(packed.efficiency.toFixed(3)), areaMean: report.metrics.areaMean })
```

## Verified Invariants

| Property | Measured Guarantee |
| --- | --- |
| **Exhaustive 36-config matrix** | All 4 meshes x 3 solvers (`lscm`, `abf`, `slim`) x 3 seam modes produce `0` NaN/Inf UVs |
| **Packing bounds** | `packIslands` respects margins and stays strictly inside `[0, 1]^2` with efficiency in `(0, 1]` |
| **Stretch reduction** | Applying scale + SLIM lowers mean area stretch vs. unapplied LSCM on non-uniformly scaled cylinders |

## Key Exports

`unwrap` · `packIslands` · `computeUv` · `uvMetrics` · `safeMipLevel` · `buildMesh` · `lscm` · `abf` · `SlimRun`

Zero runtime dependencies. Checked with `tsc --noEmit --strict` and verified on Node 22+ and Node 24+.

## License

MIT. Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)).
