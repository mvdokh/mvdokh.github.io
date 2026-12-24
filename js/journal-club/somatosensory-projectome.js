// Interactive figures for the Ding et al. (2025) journal club page.

import {
    INK, MUTED, GRID, DIM, TAU, ORANGE, BLUE,
    begin, line, dot, text, press, canvases, sliders, openPage
} from './common.js';

/* ---------- 1. Pathway explorer ---------- */
// Rows of the schematic, from the top of the brain down to the spinal cord: key, name, short name for phones
const ROWS = [
    ['ctx', 'Cortex'], ['str', 'Striatum, amygdala', 'Str., amyg.'], ['th2', 'Thalamus, higher order', 'Thal., higher'],
    ['th1', 'Thalamus, first order', 'Thal., first'], ['hy', 'Hypothalamus, ZI', 'Hypothal., ZI'], ['mb', 'Midbrain'], ['p', 'Pons'], ['cb', 'Cerebellum'], ['my', 'Medulla'], ['sc', 'Spinal cord']
];

// Main targets named in the paper's text and Figures 1, 3, 4 and 5. from: row of the cell body.
const CELLS = {
    S1: { from: 'sc', contra: { th1: 'VM', th2: 'MD', hy: 'ZI', mb: 'MRN', p: 'PRNc', my: 'GRN' }, note: 'Cell bodies mostly in laminae 5/6. Two main thalamic branches, one to a first-order nucleus (VM) and one to a higher-order nucleus (MD).' },
    S4: { from: 'sc', contra: { th1: 'VPL, VPM, PoT', hy: 'ZI', mb: 'SCm, PAG, IC' }, note: 'Within the thalamus, prefers first-order nuclei.' },
    S8: { from: 'sc', contra: { th1: 'VPL, PoT', th2: 'PO, PIL', mb: 'SCm, PAG' }, note: 'Cell bodies mostly in the lateral white matter. Reaches mainly the lateral part of SCm.' },
    S9: { from: 'sc', contra: { th1: 'VPL', th2: 'PO', hy: 'ZI', mb: 'SCm, PAG', p: 'PB', my: 'LRN' }, note: 'Cell bodies mostly in the medial white matter. Reaches mainly the medial part of SCm.' },
    S10: { from: 'sc', contra: { th2: 'PO, Eth', hy: 'ZI', mb: 'SCm, PAG, IC', my: 'medulla' }, note: 'Within the thalamus, prefers higher-order nuclei.' },
    S12: { from: 'sc', ipsi: { my: 'LRN, MDRN' }, note: 'Stays on its own side and stops in the medulla. Corresponds to the spinoreticular tract.' },
    S14: { from: 'sc', ipsi: { p: 'PB', my: 'medulla' }, note: 'Reaches the parabrachial nucleus on its own side only.' },
    S15: { from: 'sc', ipsi: { p: 'PB', my: 'medulla' }, contra: { p: 'PB', my: 'medulla' }, note: 'Reaches the parabrachial nucleus on both sides. Cell bodies mostly in the lateral white matter.' },
    S16: { from: 'sc', contra: { cb: 'CBX, CBN', p: 'PB', my: 'medulla' }, note: 'Reaches the cerebellum. Corresponds to the spinocerebellar tract.' },
    S17: { from: 'sc', contra: { p: 'PB', my: 'medulla' }, note: 'Reaches the parabrachial nucleus on the opposite side only.' },
    S19: { from: 'sc', contra: { mb: 'SCm, IC, PAG' }, note: 'Mainly devoted to the midbrain. Corresponds to the spinomesencephalic tract.' },
    TH_1: { from: 'th1', ipsi: { ctx: 'SSp, SSs, AUD' }, note: 'Relay neurons mainly in VPL and VPM that send axons to sensory cortex.' },
    TH_4: { from: 'th2', ipsi: { ctx: 'AI, PL, ORB', str: 'striatum' }, note: 'Relay neurons mainly in MD that send axons to higher-order cortex and to the striatum, including its ventral part.' },
    TH_7: { from: 'th1', ipsi: { ctx: 'MOp, MOs', str: 'striatum' }, note: 'Relay neurons that send axons to motor cortex and the striatum. The cell body is drawn in the first-order row only for convenience.' },
    PB_1: { from: 'p', ipsi: { th2: 'MD', mb: 'MRN, SCm, PAG' }, contra: { th2: 'MD', mb: 'MRN, SCm, PAG', p: 'PB' }, note: 'Projects to both sides, with MD reached mainly on the opposite side. About half of these neurons also reach the opposite PB.' },
    PB_3: { from: 'p', ipsi: { str: 'CEA, BLA, BMA', mb: 'MRN' }, note: 'Projects mainly to the amygdala. Found only in the PB on the same side as the spinal input.' },
    PB_6: { from: 'p', ipsi: { cb: 'cerebellum', my: 'medulla' }, note: 'Projects down to the cerebellum and medulla, almost entirely on its own side.' },
    SCm_1: { from: 'mb', contra: { p: 'PMRF, TRN' }, note: 'Cell bodies mostly in the lateral SCm. This route is linked to orienting. PMRF extends into the medulla.' },
    SCm_2: { from: 'mb', ipsi: { mb: 'PPN, CUN', p: 'PMRF' }, note: 'Cell bodies mostly in the medial SCm. This route is linked to defensive behavior. PMRF extends into the medulla.' },
    SCm_3: { from: 'mb', ipsi: { hy: 'LZ', mb: 'MRN' }, note: 'Projects within the midbrain and to the diencephalon. Cell bodies are spread across the medial and lateral SCm.' }
};

function pathWidget(root) {
    const cv = canvases(root), read = root.querySelector('[data-read]');
    let id = 'S1';

    function draw() {
        const { c, w, h } = begin(cv.map), cell = CELLS[id];
        const top = 24, rh = (h - top - 6) / ROWS.length, mid = w / 2, gap = Math.min(34, w * 0.07);
        const y = key => top + (ROWS.findIndex(r => r[0] === key) + 0.5) * rh;
        const boxW = mid - gap - 8;
        text(c, 'opposite side', 8, 14);
        text(c, 'same side as cell body', w - 8, 14, MUTED, 'right');
        line(c, mid, top, mid, h - 6, GRID, 1, [3, 4]);

        ROWS.forEach(([key, long, short]) => {
            const name = short && boxW < 170 ? short : long;
            [['contra', 8, BLUE], ['ipsi', mid + gap, ORANGE]].forEach(([side, x, color]) => {
                const hit = cell[side] && cell[side][key];
                c.strokeStyle = hit ? color : GRID;
                c.lineWidth = hit ? 2 : 1;
                c.strokeRect(x, y(key) - rh / 2 + 3, boxW, rh - 6);
                text(c, name, x + 6, y(key) - (hit ? 3 : -4), hit ? MUTED : DIM);
                if (hit) text(c, hit, x + 6, y(key) + 12, INK);
            });
        });

        // The axon leaves the cell body, runs along one or both sides of the midline and branches into its targets
        const y0 = y(cell.from), xs = mid + gap * 0.5;
        [['ipsi', xs, mid + gap, ORANGE], ['contra', mid - gap * 0.5, mid - gap, BLUE]].forEach(([side, x, edge, color]) => {
            if (!cell[side]) return;
            const ys = Object.keys(cell[side]).map(y);
            if (side === 'contra') line(c, xs, y0, x, y0, color, 2);
            line(c, x, Math.min(y0, ...ys), x, Math.max(y0, ...ys), color, 2);
            ys.forEach(v => { line(c, x, v, edge, v, color, 2); dot(c, edge, v, 3.5, color); });
        });
        dot(c, xs, y0, 6, INK);

        const list = side => cell[side] ? Object.values(cell[side]).join(', ') : 'none';
        read.textContent = `${id}. Opposite side: ${list('contra')}. Same side: ${list('ipsi')}. ${cell.note}`;
    }

    const buttons = [...root.querySelectorAll('[data-cell]')];
    buttons.forEach(b => b.addEventListener('click', () => { id = b.dataset.cell; press(buttons, b); draw(); }));
    draw();
    return { draw };
}

/* ---------- 2. Hierarchical clustering ---------- */
const TARGETS = ['VPL', 'PO', 'MD', 'SCm', 'PAG', 'PB', 'MY', 'CB'];
// Typical number of axon terminals per target for four made-up types
const TYPES = {
    A: [60, 25, 0, 30, 15, 3, 2, 0],
    B: [0, 3, 50, 12, 25, 10, 8, 0],
    C: [0, 0, 0, 0, 2, 45, 30, 0],
    D: [0, 0, 0, 0, 0, 8, 25, 50]
};
const PER_TYPE = 10;

function gauss() {
    return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
}

export function simulateNeurons() {
    return Object.entries(TYPES).flatMap(([type, means]) => Array.from({ length: PER_TYPE }, () => {
        const size = Math.exp(0.6 * gauss()); // some axons are larger overall
        return { type, counts: means.map(m => Math.round(Math.random() < 0.08 ? 0 : m * size * Math.exp(0.5 * gauss()))) };
    }));
}

// Ward's method: repeatedly merge the two groups whose union adds the least within-group variance
export function ward(rows) {
    let groups = rows.map((r, i) => ({ n: 1, mean: r, items: [i], height: 0 }));
    const merges = [];
    while (groups.length > 1) {
        let best = [Infinity, 0, 1];
        for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
            const a = groups[i], b = groups[j];
            let d = 0;
            for (let k = 0; k < a.mean.length; k++) d += (a.mean[k] - b.mean[k]) ** 2;
            d *= a.n * b.n / (a.n + b.n);
            if (d < best[0]) best = [d, i, j];
        }
        const [d, i, j] = best, a = groups[i], b = groups[j], n = a.n + b.n;
        const g = { n, mean: a.mean.map((v, k) => (v * a.n + b.mean[k] * b.n) / n), items: [...a.items, ...b.items], height: Math.sqrt(2 * d), a, b };
        merges.push(g);
        groups = groups.filter((_, k) => k !== i && k !== j).concat(g);
    }
    return { root: groups[0], merges };
}

export function cut(tree, k) {
    const out = [tree.root];
    while (out.length < k) {
        const i = out.reduce((m, g, x) => g.height > out[m].height ? x : m, 0);
        out.splice(i, 1, out[i].a, out[i].b);
    }
    return out; // in the left-to-right order of the tree
}

function clusterWidget(root) {
    const cv = canvases(root), sl = sliders(root), read = root.querySelector('[data-read]');
    let neurons = simulateNeurons(), scale = 'log', tree;

    const value = v => scale === 'log' ? Math.log(v + 1) : v;
    function build() {
        tree = ward(neurons.map(n => n.counts.map(value)));
        draw();
    }

    function draw() {
        const k = +sl.k.value, groups = cut(tree, k), order = tree.root.items, N = order.length;
        root.querySelector('[data-v="k"]').textContent = k;
        const { c, w, h } = begin(cv.heat), top = 24, bottom = h - 8, gap = 3;
        const rh = (bottom - top - gap * (k - 1)) / N;
        const treeW = Math.min(170, w * 0.3), x0 = treeW + 12, x1 = w - 26, cw = (x1 - x0) / TARGETS.length;

        // Row position of each neuron, with a gap between clusters
        const y = new Map();
        let row = 0;
        groups.forEach((g, i) => g.items.forEach(n => y.set(n, top + (row++ + 0.5) * rh + i * gap)));

        const max = Math.max(...neurons.flatMap(n => n.counts.map(value)));
        if (cw < 26) c.font = '9px "Courier New", monospace';
        TARGETS.forEach((t, j) => text(c, t, x0 + (j + 0.5) * cw, 15, MUTED, 'center'));
        order.forEach(n => {
            neurons[n].counts.forEach((v, j) => {
                const q = value(v) / max;
                c.fillStyle = `rgb(${Math.round(26 + q * 190)}, ${Math.round(28 + q * 200)}, ${Math.round(36 + q * 214)})`;
                c.fillRect(x0 + j * cw, y.get(n) - rh / 2, cw - 1, Math.max(1, rh - 0.5));
            });
        });
        c.font = `${Math.max(8, Math.min(11, rh + 1))}px "Courier New", monospace`;
        order.forEach(n => text(c, neurons[n].type, w - 12, y.get(n) + 3, INK, 'center'));

        // Dendrogram. Merges above the cut are bright, merges inside a cluster are dim.
        const X = v => treeW - v / tree.root.height * (treeW - 10), inside = new Set(groups);
        const walk = (g, within) => {
            if (!g.a) return y.get(g.items[0]);
            const w2 = within || inside.has(g), ya = walk(g.a, w2), yb = walk(g.b, w2), color = w2 ? DIM : INK;
            line(c, X(g.height), ya, X(g.height), yb, color, w2 ? 1 : 1.5);
            line(c, X(g.height), ya, X(g.a.height), ya, color, w2 ? 1 : 1.5);
            line(c, X(g.height), yb, X(g.b.height), yb, color, w2 ? 1 : 1.5);
            return (ya + yb) / 2;
        };
        walk(tree.root, false);

        const matched = groups.reduce((sum, g) => {
            const n = {};
            g.items.forEach(i => { n[neurons[i].type] = (n[neurons[i].type] || 0) + 1; });
            return sum + Math.max(...Object.values(n));
        }, 0);
        read.textContent = `${k} clusters with ${groups.map(g => g.items.length).join(', ')} neurons. `
            + `${matched} of ${N} neurons share the most common type of their cluster.`;
    }

    const scales = [...root.querySelectorAll('[data-scale]')];
    scales.forEach(b => b.addEventListener('click', () => { scale = b.dataset.scale; press(scales, b); build(); }));
    root.querySelector('[data-new]').addEventListener('click', () => { neurons = simulateNeurons(); build(); });
    sl.k.addEventListener('input', draw);
    build();
    return { draw };
}

/* ---------- 3. Entropy of cell body locations ---------- */
const REGIONS = ['L1/2', 'L3', 'L4', 'L5/6', 'LWM', 'MWM'];
const PRESETS = {
    all: [4.9, 4.1, 24.0, 23.1, 32.1, 11.8], // Figure 2B, 753 neurons
    one: [0, 0, 0, 100, 0, 0],
    even: [50, 50, 50, 50, 50, 50]
};

export function entropy(values) {
    const sum = values.reduce((a, b) => a + b, 0);
    return sum ? values.reduce((h, v) => v ? h - v / sum * Math.log2(v / sum) : h, 0) : 0;
}

function entropyWidget(root) {
    const cv = canvases(root), read = root.querySelector('[data-read]');
    const inputs = [...root.querySelectorAll('input[data-r]')], presets = [...root.querySelectorAll('[data-preset]')];
    let values = [...PRESETS.all];

    function draw() {
        const sum = values.reduce((a, b) => a + b, 0), p = values.map(v => sum ? v / sum : 0), H = entropy(values);
        inputs.forEach((el, i) => { root.querySelector(`[data-v="r${i}"]`).textContent = `${Math.round(p[i] * 100)}%`; });
        const { c, w, h } = begin(cv.bars), x0 = 40, x1 = w - 10, y0 = 18, y1 = h - 24, step = (x1 - x0) / 6;
        [0, 0.5, 1].forEach(v => {
            const y = y1 - v * (y1 - y0);
            line(c, x0, y, x1, y, GRID);
            text(c, `${v * 100}%`, x0 - 5, y + 4, MUTED, 'right');
        });
        p.forEach((v, i) => {
            const x = x0 + (i + 0.5) * step, bw = Math.min(46, step * 0.6), y = y1 - v * (y1 - y0);
            c.fillStyle = BLUE;
            c.fillRect(x - bw / 2, y, bw, y1 - y);
            text(c, REGIONS[i], x, h - 8, MUTED, 'center');
        });
        read.textContent = sum
            ? `H = ${H.toFixed(2)} bits, out of a maximum of ${Math.log2(6).toFixed(2)}. This is as spread out as ${(2 ** H).toFixed(1)} equally used regions.`
            : 'Raise at least one slider to define a distribution.';
    }

    const set = () => inputs.forEach((el, i) => { el.value = values[i]; });
    inputs.forEach((el, i) => el.addEventListener('input', () => { values[i] = +el.value; press(presets, null); draw(); }));
    presets.forEach(b => b.addEventListener('click', () => { values = [...PRESETS[b.dataset.preset]]; set(); press(presets, b); draw(); }));
    set();
    draw();
    return { draw };
}

/* ---------- 4. Ipsilateral preference index ---------- */
function indexWidget(root) {
    const cv = canvases(root), sl = sliders(root), read = root.querySelector('[data-read]');

    function draw() {
        const a = +sl.ipsi.value, b = +sl.contra.value, total = a + b, v = total ? (a - b) / total : 0;
        root.querySelector('[data-v="ipsi"]').textContent = a;
        root.querySelector('[data-v="contra"]').textContent = b;
        const { c, w, h } = begin(cv.index), x0 = 16, x1 = w - 16, y = h * 0.5;
        const X = t => x0 + (t + 1) / 2 * (x1 - x0);
        c.fillStyle = GRID;
        c.fillRect(X(-0.9), y - 6, X(0.9) - X(-0.9), 12);
        c.fillStyle = BLUE;
        c.fillRect(X(-1), y - 6, X(-0.9) - X(-1) - 2, 12);
        c.fillStyle = ORANGE;
        c.fillRect(X(0.9) + 2, y - 6, X(1) - X(0.9) - 2, 12);
        text(c, 'contralateral', x0, y - 18);
        text(c, 'bilateral', X(0), y - 18, MUTED, 'center');
        text(c, 'ipsilateral', x1, y - 18, MUTED, 'right');
        [[-1, '−1', 'left'], [0, '0', 'center'], [1, '+1', 'right']].forEach(([t, s, al]) => text(c, s, X(t), y + 24, MUTED, al));
        if (total) {
            dot(c, X(v), y, 8, '#101014');
            dot(c, X(v), y, 6, INK);
        }
        const kind = v > 0.9 ? 'ipsilateral' : v < -0.9 ? 'contralateral' : 'bilateral';
        read.textContent = total ? `Index = ${v.toFixed(2).replace('-', '−')}, counted as ${kind}.` : 'The index is undefined with no axon.';
    }

    Object.values(sl).forEach(el => el.addEventListener('input', draw));
    draw();
    return { draw };
}

export async function init() {
    const view = openPage('jcProjectome');
    if (!view) return;
    view.add('jcPaths', pathWidget);
    view.add('jcCluster', clusterWidget);
    view.add('jcEntropy', entropyWidget);
    view.add('jcIndex', indexWidget);
}
