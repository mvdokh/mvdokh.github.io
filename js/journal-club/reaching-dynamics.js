// Interactive figures for the Churchland et al. (2012) page and its two follow-ups.
// jPCA is computed here on simulated neurons, following the paper's methods.

import {
    INK, MUTED, GRID, DIM, TAU, ORANGE, BLUE,
    begin, line, dot, text, press, canvases, sliders, openPage
} from './common.js';

const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const dotp = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/* ---------- Linear algebra ---------- */

// Eigenvectors of a symmetric matrix by Jacobi rotations, largest eigenvalue first
function eigSym(input) {
    const n = input.length, A = input.map(r => r.slice()), V = range(n, i => range(n, j => +(i === j)));
    const total = A.reduce((s, r) => s + dotp(r, r), 0);
    for (let sweep = 0; sweep < 40; sweep++) {
        let off = 0;
        for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] ** 2;
        if (off <= 1e-20 * total) break;
        for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
            if (Math.abs(A[p][q]) < 1e-300) continue;
            const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
            const t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
            const c = 1 / Math.sqrt(t * t + 1), s = t * c;
            for (let k = 0; k < n; k++) {
                const a = A[k][p], b = A[k][q];
                A[k][p] = c * a - s * b; A[k][q] = s * a + c * b;
            }
            for (let k = 0; k < n; k++) {
                const a = A[p][k], b = A[q][k];
                A[p][k] = c * a - s * b; A[q][k] = s * a + c * b;
                const v = V[k][p], w = V[k][q];
                V[k][p] = c * v - s * w; V[k][q] = s * v + c * w;
            }
        }
    }
    return range(n, i => ({ value: A[i][i], vector: V.map(r => r[i]) })).sort((a, b) => b.value - a.value);
}

// data[neuron][condition][time] -> projections on the first jPCA plane and fit quality
export function jpca(data, dt, { subtract = true, k = 6 } = {}) {
    const N = data.length, C = data[0].length, T = data[0][0].length;
    const X = data.map(neuron => {
        let lo = Infinity, hi = -Infinity;
        neuron.forEach(r => r.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
        const scale = 1 / (hi - lo + 0.1); // soft normalization
        const mean = range(T, t => subtract ? neuron.reduce((s, r) => s + r[t], 0) / C : 0);
        const row = neuron.flatMap(r => r.map((v, t) => (v - mean[t]) * scale));
        const m = row.reduce((a, b) => a + b, 0) / row.length;
        return row.map(v => v - m);
    });
    const cov = range(N, () => new Array(N));
    for (let i = 0; i < N; i++) for (let j = i; j < N; j++) cov[i][j] = cov[j][i] = dotp(X[i], X[j]);
    const total = cov.reduce((s, r, i) => s + r[i], 0), pcs = eigSym(cov).slice(0, k);
    const Z = pcs.map(p => range(C * T, m => { let s = 0; for (let i = 0; i < N; i++) s += p.vector[i] * X[i][m]; return s; }));

    // State and derivative, without the last time point of each condition
    const S = Z.map(() => []), D = Z.map(() => []);
    for (let c = 0; c < C; c++) for (let t = 0; t < T - 1; t++) for (let i = 0; i < k; i++) {
        const m = c * T + t;
        S[i].push(Z[i][m]);
        D[i].push((Z[i][m + 1] - Z[i][m]) / dt);
    }
    const A = D.map(d => S.map(s => dotp(d, s))), B = S.map(a => S.map(b => dotp(a, b)));
    const eb = eigSym(B), floor = eb[0].value * 1e-9;
    const U = eb.map(e => e.vector), d = eb.map(e => Math.max(e.value, floor));
    const rot = F => U.map(u => U.map(v => u.reduce((s, x, i) => s + x * dotp(F[i], v), 0))); // U' F U
    const back = F => range(k, i => range(k, j => { let s = 0; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) s += U[a][i] * F[a][b] * U[b][j]; return s; }));
    const At = rot(A);
    const M = back(At.map(r => r.map((v, j) => v / d[j])));                              // best matrix of any kind
    const W = back(At.map((r, i) => r.map((v, j) => (v - At[j][i]) / (d[i] + d[j]))));  // best skew-symmetric matrix
    const power = D.reduce((s, r) => s + dotp(r, r), 0);
    const r2 = F => {
        let err = 0;
        for (let m = 0; m < S[0].length; m++) for (let i = 0; i < k; i++) {
            let p = 0;
            for (let j = 0; j < k; j++) p += F[i][j] * S[j][m];
            err += (D[i][m] - p) ** 2;
        }
        return 1 - err / power;
    };

    // The fastest rotation lies in the top two eigenvectors of W'W, which share one eigenvalue
    const plane = eigSym(range(k, i => range(k, j => { let s = 0; for (let a = 0; a < k; a++) s += W[a][i] * W[a][j]; return s; })));
    let u = plane[0].vector, v = plane[1].vector;
    if (dotp(v, W.map(r => dotp(r, u))) < 0) v = v.map(x => -x); // anticlockwise
    const at = (w, m) => { let s = 0; for (let i = 0; i < k; i++) s += w[i] * Z[i][m]; return s; };
    // Turn the plane so that the starting states are most spread out along the first axis
    const s0 = range(C, c => [at(u, c * T), at(v, c * T)]), av = [0, 1].map(i => s0.reduce((s, p) => s + p[i], 0) / C);
    let sxx = 0, syy = 0, sxy = 0;
    s0.forEach(p => { sxx += (p[0] - av[0]) ** 2; syy += (p[1] - av[1]) ** 2; sxy += (p[0] - av[0]) * (p[1] - av[1]); });
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), co = Math.cos(th), si = Math.sin(th);
    [u, v] = [u.map((x, i) => co * x + si * v[i]), v.map((x, i) => co * x - si * u[i])];

    const paths = range(C, c => range(T, t => [at(u, c * T + t), at(v, c * T + t)]));
    const angles = [];
    let planeVar = 0;
    paths.forEach(p => p.forEach((q, t) => {
        planeVar += q[0] ** 2 + q[1] ** 2;
        if (t === T - 1) return;
        const dx = p[t + 1][0] - q[0], dy = p[t + 1][1] - q[1];
        angles.push(Math.atan2(q[0] * dy - q[1] * dx, q[0] * dx + q[1] * dy));
    }));
    const best = r2(M), skew = r2(W);
    return { paths, angles, best, skew, ratio: skew / best, share: planeVar / total, hz: Math.sqrt(Math.max(0, plane[0].value)) / TAU };
}

/* ---------- Simulated populations ---------- */

const REACH = { C: 28, N: 50, T: 21, dt: 0.01 }; // 200 ms in 10 ms steps

// Neurons mix two rotations whose starting states differ between conditions
export function rotationData() {
    const { C, N, T, dt } = REACH, freq = [2.8, 0.3];
    const start = range(C, () => [[gauss(), 0.45 * gauss()], [0.6 * gauss(), 0.6 * gauss()]]);
    return range(N, () => {
        const w = range(2, () => [gauss(), gauss()]);
        return range(C, c => range(T, t => {
            let r = 0.05 * gauss();
            freq.forEach((f, j) => {
                const a = TAU * f * t * dt, [x, y] = start[c][j];
                r += w[j][0] * (x * Math.cos(a) - y * Math.sin(a)) + w[j][1] * (x * Math.sin(a) + y * Math.cos(a));
            });
            return r;
        }));
    });
}

// Neurons tuned to hand velocity and speed, with separate tuning for the target beforehand
export function velocityData() {
    const { C, N, T, dt } = REACH;
    const reach = range(C, c => ({ dir: TAU * (c % 14) / 14, size: c < 14 ? 1 : 0.6 }));
    return range(N, () => {
        const pd = TAU * Math.random(), pp = TAU * Math.random(), g = 0.6 + 0.8 * Math.random(), gp = 0.5 * Math.random(), sp = 0.4 * gauss();
        return reach.map(({ dir, size }) => range(T, t => {
            const s = t * dt, v = size * Math.exp(-((s - 0.15) ** 2) / (2 * 0.055 ** 2)), p = 1 / (1 + Math.exp((s - 0.05) / 0.015));
            return g * v * Math.cos(dir - pd) + sp * v + gp * size * p * Math.cos(dir - pp) + 0.05 * gauss();
        }));
    });
}

export const SEQ = { C: 54, N: 60, T: 61, dt: 0.01 }; // -50 to 550 ms
export const heights = () => range(SEQ.N, () => range(SEQ.C, () => 0.2 + Math.random()));
// Each neuron has one bump of activity. Its height is random in every condition.
export function sequenceData(spread, shifted, height = heights()) {
    const { C, N, T } = SEQ, onset = c => shifted ? [50, 150, 200][Math.floor(c / (C / 3))] : 100;
    return range(N, i => range(C, c => {
        const peak = onset(c) + spread * i / (N - 1), h = height[i][c];
        return range(T, t => h * Math.exp(-((t * 10 - 50 - peak) ** 2) / (2 * 50 ** 2)));
    }));
}

// The figure-eight example: two outputs plus one extra dimension of size b
export function tangling(b, n = 360, eps = 0.1) {
    const x = range(n, i => { const t = TAU * i / n; return [Math.cos(t), Math.sin(2 * t), b * Math.sin(t)]; });
    const d = range(n, i => { const t = TAU * i / n; return [-Math.sin(t), 2 * Math.cos(2 * t), b * Math.cos(t)]; });
    const gap = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    const Q = [], who = [];
    for (let i = 0; i < n; i++) {
        let best = 0, w = i;
        for (let j = 0; j < n; j++) {
            const q = gap(d[i], d[j]) / (gap(x[i], x[j]) + eps);
            if (q > best) { best = q; w = j; }
        }
        Q.push(best); who.push(w);
    }
    return { x, d, Q, who };
}

/* ---------- Drawing ---------- */

// Blue to gray to orange, for v from -1 to 1
function tone(v) {
    const k = Math.max(-1, Math.min(1, v)), end = k < 0 ? [57, 135, 229] : [230, 103, 52], a = Math.abs(k);
    return `rgb(${[150, 150, 160].map((g, i) => Math.round(g + (end[i] - g) * a)).join(',')})`;
}

function curve(c, pts, color, width = 1.5) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.beginPath();
    pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    c.stroke();
}

function arrow(c, x0, y0, x1, y1, color) {
    const a = Math.atan2(y1 - y0, x1 - x0);
    line(c, x0, y0, x1, y1, color, 2);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x1 + 3 * Math.cos(a), y1 + 3 * Math.sin(a));
    [2.5, -2.5].forEach(s => c.lineTo(x1 + 8 * Math.cos(a + s), y1 + 8 * Math.sin(a + s)));
    c.fill();
}

// Every condition's path through the first jPCA plane, with a circle at its start
function drawPlane(canvas, fit) {
    const { c, w, h } = begin(canvas), cx = w / 2, cy = h / 2;
    let m = 1e-9;
    fit.paths.forEach(p => p.forEach(q => { m = Math.max(m, Math.abs(q[0]), Math.abs(q[1])); }));
    const k = (Math.min(w, h) / 2 - 16) / m, lead = Math.max(1e-9, ...fit.paths.map(p => Math.abs(p[0][0])));
    line(c, 8, cy, w - 8, cy, GRID);
    line(c, cx, 8, cx, h - 8, GRID);
    fit.paths.forEach(p => {
        const col = tone(p[0][0] / lead), P = q => [cx + q[0] * k, cy - q[1] * k], n = p.length;
        curve(c, p.map(P), col, 1.3);
        dot(c, ...P(p[0]), 2.6, col);
        const [ax, ay] = P(p[n - 3]), [bx, by] = P(p[n - 1]);
        if (Math.hypot(bx - ax, by - ay) > 3) {
            const a = Math.atan2(by - ay, bx - ax);
            c.fillStyle = col;
            c.beginPath();
            c.moveTo(bx + 4 * Math.cos(a), by + 4 * Math.sin(a));
            [2.4, -2.4].forEach(s => c.lineTo(bx + 5 * Math.cos(a + s), by + 5 * Math.sin(a + s)));
            c.fill();
        }
    });
    text(c, 'jPC1', w - 8, cy - 6, MUTED, 'right');
    text(c, 'jPC2', cx + 6, 14);
}

const pct = v => `${Math.round(100 * v)}%`;
const num = v => Math.max(0, v).toFixed(2);

/* ---------- 1. The starting state sets the rotation ---------- */
function prepWidget(root) {
    const cv = canvases(root), sl = sliders(root), F = 2.8, TAIL = 0.13, PRE = 0.15, END = 0.55;
    let now = -PRE;
    const envelope = t => t <= 0 ? 1 : (1 + t / TAIL) * Math.exp(-t / TAIL);
    const state = (t, amp, ph) => {
        const a = ph + TAU * F * Math.max(0, t), e = amp * envelope(t);
        return [e * Math.cos(a), e * Math.sin(a)];
    };
    const times = range(141, i => -PRE + (PRE + END) * i / 140);

    function draw() {
        const amp = +sl.amp.value, deg = +sl.phase.value, ph = deg * TAU / 360;
        root.querySelector('[data-v="amp"]').textContent = amp.toFixed(2);
        root.querySelector('[data-v="phase"]').textContent = `${deg}°`;

        let { c, w, h } = begin(cv.plane);
        const cx = w / 2, cy = h / 2, k = Math.min(w, h) / 2 - 16, P = q => [cx + q[0] * k, cy - q[1] * k];
        line(c, 8, cy, w - 8, cy, GRID);
        line(c, cx, 8, cx, h - 8, GRID);
        text(c, 'leading', w - 8, cy - 6, MUTED, 'right');
        text(c, 'lagging', cx + 6, 14);
        range(9, i => TAU * i / 9 + 0.3).forEach((p, i) => {
            const a = 0.45 + 0.1 * (i % 4);
            curve(c, times.map(t => P(state(t, a, p))), GRID, 1.2);
            dot(c, ...P(state(0, a, p)), 2.5, DIM);
        });
        curve(c, times.map(t => P(state(t, amp, ph))), INK, 2);
        dot(c, ...P(state(0, amp, ph)), 4, INK);
        dot(c, ...P(state(now, amp, ph)), 5.5, ORANGE);

        ({ c, w, h } = begin(cv.time));
        const x0 = 12, x1 = w - 12, y0 = (h - 14) / 2 + 4, ky = (h - 56) / 2;
        const X = t => x0 + (t + PRE) / (PRE + END) * (x1 - x0), Y = v => y0 - v * ky;
        line(c, x0, y0, x1, y0, GRID);
        line(c, X(0), 20, X(0), h - 20, GRID, 1, [3, 4]);
        text(c, 'rotation starts', X(0) + 5, 16);
        curve(c, times.map(t => [X(t), Y(state(t, amp, ph)[0])]), '#9dc3f0', 2);
        curve(c, times.map(t => [X(t), Y(state(t, amp, ph)[1])]), BLUE, 2);
        const s = state(now, amp, ph);
        line(c, X(now), 20, X(now), h - 20, DIM);
        dot(c, X(now), Y(s[0]), 4, '#9dc3f0');
        dot(c, X(now), Y(s[1]), 4, BLUE);
        text(c, '0', X(0), h - 6, MUTED, 'center');
        text(c, '200', X(0.2), h - 6, MUTED, 'center');
        text(c, '400 ms', X(0.4), h - 6, MUTED, 'center');
    }

    Object.values(sl).forEach(el => el.addEventListener('input', draw));
    return { draw, step(dt) { now += dt * 0.2; if (now > END) now = -PRE; draw(); } }; // one fifth of real speed
}

/* ---------- 2. jPCA on two kinds of population ---------- */
function jpcaWidget(root) {
    const cv = canvases(root), read = root.querySelector('[data-read]');
    let kind = 'rotation', data, fit, cell = 0;

    function make() {
        data = kind === 'rotation' ? rotationData() : velocityData();
        fit = jpca(data, REACH.dt);
        draw();
    }

    function draw() {
        let { c, w, h } = begin(cv.cell);
        const rows = data[cell], flat = rows.flat(), lo = Math.min(...flat), hi = Math.max(...flat), T = REACH.T;
        const lead = Math.max(...fit.paths.map(p => Math.abs(p[0][0])));
        text(c, `neuron ${cell + 1}`, 10, 16);
        rows.forEach((r, i) => curve(c, r.map((v, t) => [10 + t / (T - 1) * (w - 20), h - 26 - (v - lo) / (hi - lo) * (h - 54)]),
            tone(fit.paths[i][0][0] / lead), 1.2));
        line(c, 10, h - 20, w - 10, h - 20, GRID);
        text(c, '0', 10, h - 6);
        text(c, '200 ms', w - 10, h - 6, MUTED, 'right');

        drawPlane(cv.plane, fit);

        ({ c, w, h } = begin(cv.angle));
        const B = 24, bins = new Array(B).fill(0), base = h - 24, bw = (w - 20) / B;
        fit.angles.forEach(a => { bins[Math.min(B - 1, Math.floor((a + Math.PI) / TAU * B))]++; });
        const top = Math.max(...bins), X = a => 10 + (a + Math.PI) / TAU * (w - 20);
        line(c, X(Math.PI / 2), 20, X(Math.PI / 2), base, MUTED, 1, [3, 4]);
        text(c, 'rotation', X(Math.PI / 2), 14, MUTED, 'center');
        bins.forEach((n, i) => {
            c.fillStyle = BLUE;
            c.fillRect(11 + i * bw, base - n / top * (base - 26), bw - 2, n / top * (base - 26));
        });
        line(c, 10, base, w - 10, base, GRID);
        [[-90, -Math.PI / 2], [0, 0], [90, Math.PI / 2]].forEach(([s, a]) => text(c, `${s}°`.replace('-', '−'), X(a), h - 8, MUTED, 'center'));

        read.textContent = `Best matrix of any kind: R² = ${num(fit.best)}. Rotation only: R² = ${num(fit.skew)}. `
            + `The plane holds ${pct(fit.share)} of the variance.`;
    }

    const kinds = [...root.querySelectorAll('[data-kind]')];
    kinds.forEach(b => b.addEventListener('click', () => { kind = b.dataset.kind; press(kinds, b); make(); }));
    root.querySelector('[data-cell]').addEventListener('click', () => { cell = (cell + 1) % REACH.N; draw(); });
    root.querySelector('[data-new]').addEventListener('click', make);
    make();
    return { draw };
}

/* ---------- 3. A sequence of activity is enough for rotations ---------- */
function sequenceWidget(root) {
    const cv = canvases(root), sl = sliders(root), read = root.querySelector('[data-read]');
    const amp = heights();
    let shifted = true, subtract = true, data, fit;

    function make() {
        root.querySelector('[data-v="spread"]').textContent = sl.spread.value;
        data = sequenceData(+sl.spread.value, shifted, amp);
        fit = jpca(data, SEQ.dt, { subtract });
        draw();
    }

    function draw() {
        const { c, w, h } = begin(cv.heat), { N, C, T } = SEQ, shown = shifted ? [0, C / 3, 2 * C / 3] : [0];
        const top = 22, bottom = h - 20, gap = 6, pw = (w - 16 - gap * (shown.length - 1)) / shown.length, rh = (bottom - top) / N;
        shown.forEach((from, g) => {
            const x = 8 + g * (pw + gap), size = shifted ? C / 3 : C;
            data.forEach((row, i) => {
                for (let t = 0; t < T; t++) {
                    let v = 0;
                    for (let k = from; k < from + size; k++) v += row[k][t] / size;
                    v = Math.min(1, v / 0.85);
                    c.fillStyle = `rgb(${Math.round(22 + 210 * v)},${Math.round(24 + 208 * v)},${Math.round(32 + 206 * v)})`;
                    c.fillRect(x + t * pw / T, top + i * rh, pw / T + 0.6, rh + 0.6);
                }
            });
            text(c, shifted ? ['early', 'middle', 'late'][g] : 'all conditions', x, 15);
        });
        text(c, '−50', 8, h - 6);
        text(c, '550 ms', w - 8, h - 6, MUTED, 'right');
        drawPlane(cv.plane, fit);
        const verdict = fit.best < 0.1 ? 'No linear rule fits this activity, so the paths are not meaningful rotations.'
            : fit.skew > 0.4 ? 'Rotations appear.' : 'The rotational fit is weak.';
        read.textContent = `Best matrix of any kind: R² = ${num(fit.best)}. Rotation only: R² = ${num(fit.skew)}. ${verdict}`;
    }

    const on = [...root.querySelectorAll('[data-onset]')], sub = [...root.querySelectorAll('[data-sub]')];
    on.forEach(b => b.addEventListener('click', () => { shifted = b.dataset.onset === 'three'; press(on, b); make(); }));
    sub.forEach(b => b.addEventListener('click', () => { subtract = b.dataset.sub === 'yes'; press(sub, b); make(); }));
    sl.spread.addEventListener('input', make);
    make();
    return { draw };
}

/* ---------- 4. Tangling of a figure-eight ---------- */
function tangleWidget(root) {
    const cv = canvases(root), sl = sliders(root), read = root.querySelector('[data-read]'), n = 360;
    let r, at = 60;

    function set() {
        r = tangling(+sl.beta.value, n);
        root.querySelector('[data-v="beta"]').textContent = (+sl.beta.value).toFixed(2);
        draw();
    }

    function draw() {
        const view = +sl.view.value * TAU / 360, i = Math.floor(at) % n, j = r.who[i];
        root.querySelector('[data-v="view"]').textContent = `${sl.view.value}°`;
        let { c, w, h } = begin(cv.path);
        const k = Math.min(w, h) / 2 - 26;
        // Tilt from the front (the two outputs) to the top (output 1 against the extra dimension)
        const P = p => [w / 2 + k * p[0], h / 2 - k * (p[1] * Math.cos(view) + p[2] * Math.sin(view))];
        curve(c, [...r.x, r.x[0]].map(P), DIM, 2);
        [[j, ORANGE], [i, BLUE]].forEach(([m, col]) => {
            const [x, y] = P(r.x[m]), q = P(r.x[m].map((v, a) => v + 0.22 * r.d[m][a]));
            arrow(c, x, y, q[0], q[1], col);
            dot(c, x, y, 5, col);
        });
        text(c, +sl.view.value < 45 ? 'output 2' : 'extra dimension', 8, 16);
        text(c, 'output 1', w - 8, h - 8, MUTED, 'right');

        ({ c, w, h } = begin(cv.q));
        const x0 = 28, x1 = w - 10, y0 = 24, y1 = h - 24, X = m => x0 + m / n * (x1 - x0), Y = v => y1 - v / 42 * (y1 - y0);
        line(c, x0, y1, x1, y1, GRID);
        line(c, x0, y0, x0, y1, GRID);
        [0, 20, 40].forEach(v => text(c, String(v), x0 - 5, Y(v) + 4, MUTED, 'right'));
        text(c, 'tangling Q(t)', x0 + 5, 16);
        text(c, 'one cycle', x1, h - 8, MUTED, 'right');
        curve(c, r.Q.map((v, m) => [X(m), Y(v)]), INK, 2);
        dot(c, X(i), Y(r.Q[i]), 5, BLUE);
        read.textContent = `Highest tangling over the cycle: ${Math.max(...r.Q).toFixed(1)}.`;
    }

    sl.beta.addEventListener('input', set);
    sl.view.addEventListener('input', draw);
    set();
    return { draw, step(dt) { at = (at + dt * 40) % n; draw(); } };
}

export async function init() {
    const view = openPage('jcReach');
    if (!view) return;
    view.add('jcPrep', prepWidget);
    view.add('jcJpca', jpcaWidget);
    view.add('jcSequence', sequenceWidget);
    view.add('jcTangle', tangleWidget);
}
