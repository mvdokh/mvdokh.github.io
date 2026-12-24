// All Brain simulator plots: Spike Raster, Heatmap, Population Rate,
// Single-Neuron Inspector (Waveform, Input Current, ISI, Inst. Rate, ACG),
// All-Neuron Voltage + E/I Balance, and Live Verdict.

import {
    MAX_VOLT_TRACE,
    TIME_WINDOW,
    MAX_SPIKE_WINDOW,
    isDarkMode,
    plotBg,
    neuronColor,
    formatWinLabel,
    fitCanvasToDisplay
} from './constants.js';

export function getRasterRowHeight(sim, height) {
    if (sim.rasterRowH && sim.rasterRowH > 0) return sim.rasterRowH;
    return Math.min(22, (height - 18) / Math.max(1, sim.neurons.length));
}

export function getRasterRowAtY(sim, y, height) {
    if (sim.neurons.length === 0) return -1;
    if (sim.spikeViewMode === 'heatmap') {
        const plotH = Math.max(1, height - 14);
        if (y < 0 || y >= plotH) return -1;
        const idx = Math.floor((y / plotH) * sim.neurons.length);
        return (idx >= 0 && idx < sim.neurons.length) ? idx : -1;
    }
    const rowHeight = getRasterRowHeight(sim, height);
    const startY = 8;
    if (y < startY) return -1;
    const idx = Math.floor((y - startY) / rowHeight);
    return (idx >= 0 && idx < sim.neurons.length) ? idx : -1;
}

export function syncInspectorUi(sim) {
    const box = document.getElementById('neuronInspector');
    if (!box) return;
    const idx = sim.inspectedNeuron ? sim.neurons.indexOf(sim.inspectedNeuron) : -1;
    if (idx === -1) {
        sim.inspectedNeuron = null;
        box.classList.remove('active');
        const titleEl = document.getElementById('inspTitle');
        const metaEl = document.getElementById('inspMeta');
        if (titleEl) titleEl.textContent = 'Neuron Inspector';
        if (metaEl) metaEl.textContent = '';
        return;
    }
    box.classList.add('active');
    const n = sim.inspectedNeuron;
    const color = neuronColor(idx);
    const swatch = document.getElementById('inspSwatch');
    const titleEl = document.getElementById('inspTitle');
    const badge = document.getElementById('inspTypeBadge');
    const metaEl = document.getElementById('inspMeta');
    if (swatch) swatch.style.background = color;
    if (titleEl) titleEl.textContent = n.label || `N${idx + 1}`;
    if (badge) {
        badge.textContent = `${n.isExcitatory ? 'E' : 'I'} · ${n.behaviorType}`;
        badge.className = 'insp-badge ' + (n.isExcitatory ? 'excitatory' : 'inhibitory');
    }
    if (metaEl) {
        metaEl.textContent = `tonic ${n.tonicInput.toFixed(1)} · w ${n.synapticWeight.toFixed(1)}×`;
    }
}

export function updateSpikeView(sim) {
    const spikeCanvas = document.getElementById('spikeViewCanvas');
    const legend = document.getElementById('rasterLegend');
    const title = document.getElementById('spikeViewTitle');
    if (!spikeCanvas || !legend) return;

    const { width, height, ctx: sctx } = fitCanvasToDisplay(spikeCanvas, 220);
    const dark = isDarkMode();

    sctx.fillStyle = plotBg();
    sctx.fillRect(0, 0, width, height);

    if (title) {
        const winTxt = formatWinLabel(sim.rasterWindowMs);
        title.textContent = sim.spikeViewMode === 'heatmap'
            ? `Spike Heatmap · ${winTxt}`
            : `Spike Raster · ${winTxt}`;
    }

    if (sim.neurons.length === 0) {
        sctx.fillStyle = dark ? '#444' : '#888';
        sctx.font = '11px Courier New';
        sctx.textAlign = 'center';
        sctx.fillText('No neurons', width / 2, height / 2);
        if (sim.lastLegendKey !== '') {
            legend.innerHTML = '';
            sim.lastLegendKey = '';
        }
        return;
    }

    if (sim.spikeViewMode === 'heatmap') {
        drawHeatmap(sim, sctx, width, height, dark);
    } else {
        drawRaster(sim, sctx, width, height, dark);
    }

    const inspIdx = sim.inspectedNeuron ? sim.neurons.indexOf(sim.inspectedNeuron) : -1;
    const legendKey = sim.neurons.map((n, i) => `${n.id}:${n.label || i}`).join('|') + '#' + inspIdx + ':' + (dark ? 'd' : 'l');
    if (legendKey !== sim.lastLegendKey) {
        sim.lastLegendKey = legendKey;
        legend.innerHTML = sim.neurons.map((neuron, idx) => {
            const color = neuronColor(idx);
            const tag = neuron.label || `N${idx + 1}`;
            const selCls = idx === inspIdx ? ' selected' : '';
            return `<span class="raster-legend-item${selCls}" data-idx="${idx}" title="Inspect ${tag}">
                <span class="raster-legend-color" style="background:${color}"></span>
                ${tag}
            </span>`;
        }).join('');
    }
}

function drawRaster(sim, sctx, width, height, dark) {
    const rowHeight = getRasterRowHeight(sim, height);
    const startY = 8;
    const winMs = Math.max(200, Math.min(MAX_SPIKE_WINDOW, sim.rasterWindowMs));
    const inspIdx = sim.inspectedNeuron ? sim.neurons.indexOf(sim.inspectedNeuron) : -1;

    sctx.strokeStyle = dark ? '#333' : '#ccc';
    sctx.beginPath();
    sctx.moveTo(0, height - 1);
    sctx.lineTo(width, height - 1);
    sctx.stroke();

    sctx.fillStyle = dark ? '#555' : '#888';
    sctx.font = '8px Courier New';
    sctx.textAlign = 'left';
    sctx.fillText(`-${formatWinLabel(winMs)}`, 3, height - 3);
    sctx.textAlign = 'right';
    sctx.fillText('now', width - 3, height - 3);

    sim.neurons.forEach((neuron, idx) => {
        const color = neuronColor(idx);
        const rowTop = startY + idx * rowHeight;
        const y = rowTop + rowHeight / 2;
        if (rowTop > height - 14) return;

        if (idx === inspIdx) {
            sctx.fillStyle = dark ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.08)';
            sctx.fillRect(0, rowTop, width, rowHeight);
            sctx.fillStyle = color;
            sctx.fillRect(0, rowTop, 3, rowHeight);
        } else if (idx === sim.hoveredRasterIdx) {
            sctx.fillStyle = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.045)';
            sctx.fillRect(0, rowTop, width, rowHeight);
        }

        sctx.strokeStyle = dark ? '#222' : '#e5e5e5';
        sctx.lineWidth = 1;
        sctx.beginPath();
        sctx.moveTo(0, y);
        sctx.lineTo(width, y);
        sctx.stroke();

        sctx.strokeStyle = color;
        sctx.lineWidth = idx === inspIdx ? 2.4 : 2;
        neuron.spikeHistory.forEach(t => {
            const age = sim.simTimeMs - t;
            if (age >= 0 && age < winMs) {
                const x = width - (age / winMs) * width;
                sctx.beginPath();
                sctx.moveTo(x, y - rowHeight / 3);
                sctx.lineTo(x, y + rowHeight / 3);
                sctx.stroke();
            }
        });

        if (idx === inspIdx || idx === sim.hoveredRasterIdx) {
            const tag = neuron.label || `N${idx + 1}`;
            sctx.font = 'bold 8px Courier New';
            const tw = sctx.measureText(tag).width + 6;
            sctx.fillStyle = dark ? 'rgba(0,0,0,0.75)' : 'rgba(255,255,255,0.86)';
            sctx.fillRect(4, rowTop + 1, tw, Math.max(9, rowHeight - 2));
            sctx.fillStyle = idx === inspIdx ? color : (dark ? '#ddd' : '#222');
            sctx.textAlign = 'left';
            sctx.fillText(tag, 7, y + 3);
        }
    });
}

// matplotlib-style "hot" colormap (black → red → yellow → white)
function heatColor(t) {
    const x = Math.max(0, Math.min(1, t));
    let r, g, b;
    if (x < 1 / 3) {
        r = Math.floor(255 * x * 3);
        g = 0;
        b = 0;
    } else if (x < 2 / 3) {
        r = 255;
        g = Math.floor(255 * (x - 1 / 3) * 3);
        b = 0;
    } else {
        r = 255;
        g = 255;
        b = Math.floor(255 * (x - 2 / 3) * 3);
    }
    return [r, g, b];
}

function drawHeatmap(sim, sctx, width, height, dark) {
    const labelH = 14;
    const plotH = Math.max(1, height - labelH);
    const n = sim.neurons.length;
    const winMs = Math.max(200, Math.min(MAX_SPIKE_WINDOW, sim.rasterWindowMs));
    const binMs = Math.max(5, sim.heatBinMs);
    const nBins = Math.max(1, Math.round(winMs / binMs));
    const counts = Array.from({ length: n }, () => new Array(nBins).fill(0));

    sim.neurons.forEach((neuron, idx) => {
        neuron.spikeHistory.forEach(t => {
            const age = sim.simTimeMs - t;
            if (age >= 0 && age < winMs) {
                const bin = Math.min(nBins - 1, Math.floor((winMs - age) / binMs));
                counts[idx][bin]++;
            }
        });
    });

    const img = sctx.createImageData(nBins, n);
    const data = img.data;
    const vmin = sim.heatVmin;
    const vmax = Math.max(vmin + 1e-6, sim.heatVmax);
    for (let i = 0; i < n; i++) {
        for (let b = 0; b < nBins; b++) {
            const v = (counts[i][b] - vmin) / (vmax - vmin);
            const [r, g, bl] = heatColor(v);
            const p = (i * nBins + b) * 4;
            data[p] = r;
            data[p + 1] = g;
            data[p + 2] = bl;
            data[p + 3] = 255;
        }
    }

    if (!sim.heatOffscreen) sim.heatOffscreen = document.createElement('canvas');
    if (sim.heatOffscreen.width !== nBins || sim.heatOffscreen.height !== n) {
        sim.heatOffscreen.width = nBins;
        sim.heatOffscreen.height = n;
    }
    sim.heatOffscreen.getContext('2d').putImageData(img, 0, 0);

    sctx.fillStyle = '#000';
    sctx.fillRect(0, 0, width, plotH);
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(sim.heatOffscreen, 0, 0, nBins, n, 0, 0, width, plotH);

    const rowH = plotH / n;
    const inspIdx = sim.inspectedNeuron ? sim.neurons.indexOf(sim.inspectedNeuron) : -1;
    if (sim.hoveredRasterIdx >= 0 && sim.hoveredRasterIdx < n && sim.hoveredRasterIdx !== inspIdx) {
        sctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        sctx.lineWidth = 1;
        sctx.strokeRect(0.5, sim.hoveredRasterIdx * rowH + 0.5, width - 1, Math.max(1, rowH - 1));
    }
    if (inspIdx >= 0) {
        const col = neuronColor(inspIdx);
        sctx.strokeStyle = '#ffffff';
        sctx.lineWidth = 1.5;
        sctx.strokeRect(1, inspIdx * rowH + 0.75, width - 2, Math.max(1, rowH - 1.5));
        sctx.fillStyle = col;
        sctx.fillRect(0, inspIdx * rowH, 3, rowH);
    }

    sctx.fillStyle = dark ? '#aaa' : '#444';
    sctx.font = '8px Courier New';
    sctx.textAlign = 'left';
    sctx.fillText(`-${formatWinLabel(winMs)}`, 2, height - 3);
    sctx.textAlign = 'right';
    sctx.fillText('now', width - 2, height - 3);
}

function drawInspectorStandby() {
    const dark = isDarkMode();
    const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    setTxt('inspMetricRate', '—');
    setTxt('inspMetricIsi', '—');
    setTxt('inspMetricCv', '—');
    setTxt('inspMetricSpikes', '—');
    setTxt('inspMetricVolt', '—');
    setTxt('inspMetricCurr', '—');
    setTxt('inspVoltSub', 'off');
    setTxt('inspInputSub', 'off');
    setTxt('inspIsiSub', 'off');
    setTxt('inspInstSub', 'off');
    setTxt('inspAcgSub', 'off');

    const drawBlank = (id, cssH, msg) => {
        const el = document.getElementById(id);
        if (!el) return;
        const { width, height, ctx: c } = fitCanvasToDisplay(el, cssH);
        c.fillStyle = plotBg();
        c.fillRect(0, 0, width, height);
        c.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
        c.lineWidth = 1;
        c.setLineDash([4, 4]);
        c.beginPath();
        c.moveTo(0, height * 0.5);
        c.lineTo(width, height * 0.5);
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = dark ? '#666' : '#888';
        c.font = '10px Courier New';
        c.textAlign = 'center';
        c.fillText(msg, width / 2, height / 2 + 3);
    };

    drawBlank('inspVoltCanvas', 112, 'OFF · click a raster row to inspect');
    drawBlank('inspInputCanvas', 112, 'off · net E/I input drive');
    drawBlank('inspIsiCanvas', 96, 'off');
    drawBlank('inspInstRateCanvas', 96, 'off');
    drawBlank('inspAcgCanvas', 96, 'off');
}

export function updateNeuronInspector(sim) {
    const box = document.getElementById('neuronInspector');
    if (!box) return;
    if (!sim.inspectedNeuron) {
        drawInspectorStandby();
        return;
    }
    const idx = sim.neurons.indexOf(sim.inspectedNeuron);
    if (idx === -1) {
        syncInspectorUi(sim);
        drawInspectorStandby();
        return;
    }
    if (!box.classList.contains('active')) return;

    const n = sim.inspectedNeuron;
    const color = neuronColor(idx);
    const dark = isDarkMode();

    const swatch = document.getElementById('inspSwatch');
    if (swatch) swatch.style.background = color;
    const badge = document.getElementById('inspTypeBadge');
    const metaEl = document.getElementById('inspMeta');
    if (badge) {
        badge.textContent = `${n.isExcitatory ? 'E' : 'I'} · ${n.behaviorType}`;
        badge.className = 'insp-badge ' + (n.isExcitatory ? 'excitatory' : 'inhibitory');
    }
    if (metaEl) {
        metaEl.textContent = `tonic ${n.tonicInput.toFixed(1)} · w ${n.synapticWeight.toFixed(1)}×`;
    }

    const sp = n.statsSpikes;
    const recent3s = n.spikeHistory.filter(t => t > sim.simTimeMs - TIME_WINDOW);
    const win3sSec = Math.min(TIME_WINDOW, Math.max(100, sim.simTimeMs)) / 1000;
    const rateHz = recent3s.length / win3sSec;

    const isis = [];
    for (let i = 1; i < sp.length; i++) {
        const dt = sp[i] - sp[i - 1];
        if (dt > 0) isis.push(dt);
    }
    let meanIsi = null, medIsi = null, cvIsi = null;
    if (isis.length > 0) {
        meanIsi = isis.reduce((a, b) => a + b, 0) / isis.length;
        const sorted = isis.slice().sort((a, b) => a - b);
        const mid = sorted.length >> 1;
        medIsi = sorted.length % 2 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
        if (isis.length >= 2 && meanIsi > 0) {
            const sd = Math.sqrt(isis.reduce((a, b) => a + (b - meanIsi) ** 2, 0) / isis.length);
            cvIsi = sd / meanIsi;
        }
    }

    const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    setTxt('inspMetricRate', `${rateHz.toFixed(1)} Hz`);
    setTxt('inspMetricIsi', meanIsi !== null ? `${meanIsi.toFixed(1)} ms` : '—');
    setTxt('inspMetricCv', cvIsi !== null ? cvIsi.toFixed(2) : '—');
    setTxt('inspMetricSpikes', String(recent3s.length));
    setTxt('inspMetricVolt', `${n.v.toFixed(1)} mV`);
    setTxt('inspMetricCurr', n.lastInput.toFixed(1));

    // --- 1a. Single-neuron Membrane Waveform ---
    const vCanvas = document.getElementById('inspVoltCanvas');
    if (vCanvas) {
        const { width, height, ctx: vc } = fitCanvasToDisplay(vCanvas, 112);
        vc.fillStyle = plotBg();
        vc.fillRect(0, 0, width, height);

        const vMin = sim.inspVoltVmin;
        const vMax = Math.max(vMin + 10, sim.inspVoltVmax);
        const span = vMax - vMin;
        const winSamples = Math.max(50, Math.min(MAX_VOLT_TRACE, Math.round(sim.inspVoltWindowMs)));
        const vToY = (v) => height - ((v - vMin) / span) * height;

        [[-65, '-65 mV'], [30, '+30 mV']].forEach(([mv, lbl]) => {
            if (mv < vMin || mv > vMax) return;
            const ry = vToY(mv);
            vc.strokeStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
            vc.lineWidth = 1;
            vc.setLineDash([4, 4]);
            vc.beginPath();
            vc.moveTo(0, ry);
            vc.lineTo(width, ry);
            vc.stroke();
            vc.setLineDash([]);
            vc.fillStyle = dark ? 'rgba(255,255,255,0.42)' : 'rgba(0,0,0,0.45)';
            vc.font = '8px Courier New';
            vc.textAlign = 'left';
            vc.fillText(lbl, 4, mv > 0 ? Math.min(height - 4, ry + 9) : Math.max(9, ry - 3));
        });

        const trace = n.voltageTrace;
        const startIdx = Math.max(0, trace.length - winSamples);
        const xScale = width / Math.max(1, winSamples - 1);
        let minSeen = Infinity, maxSeen = -Infinity;
        vc.strokeStyle = color;
        vc.lineWidth = 1.6;
        vc.beginPath();
        for (let i = 0; i < winSamples; i++) {
            const v = trace[startIdx + i];
            if (v < minSeen) minSeen = v;
            if (v > maxSeen) maxSeen = v;
            const x = i * xScale;
            const y = vToY(v);
            if (i === 0) vc.moveTo(x, y);
            else vc.lineTo(x, y);
        }
        vc.stroke();

        vc.strokeStyle = color;
        vc.lineWidth = 1.5;
        for (let i = n.spikeHistory.length - 1; i >= 0; i--) {
            const age = sim.simTimeMs - n.spikeHistory[i];
            if (age > winSamples) break;
            if (age >= 0) {
                const sx = width - (age / winSamples) * width;
                vc.beginPath();
                vc.moveTo(sx, 0);
                vc.lineTo(sx, 5);
                vc.stroke();
            }
        }

        const barMs = Math.max(1, sim.inspVoltBarMs);
        const barMv = Math.max(1, sim.inspVoltBarMv);
        const barW = Math.max(10, Math.min(width * 0.45, (barMs / winSamples) * width));
        const barH = Math.max(8, Math.min(height * 0.65, (barMv / span) * height));
        const bx = width - 10;
        const by = height - 14;
        const boxW = Math.max(barW + 14, 54);
        const boxH = Math.max(barH + 20, 32);
        vc.fillStyle = dark ? 'rgba(0,0,0,0.68)' : 'rgba(255,255,255,0.82)';
        vc.fillRect(bx - boxW + 6, by - boxH + 13, boxW, boxH);
        vc.strokeStyle = dark ? 'rgba(255,255,255,0.88)' : 'rgba(0,0,0,0.88)';
        vc.lineWidth = 1.4;
        vc.beginPath();
        vc.moveTo(bx - barW, by);
        vc.lineTo(bx, by);
        vc.lineTo(bx, by - barH);
        vc.stroke();
        vc.fillStyle = dark ? 'rgba(255,255,255,0.88)' : 'rgba(0,0,0,0.88)';
        vc.font = 'bold 8px Courier New';
        vc.textAlign = 'center';
        vc.fillText(`${barMs} ms`, Math.min(width - 24, Math.max(24, bx - barW / 2)), by + 10);
        vc.textAlign = 'right';
        vc.fillText(`${barMv} mV`, bx - 4, Math.max(10, by - barH / 2 + 3));

        setTxt('inspVoltSub', `${minSeen.toFixed(0)}..${maxSeen.toFixed(0)} mV`);
    }

    // --- 1b. Synaptic / Net Input Current I(t) ---
    const inCanvas = document.getElementById('inspInputCanvas');
    if (inCanvas) {
        const { width, height, ctx: ic } = fitCanvasToDisplay(inCanvas, 112);
        ic.fillStyle = plotBg();
        ic.fillRect(0, 0, width, height);

        const winSamples = Math.max(50, Math.min(MAX_VOLT_TRACE, Math.round(sim.inspInputWinMs)));
        const trace = n.inputTrace;
        const startIdx = Math.max(0, trace.length - winSamples);
        let minI = 0, maxI = 0, sumI = 0;
        for (let i = 0; i < winSamples; i++) {
            const val = trace[startIdx + i];
            if (val < minI) minI = val;
            if (val > maxI) maxI = val;
            sumI += val;
        }
        const meanI = sumI / winSamples;
        const lo = (sim.inspInputMin !== null) ? sim.inspInputMin : Math.min(-15, Math.floor(minI * 1.2));
        const hi = (sim.inspInputMax !== null) ? Math.max(lo + 5, sim.inspInputMax) : Math.max(15, Math.ceil(maxI * 1.2));
        const span = Math.max(10, hi - lo);
        const padT = 10, padB = 12;
        const plotH = Math.max(1, height - padT - padB);
        const iToY = (val) => padT + plotH - ((val - lo) / span) * plotH;
        const y0 = Math.max(padT, Math.min(padT + plotH, iToY(0)));
        const xScale = width / Math.max(1, winSamples - 1);

        if (0 >= lo && 0 <= hi) {
            ic.strokeStyle = dark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.18)';
            ic.lineWidth = 1;
            ic.setLineDash([4, 4]);
            ic.beginPath();
            ic.moveTo(0, y0);
            ic.lineTo(width, y0);
            ic.stroke();
        }
        if (n.tonicInput > 0.05 && n.tonicInput >= lo && n.tonicInput <= hi) {
            const yt = iToY(n.tonicInput);
            ic.strokeStyle = dark ? 'rgba(247, 203, 139, 0.42)' : 'rgba(185, 135, 65, 0.42)';
            ic.setLineDash([4, 4]);
            ic.beginPath();
            ic.moveTo(0, yt);
            ic.lineTo(width, yt);
            ic.stroke();
        }
        ic.setLineDash([]);

        ic.save();
        ic.beginPath();
        ic.rect(0, 0, width, y0);
        ic.clip();
        ic.fillStyle = dark ? 'rgba(142, 202, 230, 0.24)' : 'rgba(91, 158, 194, 0.20)';
        ic.beginPath();
        ic.moveTo(0, y0);
        for (let i = 0; i < winSamples; i++) ic.lineTo(i * xScale, iToY(trace[startIdx + i]));
        ic.lineTo((winSamples - 1) * xScale, y0);
        ic.closePath();
        ic.fill();
        ic.restore();

        ic.save();
        ic.beginPath();
        ic.rect(0, y0, width, height - y0);
        ic.clip();
        ic.fillStyle = dark ? 'rgba(244, 166, 166, 0.26)' : 'rgba(212, 116, 116, 0.22)';
        ic.beginPath();
        ic.moveTo(0, y0);
        for (let i = 0; i < winSamples; i++) ic.lineTo(i * xScale, iToY(trace[startIdx + i]));
        ic.lineTo((winSamples - 1) * xScale, y0);
        ic.closePath();
        ic.fill();
        ic.restore();

        ic.strokeStyle = dark ? '#d8dce4' : '#333333';
        ic.lineWidth = 1.3;
        ic.beginPath();
        for (let i = 0; i < winSamples; i++) {
            const x = i * xScale;
            const y = iToY(trace[startIdx + i]);
            if (i === 0) ic.moveTo(x, y);
            else ic.lineTo(x, y);
        }
        ic.stroke();

        ic.fillStyle = dark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';
        ic.font = '8px Courier New';
        ic.textAlign = 'left';
        ic.fillText(`${hi >= 0 ? '+' : ''}${hi}`, 4, 9);
        ic.fillText(`${lo}`, 4, height - 3);
        if (0 > lo && 0 < hi) {
            ic.fillText('0', 4, Math.min(height - 12, Math.max(17, y0 - 2)));
        }
        ic.textAlign = 'right';
        ic.fillText(`-${winSamples} ms`, width - 4, height - 3);

        setTxt('inspInputSub', `mean ${meanI.toFixed(1)} · syn ${n.synG.toFixed(1)}`);
    }

    // --- 2. Interspike Interval (ISI) Histogram ---
    const isiCanvas = document.getElementById('inspIsiCanvas');
    if (isiCanvas) {
        const { width, height, ctx: ic } = fitCanvasToDisplay(isiCanvas, 96);
        ic.fillStyle = plotBg();
        ic.fillRect(0, 0, width, height);

        const padL = 4, padR = 4, padT = 12, padB = 14;
        const plotW = Math.max(1, width - padL - padR);
        const plotH = Math.max(1, height - padT - padB);

        if (isis.length === 0) {
            ic.fillStyle = dark ? '#666' : '#888';
            ic.font = '9px Courier New';
            ic.textAlign = 'center';
            ic.fillText('waiting for ≥2 spikes…', width / 2, height / 2 + 3);
            setTxt('inspIsiSub', 'n=0');
        } else {
            const sorted = isis.slice().sort((a, b) => a - b);
            const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
            const maxIsi = (sim.inspIsiMax !== null && sim.inspIsiMax > 0)
                ? sim.inspIsiMax
                : Math.max(20, Math.ceil((p95 * 1.15) / 10) * 10);
            const nBins = Math.max(5, Math.min(60, Math.round(sim.inspIsiBins)));
            const binW = maxIsi / nBins;
            const counts = new Array(nBins).fill(0);
            for (let i = 0; i < isis.length; i++) {
                if (isis[i] <= maxIsi) {
                    const b = Math.min(nBins - 1, Math.floor(isis[i] / binW));
                    counts[b]++;
                }
            }
            const maxC = Math.max(1, ...counts);
            const barPx = plotW / nBins;

            ic.strokeStyle = dark ? '#333' : '#ccc';
            ic.lineWidth = 1;
            ic.beginPath();
            ic.moveTo(padL, padT + plotH);
            ic.lineTo(padL + plotW, padT + plotH);
            ic.stroke();

            ic.fillStyle = color;
            for (let b = 0; b < nBins; b++) {
                if (counts[b] === 0) continue;
                const h = (counts[b] / maxC) * plotH;
                const x = padL + b * barPx;
                ic.fillRect(x + 0.5, padT + plotH - h, Math.max(1, barPx - 1), h);
            }

            if (meanIsi !== null && meanIsi <= maxIsi) {
                const mx = padL + (meanIsi / maxIsi) * plotW;
                ic.strokeStyle = dark ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.8)';
                ic.lineWidth = 1;
                ic.setLineDash([3, 2]);
                ic.beginPath();
                ic.moveTo(mx, padT);
                ic.lineTo(mx, padT + plotH);
                ic.stroke();
                ic.setLineDash([]);
            }

            ic.fillStyle = dark ? '#aaa' : '#555';
            ic.font = '8px Courier New';
            ic.textAlign = 'left';
            ic.fillText('0', padL, height - 3);
            ic.textAlign = 'center';
            ic.fillText(`${Math.round(maxIsi / 2)} ms`, padL + plotW / 2, height - 3);
            ic.textAlign = 'right';
            ic.fillText(`${maxIsi} ms`, width - padR, height - 3);
            ic.fillText(`max ${maxC}`, width - padR, 9);

            setTxt('inspIsiSub', `med ${medIsi.toFixed(0)} ms · n=${isis.length}`);
        }
    }

    // --- 3. Instantaneous Firing Rate ---
    const instCanvas = document.getElementById('inspInstRateCanvas');
    if (instCanvas) {
        const { width, height, ctx: rc } = fitCanvasToDisplay(instCanvas, 96);
        rc.fillStyle = plotBg();
        rc.fillRect(0, 0, width, height);

        const padL = 4, padR = 4, padT = 12, padB = 14;
        const plotW = Math.max(1, width - padL - padR);
        const plotH = Math.max(1, height - padT - padB);
        const instWin = Math.max(200, Math.min(MAX_SPIKE_WINDOW, sim.inspInstWinMs));
        const winStart = sim.simTimeMs - instWin;

        const pts = [];
        for (let i = 1; i < sp.length; i++) {
            if (sp[i] < winStart) continue;
            const dt = sp[i] - sp[i - 1];
            if (dt > 0) pts.push({ t: sp[i], hz: Math.min(500, 1000 / dt) });
        }

        rc.strokeStyle = dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)';
        rc.lineWidth = 1;
        rc.beginPath();
        rc.moveTo(padL, padT + plotH * 0.5);
        rc.lineTo(padL + plotW, padT + plotH * 0.5);
        rc.moveTo(padL, padT + plotH);
        rc.lineTo(padL + plotW, padT + plotH);
        rc.stroke();

        if (pts.length === 0) {
            rc.fillStyle = dark ? '#666' : '#888';
            rc.font = '9px Courier New';
            rc.textAlign = 'center';
            rc.fillText('0 Hz (no recent ISI)', width / 2, height / 2 + 3);
            setTxt('inspInstSub', '0 Hz');
        } else {
            const maxHz = (sim.inspInstYmax !== null && sim.inspInstYmax > 0)
                ? sim.inspInstYmax
                : Math.max(20, Math.ceil(Math.max(...pts.map(p => p.hz)) / 10) * 10);
            const tToX = (t) => padL + ((t - winStart) / instWin) * plotW;
            const hToY = (h) => padT + plotH - (Math.min(maxHz, h) / maxHz) * plotH;

            rc.strokeStyle = color;
            rc.lineWidth = 1.5;
            rc.beginPath();
            for (let i = 0; i < pts.length; i++) {
                const x = tToX(pts[i].t);
                const y = hToY(pts[i].hz);
                if (i === 0) {
                    rc.moveTo(x, y);
                } else {
                    const gap = pts[i].t - pts[i - 1].t;
                    if (gap > 160) {
                        rc.lineTo(tToX(pts[i - 1].t + 40), padT + plotH);
                        rc.lineTo(x, padT + plotH);
                        rc.lineTo(x, y);
                    } else {
                        rc.lineTo(x, y);
                    }
                }
            }
            const lastPt = pts[pts.length - 1];
            const tailAge = sim.simTimeMs - lastPt.t;
            const latestHz = tailAge > 160 ? 0 : lastPt.hz;
            if (tailAge > 160) {
                rc.lineTo(Math.min(padL + plotW, tToX(lastPt.t + 40)), padT + plotH);
                rc.lineTo(padL + plotW, padT + plotH);
            } else {
                rc.lineTo(padL + plotW, hToY(lastPt.hz));
            }
            rc.stroke();

            if (pts.length <= 120) {
                rc.fillStyle = color;
                for (let i = 0; i < pts.length; i++) {
                    rc.fillRect(tToX(pts[i].t) - 1, hToY(pts[i].hz) - 1, 2.5, 2.5);
                }
            }

            rc.fillStyle = dark ? '#aaa' : '#555';
            rc.font = '8px Courier New';
            rc.textAlign = 'left';
            rc.fillText(`-${formatWinLabel(instWin)}`, padL, height - 3);
            rc.textAlign = 'right';
            rc.fillText('now', width - padR, height - 3);
            rc.fillText(`${maxHz} Hz`, width - padR, 9);

            setTxt('inspInstSub', `now ${latestHz.toFixed(0)} Hz`);
        }
    }

    // --- 4. Spike Autocorrelogram (ACG) ---
    const acgCanvas = document.getElementById('inspAcgCanvas');
    if (acgCanvas) {
        const { width, height, ctx: ac } = fitCanvasToDisplay(acgCanvas, 96);
        ac.fillStyle = plotBg();
        ac.fillRect(0, 0, width, height);

        const padL = 4, padR = 4, padT = 12, padB = 14;
        const plotW = Math.max(1, width - padL - padR);
        const plotH = Math.max(1, height - padT - padB);
        const halfLag = Math.max(20, Math.min(500, sim.inspAcgLag));
        const binMs = Math.max(1, Math.min(25, sim.inspAcgBin));
        const halfBins = Math.max(2, Math.floor(halfLag / binMs));
        const effLag = halfBins * binMs;
        const totalBins = halfBins * 2;
        const counts = new Array(totalBins).fill(0);

        let pairs = 0;
        for (let i = 0; i < sp.length; i++) {
            const ti = sp[i];
            for (let j = i + 1; j < sp.length; j++) {
                const dt = sp[j] - ti;
                if (dt >= effLag) break;
                if (dt > 0) {
                    const bOff = Math.min(halfBins - 1, Math.floor(dt / binMs));
                    counts[halfBins + bOff]++;
                    counts[halfBins - 1 - bOff]++;
                    pairs++;
                }
            }
        }

        if (pairs === 0) {
            ac.fillStyle = dark ? '#666' : '#888';
            ac.font = '9px Courier New';
            ac.textAlign = 'center';
            ac.fillText(`need pairs within ±${effLag} ms`, width / 2, height / 2 + 3);
            setTxt('inspAcgSub', `bin ${binMs} ms`);
        } else {
            const maxC = Math.max(1, ...counts);
            const barPx = plotW / totalBins;

            ac.strokeStyle = dark ? '#333' : '#ccc';
            ac.lineWidth = 1;
            ac.beginPath();
            ac.moveTo(padL, padT + plotH);
            ac.lineTo(padL + plotW, padT + plotH);
            ac.stroke();

            const cx0 = padL + plotW / 2;
            ac.strokeStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.2)';
            ac.setLineDash([2, 2]);
            ac.beginPath();
            ac.moveTo(cx0, padT);
            ac.lineTo(cx0, padT + plotH);
            ac.stroke();
            ac.setLineDash([]);

            ac.fillStyle = color;
            for (let b = 0; b < totalBins; b++) {
                if (counts[b] === 0) continue;
                const h = (counts[b] / maxC) * plotH;
                ac.fillRect(padL + b * barPx, padT + plotH - h, Math.max(1, barPx - 0.5), h);
            }

            let peakBin = 0, peakVal = 0;
            for (let b = 0; b < halfBins; b++) {
                if (counts[halfBins + b] > peakVal) {
                    peakVal = counts[halfBins + b];
                    peakBin = b;
                }
            }
            const peakLagMs = (peakBin + 0.5) * binMs;

            ac.fillStyle = dark ? '#aaa' : '#555';
            ac.font = '8px Courier New';
            ac.textAlign = 'left';
            ac.fillText(`-${effLag}`, padL, height - 3);
            ac.textAlign = 'center';
            ac.fillText('0 ms', cx0, height - 3);
            ac.textAlign = 'right';
            ac.fillText(`+${effLag}`, width - padR, height - 3);

            setTxt('inspAcgSub', `peak ±${peakLagMs.toFixed(0)} ms`);
        }
    }
}

export function updateVoltageStrip(sim) {
    const body = document.getElementById('voltageBody');
    if (!body || !body.classList.contains('expanded')) return;

    const combCanvas = document.getElementById('combinedCanvas');
    if (!combCanvas) return;

    const { width, height, ctx: combCtx } = fitCanvasToDisplay(combCanvas, 115);
    const dark = isDarkMode();

    combCtx.fillStyle = plotBg();
    combCtx.fillRect(0, 0, width, height);

    if (sim.neurons.length === 0) return;

    const span = Math.max(5, sim.voltVmax - sim.voltVmin);
    const winSamples = Math.max(10, Math.min(MAX_VOLT_TRACE, Math.round(sim.voltWindowMs)));
    const vToY = (v) => height - ((v - sim.voltVmin) / span) * height;

    if (-65 >= sim.voltVmin && -65 <= sim.voltVmax) {
        const restY = vToY(-65);
        combCtx.strokeStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
        combCtx.setLineDash([4, 4]);
        combCtx.beginPath();
        combCtx.moveTo(0, restY);
        combCtx.lineTo(width, restY);
        combCtx.stroke();
        combCtx.setLineDash([]);

        combCtx.fillStyle = dark ? 'rgba(255,255,255,0.38)' : 'rgba(0,0,0,0.42)';
        combCtx.font = '8px Courier New';
        combCtx.textAlign = 'left';
        combCtx.fillText('-65 mV', 4, Math.max(9, restY - 3));
    }

    const xScale = width / Math.max(1, winSamples - 1);
    sim.neurons.forEach((neuron, idx) => {
        const trace = neuron.voltageTrace;
        const startIdx = Math.max(0, trace.length - winSamples);
        combCtx.strokeStyle = neuronColor(idx);
        combCtx.lineWidth = 1.2;
        combCtx.beginPath();
        for (let i = 0; i < winSamples; i++) {
            const v = trace[startIdx + i];
            const x = i * xScale;
            const y = vToY(v);
            if (i === 0) combCtx.moveTo(x, y);
            else combCtx.lineTo(x, y);
        }
        combCtx.stroke();
    });

    const barW = Math.max(8, Math.min(width * 0.48, (sim.voltBarMs / winSamples) * width));
    const barH = Math.max(6, Math.min(height * 0.68, (sim.voltBarMv / span) * height));
    const bx = width - 12;
    const by = height - 15;
    const boxW = Math.max(barW + 14, 56);
    const boxH = Math.max(barH + 22, 34);
    combCtx.fillStyle = dark ? 'rgba(0,0,0,0.62)' : 'rgba(255,255,255,0.78)';
    combCtx.fillRect(bx - boxW + 6, by - boxH + 14, boxW, boxH);

    combCtx.strokeStyle = dark ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.9)';
    combCtx.lineWidth = 1.5;
    combCtx.beginPath();
    combCtx.moveTo(bx - barW, by);
    combCtx.lineTo(bx, by);
    combCtx.lineTo(bx, by - barH);
    combCtx.stroke();

    combCtx.fillStyle = dark ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.9)';
    combCtx.font = 'bold 9px Courier New';
    combCtx.textAlign = 'center';
    const msLabelX = Math.min(width - 26, Math.max(26, bx - barW / 2));
    combCtx.fillText(`${sim.voltBarMs} ms`, msLabelX, by + 11);
    combCtx.textAlign = 'right';
    combCtx.fillText(`${sim.voltBarMv} mV`, bx - 5, Math.max(10, by - barH / 2 + 3));

    const combSub = document.getElementById('combVoltSub');
    if (combSub) combSub.textContent = `${sim.neurons.length} cells · ${winSamples} ms`;

    // Companion metric: E vs I mean firing rate trace
    const eiCanvas = document.getElementById('eiBalanceCanvas');
    if (eiCanvas) {
        const { width: ew, height: eh, ctx: ec } = fitCanvasToDisplay(eiCanvas, 115);
        ec.fillStyle = plotBg();
        ec.fillRect(0, 0, ew, eh);

        const maxR = (sim.eiYmax !== null && sim.eiYmax > 0)
            ? sim.eiYmax
            : Math.max(10, ...sim.popERateTrace, ...sim.popIRateTrace);
        const padT = 14, padB = 14;
        const pH = Math.max(1, eh - padT - padB);
        const rToY = (r) => padT + pH - (Math.min(maxR, r) / maxR) * pH;

        ec.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
        ec.lineWidth = 1;
        ec.beginPath();
        ec.moveTo(0, padT + pH * 0.5);
        ec.lineTo(ew, padT + pH * 0.5);
        ec.moveTo(0, padT + pH);
        ec.lineTo(ew, padT + pH);
        ec.stroke();

        const drawSeries = (arr, strokeCol, fillCol) => {
            ec.fillStyle = fillCol;
            ec.beginPath();
            arr.forEach((r, i) => {
                const x = (i / (arr.length - 1)) * ew;
                const y = rToY(r);
                if (i === 0) { ec.moveTo(x, padT + pH); ec.lineTo(x, y); }
                else ec.lineTo(x, y);
            });
            ec.lineTo(ew, padT + pH);
            ec.closePath();
            ec.fill();

            ec.strokeStyle = strokeCol;
            ec.lineWidth = 1.6;
            ec.beginPath();
            arr.forEach((r, i) => {
                const x = (i / (arr.length - 1)) * ew;
                const y = rToY(r);
                if (i === 0) ec.moveTo(x, y);
                else ec.lineTo(x, y);
            });
            ec.stroke();
        };

        drawSeries(sim.popERateTrace, dark ? '#8ecae6' : '#5b9ec2', dark ? 'rgba(142,202,230,0.16)' : 'rgba(91,158,194,0.14)');
        drawSeries(sim.popIRateTrace, dark ? '#f4a6a6' : '#d47474', dark ? 'rgba(244,166,166,0.16)' : 'rgba(212,116,116,0.14)');

        const curE = sim.popERateTrace[sim.popERateTrace.length - 1] || 0;
        const curI = sim.popIRateTrace[sim.popIRateTrace.length - 1] || 0;
        ec.font = 'bold 9px Courier New';
        ec.textAlign = 'left';
        ec.fillStyle = dark ? '#8ecae6' : '#5b9ec2';
        ec.fillText(`E ${curE.toFixed(1)} Hz`, 5, 10);
        ec.fillStyle = dark ? '#f4a6a6' : '#d47474';
        ec.fillText(`I ${curI.toFixed(1)} Hz`, 76, 10);
        ec.fillStyle = dark ? '#888' : '#666';
        ec.font = '8px Courier New';
        ec.textAlign = 'right';
        ec.fillText(`${Math.ceil(maxR)} Hz`, ew - 4, 10);
        ec.fillText('now', ew - 4, eh - 3);
        ec.textAlign = 'left';
        ec.fillText('0 Hz', 4, eh - 3);

        const eiSub = document.getElementById('eiBalanceSub');
        if (eiSub) eiSub.textContent = `E ${curE.toFixed(0)} / I ${curI.toFixed(0)} Hz`;
    }
}

export function samplePopulationRate(sim) {
    if (sim.neurons.length === 0) {
        sim.popRateTrace.shift(); sim.popRateTrace.push(0);
        sim.popERateTrace.shift(); sim.popERateTrace.push(0);
        sim.popIRateTrace.shift(); sim.popIRateTrace.push(0);
        return 0;
    }
    const win = Math.max(10, Math.min(500, sim.popBinMs));
    const cutoff = sim.simTimeMs - win;
    let spikes = 0, eSpikes = 0, iSpikes = 0, nE = 0, nI = 0;
    sim.neurons.forEach(n => {
        let s = 0;
        for (let i = n.spikeHistory.length - 1; i >= 0; i--) {
            if (n.spikeHistory[i] <= cutoff) break;
            s++;
        }
        spikes += s;
        if (n.isExcitatory) { eSpikes += s; nE++; }
        else { iSpikes += s; nI++; }
    });
    const rate = spikes / sim.neurons.length / (win / 1000);
    const eRate = nE ? eSpikes / nE / (win / 1000) : 0;
    const iRate = nI ? iSpikes / nI / (win / 1000) : 0;
    sim.popRateTrace.shift(); sim.popRateTrace.push(rate);
    sim.popERateTrace.shift(); sim.popERateTrace.push(eRate);
    sim.popIRateTrace.shift(); sim.popIRateTrace.push(iRate);
    return rate;
}

export function drawPopRate(sim) {
    const el = document.getElementById('popRateCanvas');
    if (!el) return;
    const { width, height, ctx: pctx } = fitCanvasToDisplay(el, 56);
    const dark = isDarkMode();
    pctx.fillStyle = plotBg();
    pctx.fillRect(0, 0, width, height);

    const maxR = (sim.popYmax !== null && sim.popYmax > 0)
        ? sim.popYmax
        : Math.max(5, ...sim.popRateTrace);
    pctx.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
    pctx.beginPath();
    pctx.moveTo(0, height * 0.5);
    pctx.lineTo(width, height * 0.5);
    pctx.stroke();

    pctx.strokeStyle = dark ? '#8ecae6' : '#5b9ec2';
    pctx.lineWidth = 1.5;
    pctx.beginPath();
    sim.popRateTrace.forEach((r, i) => {
        const x = (i / (sim.popRateTrace.length - 1)) * width;
        const y = height - 4 - (Math.min(maxR, r) / maxR) * (height - 8);
        if (i === 0) pctx.moveTo(x, y);
        else pctx.lineTo(x, y);
    });
    pctx.stroke();

    const latest = sim.popRateTrace[sim.popRateTrace.length - 1] || 0;
    pctx.fillStyle = dark ? '#aaa' : '#555';
    pctx.font = '9px Courier New';
    pctx.textAlign = 'right';
    pctx.fillText(`${latest.toFixed(1)} Hz`, width - 4, 11);
    pctx.textAlign = 'left';
    pctx.font = '8px Courier New';
    pctx.fillText(`max ${Math.ceil(maxR)}`, 3, 10);
}

export function updateLiveVerdict(sim, popHz) {
    const el = document.getElementById('liveVerdict');
    if (!el) return;
    if (sim.neurons.length === 0) {
        el.textContent = 'Place neurons or pick a preset.';
        return;
    }

    const win = 500;
    const cutoff = sim.simTimeMs - win;
    const rates = sim.neurons.map(n => {
        let s = 0;
        for (let i = n.spikeHistory.length - 1; i >= 0; i--) {
            if (n.spikeHistory[i] <= cutoff) break;
            s++;
        }
        return { n, hz: s / (win / 1000) };
    });
    const exc = rates.filter(r => r.n.isExcitatory);
    const inh = rates.filter(r => !r.n.isExcitatory);
    const topE = exc.slice().sort((a, b) => b.hz - a.hz)[0];
    const meanE = exc.length ? exc.reduce((a, r) => a + r.hz, 0) / exc.length : 0;
    const meanI = inh.length ? inh.reduce((a, r) => a + r.hz, 0) / inh.length : 0;
    const killNote = sim.killInhibition ? ' · I silenced' : '';

    let story = `Pop ${popHz.toFixed(1)} Hz · E ${meanE.toFixed(1)} / I ${meanI.toFixed(1)} Hz`;
    if (sim.currentPreset === 'wta' && topE) {
        const silenced = exc.filter(r => r.hz < 1).length;
        story = topE.hz > 2
            ? `Winner: ${topE.n.label || 'E'} @ ${topE.hz.toFixed(0)} Hz${silenced ? ` · ${silenced}/${exc.length} E suppressed` : ''}${killNote}`
            : `No clear winner yet${killNote}`;
    } else if (sim.currentPreset === 'assemblies') {
        const aWin = 250;
        const aCut = sim.simTimeMs - aWin;
        const grpHz = (prefix) => {
            const grp = sim.neurons.filter(n => (n.label || '').startsWith(prefix));
            if (!grp.length) return 0;
            const total = grp.reduce((sum, n) => {
                let s = 0;
                for (let i = n.spikeHistory.length - 1; i >= 0; i--) {
                    if (n.spikeHistory[i] <= aCut) break;
                    s++;
                }
                return sum + s / (aWin / 1000);
            }, 0);
            return total / grp.length;
        };
        const aHz = grpHz('A');
        const bHz = grpHz('B');
        story = Math.abs(aHz - bHz) < 1
            ? `Assemblies tied${killNote}`
            : `${aHz > bHz ? 'Assembly A' : 'Assembly B'} leading (${Math.max(aHz, bHz).toFixed(0)} vs ${Math.min(aHz, bHz).toFixed(0)} Hz)${killNote}`;
    } else if (sim.currentPreset === 'ping') {
        story = `PING loop · pop ${popHz.toFixed(1)} Hz — look for rhythmic stripes${killNote}`;
    } else if (sim.currentPreset === 'synfire') {
        const layers = [1, 2, 3, 4].map(L => {
            const grp = rates.filter(r => (r.n.label || '').startsWith(`L${L}`));
            return grp.length ? grp.reduce((s, r) => s + r.hz, 0) / grp.length : 0;
        });
        const reached = layers.filter(hz => hz > 1).length;
        story = reached === 4
            ? `Synfire packet propagating L1→L4 (~${layers[0].toFixed(0)} Hz)${killNote}`
            : reached > 0
                ? `Synfire wave reaching L${reached}${killNote}`
                : `Waiting for packet…${killNote}`;
    } else if (sim.currentPreset === 'balanced') {
        story = sim.killInhibition
            ? `I off — E runaway risk · pop ${popHz.toFixed(1)} Hz`
            : `Balanced irregular spiking · pop ${popHz.toFixed(1)} Hz (E ${meanE.toFixed(1)} / I ${meanI.toFixed(1)})`;
    } else if (sim.currentPreset === 'cpg') {
        const cpgWin = 180;
        const cpgCut = sim.simTimeMs - cpgWin;
        const halfHz = (prefix) => sim.neurons
            .filter(n => (n.label || '').startsWith(prefix))
            .reduce((sum, n) => {
                let s = 0;
                for (let i = n.spikeHistory.length - 1; i >= 0; i--) {
                    if (n.spikeHistory[i] <= cpgCut) break;
                    s++;
                }
                return sum + s / (cpgWin / 1000);
            }, 0);
        const aHz = halfHz('A');
        const bHz = halfHz('B');
        story = `Half-centers A ${aHz.toFixed(0)} vs B ${bHz.toFixed(0)} Hz${killNote}`;
    } else if (topE && topE.hz > 1) {
        story = `Most active: ${topE.n.label || 'cell'} @ ${topE.hz.toFixed(0)} Hz · pop ${popHz.toFixed(1)}${killNote}`;
    } else {
        story += killNote;
    }
    el.textContent = story;
}
