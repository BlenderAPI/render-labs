# @blenderapi/bvh-sah

Deterministic 2D Bounding Volume Hierarchy builder comparing Binned Surface Area Heuristic (SAH) against midpoint partitioning, paired with an exact `IntersectBVH` stack tracer and 32-byte cache-line node layout.

[![BVH & Surface Area Heuristic interactive browser lab demo](../../assets/bvh-sah.webp)](https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab)

Built by **[BlenderAPI](https://blenderapi.com)** · [View full BVH & Surface Area Heuristic writeup & lab](https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab)

## Usage (CI-Verified)

```ts
import { SCENES, buildBvh, makeRay, traverseBvh, traverseFlat, sceneScoreboard } from './packages/bvh-sah/index.ts'

const bvh = buildBvh(SCENES.clustered, 'sah', 8, 'perimeter2d')
const ray = makeRay({ x: 8, y: 180 }, { x: 620, y: 180 })
const fast = traverseBvh(bvh, ray, false)
const ref = traverseFlat(SCENES.clustered, ray)
const board = sceneScoreboard(8, 'perimeter2d')

console.log({ closestTri: fast.closestTri, matchesBruteForce: fast.closestTri === ref.closestTri, board })
```

## Verified Invariants

| Property | Measured Guarantee |
| --- | --- |
| **Differential ray accuracy** | 17,280 rays across 24 BVHs vs. brute-force `traverseFlat`: `0` hit mismatches, `abs(dt) < 1e-9` |
| **Leaf AABB containment** | Every triangle vertex in every leaf strictly enclosed inside its node bounds |
| **Node packing & SAH win** | `NODE_BYTES === 32`; Binned SAH beats Midpoint mean box visits on clustered geometry |

## Key Exports

`buildBvh` · `traverseBvh` · `traverseFlat` · `binnedSah` · `midpointPartition` · `sceneScoreboard` · `SCENES` · `NODE_BYTES`

Zero runtime dependencies. Checked with `tsc --noEmit --strict` and verified on Node 22+ and Node 24+.

## License

MIT. Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)).
