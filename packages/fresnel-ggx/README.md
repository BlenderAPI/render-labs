# @blenderapi/fresnel-ggx

Exact complex conductor Fresnel reflectance backed by measured Johnson & Christy / Rakic spectral `(n, k)` optical tables (26 conductors + 32 dielectrics from `refractiveindex.info`, CC0 1.0), plus GGX/Beckmann NDFs, Smith masking-shadowing, and VNDF importance sampling.

[![Fresnel & GGX Microfacet interactive browser lab demo](../../assets/fresnel-ggx.webp)](https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab)

Built by **[BlenderAPI](https://blenderapi.com)** · [View full Fresnel & GGX Microfacet writeup & lab](https://blenderapi.com/render-glossary/shaders/fresnel-microfacet-ggx-explorer#lab)

## Usage (CI-Verified)

```ts
import { MEASURED_CONDUCTORS, fresnelConductor, f82EdgeTint, ndfProjectedArea, sampleGgxVndf } from './packages/fresnel-ggx/index.ts'

const gold = MEASURED_CONDUCTORS.gold
const rNormal = fresnelConductor(1.0, gold.n[0], gold.k[0]).avg
const f82Tint = f82EdgeTint(gold.n[0], gold.k[0])
const ggxArea = ndfProjectedArea('ggx', 0.35)
const halfVec = sampleGgxVndf(0.5, 0.866, 0.35, 0.4, 0.7)

console.log({ rNormal: Number(rNormal.toFixed(4)), f82Tint: Number(f82Tint.toFixed(4)), ggxArea, halfVec })
```

## Verified Invariants

| Property | Measured Guarantee |
| --- | --- |
| **Dielectric & conductor laws** | Exact Brewster `Rp < 1e-12`, grazing `F -> 1`, `Rs >= Rp` across all 26 measured conductors |
| **NDF & Smith normalization** | GGX & Beckmann projected-area integral within `2e-3` of `1.0`; `0 <= G2 <= min(G1(L), G1(V))` |
| **VNDF & energy conservation** | 5,000 GGX VNDF samples unit-length & upper-hemisphere; single-scatter directional albedo `<= 1` |

## Key Exports

`fresnelConductor` · `fresnelDielectric` · `f82EdgeTint` · `ndf` · `smithG1` · `smithG2` · `sampleGgxVndf` · `directionalAlbedo` · `MEASURED_CONDUCTORS` · `MEASURED_DIELECTRICS`

Zero runtime dependencies. Checked with `tsc --noEmit --strict` and verified on Node 22+ and Node 24+.

## License

MIT. Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)).
