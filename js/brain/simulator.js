// Brain simulator orchestrator: state, simulation stepping, Dish/Raster UI, and cleanup

import { MAX_VOLT_TRACE, MAX_SPIKE_WINDOW, gaussianNoise } from './constants.js';
import { Neuron, Connection, drawDish } from './neuron.js';
import { buildPreset } from './presets.js';
import {
    getRasterRowAtY,
    syncInspectorUi,
    updateSpikeView,
    updateNeuronInspector,
    updateVoltageStrip,
    samplePopulationRate,
    drawPopRate,
    updateLiveVerdict
} from './plots.js';

export function initializeBrainSimulator() {
    setTimeout(() => {
        const canvas = document.getElementById('neuralCanvas');
        const ctx = canvas ? canvas.getContext('2d') : null;
        if (!canvas || !ctx) {
            setTimeout(() => initializeBrainSimulator(), 100);
            return;
        }

        // Keep right-click neuron panel at viewport level so backdrop-filter on .content-box doesn't trap position:fixed
        const neuronPanelEl = document.getElementById('neuronPanel');
        if (neuronPanelEl && neuronPanelEl.parentElement !== document.body) {
            document.body.appendChild(neuronPanelEl);
        }

        const sim = {
            canvas,
            ctx,
            neurons: [],
            connections: [],
            pendingDeliveries: [],
            animationId: null,
            neuronTypeMode: 'excitatory',
            neuronBehaviorMode: 'RS',
            isDragging: false,
            dragMoved: false,
            dragStart: null,
            dragEnd: null,
            selectedNeuron: null,
            inspectedNeuron: null,
            hoveredRasterIdx: -1,
            lastLegendKey: '',

            // Simulation clock & toggles
            simTimeMs: 0,
            paused: false,
            speed: 1,
            noiseOn: false,
            killInhibition: false,
            currentPreset: '',
            accumulator: 0,
            lastSpikeRippleTime: 0,

            // Population rate traces
            popRateTrace: new Array(150).fill(0),
            popERateTrace: new Array(150).fill(0),
            popIRateTrace: new Array(150).fill(0),

            // Per-plot scale states
            spikeViewMode: 'raster',
            heatOffscreen: null,
            rasterWindowMs: 3000,
            rasterRowH: null,
            heatBinMs: 50,
            heatVmin: 0,
            heatVmax: 3,
            popBinMs: 100,
            popYmax: null,
            eiYmax: null,
            voltWindowMs: 300,
            voltVmin: -125,
            voltVmax: 55,
            voltBarMs: 50,
            voltBarMv: 40,
            inspVoltWindowMs: 300,
            inspVoltVmin: -125,
            inspVoltVmax: 55,
            inspVoltBarMs: 50,
            inspVoltBarMv: 40,
            inspInputWinMs: 300,
            inspInputMin: null,
            inspInputMax: null,
            inspIsiMax: null,
            inspIsiBins: 18,
            inspInstWinMs: 3000,
            inspInstYmax: null,
            inspAcgLag: 150,
            inspAcgBin: 5
        };

        let dishResizeObserver = null;

        function resizeCanvas() {
            const container = canvas.parentElement;
            if (!container) return;
            const newW = Math.max(240, Math.round(container.clientWidth || 600));
            const newH = Math.max(240, Math.round(container.clientHeight || 380));
            const prevW = canvas.width;
            const prevH = canvas.height;
            if (newW === prevW && newH === prevH) return;
            canvas.width = newW;
            canvas.height = newH;
            if (sim.neurons.length > 0 && prevW > 0 && prevH > 0) {
                const dx = (newW - prevW) / 2;
                const dy = (newH - prevH) / 2;
                sim.neurons.forEach(n => {
                    n.x = Math.max(26, Math.min(newW - 26, n.x + dx));
                    n.y = Math.max(26, Math.min(newH - 32, n.y + dy));
                });
            }
        }
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
        if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
            dishResizeObserver = new ResizeObserver(() => resizeCanvas());
            dishResizeObserver.observe(canvas.parentElement);
        }

        function propagateSpike(neuron) {
            sim.connections.filter(c => c.from === neuron).forEach(conn => {
                const delay = 1 + Math.floor(Math.random() * 4);
                sim.pendingDeliveries.push({
                    deliverAt: sim.simTimeMs + delay,
                    to: conn.to,
                    amount: conn.getStrength(sim.killInhibition)
                });
            });
        }

        function deliverPending() {
            for (let i = sim.pendingDeliveries.length - 1; i >= 0; i--) {
                if (sim.pendingDeliveries[i].deliverAt <= sim.simTimeMs) {
                    sim.pendingDeliveries[i].to.receiveInput(sim.pendingDeliveries[i].amount);
                    sim.pendingDeliveries.splice(i, 1);
                }
            }
        }

        function stepSimulation(nSteps) {
            let spikeEmitted = false;
            for (let s = 0; s < nSteps; s++) {
                sim.simTimeMs += 1;
                deliverPending();

                sim.neurons.forEach(neuron => {
                    neuron.justSpiked = false;
                    neuron.updateSynapses();
                    let I = neuron.tonicInput + neuron.synG;
                    if (sim.noiseOn) {
                        I += neuron.isExcitatory ? 1.5 * gaussianNoise() : 0.8 * gaussianNoise();
                    }
                    neuron.lastInput = I;
                    neuron.stepOneMs(I, sim.simTimeMs);
                    if (neuron.justSpiked) {
                        propagateSpike(neuron);
                        if (!spikeEmitted && window.ditherActivity) {
                            const nowMs = performance.now();
                            if (nowMs - sim.lastSpikeRippleTime > 120) {
                                sim.lastSpikeRippleTime = nowMs;
                                spikeEmitted = true;
                                const rect = canvas.getBoundingClientRect();
                                const sx = rect.left + (neuron.x / Math.max(1, canvas.width)) * rect.width;
                                const sy = rect.top + (neuron.y / Math.max(1, canvas.height)) * rect.height;
                                window.ditherActivity.spike(sx, sy, neuron.isExcitatory);
                            }
                        }
                    }

                    const vPlot = Math.min(30, neuron.v);
                    neuron.voltageTrace.shift();
                    neuron.voltageTrace.push(vPlot);
                    const iPlot = Math.max(-120, Math.min(120, I));
                    neuron.inputTrace.shift();
                    neuron.inputTrace.push(iPlot);
                });
            }
        }

        function setCaption(text) {
            const el = document.getElementById('presetCaption');
            if (!el) return;
            el.textContent = '';
            if (!text) return;
            const sep = text.indexOf(' — ');
            if (sep > -1) {
                const strong = document.createElement('strong');
                strong.textContent = text.slice(0, sep);
                el.appendChild(strong);
                el.appendChild(document.createTextNode(text.slice(sep)));
            } else {
                el.textContent = text;
            }
        }

        function redrawAll() {
            const popHz = samplePopulationRate(sim);
            if (window.ditherActivity) {
                window.ditherActivity.setNeuralRate(sim.paused ? 0 : popHz);
            }
            updateLiveVerdict(sim, popHz);
            drawDish(sim);
            updateSpikeView(sim);
            drawPopRate(sim);
            updateNeuronInspector(sim);
            updateVoltageStrip(sim);
        }

        function setInspectedNeuron(neuron) {
            sim.inspectedNeuron = neuron || null;
            sim.lastLegendKey = '';
            syncInspectorUi(sim);
            redrawAll();
            if (window.ditherGuys) window.ditherGuys.refreshLayout();
        }

        function clearDish() {
            sim.neurons.length = 0;
            sim.connections.length = 0;
            sim.pendingDeliveries.length = 0;
            sim.simTimeMs = 0;
            sim.accumulator = 0;
            sim.inspectedNeuron = null;
            sim.hoveredRasterIdx = -1;
            sim.lastLegendKey = '';
            syncInspectorUi(sim);
            if (window.ditherGuys) window.ditherGuys.refreshLayout();
            const panel = document.getElementById('neuronPanel');
            if (panel) panel.classList.remove('visible');
            sim.selectedNeuron = null;
            setCaption('');
        }

        function loadPreset(name) {
            if (!name) return;
            resizeCanvas();
            clearDish();
            sim.currentPreset = name;
            sim.popRateTrace = new Array(150).fill(0);
            sim.popERateTrace = new Array(150).fill(0);
            sim.popIRateTrace = new Array(150).fill(0);
            sim.killInhibition = false;
            const killToggle = document.getElementById('killInhToggle');
            if (killToggle) killToggle.checked = false;

            const { caption, noiseOn } = buildPreset(name, sim.neurons, sim.connections, canvas.width, canvas.height);
            sim.noiseOn = noiseOn;
            const noiseToggle = document.getElementById('noiseToggle');
            if (noiseToggle) noiseToggle.checked = noiseOn;
            setCaption(caption);

            const presetSelect = document.getElementById('presetSelect');
            if (presetSelect) {
                presetSelect.value = name;
                presetSelect.classList.toggle('has-preset', !!name);
            }
            redrawAll();
        }

        function getNeuronAt(x, y) {
            return sim.neurons.find(n => Math.hypot(n.x - x, n.y - y) < 18);
        }

        function updatePanel(neuron) {
            const typeLabel = document.getElementById('neuronTypeLabel');
            typeLabel.textContent = neuron.isExcitatory ? 'Excitatory' : 'Inhibitory';
            typeLabel.className = 'neuron-type-indicator ' + (neuron.isExcitatory ? 'excitatory' : 'inhibitory');
            document.getElementById('panelBehaviorSelect').value = neuron.behaviorType;
            document.getElementById('basalRateSlider').value = neuron.tonicInput;
            document.getElementById('rateValue').textContent = neuron.tonicInput.toFixed(1);
            document.getElementById('weightSlider').value = neuron.synapticWeight;
            document.getElementById('weightValue').textContent = neuron.synapticWeight.toFixed(1);
        }

        function updatePlaceBtn() {
            const btn = document.getElementById('placeModeBtn');
            if (!btn) return;
            btn.textContent = sim.neuronTypeMode === 'excitatory' ? 'Place E' : 'Place I';
            btn.classList.toggle('active', true);
        }

        function updatePauseUi() {
            const pauseBtn = document.getElementById('pauseBtn');
            const stepBtn = document.getElementById('stepBtn');
            if (pauseBtn) pauseBtn.textContent = sim.paused ? 'Resume' : 'Pause';
            if (stepBtn) stepBtn.disabled = !sim.paused;
        }

        // --- Dish canvas mouse interactions ---
        canvas.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const rect = canvas.getBoundingClientRect();
            const neuron = getNeuronAt(e.clientX - rect.left, e.clientY - rect.top);
            if (neuron) {
                sim.isDragging = true;
                sim.dragMoved = false;
                sim.dragStart = neuron;
            }
        });

        canvas.addEventListener('mousemove', (e) => {
            if (!sim.isDragging) return;
            const rect = canvas.getBoundingClientRect();
            sim.dragEnd = { x: e.clientX - rect.left, y: e.clientY - rect.top };
            if (sim.dragStart && Math.hypot(sim.dragEnd.x - sim.dragStart.x, sim.dragEnd.y - sim.dragStart.y) > 4) {
                sim.dragMoved = true;
            }
        });

        canvas.addEventListener('mouseup', (e) => {
            if (!sim.isDragging) return;
            const rect = canvas.getBoundingClientRect();
            const target = getNeuronAt(e.clientX - rect.left, e.clientY - rect.top);
            if (sim.dragMoved && target && target !== sim.dragStart) {
                const existing = sim.connections.find(c => c.from === sim.dragStart && c.to === target);
                if (!existing) sim.connections.push(new Connection(sim.dragStart, target));
            }
            sim.isDragging = false;
            sim.dragStart = null;
            sim.dragEnd = null;
        });

        canvas.addEventListener('click', (e) => {
            if (sim.dragMoved) {
                sim.dragMoved = false;
                return;
            }
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const neuron = getNeuronAt(x, y);
            if (neuron) {
                neuron.stimulate(20);
            } else {
                const n = new Neuron(x, y, sim.neuronBehaviorMode);
                n.isExcitatory = sim.neuronTypeMode === 'excitatory';
                sim.neurons.push(n);
                setCaption('');
            }
        });

        canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            const rect = canvas.getBoundingClientRect();
            const neuron = getNeuronAt(e.clientX - rect.left, e.clientY - rect.top);
            if (!neuron) return;
            sim.selectedNeuron = neuron;
            const panel = document.getElementById('neuronPanel');
            let panelX = e.clientX + 10;
            let panelY = e.clientY + 10;
            if (panelX + 240 > window.innerWidth) panelX = e.clientX - 250;
            if (panelY + 320 > window.innerHeight) panelY = e.clientY - 330;
            panel.style.left = panelX + 'px';
            panel.style.top = panelY + 'px';
            panel.classList.add('visible');
            updatePanel(neuron);
        });

        canvas.addEventListener('dblclick', (e) => {
            e.preventDefault();
            const rect = canvas.getBoundingClientRect();
            const neuron = getNeuronAt(e.clientX - rect.left, e.clientY - rect.top);
            if (neuron) neuron.isExcitatory = !neuron.isExcitatory;
        });

        // --- Toolbar controls ---
        document.getElementById('clearBtn').addEventListener('click', () => {
            clearDish();
            sim.currentPreset = '';
            const presetSelect = document.getElementById('presetSelect');
            if (presetSelect) {
                presetSelect.value = '';
                presetSelect.classList.remove('has-preset');
            }
            redrawAll();
        });

        document.getElementById('placeModeBtn').addEventListener('click', () => {
            sim.neuronTypeMode = sim.neuronTypeMode === 'excitatory' ? 'inhibitory' : 'excitatory';
            updatePlaceBtn();
        });

        document.getElementById('neuronBehaviorSelect').addEventListener('change', (e) => {
            sim.neuronBehaviorMode = e.target.value;
        });

        document.getElementById('presetSelect').addEventListener('change', (e) => {
            loadPreset(e.target.value);
        });

        document.getElementById('pauseBtn').addEventListener('click', () => {
            sim.paused = !sim.paused;
            sim.accumulator = 0;
            updatePauseUi();
        });

        document.getElementById('stepBtn').addEventListener('click', () => {
            if (!sim.paused) return;
            stepSimulation(1);
            redrawAll();
        });

        document.getElementById('speedSelect').addEventListener('change', (e) => {
            sim.speed = parseFloat(e.target.value) || 1;
            sim.accumulator = 0;
        });

        document.getElementById('noiseToggle').addEventListener('change', (e) => {
            sim.noiseOn = e.target.checked;
        });

        document.getElementById('killInhToggle').addEventListener('change', (e) => {
            sim.killInhibition = e.target.checked;
        });

        function syncHeatmapControlsVisibility() {
            const el = document.getElementById('heatmapControls');
            if (el) el.classList.toggle('visible', sim.spikeViewMode === 'heatmap');
        }

        document.getElementById('viewRasterBtn').addEventListener('click', () => {
            sim.spikeViewMode = 'raster';
            document.getElementById('viewRasterBtn').classList.add('active');
            document.getElementById('viewHeatmapBtn').classList.remove('active');
            syncHeatmapControlsVisibility();
            updateSpikeView(sim);
        });

        document.getElementById('viewHeatmapBtn').addEventListener('click', () => {
            sim.spikeViewMode = 'heatmap';
            document.getElementById('viewHeatmapBtn').classList.add('active');
            document.getElementById('viewRasterBtn').classList.remove('active');
            syncHeatmapControlsVisibility();
            updateSpikeView(sim);
        });
        syncHeatmapControlsVisibility();

        document.getElementById('voltageToggle').addEventListener('click', () => {
            const body = document.getElementById('voltageBody');
            const hint = document.getElementById('voltageToggleHint');
            body.classList.toggle('expanded');
            hint.textContent = body.classList.contains('expanded') ? '^ hide' : '> show';
            updateVoltageStrip(sim);
            if (window.ditherGuys) window.ditherGuys.refreshLayout();
        });

        // --- Raster / Heatmap row selection & Inspector triggers ---
        const spikeCanvasEl = document.getElementById('spikeViewCanvas');
        if (spikeCanvasEl) {
            spikeCanvasEl.addEventListener('mousemove', (e) => {
                const rect = spikeCanvasEl.getBoundingClientRect();
                const row = getRasterRowAtY(sim, e.clientY - rect.top, rect.height);
                if (row !== sim.hoveredRasterIdx) {
                    sim.hoveredRasterIdx = row;
                    updateSpikeView(sim);
                }
            });
            spikeCanvasEl.addEventListener('mouseleave', () => {
                if (sim.hoveredRasterIdx !== -1) {
                    sim.hoveredRasterIdx = -1;
                    updateSpikeView(sim);
                }
            });
            spikeCanvasEl.addEventListener('click', (e) => {
                const rect = spikeCanvasEl.getBoundingClientRect();
                const row = getRasterRowAtY(sim, e.clientY - rect.top, rect.height);
                if (row >= 0 && row < sim.neurons.length) {
                    const clicked = sim.neurons[row];
                    setInspectedNeuron(sim.inspectedNeuron === clicked ? null : clicked);
                }
            });
        }

        const rasterLegendEl = document.getElementById('rasterLegend');
        if (rasterLegendEl) {
            rasterLegendEl.addEventListener('click', (e) => {
                const item = e.target.closest('.raster-legend-item');
                if (!item) return;
                const idx = parseInt(item.dataset.idx, 10);
                if (!Number.isNaN(idx) && idx >= 0 && idx < sim.neurons.length) {
                    const clicked = sim.neurons[idx];
                    setInspectedNeuron(sim.inspectedNeuron === clicked ? null : clicked);
                }
            });
        }

        const inspCloseBtn = document.getElementById('inspCloseBtn');
        if (inspCloseBtn) {
            inspCloseBtn.addEventListener('click', () => setInspectedNeuron(null));
        }

        // --- Per-plot scale input bindings ---
        function bindNumInput(id, onVal, allowEmpty = false) {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('input', () => {
                if (allowEmpty && el.value.trim() === '') {
                    onVal(null);
                    return;
                }
                const val = parseFloat(el.value);
                if (!Number.isNaN(val)) onVal(val);
            });
        }

        bindNumInput('heatBinMs', v => { sim.heatBinMs = Math.max(5, v); updateSpikeView(sim); });
        bindNumInput('heatVmin', v => { sim.heatVmin = v; if (sim.heatVmin >= sim.heatVmax) sim.heatVmax = sim.heatVmin + 0.5; updateSpikeView(sim); });
        bindNumInput('heatVmax', v => { sim.heatVmax = v <= sim.heatVmin ? sim.heatVmin + 0.5 : v; updateSpikeView(sim); });

        bindNumInput('rasterWinMs', v => { sim.rasterWindowMs = Math.max(200, Math.min(MAX_SPIKE_WINDOW, v)); updateSpikeView(sim); });
        bindNumInput('rasterRowH', v => { sim.rasterRowH = v ? Math.max(4, Math.min(36, v)) : null; updateSpikeView(sim); }, true);
        bindNumInput('popBinMs', v => { sim.popBinMs = Math.max(10, Math.min(500, v)); drawPopRate(sim); });
        bindNumInput('popYmax', v => { sim.popYmax = (v && v > 0) ? Math.max(5, v) : null; drawPopRate(sim); }, true);

        bindNumInput('inspVoltWindowMs', v => { sim.inspVoltWindowMs = Math.max(50, Math.min(MAX_VOLT_TRACE, v)); updateNeuronInspector(sim); });
        bindNumInput('inspVoltVmin', v => { sim.inspVoltVmin = v; if (sim.inspVoltVmin >= sim.inspVoltVmax) sim.inspVoltVmax = sim.inspVoltVmin + 10; updateNeuronInspector(sim); });
        bindNumInput('inspVoltVmax', v => { sim.inspVoltVmax = v; if (sim.inspVoltVmax <= sim.inspVoltVmin) sim.inspVoltVmin = sim.inspVoltVmax - 10; updateNeuronInspector(sim); });
        bindNumInput('inspVoltBarMs', v => { if (v > 0) { sim.inspVoltBarMs = Math.max(1, Math.min(MAX_VOLT_TRACE, v)); updateNeuronInspector(sim); } });
        bindNumInput('inspVoltBarMv', v => { if (v > 0) { sim.inspVoltBarMv = Math.max(1, Math.min(300, v)); updateNeuronInspector(sim); } });

        bindNumInput('inspInputWinMs', v => { sim.inspInputWinMs = Math.max(50, Math.min(MAX_VOLT_TRACE, v)); updateNeuronInspector(sim); });
        bindNumInput('inspInputMin', v => { sim.inspInputMin = v; updateNeuronInspector(sim); }, true);
        bindNumInput('inspInputMax', v => { sim.inspInputMax = v; updateNeuronInspector(sim); }, true);

        bindNumInput('inspIsiMax', v => { sim.inspIsiMax = (v && v > 0) ? Math.max(10, v) : null; updateNeuronInspector(sim); }, true);
        bindNumInput('inspIsiBins', v => { sim.inspIsiBins = Math.max(5, Math.min(60, Math.round(v))); updateNeuronInspector(sim); });

        bindNumInput('inspInstWinMs', v => { sim.inspInstWinMs = Math.max(200, Math.min(MAX_SPIKE_WINDOW, v)); updateNeuronInspector(sim); });
        bindNumInput('inspInstYmax', v => { sim.inspInstYmax = (v && v > 0) ? Math.max(10, v) : null; updateNeuronInspector(sim); }, true);

        bindNumInput('inspAcgLag', v => { sim.inspAcgLag = Math.max(20, Math.min(500, v)); updateNeuronInspector(sim); });
        bindNumInput('inspAcgBin', v => { sim.inspAcgBin = Math.max(1, Math.min(25, v)); updateNeuronInspector(sim); });

        bindNumInput('voltWindowMs', v => { sim.voltWindowMs = Math.max(50, Math.min(MAX_VOLT_TRACE, v)); updateVoltageStrip(sim); });
        bindNumInput('voltVmin', v => { sim.voltVmin = v; if (sim.voltVmin >= sim.voltVmax) sim.voltVmax = sim.voltVmin + 5; updateVoltageStrip(sim); });
        bindNumInput('voltVmax', v => { sim.voltVmax = v; if (sim.voltVmax <= sim.voltVmin) sim.voltVmin = sim.voltVmax - 5; updateVoltageStrip(sim); });
        bindNumInput('voltBarMs', v => { if (v > 0) { sim.voltBarMs = Math.max(1, Math.min(MAX_VOLT_TRACE, v)); updateVoltageStrip(sim); } });
        bindNumInput('voltBarMv', v => { if (v > 0) { sim.voltBarMv = Math.max(1, Math.min(200, v)); updateVoltageStrip(sim); } });
        bindNumInput('eiYmax', v => { sim.eiYmax = (v && v > 0) ? Math.max(5, v) : null; updateVoltageStrip(sim); }, true);

        // --- Right-click Neuron Settings panel ---
        document.getElementById('toggleTypeBtn').addEventListener('click', () => {
            if (!sim.selectedNeuron) return;
            sim.selectedNeuron.isExcitatory = !sim.selectedNeuron.isExcitatory;
            updatePanel(sim.selectedNeuron);
        });

        document.getElementById('panelBehaviorSelect').addEventListener('change', (e) => {
            if (!sim.selectedNeuron) return;
            sim.selectedNeuron.setBehaviorType(e.target.value);
        });

        document.getElementById('basalRateSlider').addEventListener('input', (e) => {
            if (!sim.selectedNeuron) return;
            sim.selectedNeuron.tonicInput = parseFloat(e.target.value);
            document.getElementById('rateValue').textContent = sim.selectedNeuron.tonicInput.toFixed(1);
        });

        document.getElementById('weightSlider').addEventListener('input', (e) => {
            if (!sim.selectedNeuron) return;
            sim.selectedNeuron.synapticWeight = parseFloat(e.target.value);
            document.getElementById('weightValue').textContent = sim.selectedNeuron.synapticWeight.toFixed(1);
        });

        document.getElementById('deleteNeuronBtn').addEventListener('click', () => {
            if (!sim.selectedNeuron) return;
            for (let i = sim.connections.length - 1; i >= 0; i--) {
                if (sim.connections[i].from === sim.selectedNeuron || sim.connections[i].to === sim.selectedNeuron) {
                    sim.connections.splice(i, 1);
                }
            }
            const idx = sim.neurons.indexOf(sim.selectedNeuron);
            if (idx > -1) sim.neurons.splice(idx, 1);
            if (sim.inspectedNeuron === sim.selectedNeuron) {
                setInspectedNeuron(null);
            } else {
                sim.lastLegendKey = '';
            }
            document.getElementById('neuronPanel').classList.remove('visible');
            sim.selectedNeuron = null;
        });

        document.getElementById('closePanel').addEventListener('click', () => {
            document.getElementById('neuronPanel').classList.remove('visible');
            sim.selectedNeuron = null;
        });

        // --- Animation loop & cleanup ---
        let lastFrameTime = performance.now();
        function animate(now) {
            sim.animationId = requestAnimationFrame(animate);
            const dt = Math.min(50, now - lastFrameTime);
            lastFrameTime = now;

            if (!sim.paused) {
                sim.accumulator += dt * sim.speed;
                const steps = Math.min(40, Math.floor(sim.accumulator));
                if (steps > 0) {
                    sim.accumulator -= steps;
                    stepSimulation(steps);
                }
            }

            redrawAll();
        }

        updatePlaceBtn();
        updatePauseUi();
        loadPreset('balanced');
        lastFrameTime = performance.now();
        sim.animationId = requestAnimationFrame(animate);

        window.brainSimulatorCleanup = () => {
            if (sim.animationId) cancelAnimationFrame(sim.animationId);
            sim.animationId = null;
            window.removeEventListener('resize', resizeCanvas);
            if (dishResizeObserver) {
                dishResizeObserver.disconnect();
                dishResizeObserver = null;
            }
            if (neuronPanelEl && neuronPanelEl.parentElement === document.body) {
                neuronPanelEl.remove();
            }
            if (window.ditherActivity) window.ditherActivity.setNeuralRate(0);
            sim.neurons.length = 0;
            sim.connections.length = 0;
            sim.pendingDeliveries.length = 0;
        };
    }, 50);
}
