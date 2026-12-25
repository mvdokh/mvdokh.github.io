// ============================================================
// Little Dither Guys — expressive pixel-dithered buddies that
// stroll, sit, wave, and jump on text & inner boxes strictly
// inside the opaque content box (never in the dither bg, Dish,
// or plots). Chase them to make them explode + track catches!
// ============================================================
export function initDitherGuys() {
    const canvas = document.getElementById('dither-guys');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const SCALE = 2;
    const GUY_W = 10 * SCALE; // 20px
    const GUY_H = 12 * SCALE; // 24px
    const GRAVITY = 860;

    // 4 distinct pixel-dithered buddy heads (rows 0..6, 10 cols each)
    const HEADS = [
        [
            '....h.....',
            '...hhh....',
            '..######..',
            '.#e####e#.',
            '.#o####o#.',
            '..#o##o#..',
            '..######..'
        ],
        [
            '..h....h..',
            '..hh..hh..',
            '..######..',
            '.#e####e#.',
            '.#o####o#.',
            '..#o##o#..',
            '..######..'
        ],
        [
            '..h.hh.h..',
            '..hhhhhh..',
            '..######..',
            '.#ee##ee#.',
            '.#oo##oo#.',
            '..#o##o#..',
            '..######..'
        ],
        [
            '...h..h...',
            '....hh....',
            '..######..',
            '.#e####e#.',
            '.#o####o#.',
            '..#o##o#..',
            '..######..'
        ]
    ];

    // Expressive animated lower bodies (rows 7..11, 10 cols each)
    const BODIES = {
        idle0: [
            '.#.#oo#.#.',
            '...####...',
            '...#..#...',
            '...#..#...',
            '..##..##..'
        ],
        idle1: [
            '..##oo##..',
            '.#.####.#.',
            '...#..#...',
            '...#..#...',
            '..##..##..'
        ],
        wave0: [
            '#..#oo#.#.',
            '.#.####...',
            '...#..#...',
            '...#..#...',
            '..##..##..'
        ],
        wave1: [
            '.#.#oo#.#.',
            '#..####...',
            '...#..#...',
            '...#..#...',
            '..##..##..'
        ],
        sit0: [
            '..##oo##..',
            '...####...',
            '..######..',
            '.##....##.',
            '..........'
        ],
        sit1: [
            '..##oo##..',
            '...####...',
            '..######..',
            '..##..##..',
            '....##....'
        ],
        crouch: [
            '..........',
            '.#.#oo#.#.',
            '..######..',
            '..#....#..',
            '.##....##.'
        ],
        walk0: [
            '..##oo##..',
            '.#.####.#.',
            '..#....#..',
            '.#......#.',
            '##......##'
        ],
        walk1: [
            '.#.#oo#.#.',
            '..######..',
            '...#..#...',
            '..#....#..',
            '..##..##..'
        ],
        walk2: [
            '...#oo#...',
            '..######..',
            '....##....',
            '...#..#...',
            '...##.#...'
        ],
        walk3: [
            '.#.#oo#.#.',
            '...####...',
            '..#...#...',
            '.#.....#..',
            '##.....##.'
        ],
        walk4: [
            '..##oo##..',
            '..######..',
            '...#..#...',
            '..#...#...',
            '..##.##...'
        ],
        walk5: [
            '...#oo#...',
            '.#.####.#.',
            '...####...',
            '...#..#...',
            '..##..##..'
        ],
        jump: [
            '#..#oo#..#',
            '.#.####.#.',
            '...#..#...',
            '..##..##..',
            '..........'
        ],
        fall: [
            '##.#oo#.##',
            '...####...',
            '..#....#..',
            '..#....#..',
            '..#....#..'
        ]
    };

    const WALK_FRAMES = ['walk0', 'walk1', 'walk2', 'walk3', 'walk4', 'walk5'];

    const EXCLUDE_SEL = [
        '.canvas-container',
        '#neuralCanvas',
        '.side-panel',
        '.raster-box',
        '#spikeViewCanvas',
        '#popRateCanvas',
        '.neuron-inspector',
        '.voltage-section-body.expanded',
        '#combinedCanvas',
        '#brainContainer',
        '.media-section',
        '.turing-widget',
        '#turingCanvas',
        '.hopfield-widget',
        '#hopfieldGridCanvas',
        '#hopfieldPlotCanvas',
        '.boids-widget',
        '#boidsCanvas',
        'iframe',
        '#neuronPanel.visible'
    ].join(', ');

    const counterBox = document.getElementById('catch-counter');
    const counterNum = document.getElementById('catch-count');
    let caughtCount = 0;

    function bumpCounter() {
        caughtCount++;
        if (counterNum) counterNum.textContent = String(caughtCount);
        if (counterBox) {
            counterBox.classList.remove('pop');
            void counterBox.offsetWidth;
            counterBox.classList.add('pop');
            setTimeout(() => counterBox.classList.remove('pop'), 180);
        }
    }

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let boxBounds = null; // Strictly confines guys inside the opaque .content-box
    let platforms = [];
    let exclusions = [];
    let lastLayoutScan = 0;
    let lastScrollY = window.scrollY || 0;
    let hidden = false;

    // Cursor state
    let ptrPresent = false;
    let mx = -9999, my = -9999;
    let prevMx = -9999, prevMy = -9999;
    let mvx = 0, mvy = 0;
    let lastPtrTime = performance.now();

    // Dither dust, explosion sparks & shockwave squares
    const particles = [];
    const bursts = [];
    const MAX_PARTICLES = 140;
    const DUST_CHARS = ['.', ':', '*', '+', '#', '%'];

    function spawnDust(x, y, count, speed, isAccent) {
        for (let i = 0; i < count; i++) {
            if (particles.length >= MAX_PARTICLES) particles.shift();
            const ang = Math.random() * Math.PI * 2;
            const spd = speed * (0.35 + Math.random() * 0.85);
            const life = 0.28 + Math.random() * 0.36;
            particles.push({
                x, y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 35 * Math.random(),
                life, maxLife: life,
                ch: DUST_CHARS[(Math.random() * DUST_CHARS.length) | 0],
                isPixel: Math.random() < 0.45,
                size: Math.random() < 0.5 ? 2 : 3,
                isAccent: isAccent || Math.random() < 0.45
            });
        }
    }

    function spawnExplosion(x, y) {
        spawnDust(x, y, 22, 175, true);
        bursts.push({ x, y, r: 4, maxR: 34, life: 0.28, maxLife: 0.28 });
        if (window.ditherActivity) {
            window.ditherActivity.pulse(x, y, 0.72, 0.38, 0.36);
        }
    }

    function resize() {
        vw = window.innerWidth;
        vh = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(vw * dpr);
        canvas.height = Math.floor(vh * dpr);
        canvas.style.width = vw + 'px';
        canvas.style.height = vh + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
        scanLayout();
    }

    function isInsideExclusion(x, y, pad = 0) {
        const gx1 = x - GUY_W * 0.48 - pad;
        const gx2 = x + GUY_W * 0.48 + pad;
        const gy1 = y - GUY_H - pad;
        const gy2 = y + pad;
        for (let i = 0; i < exclusions.length; i++) {
            const ex = exclusions[i];
            if (gx2 > ex.left && gx1 < ex.right && gy2 > ex.top && gy1 < ex.bottom) {
                return ex;
            }
        }
        return null;
    }

    function isOutsideBox(x, y) {
        if (!boxBounds) return true;
        return (
            x < boxBounds.left + 10 ||
            x > boxBounds.right - 10 ||
            y < boxBounds.top + GUY_H + 2 ||
            y > boxBounds.bottom - 1
        );
    }

    // Subtract exclusion intervals & clamp strictly inside the full height of .content-box
    function addClippedPlatform(x1, x2, y, kind) {
        if (!boxBounds) return;
        const minY = boxBounds.top + GUY_H + 2;
        const maxY = boxBounds.bottom - 2;
        if (y < minY || y > maxY) return;

        const lo = Math.max(boxBounds.left + 12, x1);
        const hi = Math.min(boxBounds.right - 12, x2);
        if (hi - lo < 34) return;

        let segs = [[lo, hi]];
        for (let i = 0; i < exclusions.length; i++) {
            const ex = exclusions[i];
            if (y > ex.top && (y - GUY_H) < ex.bottom) {
                const next = [];
                for (let s = 0; s < segs.length; s++) {
                    const [a, b] = segs[s];
                    if (b <= ex.left || a >= ex.right) {
                        next.push([a, b]);
                    } else {
                        if (ex.left - a > 34) next.push([a, ex.left]);
                        if (b - ex.right > 34) next.push([ex.right, b]);
                    }
                }
                segs = next;
                if (segs.length === 0) return;
            }
        }
        for (let s = 0; s < segs.length; s++) {
            const [a, b] = segs[s];
            if (b - a >= 34) {
                platforms.push({ x1: a, x2: b, y, kind });
            }
        }
    }

    function addTextLinePlatforms(el) {
        if (!el) return;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
        const range = document.createRange();
        let node;
        while ((node = walker.nextNode())) {
            if (!node.nodeValue || !node.nodeValue.trim()) continue;
            range.selectNodeContents(node);
            const rects = range.getClientRects();
            for (let i = 0; i < rects.length; i++) {
                const r = rects[i];
                if (r.width >= 36 && r.height >= 8) {
                    addClippedPlatform(r.left, r.right, r.top + 1, 'text');
                }
            }
        }
    }

    function scanLayout() {
        exclusions = [];
        platforms = [];
        boxBounds = null;

        const contentBox = document.querySelector('#content .content-box');
        if (!contentBox || contentBox.classList.contains('globe-page')) {
            guys.length = 0;
            return;
        }

        const br = contentBox.getBoundingClientRect();
        if (br.width < 60 || br.height < 60) return;
        boxBounds = {
            left: br.left,
            right: br.right,
            top: br.top,
            bottom: br.bottom,
            width: br.width,
            height: br.height
        };

        // 1. Strict exclusion zones (Dish, Raster, Heatmap, Pop rate, Voltage, 3D brain, Video)
        document.querySelectorAll(EXCLUDE_SEL).forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.width > 4 && r.height > 4) {
                exclusions.push({
                    left: r.left - 12,
                    right: r.right + 12,
                    top: r.top - 12,
                    bottom: r.bottom + 12
                });
            }
        });

        // 2. Interior floor of the opaque content box
        addClippedPlatform(br.left + 12, br.right - 12, br.bottom - 3, 'box');

        // 3. Text lines strictly inside the opaque content box
        const textSelectors = [
            'h1', 'h2', 'h3.theme',
            '.info .intro-title', '.intro-box p', '.info p', '.last-edited',
            '.quote p', '.quote .attribution',
            '.instructions', '.preset-caption', '.live-verdict',
            '.model-info-header', '.model-info-content.expanded p'
        ].join(', ');

        contentBox.querySelectorAll(textSelectors).forEach(el => {
            if (el.closest(EXCLUDE_SEL)) return;
            addTextLinePlatforms(el);
        });

        // 4. Inner box tops (photo, intro box, books, quotes, drawing, model info)
        const innerBoxes = '.photo, .intro-box, .book-card, .quote, .drawing img, .model-info';
        contentBox.querySelectorAll(innerBoxes).forEach(el => {
            if (el.closest(EXCLUDE_SEL)) return;
            const r = el.getBoundingClientRect();
            if (r.width >= 40 && r.height >= 12) {
                addClippedPlatform(r.left + 4, r.right - 4, r.top, 'box');
            }
        });

        // Merge nearly identical platforms
        platforms.sort((a, b) => a.y - b.y || a.x1 - b.x1);
        const merged = [];
        for (let i = 0; i < platforms.length; i++) {
            const p = platforms[i];
            const prev = merged[merged.length - 1];
            if (prev && Math.abs(prev.y - p.y) < 5 && p.x1 <= prev.x2 + 12) {
                prev.x2 = Math.max(prev.x2, p.x2);
            } else {
                merged.push(p);
            }
        }
        platforms = merged;

        const onBrain = !!document.querySelector('#content .brain-page');
        const desiredCount = onBrain
            ? 2
            : Math.min(10, Math.max(4, Math.round(boxBounds.height / 240)));
        while (guys.length < desiredCount && platforms.length > 0) {
            const idx = guys.length;
            guys.push(createGuy(idx, desiredCount));
        }
        while (guys.length > desiredCount) {
            guys.pop();
        }

        // Keep every live guy inside boxBounds & out of exclusions (staying in their own home area)
        for (let i = 0; i < guys.length; i++) {
            const g = guys[i];
            if (g.deadTimer > 0) continue;
            if (isOutsideBox(g.x, g.y) || isInsideExclusion(g.x, g.y, 2)) {
                placeGuyOnSafePlatform(g, false, false, getHomeBand(g, 150));
            }
        }
    }

    function getHomeBand(guy, radius = 150) {
        if (!boxBounds || typeof guy.homeRelY !== 'number') return null;
        const centerY = boxBounds.top + guy.homeRelY;
        return [
            Math.max(boxBounds.top + GUY_H + 2, centerY - radius),
            Math.min(boxBounds.bottom - 2, centerY + radius)
        ];
    }

    function pointToSegDist(px, py, x1, y1, x2, y2) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len2 = dx * dx + dy * dy;
        if (len2 < 0.001) return Math.hypot(px - x1, py - y1);
        let t = ((px - x1) * dx + (py - y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    }

    function pickSafePlatform(avoidX, avoidY, minDist = 140, visibleOnly = true, yBand = null) {
        if (platforms.length === 0 || !boxBounds) return null;
        let best = null;
        let bestScore = -1;
        const candidates = [];
        const bandMin = yBand ? yBand[0] : (visibleOnly ? Math.max(28, boxBounds.top + GUY_H + 2) : boxBounds.top + GUY_H + 2);
        const bandMax = yBand ? yBand[1] : (visibleOnly ? Math.min(vh - 8, boxBounds.bottom - 2) : boxBounds.bottom - 2);

        for (let i = 0; i < platforms.length; i++) {
            const p = platforms[i];
            if (p.y < bandMin || p.y > bandMax) continue;
            for (let f = 0.2; f <= 0.85; f += 0.3) {
                const tx = p.x1 + (p.x2 - p.x1) * f;
                if (isOutsideBox(tx, p.y) || isInsideExclusion(tx, p.y, 4)) continue;
                const d = ptrPresent ? Math.hypot(tx - avoidX, (p.y - 11) - avoidY) : 999;
                if (d >= minDist) candidates.push({ x: tx, y: p.y, plat: p, d });
                if (d > bestScore) {
                    bestScore = d;
                    best = { x: tx, y: p.y, plat: p, d };
                }
            }
        }
        if (candidates.length > 0) {
            const textOnly = candidates.filter(c => c.plat.kind === 'text');
            const pool = (textOnly.length > 0 && Math.random() < 0.78) ? textOnly : candidates;
            return pool[(Math.random() * pool.length) | 0];
        }
        // Fallback across full box if band/visible window had no match
        if (best) return best;
        if (yBand || visibleOnly) return pickSafePlatform(avoidX, avoidY, minDist, false, null);
        return null;
    }

    function placeGuyOnSafePlatform(guy, withEffect, visibleOnly = false, yBand = null) {
        const band = yBand || getHomeBand(guy, 150);
        const spot = pickSafePlatform(mx, my, 150, visibleOnly, band);
        if (!spot) return;
        guy.x = spot.x;
        guy.y = spot.y;
        if (boxBounds && typeof guy.homeRelY !== 'number') {
            guy.homeRelY = spot.y - boxBounds.top;
        }
        guy.dir = Math.random() < 0.5 ? -1 : 1;
        guy.vx = guy.dir * (34 + Math.random() * 18);
        guy.vy = 0;
        guy.onGround = true;
        guy.plat = spot.plat;
        guy.sx = withEffect ? 1.3 : 1;
        guy.sy = withEffect ? 0.72 : 1;
        guy.tilt = 0;
        guy.spin = 0;
        guy.pose = 'walk';
        guy.poseTimer = 0;
        guy.crouchTimer = 0;
        guy.pendingJump = null;
        guy.panicTimer = 0;
        guy.deadTimer = 0;
        guy.spawnGrace = 0.35;
        guy.spawnFlash = withEffect ? 0.25 : 0;
        if (withEffect && guy.y >= -20 && guy.y <= vh + 20) {
            spawnDust(guy.x, guy.y - 10, 9, 75, true);
        }
    }

    function createGuy(idx, totalCount = 4) {
        const g = {
            variant: idx % HEADS.length,
            x: 100, y: 100,
            homeRelY: null,
            homeRadius: 185,
            vx: 40, vy: 0,
            dir: idx % 2 === 0 ? 1 : -1,
            onGround: true,
            plat: null,
            animT: Math.random() * 10,
            pose: 'walk', // 'walk' | 'idle' | 'wave' | 'sit' | 'crouch'
            poseTimer: 0,
            decisionTimer: 1.0 + Math.random() * 2.2,
            crouchTimer: 0,
            pendingJump: null,
            blinkTimer: 1.5 + Math.random() * 3.5,
            blinkDur: 0,
            panicTimer: 0,
            deadTimer: 0,
            spawnGrace: 0.35,
            spawnFlash: 0,
            sx: 1, sy: 1,
            tilt: 0,
            spin: 0
        };
        // Distribute guys evenly from top to bottom of the content box so each stays in its own area
        let band = null;
        if (boxBounds && totalCount > 1) {
            const span = Math.max(80, boxBounds.height - GUY_H - 12);
            const y0 = boxBounds.top + GUY_H + 4 + (idx / totalCount) * span;
            const y1 = boxBounds.top + GUY_H + 4 + ((idx + 1) / totalCount) * span;
            band = [y0, y1];
        }
        placeGuyOnSafePlatform(g, false, false, band);
        return g;
    }

    const guys = [];

    function computeJumpToPlatform(guy, fleeMode) {
        if (platforms.length === 0 || !boxBounds) return null;
        const choices = [];
        const homeY = typeof guy.homeRelY === 'number' ? (boxBounds.top + guy.homeRelY) : guy.y;
        const curHomeDist = Math.abs(guy.y - homeY);
        const maxRoam = fleeMode ? (guy.homeRadius + 85) : guy.homeRadius;

        for (let i = 0; i < platforms.length; i++) {
            const p = platforms[i];
            if (p === guy.plat && !fleeMode) continue;
            const dy = p.y - guy.y;
            if (dy < -180 || dy > 200) continue;

            // Keep guys around their home spawn neighborhood (or guide them back toward it if far)
            const nextHomeDist = Math.abs(p.y - homeY);
            if (nextHomeDist > maxRoam && nextHomeDist >= curHomeDist) continue;

            const targetX = Math.max(p.x1 + 14, Math.min(p.x2 - 14, guy.x + (fleeMode ? guy.dir * 120 : (Math.random() - 0.5) * 200)));
            const dx = targetX - guy.x;
            if (Math.abs(dx) > 250 || Math.hypot(dx, dy) < 24) continue;
            if (isOutsideBox(targetX, p.y) || isInsideExclusion(targetX, p.y, 4)) continue;

            const midX = (guy.x + targetX) * 0.5;
            const midY = Math.min(guy.y, p.y) - 36;
            if (isOutsideBox(midX, midY) || isInsideExclusion(midX, midY, 4)) continue;

            if (fleeMode && ptrPresent) {
                const dCur = Math.hypot(guy.x - mx, (guy.y - 11) - my);
                const dTarget = Math.hypot(targetX - mx, (p.y - 11) - my);
                if (dTarget < dCur + 24) continue;
            }
            choices.push({ p, targetX, dx, dy });
        }
        if (choices.length === 0) return null;
        const pick = fleeMode
            ? choices.sort((a, b) => Math.hypot(b.targetX - mx, b.p.y - my) - Math.hypot(a.targetX - mx, a.p.y - my))[0]
            : choices[(Math.random() * choices.length) | 0];

        const flightT = Math.max(0.32, Math.min(0.68, Math.hypot(pick.dx, pick.dy) / (fleeMode ? 330 : 210)));
        const vx = Math.max(-280, Math.min(280, pick.dx / flightT));
        const vy = Math.max(-460, Math.min(-185, (pick.dy - 0.5 * GRAVITY * flightT * flightT) / flightT));
        return { vx, vy, doFlip: Math.abs(pick.dx) > 95 && Math.random() < 0.45 };
    }

    function launchJump(g, jump) {
        g.vx = jump.vx;
        g.vy = jump.vy;
        g.dir = jump.vx >= 0 ? 1 : -1;
        g.onGround = false;
        g.plat = null;
        g.pose = 'walk';
        g.poseTimer = 0;
        g.sx = 0.80;
        g.sy = 1.24;
        g.spin = jump.doFlip ? (g.dir * Math.PI * 2) : 0;
        spawnDust(g.x, g.y, 5, 58, false);
    }

    function checkCatchAndFlee(g, dt) {
        if (!ptrPresent || g.deadTimer > 0) return;
        const gx = g.x;
        const gy = g.y - GUY_H * 0.5;
        const dNow = Math.hypot(gx - mx, gy - my);
        const dSeg = pointToSegDist(gx, gy, prevMx, prevMy, mx, my);

        // Caught! Cursor touched the little guy -> explode + increment counter!
        if (g.spawnGrace <= 0 && (dNow < 16 || dSeg < 14)) {
            spawnExplosion(gx, gy);
            bumpCounter();
            g.deadTimer = 1.25 + Math.random() * 1.15;
            g.panicTimer = 0;
            return;
        }

        // Playful agile flee when cursor gets close (fast enough to be fun, still catchable!)
        if (dNow < 118) {
            const wasCalm = g.panicTimer <= 0;
            g.panicTimer = 0.65;
            g.pose = 'walk';
            g.poseTimer = 0;
            g.crouchTimer = 0;
            g.pendingJump = null;

            const awayDir = gx >= mx ? 1 : -1;
            g.dir = awayDir;
            if (g.onGround) {
                const fleeSpeed = 148;
                g.vx += (awayDir * fleeSpeed - g.vx) * Math.min(1, dt * 10);
                // Hop away if just startled or near an edge/wall
                const nearEdge = g.plat && ((awayDir < 0 && g.x < g.plat.x1 + 22) || (awayDir > 0 && g.x > g.plat.x2 - 22));
                if ((wasCalm && dNow < 76) || nearEdge) {
                    const j = computeJumpToPlatform(g, true);
                    if (j) {
                        launchJump(g, j);
                    } else {
                        launchJump(g, { vx: awayDir * 155, vy: -295, doFlip: false });
                    }
                }
            }
        }
    }

    window.addEventListener('pointermove', (e) => {
        const now = performance.now();
        const dt = Math.max(0.004, (now - lastPtrTime) / 1000);
        lastPtrTime = now;
        if (!ptrPresent) {
            prevMx = e.clientX;
            prevMy = e.clientY;
        } else {
            prevMx = mx;
            prevMy = my;
        }
        mx = e.clientX;
        my = e.clientY;
        mvx = mvx * 0.5 + Math.max(-2200, Math.min(2200, (mx - prevMx) / dt)) * 0.5;
        mvy = mvy * 0.5 + Math.max(-2200, Math.min(2200, (my - prevMy) / dt)) * 0.5;
        ptrPresent = true;

        for (let i = 0; i < guys.length; i++) {
            checkCatchAndFlee(guys[i], 0.016);
        }
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
        ptrPresent = false;
        mx = -9999;
        my = -9999;
        mvx = 0;
        mvy = 0;
    });

    window.addEventListener('scroll', () => {
        const y = window.scrollY || 0;
        const dy = y - lastScrollY;
        lastScrollY = y;
        for (let i = 0; i < guys.length; i++) guys[i].y -= dy;
        for (let i = 0; i < particles.length; i++) particles[i].y -= dy;
        for (let i = 0; i < bursts.length; i++) bursts[i].y -= dy;
        scanLayout();
    }, { passive: true });

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
        hidden = document.hidden;
        if (!hidden) lastFrame = performance.now();
    });

    window.ditherGuys = {
        refreshLayout() {
            scanLayout();
        },
        onTabChange() {
            setTimeout(() => {
                guys.length = 0;
                scanLayout();
                // Trigger subtle materialize flash on the newly distributed guys
                for (let i = 0; i < guys.length; i++) {
                    guys[i].spawnFlash = 0.22;
                    if (guys[i].y >= 0 && guys[i].y <= vh) {
                        spawnDust(guys[i].x, guys[i].y - 10, 7, 65, true);
                    }
                }
            }, 90);
        }
    };

    function drawGuy(g, isDark, accentCSS, fgCSS, eyeCSS) {
        if (g.deadTimer > 0) return;
        if (g.y < -40 || g.y > vh + 40) return;
        if (g.spawnFlash > 0 && Math.floor(g.spawnFlash * 42) % 2 === 1) return;

        const head = HEADS[g.variant];
        let body;
        let bobY = 0;
        if (g.crouchTimer > 0) {
            body = BODIES.crouch;
        } else if (!g.onGround) {
            body = g.vy < 40 ? BODIES.jump : BODIES.fall;
        } else if (g.pose === 'sit') {
            body = Math.floor(g.animT * 3.5) % 2 === 0 ? BODIES.sit0 : BODIES.sit1;
            bobY = 2;
        } else if (g.pose === 'wave') {
            body = Math.floor(g.animT * 7) % 2 === 0 ? BODIES.wave0 : BODIES.wave1;
            bobY = Math.sin(g.animT * 7) * 0.8;
        } else if (g.pose === 'idle' || Math.abs(g.vx) < 8) {
            body = Math.floor(g.animT * 2.8) % 2 === 0 ? BODIES.idle0 : BODIES.idle1;
            bobY = Math.sin(g.animT * 4.5) * 0.9;
        } else {
            const fps = g.panicTimer > 0 ? 18 : 9;
            const idx = Math.floor(g.animT * fps) % WALK_FRAMES.length;
            body = BODIES[WALK_FRAMES[idx]];
            bobY = -Math.abs(Math.sin(g.animT * fps * 0.52)) * 2.2;
        }

        // Grounded contact shadow directly at feet
        if (g.onGround) {
            ctx.fillStyle = isDark ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.18)';
            const sw = Math.round((GUY_W - 6) * g.sx);
            ctx.fillRect(Math.round(g.x - sw * 0.5), Math.round(g.y) - 1, sw, 2);
        }

        const blinking = g.blinkDur > 0 && g.panicTimer <= 0;
        const flip = g.dir < 0;
        // Subtle headgear secondary-motion sway
        const hatShift = g.onGround ? (Math.abs(g.vx) > 20 ? -g.dir * (Math.sin(g.animT * 10) > 0 ? 1 : 0) : 0) : 0;

        ctx.save();
        // Pivot from feet for juicy squash/stretch & natural waddle tilt
        ctx.translate(Math.round(g.x), Math.round(g.y + bobY));
        if (Math.abs(g.spin) > 0.01) {
            ctx.translate(0, -GUY_H * 0.5);
            ctx.rotate(g.spin);
            ctx.translate(0, GUY_H * 0.5);
        } else {
            ctx.rotate(g.tilt);
        }
        ctx.scale(g.sx, g.sy);

        const ox = -GUY_W * 0.5;
        const oy = -GUY_H;

        for (let r = 0; r < 12; r++) {
            const rowStr = r < 7 ? head[r] : body[r - 7];
            const rowOffset = r < 2 ? hatShift : 0;
            for (let c = 0; c < 10; c++) {
                const ch = rowStr[flip ? 9 - c : c];
                if (ch === '.') continue;
                if (ch === 'e') {
                    ctx.fillStyle = blinking ? fgCSS : eyeCSS;
                } else if (ch === 'o') {
                    ctx.fillStyle = ((r + c) & 1) === 0 ? accentCSS : fgCSS;
                } else if (ch === 'h') {
                    ctx.fillStyle = accentCSS;
                } else {
                    ctx.fillStyle = fgCSS;
                }
                ctx.fillRect(ox + (c + rowOffset) * SCALE, oy + r * SCALE, SCALE, SCALE);
            }
        }

        // Tiny pixel "!" above head when fleeing
        if (g.panicTimer > 0) {
            ctx.fillStyle = accentCSS;
            ctx.fillRect(-1, oy - 9, 2, 5);
            ctx.fillRect(-1, oy - 3, 2, 2);
        }

        ctx.restore();
    }

    let lastFrame = performance.now();
    function tick(now) {
        requestAnimationFrame(tick);
        if (hidden) return;

        const dt = Math.min(0.04, Math.max(0.001, (now - lastFrame) / 1000));
        lastFrame = now;

        if (now - lastLayoutScan > 450) {
            lastLayoutScan = now;
            scanLayout();
        }

        mvx *= Math.pow(0.01, dt);
        mvy *= Math.pow(0.01, dt);

        for (let i = 0; i < guys.length; i++) {
            const g = guys[i];
            g.animT += dt;

            // Handle respawn after explosion (respawn right back in their home area)
            if (g.deadTimer > 0) {
                g.deadTimer -= dt;
                if (g.deadTimer <= 0 && boxBounds && platforms.length > 0) {
                    placeGuyOnSafePlatform(g, true, false, getHomeBand(g, 140));
                }
                continue;
            }

            if (g.panicTimer > 0) g.panicTimer = Math.max(0, g.panicTimer - dt);
            if (g.spawnGrace > 0) g.spawnGrace = Math.max(0, g.spawnGrace - dt);
            if (g.spawnFlash > 0) g.spawnFlash = Math.max(0, g.spawnFlash - dt);

            // Spring squash & stretch smoothly back to (1, 1)
            const spring = Math.min(1, dt * 13);
            g.sx += (1 - g.sx) * spring;
            g.sy += (1 - g.sy) * spring;

            // Natural eye blinking
            g.blinkTimer -= dt;
            if (g.blinkTimer <= 0) {
                g.blinkDur = 0.13;
                g.blinkTimer = 2.0 + Math.random() * 3.8;
            }
            if (g.blinkDur > 0) g.blinkDur = Math.max(0, g.blinkDur - dt);

            // Cursor catch & flee logic
            checkCatchAndFlee(g, dt);
            if (g.deadTimer > 0) continue;

            // Jump anticipation crouch -> launch
            if (g.crouchTimer > 0) {
                g.crouchTimer -= dt;
                g.vx *= Math.pow(0.001, dt);
                g.sx = 1.24;
                g.sy = 0.78;
                if (g.crouchTimer <= 0) {
                    const jump = g.pendingJump || { vx: g.dir * 55, vy: -245, doFlip: false };
                    g.pendingJump = null;
                    launchJump(g, jump);
                }
                continue;
            }

            // Expressive autonomous decisions when calm on ground
            if (g.onGround && g.panicTimer <= 0) {
                if (g.poseTimer > 0) {
                    g.poseTimer -= dt;
                    g.vx *= Math.pow(0.001, dt);
                    if (g.poseTimer <= 0) {
                        g.pose = 'walk';
                        g.dir = Math.random() < 0.5 ? -1 : 1;
                        g.vx = g.dir * (34 + Math.random() * 20);
                    }
                } else {
                    g.decisionTimer -= dt;
                    if (g.decisionTimer <= 0) {
                        g.decisionTimer = 1.2 + Math.random() * 2.4;
                        const roll = Math.random();
                        if (roll < 0.34) {
                            // Anticipate crouch -> jump to another text line or box edge
                            const j = computeJumpToPlatform(g, false);
                            if (j) {
                                g.crouchTimer = 0.13;
                                g.pendingJump = j;
                            }
                        } else if (roll < 0.52) {
                            // Sit down on the text and kick feet!
                            g.pose = 'sit';
                            g.poseTimer = 1.4 + Math.random() * 1.8;
                            g.vx = 0;
                        } else if (roll < 0.68) {
                            // Stop and wave!
                            g.pose = 'wave';
                            g.poseTimer = 1.0 + Math.random() * 1.1;
                            g.vx = 0;
                        } else if (roll < 0.80) {
                            // Cute little happy bounce-hop
                            g.crouchTimer = 0.10;
                            g.pendingJump = { vx: g.dir * (35 + Math.random() * 25), vy: -215 - Math.random() * 55, doFlip: false };
                        } else if (roll < 0.90) {
                            g.pose = 'idle';
                            g.poseTimer = 0.8 + Math.random() * 1.1;
                            g.vx = 0;
                        } else {
                            g.dir = -g.dir;
                            g.vx = g.dir * (34 + Math.random() * 20);
                        }
                    }
                }
            }

            // Smooth expressive lean & mid-air somersault
            if (g.onGround) {
                g.spin = 0;
                const targetTilt = Math.abs(g.vx) > 10
                    ? (g.panicTimer > 0 ? g.dir * 0.14 : Math.sin(g.animT * 9.5) * 0.085)
                    : (g.pose === 'wave' ? Math.sin(g.animT * 7) * 0.06 : 0);
                g.tilt += (targetTilt - g.tilt) * Math.min(1, dt * 14);
            } else {
                const targetTilt = Math.max(-0.24, Math.min(0.24, g.vx * 0.0009));
                g.tilt += (targetTilt - g.tilt) * Math.min(1, dt * 10);
                if (Math.abs(g.spin) > 0.05) {
                    g.spin *= Math.pow(0.015, dt);
                } else {
                    g.spin = 0;
                }
            }

            // Physics integration
            const prevX = g.x;
            const prevY = g.y;

            if (g.onGround) {
                g.x += g.vx * dt;
                // Ease back to chill walk speed after fleeing
                if (g.panicTimer <= 0 && Math.abs(g.vx) > 56) {
                    g.vx *= Math.pow(0.08, dt);
                }
                if (!g.plat || g.x < g.plat.x1 + 4 || g.x > g.plat.x2 - 4 || Math.abs(g.y - g.plat.y) > 8) {
                    const j = computeJumpToPlatform(g, g.panicTimer > 0);
                    if (j && Math.random() < (g.panicTimer > 0 ? 0.85 : 0.45)) {
                        launchJump(g, j);
                    } else if (g.plat) {
                        g.x = Math.max(g.plat.x1 + 6, Math.min(g.plat.x2 - 6, g.x));
                        g.dir = -g.dir;
                        g.vx = g.dir * (g.panicTimer > 0 ? 135 : (34 + Math.random() * 18));
                    } else {
                        g.onGround = false;
                    }
                }
            } else {
                g.vy += GRAVITY * dt;
                g.x += g.vx * dt;
                g.y += g.vy * dt;

                // Land on any valid platform crossed downward
                if (g.vy > 0) {
                    for (let pIdx = 0; pIdx < platforms.length; pIdx++) {
                        const p = platforms[pIdx];
                        if (prevY <= p.y + 4 && g.y >= p.y && g.x >= p.x1 && g.x <= p.x2) {
                            if (!isInsideExclusion(g.x, p.y, 2)) {
                                g.y = p.y;
                                g.vy = 0;
                                g.onGround = true;
                                g.plat = p;
                                g.sx = 1.28;
                                g.sy = 0.74;
                                g.spin = 0;
                                if (Math.abs(g.vx) < 25) {
                                    g.vx = g.dir * (34 + Math.random() * 18);
                                }
                                spawnDust(g.x, g.y, 4, 48, false);
                                break;
                            }
                        }
                    }
                }
            }

            // Hard containment strictly inside the opaque .content-box (NEVER enter dither bg!)
            if (boxBounds) {
                const minX = boxBounds.left + 12;
                const maxX = boxBounds.right - 12;
                const minY = boxBounds.top + GUY_H + 2;
                const maxY = boxBounds.bottom - 2;
                if (g.x < minX) { g.x = minX; g.vx = Math.abs(g.vx) * 0.75; g.dir = 1; }
                if (g.x > maxX) { g.x = maxX; g.vx = -Math.abs(g.vx) * 0.75; g.dir = -1; }
                if (g.y < minY) { g.y = minY; g.vy = Math.abs(g.vy) * 0.25; }
                if (g.y > maxY) {
                    g.y = maxY;
                    g.vy = 0;
                    g.onGround = true;
                    g.sx = 1.24;
                    g.sy = 0.78;
                    g.plat = platforms.find(p => Math.abs(p.y - maxY) < 6 && g.x >= p.x1 && g.x <= p.x2) || null;
                }
            }

            // Hard exclusion barrier (NEVER enter the Dish or any plot!)
            const hitEx = isInsideExclusion(g.x, g.y, 0);
            if (hitEx) {
                if (prevY <= hitEx.top) {
                    g.y = hitEx.top;
                    g.vy = -220;
                    g.onGround = false;
                    g.plat = null;
                } else if (prevX <= hitEx.left) {
                    g.x = hitEx.left - GUY_W * 0.5;
                    g.vx = -Math.abs(g.vx || 80);
                    g.dir = -1;
                } else if (prevX >= hitEx.right) {
                    g.x = hitEx.right + GUY_W * 0.5;
                    g.vx = Math.abs(g.vx || 80);
                    g.dir = 1;
                } else {
                    placeGuyOnSafePlatform(g, false);
                }
                if (isInsideExclusion(g.x, g.y, 0) || isOutsideBox(g.x, g.y)) {
                    placeGuyOnSafePlatform(g, false);
                }
            }

            // Running dust specks
            if (g.onGround && Math.abs(g.vx) > 60 && Math.random() < (g.panicTimer > 0 ? 0.38 : 0.10)) {
                spawnDust(g.x - g.dir * 6, g.y - 1, 1, 28, g.panicTimer > 0);
            }
        }

        // Update particles & explosion bursts
        for (let i = particles.length - 1; i >= 0; i--) {
            const pt = particles[i];
            pt.vy += 240 * dt;
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.life -= dt;
            if (pt.life <= 0) particles.splice(i, 1);
        }
        for (let i = bursts.length - 1; i >= 0; i--) {
            const b = bursts[i];
            b.r += (b.maxR - b.r) * Math.min(1, dt * 14);
            b.life -= dt;
            if (b.life <= 0) bursts.splice(i, 1);
        }

        // Render strictly clipped to the opaque .content-box
        ctx.clearRect(0, 0, vw, vh);
        if (!boxBounds) return;

        const isDark = document.body.classList.contains('dark-mode');
        const theme = window.ditherTheme;
        const accentTrip = theme ? (isDark ? theme.dark[2] : theme.light[3]) : [249, 115, 22];
        const accentCSS = `rgb(${accentTrip[0]},${accentTrip[1]},${accentTrip[2]})`;
        const fgCSS = isDark ? '#f4f4f6' : '#141418';
        const eyeCSS = isDark ? '#111114' : '#ffffff';

        ctx.save();
        const clipTop = Math.max(0, boxBounds.top);
        const clipBottom = Math.min(vh, boxBounds.bottom);
        if (clipBottom <= clipTop) {
            ctx.restore();
            return;
        }
        ctx.beginPath();
        ctx.rect(boxBounds.left, clipTop, boxBounds.width, clipBottom - clipTop);
        ctx.clip();

        // Square explosion shockwaves
        for (let i = 0; i < bursts.length; i++) {
            const b = bursts[i];
            const a = Math.max(0, b.life / b.maxLife);
            ctx.globalAlpha = a * 0.85;
            ctx.strokeStyle = accentCSS;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(Math.round(b.x - b.r), Math.round(b.y - b.r), Math.round(b.r * 2), Math.round(b.r * 2));
        }

        // Dither particles (mix of crisp pixels & ASCII specks)
        ctx.font = 'bold 8px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < particles.length; i++) {
            const pt = particles[i];
            const a = Math.max(0, pt.life / pt.maxLife);
            ctx.globalAlpha = a * 0.92;
            ctx.fillStyle = pt.isAccent ? accentCSS : fgCSS;
            if (pt.isPixel) {
                ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
            } else {
                ctx.fillText(pt.ch, Math.round(pt.x), Math.round(pt.y));
            }
        }
        ctx.globalAlpha = 1;

        // All little dither guys
        for (let i = 0; i < guys.length; i++) {
            drawGuy(guys[i], isDark, accentCSS, fgCSS, eyeCSS);
        }

        ctx.restore();

        prevMx = mx;
        prevMy = my;
    }

    resize();
    requestAnimationFrame(tick);
}
