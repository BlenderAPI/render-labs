# @blenderapi/tone-mapping

Nine display-transform operators in pure TypeScript: Troy Sobotka AgX (base + punchy with inset/outset matrices and 16.5-stop log2 shaper), Khronos PBR Neutral, ACES Hill, ACES Narkowicz, Filmic, Hable, Reinhard-Jodie, and Standard clip, plus OkLab hue-drift diagnostics.

[![Tone Mapping (AgX, Filmic, ACES) interactive browser lab demo](../../assets/tone-mapping.webp)](https://blenderapi.com/render-glossary/color/tone-mapping#lab)

Built by **[BlenderAPI](https://blenderapi.com)** · [View full Tone Mapping (AgX, Filmic, ACES) writeup & lab](https://blenderapi.com/render-glossary/color/tone-mapping#lab)

## Usage (CI-Verified)

```ts
import { toneMap, computeDiagnostics, srgbOetf, srgbEotf } from './packages/tone-mapping/index.ts'

const agx = toneMap('agx', [4.0, 0.25, 0.05], 0)
const diag = computeDiagnostics('agx')
const roundTrip = srgbEotf(srgbOetf(0.18))

console.log({ agx, headroomStops: diag.headroomStops, maxHueDriftDeg: diag.maxHueDriftDeg, roundTrip })
```

## Verified Invariants

| Property | Measured Guarantee |
| --- | --- |
| **sRGB OETF/EOTF precision** | 1,001-point round-trip error `< 1e-6` with exact `0` and `1` boundary preservation |
| **Monotonicity & NaN safety** | All 9 operators strictly luminance-monotone across `[-8, +8]` EV and bounded in `[0, 1]` under `NaN`/`Infinity` |
| **Highlight fidelity** | AgX strictly exceeds `standard` clip on highlight headroom stops and Notorious Six hue preservation |

## Key Exports

`toneMap` · `TONE_OPERATORS` · `computeDiagnostics` · `srgbOetf` · `srgbEotf` · `agxSigmoid` · `linearSrgbToOklab` · `hueTrail`

Zero runtime dependencies. Checked with `tsc --noEmit --strict` and verified on Node 22+ and Node 24+.

## License

MIT. Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)).
