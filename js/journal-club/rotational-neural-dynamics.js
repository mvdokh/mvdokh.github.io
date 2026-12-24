// Interactive figures for the Lindén et al. (2022) journal club page.
// The network is the paper's BSG model: 200 rate neurons, balanced random weights.

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';
const INK = '#e6e6ea', MUTED = '#a0a0aa', GRID = '#3a3a44', DIM = '#686874';
const EXC = '#d95926', INH = '#3987e5';
const TAU = Math.PI * 2;

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
    });
}

async function renderMath(root) {
    if (!document.getElementById('katex-css')) {
        const link = document.createElement('link');
        link.id = 'katex-css';
        link.rel = 'stylesheet';
        link.href = KATEX + 'katex.min.css';
        document.head.appendChild(link);
    }
    if (!window.katex) await loadScript(KATEX + 'katex.min.js');
    if (!window.renderMathInElement) await loadScript(KATEX + 'contrib/auto-render.min.js');
    window.renderMathInElement(root, {
        delimiters: [
            { left: '\\[', right: '\\]', display: true },
            { left: '\\(', right: '\\)', display: false }
        ],
        throwOnError: false
    });
}

// Size the backing store to the element and return a context in CSS pixels
function begin(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
    }
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.font = '11px "Courier New", monospace';
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.lineWidth = 1;
    return { c, w, h };
}

function line(c, x0, y0, x1, y1, color, width = 1, dash = []) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
    c.setLineDash([]);
}

function dot(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
}

function text(c, s, x, y, color = MUTED, align = 'left') {
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(s, x, y);
}

function shade(v) {
    const k = Math.max(0, Math.min(1, v));
    return 20 + k * 225;
}

function press(buttons, active) {
    buttons.forEach(b => {
        b.classList.toggle('active', b === active);
        b.setAttribute('aria-pressed', b === active ? 'true' : 'false');
    });
}

function canvases(root) {
    const out = {};
    root.querySelectorAll('canvas[data-c]').forEach(el => { out[el.dataset.c] = el; });
    return out;
}

function sliders(root) {
    const out = {};
    root.querySelectorAll('input[data-s]').forEach(el => { out[el.dataset.s] = el; });
    return out;
}

const signed = (v, d) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d);

/* ---------- 1. Alternation and rotation ---------- */
function phaseWidget(root) {
    const cv = canvases(root), N = 48, SPAN = 4, F = 0.6;
    const jitter = [], shuffle = [];
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) { jitter.push(rnd() - 0.5); shuffle.push(i); }
    for (let i = N - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [shuffle[i], shuffle[j]] = [shuffle[j], shuffle[i]];
    }
    let pattern = 'rotation', sorted = false, t = 0;
    const phase = i => pattern === 'rotation'
        ? TAU * i / N
        : (i < N / 2 ? 0 : Math.PI) + jitter[i] * 0.35;
    const rate = (i, time) => 0.5 + 0.5 * Math.cos(TAU * F * time - phase(i));

    function state(time) {
        let x = 0, y = 0;
        for (let i = 0; i < N; i++) {
            const r = rate(i, time) - 0.5, p = phase(i);
            x += r * Math.cos(p);
            y += r * Math.sin(p);
        }
        return [x * 4 / N, y * 4 / N];
    }

    function draw() {
        let { c, w, h } = begin(cv.raster);
        const cols = Math.max(1, Math.floor(w / 3)), rh = h / N;
        for (let row = 0; row < N; row++) {
            const i = sorted ? row : shuffle[row];
            for (let k = 0; k < cols; k++) {
                const s = shade(rate(i, t - SPAN + SPAN * (k + 1) / cols));
                c.fillStyle = `rgb(${s},${s},${s})`;
                c.fillRect(k * w / cols, row * rh, w / cols + 0.6, rh + 0.6);
            }
        }
        ({ c, w, h } = begin(cv.pc));
        const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.21;
        line(c, 14, cy, w - 14, cy, GRID);
        line(c, cx, 14, cx, h - 14, GRID);
        text(c, 'dim 1', w - 8, cy - 6, MUTED, 'right');
        text(c, 'dim 2', cx + 6, 16);
        c.strokeStyle = DIM;
        c.lineWidth = 2;
        c.beginPath();
        for (let k = 0; k <= 90; k++) {
            const [x, y] = state(t - k / 90 / F);
            c[k ? 'lineTo' : 'moveTo'](cx + x * R, cy - y * R);
        }
        c.stroke();
        const [x, y] = state(t);
        dot(c, cx + x * R, cy - y * R, 5, INK);
    }

    const pats = [...root.querySelectorAll('[data-pattern]')];
    pats.forEach(b => b.addEventListener('click', () => { pattern = b.dataset.pattern; press(pats, b); draw(); }));
    const ords = [...root.querySelectorAll('[data-order]')];
    ords.forEach(b => b.addEventListener('click', () => { sorted = b.dataset.order === 'sorted'; press(ords, b); draw(); }));
    return { draw, step(dt) { t += dt; draw(); } };
}

/* ---------- 2. One eigenvalue, one mode ---------- */
function modeWidget(root, net) {
    const cv = canvases(root), sl = sliders(root), read = root.querySelector('[data-read]');
    const SPAN = 2, MAX = 2.5;
    // Trace a strongly participating neuron
    let marked = 0;
    net.modeRe.forEach((_, i) => {
        if (Math.hypot(net.modeRe[i], net.modeIm[i]) > Math.hypot(net.modeRe[marked], net.modeIm[marked])) marked = i;
    });
    const mp = Math.atan2(net.modeIm[marked], net.modeRe[marked]);
    let re, im, tau, t = 0;

    const amp = time => Math.exp((re - 1) * time / (tau / 1000));
    const omega = () => im / (tau / 1000);
    const view = w => ({ x0: 30, x1: w - 10 });
    const RE = [-0.2, 1.5], IM = 1.15;

    function duration() {
        const a = (re - 1) / (tau / 1000);
        let end = SPAN;
        if (a > 0) end = Math.log(MAX) / a;
        if (a < 0) end = Math.log(0.02) / a;
        return Math.min(SPAN, Math.max(end, 0.4)) + 0.25;
    }

    function plane() {
        const { c, w, h } = begin(cv.plane), v = view(w), cy = h / 2;
        const X = r => v.x0 + (r - RE[0]) / (RE[1] - RE[0]) * (v.x1 - v.x0), Y = i => cy - i / IM * (h / 2 - 8);
        c.fillStyle = 'rgba(255,255,255,0.05)';
        c.fillRect(X(1), 0, w - X(1), h);
        line(c, v.x0 - 20, cy, w - 4, cy, GRID);
        line(c, X(0), 6, X(0), h - 6, GRID);
        line(c, X(1), 0, X(1), h, INK, 1, [4, 4]);
        text(c, 'imaginary', X(0) + 5, 14);
        text(c, 'real', w - 6, cy + 14, MUTED, 'right');
        text(c, 'decays', X(1) - 6, h - 8, MUTED, 'right');
        text(c, 'grows', X(1) + 6, h - 8);
        text(c, '1', X(1) + 5, cy + 14);
        if (im > 0) {
            c.strokeStyle = MUTED;
            c.lineWidth = 2;
            c.beginPath();
            c.arc(X(re), Y(-im), 5, 0, TAU);
            c.stroke();
        }
        dot(c, X(re), Y(im), 7, INK);
    }

    function mode() {
        const { c, w, h } = begin(cv.mode), cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.19;
        line(c, 8, cy, w - 8, cy, GRID);
        line(c, cx, 8, cx, h - 8, GRID);
        text(c, 'activity', w - 6, cy - 6, MUTED, 'right');
        const a = Math.min(amp(t), MAX), th = omega() * t - mp, cs = Math.cos(th) * a * R, sn = Math.sin(th) * a * R;
        for (let i = 0; i < 200; i++) {
            const p = net.modeRe[i], q = net.modeIm[i];
            const x = cx + p * cs - q * sn, y = cy - (p * sn + q * cs);
            if (i < 100) dot(c, x, y, 2.6, EXC);
            else {
                c.strokeStyle = INH;
                c.lineWidth = 1.5;
                c.beginPath();
                c.arc(x, y, 2.4, 0, TAU);
                c.stroke();
            }
            if (i === marked) {
                c.strokeStyle = INK;
                c.lineWidth = 2;
                c.beginPath();
                c.arc(x, y, 6, 0, TAU);
                c.stroke();
                line(c, x, y, x, cy, INK, 1, [2, 3]);
            }
        }
    }

    function trace() {
        const { c, w, h } = begin(cv.trace), cy = h / 2, sy = (h / 2 - 8) / MAX;
        const X = time => 6 + time / SPAN * (w - 12);
        line(c, 6, cy, w - 6, cy, GRID);
        text(c, 'activity', 8, 14);
        text(c, `${SPAN} s`, w - 6, h - 8, MUTED, 'right');
        const val = time => amp(time) * Math.cos(omega() * time);
        const path = (to, color, width) => {
            c.strokeStyle = color;
            c.lineWidth = width;
            c.beginPath();
            for (let x = 0; x <= w; x++) {
                const time = x / w * SPAN;
                if (time > to) break;
                const y = Math.max(-1e4, Math.min(1e4, cy - val(time) * sy));
                c[x ? 'lineTo' : 'moveTo'](X(time), y);
            }
            c.stroke();
        };
        path(SPAN, DIM, 1.5);
        path(t, INK, 2);
        if (t <= SPAN && Math.abs(val(t)) < MAX) dot(c, X(t), cy - val(t) * sy, 4, INK);
    }

    function draw() { plane(); mode(); trace(); }

    function update(restart = true) {
        re = +sl.re.value;
        im = +sl.im.value;
        tau = +sl.tau.value;
        root.querySelector('[data-v="re"]').textContent = re.toFixed(2);
        root.querySelector('[data-v="im"]').textContent = im.toFixed(2);
        root.querySelector('[data-v="tau"]').textContent = tau;
        const f = im / (TAU * tau / 1000);
        const size = Math.abs(re - 1) < 0.005 ? 'stays the same size' : re > 1 ? 'grows' : 'decays';
        read.textContent = im > 0
            ? `The pattern ${size} and rotates at ${f.toFixed(2)} Hz (one cycle every ${(1 / f).toFixed(2)} s).`
            : `The pattern ${size} without rotating.`;
        if (restart) t = 0;
        draw();
    }

    Object.values(sl).forEach(el => el.addEventListener('input', () => update()));
    root.querySelectorAll('[data-ev]').forEach(b => b.addEventListener('click', () => {
        [sl.re.value, sl.im.value] = b.dataset.ev.split(',');
        update();
    }));
    const drag = e => {
        const r = cv.plane.getBoundingClientRect(), v = view(r.width);
        sl.re.value = RE[0] + (e.clientX - r.left - v.x0) / (v.x1 - v.x0) * (RE[1] - RE[0]);
        sl.im.value = Math.abs(r.height / 2 - (e.clientY - r.top)) / (r.height / 2 - 8) * IM;
        update();
    };
    cv.plane.addEventListener('pointerdown', e => { cv.plane.setPointerCapture(e.pointerId); drag(e); });
    cv.plane.addEventListener('pointermove', e => { if (cv.plane.hasPointerCapture(e.pointerId)) drag(e); });

    update();
    t = 0.6;
    return { draw, step(dt) { t += dt / 2; if (t > duration()) t = 0; draw(); } };
}

/* ---------- 3. The full network ---------- */
const VS = 20, VM = 50, SD_MIN = 2;
const fire = (v, g) => v <= VS ? VS + VS * Math.tanh(g * (v - VS) / VS) : VS + VM * Math.tanh(g * (v - VS) / VM);
const slopeAt = (v, g) => g * (1 - Math.tanh(g * (v - VS) / (v <= VS ? VS : VM)) ** 2);

function netWidget(root, net) {
    const cv = canvases(root), sl = sliders(root), read = root.querySelector('[data-read]');
    const N = 200, TV = 50, COLS = 600, MS = 10; // 600 columns of 10 ms
    const pre = Int16Array.from(net.pre.flat());
    const phase = net.modeRe.map((_, i) => Math.atan2(net.modeIm[i], net.modeRe[i]));
    const order = phase.map((_, i) => i).sort((a, b) => phase[a] - phase[b]);
    const near = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q))) < Math.PI / 8;
    const pool = th => ({
        e: phase.map((_, i) => i).filter(i => i < 100 && near(phase[i], th)),
        i: phase.map((_, i) => i).filter(i => i >= 100 && near(phase[i], th + Math.PI))
    });
    const nerves = [pool(Math.PI / 2), pool(-Math.PI / 2)];

    const V = new Float64Array(N), R = new Float64Array(N), Rn = new Float64Array(N), G = new Float64Array(N);
    const hist = new Float32Array(COLS * N), nerve = [new Float32Array(COLS), new Float32Array(COLS)];
    const px = new Float32Array(COLS), py = new Float32Array(COLS);
    const img = document.createElement('canvas');
    img.width = COLS;
    img.height = N;
    const ic = img.getContext('2d'), strip = ic.createImageData(1, N);
    let head = 0, ms = 0, sorted = true, drive, gain, speed, hover = null, points = [], frame = 0, owed = 0;

    let spare = null;
    function gauss() {
        if (spare !== null) { const s = spare; spare = null; return s; }
        const u = Math.sqrt(-2 * Math.log(1 - Math.random())), a = TAU * Math.random();
        spare = u * Math.sin(a);
        return u * Math.cos(a);
    }

    function paint(col) {
        for (let row = 0; row < N; row++) {
            const s = shade(hist[col * N + (sorted ? order[row] : row)] / 50);
            strip.data[row * 4] = strip.data[row * 4 + 1] = strip.data[row * 4 + 2] = s;
            strip.data[row * 4 + 3] = 255;
        }
        ic.putImageData(strip, col, 0);
    }

    function advance(steps) {
        for (let k = 0; k < steps; k++) {
            for (let i = 0; i < N; i++) {
                let sum = 0;
                // The first 10 inputs of each row are excitatory, the last 10 inhibitory
                for (let j = 0; j < 10; j++) sum += R[pre[i * 20 + j]] - R[pre[i * 20 + 10 + j]];
                V[i] += (-V[i] + net.w * sum + drive + 4 * gauss()) / TV;
                Rn[i] = fire(V[i], G[i]);
            }
            R.set(Rn);
            if (++ms % MS) continue;
            hist.set(R, head * N);
            let a = 0, b = 0;
            for (let i = 0; i < N; i++) { a += R[i] * net.pc1[i]; b += R[i] * net.pc2[i]; }
            px[head] = a;
            py[head] = b;
            nerves.forEach((p, n) => {
                const mean = ids => ids.reduce((s, i) => s + R[i], 0) / ids.length;
                nerve[n][head] = gauss() * Math.max(0, mean(p.e) - mean(p.i));
            });
            paint(head);
            head = (head + 1) % COLS;
        }
    }

    function spectrum() {
        const s = slopeAt(drive, gain);
        points = [];
        net.spectra[Math.round((speed + 0.15) / 0.05)].forEach(([a, b]) => {
            points.push([a * s, b * s]);
            if (b) points.push([a * s, -b * s]);
        });
        return points.reduce((m, p) => p[0] > m[0] ? p : m);
    }

    function measure() {
        let sd = 0;
        for (let i = 0; i < N; i++) {
            let m = 0, q = 0;
            for (let k = 0; k < COLS; k++) { const r = hist[k * N + i]; m += r; q += r * r; }
            m /= COLS;
            sd += Math.sqrt(Math.max(0, q / COLS - m * m));
        }
        sd /= N;
        const mx = px.reduce((a, b) => a + b, 0) / COLS, my = py.reduce((a, b) => a + b, 0) / COLS;
        let total = 0, last = null;
        for (let k = 0; k < COLS; k++) {
            const j = (head + k) % COLS, a = Math.atan2(py[j] - my, px[j] - mx);
            if (last !== null) total += Math.atan2(Math.sin(a - last), Math.cos(a - last));
            last = a;
        }
        return { sd, f: Math.abs(total) / TAU / (COLS * MS / 1000) };
    }

    function report() {
        const lead = spectrum(), m = measure(), im = Math.abs(lead[1]);
        const side = lead[0] > 1 ? 'past the stability line' : 'before the stability line';
        read.textContent = `Leading eigenvalue: ${lead[0].toFixed(2)} ± ${im.toFixed(2)}i, ${side}. `
            + `Predicted frequency: ${(im / (TAU * TV / 1000)).toFixed(2)} Hz. `
            + `Last 6 s: ${m.sd > SD_MIN ? `${m.f.toFixed(2)} Hz` : 'no clear rhythm'}, average rate swing (SD) ${m.sd.toFixed(1)} Hz.`;
    }

    function curve() {
        const { c, w, h } = begin(cv.curve);
        const X = v => 30 + v / 40 * (w - 40), Y = r => h - 26 - r / 50 * (h - 40);
        line(c, X(0), Y(0), w - 6, Y(0), GRID);
        line(c, X(0), Y(0), X(0), 8, GRID);
        text(c, 'rate (Hz)', X(0) + 5, 14);
        text(c, 'state V', w - 8, h - 9, MUTED, 'right');
        text(c, '20', X(20), h - 9, MUTED, 'center');
        text(c, '0', X(0), h - 9, MUTED, 'center');
        text(c, '20', X(0) - 5, Y(20) + 4, MUTED, 'right');
        text(c, '40', X(0) - 5, Y(40) + 4, MUTED, 'right');
        c.strokeStyle = MUTED;
        c.lineWidth = 2;
        c.beginPath();
        for (let v = 0; v <= 40; v += 0.5) c[v ? 'lineTo' : 'moveTo'](X(v), Y(fire(v, gain)));
        c.stroke();
        const s = slopeAt(drive, gain), r = fire(drive, gain), d = 7;
        line(c, X(drive - d), Y(r - s * d), X(drive + d), Y(r + s * d), INK, 2);
        dot(c, X(drive), Y(r), 5, INK);
        text(c, `s = ${s.toFixed(2)}`, w - 8, Y(3), INK, 'right');
    }

    const SR = 1.4;
    const sx = (v, w) => w / 2 + v / SR * (w / 2 - 6), syy = (v, w, h) => h / 2 - v / SR * (w / 2 - 6);

    function spec() {
        const { c, w, h } = begin(cv.spec), lead = spectrum();
        line(c, 6, h / 2, w - 6, h / 2, GRID);
        line(c, w / 2, 6, w / 2, h - 6, GRID);
        line(c, sx(1, w), 0, sx(1, w), h, INK, 1, [4, 4]);
        text(c, 'imaginary', w / 2 + 5, 14);
        text(c, 'real', 8, h / 2 - 6);
        points.forEach(p => dot(c, sx(p[0], w), syy(p[1], w, h), 2, p[0] > 1 ? INK : DIM));
        [1, -1].forEach(k => {
            c.strokeStyle = INK;
            c.lineWidth = 2;
            c.beginPath();
            c.arc(sx(lead[0], w), syy(k * lead[1], w, h), 5, 0, TAU);
            c.stroke();
        });
        if (hover) {
            let best = null, bd = 14;
            points.forEach(p => {
                const d = Math.hypot(sx(p[0], w) - hover[0], syy(p[1], w, h) - hover[1]);
                if (d < bd) { bd = d; best = p; }
            });
            if (best) {
                dot(c, sx(best[0], w), syy(best[1], w, h), 4, INK);
                c.fillStyle = '#101014';
                c.fillRect(1, h - 36, w - 2, 35);
                text(c, `${signed(best[0], 2)} ${best[1] < 0 ? '−' : '+'} ${Math.abs(best[1]).toFixed(2)}i`, 8, h - 21, INK);
                text(c, `${best[0] > 1 ? 'grows' : 'decays'}, ${(Math.abs(best[1]) / (TAU * TV / 1000)).toFixed(2)} Hz`, 8, h - 7, INK);
            }
        }
    }

    function pc() {
        const { c, w, h } = begin(cv.pc), cx = w / 2, cy = h / 2, k = Math.min(w, h) / 2 / 340;
        line(c, 8, cy, w - 8, cy, GRID);
        line(c, cx, 8, cx, h - 8, GRID);
        text(c, 'PC1', w - 8, cy - 6, MUTED, 'right');
        text(c, 'PC2', cx + 5, 14);
        const mx = px.reduce((a, b) => a + b, 0) / COLS, my = py.reduce((a, b) => a + b, 0) / COLS;
        const P = j => [cx + (px[j] - mx) * k, cy - (py[j] - my) * k];
        c.strokeStyle = MUTED;
        c.lineWidth = 1.5;
        c.beginPath();
        for (let n = 200; n < COLS; n++) c[n > 200 ? 'lineTo' : 'moveTo'](...P((head + n) % COLS));
        c.stroke();
        dot(c, ...P((head + COLS - 1) % COLS), 5, INK);
    }

    function raster() {
        const { c, w, h } = begin(cv.raster), L = 74, rh = h - 104, pw = w - L - 6, cw = pw / COLS;
        c.imageSmoothingEnabled = false;
        const first = COLS - head;
        const split = Math.round(first * cw); // whole pixels, so the two halves meet without a seam
        c.drawImage(img, head, 0, first, N, L, 6, split, rh);
        if (head) c.drawImage(img, 0, 0, head, N, L + split, 6, pw - split, rh);
        text(c, 'neurons', L - 8, 6 + rh / 2, MUTED, 'right');
        ['flexor', 'extensor'].forEach((name, n) => {
            const y = rh + 28 + n * 36;
            text(c, name, L - 8, y + 4, MUTED, 'right');
            line(c, L, y, w - 6, y, GRID);
            c.strokeStyle = INK;
            c.beginPath();
            for (let k = 0; k < COLS; k++) {
                const v = Math.max(-16, Math.min(16, nerve[n][(head + k) % COLS] * 0.42));
                c.moveTo(L + k * cw, y);
                c.lineTo(L + k * cw, y - v);
            }
            c.stroke();
        });
        text(c, '−6 s', L, h - 5);
        text(c, 'now', w - 6, h - 5, MUTED, 'right');
    }

    function draw() { curve(); spec(); pc(); raster(); }

    function update() {
        drive = +sl.drive.value;
        gain = +sl.gain.value;
        speed = +sl.speed.value;
        G.fill(gain);
        net.brake.forEach(i => { G[i] = gain * (1 - speed / 1.2); });
        net.speed.forEach(i => { G[i] = gain * (1 + speed / 1.2); });
        root.querySelector('[data-v="drive"]').textContent = drive.toFixed(1);
        root.querySelector('[data-v="gain"]').textContent = gain.toFixed(2);
        root.querySelector('[data-v="speed"]').textContent = Math.abs(speed) < 0.01 ? '0' : (speed > 0 ? '+' : '−') + Math.abs(speed).toFixed(2);
        report();
        draw();
    }

    Object.values(sl).forEach(el => el.addEventListener('input', update));
    const ords = [...root.querySelectorAll('[data-order]')];
    ords.forEach(b => b.addEventListener('click', () => {
        sorted = b.dataset.order === 'sorted';
        press(ords, b);
        for (let k = 0; k < COLS; k++) paint(k);
        draw();
    }));
    root.querySelector('[data-reset]').addEventListener('click', () => {
        sl.drive.value = 20;
        sl.gain.value = 1.2;
        sl.speed.value = 0;
        update();
    });
    const track = e => {
        const r = cv.spec.getBoundingClientRect();
        hover = [e.clientX - r.left, e.clientY - r.top];
        spec();
    };
    cv.spec.addEventListener('pointermove', track);
    cv.spec.addEventListener('pointerdown', track);
    cv.spec.addEventListener('pointerleave', () => { hover = null; spec(); });

    update();
    advance(9000); // settle, so the first view already shows the rhythm
    report();
    return {
        draw,
        step(dt) {
            owed += dt * 1000;
            const n = Math.floor(owed);
            owed -= n;
            advance(n);
            draw();
            if (++frame % 30 === 0) report();
        }
    };
}

/* ---------- Page setup ---------- */
export async function init() {
    const page = document.getElementById('jcRotational');
    if (!page) return;
    renderMath(page).catch(e => console.error('KaTeX failed to load:', e));

    let raf = null, closed = false, last = 0;
    const widgets = [];
    const observer = new IntersectionObserver(entries => entries.forEach(e => {
        const w = widgets.find(x => x.root === e.target);
        if (w) w.visible = e.isIntersecting;
    }));
    const redraw = () => widgets.forEach(w => w.api.draw());
    window.addEventListener('resize', redraw);

    const previous = window.loadTabCleanup;
    window.loadTabCleanup = () => {
        closed = true;
        cancelAnimationFrame(raf);
        observer.disconnect();
        window.removeEventListener('resize', redraw);
        if (typeof previous === 'function') previous();
    };

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function add(id, make) {
        const root = document.getElementById(id), api = make(root);
        const w = { root, api, visible: false, paused: still };
        const btn = root.querySelector('[data-pause]');
        btn.textContent = still ? 'Play' : 'Pause';
        btn.addEventListener('click', () => {
            w.paused = !w.paused;
            btn.textContent = w.paused ? 'Play' : 'Pause';
        });
        widgets.push(w);
        observer.observe(root);
        api.draw();
    }

    function tick(now) {
        if (closed) return;
        const dt = Math.min(0.04, (now - last) / 1000);
        last = now;
        widgets.forEach(w => { if (w.visible && !w.paused) w.api.step(dt); });
        raf = requestAnimationFrame(tick);
    }

    add('jcPhase', phaseWidget);
    raf = requestAnimationFrame(now => { last = now; tick(now); });

    try {
        const res = await fetch('files/journal-club/rotational-network.json');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const net = await res.json();
        if (closed) return;
        add('jcMode', root => modeWidget(root, net));
        add('jcNet', root => netWidget(root, net));
    } catch (e) {
        console.error('Network data failed to load:', e);
        page.querySelectorAll('[data-read]').forEach(p => { p.textContent = 'The network data could not be loaded.'; });
    }
}
