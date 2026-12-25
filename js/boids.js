// ============================================================
// Interactive Boids / Active Matter Flocking Simulation
// Reynolds (1987) local rules + Vicsek (1995) angular noise,
// spatial hash grid O(N), cursor scatter/attract, focal-agent
// neighbor cone, and live polarization order parameter Φ(t).
// ============================================================

export const BOIDS_PRESETS = {
    murmuration: {
        label: 'Murmuration',
        sep: 1.55,
        ali: 1.35,
        coh: 0.95,
        noise: 0.14,
        radius: 52,
        desc: 'Balanced alignment and cohesion produce sweeping bird-flock ribbons'
    },
    vortex: {
        label: 'Milling',
        sep: 1.25,
        ali: 1.15,
        coh: 2.15,
        noise: 0.08,
        radius: 68,
        desc: 'Strong cohesion pulls the flock into a self-sustaining rotating mill'
    },
    critical: {
        label: 'Vicsek Edge',
        sep: 0.85,
        ali: 1.45,
        coh: 0.40,
        noise: 1.10,
        radius: 48,
        desc: 'Near the active-matter critical point: coherent clusters form and dissolve'
    },
    lanes: {
        label: 'Streams',
        sep: 2.10,
        ali: 1.90,
        coh: 0.35,
        noise: 0.06,
        radius: 56,
        desc: 'Strong separation and alignment carve crisp parallel streams'
    },
    gas: {
        label: 'Active Gas',
        sep: 1.10,
        ali: 0.30,
        coh: 0.15,
        noise: 1.65,
        radius: 40,
        desc: 'High angular noise destroys collective order (Φ → 0)'
    }
};

export class BoidsSimulation {
    constructor(count = 240, width = 720, height = 390) {
        this.count = count;
        this.width = width;
        this.height = height;

        this.x = new Float32Array(count);
        this.y = new Float32Array(count);
        this.vx = new Float32Array(count);
        this.vy = new Float32Array(count);
        this.nx = new Float32Array(count);
        this.ny = new Float32Array(count);

        this.sepWeight = BOIDS_PRESETS.murmuration.sep;
        this.aliWeight = BOIDS_PRESETS.murmuration.ali;
        this.cohWeight = BOIDS_PRESETS.murmuration.coh;
        this.noiseAmp = BOIDS_PRESETS.murmuration.noise;
        this.perception = BOIDS_PRESETS.murmuration.radius;
        this.maxSpeed = 3.1;
        this.minSpeed = 1.6;
        this.maxForce = 0.12;

        this.phi = 0;
        this.phiHistory = new Array(120).fill(0);
        this.steps = 0;

        this.reset();
    }

    resize(width, height) {
        if (width <= 0 || height <= 0) return;
        const sx = width / this.width;
        const sy = height / this.height;
        for (let i = 0; i < this.count; i++) {
            this.x[i] = ((this.x[i] * sx) % width + width) % width;
            this.y[i] = ((this.y[i] * sy) % height + height) % height;
        }
        this.width = width;
        this.height = height;
    }

    reset(mode = 'random') {
        const W = this.width;
        const H = this.height;
        const cx = W * 0.5;
        const cy = H * 0.5;

        for (let i = 0; i < this.count; i++) {
            if (mode === 'vortex') {
                const ang = (i / this.count) * Math.PI * 2 + Math.random() * 0.5;
                const rad = 45 + Math.random() * Math.min(W, H) * 0.32;
                this.x[i] = cx + Math.cos(ang) * rad;
                this.y[i] = cy + Math.sin(ang) * rad;
                const tang = ang + Math.PI * 0.5;
                const spd = 2.4 + Math.random() * 0.6;
                this.vx[i] = Math.cos(tang) * spd;
                this.vy[i] = Math.sin(tang) * spd;
            } else {
                this.x[i] = Math.random() * W;
                this.y[i] = Math.random() * H;
                const ang = Math.random() * Math.PI * 2;
                const spd = 2.1 + Math.random() * 0.9;
                this.vx[i] = Math.cos(ang) * spd;
                this.vy[i] = Math.sin(ang) * spd;
            }
        }
        this.steps = 0;
        this.phiHistory.fill(this.computePolarization());
    }

    computePolarization() {
        let sx = 0, sy = 0;
        for (let i = 0; i < this.count; i++) {
            const spd = Math.hypot(this.vx[i], this.vy[i]) || 1;
            sx += this.vx[i] / spd;
            sy += this.vy[i] / spd;
        }
        this.phi = Math.hypot(sx, sy) / this.count;
        return this.phi;
    }

    step(cursor = null) {
        const N = this.count;
        const W = this.width;
        const H = this.height;
        const halfW = W * 0.5;
        const halfH = H * 0.5;
        const R = this.perception;
        const R2 = R * R;
        const sepR = R * 0.44;
        const sepR2 = sepR * sepR;

        // Spatial grid hashing for O(N) neighbor queries
        const cellSize = Math.max(24, R);
        const gxCount = Math.max(1, Math.ceil(W / cellSize));
        const gyCount = Math.max(1, Math.ceil(H / cellSize));
        const totalCells = gxCount * gyCount;
        const head = new Int32Array(totalCells).fill(-1);
        const next = new Int32Array(N).fill(-1);

        for (let i = 0; i < N; i++) {
            const cx = Math.min(gxCount - 1, Math.max(0, (this.x[i] / cellSize) | 0));
            const cy = Math.min(gyCount - 1, Math.max(0, (this.y[i] / cellSize) | 0));
            const ci = cy * gxCount + cx;
            next[i] = head[ci];
            head[ci] = i;
        }

        const x = this.x;
        const y = this.y;
        const vx = this.vx;
        const vy = this.vy;
        const nx = this.nx;
        const ny = this.ny;

        const sepW = this.sepWeight;
        const aliW = this.aliWeight;
        const cohW = this.cohWeight;
        const maxF = this.maxForce;
        const maxS = this.maxSpeed;
        const minS = this.minSpeed;
        const noise = this.noiseAmp;

        let polX = 0, polY = 0;

        for (let i = 0; i < N; i++) {
            const xi = x[i];
            const yi = y[i];
            const vxi = vx[i];
            const vyi = vy[i];

            const gxi = Math.min(gxCount - 1, Math.max(0, (xi / cellSize) | 0));
            const gyi = Math.min(gyCount - 1, Math.max(0, (yi / cellSize) | 0));

            let sepX = 0, sepY = 0, sepN = 0;
            let aliX = 0, aliY = 0, aliN = 0;
            let cohX = 0, cohY = 0;

            for (let oy = -1; oy <= 1; oy++) {
                const cy = (gyi + oy + gyCount) % gyCount;
                const rowOff = cy * gxCount;
                for (let ox = -1; ox <= 1; ox++) {
                    const cx = (gxi + ox + gxCount) % gxCount;
                    let j = head[rowOff + cx];
                    while (j !== -1) {
                        if (j !== i) {
                            let dx = x[j] - xi;
                            let dy = y[j] - yi;
                            // Shortest toroidal displacement
                            if (dx > halfW) dx -= W;
                            else if (dx < -halfW) dx += W;
                            if (dy > halfH) dy -= H;
                            else if (dy < -halfH) dy += H;

                            const d2 = dx * dx + dy * dy;
                            if (d2 > 0.0001 && d2 < R2) {
                                aliX += vx[j];
                                aliY += vy[j];
                                cohX += dx;
                                cohY += dy;
                                aliN++;

                                if (d2 < sepR2) {
                                    const inv = 1 / Math.sqrt(d2);
                                    sepX -= dx * inv * inv;
                                    sepY -= dy * inv * inv;
                                    sepN++;
                                }
                            }
                        }
                        j = next[j];
                    }
                }
            }

            let ax = 0, ay = 0;

            if (sepN > 0) {
                const mag = Math.hypot(sepX, sepY) || 1;
                let fx = (sepX / mag) * maxS - vxi;
                let fy = (sepY / mag) * maxS - vyi;
                const fm = Math.hypot(fx, fy);
                if (fm > maxF) { fx = (fx / fm) * maxF; fy = (fy / fm) * maxF; }
                ax += fx * sepW;
                ay += fy * sepW;
            }

            if (aliN > 0) {
                const am = Math.hypot(aliX, aliY) || 1;
                let fx = (aliX / am) * maxS - vxi;
                let fy = (aliY / am) * maxS - vyi;
                const fm = Math.hypot(fx, fy);
                if (fm > maxF) { fx = (fx / fm) * maxF; fy = (fy / fm) * maxF; }
                ax += fx * aliW;
                ay += fy * aliW;

                const cm = Math.hypot(cohX, cohY) || 1;
                let cxF = (cohX / cm) * maxS - vxi;
                let cyF = (cohY / cm) * maxS - vyi;
                const cfm = Math.hypot(cxF, cyF);
                if (cfm > maxF) { cxF = (cxF / cfm) * maxF; cyF = (cyF / cfm) * maxF; }
                ax += cxF * cohW;
                ay += cyF * cohW;
            }

            // Optional interactive cursor force (scatter predator or attract vortex)
            if (cursor && cursor.active) {
                let dx = cursor.x - xi;
                let dy = cursor.y - yi;
                const d2 = dx * dx + dy * dy;
                const curR = 125;
                if (d2 > 1 && d2 < curR * curR) {
                    const d = Math.sqrt(d2);
                    const falloff = 1 - d / curR;
                    if (cursor.mode === 'attract') {
                        ax += (dx / d) * 0.42 * falloff;
                        ay += (dy / d) * 0.42 * falloff;
                    } else if (cursor.mode === 'scatter') {
                        ax -= (dx / d) * 0.68 * falloff;
                        ay -= (dy / d) * 0.68 * falloff;
                    }
                }
            }

            let nvx = vxi + ax;
            let nvy = vyi + ay;

            // Vicsek angular noise perturbation
            if (noise > 0.001) {
                const theta = (Math.random() - 0.5) * noise * 0.65;
                const cs = Math.cos(theta);
                const sn = Math.sin(theta);
                const rx = nvx * cs - nvy * sn;
                const ry = nvx * sn + nvy * cs;
                nvx = rx;
                nvy = ry;
            }

            const spd = Math.hypot(nvx, nvy) || 1;
            const clamped = spd > maxS ? maxS : (spd < minS ? minS : spd);
            nvx = (nvx / spd) * clamped;
            nvy = (nvy / spd) * clamped;

            nx[i] = nvx;
            ny[i] = nvy;
            polX += nvx / clamped;
            polY += nvy / clamped;
        }

        for (let i = 0; i < N; i++) {
            vx[i] = nx[i];
            vy[i] = ny[i];
            let px = x[i] + vx[i];
            let py = y[i] + vy[i];
            if (px < 0) px += W;
            else if (px >= W) px -= W;
            if (py < 0) py += H;
            else if (py >= H) py -= H;
            x[i] = px;
            y[i] = py;
        }

        this.phi = Math.hypot(polX, polY) / N;
        this.steps++;
        if (this.steps % 3 === 0) {
            this.phiHistory.shift();
            this.phiHistory.push(this.phi);
        }
    }
}

function headingColor(angle, isDark) {
    const theme = window.ditherTheme;
    const norm = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
    if (theme) {
        const stops = isDark ? theme.dark : theme.light;
        const idx = norm * (stops.length - 1);
        const i0 = Math.min(stops.length - 2, idx | 0);
        const f = idx - i0;
        const c0 = stops[i0], c1 = stops[i0 + 1];
        const r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
        const g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
        const b = Math.round(c0[2] + (c1[2] - c0[2]) * f);
        return `rgb(${r},${g},${b})`;
    }
    return isDark ? '#dcdce6' : '#24242c';
}

export function initializeBoidsWidget() {
    const canvas = document.getElementById('boidsCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = new BoidsSimulation(240, 720, 390);
    // Warm up 60 frames so initial murmuration streams are already organized
    for (let i = 0; i < 60; i++) sim.step();

    const presetButtons = Array.from(document.querySelectorAll('.boids-preset-btn'));
    const alignSlider = document.getElementById('boidsAlignSlider');
    const cohSlider = document.getElementById('boidsCohSlider');
    const noiseSlider = document.getElementById('boidsNoiseSlider');
    const alignVal = document.getElementById('boidsAlignVal');
    const cohVal = document.getElementById('boidsCohVal');
    const noiseVal = document.getElementById('boidsNoiseVal');
    const pauseBtn = document.getElementById('boidsPauseBtn');
    const resetBtn = document.getElementById('boidsResetBtn');
    const cursorBtn = document.getElementById('boidsCursorBtn');
    const trailsBtn = document.getElementById('boidsTrailsBtn');
    const visionBtn = document.getElementById('boidsVisionBtn');
    const phiEl = document.getElementById('boidsPhiReadout');
    const captionEl = document.getElementById('boidsCaption');

    let currentPreset = 'murmuration';
    let paused = false;
    let isVisible = true;
    let showTrails = true;
    let showVision = false;
    let cursorMode = 'scatter'; // 'scatter' | 'attract' | 'off'
    const cursor = { active: false, x: 0, y: 0, mode: 'scatter' };
    let animId = null;

    function syncReadouts() {
        if (alignSlider) alignSlider.value = sim.aliWeight.toFixed(2);
        if (cohSlider) cohSlider.value = sim.cohWeight.toFixed(2);
        if (noiseSlider) noiseSlider.value = sim.noiseAmp.toFixed(2);
        if (alignVal) alignVal.textContent = sim.aliWeight.toFixed(2);
        if (cohVal) cohVal.textContent = sim.cohWeight.toFixed(2);
        if (noiseVal) noiseVal.textContent = sim.noiseAmp.toFixed(2);
    }

    function setCaption(presetKey) {
        if (!captionEl) return;
        captionEl.textContent = '';
        if (presetKey && BOIDS_PRESETS[presetKey]) {
            const p = BOIDS_PRESETS[presetKey];
            const strong = document.createElement('strong');
            strong.textContent = p.label;
            captionEl.appendChild(strong);
            captionEl.appendChild(document.createTextNode(` — ${p.desc}`));
        } else {
            const strong = document.createElement('strong');
            strong.textContent = 'Custom';
            captionEl.appendChild(strong);
            captionEl.appendChild(document.createTextNode(` — align ${sim.aliWeight.toFixed(2)}, cohesion ${sim.cohWeight.toFixed(2)}, noise ${sim.noiseAmp.toFixed(2)}`));
        }
    }

    function fitCanvas() {
        const parentW = canvas.parentElement ? canvas.parentElement.clientWidth : 0;
        const cssW = Math.max(260, Math.round(parentW || canvas.getBoundingClientRect().width || 700));
        const cssH = Math.max(240, Math.round(cssW * 0.56));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const tw = Math.round(cssW * dpr);
        const th = Math.round(cssH * dpr);
        const resized = canvas.width !== tw || canvas.height !== th;
        if (resized) {
            canvas.width = tw;
            canvas.height = th;
            sim.resize(cssW, cssH);
        }
        canvas.style.height = cssH + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { cssW, cssH, resized };
    }

    function loadPreset(key) {
        const p = BOIDS_PRESETS[key];
        if (!p) return;
        currentPreset = key;
        sim.sepWeight = p.sep;
        sim.aliWeight = p.ali;
        sim.cohWeight = p.coh;
        sim.noiseAmp = p.noise;
        sim.perception = p.radius;
        sim.reset(key === 'vortex' ? 'vortex' : 'random');
        for (let i = 0; i < 40; i++) sim.step();
        presetButtons.forEach(b => b.classList.toggle('active', b.dataset.preset === key));
        syncReadouts();
        setCaption(key);
        render(true);
    }

    function render(forceClear = false) {
        const isDark = document.body.classList.contains('dark-mode');
        const { cssW, cssH, resized } = fitCanvas();

        if (!showTrails || forceClear || resized) {
            ctx.fillStyle = isDark ? '#101014' : '#f4f4f8';
            ctx.fillRect(0, 0, cssW, cssH);
        } else {
            ctx.fillStyle = isDark ? 'rgba(16, 16, 20, 0.24)' : 'rgba(244, 244, 248, 0.26)';
            ctx.fillRect(0, 0, cssW, cssH);
        }

        // Optional focal-agent neighborhood overlay (boid #0)
        if (showVision) {
            const fx = sim.x[0], fy = sim.y[0];
            const R = sim.perception;
            ctx.save();
            ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.34)' : 'rgba(0,0,0,0.30)';
            ctx.setLineDash([4, 3]);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(fx, fy, R, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            // Highlight neighbors within perception radius
            ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
            for (let j = 1; j < sim.count; j++) {
                const dx = sim.x[j] - fx;
                const dy = sim.y[j] - fy;
                if (dx * dx + dy * dy < R * R) {
                    ctx.beginPath();
                    ctx.moveTo(fx, fy);
                    ctx.lineTo(sim.x[j], sim.y[j]);
                    ctx.stroke();
                }
            }
            ctx.restore();
        }

        // Cursor field ring
        if (cursor.active && cursorMode !== 'off') {
            ctx.save();
            ctx.strokeStyle = cursor.mode === 'attract'
                ? (isDark ? 'rgba(100, 220, 175, 0.45)' : 'rgba(20, 140, 95, 0.45)')
                : (isDark ? 'rgba(245, 115, 85, 0.48)' : 'rgba(210, 65, 40, 0.48)');
            ctx.lineWidth = 1;
            ctx.setLineDash(cursor.mode === 'scatter' ? [4, 4] : []);
            ctx.beginPath();
            ctx.arc(cursor.x, cursor.y, 44, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // Draw directional boid darts
        const N = sim.count;
        const x = sim.x, y = sim.y, vx = sim.vx, vy = sim.vy;
        for (let i = 0; i < N; i++) {
            const ang = Math.atan2(vy[i], vx[i]);
            const cs = Math.cos(ang), sn = Math.sin(ang);
            const px = x[i], py = y[i];
            const isFocal = showVision && i === 0;
            const len = isFocal ? 7.5 : 5.4;
            const wid = isFocal ? 4.2 : 2.9;

            ctx.fillStyle = isFocal
                ? (isDark ? '#ffffff' : '#000000')
                : headingColor(ang, isDark);

            ctx.beginPath();
            ctx.moveTo(px + cs * len, py + sn * len);
            ctx.lineTo(px - cs * len * 0.65 - sn * wid, py - sn * len * 0.65 + cs * wid);
            ctx.lineTo(px - cs * len * 0.35, py - sn * len * 0.35);
            ctx.lineTo(px - cs * len * 0.65 + sn * wid, py - sn * len * 0.65 - cs * wid);
            ctx.closePath();
            ctx.fill();
        }

        // Compact live polarization Φ(t) sparkline in bottom-left corner
        const sw = 114, sh = 32, sx = 8, sy = cssH - sh - 8;
        ctx.fillStyle = isDark ? 'rgba(16, 16, 22, 0.78)' : 'rgba(255, 255, 255, 0.80)';
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);

        ctx.strokeStyle = isDark ? '#e6e6ec' : '#18181e';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        const hist = sim.phiHistory;
        for (let i = 0; i < hist.length; i++) {
            const hx = sx + 3 + (i / (hist.length - 1)) * (sw - 6);
            const hy = sy + sh - 3 - hist[i] * (sh - 12);
            if (i === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
        }
        ctx.stroke();

        ctx.font = '9.5px "Courier New", monospace';
        ctx.fillStyle = isDark ? '#b4b4c0' : '#4a4a56';
        ctx.textAlign = 'left';
        ctx.fillText(`Φ ${sim.phi.toFixed(2)}`, sx + 4, sy + 10);

        if (phiEl) {
            phiEl.textContent = `Φ = ${sim.phi.toFixed(2)}`;
        }
    }

    function updateCursorPos(e) {
        const r = canvas.getBoundingClientRect();
        cursor.x = e.clientX - r.left;
        cursor.y = e.clientY - r.top;
    }

    canvas.addEventListener('pointerdown', (e) => {
        if (cursorMode === 'off') return;
        e.preventDefault();
        updateCursorPos(e);
        cursor.active = true;
        cursor.mode = (e.button === 2 || e.shiftKey)
            ? (cursorMode === 'scatter' ? 'attract' : 'scatter')
            : cursorMode;
        if (window.ditherActivity) {
            window.ditherActivity.pulse(e.clientX, e.clientY, 0.45, 0.2, 0.45);
        }
    });
    canvas.addEventListener('pointermove', (e) => {
        if (cursorMode === 'off') return;
        updateCursorPos(e);
        cursor.active = true;
        if (!e.buttons) cursor.mode = cursorMode;
    });
    canvas.addEventListener('pointerleave', () => { cursor.active = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    presetButtons.forEach(btn => {
        btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
    });

    if (alignSlider) {
        alignSlider.addEventListener('input', () => {
            sim.aliWeight = parseFloat(alignSlider.value);
            currentPreset = '';
            presetButtons.forEach(b => b.classList.remove('active'));
            syncReadouts();
            setCaption(null);
        });
    }
    if (cohSlider) {
        cohSlider.addEventListener('input', () => {
            sim.cohWeight = parseFloat(cohSlider.value);
            currentPreset = '';
            presetButtons.forEach(b => b.classList.remove('active'));
            syncReadouts();
            setCaption(null);
        });
    }
    if (noiseSlider) {
        noiseSlider.addEventListener('input', () => {
            sim.noiseAmp = parseFloat(noiseSlider.value);
            currentPreset = '';
            presetButtons.forEach(b => b.classList.remove('active'));
            syncReadouts();
            setCaption(null);
        });
    }
    if (pauseBtn) {
        pauseBtn.addEventListener('click', () => {
            paused = !paused;
            pauseBtn.textContent = paused ? 'Play' : 'Pause';
            pauseBtn.classList.toggle('active', paused);
        });
    }
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            sim.reset(currentPreset === 'vortex' ? 'vortex' : 'random');
            render(true);
        });
    }
    if (cursorBtn) {
        const modes = ['scatter', 'attract', 'off'];
        const labels = { scatter: 'Scatter', attract: 'Attract', off: 'Off' };
        cursorBtn.addEventListener('click', () => {
            cursorMode = modes[(modes.indexOf(cursorMode) + 1) % modes.length];
            cursor.mode = cursorMode;
            cursorBtn.textContent = `Cursor: ${labels[cursorMode]}`;
        });
    }
    if (trailsBtn) {
        trailsBtn.addEventListener('click', () => {
            showTrails = !showTrails;
            trailsBtn.classList.toggle('active', showTrails);
            render(true);
        });
    }
    if (visionBtn) {
        visionBtn.addEventListener('click', () => {
            showVision = !showVision;
            visionBtn.classList.toggle('active', showVision);
            render(true);
        });
    }

    let intersectionObs = null;
    if (typeof IntersectionObserver !== 'undefined') {
        intersectionObs = new IntersectionObserver((entries) => {
            if (entries[0]) isVisible = entries[0].isIntersecting;
        }, { threshold: 0.02 });
        intersectionObs.observe(canvas);
    }

    function onResize() { render(true); }
    window.addEventListener('resize', onResize);

    loadPreset('murmuration');

    function tick() {
        animId = requestAnimationFrame(tick);
        if (!paused && isVisible) {
            sim.step(cursor);
            render(false);
        }
    }
    animId = requestAnimationFrame(tick);

    const prevCleanup = window.loadTabCleanup;
    window.loadTabCleanup = () => {
        if (animId !== null) { cancelAnimationFrame(animId); animId = null; }
        if (intersectionObs) { intersectionObs.disconnect(); intersectionObs = null; }
        window.removeEventListener('resize', onResize);
        if (typeof prevCleanup === 'function') prevCleanup();
    };
}
