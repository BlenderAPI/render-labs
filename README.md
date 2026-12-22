# BlenderAPI Render Labs

[![npm version](https://img.shields.io/npm/v/%40blenderapi%2Frender-labs)](https://www.npmjs.com/package/@blenderapi/render-labs)
[![CI](https://github.com/BlenderAPI/render-labs/actions/workflows/ci.yml/badge.svg)](https://github.com/BlenderAPI/render-labs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/BlenderAPI/render-labs/blob/master/LICENSE)

Zero-dependency TypeScript math kernels, UV solvers, OpenUSD composition evaluators, and binary 3D format parsers extracted directly from the interactive browser tools on [blenderapi.com/render-glossary](https://blenderapi.com/render-glossary).

Built by **[BlenderAPI](https://blenderapi.com)** · [Explore all 50 render guides & browser labs](https://blenderapi.com/render-glossary)

---

## Wave 1 Packages (MIT)

| Package | What It Computes | Live Interactive Browser Lab |
| --- | --- | --- |
| [`@blenderapi/render-labs/bvh-sah`](https://github.com/BlenderAPI/render-labs/tree/master/packages/bvh-sah) | Binned SAH vs. Midpoint 2D BVH builder, IntersectBVH stack tracer, and 32-byte node layout. | [Open live lab ->](https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab) |
| [`@blenderapi/render-labs/fresnel-ggx`](https://github.com/BlenderAPI/render-labs/tree/master/packages/fresnel-ggx) | Exact complex conductor Fresnel (Johnson & Christy / Rakic optical constants) and GGX microfacet math. | [Open live lab ->](https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab) |
| [`@blenderapi/render-labs/tone-mapping`](https://github.com/BlenderAPI/render-labs/tree/master/packages/tone-mapping) | AgX inset/outset sigmoid, Filmic, Khronos PBR Neutral, ACES RRT+ODT, and Rec.709 / sRGB OETF+EOTF. | [Open live lab ->](https://blenderapi.com/render-glossary/color/tone-mapping#lab) |
| [`@blenderapi/render-labs/uv-unwrap`](https://github.com/BlenderAPI/render-labs/tree/master/packages/uv-unwrap) | Deterministic LSCM, ABF, and SLIM UV parameterization solvers with angle and area stretch metrics. | [Open live lab ->](https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab) |
| [`@blenderapi/render-labs/usd-livrps`](https://github.com/BlenderAPI/render-labs/tree/master/packages/usd-livrps) | OpenUSD Local/Inherits/VariantSets/References/Payloads/Specializes arc resolver and 64-byte USDZ layout. | [Open live lab ->](https://blenderapi.com/render-glossary/geometry/usd-file-format#lab) |
| [`@blenderapi/render-labs/format-inspector`](https://github.com/BlenderAPI/render-labs/tree/master/packages/format-inspector) | Zero-dependency binary/ASCII header inspector for PLY (incl. 3DGS SH degree), STL, OBJ, glTF/GLB, FBX, USD, and Alembic. | [Open live lab ->](https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab) |

---

## Live Lab Previews (Click Any Preview to Run in Browser)

| BVH SAH vs. Midpoint | Tone Mapping (AgX vs. Standard) |
| :---: | :---: |
| [![BVH SAH Demo](https://raw.githubusercontent.com/BlenderAPI/render-labs/master/assets/bvh-sah.webp)](https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab)<br/>[BVH & SAH writeup & lab](https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab) · **[BlenderAPI](https://blenderapi.com)** | [![Tone Mapping AgX Demo](https://raw.githubusercontent.com/BlenderAPI/render-labs/master/assets/tone-mapping.webp)](https://blenderapi.com/render-glossary/color/tone-mapping#lab)<br/>[Tone Mapping writeup & lab](https://blenderapi.com/render-glossary/color/tone-mapping#lab) · **[BlenderAPI](https://blenderapi.com)** |

| Fresnel & GGX Microfacet | UV Unwrapping (LSCM / ABF / SLIM) |
| :---: | :---: |
| [![Fresnel GGX Demo](https://raw.githubusercontent.com/BlenderAPI/render-labs/master/assets/fresnel-ggx.webp)](https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab)<br/>[Fresnel & GGX writeup & lab](https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab) · **[BlenderAPI](https://blenderapi.com)** | [![UV Unwrap Demo](https://raw.githubusercontent.com/BlenderAPI/render-labs/master/assets/uv-unwrap.webp)](https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab)<br/>[UV Unwrapping writeup & lab](https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab) · **[BlenderAPI](https://blenderapi.com)** |

| OpenUSD LIVRPS Composition | 3D File Format & PLY/3DGS Inspector |
| :---: | :---: |
| [![OpenUSD LIVRPS Demo](https://raw.githubusercontent.com/BlenderAPI/render-labs/master/assets/usd-livrps.webp)](https://blenderapi.com/render-glossary/geometry/usd-file-format#lab)<br/>[OpenUSD writeup & lab](https://blenderapi.com/render-glossary/geometry/usd-file-format#lab) · **[BlenderAPI](https://blenderapi.com)** | [![3D Format Inspector Demo](https://raw.githubusercontent.com/BlenderAPI/render-labs/master/assets/format-inspector.webp)](https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab)<br/>[3D File Formats writeup & lab](https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab) · **[BlenderAPI](https://blenderapi.com)** |

---

## Quickstart

### CLI (`inspect-3d`, Node 20 / 22 / 24, zero dependencies, zero install scripts)

```bash
# Install globally from npm
npm install -g @blenderapi/render-labs
inspect-3d --sample ply-splat
inspect-3d ./scan.ply --json

# Or run directly via npx without installing
npx --package=@blenderapi/render-labs inspect-3d --sample ply-splat
```

### TypeScript / ESM Library

```bash
npm install @blenderapi/render-labs
```

```ts
import { SCENES, buildBvh } from '@blenderapi/render-labs/bvh-sah'
import { getToneOperator } from '@blenderapi/render-labs/tone-mapping'
import { INSPECTOR_SAMPLES, inspectBytes } from '@blenderapi/render-labs/format-inspector'

const bvh = buildBvh(SCENES.clustered, 'sah', 8, 'surface3d')
const agxOut: [number, number, number] = [0, 0, 0]
getToneOperator('agx').curve(1, 1, 1, agxOut)
const sample = INSPECTOR_SAMPLES.find((s) => s.id === 'ply-splat')!
const bytes = sample.build()
const report = inspectBytes(bytes, bytes.length, sample.fileName)
console.log({ bvhNodes: bvh.nodes.length, agxOut, format: report.kind })
```

### Clone & Run Source Tests (Zero Installs on Node 22.18+ / 24+)

```bash
git clone https://github.com/BlenderAPI/render-labs.git
cd render-labs
npm test
node packages/format-inspector/cli.ts --sample ply-splat --json
```

## License & Attribution

All packages in this repository are released under the [MIT License](https://github.com/BlenderAPI/render-labs/blob/master/LICENSE).
Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)). Third-party mathematical constants and optical datasets (BakingLab `ACES.hlsl`, Minimal AgX, and `refractiveindex.info` CC0 1.0) are credited in [`THIRD_PARTY_NOTICES.md`](https://github.com/BlenderAPI/render-labs/blob/master/THIRD_PARTY_NOTICES.md).
