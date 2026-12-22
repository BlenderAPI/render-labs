# BlenderAPI Render Labs

Zero-dependency TypeScript math kernels, UV solvers, OpenUSD composition evaluators, and binary 3D format parsers extracted directly from the interactive browser tools on [blenderapi.com/render-glossary](https://blenderapi.com/render-glossary).

Built by **[BlenderAPI](https://blenderapi.com)** · [Explore all 50 render guides & browser labs](https://blenderapi.com/render-glossary)

---

## Wave 1 Packages (MIT)

| Package | What It Computes | Live Interactive Browser Lab |
| --- | --- | --- |
| [`bvh-sah`](./packages/bvh-sah) | Binned SAH vs. Midpoint 2D BVH builder, IntersectBVH stack tracer, and 32-byte node layout. | [Open live lab ->](https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab) |
| [`fresnel-ggx`](./packages/fresnel-ggx) | Exact complex conductor Fresnel (Johnson & Christy / Rakic optical constants) and GGX microfacet math. | [Open live lab ->](https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab) |
| [`tone-mapping`](./packages/tone-mapping) | AgX inset/outset sigmoid, Filmic, Khronos PBR Neutral, ACES RRT+ODT, and Rec.709 / sRGB OETF+EOTF. | [Open live lab ->](https://blenderapi.com/render-glossary/color/tone-mapping#lab) |
| [`uv-unwrap`](./packages/uv-unwrap) | Deterministic LSCM, ABF, and SLIM UV parameterization solvers with angle and area stretch metrics. | [Open live lab ->](https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab) |
| [`usd-livrps`](./packages/usd-livrps) | OpenUSD Local/Inherits/VariantSets/References/Payloads/Specializes arc resolver and 64-byte USDZ layout. | [Open live lab ->](https://blenderapi.com/render-glossary/geometry/usd-file-format#lab) |
| [`format-inspector`](./packages/format-inspector) | Zero-dependency binary/ASCII header inspector for PLY (incl. 3DGS SH degree), STL, OBJ, glTF/GLB, FBX, USD, and Alembic. | [Open live lab ->](https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab) |

---

## Live Lab Previews (Click Any Preview to Run in Browser)

| BVH SAH vs. Midpoint | Tone Mapping (AgX vs. Standard) |
| :---: | :---: |
| [![BVH SAH Demo](./assets/bvh-sah.webp)](https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab)<br/>[BVH & SAH writeup & lab](https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab) · **[BlenderAPI](https://blenderapi.com)** | [![Tone Mapping AgX Demo](./assets/tone-mapping.webp)](https://blenderapi.com/render-glossary/color/tone-mapping#lab)<br/>[Tone Mapping writeup & lab](https://blenderapi.com/render-glossary/color/tone-mapping#lab) · **[BlenderAPI](https://blenderapi.com)** |

| Fresnel & GGX Microfacet | UV Unwrapping (LSCM / ABF / SLIM) |
| :---: | :---: |
| [![Fresnel GGX Demo](./assets/fresnel-ggx.webp)](https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab)<br/>[Fresnel & GGX writeup & lab](https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab) · **[BlenderAPI](https://blenderapi.com)** | [![UV Unwrap Demo](./assets/uv-unwrap.webp)](https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab)<br/>[UV Unwrapping writeup & lab](https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab) · **[BlenderAPI](https://blenderapi.com)** |

| OpenUSD LIVRPS Composition | 3D File Format & PLY/3DGS Inspector |
| :---: | :---: |
| [![OpenUSD LIVRPS Demo](./assets/usd-livrps.webp)](https://blenderapi.com/render-glossary/geometry/usd-file-format#lab)<br/>[OpenUSD writeup & lab](https://blenderapi.com/render-glossary/geometry/usd-file-format#lab) · **[BlenderAPI](https://blenderapi.com)** | [![3D Format Inspector Demo](./assets/format-inspector.webp)](https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab)<br/>[3D File Formats writeup & lab](https://blenderapi.com/render-glossary/geometry/3d-file-formats#lab) · **[BlenderAPI](https://blenderapi.com)** |

---

## Quickstart

Install globally from GitHub (pre-built zero-dependency ESM in `dist/`, zero install scripts, works on Node 20 / 22 / 24):

```bash
npm install -g github:BlenderAPI/render-labs
inspect-3d --sample ply-splat
inspect-3d ./scan.ply --json
```

Or clone and run directly on Node 22.18+ / 24+ with zero installs:

```bash
git clone https://github.com/BlenderAPI/render-labs.git
cd render-labs

# Run full invariant, differential, fuzz, CLI, and README doctest suite
npm test

# Inspect a 3D Gaussian Splatting PLY header (or pass any local .ply/.glb/.stl/.fbx/.usd)
node packages/format-inspector/cli.ts --sample ply-splat
node packages/format-inspector/cli.ts --sample ply-splat --json
```

## License & Attribution

All packages in this repository are released under the [MIT License](./LICENSE).
Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)). Third-party mathematical constants and optical datasets (BakingLab `ACES.hlsl`, Minimal AgX, and `refractiveindex.info` CC0 1.0) are credited in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
