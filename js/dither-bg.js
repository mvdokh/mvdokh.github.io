// ============================================================
// Interactive Text-Dither Background (Dither Boy style)
// Fine-grain 4x4 Bayer ordered ASCII dithering with a random
// di- or trichromatic theme on each visit + activity reactions.
// ============================================================
export function initDitherBackground() {
    const canvas = document.getElementById('dither-bg');
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Classic 4x4 Bayer ordered dithering matrix
    const BAYER4 = [
        [0 / 16, 8 / 16, 2 / 16, 10 / 16],
        [12 / 16, 4 / 16, 14 / 16, 6 / 16],
        [3 / 16, 11 / 16, 1 / 16, 9 / 16],
        [15 / 16, 7 / 16, 13 / 16, 5 / 16]
    ];

    // Pure 7-bit ASCII density ramp for exact uniform monospace advance
    const GLYPHS = [' ', '.', ':', '-', '=', '+', '*', '#', '%', '@'];
    const GLYPH_COUNT = GLYPHS.length;

    // Curated di- & trichromatic gradient themes (randomized each visit)
    const THEMES = [
        {
            name: 'white-orange',
            darkBg: '#151210',
            dark: [[74, 30, 10], [175, 62, 12], [249, 115, 22], [253, 196, 138], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[255, 232, 208], [253, 196, 138], [249, 115, 22], [218, 76, 12], [154, 48, 10]]
        },
        {
            name: 'white-green',
            darkBg: '#101612',
            dark: [[18, 52, 32], [21, 128, 61], [34, 197, 94], [148, 240, 178], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[214, 248, 224], [148, 240, 178], [34, 197, 94], [21, 128, 61], [16, 82, 42]]
        },
        {
            name: 'white-cobalt',
            darkBg: '#10131a',
            dark: [[22, 42, 92], [29, 78, 216], [59, 130, 246], [160, 204, 254], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[216, 234, 254], [150, 197, 253], [59, 130, 246], [29, 78, 216], [24, 52, 138]]
        },
        {
            name: 'white-crimson',
            darkBg: '#171012',
            dark: [[76, 16, 22], [185, 28, 28], [239, 68, 68], [252, 172, 172], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[254, 222, 222], [252, 168, 168], [239, 68, 68], [185, 28, 28], [127, 24, 24]]
        },
        {
            name: 'white-violet',
            darkBg: '#131019',
            dark: [[46, 20, 96], [109, 40, 217], [139, 92, 246], [202, 184, 254], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[234, 226, 254], [196, 181, 253], [139, 92, 246], [109, 40, 217], [70, 26, 146]]
        },
        {
            name: 'white-cyan',
            darkBg: '#0f1618',
            dark: [[18, 68, 82], [14, 116, 144], [6, 182, 212], [136, 238, 250], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[207, 248, 254], [124, 232, 246], [6, 182, 212], [14, 116, 144], [18, 82, 102]]
        },
        {
            name: 'white-amber',
            darkBg: '#16140f',
            dark: [[74, 48, 10], [180, 112, 12], [245, 178, 18], [253, 228, 142], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[254, 242, 198], [252, 214, 104], [234, 152, 12], [180, 96, 8], [122, 62, 10]]
        },
        {
            name: 'white-rose',
            darkBg: '#171015',
            dark: [[78, 18, 48], [190, 24, 93], [244, 63, 134], [252, 178, 210], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[252, 224, 238], [249, 168, 206], [236, 72, 153], [190, 24, 93], [131, 24, 67]]
        },
        {
            name: 'white-orange-magenta',
            darkBg: '#161015',
            dark: [[78, 18, 52], [190, 24, 93], [249, 115, 22], [253, 214, 132], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[252, 228, 240], [244, 140, 186], [249, 115, 22], [206, 48, 82], [128, 20, 62]]
        },
        {
            name: 'white-teal-lime',
            darkBg: '#101614',
            dark: [[16, 62, 58], [13, 148, 136], [132, 204, 22], [218, 248, 164], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[232, 250, 198], [163, 230, 88], [20, 184, 166], [15, 118, 110], [17, 78, 74]]
        },
        {
            name: 'white-indigo-cyan',
            darkBg: '#10121a',
            dark: [[34, 28, 92], [79, 70, 229], [6, 182, 212], [165, 243, 252], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[224, 236, 255], [132, 218, 246], [56, 152, 228], [79, 70, 229], [36, 30, 108]]
        },
        {
            name: 'white-violet-mint',
            darkBg: '#121118',
            dark: [[52, 22, 98], [124, 58, 237], [45, 212, 191], [178, 248, 236], [255, 255, 255]],
            lightBg: '#ffffff',
            light: [[238, 228, 255], [176, 238, 226], [20, 184, 166], [109, 40, 217], [62, 18, 128]]
        }
    ];

    // Pick a random di/trichromatic theme on every visit, avoiding immediate repeat
    let lastIdx = -1;
    try { lastIdx = parseInt(localStorage.getItem('ditherThemeIdx') || '-1', 10); } catch (_) { }
    let themeIdx = Math.floor(Math.random() * THEMES.length);
    if (THEMES.length > 1 && themeIdx === lastIdx) {
        themeIdx = (themeIdx + 1 + Math.floor(Math.random() * (THEMES.length - 1))) % THEMES.length;
    }
    try { localStorage.setItem('ditherThemeIdx', String(themeIdx)); } catch (_) { }
    const activeTheme = THEMES[themeIdx];
    window.ditherTheme = activeTheme;

    // Expose subtle dither hue/tint CSS variables for the portrait photo
    const tintMain = activeTheme.dark[2];
    const tintDeep = activeTheme.dark[1];
    document.documentElement.style.setProperty('--dither-tint-rgb', `${tintMain[0]}, ${tintMain[1]}, ${tintMain[2]}`);
    document.documentElement.style.setProperty('--dither-tint-deep-rgb', `${tintDeep[0]}, ${tintDeep[1]}, ${tintDeep[2]}`);

    // Viewport & fine-grain half-size text grid
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fontSize = 7.5;
    const cellH = 9;
    let charW = 4.5;
    let cols = 0;
    let rows = 0;
    let rowBufs = [];

    function resize() {
        vw = window.innerWidth;
        vh = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(vw * dpr);
        canvas.height = Math.floor(vh * dpr);
        canvas.style.width = vw + 'px';
        canvas.style.height = vh + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.font = `bold ${fontSize}px "Courier New", monospace`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        charW = Math.max(3.5, ctx.measureText('MMMMMMMMMM').width / 10);
        cols = Math.ceil(vw / charW) + 1;
        rows = Math.ceil(vh / cellH) + 1;
        rowBufs = Array.from({ length: 5 }, () => new Array(cols));
    }
    resize();
    window.addEventListener('resize', resize);

    // Dynamic activity state
    let simTime = Math.random() * 40;
    let activityEnergy = 0.2;
    let neuralRate = 0;
    let smoothNeural = 0;
    let scrollOffset = 0;
    let scrollVel = 0;
    let lastScrollY = window.scrollY || 0;
    let swirlVel = 0;
    let lastFrame = performance.now();
    let hidden = false;

    // Random ambient generative pattern engine (5 distinct Dither Boy modes)
    // 0: Fluid interference | 1: Spiral vortex | 2: Plasma metaballs
    // 3: Moire ripple emitters | 4: Diamond contour ridges
    const NUM_PATTERNS = 5;
    let lastPat = -1;
    try { lastPat = parseInt(localStorage.getItem('ditherPatternIdx') || '-1', 10); } catch (_) {}
    let patternA = Math.floor(Math.random() * NUM_PATTERNS);
    if (NUM_PATTERNS > 1 && patternA === lastPat) {
        patternA = (patternA + 1 + Math.floor(Math.random() * (NUM_PATTERNS - 1))) % NUM_PATTERNS;
    }
    try { localStorage.setItem('ditherPatternIdx', String(patternA)); } catch (_) {}
    let patternB = patternA;
    let patternBlend = 0;
    let patternTimer = 18 + Math.random() * 14; // Auto-morph every 18-32s

    // Spontaneous static / glitch / sweep / spark ambient micro-events
    let nextStaticEvent = 1.8 + Math.random() * 2.6;
    const scanBands = [];  // Horizontal CRT static tear bands
    const sweeps = [];     // Diagonal phosphor light waves
    const sparks = [];     // Localized crackling static pockets

    function fastHash(x, y, s) {
        let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }

    // Tight cursor highlight wake (only active when hovering the dither background)
    const trail = [];
    const MAX_TRAIL = 6;
    const CURSOR_R2 = 0.0034; // ~52px radius at 900px viewport height
    let lastPtrX = vw * 0.5;
    let lastPtrY = vh * 0.5;

    // Expanding wave ripples (clicks, tab switches, spikes, random drops)
    const ripples = [];
    const MAX_RIPPLES = 14;

    function addRipple(x, y, strength = 0.78, maxRadius = 0.52, colorBias = 0.28, speed = 0.52) {
        if (ripples.length >= MAX_RIPPLES) ripples.shift();
        ripples.push({
            x: x / Math.max(1, vw),
            y: y / Math.max(1, vh),
            r: 0.008,
            maxR: maxRadius,
            strength,
            colorBias,
            speed
        });
    }

    function spawnRandomStaticEvent() {
        const roll = Math.random();
        if (roll < 0.28) {
            // Mirrored pair of horizontal CRT static scan-bands (top & bottom symmetric)
            if (scanBands.length < 3) {
                const dir = Math.random() < 0.5 ? 1 : -1;
                const life = 0.35 + Math.random() * 0.55;
                scanBands.push({
                    y: Math.random() * 0.48,
                    vy: dir * (0.16 + Math.random() * 0.36),
                    halfH: 0.018 + Math.random() * 0.038,
                    shift: (Math.random() < 0.5 ? 1 : -1) * (0.20 + Math.random() * 0.42),
                    life,
                    maxLife: life
                });
            }
        } else if (roll < 0.54) {
            // 4-way symmetric expanding diamond/chevron light wave sweep
            if (sweeps.length < 2) {
                const angle = 0.22 + Math.random() * 1.13; // First-quadrant normal
                sweeps.push({
                    dx: Math.cos(angle),
                    dy: Math.sin(angle),
                    pos: -0.15,
                    speed: 0.72 + Math.random() * 0.48,
                    width: 0.11 + Math.random() * 0.07,
                    strength: 0.48 + Math.random() * 0.24
                });
            }
        } else if (roll < 0.78) {
            // 4-way mirrored crackling static spark pockets (stored in half-quadrant [0..0.5])
            if (sparks.length < 4) {
                const life = 0.45 + Math.random() * 0.7;
                sparks.push({
                    ax: 0.06 + Math.random() * 0.40,
                    ay: 0.06 + Math.random() * 0.40,
                    r2: 0.007 + Math.random() * 0.014,
                    life,
                    maxLife: life,
                    strength: 0.55 + Math.random() * 0.35
                });
            }
        } else {
            // Symmetric mirrored pair of spontaneous raindrop ripples
            const rx = 0.08 + Math.random() * 0.38;
            const ry = 0.10 + Math.random() * 0.80;
            const str = 0.54 + Math.random() * 0.28;
            const maxR = 0.34 + Math.random() * 0.30;
            const bias = Math.random() < 0.5 ? 0.32 : -0.22;
            const spd = 0.42 + Math.random() * 0.24;
            addRipple(vw * rx, vh * ry, str, maxR, bias, spd);
            addRipple(vw * (1 - rx), vh * ry, str, maxR, bias, spd);
        }
    }

    // Public API for interactive tabs (3D brain, neural dish, tab changes)
    window.ditherActivity = {
        pulse(x, y, strength = 0.75, colorBias = 0.26, maxRadius = 0.50) {
            const px = (typeof x === 'number' && !Number.isNaN(x)) ? x : vw * 0.5;
            const py = (typeof y === 'number' && !Number.isNaN(y)) ? y : vh * 0.5;
            addRipple(px, py, strength, maxRadius, colorBias, 0.55);
            activityEnergy = Math.min(1.5, activityEnergy + strength * 0.26);
        },
        spike(x, y, isExcitatory = true) {
            if (ripples.length < MAX_RIPPLES) {
                addRipple(
                    x, y,
                    isExcitatory ? 0.44 : 0.34,
                    0.30,
                    isExcitatory ? 0.34 : -0.22,
                    0.68
                );
            }
            activityEnergy = Math.min(1.4, activityEnergy + 0.05);
        },
        setNeuralRate(hz) {
            neuralRate = Math.max(0, Math.min(80, hz || 0));
        },
        swirl(dx, dy) {
            const mag = Math.hypot(dx, dy);
            swirlVel = Math.max(-2.5, Math.min(2.5, swirlVel + dx * 0.015));
            activityEnergy = Math.min(1.4, activityEnergy + Math.min(0.22, mag * 0.007));
        },
        onTabChange() {
            addRipple(vw * 0.5, 40, 0.95, 1.05, 0.32, 0.75);
            activityEnergy = Math.min(1.5, activityEnergy + 0.38);
        }
    };

    // Global site-wide activity listeners
    window.addEventListener('pointermove', (e) => {
        const dx = e.clientX - lastPtrX;
        const dy = e.clientY - lastPtrY;
        const speed = Math.hypot(dx, dy);
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;

        const onDither = !(e.target && e.target.closest && e.target.closest('.content-box, nav'));
        if (onDither) {
            const eBoost = Math.min(1.0, 0.35 + speed * 0.02);
            if (trail.length === 0 || Math.hypot(
                trail[trail.length - 1].x * vw - e.clientX,
                trail[trail.length - 1].y * vh - e.clientY
            ) > 10) {
                trail.push({
                    x: e.clientX / Math.max(1, vw),
                    y: e.clientY / Math.max(1, vh),
                    energy: eBoost
                });
                if (trail.length > MAX_TRAIL) trail.shift();
            } else {
                trail[trail.length - 1].energy = Math.max(trail[trail.length - 1].energy, eBoost);
            }
            activityEnergy = Math.min(1.3, activityEnergy + Math.min(0.10, speed * 0.0018));
        }
    }, { passive: true });

    window.addEventListener('pointerdown', (e) => {
        const onInteractive = !!(e.target && e.target.closest && e.target.closest('button, a, select, input, canvas'));
        addRipple(
            e.clientX,
            e.clientY,
            onInteractive ? 0.85 : 0.68,
            onInteractive ? 0.65 : 0.42,
            0.32,
            0.62
        );
        activityEnergy = Math.min(1.5, activityEnergy + (onInteractive ? 0.32 : 0.20));
    }, { passive: true });

    window.addEventListener('scroll', () => {
        const y = window.scrollY || 0;
        const dy = y - lastScrollY;
        lastScrollY = y;
        scrollVel = Math.max(-4, Math.min(4, scrollVel + dy * 0.012));
        activityEnergy = Math.min(1.4, activityEnergy + Math.min(0.16, Math.abs(dy) * 0.002));
    }, { passive: true });

    window.addEventListener('keydown', () => {
        addRipple(
            vw * (0.2 + Math.random() * 0.6),
            vh * (0.2 + Math.random() * 0.6),
            0.48, 0.38, 0.24, 0.58
        );
        activityEnergy = Math.min(1.4, activityEnergy + 0.16);
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
        hidden = document.hidden;
        if (!hidden) lastFrame = performance.now();
    });

    const hasChar = [false, false, false, false, false];
    const stopCSS = new Array(5);
    const orbs = [
        { x: 0, y: 0, r: 0.78, c: 1.0 },
        { x: 0, y: 0, r: 0.70, c: 0.62 },
        { x: 0, y: 0, r: 0.74, c: 1.2 },
        { x: 0, y: 0, r: 0.66, c: 0.85 }
    ];
    const emitters = [
        { x: 0, y: 0, freq: 3.4, spd: 1.65 },
        { x: 0, y: 0, freq: 3.0, spd: 1.38 },
        { x: 0, y: 0, freq: 3.8, spd: 1.9 }
    ];

    // Scalar scratch outputs to avoid per-cell array allocations
    let pfOut = 0;
    let pcOut = 0;

    // 5 symmetric generative patterns (4-way mirror & kaleidoscope symmetry on ax=|wx|, ay=|wy|)
    function evalPattern(mode, ax, ay, t, t2, t3, sinAyT, cosAyT) {
        if (mode === 0) {
            // Symmetric cathedral liquid interference
            const warpX = ax + 0.44 * sinAyT + 0.22 * Math.sin(ay * 2.2 + t3 * 0.5);
            const warpY = ay + 0.44 * Math.cos(ax * 1.35 + t * 0.52);
            const w1 = Math.cos(warpX * 1.40 - t * 0.72) * Math.cos(warpY * 1.30 - t * 0.54);
            const w2 = Math.cos((warpX + warpY) * 1.32 - t2 * 1.15);
            const w3 = Math.cos(Math.hypot(warpX * 0.75, warpY * 0.75) * 2.35 - t * 0.92);
            const w4 = 0.5 * Math.cos(ax * 2.3 - t * 0.38) * cosAyT;
            pfOut = 0.33 + (0.38 * w1 + 0.28 * w2 + 0.24 * w3 + 0.10 * w4) * 0.76;
            pcOut = 0.48 + 0.38 * w2 + 0.24 * w3;
        } else if (mode === 1) {
            // 8-fold kaleidoscope mandala / rose vortex
            const r = Math.hypot(ax, ay);
            const ang = Math.atan2(ay, ax); // [0, pi/2] -> cos(4*ang), cos(8*ang) mirror cleanly!
            const twist = Math.sin(t * 0.52 + swirlVel * 0.2) * 1.1;
            const s1 = Math.sin(r * 2.65 - t * 1.18 + 0.58 * Math.cos(ang * 4.0 + twist));
            const s2 = Math.cos(r * 1.65 + 0.65 * Math.cos(ang * 8.0) - t * 0.74);
            const s3 = Math.cos(ax * 1.45 - t2) * Math.cos(ay * 1.45 - t2);
            pfOut = 0.31 + (0.48 * s1 + 0.32 * s2 + 0.20 * s3) * 0.72;
            pcOut = 0.50 + 0.38 * s2 + 0.25 * s1;
        } else if (mode === 2) {
            // 4-way mirrored orbiting plasma metaballs + breathing core
            let sum = 0.58 / (ax * ax + ay * ay + 0.36);
            let cSum = sum * 1.05;
            for (let i = 0; i < 3; i++) {
                const o = orbs[i];
                const d = Math.hypot(ax - o.x, ay - o.y) + 0.28;
                const v = o.r / (d * d + 0.11);
                sum += v;
                cSum += v * o.c;
            }
            pfOut = Math.min(1.12, sum * 0.34 - 0.10);
            pcOut = 0.25 + Math.min(0.85, cSum * 0.35);
        } else if (mode === 3) {
            // 4-way symmetric moire ripple interferometer
            const d0 = Math.hypot(ax, ay);
            let sum = Math.cos(d0 * 3.1 - t * 1.55);
            let cSum = sum;
            for (let i = 0; i < 2; i++) {
                const em = emitters[i];
                const d = Math.hypot(ax - em.x, ay - em.y);
                const w = Math.cos(d * em.freq - t * em.spd);
                sum += w;
                cSum += (i === 0 ? -w : w);
            }
            pfOut = 0.34 + (sum / 3) * 0.70;
            pcOut = 0.48 + (cSum / 3) * 0.48;
        } else {
            // 4-way symmetric diamond cathedral contours
            const a = Math.cos(ax * 1.52 + ay * 1.42 - t * 0.75);
            const b = Math.cos(ax * 1.52 - ay * 1.42 - t * 0.62);
            const ridge = 1 - Math.abs(a * b) * 1.48;
            const contour = Math.cos((ax * ax + ay * ay) * 0.50 - t * 0.85);
            pfOut = 0.28 + ridge * 0.58 + contour * 0.22;
            pcOut = 0.50 + 0.36 * a + 0.26 * contour;
        }
    }

    function render(now) {
        requestAnimationFrame(render);
        if (hidden) return;

        const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
        lastFrame = now;

        const isDark = document.body.classList.contains('dark-mode');
        const stops = isDark ? activeTheme.dark : activeTheme.light;

        // Smoothly integrate neural firing rate & interaction energy
        smoothNeural += (neuralRate - smoothNeural) * Math.min(1, dt * 4.5);
        const neuralNorm = Math.min(1.2, smoothNeural / 22);
        const totalEnergy = Math.min(1.6, activityEnergy + neuralNorm * 0.72);

        const motionScale = reducedMotion ? 0.18 : 1.0;
        simTime += dt * (0.40 + totalEnergy * 0.56) * motionScale;

        // Autonomous pattern cross-fading over time
        if (!reducedMotion) {
            if (patternA !== patternB) {
                patternBlend += dt * 0.24; // ~4.2s smooth morph
                if (patternBlend >= 1) {
                    patternA = patternB;
                    patternBlend = 0;
                }
            } else {
                patternTimer -= dt;
                if (patternTimer <= 0) {
                    let nextP = Math.floor(Math.random() * NUM_PATTERNS);
                    if (nextP === patternA) nextP = (nextP + 1) % NUM_PATTERNS;
                    patternB = nextP;
                    patternBlend = 0.001;
                    patternTimer = 20 + Math.random() * 14;
                }
            }

            // Trigger spontaneous static / glitch / sweep / ripple animations
            nextStaticEvent -= dt;
            if (nextStaticEvent <= 0) {
                spawnRandomStaticEvent();
                nextStaticEvent = 1.9 + Math.random() * 3.1;
            }
        }

        // Decay momenta
        activityEnergy = Math.max(0.06, activityEnergy - dt * (0.42 + activityEnergy * 0.45));
        scrollOffset += scrollVel * dt * 1.4;
        scrollVel *= Math.pow(0.06, dt);
        swirlVel *= Math.pow(0.08, dt);

        // Decay tight cursor trail quickly so highlight stays crisp
        for (let i = trail.length - 1; i >= 0; i--) {
            trail[i].energy -= dt * 2.4;
            if (trail[i].energy <= 0.01) trail.splice(i, 1);
        }

        // Advance ripples
        for (let i = ripples.length - 1; i >= 0; i--) {
            const rp = ripples[i];
            rp.r += dt * rp.speed;
            rp.strength *= Math.pow(0.16, dt);
            if (rp.r > rp.maxR || rp.strength < 0.025) ripples.splice(i, 1);
        }

        // Advance symmetric mirrored CRT scan-bands (stay in [0, 0.5])
        for (let i = scanBands.length - 1; i >= 0; i--) {
            const sb = scanBands[i];
            sb.y += sb.vy * dt;
            sb.life -= dt;
            if (sb.life <= 0 || sb.y < -0.10 || sb.y > 0.60) scanBands.splice(i, 1);
        }

        // Advance symmetric diamond light sweeps
        for (let i = sweeps.length - 1; i >= 0; i--) {
            const sw = sweeps[i];
            sw.pos += sw.speed * dt;
            if (sw.pos > 1.45) sweeps.splice(i, 1);
        }

        // Advance static spark bursts
        for (let i = sparks.length - 1; i >= 0; i--) {
            const sp = sparks[i];
            sp.life -= dt;
            if (sp.life <= 0) sparks.splice(i, 1);
        }

        // Prepare 5 discrete di/trichromatic palette stop colors
        const baseAlpha = isDark ? 0.90 : 0.78;
        for (let s = 0; s < 5; s++) {
            const [r0, g0, b0] = stops[s];
            const lift = s >= 2 ? totalEnergy * (isDark ? 12 : -8) : 0;
            const r = Math.max(0, Math.min(255, Math.round(r0 + lift)));
            const g = Math.max(0, Math.min(255, Math.round(g0 + lift)));
            const b = Math.max(0, Math.min(255, Math.round(b0 + lift)));
            const a = s === 0 ? baseAlpha * 0.68 : baseAlpha;
            stopCSS[s] = `rgba(${r},${g},${b},${a.toFixed(2)})`;
        }

        ctx.fillStyle = isDark ? activeTheme.darkBg : activeTheme.lightBg;
        ctx.fillRect(0, 0, vw, vh);

        const aspect = vw / Math.max(1, vh);
        const t = simTime;
        const t2 = t * 0.63;
        const t3 = t * 1.17;
        const trailLen = trail.length;
        const ripLen = ripples.length;
        const bandLen = scanBands.length;
        const sweepLen = sweeps.length;
        const sparkLen = sparks.length;
        const invCols = 1 / Math.max(1, cols);
        const invRows = 1 / Math.max(1, rows);
        const energyBoost = totalEnergy * 0.13;
        const staticTick = reducedMotion ? 0 : Math.floor(now / 72);
        const isMorphing = patternA !== patternB;
        const blendSmooth = patternBlend * patternBlend * (3 - 2 * patternBlend);

        // Update symmetric first-quadrant orb & emitter positions once per frame if active
        if (patternA === 2 || patternB === 2) {
            orbs[0].x = (0.52 + 0.45 * Math.sin(t * 0.55)) * 1.55 * aspect * 0.65;
            orbs[0].y = (0.48 + 0.44 * Math.cos(t * 0.43)) * 1.05;
            orbs[1].x = (0.50 + 0.46 * Math.cos(t * 0.48 + 1.5)) * 1.65 * aspect * 0.65;
            orbs[1].y = (0.50 + 0.42 * Math.sin(t * 0.61 + 0.7)) * 1.10;
            orbs[2].x = (0.44 + 0.40 * Math.sin(t * 0.37 + 3.1)) * 1.45 * aspect * 0.65;
            orbs[2].y = (0.46 + 0.42 * Math.cos(t * 0.52 + 2.4)) * 1.00;
        }
        if (patternA === 3 || patternB === 3) {
            emitters[0].x = (0.52 + 0.42 * Math.sin(t * 0.36)) * 1.60 * aspect * 0.65;
            emitters[0].y = (0.48 + 0.42 * Math.cos(t * 0.31)) * 0.98;
            emitters[1].x = (0.46 + 0.44 * Math.cos(t * 0.33 + 2.1)) * 1.50 * aspect * 0.65;
            emitters[1].y = (0.50 + 0.40 * Math.sin(t * 0.41 + 1.2)) * 0.95;
        }

        const halfCols = cols >> 1;
        const halfRows = rows >> 1;

        // Row-batched 4x4 symmetric Bayer ordered text dithering (~500 fillText calls total!)
        for (let row = 0; row < rows; row++) {
            const ny = (row + 0.5) * invRows;
            const symNy = Math.abs(ny - 0.5);
            const ay = symNy * 3.2 + Math.sin(scrollOffset * 0.25) * 0.45;
            const mRow = row < halfRows ? row : (rows - 1 - row);
            const bayerRow = BAYER4[mRow & 3];
            const bayerColorRow = BAYER4[(mRow + 1) & 3];
            const py = row * cellH;

            const sinAyT = Math.sin(ay * 1.55 - t2);
            const cosAyT = Math.cos(ay * 1.25 + t * 0.48);

            // Pre-check mirrored pair of CRT horizontal scan-band tears (symmetric top & bottom)
            let rowShiftX = 0;
            let rowStaticBoost = 0;
            if (bandLen > 0) {
                for (let k = 0; k < bandLen; k++) {
                    const sb = scanBands[k];
                    const dy = Math.abs(symNy - sb.y);
                    if (dy < sb.halfH) {
                        const env = (1 - dy / sb.halfH) * Math.min(1, sb.life / (sb.maxLife * 0.35));
                        rowShiftX += sb.shift * env;
                        rowStaticBoost += env * 0.62;
                    }
                }
            }

            for (let b = 0; b < 5; b++) {
                rowBufs[b].fill(' ');
                hasChar[b] = false;
            }

            for (let col = 0; col < cols; col++) {
                const nx = (col + 0.5) * invCols;
                const symNx = Math.abs(nx - 0.5);
                const ax = Math.max(0, symNx * 3.2 * aspect + rowShiftX);
                const mCol = col < halfCols ? col : (cols - 1 - col);

                // Evaluate active 4-way symmetric ambient pattern (or smooth morph between two)
                evalPattern(patternA, ax, ay, t, t2, t3, sinAyT, cosAyT);
                let field = pfOut;
                let colorField = pcOut;
                if (isMorphing) {
                    const fA = field, cA = colorField;
                    evalPattern(patternB, ax, ay, t, t2, t3, sinAyT, cosAyT);
                    field = fA + (pfOut - fA) * blendSmooth;
                    colorField = cA + (pcOut - cA) * blendSmooth;
                }

                // Symmetric analog static grain + CRT scan-band crackle
                const grain = fastHash(mCol, mRow, staticTick) - 0.5;
                field += grain * (0.075 + rowStaticBoost * 0.65);
                if (rowStaticBoost > 0.01) {
                    colorField += rowStaticBoost * (0.35 + grain * 0.6);
                }

                // 4-way symmetric diamond/chevron luminous sweeps
                if (sweepLen > 0) {
                    const acx = symNx * aspect;
                    const acy = symNy;
                    for (let k = 0; k < sweepLen; k++) {
                        const sw = sweeps[k];
                        const proj = acx * sw.dx + acy * sw.dy - sw.pos;
                        if (proj > -sw.width && proj < sw.width) {
                            const env = Math.cos((proj / sw.width) * (Math.PI * 0.5));
                            const boost = env * env * sw.strength;
                            field += boost * 0.62;
                            colorField += boost * 0.9;
                        }
                    }
                }

                // 4-way mirrored crackling static spark pockets
                if (sparkLen > 0) {
                    for (let k = 0; k < sparkLen; k++) {
                        const sp = sparks[k];
                        const dx = (symNx - sp.ax) * aspect;
                        const dy = symNy - sp.ay;
                        const d2 = dx * dx + dy * dy;
                        if (d2 < sp.r2) {
                            const env = (1 - d2 / sp.r2) * Math.sin((sp.life / sp.maxLife) * Math.PI);
                            const crackle = fastHash(mCol + 17, mRow + 31, staticTick);
                            if (crackle > 0.32) {
                                field += env * sp.strength * crackle * 0.85;
                                colorField += env * sp.strength * 0.95;
                            }
                        }
                    }
                }

                if (neuralNorm > 0.03) {
                    field += neuralNorm * 0.16 * (0.5 + 0.5 * Math.sin(Math.hypot(ax, ay) * 3.2 - t * 4.2));
                }

                // Tight cursor highlight wake on dither (exact cursor position)
                if (trailLen > 0) {
                    for (let k = 0; k < trailLen; k++) {
                        const pt = trail[k];
                        const dx = (nx - pt.x) * aspect;
                        const dy = ny - pt.y;
                        const d2 = dx * dx + dy * dy;
                        if (d2 < CURSOR_R2) {
                            const falloff = 1 - d2 / CURSOR_R2;
                            const contrib = falloff * falloff * pt.energy * 0.58;
                            field += contrib;
                            colorField += contrib * 0.95;
                        }
                    }
                }

                // Expanding circular wave ripples
                if (ripLen > 0) {
                    for (let k = 0; k < ripLen; k++) {
                        const rp = ripples[k];
                        const dx = (nx - rp.x) * aspect;
                        const dy = ny - rp.y;
                        const dist = Math.hypot(dx, dy);
                        const delta = dist - rp.r;
                        if (delta > -0.10 && delta < 0.10) {
                            const env = Math.cos(delta * Math.PI / 0.20);
                            const wave = env * env * Math.cos(delta * 34) * rp.strength;
                            field += wave * 0.52;
                            colorField += env * env * rp.colorBias * rp.strength;
                        }
                    }
                }

                const edgeDist = Math.hypot(symNx * 1.25, symNy * 1.15);
                field = field + edgeDist * 0.11 + energyBoost - 0.07;

                // Symmetric 4x4 Bayer ordered dithering
                const dithered = field + (bayerRow[mCol & 3] - 0.5) * 0.36;
                if (dithered <= 0.16) continue;

                const normG = Math.max(0, Math.min(0.999, (dithered - 0.16) / 0.78));
                const gIdx = Math.min(GLYPH_COUNT - 1, Math.max(1, (normG * GLYPH_COUNT) | 0));

                // Symmetric offset Bayer quantization across the 5 di/trichromatic stops
                const cNorm = Math.max(0, Math.min(0.999,
                    normG * 0.84 + colorField * 0.24 - 0.04 + (bayerColorRow[(mCol + 2) & 3] - 0.5) * 0.34
                ));
                const cIdx = (cNorm * 5) | 0;

                rowBufs[cIdx][col] = GLYPHS[gIdx];
                hasChar[cIdx] = true;
            }

            for (let b = 0; b < 5; b++) {
                if (!hasChar[b]) continue;
                ctx.fillStyle = stopCSS[b];
                ctx.fillText(rowBufs[b].join(''), 0, py);
            }
        }
    }

    requestAnimationFrame(render);
}
