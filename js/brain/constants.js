// Shared constants, Izhikevich cell-type definitions, pastel plot palettes, and canvas helpers

export const MAX_VOLT_TRACE = 3000;
export const TIME_WINDOW = 3000;
export const MAX_SPIKE_WINDOW = 10000;
export const STATS_WINDOW = 10000;

export const TAU_RISE = 2;   // ms
export const TAU_DECAY = 6;  // ms
export const RISE_FACTOR = Math.exp(-1 / TAU_RISE);
export const DECAY_FACTOR = Math.exp(-1 / TAU_DECAY);

export const NEURON_TYPES = {
    RS:  { a: 0.02, b: 0.2,  c: -65, d: 8, name: 'Regular Spiking',        desc: 'Typical cortical excitatory' },
    IB:  { a: 0.02, b: 0.2,  c: -55, d: 4, name: 'Intrinsically Bursting', desc: 'Layer 5 pyramidal' },
    CH:  { a: 0.02, b: 0.2,  c: -50, d: 2, name: 'Chattering',             desc: 'Fast rhythmic bursting' },
    FS:  { a: 0.1,  b: 0.2,  c: -65, d: 2, name: 'Fast Spiking',           desc: 'Inhibitory interneuron' },
    LTS: { a: 0.02, b: 0.25, c: -65, d: 2, name: 'Low-Threshold Spiking',  desc: 'Low-threshold inhibitory' },
    RZ:  { a: 0.1,  b: 0.26, c: -65, d: 2, name: 'Resonator',              desc: 'Subthreshold oscillations' }
};

// Soft pastel per-cell palettes tuned for crisp readability in dark and light modes
export const neuronColorsDark = [
    '#8ecae6', '#f4a6a6', '#98e2b0', '#f7cb8b', '#c4a7f5',
    '#f4a7cf', '#8ee3df', '#efe396', '#f5b895', '#a6e4c8',
    '#b0b8f5', '#f2a2b6', '#c5e496', '#94c4f5', '#f2b8a2', '#d7b2f5'
];

export const neuronColorsLight = [
    '#5b9ec2', '#d47474', '#5fa879', '#cf9652', '#9072c9',
    '#cc74a3', '#52aba6', '#b8a54a', '#d1845c', '#5ea88a',
    '#727cc7', '#cc6e87', '#86ad56', '#6193c9', '#cc8368', '#a37bc7'
];

export function isDarkMode() {
    return typeof document !== 'undefined' && document.body.classList.contains('dark-mode');
}

export function plotBg() {
    return isDarkMode() ? '#000000' : '#ffffff';
}

export function neuronColor(idx) {
    const pal = isDarkMode() ? neuronColorsDark : neuronColorsLight;
    return pal[idx % pal.length];
}

export function formatWinLabel(ms) {
    return ms >= 1000 ? `${(ms / 1000).toFixed(ms % 1000 === 0 ? 0 : 1)}s` : `${Math.round(ms)}ms`;
}

export function gaussianNoise() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// Match canvas backing store to CSS box × devicePixelRatio for crisp HiDPI plots
export function fitCanvasToDisplay(canvas, cssHeight) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.floor(rect.width || canvas.clientWidth || 260));
    const cssH = Math.max(1, Math.floor(cssHeight || rect.height || 280));
    const dpr = Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2);
    const bw = Math.floor(cssW * dpr);
    const bh = Math.floor(cssH * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
    }
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    const ctx2d = canvas.getContext('2d');
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width: cssW, height: cssH, ctx: ctx2d };
}
