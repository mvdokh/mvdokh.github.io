// Interactive figures for the Latimer et al. (2015) journal club page.
// Ramping and stepping models as defined in the paper's supplement, in 10 ms bins.

import {
    INK, MUTED, GRID, DIM, TAU, ORANGE, BLUE,
    begin, line, text, press, canvases, sliders, openPage
} from './common.js';

const BIN = 10, DT = BIN / 1000, T = 80, START = 200; // 80 bins, 200 to 1000 ms after motion onset
const COH = [ORANGE, '#eeb091', '#a0a0aa', '#9dc3f0', BLUE]; // -high ... +high
const PHI = [0.18, 0.35, 0.50, 0.61, 0.77]; // mean P(up) over the 40 neurons (Fig. S10)
const STEP = { a0: 20, up: 40, down: 6, p: 0.96, r: 1.5 };
const RAMP = { x0: 0.5, beta: [-0.007, -0.003, 0, 0.003, 0.007], sd: 0.035, gamma: 40 };

function gauss() {
    return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
}

function poisson(mean) {
    const limit = Math.exp(-mean);
    let k = 0, p = Math.random();
    while (p > limit) { k++; p *= Math.random(); }
    return k;
}

// Prior over step bins 0..T-1 (negative binomial); the remaining mass is "no step"
function stepPrior(s) {
    const out = [];
    let v = (1 - s.p) ** s.r;
    for (let z = 0; z < T; z++) {
        out.push(v);
        v *= s.p * (z + s.r) / (z + 1);
    }
    return out;
}

function drawStep(prior) {
    let u = Math.random();
    for (let z = 0; z < T; z++) { u -= prior[z]; if (u < 0) return z; }
    return T;
}

function stepTrial(coh, s = STEP, prior = stepPrior(s)) {
    const z = drawStep(prior), up = Math.random() < PHI[coh];
    const rate = Array.from({ length: T }, (_, t) => t <= z ? s.a0 : up ? s.up : s.down);
    return { coh, z, up, rate };
}

function rampTrial(coh) {
    const rate = [];
    let x = RAMP.x0, hit = false;
    for (let t = 0; t < T; t++) {
        x += (t ? RAMP.beta[coh] : 0) + RAMP.sd * gauss();
        if (x >= 1) hit = true;
        rate.push(Math.log(1 + Math.exp(RAMP.gamma * (hit ? 1 : x))));
    }
    return { coh, rate };
}

const makeTrial = (model, coh) => model === 'step' ? stepTrial(coh) : rampTrial(coh);

function addSpikes(trial) {
    trial.counts = trial.rate.map(r => poisson(r * DT));
    trial.spikes = [];
    trial.counts.forEach((n, t) => { for (let k = 0; k < n; k++) trial.spikes.push((t + Math.random()) * BIN); });
    return trial;
}

// Exact posterior over step time and direction, with known parameters
function infer(counts, phi, s = STEP, prior = stepPrior(s)) {
    const logp = (y, rate) => y * Math.log(Math.max(rate, 0.01) * DT) - Math.max(rate, 0.01) * DT;
    const none = Math.max(1e-12, 1 - prior.reduce((a, b) => a + b, 0));
    let before = 0;
    const pre = counts.map(y => (before += logp(y, s.a0))); // spikes in bins 0..z at the starting rate
    const tail = rate => {
        const out = new Array(T).fill(0);
        for (let t = T - 2; t >= 0; t--) out[t] = out[t + 1] + logp(counts[t + 1], rate);
        return out;
    };
    const tu = tail(s.up), td = tail(s.down);
    const lu = pre.map((v, z) => v + tu[z] + Math.log(prior[z] * phi));
    const ld = pre.map((v, z) => v + td[z] + Math.log(prior[z] * (1 - phi)));
    const ln = before + Math.log(none), top = Math.max(ln, ...lu, ...ld);
    const up = lu.map(v => Math.exp(v - top)), down = ld.map(v => Math.exp(v - top));
    const no = Math.exp(ln - top), sum = no + up.reduce((a, b) => a + b, 0) + down.reduce((a, b) => a + b, 0);
    up.forEach((_, z) => { up[z] /= sum; down[z] /= sum; });

    // As in the paper: take the median step time; no step if it falls after the trial
    let acc = 0, z = T;
    for (let k = 0; k < T; k++) { acc += up[k] + down[k]; if (acc >= 0.5) { z = k; break; } }
    const pUp = up.reduce((a, b) => a + b, 0), pDown = down.reduce((a, b) => a + b, 0);
    return { up, down, none: no / sum, z, dir: z === T ? 'none' : pUp > pDown ? 'up' : 'down', pUp, pDown };
}

/* Axes shared by the rate plots */
function axes(c, box, xr, ticks, yMax, xLabel) {
    const X = v => box.x0 + (v - xr[0]) / (xr[1] - xr[0]) * (box.x1 - box.x0);
    const Y = v => box.y1 - v / yMax * (box.y1 - box.y0);
    line(c, box.x0, box.y1, box.x1, box.y1, GRID);
    line(c, box.x0, box.y0, box.x0, box.y1, GRID);
    ticks.forEach(t => text(c, String(t).replace('-', '−'), X(t), box.y1 + 14, MUTED, t === xr[1] ? 'right' : 'center'));
    [0, yMax / 2, yMax].forEach(v => text(c, String(v), box.x0 - 5, Y(v) + 4, MUTED, 'right'));
    text(c, xLabel, box.x1, box.y1 + 28, MUTED, 'right');
    return { X, Y };
}

function path(c, pts, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    c.stroke();
}

/* ---------- 1. Single trials and their average ---------- */
function averageWidget(root) {
    const cv = canvases(root), sl = sliders(root), MAX = 400;
    let model = 'step', coh = 4, sets = [], sums = [];

    const count = () => Math.round(MAX ** (sl.n.value / 100)); // log scale, 1 to 400
    function make() {
        sets = COH.map((_, c) => Array.from({ length: MAX }, () => makeTrial(model, c)));
        sets.forEach(s => addSpikes(s[0]));
        draw();
    }

    function draw() {
        const n = count();
        root.querySelector('[data-v="n"]').textContent = n;

        let { c, w, h } = begin(cv.single);
        let box = { x0: 30, x1: w - 10, y0: 20, y1: h - 52 };
        let { X, Y } = axes(c, box, [START, START + T * BIN], [200, 600, 1000], 50, 'ms from motion onset');
        text(c, 'rate (Hz)', box.x0 + 5, 14);
        // Each bin has a constant rate, so draw both of its edges
        const pts = tr => tr.rate.flatMap((r, t) => [t, t + 1].map(b => [X(START + b * BIN), Y(Math.min(r, 50))]));
        sets[coh].slice(1, 6).forEach(tr => path(c, pts(tr), DIM, 1.5));
        path(c, pts(sets[coh][0]), INK, 2);
        sets[coh][0].spikes.forEach(s => line(c, X(START + s), h - 14, X(START + s), h - 3, INK));

        ({ c, w, h } = begin(cv.mean));
        box = { x0: 30, x1: w - 10, y0: 20, y1: h - 52 };
        ({ X, Y } = axes(c, box, [START, START + T * BIN], [200, 600, 1000], 50, 'ms from motion onset'));
        text(c, 'rate (Hz)', box.x0 + 5, 14);
        sets.forEach((s, k) => {
            const mean = new Array(T).fill(0);
            for (let i = 0; i < n; i++) s[i].rate.forEach((r, t) => { mean[t] += r / n; });
            path(c, mean.map((r, t) => [X(START + (t + 0.5) * BIN), Y(Math.min(r, 50))]), COH[k], 2);
        });
    }

    const models = [...root.querySelectorAll('[data-model]')], cohs = [...root.querySelectorAll('[data-coh]')];
    models.forEach(b => b.addEventListener('click', () => { model = b.dataset.model; press(models, b); make(); }));
    cohs.forEach(b => b.addEventListener('click', () => { coh = +b.dataset.coh; press(cohs, b); draw(); }));
    root.querySelector('[data-new]').addEventListener('click', make);
    sl.n.addEventListener('input', draw);
    make();
    return { draw };
}

/* ---------- 2. Inferring a hidden step ---------- */
function inferWidget(root) {
    const cv = canvases(root), sl = sliders(root), read = root.querySelector('[data-read]');
    const truth = root.querySelector('[data-truth]');
    let show = true, s, trial, post, hidden;

    // Keep the same hidden step when a slider moves; only the spikes are redrawn
    function make(fresh) {
        s = { ...STEP, up: +sl.up.value, down: +sl.down.value };
        root.querySelector('[data-v="up"]').textContent = s.up;
        root.querySelector('[data-v="down"]').textContent = s.down;
        const prior = stepPrior(s);
        if (fresh) hidden = stepTrial(2, s, prior);
        trial = addSpikes({
            ...hidden,
            rate: hidden.rate.map((_, t) => t <= hidden.z ? s.a0 : hidden.up ? s.up : s.down)
        });
        post = infer(trial.counts, PHI[2], s, prior);
        draw();
    }

    function describe() {
        const ms = z => `${START + (z + 1) * BIN} ms`;
        const guess = post.dir === 'none' ? 'no step during the trial' : `${post.dir} step at about ${ms(post.z)}`;
        const real = trial.z >= T - 1 ? 'no step' : `${trial.up ? 'up' : 'down'} step at ${ms(trial.z)}`;
        read.textContent = `Inferred: ${guess}. P(up) = ${post.pUp.toFixed(2)}, P(down) = ${post.pDown.toFixed(2)}, `
            + `P(no step) = ${post.none.toFixed(2)}.` + (show ? ` Actual: ${real}.` : '');
    }

    function draw() {
        const { c, w, h } = begin(cv.trial), mid = h * 0.56;
        const box = { x0: 34, x1: w - 10, y0: mid + 14, y1: h - 34 };
        const X = ms => box.x0 + (ms - START) / (T * BIN) * (box.x1 - box.x0);
        const Y = r => mid - 26 - r / 80 * (mid - 46);
        text(c, 'rate (Hz)', box.x0 + 5, 14);
        line(c, box.x0, Y(0), box.x1, Y(0), GRID);
        line(c, box.x0, 18, box.x0, Y(0), GRID);
        [0, 40, 80].forEach(v => text(c, String(v), box.x0 - 5, Y(v) + 4, MUTED, 'right'));
        if (show) {
            const pts = [];
            trial.rate.forEach((r, t) => pts.push([X(START + t * BIN), Y(r)], [X(START + (t + 1) * BIN), Y(r)]));
            path(c, pts, MUTED, 2);
        }
        trial.spikes.forEach(sp => line(c, X(START + sp), mid - 18, X(START + sp), mid - 4, INK, 1.5));

        const peak = Math.max(0.05, ...post.up.map((v, z) => v + post.down[z]));
        const H = v => v / peak * (box.y1 - box.y0 - 6), bw = (box.x1 - box.x0) / T;
        text(c, 'P(step)', box.x0 + 5, box.y0 + 6);
        for (let z = 0; z < T; z++) {
            const x = X(START + (z + 1) * BIN) - bw / 2, d = H(post.down[z]), u = H(post.up[z]);
            c.fillStyle = ORANGE;
            c.fillRect(x, box.y1 - d, Math.max(1, bw - 1), d);
            c.fillStyle = BLUE;
            c.fillRect(x, box.y1 - d - u, Math.max(1, bw - 1), u);
        }
        line(c, box.x0, box.y1, box.x1, box.y1, GRID);
        if (post.z < T) line(c, X(START + (post.z + 1) * BIN), 18, X(START + (post.z + 1) * BIN), box.y1, INK, 1, [3, 4]);
        [200, 400, 600, 800, 1000].forEach(t => text(c, String(t), X(t), h - 19, MUTED, t === 1000 ? 'right' : 'center'));
        text(c, 'ms from motion onset', box.x1, h - 5, MUTED, 'right');
        describe();
    }

    root.querySelector('[data-new]').addEventListener('click', () => make(true));
    truth.addEventListener('click', () => {
        show = !show;
        truth.classList.toggle('active', show);
        truth.setAttribute('aria-pressed', String(show));
        draw();
    });
    Object.values(sl).forEach(el => el.addEventListener('input', () => make(false)));
    make(true);
    return { draw };
}

/* ---------- 3. Aligning trials ---------- */
function alignWidget(root) {
    const cv = canvases(root), N = 120, prior = stepPrior(STEP);
    let model = 'step', align = 'onset', trials = [];

    function make() {
        trials = Array.from({ length: N }, (_, i) => {
            const t = addSpikes(makeTrial(model, i % 5));
            const post = infer(t.counts, PHI[t.coh], STEP, prior);
            t.dir = post.dir;
            t.at = post.z === T ? null : (post.z + 1) * BIN;
            return t;
        });
        const rank = { up: 0, down: 1, none: 2 };
        trials.sort((a, b) => rank[a.dir] - rank[b.dir] || (a.at || 0) - (b.at || 0));
        draw();
    }

    function draw() {
        const { c, w, h } = begin(cv.raster), L = 34, split = h * 0.56;
        const byStep = align === 'step', xr = byStep ? [-300, 600] : [START, START + T * BIN];
        const shift = t => byStep ? -t.at : START;
        const box = { x0: L, x1: w - 10, y0: split + 14, y1: h - 34 };
        const rows = trials.filter(t => !byStep || t.at !== null), rh = (split - 8) / N;
        const { X, Y } = axes(c, box, xr, byStep ? [-300, 0, 300, 600] : [200, 600, 1000], 60,
            byStep ? 'ms from inferred step' : 'ms from motion onset');
        text(c, 'rate (Hz)', L + 5, split + 12);
        const inside = x => x >= xr[0] && x <= xr[1];
        const tone = { up: BLUE, down: ORANGE, none: DIM };
        rows.forEach((t, i) => {
            const y = 6 + i * rh;
            c.fillStyle = tone[t.dir];
            t.spikes.forEach(s => {
                const x = s + shift(t);
                if (inside(x)) c.fillRect(X(x), y, 1.6, Math.max(1, rh - 0.3));
            });
        });
        c.fillStyle = INK;
        if (byStep) line(c, X(0), 4, X(0), box.y1, INK, 1, [3, 4]);
        else rows.forEach((t, i) => { if (t.at !== null) c.fillRect(X(t.at + START) - 2, 6 + i * rh, 4, Math.max(1.5, rh)); });

        // Average rate in 50 ms windows, using trials that cover the whole window
        ['up', 'down'].forEach(dir => {
            const group = rows.filter(t => t.dir === dir), W = 50, pts = [];
            for (let x = xr[0] + W / 2; x <= xr[1] - W / 2; x += BIN) {
                // Do not let a window straddle the step, which would blur it
                if (byStep && Math.abs(x) < W / 2) continue;
                let n = 0, k = 0;
                group.forEach(t => {
                    const a = x - W / 2 - shift(t), b = a + W;
                    if (a < 0 || b > T * BIN) return;
                    n++;
                    t.spikes.forEach(s => { if (s >= a && s < b) k++; });
                });
                if (n >= 8) pts.push([X(x), Y(Math.min(60, k / n / (W / 1000)))]);
            }
            path(c, pts, tone[dir], 2);
        });
    }

    const models = [...root.querySelectorAll('[data-model]')], aligns = [...root.querySelectorAll('[data-align]')];
    models.forEach(b => b.addEventListener('click', () => { model = b.dataset.model; press(models, b); make(); }));
    aligns.forEach(b => b.addEventListener('click', () => { align = b.dataset.align; press(aligns, b); draw(); }));
    root.querySelector('[data-new]').addEventListener('click', make);
    make();
    return { draw };
}

export async function init() {
    const view = openPage('jcSteps');
    if (!view) return;
    view.add('jcAverage', averageWidget);
    view.add('jcInfer', inferWidget);
    view.add('jcAlign', alignWidget);
}
