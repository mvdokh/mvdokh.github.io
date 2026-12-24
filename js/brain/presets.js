// Teaching circuit presets and bounding-box Dish centering

import { Neuron, Connection } from './neuron.js';

export function centerCircuit(neurons, W, H) {
    if (neurons.length === 0) return;
    const padX = 36;
    const padTop = 32;
    const padBottom = 40; // extra room for cell labels underneath circles
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    neurons.forEach(n => {
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
    });
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const availW = Math.max(80, W - padX * 2);
    const availH = Math.max(80, H - padTop - padBottom);
    const scale = Math.min(
        1,
        spanX > 0 ? availW / spanX : 1,
        spanY > 0 ? availH / spanY : 1
    );
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    const targetX = W / 2;
    const targetY = (padTop + (H - padBottom)) / 2;
    neurons.forEach(n => {
        n.x = targetX + (n.x - midX) * scale;
        n.y = targetY + (n.y - midY) * scale;
    });
}

// Populates `neurons` and `connections` for the named preset and returns { caption, noiseOn }
export function buildPreset(name, neurons, connections, W, H) {
    const cx = W / 2;
    const cy = H / 2;
    let caption = '';
    let noiseOn = false;

    function addNeuron(x, y, type, isE, tonic, label) {
        const n = new Neuron(x, y, type);
        n.isExcitatory = isE;
        n.tonicInput = tonic;
        n.label = label;
        neurons.push(n);
        return n;
    }

    if (name === 'balanced') {
        const exc = [], inh = [];
        for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
            exc.push(addNeuron(
                cx + Math.cos(ang) * Math.min(150, W * 0.28),
                cy + Math.sin(ang) * Math.min(115, H * 0.32),
                i % 5 === 0 ? 'CH' : 'RS', true, 3.5 + (i % 4) * 0.4, `E${i + 1}`
            ));
        }
        for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2 + 0.3;
            inh.push(addNeuron(
                cx + Math.cos(ang) * 48,
                cy + Math.sin(ang) * 38,
                'FS', false, 1.8, `I${i + 1}`
            ));
        }
        // Structured sparse E→E ring + shortcuts
        for (let i = 0; i < exc.length; i++) {
            connections.push(new Connection(exc[i], exc[(i + 1) % exc.length], 0.55));
            connections.push(new Connection(exc[i], exc[(i + 2) % exc.length], 0.4));
            if (i % 3 === 0) {
                connections.push(new Connection(exc[i], exc[(i + 5) % exc.length], 0.5));
            }
        }
        // E→I and I→E dense enough for balance
        exc.forEach((e, i) => {
            const iA = inh[i % inh.length];
            const iB = inh[(i + 1) % inh.length];
            connections.push(new Connection(e, iA, 0.75));
            connections.push(new Connection(e, iB, 0.45));
            connections.push(new Connection(iA, e, 1.15));
            connections.push(new Connection(iB, e, 0.7));
        });
        inh.forEach((a, i) => {
            connections.push(new Connection(a, inh[(i + 1) % inh.length], 0.5));
        });
        noiseOn = true;
        caption = 'Balanced E/I (16) — cortex-like recurrent circuit + noise → irregular population spikes';
    } else if (name === 'assemblies') {
        const A = [], B = [];
        // Group A1–A5 then B1–B5 so each assembly forms a contiguous band on the raster
        for (let i = 0; i < 5; i++) {
            A.push(addNeuron(cx - 140, cy - 90 + i * 42, 'RS', true, 14.5 + (i === 0 ? 0.3 : 0), `A${i + 1}`));
        }
        for (let i = 0; i < 5; i++) {
            B.push(addNeuron(cx + 140, cy - 90 + i * 42, 'RS', true, 14.5 + (i === 2 ? 0.3 : 0), `B${i + 1}`));
        }
        // Slow adaptation lets each ignited assembly reverberate at ~70 Hz before stochastically switching
        [...A, ...B].forEach(n => {
            n.a = 0.0001;
            n.b = 0.25;
            n.c = -65;
            n.d = 0.065;
            n.u = n.b * n.v;
        });
        const iA = addNeuron(cx - 52, cy, 'FS', false, 0.5, 'Ia');
        const iB = addNeuron(cx + 52, cy, 'FS', false, 0.5, 'Ib');
        const x1 = addNeuron(cx, cy - 82, 'RS', true, 1.5, 'X1');
        const x2 = addNeuron(cx, cy + 82, 'RS', true, 1.5, 'X2');
        // Within-assembly recurrence + competitive cross-inhibition
        for (let i = 0; i < 5; i++) {
            for (let j = 0; j < 5; j++) {
                if (i !== j) {
                    connections.push(new Connection(A[i], A[j], 0.04));
                    connections.push(new Connection(B[i], B[j], 0.04));
                }
            }
            connections.push(new Connection(A[i], iB, 0.7));
            connections.push(new Connection(iB, B[i], 3.4));
            connections.push(new Connection(B[i], iA, 0.7));
            connections.push(new Connection(iA, A[i], 3.4));
        }
        connections.push(new Connection(iA, iB, 1.0));
        connections.push(new Connection(iB, iA, 1.0));
        // Weak cross-talk via bridge relays
        connections.push(new Connection(A[0], x1, 0.14));
        connections.push(new Connection(x1, B[0], 0.14));
        connections.push(new Connection(B[2], x2, 0.14));
        connections.push(new Connection(x2, A[2], 0.14));
        // Ignite Assembly A initially while holding B quiet
        A.forEach(a => {
            a.v = -52;
            a.synX = 6;
        });
        B.forEach(b => {
            b.v = -75;
            b.u = b.b * b.v;
            b.synG = -25;
        });
        noiseOn = true;
        caption = 'Assemblies (14) — two recurrent groups; watch which assembly lights the raster';
    } else if (name === 'ping') {
        const pyr = [], intn = [];
        for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2;
            pyr.push(addNeuron(cx + Math.cos(ang) * 130, cy + Math.sin(ang) * 95, 'RS', true, 11 + (i % 3) * 0.3, `P${i + 1}`));
        }
        for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2 + 0.4;
            intn.push(addNeuron(cx + Math.cos(ang) * 50, cy + Math.sin(ang) * 40, 'FS', false, 0.5, `I${i + 1}`));
        }
        // Global P→I convergence and I→P inhibitory reset create sharp synchronous PING stripes
        pyr.forEach((p, i) => {
            intn.forEach(ii => {
                connections.push(new Connection(p, ii, 0.5));
                connections.push(new Connection(ii, p, 0.85));
            });
            connections.push(new Connection(p, pyr[(i + 1) % pyr.length], 0.25));
        });
        intn.forEach((a, i) => {
            connections.push(new Connection(a, intn[(i + 1) % intn.length], 0.35));
        });
        noiseOn = true;
        caption = 'PING (12) — E drives I, I resets E → rhythmic population pulses on the raster';
    } else if (name === 'ei-feedback') {
        const ePool = [];
        for (let i = 0; i < 5; i++) {
            ePool.push(addNeuron(cx - 140 + (i % 3) * 55, cy - 70 + Math.floor(i / 3) * 70, i === 2 ? 'CH' : 'RS', true, 6 + i * 0.4, `E${i + 1}`));
        }
        const i1 = addNeuron(cx + 90, cy - 50, 'FS', false, 2, 'I1');
        const i2 = addNeuron(cx + 120, cy + 40, 'FS', false, 1.5, 'I2');
        const e6 = addNeuron(cx + 20, cy + 100, 'RS', true, 5, 'E6');
        ePool.forEach((e, i) => {
            connections.push(new Connection(e, i % 2 === 0 ? i1 : i2, 1.0));
            connections.push(new Connection(i1, e, 1.2));
            if (i > 0) connections.push(new Connection(ePool[i - 1], e, 0.55));
        });
        connections.push(new Connection(ePool[2], e6, 0.8));
        connections.push(new Connection(e6, i2, 1.0));
        connections.push(new Connection(i2, e6, 1.3));
        connections.push(new Connection(i2, ePool[3], 1.0));
        caption = 'E→I feedback (8) — excitation recruits inhibition that brakes the same pools';
    } else if (name === 'wta') {
        const ring = [];
        for (let i = 0; i < 9; i++) {
            const ang = -Math.PI / 2 + (i / 9) * Math.PI * 2;
            const pw = Math.floor(i / 3);
            // 3 competing 3-cell pathways; Pathway 2 (E4–E6) has strongest drive and silences the other two
            const drive = (pw === 1 ? 16 : (pw === 2 ? 7.0 : 6.5)) + (i % 3) * 0.2;
            ring.push(addNeuron(
                cx + Math.cos(ang) * 135,
                cy + Math.sin(ang) * 100,
                'RS', true, drive, `E${i + 1}`
            ));
        }
        const inh = [0, 1, 2].map(pw => {
            const midAng = -Math.PI / 2 + ((pw * 3 + 1) / 9) * Math.PI * 2;
            return addNeuron(
                cx + Math.cos(midAng) * 48,
                cy + Math.sin(midAng) * 38,
                'FS', false, 0.5, `I${pw + 1}`
            );
        });
        // Lateral inhibition: each pathway drives the rival pathways' I cells, crushing weaker competitors
        for (let pw = 0; pw < 3; pw++) {
            const group = [ring[pw * 3], ring[pw * 3 + 1], ring[pw * 3 + 2]];
            group.forEach(e => {
                connections.push(new Connection(inh[pw], e, 3.5));
                for (let other = 0; other < 3; other++) {
                    if (other !== pw) connections.push(new Connection(e, inh[other], 1.0));
                }
            });
        }
        caption = 'Winner-take-all (12) — 9 E compete through 3 shared I; one pathway dominates';
    } else if (name === 'cpg') {
        const A = [
            addNeuron(cx - 150, cy - 60, 'IB', true, 18, 'A1'),
            addNeuron(cx - 150, cy, 'IB', true, 17.8, 'A2'),
            addNeuron(cx - 150, cy + 60, 'IB', true, 17.6, 'A3')
        ];
        const B = [
            addNeuron(cx + 150, cy - 60, 'IB', true, 18, 'B1'),
            addNeuron(cx + 150, cy, 'IB', true, 17.8, 'B2'),
            addNeuron(cx + 150, cy + 60, 'IB', true, 17.6, 'B3')
        ];
        // Slow spike-frequency adaptation & post-inhibitory rebound for clean alternating bursts
        [...A, ...B].forEach(n => {
            n.a = 0.0011;
            n.b = 0.25;
            n.c = -65;
            n.d = 0.15;
            n.u = n.b * n.v;
        });
        const ia1 = addNeuron(cx - 45, cy - 35, 'FS', false, 0.5, 'Ia1');
        const ia2 = addNeuron(cx - 45, cy + 35, 'FS', false, 0.5, 'Ia2');
        const ib1 = addNeuron(cx + 45, cy - 35, 'FS', false, 0.5, 'Ib1');
        const ib2 = addNeuron(cx + 45, cy + 35, 'FS', false, 0.5, 'Ib2');
        A.forEach(a => {
            connections.push(new Connection(a, ib1, 0.65));
            connections.push(new Connection(a, ib2, 0.49));
            connections.push(new Connection(ia1, a, 3.5));
            connections.push(new Connection(ia2, a, 2.6));
        });
        B.forEach(b => {
            connections.push(new Connection(b, ia1, 0.65));
            connections.push(new Connection(b, ia2, 0.49));
            connections.push(new Connection(ib1, b, 3.5));
            connections.push(new Connection(ib2, b, 2.6));
        });
        // Reciprocal cross-inhibition between interneuron pools
        connections.push(new Connection(ia1, ib1, 1.0));
        connections.push(new Connection(ia1, ib2, 0.7));
        connections.push(new Connection(ia2, ib1, 0.7));
        connections.push(new Connection(ia2, ib2, 1.0));
        connections.push(new Connection(ib1, ia1, 1.0));
        connections.push(new Connection(ib1, ia2, 0.7));
        connections.push(new Connection(ib2, ia1, 0.7));
        connections.push(new Connection(ib2, ia2, 1.0));
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                if (i !== j) {
                    connections.push(new Connection(A[i], A[j], 0.14));
                    connections.push(new Connection(B[i], B[j], 0.14));
                }
            }
        }
        // Break initial symmetry so half-center A bursts first while B is held silent
        A.forEach((a, i) => {
            a.v = -50 + i * 2;
            a.synX = 8;
        });
        B.forEach(b => {
            b.v = -75;
            b.u = b.b * b.v;
            b.synG = -25;
        });
        caption = 'CPG (10) — two half-centers alternate bursts via crossed inhibition';
    } else if (name === 'synfire') {
        const layers = [[], [], [], []];
        for (let L = 0; L < 4; L++) {
            for (let i = 0; i < 3; i++) {
                layers[L].push(addNeuron(
                    W * 0.14 + L * W * 0.22,
                    H * 0.28 + i * H * 0.2,
                    'RS', true, L === 0 ? 7.5 : 0.5, `L${L + 1}.${i + 1}`
                ));
            }
        }
        for (let L = 0; L < 3; L++) {
            layers[L].forEach(src => {
                layers[L + 1].forEach(dst => {
                    connections.push(new Connection(src, dst, 0.36));
                });
            });
        }
        caption = 'Synfire chain (12) — spike packet propagates L1→L2→L3→L4';
    } else if (name === 'layers') {
        const L1 = [], L2 = [], L3 = [], inh = [];
        for (let i = 0; i < 5; i++) {
            L1.push(addNeuron(W * 0.14, H * 0.14 + i * H * 0.16, 'RS', true, 7.5 + (i === 1 ? 2 : 0), `S${i + 1}`));
        }
        for (let i = 0; i < 4; i++) {
            L2.push(addNeuron(W * 0.42, H * 0.2 + i * H * 0.17, 'RS', true, 1, `M${i + 1}`));
        }
        for (let i = 0; i < 3; i++) {
            L3.push(addNeuron(W * 0.72, H * 0.25 + i * H * 0.2, 'RS', true, 0.5, `O${i + 1}`));
        }
        inh.push(addNeuron(W * 0.88, H * 0.35, 'FS', false, 1, 'I1'));
        inh.push(addNeuron(W * 0.88, H * 0.6, 'FS', false, 1, 'I2'));
        L1.forEach((s, i) => {
            L2.forEach((m, j) => {
                if (Math.abs(i - j) <= 1) connections.push(new Connection(s, m, 0.85));
            });
        });
        L2.forEach((m, i) => {
            connections.push(new Connection(m, L3[Math.min(i, 2)], 0.95));
            connections.push(new Connection(m, inh[i % 2], 0.5));
        });
        // Output recruits I1/I2 for genuine feedback inhibition onto L3
        L3.forEach((o, i) => {
            connections.push(new Connection(o, inh[i % 2], 0.75));
        });
        inh.forEach(ii => {
            L3.forEach(o => connections.push(new Connection(ii, o, 1.3)));
        });
        caption = 'Feedforward (14) — sensory→middle→output with feedback inhibition';
    } else if (name === 'grid') {
        const grid = [];
        const cols = 4, rows = 4;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const isInh = (r + c) % 3 === 0;
                grid.push(addNeuron(
                    W * 0.2 + c * W * 0.2,
                    H * 0.18 + r * H * 0.2,
                    isInh ? 'FS' : 'RS',
                    !isInh,
                    isInh ? 1.5 : 5 + ((r + c) % 2),
                    isInh ? `I${r}${c}` : `E${r}${c}`
                ));
            }
        }
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const idx = r * cols + c;
                const n = grid[idx];
                [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([dr, dc]) => {
                    const rr = r + dr, cc = c + dc;
                    if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) return;
                    const m = grid[rr * cols + cc];
                    if (n.isExcitatory) connections.push(new Connection(n, m, m.isExcitatory ? 0.55 : 0.8));
                    else connections.push(new Connection(n, m, 1.2));
                });
            }
        }
        noiseOn = true;
        caption = 'Local grid (16) — nearest-neighbor E/I sheet; activity spreads then gets gated';
    } else if (name === 'hub') {
        const hub = addNeuron(cx, cy, 'CH', true, 8, 'HUB');
        const spokes = [];
        for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            const isInh = i % 4 === 0;
            spokes.push(addNeuron(
                cx + Math.cos(ang) * 140,
                cy + Math.sin(ang) * 105,
                isInh ? 'FS' : 'RS',
                !isInh,
                isInh ? 1.5 : 4,
                isInh ? `I${i}` : `E${i}`
            ));
        }
        const sat1 = addNeuron(cx, cy - 55, 'RS', true, 3, 'SAT1');
        const sat2 = addNeuron(cx, cy + 55, 'RS', true, 3, 'SAT2');
        spokes.forEach((s, i) => {
            connections.push(new Connection(hub, s, s.isExcitatory ? 0.9 : 0.7));
            connections.push(new Connection(s, hub, s.isExcitatory ? 0.6 : 1.3));
            connections.push(new Connection(s, spokes[(i + 1) % spokes.length], 0.4));
        });
        [sat1, sat2].forEach(sat => {
            connections.push(new Connection(hub, sat, 0.8));
            connections.push(new Connection(sat, hub, 0.6));
        });
        caption = 'Hub (13) — one central cell broadcasts; peripheral spikes sync through the hub';
    } else if (name === 'random') {
        const typesE = ['RS', 'IB', 'CH', 'RS'];
        const typesI = ['FS', 'LTS', 'FS'];
        const nTotal = 6 + Math.floor(Math.random() * 10); // 6–15
        const nInh = Math.max(1, Math.round(nTotal * (0.2 + Math.random() * 0.15)));
        const nExc = nTotal - nInh;
        const margin = 40;
        const placed = [];

        function randPos() {
            for (let tries = 0; tries < 40; tries++) {
                const x = margin + Math.random() * (W - 2 * margin);
                const y = margin + Math.random() * (H - 2 * margin);
                if (placed.every(p => Math.hypot(p.x - x, p.y - y) > 36)) {
                    return { x, y };
                }
            }
            return {
                x: margin + Math.random() * (W - 2 * margin),
                y: margin + Math.random() * (H - 2 * margin)
            };
        }

        for (let i = 0; i < nExc; i++) {
            const p = randPos();
            const type = typesE[Math.floor(Math.random() * typesE.length)];
            placed.push(addNeuron(p.x, p.y, type, true, 3 + Math.random() * 7, `E${i + 1}`));
        }
        for (let i = 0; i < nInh; i++) {
            const p = randPos();
            const type = typesI[Math.floor(Math.random() * typesI.length)];
            placed.push(addNeuron(p.x, p.y, type, false, 1 + Math.random() * 3, `I${i + 1}`));
        }

        const pConnect = 0.15 + Math.random() * 0.25;
        let nEdges = 0;
        for (let i = 0; i < placed.length; i++) {
            for (let j = 0; j < placed.length; j++) {
                if (i === j) continue;
                if (Math.random() < pConnect) {
                    const w = 0.5 + Math.random() * 1.2;
                    connections.push(new Connection(placed[i], placed[j], w));
                    nEdges++;
                }
            }
        }
        if (Math.random() < 0.45) noiseOn = true;
        caption = `Random — ${nExc}E + ${nInh}I, ${nEdges} synapses${noiseOn ? ', noise on' : ''} (run again for a new draw)`;
    }

    centerCircuit(neurons, W, H);
    return { caption, noiseOn };
}
