// ============================================================
// Interactive Hopfield Associative Memory Network (1982)
// 16x16 binary spins s_i ∈ {-1, +1}, Hebbian weights W_ij,
// asynchronous Glauber / zero-T recall, live energy E(s) &
// memory overlap m_μ.
// ============================================================

export const HOPFIELD_SIZE = 16;
export const HOPFIELD_N = HOPFIELD_SIZE * HOPFIELD_SIZE;

// Four crisp, low-overlap 16x16 iconic patterns (each balanced ~40-50% ON
// so pairwise cosine overlaps stay small and basins of attraction are wide)
const DEFAULT_ASCII = [
    {
        name: 'Loop',
        rows: [
            '................',
            '................',
            '..####....####..',
            '.######..######.',
            '.##..##..##..##.',
            '##....####....##',
            '##.....##.....##',
            '##....####....##',
            '##....####....##',
            '##.....##.....##',
            '##....####....##',
            '.##..##..##..##.',
            '.######..######.',
            '..####....####..',
            '................',
            '................'
        ]
    },
    {
        name: 'Mind',
        rows: [
            '....########....',
            '..############..',
            '.####..##..####.',
            '.##....##....##.',
            '##..###..###..##',
            '##.##......##.##',
            '##.##..##..##.##',
            '##.....##.....##',
            '##..###..###..##',
            '.##....##....##.',
            '.####..##..####.',
            '..####....####..',
            '....###..###....',
            '.....##..##.....',
            '.....######.....',
            '......####......'
        ]
    },
    {
        name: 'Spiral',
        rows: [
            '.##############.',
            '.##############.',
            '.............##.',
            '.............##.',
            '.##########..##.',
            '.##########..##.',
            '.##......##..##.',
            '.##..##..##..##.',
            '.##..##..##..##.',
            '.##..######..##.',
            '.##..######..##.',
            '.##..........##.',
            '.##..........##.',
            '.##############.',
            '.##############.',
            '................'
        ]
    },
    {
        name: 'Wave',
        rows: [
            '................',
            '###.............',
            '####............',
            '..###..........#',
            '...###........##',
            '....###......###',
            '.....###....###.',
            '......###..###..',
            '.......######...',
            '........####....',
            '................',
            '####....####....',
            '####....####....',
            '....####....####',
            '....####....####',
            '................'
        ]
    }
];

export function parseAsciiPattern(rows) {
    const out = new Int8Array(HOPFIELD_N);
    for (let y = 0; y < HOPFIELD_SIZE; y++) {
        const row = rows[y] || '';
        for (let x = 0; x < HOPFIELD_SIZE; x++) {
            out[y * HOPFIELD_SIZE + x] = row[x] === '#' ? 1 : -1;
        }
    }
    return out;
}

export class HopfieldNetwork {
    constructor(size = HOPFIELD_SIZE) {
        this.size = size;
        this.n = size * size;
        this.weights = new Float32Array(this.n * this.n);
        this.state = new Int8Array(this.n);
        this.state.fill(-1);
        this.flipFlash = new Float32Array(this.n);
        this.patterns = []; // { name, bits: Int8Array }
        this.energyHistory = [];
        this.totalFlips = 0;
        this.temperature = 0;
    }

    setPatterns(list) {
        this.patterns = list.map(p => ({
            name: p.name,
            bits: new Int8Array(p.bits)
        }));
        this.train();
    }

    addPattern(bits, name) {
        this.patterns.push({
            name: name || `Mem ${this.patterns.length + 1}`,
            bits: new Int8Array(bits)
        });
        this.train();
    }

    removePattern(index) {
        if (index < 0 || index >= this.patterns.length) return;
        this.patterns.splice(index, 1);
        this.train();
    }

    train() {
        const n = this.n;
        const W = this.weights;
        W.fill(0);
        const P = this.patterns.length;
        if (P === 0) return;

        // Zero-mean centered Hebbian outer product (improves stability for non-50% patterns)
        const invN = 1 / n;
        for (let m = 0; m < P; m++) {
            const p = this.patterns[m].bits;
            let mean = 0;
            for (let i = 0; i < n; i++) mean += p[i];
            mean *= invN;

            for (let i = 0; i < n; i++) {
                const pi = p[i] - mean;
                const row = i * n;
                for (let j = i + 1; j < n; j++) {
                    const delta = pi * (p[j] - mean) * invN;
                    W[row + j] += delta;
                    W[j * n + i] += delta;
                }
            }
        }
    }

    loadState(bits) {
        this.state.set(bits);
        this.flipFlash.fill(0);
        this.totalFlips = 0;
        this.energyHistory = [this.energy()];
    }

    corrupt(fraction = 0.3) {
        const n = this.n;
        const count = Math.max(1, Math.round(n * fraction));
        const indices = new Uint16Array(n);
        for (let i = 0; i < n; i++) indices[i] = i;
        for (let i = 0; i < count; i++) {
            const j = i + Math.floor(Math.random() * (n - i));
            const tmp = indices[i];
            indices[i] = indices[j];
            indices[j] = tmp;
            const idx = indices[i];
            this.state[idx] = -this.state[idx];
            this.flipFlash[idx] = 0.7;
        }
        this.energyHistory.push(this.energy());
        if (this.energyHistory.length > 160) this.energyHistory.shift();
    }

    maskHalf() {
        const S = this.size;
        const half = S >> 1;
        for (let y = 0; y < S; y++) {
            for (let x = half; x < S; x++) {
                const idx = y * S + x;
                this.state[idx] = -1;
                this.flipFlash[idx] = 0.6;
            }
        }
        this.energyHistory.push(this.energy());
        if (this.energyHistory.length > 160) this.energyHistory.shift();
    }

    invertState() {
        for (let i = 0; i < this.n; i++) {
            this.state[i] = -this.state[i];
            this.flipFlash[i] = 0.5;
        }
        this.energyHistory.push(this.energy());
        if (this.energyHistory.length > 160) this.energyHistory.shift();
    }

    energy() {
        const n = this.n;
        const s = this.state;
        const W = this.weights;
        let e = 0;
        for (let i = 0; i < n; i++) {
            const si = s[i];
            const row = i * n;
            let sum = 0;
            for (let j = i + 1; j < n; j++) {
                sum += W[row + j] * s[j];
            }
            e -= si * sum;
        }
        return e;
    }

    overlaps() {
        const n = this.n;
        const s = this.state;
        return this.patterns.map(p => {
            let dot = 0;
            const b = p.bits;
            for (let i = 0; i < n; i++) dot += s[i] * b[i];
            return dot / n;
        });
    }

    isStable() {
        const n = this.n;
        const s = this.state;
        const W = this.weights;
        for (let i = 0; i < n; i++) {
            const row = i * n;
            let h = 0;
            for (let j = 0; j < n; j++) h += W[row + j] * s[j];
            const next = h >= 0 ? 1 : -1;
            if (next !== s[i]) return false;
        }
        return true;
    }

    // Asynchronous Glauber / zero-temperature updates (guaranteed ΔE <= 0 at T = 0)
    step(updates = 16) {
        const n = this.n;
        const s = this.state;
        const W = this.weights;
        const T = this.temperature;
        let flips = 0;

        for (let k = 0; k < updates; k++) {
            const i = Math.floor(Math.random() * n);
            const row = i * n;
            let h = 0;
            for (let j = 0; j < n; j++) h += W[row + j] * s[j];

            let next;
            if (T <= 0.001) {
                next = h >= 0 ? 1 : -1;
            } else {
                const probUp = 1 / (1 + Math.exp((-2 * h) / T));
                next = Math.random() < probUp ? 1 : -1;
            }
            if (next !== s[i]) {
                s[i] = next;
                this.flipFlash[i] = 1.0;
                flips++;
                this.totalFlips++;
            }
        }

        this.energyHistory.push(this.energy());
        if (this.energyHistory.length > 160) this.energyHistory.shift();
        return flips;
    }
}

function getAccentRgb(isDark) {
    const theme = window.ditherTheme;
    if (theme) {
        const stops = isDark ? theme.dark : theme.light;
        return stops[2];
    }
    return isDark ? [93, 173, 226] : [38, 92, 198];
}

export function initializeHopfieldWidget() {
    const gridCanvas = document.getElementById('hopfieldGridCanvas');
    const plotCanvas = document.getElementById('hopfieldPlotCanvas');
    if (!gridCanvas || !plotCanvas) return;
    const gctx = gridCanvas.getContext('2d');
    const pctx = plotCanvas.getContext('2d');
    if (!gctx || !pctx) return;

    const net = new HopfieldNetwork(HOPFIELD_SIZE);
    const defaults = DEFAULT_ASCII.map(p => ({ name: p.name, bits: parseAsciiPattern(p.rows) }));
    net.setPatterns(defaults);

    // Start on a corrupted "Loop" so the user immediately sees a live recall ready to run
    net.loadState(defaults[0].bits);
    net.corrupt(0.28);

    const recallBtn = document.getElementById('hopRecallBtn');
    const stepBtn = document.getElementById('hopStepBtn');
    const corruptBtn = document.getElementById('hopCorruptBtn');
    const maskBtn = document.getElementById('hopMaskBtn');
    const invertBtn = document.getElementById('hopInvertBtn');
    const storeBtn = document.getElementById('hopStoreBtn');
    const clearBtn = document.getElementById('hopClearBtn');
    const resetBtn = document.getElementById('hopResetBtn');
    const noiseSlider = document.getElementById('hopNoiseSlider');
    const noiseVal = document.getElementById('hopNoiseVal');
    const tempSlider = document.getElementById('hopTempSlider');
    const tempVal = document.getElementById('hopTempVal');
    const statusEl = document.getElementById('hopStatus');
    const captionEl = document.getElementById('hopCaption');
    const bankEl = document.getElementById('hopMemoryBank');

    let running = false;
    let isVisible = true;
    let noiseFrac = 0.30;
    let pointerDown = false;
    let paintVal = 1;
    let animId = null;
    let settledFrames = 0;

    function syncButtons() {
        if (recallBtn) {
            recallBtn.textContent = running ? 'Stop' : 'Recall';
            recallBtn.classList.toggle('active', running);
        }
        if (noiseVal) noiseVal.textContent = `${Math.round(noiseFrac * 100)}%`;
        if (tempVal) tempVal.textContent = net.temperature.toFixed(2);
    }

    function renderMemoryBank() {
        if (!bankEl) return;
        bankEl.textContent = '';
        const isDark = document.body.classList.contains('dark-mode');
        const [ar, ag, ab] = getAccentRgb(isDark);

        net.patterns.forEach((pat, idx) => {
            const card = document.createElement('div');
            card.className = 'hop-mem-card';

            const thumb = document.createElement('canvas');
            thumb.width = HOPFIELD_SIZE;
            thumb.height = HOPFIELD_SIZE;
            thumb.className = 'hop-mem-thumb';
            thumb.title = `Load "${pat.name}"`;
            const tc = thumb.getContext('2d');
            for (let y = 0; y < HOPFIELD_SIZE; y++) {
                for (let x = 0; x < HOPFIELD_SIZE; x++) {
                    const on = pat.bits[y * HOPFIELD_SIZE + x] > 0;
                    tc.fillStyle = on
                        ? `rgb(${ar},${ag},${ab})`
                        : (isDark ? '#14141a' : '#ececf0');
                    tc.fillRect(x, y, 1, 1);
                }
            }
            thumb.addEventListener('click', () => {
                running = false;
                net.loadState(pat.bits);
                syncButtons();
                render();
            });

            const foot = document.createElement('div');
            foot.className = 'hop-mem-foot';
            const label = document.createElement('span');
            label.textContent = pat.name;
            foot.appendChild(label);

            if (net.patterns.length > 1) {
                const del = document.createElement('button');
                del.type = 'button';
                del.className = 'hop-mem-del';
                del.textContent = '×';
                del.title = `Forget "${pat.name}"`;
                del.addEventListener('click', (e) => {
                    e.stopPropagation();
                    net.removePattern(idx);
                    net.energyHistory = [net.energy()];
                    renderMemoryBank();
                    render();
                });
                foot.appendChild(del);
            }

            card.appendChild(thumb);
            card.appendChild(foot);
            bankEl.appendChild(card);
        });
    }

    function fitCanvas(canvas, cssW, cssH) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const tw = Math.round(cssW * dpr);
        const th = Math.round(cssH * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
            canvas.width = tw;
            canvas.height = th;
        }
        canvas.style.height = cssH + 'px';
        const c = canvas.getContext('2d');
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        return c;
    }

    function renderGrid() {
        const isDark = document.body.classList.contains('dark-mode');
        const [ar, ag, ab] = getAccentRgb(isDark);
        const parentW = gridCanvas.parentElement ? gridCanvas.parentElement.clientWidth : 260;
        const sizePx = Math.max(180, Math.min(280, Math.round(parentW || 240)));
        const c = fitCanvas(gridCanvas, sizePx, sizePx);

        const bg = isDark ? '#101015' : '#f4f4f7';
        const offCol = isDark ? '#1b1b23' : '#e4e4ea';
        const onCol = isDark ? '#ececf0' : '#18181e';
        const lineCol = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';

        c.fillStyle = bg;
        c.fillRect(0, 0, sizePx, sizePx);

        const cell = sizePx / HOPFIELD_SIZE;
        const s = net.state;
        const fl = net.flipFlash;
        for (let y = 0; y < HOPFIELD_SIZE; y++) {
            for (let x = 0; x < HOPFIELD_SIZE; x++) {
                const idx = y * HOPFIELD_SIZE + x;
                const on = s[idx] > 0;
                const px = x * cell;
                const py = y * cell;
                c.fillStyle = on ? onCol : offCol;
                c.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);

                if (fl[idx] > 0.02) {
                    c.fillStyle = `rgba(${ar},${ag},${ab},${(fl[idx] * 0.72).toFixed(3)})`;
                    c.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
                }
            }
        }

        c.strokeStyle = lineCol;
        c.lineWidth = 1;
        for (let i = 1; i < HOPFIELD_SIZE; i++) {
            const p = Math.round(i * cell) + 0.5;
            c.beginPath();
            c.moveTo(p, 0); c.lineTo(p, sizePx);
            c.moveTo(0, p); c.lineTo(sizePx, p);
            c.stroke();
        }
    }

    function renderPlots() {
        const isDark = document.body.classList.contains('dark-mode');
        const [ar, ag, ab] = getAccentRgb(isDark);
        const parentW = plotCanvas.parentElement ? plotCanvas.parentElement.clientWidth : 380;
        const w = Math.max(220, Math.round(parentW || 380));
        const h = 240;
        const c = fitCanvas(plotCanvas, w, h);

        const bg = isDark ? '#101015' : '#f7f7fa';
        const ink = isDark ? '#e6e6ec' : '#18181e';
        const muted = isDark ? '#9898a6' : '#5e5e6a';
        const grid = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
        const accent = `rgb(${ar},${ag},${ab})`;

        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);

        // Top half: Energy E(t) trace
        const eTop = 20, eH = 92, padL = 10, padR = 10;
        const plotW = w - padL - padR;

        c.font = '10.5px "Courier New", monospace';
        c.fillStyle = muted;
        c.textAlign = 'left';
        c.fillText('ENERGY E(s) = −½ Σ Wᵢⱼ sᵢ sⱼ', padL, 13);

        const hist = net.energyHistory;
        const curE = hist.length ? hist[hist.length - 1] : 0;
        c.fillStyle = ink;
        c.textAlign = 'right';
        c.fillText(`E = ${curE.toFixed(1)}`, w - padR, 13);

        c.strokeStyle = grid;
        c.strokeRect(padL, eTop, plotW, eH);

        if (hist.length >= 1) {
            let eMin = hist[0], eMax = hist[0];
            for (let i = 1; i < hist.length; i++) {
                if (hist[i] < eMin) eMin = hist[i];
                if (hist[i] > eMax) eMax = hist[i];
            }
            const span = Math.max(8, eMax - eMin);
            const lo = eMin - span * 0.12;
            const hi = eMax + span * 0.12;

            c.strokeStyle = accent;
            c.lineWidth = 1.8;
            c.beginPath();
            for (let i = 0; i < hist.length; i++) {
                const x = padL + (hist.length === 1 ? plotW : (i / (hist.length - 1)) * plotW);
                const y = eTop + eH - ((hist[i] - lo) / (hi - lo)) * eH;
                if (i === 0) c.moveTo(x, y);
                else c.lineTo(x, y);
            }
            c.stroke();

            const lastY = eTop + eH - ((curE - lo) / (hi - lo)) * eH;
            c.fillStyle = ink;
            c.fillRect(padL + plotW - 3, lastY - 3, 5, 5);
        }

        // Bottom half: Overlap m_μ with each stored memory
        const oTop = eTop + eH + 22;
        c.fillStyle = muted;
        c.textAlign = 'left';
        c.fillText('MEMORY OVERLAP m_μ (−1 mirror ↔ +1 match)', padL, oTop - 6);

        const ovs = net.overlaps();
        const count = Math.max(1, ovs.length);
        const availH = h - oTop - 8;
        const rowH = Math.min(20, availH / count);
        const labelW = 54;
        const barX = padL + labelW;
        const barW = Math.max(60, w - barX - 42);
        const zeroX = barX + barW / 2;

        // Zero center axis
        c.strokeStyle = grid;
        c.beginPath();
        c.moveTo(zeroX, oTop);
        c.lineTo(zeroX, oTop + rowH * ovs.length);
        c.stroke();

        ovs.forEach((ov, i) => {
            const y = oTop + i * rowH;
            const bh = Math.max(7, rowH - 5);
            c.fillStyle = muted;
            c.textAlign = 'left';
            c.fillText(net.patterns[i].name.slice(0, 7), padL, y + bh + 1);

            c.fillStyle = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
            c.fillRect(barX, y + 1, barW, bh);

            const mag = Math.abs(ov);
            const bw = (barW / 2) * mag;
            c.fillStyle = mag > 0.85 ? accent : (ov >= 0 ? (isDark ? '#8c8c9c' : '#646472') : '#d95926');
            if (ov >= 0) c.fillRect(zeroX, y + 1, bw, bh);
            else c.fillRect(zeroX - bw, y + 1, bw, bh);

            c.fillStyle = mag > 0.85 ? ink : muted;
            c.textAlign = 'right';
            c.fillText(`${ov >= 0 ? '+' : '−'}${Math.abs(ov).toFixed(2)}`, w - padR, y + bh + 1);
        });
    }

    function updateReadout() {
        const ovs = net.overlaps();
        let bestIdx = -1, bestAbs = 0;
        ovs.forEach((v, i) => {
            if (Math.abs(v) > bestAbs) { bestAbs = Math.abs(v); bestIdx = i; }
        });
        const bestVal = bestIdx >= 0 ? ovs[bestIdx] : 0;
        const stable = net.temperature <= 0.001 && net.isStable();

        if (statusEl) {
            statusEl.textContent = `P = ${net.patterns.length} · ${stable ? 'fixed point' : (running ? 'descending' : 'perturbed')}`;
        }
        if (captionEl) {
            if (net.patterns.length === 0) {
                captionEl.textContent = 'No stored patterns — draw a shape and click Store.';
            } else if (bestAbs >= 0.96) {
                const kind = bestVal > 0 ? 'exact recall' : 'inverted mirror attractor (−ξ)';
                captionEl.textContent = `Attractor locked: ${net.patterns[bestIdx].name} (${kind}, m = ${bestVal.toFixed(2)}).`;
            } else if (stable) {
                captionEl.textContent = `Spurious / mixed fixed point (closest: ${net.patterns[bestIdx].name}, m = ${bestVal.toFixed(2)}). Try raising Temp T.`;
            } else {
                captionEl.textContent = `Closest stored memory: ${net.patterns[bestIdx].name} (m = ${bestVal.toFixed(2)}). Click Recall to descend.`;
            }
        }
    }

    function render() {
        renderGrid();
        renderPlots();
        updateReadout();
    }

    function paintAt(e) {
        const r = gridCanvas.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const gx = Math.floor(((e.clientX - r.left) / r.width) * HOPFIELD_SIZE);
        const gy = Math.floor(((e.clientY - r.top) / r.height) * HOPFIELD_SIZE);
        if (gx < 0 || gx >= HOPFIELD_SIZE || gy < 0 || gy >= HOPFIELD_SIZE) return;
        const idx = gy * HOPFIELD_SIZE + gx;
        if (net.state[idx] !== paintVal) {
            net.state[idx] = paintVal;
            net.flipFlash[idx] = 0.6;
            net.energyHistory.push(net.energy());
            if (net.energyHistory.length > 160) net.energyHistory.shift();
            render();
        }
    }

    gridCanvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        running = false;
        syncButtons();
        pointerDown = true;
        paintVal = (e.button === 2 || e.shiftKey) ? -1 : 1;
        if (gridCanvas.setPointerCapture && e.pointerId !== undefined) {
            try { gridCanvas.setPointerCapture(e.pointerId); } catch (_) { }
        }
        paintAt(e);
    });
    gridCanvas.addEventListener('pointermove', (e) => {
        if (pointerDown) paintAt(e);
    });
    gridCanvas.addEventListener('pointerup', () => { pointerDown = false; });
    gridCanvas.addEventListener('pointercancel', () => { pointerDown = false; });
    gridCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

    if (recallBtn) {
        recallBtn.addEventListener('click', () => {
            running = !running;
            settledFrames = 0;
            syncButtons();
            if (window.ditherActivity && running) {
                const r = recallBtn.getBoundingClientRect();
                window.ditherActivity.pulse(r.left + r.width / 2, r.top + r.height / 2, 0.55, 0.25, 0.6);
            }
        });
    }
    if (stepBtn) {
        stepBtn.addEventListener('click', () => {
            running = false;
            net.step(24);
            syncButtons();
            render();
        });
    }
    if (corruptBtn) {
        corruptBtn.addEventListener('click', () => {
            running = false;
            net.corrupt(noiseFrac);
            syncButtons();
            render();
        });
    }
    if (maskBtn) {
        maskBtn.addEventListener('click', () => {
            running = false;
            net.maskHalf();
            syncButtons();
            render();
        });
    }
    if (invertBtn) {
        invertBtn.addEventListener('click', () => {
            running = false;
            net.invertState();
            syncButtons();
            render();
        });
    }
    if (storeBtn) {
        storeBtn.addEventListener('click', () => {
            if (net.patterns.length >= 8) {
                if (captionEl) captionEl.textContent = 'Memory bank full (8 patterns max — delete one with × to add another).';
                return;
            }
            net.addPattern(net.state, `Draw ${net.patterns.length + 1}`);
            net.energyHistory = [net.energy()];
            renderMemoryBank();
            render();
        });
    }
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            running = false;
            const blank = new Int8Array(HOPFIELD_N).fill(-1);
            net.loadState(blank);
            syncButtons();
            render();
        });
    }
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            running = false;
            net.temperature = 0;
            if (tempSlider) tempSlider.value = '0';
            net.setPatterns(defaults);
            net.loadState(defaults[0].bits);
            net.corrupt(0.28);
            syncButtons();
            renderMemoryBank();
            render();
        });
    }
    if (noiseSlider) {
        noiseSlider.addEventListener('input', () => {
            noiseFrac = parseFloat(noiseSlider.value);
            syncButtons();
        });
    }
    if (tempSlider) {
        tempSlider.addEventListener('input', () => {
            net.temperature = parseFloat(tempSlider.value);
            syncButtons();
            updateReadout();
        });
    }

    let intersectionObs = null;
    if (typeof IntersectionObserver !== 'undefined') {
        intersectionObs = new IntersectionObserver((entries) => {
            if (entries[0]) isVisible = entries[0].isIntersecting;
        }, { threshold: 0.02 });
        intersectionObs.observe(gridCanvas);
    }

    let darkObs = null;
    if (typeof MutationObserver !== 'undefined') {
        darkObs = new MutationObserver(() => {
            renderMemoryBank();
            render();
        });
        darkObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }

    function onResize() { render(); }
    window.addEventListener('resize', onResize);

    syncButtons();
    renderMemoryBank();
    render();

    function tick() {
        animId = requestAnimationFrame(tick);
        if (!isVisible) return;

        let needsRender = false;
        for (let i = 0; i < net.n; i++) {
            if (net.flipFlash[i] > 0.01) {
                net.flipFlash[i] *= 0.84;
                needsRender = true;
            } else if (net.flipFlash[i] > 0) {
                net.flipFlash[i] = 0;
            }
        }

        if (running) {
            const flips = net.step(20);
            needsRender = true;
            if (net.temperature <= 0.001 && flips === 0 && net.isStable()) {
                settledFrames++;
                if (settledFrames > 6) {
                    running = false;
                    syncButtons();
                }
            } else {
                settledFrames = 0;
            }
        }

        if (needsRender) render();
    }
    animId = requestAnimationFrame(tick);

    const prevCleanup = window.loadTabCleanup;
    window.loadTabCleanup = () => {
        if (animId !== null) { cancelAnimationFrame(animId); animId = null; }
        if (intersectionObs) { intersectionObs.disconnect(); intersectionObs = null; }
        if (darkObs) { darkObs.disconnect(); darkObs = null; }
        window.removeEventListener('resize', onResize);
        if (typeof prevCleanup === 'function') prevCleanup();
    };
}
