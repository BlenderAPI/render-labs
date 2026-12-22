/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/engines/bounding-volume-hierarchy#lab
 */
/**
 * Deterministic BVH engine for the BVH construction and traversal lab.
 *
 * Educational model, not a renderer measurement: scenes are 2D triangles drawn on the
 * canvas, each extruded into a prism with a fixed height so every split can be scored
 * twice. The 2D perimeter is the analog of surface area for 2D rays (the chance that a
 * random line crosses a convex region is proportional to its perimeter), and the 3D box
 * surface area is the measure a production builder uses.
 *
 * Layout follows the compact index-pool style: one flat node pool with capacity 2N - 1,
 * children allocated in pairs (right = left + 1), and leaves referencing a contiguous
 * slice of a primitive index array.
 */
export const BVH_LAB_SEED = 4302;
export const WORLD_W = 640;
export const WORLD_H = 360;
export const GRID_COLS = 32;
export const GRID_ROWS = 18;
export const LEAF_MAX_PRIMS = 2;
export const MAX_DEPTH = 12;
export const COST_TRAV = 1;
export const COST_ISECT = 1;
export const NODE_BYTES = 32;
/* ------------------------------------------------------------------ scenes */
function mulberry32(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function makeTri(id, a, b, c, zMin, zMax) {
    return {
        id,
        a,
        b,
        c,
        bounds: {
            minX: Math.min(a.x, b.x, c.x),
            minY: Math.min(a.y, b.y, c.y),
            minZ: zMin,
            maxX: Math.max(a.x, b.x, c.x),
            maxY: Math.max(a.y, b.y, c.y),
            maxZ: zMax,
        },
        cx: (a.x + b.x + c.x) / 3,
        cy: (a.y + b.y + c.y) / 3,
    };
}
function round1(v) {
    return Math.round(v * 10) / 10;
}
function smallTri(id, cx, cy, size, rot, rand) {
    const p = (k) => {
        const ang = rot + (k * Math.PI * 2) / 3 + (rand() - 0.5) * 0.5;
        const r = size * (0.8 + rand() * 0.4);
        return { x: round1(cx + Math.cos(ang) * r), y: round1(cy + Math.sin(ang) * r) };
    };
    const zMin = Math.round(rand() * 20);
    return makeTri(id, p(0), p(1), p(2), zMin, zMin + 10 + Math.round(rand() * 26));
}
function buildClustered() {
    const rand = mulberry32(BVH_LAB_SEED);
    // Two dense clusters straddle the scene's vertical center line, exactly where a midpoint plane cuts.
    const clusters = [
        { x: 322, y: 94, n: 10, r: 34 },
        { x: 322, y: 274, n: 10, r: 34 },
        { x: 120, y: 184, n: 5, r: 22 },
        { x: 540, y: 184, n: 6, r: 26 },
    ];
    const tris = [];
    for (const cl of clusters) {
        for (let i = 0; i < cl.n; i++) {
            const ang = rand() * Math.PI * 2;
            const rad = cl.r * Math.sqrt(rand());
            tris.push(smallTri(tris.length, cl.x + Math.cos(ang) * rad, cl.y + Math.sin(ang) * rad, 6 + rand() * 5, rand() * Math.PI * 2, rand));
        }
    }
    return tris;
}
function buildDiagonal() {
    const rand = mulberry32(BVH_LAB_SEED + 1);
    const tris = [];
    const start = { x: 96, y: 318 };
    const end = { x: 590, y: 54 };
    const len = Math.hypot(end.x - start.x, end.y - start.y);
    const ux = (end.x - start.x) / len;
    const uy = (end.y - start.y) / len;
    const slivers = 7;
    for (let i = 0; i < slivers; i++) {
        const t = (i + 0.5) / slivers;
        const off = (rand() - 0.5) * 34;
        const cx = start.x + (end.x - start.x) * t - uy * off;
        const cy = start.y + (end.y - start.y) * t + ux * off;
        const half = 62 + rand() * 22;
        const w = 3 + rand() * 3;
        const a = { x: round1(cx - ux * half), y: round1(cy - uy * half) };
        const b = { x: round1(cx + ux * half), y: round1(cy + uy * half) };
        const c = { x: round1(cx - uy * w), y: round1(cy + ux * w) };
        const zMin = Math.round(rand() * 8);
        tris.push(makeTri(tris.length, a, b, c, zMin, zMin + 40 + Math.round(rand() * 20)));
    }
    for (let i = 0; i < 22; i++) {
        const cx = 60 + rand() * 540;
        const cy = 30 + rand() * 300;
        tris.push(smallTri(tris.length, cx, cy, 5 + rand() * 4, rand() * Math.PI * 2, rand));
    }
    return tris;
}
function buildUniform() {
    const rand = mulberry32(BVH_LAB_SEED + 2);
    const tris = [];
    const cols = 6;
    const rows = 5;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cx = 120 + (c * 460) / (cols - 1) + (rand() - 0.5) * 30;
            const cy = 50 + (r * 260) / (rows - 1) + (rand() - 0.5) * 26;
            tris.push(smallTri(tris.length, cx, cy, 7 + rand() * 4, rand() * Math.PI * 2, rand));
        }
    }
    return tris;
}
export const SCENES = {
    clustered: {
        id: 'clustered',
        label: 'Clustered props',
        blurb: 'Two dense clusters straddle the center line, exactly where a midpoint plane cuts, with smaller groups on each side. A cost-driven plane looks for the empty gaps instead.',
        tris: buildClustered(),
        defaultOrigin: { x: 30, y: 210 },
        defaultTarget: { x: 470, y: 104 },
    },
    diagonal: {
        id: 'diagonal',
        label: 'Wide diagonal',
        blurb: 'Seven long diagonal slivers over scattered debris. Thin diagonal primitives have huge boxes, so a careless split drags them into every child.',
        tris: buildDiagonal(),
        defaultOrigin: { x: 30, y: 150 },
        defaultTarget: { x: 560, y: 210 },
    },
    uniform: {
        id: 'uniform',
        label: 'Uniform grid',
        blurb: 'An evenly jittered grid. Midpoint and SAH land close together here, which is the honest control for the other two scenes.',
        tris: buildUniform(),
        defaultOrigin: { x: 30, y: 196 },
        defaultTarget: { x: 600, y: 132 },
    },
};
export const SCENE_ORDER = ['clustered', 'diagonal', 'uniform'];
/* ------------------------------------------------------------- bounds math */
const EMPTY_AABB = {
    minX: Infinity,
    minY: Infinity,
    minZ: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
    maxZ: -Infinity,
};
export function unionAabb(a, b) {
    return {
        minX: Math.min(a.minX, b.minX),
        minY: Math.min(a.minY, b.minY),
        minZ: Math.min(a.minZ, b.minZ),
        maxX: Math.max(a.maxX, b.maxX),
        maxY: Math.max(a.maxY, b.maxY),
        maxZ: Math.max(a.maxZ, b.maxZ),
    };
}
export function isEmptyAabb(b) {
    return b.maxX < b.minX;
}
export function boundsOf(tris, ids) {
    let acc = EMPTY_AABB;
    for (const id of ids)
        acc = unionAabb(acc, tris[id].bounds);
    return acc;
}
/** 2D perimeter of the box footprint, the surface-area analog for rays confined to the plane. */
export function perimeter2d(b) {
    if (isEmptyAabb(b))
        return 0;
    return 2 * (b.maxX - b.minX + (b.maxY - b.minY));
}
/** Full 3D box surface area of the extruded prism bounds. */
export function surfaceArea3d(b) {
    if (isEmptyAabb(b))
        return 0;
    const dx = b.maxX - b.minX;
    const dy = b.maxY - b.minY;
    const dz = b.maxZ - b.minZ;
    return 2 * (dx * dy + dy * dz + dz * dx);
}
export function measureOf(measure, b) {
    return measure === 'perimeter2d' ? perimeter2d(b) : surfaceArea3d(b);
}
export function area2d(b) {
    if (isEmptyAabb(b))
        return 0;
    return Math.max(0, b.maxX - b.minX) * Math.max(0, b.maxY - b.minY);
}
export function overlap2d(a, b) {
    const minX = Math.max(a.minX, b.minX);
    const minY = Math.max(a.minY, b.minY);
    const maxX = Math.min(a.maxX, b.maxX);
    const maxY = Math.min(a.maxY, b.maxY);
    if (maxX <= minX || maxY <= minY)
        return null;
    return { minX, minY, minZ: 0, maxX, maxY, maxZ: 0 };
}
/** C = C_trav + (N_L * SA_L + N_R * SA_R) / SA_P * C_isect */
export function sahCost(nL, saL, nR, saR, saP) {
    return COST_TRAV + ((nL * saL + nR * saR) / Math.max(saP, 1e-9)) * COST_ISECT;
}
function costTerms(measure, nL, left, nR, right, parent) {
    const saL = measureOf(measure, left);
    const saR = measureOf(measure, right);
    const saP = measureOf(measure, parent);
    return { saL, saR, saP, cost: sahCost(nL, saL, nR, saR, saP) };
}
export function leafCost(primCount) {
    return primCount * COST_ISECT;
}
export function costIn(measure, p) {
    return measure === 'perimeter2d' ? p.perimeter : p.surface;
}
function evaluatePartition(tris, ids, parent, axis, position, rule, plane, goesLeft) {
    const leftIds = [];
    const rightIds = [];
    for (const id of ids)
        (goesLeft(tris[id]) ? leftIds : rightIds).push(id);
    if (leftIds.length === 0 || rightIds.length === 0)
        return null;
    const leftBounds = boundsOf(tris, leftIds);
    const rightBounds = boundsOf(tris, rightIds);
    return {
        axis,
        position,
        rule,
        plane,
        leftIds,
        rightIds,
        leftBounds,
        rightBounds,
        perimeter: costTerms('perimeter2d', leftIds.length, leftBounds, rightIds.length, rightBounds, parent),
        surface: costTerms('surface3d', leftIds.length, leftBounds, rightIds.length, rightBounds, parent),
    };
}
const centroidOf = (t, axis) => (axis === 'x' ? t.cx : t.cy);
/** Midpoint split: halve the node box on its longest axis, partition by centroid. Falls back to the centroid-bounds midpoint when one side would be empty. */
export function midpointPartition(tris, ids, bounds) {
    const axis = bounds.maxX - bounds.minX >= bounds.maxY - bounds.minY ? 'x' : 'y';
    const mid = axis === 'x' ? (bounds.minX + bounds.maxX) / 2 : (bounds.minY + bounds.maxY) / 2;
    const direct = evaluatePartition(tris, ids, bounds, axis, mid, 'node-midpoint', null, (t) => centroidOf(t, axis) < mid);
    if (direct)
        return direct;
    let cMinX = Infinity;
    let cMaxX = -Infinity;
    let cMinY = Infinity;
    let cMaxY = -Infinity;
    for (const id of ids) {
        const t = tris[id];
        cMinX = Math.min(cMinX, t.cx);
        cMaxX = Math.max(cMaxX, t.cx);
        cMinY = Math.min(cMinY, t.cy);
        cMaxY = Math.max(cMaxY, t.cy);
    }
    const cAxis = cMaxX - cMinX >= cMaxY - cMinY ? 'x' : 'y';
    const cMid = cAxis === 'x' ? (cMinX + cMaxX) / 2 : (cMinY + cMaxY) / 2;
    return evaluatePartition(tris, ids, bounds, cAxis, cMid, 'centroid-midpoint', null, (t) => centroidOf(t, cAxis) < cMid);
}
function binIndex(c, cMin, extent, binCount) {
    return Math.min(binCount - 1, Math.floor(((c - cMin) * binCount) / extent));
}
function binAxis(tris, ids, parent, axis, binCount) {
    let cMin = Infinity;
    let cMax = -Infinity;
    for (const id of ids) {
        const c = centroidOf(tris[id], axis);
        cMin = Math.min(cMin, c);
        cMax = Math.max(cMax, c);
    }
    const extent = cMax - cMin;
    if (!(extent > 1e-6)) {
        return { axis, centroidMin: cMin, centroidMax: cMax, degenerate: true, bins: [], candidates: [] };
    }
    const counts = new Array(binCount).fill(0);
    const boxes = new Array(binCount).fill(EMPTY_AABB);
    for (const id of ids) {
        const t = tris[id];
        const b = binIndex(centroidOf(t, axis), cMin, extent, binCount);
        counts[b]++;
        boxes[b] = unionAabb(boxes[b], t.bounds);
    }
    const leftCount = [];
    const leftBox = [];
    let accN = 0;
    let accB = EMPTY_AABB;
    for (let i = 0; i < binCount - 1; i++) {
        accN += counts[i];
        accB = unionAabb(accB, boxes[i]);
        leftCount.push(accN);
        leftBox.push(accB);
    }
    const rightCount = new Array(binCount - 1);
    const rightBox = new Array(binCount - 1);
    accN = 0;
    accB = EMPTY_AABB;
    for (let i = binCount - 1; i > 0; i--) {
        accN += counts[i];
        accB = unionAabb(accB, boxes[i]);
        rightCount[i - 1] = accN;
        rightBox[i - 1] = accB;
    }
    const candidates = [];
    for (let k = 1; k < binCount; k++) {
        const nL = leftCount[k - 1];
        const nR = rightCount[k - 1];
        const empty = nL === 0 || nR === 0;
        const lb = leftBox[k - 1];
        const rb = rightBox[k - 1];
        const perimeter = costTerms('perimeter2d', nL, lb, nR, rb, parent);
        const surface = costTerms('surface3d', nL, lb, nR, rb, parent);
        candidates.push({
            axis,
            plane: k,
            position: cMin + (extent * k) / binCount,
            leftCount: nL,
            rightCount: nR,
            leftBounds: lb,
            rightBounds: rb,
            empty,
            perimeter: empty ? { ...perimeter, cost: Infinity } : perimeter,
            surface: empty ? { ...surface, cost: Infinity } : surface,
        });
    }
    return {
        axis,
        centroidMin: cMin,
        centroidMax: cMax,
        degenerate: false,
        bins: counts.map((count, index) => ({ index, count, bounds: boxes[index] })),
        candidates,
    };
}
export function binnedSah(tris, ids, parent, binCount) {
    return {
        binCount,
        x: binAxis(tris, ids, parent, 'x', binCount),
        y: binAxis(tris, ids, parent, 'y', binCount),
    };
}
export function bestCandidate(wb, measure) {
    let best = null;
    for (const c of [...wb.x.candidates, ...wb.y.candidates]) {
        if (c.empty)
            continue;
        if (!best || costIn(measure, c).cost < costIn(measure, best).cost)
            best = c;
    }
    return best;
}
function candidateToPartition(tris, ids, parent, wb, c) {
    const bins = c.axis === 'x' ? wb.x : wb.y;
    const extent = bins.centroidMax - bins.centroidMin;
    return evaluatePartition(tris, ids, parent, c.axis, c.position, 'binned-sah', c.plane, (t) => binIndex(centroidOf(t, c.axis), bins.centroidMin, extent, wb.binCount) < c.plane);
}
export function buildBvh(scene, strategy, binCount, measure) {
    const tris = scene.tris;
    const n = tris.length;
    const primIdx = tris.map((t) => t.id);
    const nodes = [];
    const steps = [];
    const alloc = (depth, parent, first, count) => {
        const node = {
            index: nodes.length,
            depth,
            parent,
            bounds: EMPTY_AABB,
            isLeaf: true,
            leftChild: -1,
            firstPrimIdx: first,
            primCount: count,
            subtreePrimCount: count,
            splitAxis: null,
            splitPos: null,
            overlapRatio: 0,
            stepIndex: -1,
        };
        nodes.push(node);
        return node;
    };
    const subdivide = (node) => {
        const ids = primIdx.slice(node.firstPrimIdx, node.firstPrimIdx + node.primCount);
        node.bounds = boundsOf(tris, ids);
        const workbench = ids.length >= 2 ? binnedSah(tris, ids, node.bounds, binCount) : null;
        const best = workbench ? bestCandidate(workbench, measure) : null;
        const sahBest = workbench && best ? candidateToPartition(tris, ids, node.bounds, workbench, best) : null;
        const midpoint = ids.length >= 2 ? midpointPartition(tris, ids, node.bounds) : null;
        const proposal = strategy === 'sah' ? sahBest : midpoint;
        let leafReason = null;
        if (ids.length <= LEAF_MAX_PRIMS)
            leafReason = 'leaf-size';
        else if (node.depth >= MAX_DEPTH)
            leafReason = 'max-depth';
        else if (!proposal)
            leafReason = 'degenerate';
        node.stepIndex = steps.length;
        steps.push({
            index: steps.length,
            nodeIndex: node.index,
            depth: node.depth,
            parent: node.parent,
            bounds: node.bounds,
            primIds: ids,
            decision: leafReason ? 'leaf' : 'split',
            leafReason,
            chosen: leafReason ? null : proposal,
            midpoint,
            sahBest,
            workbench,
            leafCost: leafCost(ids.length),
        });
        if (leafReason || !proposal)
            return;
        // In-place partition of the index pool so each child owns a contiguous slice.
        const leftSet = new Set(proposal.leftIds);
        let i = node.firstPrimIdx;
        let j = node.firstPrimIdx + node.primCount - 1;
        while (i <= j) {
            if (leftSet.has(primIdx[i]))
                i++;
            else {
                const tmp = primIdx[i];
                primIdx[i] = primIdx[j];
                primIdx[j] = tmp;
                j--;
            }
        }
        const leftCount = i - node.firstPrimIdx;
        const left = alloc(node.depth + 1, node.index, node.firstPrimIdx, leftCount);
        const right = alloc(node.depth + 1, node.index, i, node.primCount - leftCount);
        node.isLeaf = false;
        node.leftChild = left.index;
        node.splitAxis = proposal.axis;
        node.splitPos = proposal.position;
        node.primCount = 0;
        const ov = overlap2d(proposal.leftBounds, proposal.rightBounds);
        node.overlapRatio = ov ? area2d(ov) / Math.max(area2d(node.bounds), 1e-9) : 0;
        subdivide(left);
        subdivide(right);
    };
    subdivide(alloc(0, -1, 0, n));
    const firstSahWinStep = steps.find((s) => {
        if (!s.sahBest || !s.midpoint || s.primIds.length <= LEAF_MAX_PRIMS)
            return false;
        return costIn(measure, s.sahBest).cost < costIn(measure, s.midpoint).cost * 0.99;
    });
    return {
        strategy,
        measure,
        binCount,
        scene,
        nodes: nodes.map((m) => ({ ...m })),
        primIdx,
        poolCapacity: Math.max(1, 2 * n - 1),
        steps,
        firstSahWinStep: firstSahWinStep ? firstSahWinStep.index : null,
    };
}
export function makeRay(origin, target) {
    const vx = target.x - origin.x;
    const vy = target.y - origin.y;
    const len = Math.hypot(vx, vy);
    if (len < 1e-9)
        return { ox: origin.x, oy: origin.y, dx: 1, dy: 0 };
    return { ox: origin.x, oy: origin.y, dx: vx / len, dy: vy / len };
}
/** Kay-Kajiya slab test on the 2D footprint. Returns the entry/exit interval or null on a miss. */
export function slabTest(ray, b) {
    let tNear = -Infinity;
    let tFar = Infinity;
    if (Math.abs(ray.dx) < 1e-12) {
        if (ray.ox < b.minX || ray.ox > b.maxX)
            return null;
    }
    else {
        const t1 = (b.minX - ray.ox) / ray.dx;
        const t2 = (b.maxX - ray.ox) / ray.dx;
        tNear = Math.max(tNear, Math.min(t1, t2));
        tFar = Math.min(tFar, Math.max(t1, t2));
    }
    if (Math.abs(ray.dy) < 1e-12) {
        if (ray.oy < b.minY || ray.oy > b.maxY)
            return null;
    }
    else {
        const t1 = (b.minY - ray.oy) / ray.dy;
        const t2 = (b.maxY - ray.oy) / ray.dy;
        tNear = Math.max(tNear, Math.min(t1, t2));
        tFar = Math.min(tFar, Math.max(t1, t2));
    }
    if (tFar < Math.max(tNear, 0))
        return null;
    return { tNear, tFar };
}
const T_EPSILON = 1e-3;
function intersectSegment(ray, p1, p2) {
    const ex = p2.x - p1.x;
    const ey = p2.y - p1.y;
    const denom = ray.dx * ey - ray.dy * ex;
    if (Math.abs(denom) < 1e-12)
        return null;
    const qx = p1.x - ray.ox;
    const qy = p1.y - ray.oy;
    const t = (qx * ey - qy * ex) / denom;
    const u = (qx * ray.dy - qy * ray.dx) / denom;
    return t >= T_EPSILON && u >= 0 && u <= 1 ? t : null;
}
/** First parametric distance where the ray crosses the triangle boundary. */
export function intersectTri(ray, tri) {
    let best = Infinity;
    for (const [p, q] of [
        [tri.a, tri.b],
        [tri.b, tri.c],
        [tri.c, tri.a],
    ]) {
        const t = intersectSegment(ray, p, q);
        if (t !== null && t < best)
            best = t;
    }
    return Number.isFinite(best) ? best : null;
}
/**
 * Ordered stack traversal: test both children, push the farther hit first so the nearer
 * child pops next (the left child wins a tie), and cull any popped entry whose tNear is beyond
 * the closest hit so far.
 * One AABB visit = one slab test.
 */
export function traverseBvh(bvh, ray, recordEvents = true) {
    const { nodes, primIdx } = bvh;
    const tris = bvh.scene.tris;
    const nodeState = new Map();
    const testedTris = new Set();
    const events = [];
    let aabbVisits = 1;
    let triTests = 0;
    let closestT = Infinity;
    let closestTri = null;
    let maxStackDepth = 0;
    const stack = [];
    const snapshot = () => stack.map((s) => s.node);
    const root = slabTest(ray, nodes[0].bounds);
    if (!root) {
        nodeState.set(0, 'missed');
        if (recordEvents)
            events.push({ kind: 'slab', node: 0, hit: false, tNear: NaN, tFar: NaN, stack: [] });
        return { aabbVisits, triTests, closestT: null, closestTri: null, nodeState, testedTris, events, maxStackDepth };
    }
    stack.push({ node: 0, tNear: Math.max(0, root.tNear) });
    if (recordEvents)
        events.push({ kind: 'slab', node: 0, hit: true, tNear: root.tNear, tFar: root.tFar, stack: snapshot() });
    maxStackDepth = 1;
    while (stack.length > 0) {
        const entry = stack.pop();
        const node = nodes[entry.node];
        if (entry.tNear >= closestT) {
            nodeState.set(node.index, 'culled');
            if (recordEvents)
                events.push({ kind: 'cull', via: 'pop', node: node.index, tNear: entry.tNear, closestT, stack: snapshot() });
            continue;
        }
        nodeState.set(node.index, 'entered');
        if (node.isLeaf) {
            let tests = 0;
            for (let k = node.firstPrimIdx; k < node.firstPrimIdx + node.primCount; k++) {
                const tri = tris[primIdx[k]];
                tests++;
                testedTris.add(tri.id);
                const t = intersectTri(ray, tri);
                if (t !== null && t < closestT) {
                    closestT = t;
                    closestTri = tri.id;
                }
            }
            triTests += tests;
            if (recordEvents)
                events.push({
                    kind: 'leaf',
                    node: node.index,
                    tests,
                    closestT: Number.isFinite(closestT) ? closestT : null,
                    closestTri,
                    stack: snapshot(),
                });
            continue;
        }
        const kids = [node.leftChild, node.leftChild + 1];
        const hits = [];
        const childEvents = [];
        for (const k of kids) {
            aabbVisits++;
            const h = slabTest(ray, nodes[k].bounds);
            if (!h) {
                nodeState.set(k, 'missed');
                childEvents.push({ kind: 'slab', node: k, hit: false, tNear: NaN, tFar: NaN });
                continue;
            }
            const tNear = Math.max(0, h.tNear);
            if (tNear >= closestT) {
                nodeState.set(k, 'culled');
                childEvents.push({ kind: 'cull', via: 'child', node: k, tNear, closestT });
                continue;
            }
            hits.push({ node: k, tNear });
            childEvents.push({ kind: 'slab', node: k, hit: true, tNear: h.tNear, tFar: h.tFar });
        }
        // Farther child first so the nearer one pops next; on a tie the left child stays near (pops first).
        hits.sort((p, q) => q.tNear - p.tNear || q.node - p.node);
        for (const h of hits)
            stack.push(h);
        maxStackDepth = Math.max(maxStackDepth, stack.length);
        // Both children are tested before either is pushed, so their rows show the stack after the push.
        if (recordEvents)
            for (const e of childEvents)
                events.push({ ...e, stack: snapshot() });
    }
    return {
        aabbVisits,
        triTests,
        closestT: Number.isFinite(closestT) ? closestT : null,
        closestTri,
        nodeState,
        testedTris,
        events,
        maxStackDepth,
    };
}
/** Flat O(N) scan: zero boxes, every triangle tested. Doubles as the brute-force oracle. */
export function traverseFlat(scene, ray) {
    const testedTris = new Set();
    let closestT = Infinity;
    let closestTri = null;
    for (const tri of scene.tris) {
        testedTris.add(tri.id);
        const t = intersectTri(ray, tri);
        if (t !== null && t < closestT) {
            closestT = t;
            closestTri = tri.id;
        }
    }
    return {
        aabbVisits: 0,
        triTests: scene.tris.length,
        closestT: Number.isFinite(closestT) ? closestT : null,
        closestTri,
        nodeState: new Map(),
        testedTris,
        events: [],
        maxStackDepth: 0,
    };
}
function childTest(e) {
    if (e.kind === 'slab')
        return { node: e.node, outcome: e.hit ? 'hit' : 'miss', tNear: e.tNear, tFar: e.tFar };
    if (e.kind === 'cull')
        return { node: e.node, outcome: 'cull', tNear: e.tNear, tFar: NaN };
    throw new Error(`event for node ${e.node} is not a child test`);
}
/** Regroups a recorded trace into loop iterations, the granularity of the IntersectBVH loop. */
export function loopSteps(bvh, trace) {
    const ev = trace.events;
    if (ev.length === 0)
        return [];
    const first = ev[0];
    if (first.kind !== 'slab')
        throw new Error('trace must start with the root slab test');
    const steps = [{ kind: 'root', node: first.node, hit: first.hit, tNear: first.tNear, tFar: first.tFar, stack: first.stack }];
    let i = 1;
    while (i < ev.length) {
        const e = ev[i];
        if (e.kind === 'cull' && e.via === 'pop') {
            steps.push({ kind: 'cull', node: e.node, tNear: e.tNear, closestT: e.closestT, stack: e.stack });
            i += 1;
        }
        else if (e.kind === 'leaf') {
            steps.push({ kind: 'leaf', node: e.node, tests: e.tests, closestT: e.closestT, closestTri: e.closestTri, stack: e.stack });
            i += 1;
        }
        else {
            const a = childTest(e);
            const b = childTest(ev[i + 1]);
            const parent = bvh.nodes[a.node].parent;
            const hits = [a, b].filter((c) => c.outcome === 'hit').map((c) => ({ node: c.node, t: Math.max(0, c.tNear) }));
            hits.sort((p, q) => q.t - p.t || q.node - p.node);
            steps.push({ kind: 'interior', node: parent, children: [a, b], pushed: hits.map((h) => h.node), stack: ev[i + 1].stack });
            i += 2;
        }
    }
    return steps;
}
/** Replays loop steps 0..upto. At the final step this reproduces traverseBvh's counters and node states exactly. */
export function replayLoop(bvh, steps, upto) {
    const nodeState = new Map();
    const testedTris = new Set();
    const pushT = new Map();
    let aabbVisits = 0;
    let triTests = 0;
    let closestT = null;
    let closestTri = null;
    for (let s = 0; s <= Math.min(upto, steps.length - 1); s++) {
        const st = steps[s];
        if (st.kind === 'root') {
            aabbVisits += 1;
            nodeState.set(st.node, st.hit ? 'queued' : 'missed');
            if (st.hit)
                pushT.set(st.node, Math.max(0, st.tNear));
        }
        else if (st.kind === 'cull') {
            nodeState.set(st.node, 'culled');
        }
        else if (st.kind === 'leaf') {
            nodeState.set(st.node, 'entered');
            const n = bvh.nodes[st.node];
            for (let k = n.firstPrimIdx; k < n.firstPrimIdx + n.primCount; k++)
                testedTris.add(bvh.primIdx[k]);
            triTests += st.tests;
            closestT = st.closestT;
            closestTri = st.closestTri;
        }
        else {
            nodeState.set(st.node, 'entered');
            for (const c of st.children) {
                aabbVisits += 1;
                nodeState.set(c.node, c.outcome === 'hit' ? 'queued' : c.outcome === 'miss' ? 'missed' : 'culled');
                if (c.outcome === 'hit')
                    pushT.set(c.node, Math.max(0, c.tNear));
            }
        }
    }
    return { nodeState, testedTris, aabbVisits, triTests, closestT, closestTri, pushT };
}
export function percentile(values, p) {
    if (values.length === 0)
        return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const rank = Math.max(1, Math.ceil(p * sorted.length));
    return sorted[rank - 1];
}
const mean = (values) => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0);
export function cellCenter(col, row) {
    return { x: ((col + 0.5) * WORLD_W) / GRID_COLS, y: ((row + 0.5) * WORLD_H) / GRID_ROWS };
}
/** Fan of GRID_COLS x GRID_ROWS rays from the origin, one aimed through the center of each viewport cell. */
export function rayBundle(origin, trace) {
    const cells = [];
    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            const target = cellCenter(col, row);
            const r = trace(makeRay(origin, target));
            cells.push({ col, row, target, aabbVisits: r.aabbVisits, triTests: r.triTests, hit: r.closestTri !== null });
        }
    }
    const visits = cells.map((c) => c.aabbVisits);
    const tests = cells.map((c) => c.triTests);
    return {
        cells,
        meanVisits: mean(visits),
        p95Visits: percentile(visits, 0.95),
        maxVisits: Math.max(...visits),
        meanTriTests: mean(tests),
        p95TriTests: percentile(tests, 0.95),
        maxTriTests: Math.max(...tests),
        hitRate: cells.filter((c) => c.hit).length / cells.length,
    };
}
export function largestSiblingOverlap(bvh) {
    let best = null;
    for (const node of bvh.nodes) {
        if (node.isLeaf)
            continue;
        const ov = overlap2d(bvh.nodes[node.leftChild].bounds, bvh.nodes[node.leftChild + 1].bounds);
        if (!ov)
            continue;
        const area = area2d(ov);
        if (!best || area > best.area)
            best = { node: node.index, rect: ov, area };
    }
    return best;
}
/** The bundle ray that misses every triangle yet still pays the most box tests. */
export function costliestMiss(bundle) {
    let best = null;
    for (const c of bundle.cells) {
        if (c.hit)
            continue;
        if (!best || c.aabbVisits > best.aabbVisits)
            best = c;
    }
    return best;
}
export function deepestNodeAt(bvh, p) {
    let best = 0;
    for (const node of bvh.nodes) {
        const b = node.bounds;
        if (p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY && node.depth >= bvh.nodes[best].depth) {
            best = node.index;
        }
    }
    return best;
}
const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '0.0');
/** 32-byte node: float3 aabbMin, uint leftFirst, float3 aabbMax, uint primCount. */
export function nodeMemoryLayout(node) {
    const b = node.bounds;
    const leftFirst = node.isLeaf ? node.firstPrimIdx : node.leftChild;
    return [
        { offset: 0, size: 12, name: 'aabbMin.xyz', value: `${f1(b.minX)}, ${f1(b.minY)}, ${f1(b.minZ)}` },
        { offset: 12, size: 4, name: node.isLeaf ? 'leftFirst = firstPrimIdx' : 'leftFirst = leftChild', value: String(leftFirst) },
        { offset: 16, size: 12, name: 'aabbMax.xyz', value: `${f1(b.maxX)}, ${f1(b.maxY)}, ${f1(b.maxZ)}` },
        { offset: 28, size: 4, name: 'primCount', value: String(node.primCount) },
    ];
}
export const CACHE_LINE_BYTES = 64;
/** Pool slot of node `index`. Skipping slot 1 moves every child pair (always allocated at odd indices) onto an even slot. */
export function nodeSlot(index, skipSlot1) {
    return skipSlot1 && index > 0 ? index + 1 : index;
}
/** How many child pairs (left, left + 1) land in a single 64-byte line, assuming a 64-byte-aligned pool. */
export function cacheLineReport(bvh, skipSlot1) {
    let pairs = 0;
    let pairsInOneLine = 0;
    for (const node of bvh.nodes) {
        if (node.isLeaf)
            continue;
        pairs++;
        const a = nodeSlot(node.leftChild, skipSlot1) * NODE_BYTES;
        const b = nodeSlot(node.leftChild + 1, skipSlot1) * NODE_BYTES;
        if (Math.floor(a / CACHE_LINE_BYTES) === Math.floor(b / CACHE_LINE_BYTES))
            pairsInOneLine++;
    }
    return { pairs, pairsInOneLine, slotsReserved: bvh.poolCapacity + (skipSlot1 ? 1 : 0) };
}
/** SAH vs Midpoint mean box visits over the 32x18 bundle from each scene's default origin. */
export function sceneScoreboard(binCount, measure) {
    return SCENE_ORDER.map((id) => {
        const scene = SCENES[id];
        const sah = buildBvh(scene, 'sah', binCount, measure);
        const mid = buildBvh(scene, 'midpoint', binCount, measure);
        const sahMean = rayBundle(scene.defaultOrigin, (r) => traverseBvh(sah, r, false)).meanVisits;
        const midMean = rayBundle(scene.defaultOrigin, (r) => traverseBvh(mid, r, false)).meanVisits;
        return { scene: id, sahMean, midMean, delta: (sahMean - midMean) / midMean };
    });
}
