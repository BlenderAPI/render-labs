/**
 * @license MIT
 * Copyright (c) 2026 Arcmira Inc. (BlenderAPI)
 * Writeup & live browser lab: https://blenderapi.com/render-glossary/shaders/uv-unwrapping#lab
 */
/**
 * The three unwrap solvers Blender ships, on one triangulated chart. Pure and deterministic.
 *
 * - LSCM: Levy et al. 2002 in Blender's angle-based form: per triangle, v3 - v1 = (sin a2 / sin a3)
 *   R(a1) (v2 - v1), least squares, two pinned vertices picked at the extremes of the longest axis.
 * - ABF: Sheffer et al. 2005 (ABF++). Newton iterations on the corner angles with triangle, planarity,
 *   and wheel (sine) constraints until converged, then the LSCM step above on those angles.
 * - SLIM: Rabinovich et al. 2017 on the symmetric Dirichlet energy: mean-value Tutte embedding inside
 *   a circle, then reweighted local/global iterations with a flip-free backtracking line search.
 */
/* ---------------------------------------------------------- dense algebra */
/** Solves A x = b in place by Gaussian elimination with partial pivoting. Returns null when singular. */
export function solveDense(A, b, n) {
    for (let k = 0; k < n; k++) {
        let piv = k;
        let best = Math.abs(A[k * n + k]);
        for (let i = k + 1; i < n; i++) {
            const v = Math.abs(A[i * n + k]);
            if (v > best) {
                best = v;
                piv = i;
            }
        }
        if (!(best > 1e-300))
            return null;
        if (piv !== k) {
            for (let j = k; j < n; j++) {
                const t = A[k * n + j];
                A[k * n + j] = A[piv * n + j];
                A[piv * n + j] = t;
            }
            const t = b[k];
            b[k] = b[piv];
            b[piv] = t;
        }
        const inv = 1 / A[k * n + k];
        for (let i = k + 1; i < n; i++) {
            const f = A[i * n + k] * inv;
            if (f === 0)
                continue;
            for (let j = k + 1; j < n; j++)
                A[i * n + j] -= f * A[k * n + j];
            b[i] -= f * b[k];
        }
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
        let s = b[i];
        for (let j = i + 1; j < n; j++)
            s -= A[i * n + j] * x[j];
        x[i] = s / A[i * n + i];
    }
    return x;
}
/** Cholesky solve for a symmetric positive definite matrix. Falls back to pivoting on failure. */
export function solveSpd(A, b, n) {
    const L = new Float64Array(A);
    for (let j = 0; j < n; j++) {
        let d = L[j * n + j];
        for (let k = 0; k < j; k++)
            d -= L[j * n + k] * L[j * n + k];
        if (!(d > 1e-300))
            return solveDense(new Float64Array(A), new Float64Array(b), n);
        d = Math.sqrt(d);
        L[j * n + j] = d;
        for (let i = j + 1; i < n; i++) {
            let s = L[i * n + j];
            for (let k = 0; k < j; k++)
                s -= L[i * n + k] * L[j * n + k];
            L[i * n + j] = s / d;
        }
    }
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
        let s = b[i];
        for (let k = 0; k < i; k++)
            s -= L[i * n + k] * y[k];
        y[i] = s / L[i * n + i];
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
        let s = y[i];
        for (let k = i + 1; k < n; k++)
            s -= L[k * n + i] * x[k];
        x[i] = s / L[i * n + i];
    }
    return x;
}
const sub3 = (P, a, b) => [P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
function angleAt(P, v, a, b) {
    const p = sub3(P, a, v);
    const q = sub3(P, b, v);
    const l = len3(p) * len3(q);
    return l > 0 ? Math.acos(Math.max(-1, Math.min(1, dot3(p, q) / l))) : 0;
}
/** The three corner angles of every triangle, in 3D. */
export function triangleAngles(g) {
    const out = new Float64Array(g.tris.length);
    for (let t = 0; t < g.tris.length; t += 3) {
        const [a, b, c] = [g.tris[t], g.tris[t + 1], g.tris[t + 2]];
        out[t] = angleAt(g.pos, a, b, c);
        out[t + 1] = angleAt(g.pos, b, c, a);
        out[t + 2] = angleAt(g.pos, c, a, b);
    }
    return out;
}
/** Blender's fallback pins: the extreme vertices along the axis with the longest extent. */
export function extremaPins(pos) {
    const n = pos.length / 3;
    const minV = [0, 0, 0];
    const maxV = [0, 0, 0];
    const lo = [1e20, 1e20, 1e20];
    const hi = [-1e20, -1e20, -1e20];
    for (let v = 0; v < n; v++) {
        for (let k = 0; k < 3; k++) {
            const x = pos[v * 3 + k];
            if (x < lo[k]) {
                lo[k] = x;
                minV[k] = v;
            }
            if (x > hi[k]) {
                hi[k] = x;
                maxV[k] = v;
            }
        }
    }
    let dir = 0;
    let len = -1;
    for (let k = 0; k < 3; k++) {
        if (hi[k] - lo[k] > len) {
            dir = k;
            len = hi[k] - lo[k];
        }
    }
    const a = minV[dir];
    const b = maxV[dir];
    return a === b ? [0, Math.min(1, n - 1)] : [a, b];
}
/* ----------------------------------------------------------------- LSCM */
/**
 * Angle-based LSCM exactly as Blender's parametrizer writes it: each triangle is rotated so the
 * corner with the largest sine is v3, then v3 - v1 = (sin a2 / sin a3) R(a1) (v2 - v1) in least squares.
 */
export function lscm(nv, tris, angles, pins) {
    const uv = new Float64Array(nv * 2);
    const [p1, p2] = pins;
    uv[p1 * 2] = 0;
    uv[p1 * 2 + 1] = 0.5;
    uv[p2 * 2] = 1;
    uv[p2 * 2 + 1] = 0.5;
    const col = new Int32Array(nv * 2).fill(-1);
    let m = 0;
    for (let v = 0; v < nv; v++) {
        if (v === p1 || v === p2)
            continue;
        col[v * 2] = m++;
        col[v * 2 + 1] = m++;
    }
    if (m === 0)
        return uv;
    const ATA = new Float64Array(m * m);
    const ATb = new Float64Array(m);
    const idx = new Int32Array(6);
    const row = new Float64Array(6);
    const addRow = () => {
        let rhs = 0;
        for (let k = 0; k < 6; k++)
            if (col[idx[k]] < 0)
                rhs -= row[k] * uv[idx[k]];
        for (let k = 0; k < 6; k++) {
            const i = col[idx[k]];
            if (i < 0 || row[k] === 0)
                continue;
            ATb[i] += row[k] * rhs;
            for (let l = 0; l < 6; l++) {
                const j = col[idx[l]];
                if (j >= 0)
                    ATA[i * m + j] += row[k] * row[l];
            }
        }
    };
    for (let t = 0; t < tris.length; t += 3) {
        let v = [tris[t], tris[t + 1], tris[t + 2]];
        let a = [angles[t], angles[t + 1], angles[t + 2]];
        let s = a.map(Math.sin);
        const smax = Math.max(s[0], s[1], s[2]);
        const shift = () => {
            v = [v[2], v[0], v[1]];
            a = [a[2], a[0], a[1]];
            s = [s[2], s[0], s[1]];
        };
        if (s[2] !== smax) {
            shift();
            if (s[1] === smax)
                shift();
        }
        const ratio = s[2] === 0 ? 1 : s[1] / s[2];
        const cosine = Math.cos(a[0]) * ratio;
        const sine = s[0] * ratio;
        idx.set([v[0] * 2, v[0] * 2 + 1, v[1] * 2, v[1] * 2 + 1, v[2] * 2, v[2] * 2 + 1]);
        row.set([cosine - 1, -sine, -cosine, sine, 1, 0]);
        addRow();
        row.set([sine, cosine - 1, -sine, -cosine, 0, 1]);
        addRow();
    }
    const x = solveSpd(ATA, ATb, m);
    if (!x)
        return uv;
    for (let v = 0; v < nv * 2; v++)
        if (col[v] >= 0)
            uv[v] = x[col[v]];
    return uv;
}
/* ------------------------------------------------------------------ ABF */
const ABF_MIN_ANGLE = Math.PI / 180;
const ABF_MAX_ITER = 20;
/** Squared residual of the Lagrangian gradient and constraints at which Newton stops. */
const ABF_LIMIT = 1e-3;
/**
 * ABF++ on one chart. Returns the flattened corner angles, or converged=false when Blender would
 * give up (20 Newton steps or a singular system) and fall back to plain LSCM.
 */
export function abf(g) {
    const { tris, boundary } = g;
    const nv = boundary.length;
    const T = tris.length / 3;
    const intId = new Int32Array(nv).fill(-1);
    let nint = 0;
    for (let v = 0; v < nv; v++)
        if (!boundary[v])
            intId[v] = nint++;
    const alpha = triangleAngles(g);
    for (let i = 0; i < alpha.length; i++)
        alpha[i] = Math.min(Math.PI - ABF_MIN_ANGLE, Math.max(ABF_MIN_ANGLE, alpha[i]));
    const weight = alpha.map((a) => 2 / (a * a));
    // Corners around each interior vertex.
    const around = Array.from({ length: nint }, () => []);
    for (let c = 0; c < tris.length; c++)
        if (intId[tris[c]] >= 0)
            around[intId[tris[c]]].push(c);
    for (const list of around) {
        const sum = list.reduce((s, c) => s + alpha[c], 0);
        const k = sum === 0 ? 0 : (2 * Math.PI) / sum;
        for (const c of list)
            alpha[c] *= k;
    }
    const beta = new Float64Array(alpha);
    if (nint === 0)
        return { angles: alpha, iterations: 0, converged: true };
    const sine = new Float64Array(alpha.length);
    const cosine = new Float64Array(alpha.length);
    const computeSines = () => {
        for (let i = 0; i < alpha.length; i++) {
            sine[i] = Math.sin(alpha[i]);
            cosine[i] = Math.cos(alpha[i]);
        }
    };
    const next = (c) => c - (c % 3) + ((c % 3) + 1) % 3;
    const prev = (c) => c - (c % 3) + ((c % 3) + 2) % 3;
    /** d/d alpha[aid] of prod(sin after w) - prod(sin before w); aid = -1 gives the constraint itself. */
    const sinProduct = (w, aid) => {
        let s1 = 1;
        let s2 = 1;
        for (const c of around[w]) {
            const e1 = next(c);
            const e2 = prev(c);
            if (aid === e1) {
                s1 *= cosine[e1];
                s2 = 0;
            }
            else
                s1 *= sine[e1];
            if (aid === e2) {
                s1 = 0;
                s2 *= cosine[e2];
            }
            else
                s2 *= sine[e2];
        }
        return s1 - s2;
    };
    const lamT = new Float64Array(T);
    const lamP = new Float64Array(nint);
    const lamL = new Float64Array(nint);
    const grad = new Float64Array(alpha.length);
    const cTri = new Float64Array(T);
    const cInt = new Float64Array(2 * nint);
    const limit = ABF_LIMIT;
    computeSines();
    for (let iter = 0; iter < ABF_MAX_ITER; iter++) {
        // Gradient of the Lagrangian and the constraint residuals (Blender's p_abf_compute_gradient).
        let norm = 0;
        for (let t = 0; t < T; t++) {
            for (let k = 0; k < 3; k++) {
                const c = t * 3 + k;
                let d = (alpha[c] - beta[c]) * weight[c] + lamT[t];
                const v = intId[tris[c]];
                const v1 = intId[tris[next(c)]];
                const v2 = intId[tris[prev(c)]];
                if (v >= 0)
                    d += lamP[v];
                if (v1 >= 0)
                    d += lamL[v1] * sinProduct(v1, c);
                if (v2 >= 0)
                    d += lamL[v2] * sinProduct(v2, c);
                grad[c] = d;
                norm += d * d;
            }
            const gt = alpha[t * 3] + alpha[t * 3 + 1] + alpha[t * 3 + 2] - Math.PI;
            cTri[t] = gt;
            norm += gt * gt;
        }
        for (let w = 0; w < nint; w++) {
            let gp = -2 * Math.PI;
            for (const c of around[w])
                gp += alpha[c];
            const gl = sinProduct(w, -1);
            cInt[w] = gp;
            cInt[nint + w] = gl;
            norm += gp * gp + gl * gl;
        }
        if (norm < limit)
            return { angles: alpha, iterations: iter, converged: true };
        // Newton step reduced to the 2 * interior multipliers (ABF++ Schur complement).
        const n2 = 2 * nint;
        const M = new Float64Array(n2 * n2);
        const rhs = new Float64Array(cInt);
        const rows = [];
        const J = new Float64Array(6 * 3);
        for (let t = 0; t < T; t++) {
            const c0 = t * 3;
            const di = [1 / weight[c0], 1 / weight[c0 + 1], 1 / weight[c0 + 2]];
            const st = di[0] + di[1] + di[2];
            const r1 = cTri[t] - (di[0] * grad[c0] + di[1] * grad[c0 + 1] + di[2] * grad[c0 + 2]);
            const q = [0, 1, 2].map((k) => di[k] * (grad[c0 + k] + r1 / st));
            rows.length = 0;
            J.fill(0);
            for (let k = 0; k < 3; k++) {
                const w = intId[tris[c0 + k]];
                if (w < 0)
                    continue;
                J[rows.length * 3 + k] = 1;
                rows.push([w]);
                const ri = rows.length;
                J[ri * 3 + ((k + 1) % 3)] = sinProduct(w, c0 + ((k + 1) % 3));
                J[ri * 3 + ((k + 2) % 3)] = sinProduct(w, c0 + ((k + 2) % 3));
                rows.push([nint + w]);
            }
            const R = rows.length;
            for (let i = 0; i < R; i++) {
                const gi = rows[i][0];
                rhs[gi] -= J[i * 3] * q[0] + J[i * 3 + 1] * q[1] + J[i * 3 + 2] * q[2];
                // P = D^-1 - D^-1 1 1^T D^-1 / s
                const pj = [0, 1, 2].map((k) => J[i * 3 + k] * di[k]);
                const pSum = pj[0] + pj[1] + pj[2];
                for (let j = 0; j < R; j++) {
                    const gj = rows[j][0];
                    let v = 0;
                    for (let k = 0; k < 3; k++)
                        v += pj[k] * J[j * 3 + k];
                    v -= (pSum * (J[j * 3] * di[0] + J[j * 3 + 1] * di[1] + J[j * 3 + 2] * di[2])) / st;
                    M[gi * n2 + gj] += v;
                }
            }
        }
        const dl = solveDense(M, rhs, n2);
        if (!dl)
            return { angles: alpha, iterations: iter, converged: false };
        for (let t = 0; t < T; t++) {
            const c0 = t * 3;
            const di = [1 / weight[c0], 1 / weight[c0 + 1], 1 / weight[c0 + 2]];
            const st = di[0] + di[1] + di[2];
            const r1 = cTri[t] - (di[0] * grad[c0] + di[1] * grad[c0 + 1] + di[2] * grad[c0 + 2]);
            // pre = J2^T dlambda for this triangle's three angles.
            const pre = [0, 0, 0];
            for (let k = 0; k < 3; k++) {
                const w = intId[tris[c0 + k]];
                if (w < 0)
                    continue;
                pre[k] += dl[w];
                pre[(k + 1) % 3] += sinProduct(w, c0 + ((k + 1) % 3)) * dl[nint + w];
                pre[(k + 2) % 3] += sinProduct(w, c0 + ((k + 2) % 3)) * dl[nint + w];
            }
            const dT = (r1 - (di[0] * pre[0] + di[1] * pre[1] + di[2] * pre[2])) / st;
            lamT[t] += dT;
            for (let k = 0; k < 3; k++) {
                alpha[c0 + k] = Math.min(Math.PI, Math.max(0, alpha[c0 + k] + di[k] * (-grad[c0 + k] - dT - pre[k])));
            }
        }
        for (let w = 0; w < nint; w++) {
            lamP[w] += dl[w];
            lamL[w] += dl[nint + w];
        }
        computeSines();
    }
    return { angles: alpha, iterations: ABF_MAX_ITER, converged: false };
}
/* ----------------------------------------------------------------- SLIM */
/** Boundary loops in triangle winding order, longest (by 3D length) first. */
export function boundaryLoops(g) {
    const nv = g.boundary.length;
    const count = new Map();
    const key = (a, b) => Math.min(a, b) * nv + Math.max(a, b);
    for (let t = 0; t < g.tris.length; t += 3) {
        for (let k = 0; k < 3; k++) {
            const kk = key(g.tris[t + k], g.tris[t + ((k + 1) % 3)]);
            count.set(kk, (count.get(kk) ?? 0) + 1);
        }
    }
    const nextOf = new Map();
    for (let t = 0; t < g.tris.length; t += 3) {
        for (let k = 0; k < 3; k++) {
            const a = g.tris[t + k];
            const b = g.tris[t + ((k + 1) % 3)];
            if (count.get(key(a, b)) === 1 && !nextOf.has(a))
                nextOf.set(a, b);
        }
    }
    const used = new Set();
    const loops = [];
    for (let v = 0; v < nv; v++) {
        if (!nextOf.has(v) || used.has(v))
            continue;
        const loop = [];
        let len = 0;
        let cur = v;
        while (!used.has(cur) && nextOf.has(cur)) {
            used.add(cur);
            loop.push(cur);
            const nx = nextOf.get(cur);
            len += len3(sub3(g.pos, nx, cur));
            cur = nx;
        }
        loops.push({ loop, len });
    }
    loops.sort((a, b) => b.len - a.len);
    return loops.map((l) => l.loop);
}
/** Mean-value (Floater) Tutte embedding with the outer boundary on a unit circle by arc length. */
export function mvcCircle(g) {
    const nv = g.boundary.length;
    const uv = new Float64Array(nv * 2);
    const loop = boundaryLoops(g)[0] ?? [];
    const fixed = new Uint8Array(nv);
    if (loop.length >= 3) {
        const cum = [0];
        for (let i = 1; i < loop.length; i++)
            cum.push(cum[i - 1] + len3(sub3(g.pos, loop[i], loop[i - 1])));
        const total = cum[cum.length - 1] + len3(sub3(g.pos, loop[0], loop[loop.length - 1]));
        loop.forEach((v, i) => {
            const a = (2 * Math.PI * cum[i]) / total;
            uv[v * 2] = Math.cos(a);
            uv[v * 2 + 1] = Math.sin(a);
            fixed[v] = 1;
        });
    }
    const free = new Int32Array(nv).fill(-1);
    let m = 0;
    for (let v = 0; v < nv; v++)
        if (!fixed[v])
            free[v] = m++;
    if (m === 0)
        return uv;
    const A = new Float64Array(m * m);
    const bu = new Float64Array(m);
    const bv = new Float64Array(m);
    const angles = triangleAngles(g);
    for (let t = 0; t < g.tris.length; t += 3) {
        for (let k = 0; k < 3; k++) {
            const i = g.tris[t + k];
            const r = free[i];
            if (r < 0)
                continue;
            const h = Math.tan(angles[t + k] / 2);
            for (const j of [g.tris[t + ((k + 1) % 3)], g.tris[t + ((k + 2) % 3)]]) {
                const w = h / (len3(sub3(g.pos, j, i)) || 1);
                A[r * m + r] += w;
                if (free[j] >= 0)
                    A[r * m + free[j]] -= w;
                else {
                    bu[r] += w * uv[j * 2];
                    bv[r] += w * uv[j * 2 + 1];
                }
            }
        }
    }
    const xu = solveDense(new Float64Array(A), bu, m);
    const xv = solveDense(A, bv, m);
    for (let v = 0; v < nv; v++) {
        if (free[v] < 0)
            continue;
        uv[v * 2] = xu ? xu[free[v]] : 0;
        uv[v * 2 + 1] = xv ? xv[free[v]] : 0;
    }
    return uv;
}
/** Closed-form 2x2 SVD: J = R(phi) diag(s1, s2) R(theta); s2 < 0 when J flips orientation. */
export function svd2(a, b, c, d) {
    const E = (a + d) / 2;
    const F = (a - d) / 2;
    const G = (c + b) / 2;
    const H = (c - b) / 2;
    const Q = Math.hypot(E, H);
    const R = Math.hypot(F, G);
    const a1 = Math.atan2(G, F);
    const a2 = Math.atan2(H, E);
    return { s1: Q + R, s2: Q - R, phi: (a2 + a1) / 2, rot: a2 };
}
function slimPrecompute(g) {
    const T = g.tris.length / 3;
    const area = new Float64Array(T);
    const dx = new Float64Array(T * 3);
    const dy = new Float64Array(T * 3);
    for (let t = 0; t < T; t++) {
        const [i0, i1, i2] = [g.tris[t * 3], g.tris[t * 3 + 1], g.tris[t * 3 + 2]];
        const e1 = sub3(g.pos, i1, i0);
        const e2 = sub3(g.pos, i2, i0);
        const l1 = len3(e1) || 1e-12;
        const x = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
        const nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const ln = len3(nrm) || 1e-12;
        const nz = [nrm[0] / ln, nrm[1] / ln, nrm[2] / ln];
        const y = [nz[1] * x[2] - nz[2] * x[1], nz[2] * x[0] - nz[0] * x[2], nz[0] * x[1] - nz[1] * x[0]];
        const q1x = l1;
        const q2x = dot3(e2, x);
        const q2y = dot3(e2, y) || 1e-12;
        const det = q1x * q2y;
        area[t] = ln / 2;
        dx.set([-1 / q1x, 1 / q1x, 0], t * 3);
        dy.set([(q2x - q1x) / det, -q2x / det, q1x / det], t * 3);
    }
    return { n: g.boundary.length, T, area, dx, dy, tris: g.tris };
}
function jacobian(p, uv, t) {
    let a = 0;
    let b = 0;
    let c = 0;
    let d = 0;
    for (let k = 0; k < 3; k++) {
        const v = p.tris[t * 3 + k];
        a += p.dx[t * 3 + k] * uv[v * 2];
        b += p.dy[t * 3 + k] * uv[v * 2];
        c += p.dx[t * 3 + k] * uv[v * 2 + 1];
        d += p.dy[t * 3 + k] * uv[v * 2 + 1];
    }
    return [a, b, c, d];
}
/** Area-weighted symmetric Dirichlet energy; Infinity once any triangle flips. */
export function symmetricDirichlet(p, uv) {
    let e = 0;
    for (let t = 0; t < p.T; t++) {
        const [a, b, c, d] = jacobian(p, uv, t);
        if (a * d - b * c <= 0)
            return Infinity;
        const { s1, s2 } = svd2(a, b, c, d);
        e += p.area[t] * (s1 * s1 + 1 / (s1 * s1) + s2 * s2 + 1 / (s2 * s2));
    }
    return e;
}
/** Smallest positive step at which any triangle degenerates along uv + t d (libigl's flip-avoiding bound). */
function maxStep(p, uv, d) {
    let best = Infinity;
    for (let t = 0; t < p.T; t++) {
        const [i, j, k] = [p.tris[t * 3], p.tris[t * 3 + 1], p.tris[t * 3 + 2]];
        const U11 = uv[i * 2], U12 = uv[i * 2 + 1], U21 = uv[j * 2], U22 = uv[j * 2 + 1], U31 = uv[k * 2], U32 = uv[k * 2 + 1];
        const V11 = d[i * 2], V12 = d[i * 2 + 1], V21 = d[j * 2], V22 = d[j * 2 + 1], V31 = d[k * 2], V32 = d[k * 2 + 1];
        const a = V11 * V22 - V12 * V21 - V11 * V32 + V12 * V31 + V21 * V32 - V22 * V31;
        const b = U11 * V22 - U12 * V21 - U21 * V12 + U22 * V11 - U11 * V32 + U12 * V31 + U31 * V12 - U32 * V11 + U21 * V32 - U22 * V31 - U31 * V22 + U32 * V21;
        const c = U11 * U22 - U12 * U21 - U11 * U32 + U12 * U31 + U21 * U32 - U22 * U31;
        if (Math.abs(a) <= 1e-10)
            continue;
        const disc = b * b - 4 * a * c;
        if (disc <= 0)
            continue;
        const s = Math.sqrt(disc);
        let t1;
        let t2;
        if (b >= 0) {
            t1 = (-b - s) / (2 * a);
            t2 = (2 * c) / (-b - s);
        }
        else {
            t1 = (2 * c) / (-b + s);
            t2 = (-b + s) / (2 * a);
        }
        const lo = Math.min(t1, t2);
        const hi = Math.max(t1, t2);
        if (lo === hi)
            continue;
        const root = lo > 0 ? lo : hi > 0 ? hi : Infinity;
        if (root < best)
            best = root;
    }
    return best;
}
const PROXIMAL = 1e-4;
/** One SLIM iteration: reweight, solve the weighted proxy, flip-free backtracking line search. */
function slimStep(p, s) {
    const n = p.n;
    const N = 2 * n;
    const L = new Float64Array(N * N);
    const rhs = new Float64Array(N);
    const cols = new Int32Array(6);
    const rows = [new Float64Array(6), new Float64Array(6), new Float64Array(6), new Float64Array(6)];
    const bvec = new Float64Array(4);
    for (let t = 0; t < p.T; t++) {
        const [a, b, c, d] = jacobian(p, s.uv, t);
        const { s1, s2, phi, rot } = svd2(a, b, c, d);
        const wOf = (x) => (Math.abs(x - 1) < 1e-8 ? 1 : Math.sqrt((2 * (x - x ** -3)) / (2 * (x - 1))));
        const m1 = wOf(s1);
        const m2 = wOf(s2);
        const cu = Math.cos(phi);
        const su = Math.sin(phi);
        // W = U diag(m1, m2) U^T, R = closest rotation.
        const W11 = m1 * cu * cu + m2 * su * su;
        const W12 = (m1 - m2) * cu * su;
        const W21 = W12;
        const W22 = m1 * su * su + m2 * cu * cu;
        const R11 = Math.cos(rot);
        const R21 = Math.sin(rot);
        const R12 = -R21;
        const R22 = R11;
        for (let k = 0; k < 3; k++) {
            const v = p.tris[t * 3 + k];
            cols[k] = v;
            cols[3 + k] = n + v;
            const Dx = p.dx[t * 3 + k];
            const Dy = p.dy[t * 3 + k];
            rows[0][k] = W11 * Dx;
            rows[0][3 + k] = W12 * Dx;
            rows[1][k] = W11 * Dy;
            rows[1][3 + k] = W12 * Dy;
            rows[2][k] = W21 * Dx;
            rows[2][3 + k] = W22 * Dx;
            rows[3][k] = W21 * Dy;
            rows[3][3 + k] = W22 * Dy;
        }
        bvec[0] = W11 * R11 + W12 * R21;
        bvec[1] = W11 * R12 + W12 * R22;
        bvec[2] = W21 * R11 + W22 * R21;
        bvec[3] = W21 * R12 + W22 * R22;
        const area = p.area[t];
        for (let r = 0; r < 4; r++) {
            const row = rows[r];
            for (let i = 0; i < 6; i++) {
                if (row[i] === 0)
                    continue;
                const gi = cols[i];
                rhs[gi] += area * row[i] * bvec[r];
                for (let j = 0; j < 6; j++)
                    L[gi * N + cols[j]] += area * row[i] * row[j];
            }
        }
    }
    for (let v = 0; v < n; v++) {
        L[v * N + v] += PROXIMAL;
        L[(n + v) * N + n + v] += PROXIMAL;
        rhs[v] += PROXIMAL * s.uv[v * 2];
        rhs[n + v] += PROXIMAL * s.uv[v * 2 + 1];
    }
    const x = solveSpd(L, rhs, N);
    if (!x)
        return s;
    const dir = new Float64Array(N);
    for (let v = 0; v < n; v++) {
        dir[v * 2] = x[v] - s.uv[v * 2];
        dir[v * 2 + 1] = x[n + v] - s.uv[v * 2 + 1];
    }
    let step = Math.min(1, maxStep(p, s.uv, dir) * 0.8);
    let best = s;
    for (let it = 0; it < 12 && best === s; it++) {
        const cand = new Float64Array(N);
        for (let i = 0; i < N; i++)
            cand[i] = s.uv[i] + step * dir[i];
        const e = symmetricDirichlet(p, cand);
        if (e >= s.energy)
            step /= 2;
        else
            best = { uv: cand, energy: e };
    }
    return best;
}
/**
 * SLIM iterates, computed lazily and kept: at(0) is the mean-value circle embedding, at(k) the
 * result after k iterations. Stepping a slider by one iteration costs one solve.
 */
export class SlimRun {
    pre;
    state;
    steps;
    constructor(g) {
        this.pre = slimPrecompute(g);
        const p = this.pre;
        const uv = mvcCircle(g);
        // Keep the embedding counter-clockwise so det J > 0 on every triangle.
        let signed = 0;
        for (let t = 0; t < p.T; t++) {
            const [a, b, c, d] = jacobian(p, uv, t);
            signed += (a * d - b * c) * p.area[t];
        }
        if (signed < 0)
            for (let v = 0; v < p.n; v++)
                uv[v * 2] = -uv[v * 2];
        this.state = { uv, energy: symmetricDirichlet(p, uv) };
        this.steps = [uv];
    }
    at(k) {
        while (this.steps.length <= k) {
            this.state = slimStep(this.pre, this.state);
            this.steps.push(this.state.uv);
        }
        return this.steps[k];
    }
    /** Symmetric Dirichlet energy after k iterations, per unit of surface area (4 at an isometry). */
    energyAt(k) {
        return symmetricDirichlet(this.pre, this.at(k)) / this.pre.area.reduce((a, b) => a + b, 0);
    }
}
