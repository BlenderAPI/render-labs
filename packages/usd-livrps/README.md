# @blenderapi/usd-livrps

Deterministic OpenUSD composition arc evaluator modeling the `L > I > V > R > P > S` (`Local > Inherits > VariantSets > References > Payloads > Specializes`) prim stack, `#usda 1.0` layer generator, and 64-byte uncompressed USDZ archive alignment calculator.

[![OpenUSD LIVRPS & USDZ Alignment interactive browser lab demo](../../assets/usd-livrps.webp)](https://blenderapi.com/render-glossary/geometry/usd-file-format#lab)

Built by **[BlenderAPI](https://blenderapi.com)** · [View full OpenUSD LIVRPS & USDZ Alignment writeup & lab](https://blenderapi.com/render-glossary/geometry/usd-file-format#lab)

## Usage (CI-Verified)

```ts
import { resolveAll, layerText, usdzLayout } from './packages/usd-livrps/index.ts'

const { stack, resolved } = resolveAll({ muted: new Set(), look: 'hero', loaded: true })
const zip = usdzLayout([{ name: 'hero.usdc', size: 2048 }, { name: 'tex/albedo.png', size: 8192 }])

console.log({ stackDepth: stack.length, displayColor: resolved.displayColor.value, aligned64: zip.records.every((r) => r.data % 64 === 0), header: layerText('shot.usda', 'hero').split('\n')[0] })
```

## Verified Invariants

| Property | Measured Guarantee |
| --- | --- |
| **384-state LIVRPS dominance** | Exhaustive verification over all `2^6` mute masks x 3 looks x payload load states: strongest arc always wins |
| **1,000-layout USDZ 64B proof** | 1,000 randomized archive layouts satisfy `record.data % 64 === 0` with zero byte overlap |
| **Valid USDA layers** | All 6 layer files x 3 looks emit valid `#usda 1.0` headers |

## Key Exports

`resolveAll` · `primStack` · `resolve` · `allComposeStates` · `layerText` · `usdzLayout` · `usdzExtraSize` · `ARCS`

Zero runtime dependencies. Checked with `tsc --noEmit --strict` and verified on Node 22+ and Node 24+.

## License

MIT. Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)).
