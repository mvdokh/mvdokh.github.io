// ============================================================
// Interactive Turing Morphogenesis Widget (Gray-Scott PDE)
// ∂u/∂t = Du·∇²u − u·v² + f·(1 − u)
// ∂v/∂t = Dv·∇²v + u·v² − (f + k)·v
// Alan Turing, "The Chemical Basis of Morphogenesis" (1952)
// ============================================================

export const TURING_PRESETS = {
    coral: {
        label: 'Coral',
        f: 0.0545,
        k: 0.0620,
        seed: 'clusters',
        warmup: 460,
        desc: 'Branching coral-like ridges expanding into open space'
    },
    labyrinth: {
        label: 'Labyrinth',
        f: 0.0290,
        k: 0.0570,
        seed: 'clusters',
        warmup: 420,
        desc: 'Zebra stripes & fingerprint Turing labyrinths'
    },
    mitosis: {
        label: 'Mitosis',
        f: 0.0367,
        k: 0.0649,
        seed: 'dots',
        warmup: 460,
        desc: 'Self-replicating spots dividing like biological cells'
    },
    spots: {
        label: 'Leopard',
        f: 0.0300,
        k: 0.0620,
        seed: 'scattered',
        warmup: 440,
        desc: 'Stable hexagonal activator spots across the tissue'
    },
    worms: {
        label: 'Worms',
        f: 0.0780,
        k: 0.0610,
        seed: 'lines',
        warmup: 440,
        desc: 'Elongating worm-like filaments & meandering loops'
    },
    waves: {
        label: 'Waves',
        f: 0.0180,
        k: 0.0510,
        seed: 'center',
        warmup: 320,
        desc: 'Oscillating traveling chemical waves & spiral pulses'
    }
};

// Standard Karl Sims / Pearson Gray-Scott diffusion coefficients (9-point stencil)
const DU = 1.0;
const DV = 0.5;
const DT = 1.0;

// 4x4 Bayer matrix for optional Bayer-dithered rendering mode
const BAYER4 = [
    [0 / 16, 8 / 16, 2 / 16, 10 / 16],
    [12 / 16, 4 / 16, 14 / 16, 6 / 16],
    [3 / 16, 11 / 16, 1 / 16, 9 / 16],
    [15 / 16, 7 / 16, 13 / 16, 5 / 16]
];

export class TuringSimulation {
    constructor(cols = 360, rows = 234) {
        this.cols = cols;
        this.rows = rows;
        const n = cols * rows;
        this.u = new Float32Array(n);
        this.v = new Float32Array(n);
        this.uNext = new Float32Array(n);
        this.vNext = new Float32Array(n);
        this.f = TURING_PRESETS.coral.f;
        this.k = TURING_PRESETS.coral.k;
        this.steps = 0;
        this.clear();
    }

    clear() {
        this.u.fill(1.0);
        this.v.fill(0.0);
        this.steps = 0;
    }

    stamp(cx, cy, radius = 4, erase = false) {
        const cols = this.cols;
        const rows = this.rows;
        const r = Math.max(1, Math.round(radius));
        const r2 = r * r;
        const u = this.u;
        const v = this.v;
        for (let dy = -r; dy <= r; dy++) {
            const y = ((cy + dy) % rows + rows) % rows;
            const rowOff = y * cols;
            for (let dx = -r; dx <= r; dx++) {
                if (dx * dx + dy * dy > r2) continue;
                const x = ((cx + dx) % cols + cols) % cols;
                const idx = rowOff + x;
                if (erase) {
                    u[idx] = 1.0;
                    v[idx] = 0.0;
                } else {
                    u[idx] = 0.30 + (Math.random() - 0.5) * 0.06;
                    v[idx] = 0.50 + (Math.random() - 0.5) * 0.06;
                }
            }
        }
    }

    seedPattern(kind = 'clusters') {
        this.clear();
        const cols = this.cols;
        const rows = this.rows;
        const cx = (cols / 2) | 0;
        const cy = (rows / 2) | 0;

        if (kind === 'center') {
            this.stamp(cx, cy, 8, false);
            const pts = [
                [-0.28, -0.22], [0.28, 0.22], [-0.26, 0.24], [0.26, -0.24],
                [-0.36, 0.02], [0.36, -0.02]
            ];
            for (const [fx, fy] of pts) {
                this.stamp(Math.round(cx + cols * fx), Math.round(cy + rows * fy), 5, false);
            }
        } else if (kind === 'dots') {
            // Stratified full-tissue grid of dividing seed cells
            const gx = 7, gy = 5;
            for (let j = 0; j < gy; j++) {
                for (let i = 0; i < gx; i++) {
                    const sx = Math.round(((i + 0.5 + (Math.random() - 0.5) * 0.45) / gx) * cols);
                    const sy = Math.round(((j + 0.5 + (Math.random() - 0.5) * 0.45) / gy) * rows);
                    this.stamp(sx, sy, 4, false);
                }
            }
        } else if (kind === 'scattered') {
            for (let i = 0; i < 60; i++) {
                const sx = 10 + Math.floor(Math.random() * (cols - 20));
                const sy = 10 + Math.floor(Math.random() * (rows - 20));
                this.stamp(sx, sy, 4 + (i % 2), false);
            }
        } else if (kind === 'lines') {
            for (let i = 0; i < 36; i++) {
                const sx = 14 + Math.floor(Math.random() * (cols - 28));
                const sy = 12 + Math.floor(Math.random() * (rows - 24));
                const angle = Math.random() * Math.PI;
                const len = 14 + Math.floor(Math.random() * 18);
                for (let s = 0; s < len; s += 2) {
                    this.stamp(Math.round(sx + Math.cos(angle) * s), Math.round(sy + Math.sin(angle) * s), 3, false);
                }
            }
        } else {
            // 'clusters' — organic seed patches distributed across the full tissue area
            const gx = 6, gy = 4;
            for (let j = 0; j < gy; j++) {
                for (let i = 0; i < gx; i++) {
                    const sx = Math.round(((i + 0.5 + (Math.random() - 0.5) * 0.55) / gx) * cols);
                    const sy = Math.round(((j + 0.5 + (Math.random() - 0.5) * 0.55) / gy) * rows);
                    this.stamp(sx, sy, 4 + Math.floor(Math.random() * 4), false);
                }
            }
            this.stamp(cx, cy, 7, false);
        }
    }

    step(count = 1) {
        const cols = this.cols;
        const rows = this.rows;
        const lastX = cols - 1;
        const lastY = rows - 1;
        const f = this.f;
        const fk = f + this.k;

        for (let iter = 0; iter < count; iter++) {
            const u = this.u;
            const v = this.v;
            const uNext = this.uNext;
            const vNext = this.vNext;

            // Fast branchless interior loop (9-point isotropic Laplacian)
            for (let y = 1; y < lastY; y++) {
                const yUp = (y - 1) * cols;
                const yMid = y * cols;
                const yDn = (y + 1) * cols;

                for (let x = 1; x < lastX; x++) {
                    const idx = yMid + x;
                    const uc = u[idx];
                    const vc = v[idx];

                    const lapU =
                        0.2 * (u[idx - 1] + u[idx + 1] + u[yUp + x] + u[yDn + x]) +
                        0.05 * (u[yUp + x - 1] + u[yUp + x + 1] + u[yDn + x - 1] + u[yDn + x + 1]) -
                        uc;
                    const lapV =
                        0.2 * (v[idx - 1] + v[idx + 1] + v[yUp + x] + v[yDn + x]) +
                        0.05 * (v[yUp + x - 1] + v[yUp + x + 1] + v[yDn + x - 1] + v[yDn + x + 1]) -
                        vc;

                    const uvv = uc * vc * vc;
                    let nu = uc + (DU * lapU - uvv + f * (1.0 - uc)) * DT;
                    let nv = vc + (DV * lapV + uvv - fk * vc) * DT;
                    uNext[idx] = nu < 0 ? 0 : (nu > 1 ? 1 : nu);
                    vNext[idx] = nv < 0 ? 0 : (nv > 1 ? 1 : nv);
                }
            }

            // Periodic boundary rows (y = 0 and y = lastY) and columns (x = 0 and x = lastX)
            const edgeStep = (x, y) => {
                const yUp = (y === 0 ? lastY : y - 1) * cols;
                const yMid = y * cols;
                const yDn = (y === lastY ? 0 : y + 1) * cols;
                const xL = x === 0 ? lastX : x - 1;
                const xR = x === lastX ? 0 : x + 1;
                const idx = yMid + x;
                const uc = u[idx];
                const vc = v[idx];
                const lapU =
                    0.2 * (u[yMid + xL] + u[yMid + xR] + u[yUp + x] + u[yDn + x]) +
                    0.05 * (u[yUp + xL] + u[yUp + xR] + u[yDn + xL] + u[yDn + xR]) -
                    uc;
                const lapV =
                    0.2 * (v[yMid + xL] + v[yMid + xR] + v[yUp + x] + v[yDn + x]) +
                    0.05 * (v[yUp + xL] + v[yUp + xR] + v[yDn + xL] + v[yDn + xR]) -
                    vc;
                const uvv = uc * vc * vc;
                const nu = uc + (DU * lapU - uvv + f * (1.0 - uc)) * DT;
                const nv = vc + (DV * lapV + uvv - fk * vc) * DT;
                uNext[idx] = nu < 0 ? 0 : (nu > 1 ? 1 : nu);
                vNext[idx] = nv < 0 ? 0 : (nv > 1 ? 1 : nv);
            };
            for (let x = 0; x < cols; x++) {
                edgeStep(x, 0);
                edgeStep(x, lastY);
            }
            for (let y = 1; y < lastY; y++) {
                edgeStep(0, y);
                edgeStep(lastX, y);
            }

            // Swap double buffers
            this.u = uNext;
            this.v = vNext;
            this.uNext = u;
            this.vNext = v;
            this.steps++;
        }
    }
}

function samplePaletteStop(stops, t) {
    const clamped = t <= 0 ? 0 : (t >= 1 ? 1 : t);
    const scaled = clamped * (stops.length - 1);
    const i0 = Math.min(stops.length - 2, scaled | 0);
    const frac = scaled - i0;
    const c0 = stops[i0];
    const c1 = stops[i0 + 1];
    return [
        Math.round(c0[0] + (c1[0] - c0[0]) * frac),
        Math.round(c0[1] + (c1[1] - c0[1]) * frac),
        Math.round(c0[2] + (c1[2] - c0[2]) * frac)
    ];
}

function buildColorLUT(mode, isDark) {
    const lut = new Uint8ClampedArray(256 * 3);

    let stops;
    if (mode === 'mono') {
        stops = isDark
            ? [[16, 16, 20], [54, 54, 62], [128, 128, 138], [210, 210, 216], [248, 248, 250]]
            : [[250, 250, 252], [204, 204, 210], [126, 126, 134], [52, 52, 58], [16, 16, 20]];
    } else {
        const theme = window.ditherTheme;
        if (theme) {
            const raw = isDark ? theme.dark : theme.light;
            if (isDark) {
                stops = [[14, 14, 18], raw[0], raw[1], raw[2], raw[3], raw[4]];
            } else {
                stops = [[252, 252, 254], raw[0], raw[1], raw[2], raw[3], raw[4]];
            }
        } else {
            stops = isDark
                ? [[14, 14, 18], [24, 64, 58], [20, 156, 138], [148, 232, 186], [250, 252, 252]]
                : [[252, 252, 254], [208, 242, 232], [24, 158, 138], [16, 98, 86], [14, 48, 44]];
        }
    }

    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        const [r, g, b] = samplePaletteStop(stops, t);
        lut[i * 3] = r;
        lut[i * 3 + 1] = g;
        lut[i * 3 + 2] = b;
    }
    return lut;
}

export function initializeTuringWidget() {
    const canvas = document.getElementById('turingCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const COLS = 360;
    const ROWS = 234;
    const sim = new TuringSimulation(COLS, ROWS);

    // Offscreen native-grid buffer blitted cleanly to the display canvas
    const offscreen = document.createElement('canvas');
    offscreen.width = COLS;
    offscreen.height = ROWS;
    const offCtx = offscreen.getContext('2d');
    const imgData = offCtx.createImageData(COLS, ROWS);

    let currentPreset = 'coral';
    let renderMode = 'theme'; // 'theme' | 'mono' | 'bayer'
    let paused = false;
    let isVisible = true;
    let brushRadius = 7;
    let stepsPerFrame = 8;
    let animId = null;

    let cachedDark = null;
    let cachedMode = null;
    let lut = null;

    let pointerDown = false;
    let pointerErase = false;
    let hoverGrid = null;
    let lastGrid = null;

    const presetButtons = Array.from(document.querySelectorAll('.turing-preset-btn'));
    const fSlider = document.getElementById('turingFSlider');
    const kSlider = document.getElementById('turingKSlider');
    const fValEl = document.getElementById('turingFVal');
    const kValEl = document.getElementById('turingKVal');
    const brushSlider = document.getElementById('turingBrushSlider');
    const brushValEl = document.getElementById('turingBrushVal');
    const pauseBtn = document.getElementById('turingPauseBtn');
    const seedBtn = document.getElementById('turingSeedBtn');
    const clearBtn = document.getElementById('turingClearBtn');
    const styleBtn = document.getElementById('turingStyleBtn');
    const captionEl = document.getElementById('turingCaption');
    const stepEl = document.getElementById('turingStepCount');

    function updateReadouts() {
        if (fSlider) fSlider.value = sim.f.toFixed(4);
        if (kSlider) kSlider.value = sim.k.toFixed(4);
        if (fValEl) fValEl.textContent = sim.f.toFixed(4);
        if (kValEl) kValEl.textContent = sim.k.toFixed(4);
        if (brushValEl) brushValEl.textContent = `${brushRadius}px`;
    }

    function setCaption(presetKey, customText) {
        if (!captionEl) return;
        captionEl.textContent = '';
        if (presetKey && TURING_PRESETS[presetKey]) {
            const p = TURING_PRESETS[presetKey];
            const strong = document.createElement('strong');
            strong.textContent = p.label;
            captionEl.appendChild(strong);
            captionEl.appendChild(document.createTextNode(` — ${p.desc}`));
        } else {
            const strong = document.createElement('strong');
            strong.textContent = 'Custom';
            captionEl.appendChild(strong);
            captionEl.appendChild(document.createTextNode(` — ${customText || `f = ${sim.f.toFixed(4)}, k = ${sim.k.toFixed(4)}`}`));
        }
    }

    function updatePresetHighlight() {
        for (const btn of presetButtons) {
            btn.classList.toggle('active', btn.dataset.preset === currentPreset);
        }
    }

    function loadPreset(key) {
        const p = TURING_PRESETS[key];
        if (!p) return;
        currentPreset = key;
        sim.f = p.f;
        sim.k = p.k;
        sim.seedPattern(p.seed);
        sim.step(p.warmup);
        updateReadouts();
        updatePresetHighlight();
        setCaption(key);
        render();
    }

    function ensureLUT() {
        const isDark = document.body.classList.contains('dark-mode');
        if (isDark !== cachedDark || renderMode !== cachedMode || !lut) {
            cachedDark = isDark;
            cachedMode = renderMode;
            lut = buildColorLUT(renderMode === 'mono' ? 'mono' : 'theme', isDark);
        }
        return { isDark, lut };
    }

    function fitDisplayCanvas() {
        const parentW = canvas.parentElement ? canvas.parentElement.clientWidth : 0;
        const rectW = parentW || canvas.getBoundingClientRect().width;
        const cssW = Math.max(240, Math.round(rectW || 620));
        const cssH = Math.max(180, Math.round(cssW * (ROWS / COLS)));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
        }
        canvas.style.height = cssH + 'px';
        return { cssW, cssH, dpr };
    }

    function render() {
        const { isDark, lut: colorLUT } = ensureLUT();
        const data = imgData.data;
        const v = sim.v;
        const isBayer = renderMode === 'bayer';

        // Map morphogen concentration V -> visual intensity with subtle edge relief
        for (let y = 0; y < ROWS; y++) {
            const rowOff = y * COLS;
            const yDn = (y === ROWS - 1 ? 0 : y + 1) * COLS;
            const bayerRow = BAYER4[y & 3];

            for (let x = 0; x < COLS; x++) {
                const idx = rowOff + x;
                const val = v[idx];
                // Normalize typical V range [0, ~0.46] into [0, 1] with crisp S-curve contrast
                let t = val * 2.55;
                if (t > 1.0) t = 1.0;

                // Subtle directional slope relief along activator ridge edges
                const xR = x === COLS - 1 ? 0 : x + 1;
                const slope = (v[rowOff + xR] - val) + (v[yDn + x] - val);
                t = Math.max(0, Math.min(1, t + slope * 0.65));

                let lutIdx;
                if (isBayer) {
                    const thr = bayerRow[x & 3];
                    const level = Math.min(4, Math.max(0, Math.floor(t * 4 + (thr - 0.5) * 0.95)));
                    lutIdx = Math.round((level / 4) * 255);
                } else {
                    lutIdx = (t * 255) | 0;
                }

                const p = idx * 4;
                const c = lutIdx * 3;
                data[p] = colorLUT[c];
                data[p + 1] = colorLUT[c + 1];
                data[p + 2] = colorLUT[c + 2];
                data[p + 3] = 255;
            }
        }

        offCtx.putImageData(imgData, 0, 0);

        const { cssW, cssH, dpr } = fitDisplayCanvas();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = !isBayer;
        ctx.drawImage(offscreen, 0, 0, cssW, cssH);

        // Draw crisp square-cornered brush reticle when hovering
        if (hoverGrid) {
            const sx = (hoverGrid.x / COLS) * cssW;
            const sy = (hoverGrid.y / ROWS) * cssH;
            const sr = Math.max(5, (brushRadius / COLS) * cssW);
            ctx.save();
            ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.72)' : 'rgba(0, 0, 0, 0.68)';
            ctx.lineWidth = 1;
            ctx.setLineDash(pointerErase ? [3, 3] : []);
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        if (stepEl) {
            stepEl.textContent = `t = ${sim.steps}`;
        }
    }

    function clientToGrid(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const nx = (clientX - rect.left) / rect.width;
        const ny = (clientY - rect.top) / rect.height;
        if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
        return {
            x: Math.min(COLS - 1, Math.max(0, Math.floor(nx * COLS))),
            y: Math.min(ROWS - 1, Math.max(0, Math.floor(ny * ROWS)))
        };
    }

    function paintLine(a, b, erase) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const stepSize = Math.max(1, brushRadius * 0.45);
        for (let d = 0; d <= dist; d += stepSize) {
            const t = d / dist;
            sim.stamp(Math.round(a.x + dx * t), Math.round(a.y + dy * t), brushRadius, erase);
        }
    }

    function onPointerDown(e) {
        e.preventDefault();
        const pt = clientToGrid(e.clientX, e.clientY);
        if (!pt) return;
        pointerDown = true;
        pointerErase = e.button === 2 || e.shiftKey;
        hoverGrid = pt;
        lastGrid = pt;
        sim.stamp(pt.x, pt.y, brushRadius, pointerErase);
        if (canvas.setPointerCapture && e.pointerId !== undefined) {
            try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
        }
        if (window.ditherActivity) {
            window.ditherActivity.pulse(e.clientX, e.clientY, 0.55, 0.25, 0.55);
        }
        render();
    }

    function onPointerMove(e) {
        const pt = clientToGrid(e.clientX, e.clientY);
        hoverGrid = pt;
        if (!pointerDown || !pt) return;
        if (lastGrid) {
            paintLine(lastGrid, pt, pointerErase);
        } else {
            sim.stamp(pt.x, pt.y, brushRadius, pointerErase);
        }
        lastGrid = pt;
        if (paused) render();
    }

    function onPointerUp() {
        pointerDown = false;
        lastGrid = null;
    }

    function onPointerLeave() {
        hoverGrid = null;
        if (!pointerDown) lastGrid = null;
        if (paused) render();
    }

    function onContextMenu(e) {
        e.preventDefault();
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('contextmenu', onContextMenu);

    // Preset buttons
    for (const btn of presetButtons) {
        btn.addEventListener('click', () => {
            loadPreset(btn.dataset.preset);
            if (window.ditherActivity) {
                const r = btn.getBoundingClientRect();
                window.ditherActivity.pulse(r.left + r.width / 2, r.top + r.height / 2, 0.65, 0.3, 0.7);
            }
        });
    }

    // Sliders
    if (fSlider) {
        fSlider.addEventListener('input', () => {
            sim.f = parseFloat(fSlider.value);
            currentPreset = '';
            updateReadouts();
            updatePresetHighlight();
            setCaption(null);
        });
    }
    if (kSlider) {
        kSlider.addEventListener('input', () => {
            sim.k = parseFloat(kSlider.value);
            currentPreset = '';
            updateReadouts();
            updatePresetHighlight();
            setCaption(null);
        });
    }
    if (brushSlider) {
        brushSlider.addEventListener('input', () => {
            brushRadius = parseInt(brushSlider.value, 10) || 5;
            updateReadouts();
        });
    }

    // Action buttons
    if (pauseBtn) {
        pauseBtn.addEventListener('click', () => {
            paused = !paused;
            pauseBtn.textContent = paused ? 'Play' : 'Pause';
            pauseBtn.classList.toggle('active', paused);
        });
    }
    if (seedBtn) {
        seedBtn.addEventListener('click', () => {
            const seedKind = (currentPreset && TURING_PRESETS[currentPreset]) ? TURING_PRESETS[currentPreset].seed : 'clusters';
            sim.seedPattern(seedKind);
            sim.step(220);
            render();
        });
    }
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            sim.clear();
            render();
        });
    }
    if (styleBtn) {
        const modes = ['theme', 'bayer', 'mono'];
        const labels = { theme: 'Theme', bayer: 'Dither', mono: 'Mono' };
        styleBtn.addEventListener('click', () => {
            const next = modes[(modes.indexOf(renderMode) + 1) % modes.length];
            renderMode = next;
            styleBtn.textContent = `View: ${labels[next]}`;
            render();
        });
    }

    // Pause automatically when scrolled off-screen to save CPU
    let intersectionObs = null;
    if (typeof IntersectionObserver !== 'undefined') {
        intersectionObs = new IntersectionObserver((entries) => {
            if (entries[0]) isVisible = entries[0].isIntersecting;
        }, { threshold: 0.02 });
        intersectionObs.observe(canvas);
    }

    // React to window resize
    function onResize() {
        render();
    }
    window.addEventListener('resize', onResize);

    // Boot default preset ("Coral") pre-warmed so pattern is alive immediately
    loadPreset('coral');

    function tick() {
        animId = requestAnimationFrame(tick);
        if (!paused && isVisible) {
            sim.step(stepsPerFrame);
            render();
        }
    }
    animId = requestAnimationFrame(tick);

    // Register cleanup when switching tabs
    const prevCleanup = window.loadTabCleanup;
    window.loadTabCleanup = () => {
        if (animId !== null) {
            cancelAnimationFrame(animId);
            animId = null;
        }
        if (intersectionObs) {
            intersectionObs.disconnect();
            intersectionObs = null;
        }
        window.removeEventListener('resize', onResize);
        if (typeof prevCleanup === 'function') prevCleanup();
    };
}
