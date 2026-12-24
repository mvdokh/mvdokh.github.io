// Izhikevich Neuron model, dual-exponential Synapse connections, and Dish rendering

import {
    MAX_VOLT_TRACE,
    MAX_SPIKE_WINDOW,
    STATS_WINDOW,
    RISE_FACTOR,
    DECAY_FACTOR,
    NEURON_TYPES,
    isDarkMode,
    neuronColor
} from './constants.js';

export class Connection {
    constructor(from, to, weight = 1.0) {
        this.from = from;
        this.to = to;
        this.weight = weight;
    }

    getStrength(killInhibition = false) {
        if (killInhibition && !this.from.isExcitatory) return 0;
        const baseStrength = this.from.isExcitatory ? 12 : -15;
        return baseStrength * this.weight * this.from.synapticWeight;
    }
}

export class Neuron {
    constructor(x, y, behaviorType = 'RS') {
        this.x = x;
        this.y = y;
        this.id = Math.random().toString(36).substr(2, 9);
        this.behaviorType = behaviorType;
        const params = NEURON_TYPES[behaviorType];
        this.a = params.a;
        this.b = params.b;
        this.c = params.c;
        this.d = params.d;
        this.v = -65;
        this.u = this.b * this.v;
        this.isExcitatory = true;
        this.tonicInput = 0;
        this.synapticWeight = 1.0;
        // Dual-exponential synapse state
        this.synX = 0;
        this.synG = 0;
        this.spikeHistory = [];
        this.statsSpikes = [];
        this.voltageTrace = new Array(MAX_VOLT_TRACE).fill(-65);
        this.inputTrace = new Array(MAX_VOLT_TRACE).fill(0);
        this.lastInput = 0;
        this.justSpiked = false;
        this.label = '';
    }

    setBehaviorType(type) {
        if (!NEURON_TYPES[type]) return;
        this.behaviorType = type;
        const params = NEURON_TYPES[type];
        this.a = params.a;
        this.b = params.b;
        this.c = params.c;
        this.d = params.d;
        this.u = this.b * this.v;
    }

    receiveInput(amount) {
        this.synX += amount;
    }

    stimulate(amount = 15) {
        this.synX += amount;
    }

    recordSpike(t) {
        this.spikeHistory.push(t);
        const cutoff = t - MAX_SPIKE_WINDOW;
        while (this.spikeHistory.length && this.spikeHistory[0] < cutoff) {
            this.spikeHistory.shift();
        }
        this.statsSpikes.push(t);
        const statsCutoff = t - STATS_WINDOW;
        while (this.statsSpikes.length > 800 || (this.statsSpikes.length && this.statsSpikes[0] < statsCutoff)) {
            this.statsSpikes.shift();
        }
    }

    getFiringRate(simTimeMs) {
        const cutoff = simTimeMs - 1000;
        return this.spikeHistory.filter(t => t > cutoff).length;
    }

    stepOneMs(I, simTimeMs) {
        if (this.v >= 30) {
            this.v = this.c;
            this.u = this.u + this.d;
            this.justSpiked = true;
            this.recordSpike(simTimeMs);
        }
        const Ic = Math.max(-120, Math.min(120, I));
        for (let k = 0; k < 2; k++) {
            this.v += 0.5 * (0.04 * this.v * this.v + 5 * this.v + 140 - this.u + Ic);
            if (this.v < -100) {
                this.v = -100;
            } else if (this.v >= 30) {
                this.v = 30;
                break;
            }
        }
        this.u += this.a * (this.b * this.v - this.u);
        if (!Number.isFinite(this.v) || !Number.isFinite(this.u)) {
            this.v = -65;
            this.u = this.b * this.v;
        }
    }

    updateSynapses() {
        this.synG += this.synX;
        this.synX *= RISE_FACTOR;
        this.synG *= DECAY_FACTOR;
    }

    draw(drawCtx) {
        const radius = 14;
        let color;
        if (this.v > 0) {
            color = 'rgba(255, 255, 100, 1)';
        } else if (this.v > -50) {
            const intensity = (this.v + 50) / 50;
            color = `rgba(255, 255, ${100 + 155 * (1 - intensity)}, ${0.5 + intensity * 0.5})`;
        } else {
            color = this.isExcitatory ? 'rgba(100, 180, 255, 0.8)' : 'rgba(255, 100, 100, 0.8)';
        }

        drawCtx.fillStyle = color;
        drawCtx.beginPath();
        drawCtx.arc(this.x, this.y, radius, 0, Math.PI * 2);
        drawCtx.fill();

        drawCtx.strokeStyle = this.isExcitatory ? '#4a9eff' : '#ff4a4a';
        drawCtx.lineWidth = 3;
        drawCtx.stroke();

        if (this.tonicInput > 0) {
            const dotSize = 3 + (this.tonicInput / 20) * 4;
            drawCtx.fillStyle = 'rgba(255, 200, 0, 0.9)';
            drawCtx.beginPath();
            drawCtx.arc(this.x, this.y, dotSize, 0, Math.PI * 2);
            drawCtx.fill();
        }

        drawCtx.fillStyle = '#fff';
        drawCtx.font = 'bold 12px Arial';
        drawCtx.textAlign = 'center';
        drawCtx.textBaseline = 'middle';
        drawCtx.fillText(this.isExcitatory ? 'E' : 'I', this.x, this.y);

        drawCtx.font = '8px Arial';
        drawCtx.fillStyle = isDarkMode() ? '#e0e0e4' : '#222';
        const tag = this.label || this.behaviorType;
        drawCtx.fillText(tag, this.x, this.y + radius + 8);
    }
}

// Fan-out/fan-in ports + reciprocal lanes so arrows don't stack
export function buildEdgeLayout(allConnections) {
    const NODE_R = 17;
    const SPREAD = 0.72;
    const outPorts = new Map();
    const inPorts = new Map();

    allConnections.forEach(conn => {
        const aOut = Math.atan2(conn.to.y - conn.from.y, conn.to.x - conn.from.x);
        const aIn = Math.atan2(conn.from.y - conn.to.y, conn.from.x - conn.to.x);
        if (!outPorts.has(conn.from)) outPorts.set(conn.from, []);
        if (!inPorts.has(conn.to)) inPorts.set(conn.to, []);
        outPorts.get(conn.from).push({ conn, angle: aOut });
        inPorts.get(conn.to).push({ conn, angle: aIn });
    });

    function assignPortAngles(portMap) {
        portMap.forEach(list => {
            list.sort((a, b) => a.angle - b.angle);
            const n = list.length;
            const spread = SPREAD * (n > 4 ? 1.25 : 1);
            list.forEach((p, i) => {
                p.portAngle = p.angle + (i - (n - 1) / 2) * spread;
                p.lane = i - (n - 1) / 2;
            });
        });
    }
    assignPortAngles(outPorts);
    assignPortAngles(inPorts);

    const layout = new Map();
    allConnections.forEach(conn => {
        const out = outPorts.get(conn.from).find(p => p.conn === conn);
        const inn = inPorts.get(conn.to).find(p => p.conn === conn);
        const sx = conn.from.x + Math.cos(out.portAngle) * NODE_R;
        const sy = conn.from.y + Math.sin(out.portAngle) * NODE_R;
        const ex = conn.to.x + Math.cos(inn.portAngle) * NODE_R;
        const ey = conn.to.y + Math.sin(inn.portAngle) * NODE_R;

        const dx = ex - sx;
        const dy = ey - sy;
        const dist = Math.hypot(dx, dy) || 1;
        const px = -dy / dist;
        const py = dx / dist;

        const reciprocal = allConnections.some(c => c.from === conn.to && c.to === conn.from);
        const recipSign = reciprocal ? (conn.from.id < conn.to.id ? 1 : -1) : 0;
        const lane = (out.lane + inn.lane) / 2;
        let bulge = recipSign * Math.min(70, Math.max(40, dist * 0.38));
        bulge += lane * 28;
        if (!reciprocal && lane !== 0) bulge += Math.sign(lane) * 12;

        layout.set(conn, {
            sx, sy, ex, ey,
            cx: (sx + ex) / 2 + px * bulge,
            cy: (sy + ey) / 2 + py * bulge
        });
    });
    return layout;
}

export function drawConnection(drawCtx, conn, geom) {
    const isExcitatory = conn.from.isExcitatory;
    const activity = Math.min(1, Math.abs(conn.from.v + 65) / 100);
    const alpha = activity * 0.55 + 0.35;
    drawCtx.strokeStyle = isExcitatory
        ? `rgba(0, 200, 255, ${alpha})`
        : `rgba(255, 80, 80, ${alpha})`;
    drawCtx.fillStyle = drawCtx.strokeStyle;
    drawCtx.lineWidth = 1.4 + activity;
    drawCtx.lineCap = 'round';

    const { sx, sy, ex, ey, cx, cy } = geom;
    drawCtx.beginPath();
    drawCtx.moveTo(sx, sy);
    drawCtx.quadraticCurveTo(cx, cy, ex, ey);
    drawCtx.stroke();

    let ax = ex - cx;
    let ay = ey - cy;
    const al = Math.hypot(ax, ay) || 1;
    ax /= al;
    ay /= al;
    const ang = Math.atan2(ay, ax);
    const headLen = 8;
    const headW = Math.PI / 7;
    drawCtx.beginPath();
    drawCtx.moveTo(ex, ey);
    drawCtx.lineTo(ex - headLen * Math.cos(ang - headW), ey - headLen * Math.sin(ang - headW));
    drawCtx.lineTo(ex - headLen * Math.cos(ang + headW), ey - headLen * Math.sin(ang + headW));
    drawCtx.closePath();
    drawCtx.fill();
}

export function drawDish(sim) {
    const { canvas, ctx, neurons, connections, inspectedNeuron, isDragging, dragStart, dragEnd } = sim;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const edgeLayout = buildEdgeLayout(connections);
    connections.forEach(conn => drawConnection(ctx, conn, edgeLayout.get(conn)));
    neurons.forEach(n => n.draw(ctx));

    // Highlight inspected neuron in the Dish with a crisp square reticle in its raster color
    if (inspectedNeuron) {
        const iIdx = neurons.indexOf(inspectedNeuron);
        if (iIdx > -1) {
            const col = neuronColor(iIdx);
            const r = 20;
            ctx.save();
            ctx.strokeStyle = col;
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(inspectedNeuron.x - r, inspectedNeuron.y - r, r * 2, r * 2);
            ctx.setLineDash([]);
            ctx.restore();
        }
    }

    if (isDragging && dragStart && dragEnd) {
        const isExcit = dragStart.isExcitatory;
        ctx.strokeStyle = isExcit ? 'rgba(0, 200, 255, 0.5)' : 'rgba(255, 80, 80, 0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        const mx = (dragStart.x + dragEnd.x) / 2;
        const my = (dragStart.y + dragEnd.y) / 2;
        const dx = dragEnd.x - dragStart.x;
        const dy = dragEnd.y - dragStart.y;
        const dist = Math.hypot(dx, dy) || 1;
        ctx.beginPath();
        ctx.moveTo(dragStart.x, dragStart.y);
        ctx.quadraticCurveTo(mx - dy / dist * 18, my + dx / dist * 18, dragEnd.x, dragEnd.y);
        ctx.stroke();
        ctx.setLineDash([]);
    }
}
