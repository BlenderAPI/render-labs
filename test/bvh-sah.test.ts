import test from 'node:test'
import assert from 'node:assert/strict'
import {
  NODE_BYTES,
  SCENE_ORDER,
  SCENES,
  WORLD_H,
  WORLD_W,
  buildBvh,
  cellCenter,
  makeRay,
  sahCost,
  sceneScoreboard,
  traverseBvh,
  traverseFlat,
  type BinCount,
  type BuildStrategy,
  type CostMeasure,
} from '../packages/bvh-sah/index.ts'

test('bvh-sah: differential exact-hit proof over 17,280 rays vs brute-force traverseFlat', () => {
  const strategies: readonly BuildStrategy[] = ['sah', 'midpoint']
  const bins: readonly BinCount[] = [8, 16]
  const measures: readonly CostMeasure[] = ['perimeter2d', 'surface3d']

  let totalRays = 0
  let totalHits = 0

  // 3 scenes x 2 strategies x 2 bins x 2 measures = 24 distinct BVHs x 720 rays = 17,280 rays
  for (const sceneId of SCENE_ORDER) {
    const scene = SCENES[sceneId]
    for (const strategy of strategies) {
      for (const binCount of bins) {
        for (const measure of measures) {
          const bvh = buildBvh(scene, strategy, binCount, measure)
          assert.ok(bvh.nodes.length > 0, `empty BVH for ${sceneId}/${strategy}`)

          // Structural containment invariant: every leaf AABB contains all vertices of its triangles
          for (const node of bvh.nodes) {
            if (node.isLeaf && node.primCount > 0) {
              for (let k = 0; k < node.primCount; k++) {
                const tri = scene.tris[bvh.primIdx[node.firstPrimIdx + k]]
                for (const pt of [tri.a, tri.b, tri.c]) {
                  assert.ok(pt.x >= node.bounds.minX - 1e-9 && pt.x <= node.bounds.maxX + 1e-9)
                  assert.ok(pt.y >= node.bounds.minY - 1e-9 && pt.y <= node.bounds.maxY + 1e-9)
                }
              }
            }
          }

          // Shoot 720 rays from 5 origins across the full 2D world
          const origins = [
            { x: 4, y: WORLD_H * 0.5 },
            { x: WORLD_W - 4, y: WORLD_H * 0.25 },
            { x: WORLD_W * 0.5, y: 4 },
            { x: WORLD_W * 0.2, y: WORLD_H - 4 },
            { x: WORLD_W * 0.5, y: WORLD_H * 0.5 },
          ]
          for (const origin of origins) {
            for (let c = 0; c < 12; c++) {
              for (let r = 0; r < 12; r++) {
                const target = cellCenter(Math.floor((c * 32) / 12), Math.floor((r * 18) / 12))
                if (Math.hypot(target.x - origin.x, target.y - origin.y) < 1e-3) continue
                const ray = makeRay(origin, target)
                const fast = traverseBvh(bvh, ray, false)
                const ref = traverseFlat(scene, ray)
                totalRays++
                assert.equal(
                  fast.closestTri,
                  ref.closestTri,
                  `hitTri mismatch on ${sceneId}/${strategy}/${binCount}/${measure}`,
                )
                if (ref.closestT === null) {
                  assert.equal(fast.closestT, null)
                } else {
                  totalHits++
                  assert.notEqual(fast.closestT, null)
                  assert.ok(
                    Math.abs((fast.closestT as number) - ref.closestT) < 1e-9,
                    `closestT mismatch: ${fast.closestT} vs ${ref.closestT}`,
                  )
                }
              }
            }
          }
        }
      }
    }
  }

  assert.ok(totalRays >= 15000, `expected >= 15000 rays, got ${totalRays}`)
  assert.ok(totalHits >= 5000, `expected >= 5000 real hits (not empty rays), got ${totalHits}`)
})

test('bvh-sah: 32-byte node invariant, SAH cost formula, and SAH win on clustered scene', () => {
  assert.equal(NODE_BYTES, 32)
  assert.ok(sahCost(4, 10, 4, 10, 40) < sahCost(4, 30, 4, 30, 40))
  const board = sceneScoreboard(8, 'perimeter2d')
  assert.equal(board.length, 3)
  const clustered = board.find((s) => s.scene === 'clustered')
  assert.ok(clustered)
  assert.ok(clustered.sahMean < clustered.midMean && clustered.delta < 0, 'SAH should visit fewer boxes than midpoint on clustered scene')
})
