// Shared drawing helpers and page setup for the paper notes figures.

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';
export const INK = '#e6e6ea', MUTED = '#a0a0aa', GRID = '#3a3a44', DIM = '#686874';
export const ORANGE = '#d95926', BLUE = '#3987e5';
export const TAU = Math.PI * 2;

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
export function begin(canvas) {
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

export function line(c, x0, y0, x1, y1, color, width = 1, dash = []) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
    c.setLineDash([]);
}

export function dot(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
}

export function text(c, s, x, y, color = MUTED, align = 'left') {
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(s, x, y);
}

export function shade(v) {
    const k = Math.max(0, Math.min(1, v));
    return 20 + k * 225;
}

export function press(buttons, active) {
    buttons.forEach(b => {
        b.classList.toggle('active', b === active);
        b.setAttribute('aria-pressed', b === active ? 'true' : 'false');
    });
}

export function canvases(root) {
    const out = {};
    root.querySelectorAll('canvas[data-c]').forEach(el => { out[el.dataset.c] = el; });
    return out;
}

export function sliders(root) {
    const out = {};
    root.querySelectorAll('input[data-s]').forEach(el => { out[el.dataset.s] = el; });
    return out;
}

// Render the math and run the figures of one page until the user leaves it.
// A figure is { draw(), step(dt)? }; figures with step() are animated while on screen.
export function openPage(pageId) {
    const page = document.getElementById(pageId);
    if (!page) return null;
    page.mathReady = renderMath(page).catch(e => console.error('KaTeX failed to load:', e));

    let raf = null, last = 0;
    const widgets = [], ctl = { page, closed: false };
    const observer = new IntersectionObserver(entries => entries.forEach(e => {
        const w = widgets.find(x => x.root === e.target);
        if (w) w.visible = e.isIntersecting;
    }));
    const redraw = () => widgets.forEach(w => w.api.draw());
    window.addEventListener('resize', redraw);

    const previous = window.loadTabCleanup;
    window.loadTabCleanup = () => {
        ctl.closed = true;
        cancelAnimationFrame(raf);
        observer.disconnect();
        window.removeEventListener('resize', redraw);
        if (typeof previous === 'function') previous();
    };

    function tick(now) {
        if (ctl.closed) return;
        const dt = Math.min(0.04, (now - last) / 1000);
        last = now;
        widgets.forEach(w => { if (w.visible && !w.paused) w.api.step(dt); });
        raf = requestAnimationFrame(tick);
    }

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ctl.add = (id, make) => {
        const root = document.getElementById(id), api = make(root);
        const w = { root, api, visible: false, paused: still || !api.step };
        const btn = root.querySelector('[data-pause]');
        if (btn) {
            btn.textContent = w.paused ? 'Play' : 'Pause';
            btn.addEventListener('click', () => {
                w.paused = !w.paused;
                btn.textContent = w.paused ? 'Play' : 'Pause';
            });
        }
        widgets.push(w);
        observer.observe(root);
        api.draw();
        if (api.step && raf === null) raf = requestAnimationFrame(now => { last = now; tick(now); });
    };
    return ctl;
}
