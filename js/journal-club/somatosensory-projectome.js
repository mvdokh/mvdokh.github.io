// Interactive Pathway Explorer for the Ding et al. (2025) paper notes page.

import {
    INK, MUTED, GRID, DIM, ORANGE, BLUE,
    begin, line, dot, text, press, canvases, openPage
} from './common.js';

// Finer-grained anatomical rows from cortex down to upper spinal cord:
// [key, full label, compact label for narrow screens, region overview]
const ROWS = [
    ['ctx_sm', 'Sensory & motor cortex', 'Sens./mot. ctx', 'Primary/supplemental somatosensory (SSp, SSs), auditory (AUD), visceral (VISC), and motor cortex (MOp, MOs).'],
    ['ctx_ho', 'Associative / limbic ctx', 'Assoc. cortex', 'Agranular insular (AI), prelimbic (PL), and orbital (ORB) cortex — affective, interoceptive, and executive targets.'],
    ['str', 'Striatum', 'Striatum', 'Dorsal striatum (CP) and ventral striatum — motor selection and reinforcement targets of thalamic & hypothalamic relays.'],
    ['amy', 'Amygdala', 'Amygdala', 'Central (CEA), basolateral (BLA), and basomedial (BMA) amygdala — threat, aversion, and affective pain processing.'],
    ['th2', 'Thalamus, higher-order', 'Thal., higher', 'Posterior complex (PO), mediodorsal (MD), ethmoid (Eth), and posterior intralaminar (PIL); PO axons favor cortical L1 & L5.'],
    ['th1', 'Thalamus, first-order', 'Thal., first', 'Ventral posterolateral (VPL), posteromedial (VPM), ventromedial (VM), posterior triangular (PoT); VPL/VPM favor SSp L2/3 & L4.'],
    ['hy', 'Hypothalamus & ZI', 'Hypothal., ZI', 'Lateral hypothalamic zone (LZ) and zona incerta (ZI) — homeostasis, arousal, and gating of ascending sensory signals.'],
    ['mb_d', 'Midbrain: tectum & PAG', 'SCm, IC, PAG', 'Motor superior colliculus (SCm, lateral orienting vs. medial defense), inferior colliculus (IC), and periaqueductal gray (PAG).'],
    ['mb_v', 'Midbrain: reticular', 'MRN, PPN, CUN', 'Midbrain reticular nucleus (MRN — major hub hit by 787/1,464 relays), pedunculopontine (PPN), and cuneiform (CUN) nuclei.'],
    ['p_pb', 'Pons: parabrachial (PB)', 'Parabrachial', 'Parabrachial nucleus (PB) — integrates pain, itch, temperature, and visceral state; receives ipsi, contra, and bilateral SPN streams.'],
    ['p_rf', 'Pons: reticular form.', 'Pontine RF', 'Caudal pontine reticular (PRNc), pontomedullary reticular formation (PMRF), and tegmental reticular (TRN) motor-command hubs.'],
    ['cb', 'Cerebellum', 'Cerebellum', 'Cerebellar cortex (CBX) and deep cerebellar nuclei (CBN) — sensory feedback for posture and motor coordination.'],
    ['my', 'Medulla', 'Medulla', 'Gigantocellular (GRN), lateral (LRN), and medullary (MDRN) reticular nuclei — brainstem sensory-motor integration.'],
    ['sc', 'Spinal cord (C1–C4)', 'Spinal C1–C4', 'Upper cervical cord: superficial (L1/2) and deep dorsal horn (L3–L6) plus lateral (LWM) and medial (MWM) white matter.']
];

const REGION_INFO = Object.fromEntries(ROWS.map(([k, full, , desc]) => [k, { full, desc }]));

// Subtypes documented in Ding et al. (2025) text and Figures 1–6.
const CELLS = {
    S1: {
        group: 'SPN', from: 'sc', origin: 'Laminae 5/6 (61% C5 dendrites)', laterality: 'Contralateral',
        tract: 'Diencephalic-reaching (mixed TH)',
        contra: { th2: 'MD', th1: 'VM', hy: 'ZI', mb_v: 'MRN', p_rf: 'PRNc', my: 'GRN' },
        next: ['TH_4', 'TH_7'],
        note: 'Two main thalamic branches: first-order VM and higher-order MD, paired with widespread reticular collaterals.'
    },
    S4: {
        group: 'SPN', from: 'sc', origin: 'Cervical dorsal horn', laterality: 'Contralateral',
        tract: 'First-order thalamic stream',
        contra: { th1: 'VPL, VPM, PoT', hy: 'ZI', mb_d: 'SCm, PAG, IC' },
        next: ['TH_1'],
        note: 'Within the thalamus, favors first-order sensory nuclei (mostly compact VPL endings that preserve body maps).'
    },
    S8: {
        group: 'SPN', from: 'sc', origin: 'Lateral white matter (LWM)', laterality: 'Contralateral',
        tract: 'Lateral orienting stream',
        contra: { th2: 'PO, PIL', th1: 'VPL, PoT', mb_d: 'SCm (lat.), PAG' },
        next: ['SCm_1', 'TH_1'],
        note: 'Targets mainly the lateral SCm, feeding the contralateral brainstem orienting stream (SCm_1), plus thalamus and PAG.'
    },
    S9: {
        group: 'SPN', from: 'sc', origin: 'Medial white matter (MWM)', laterality: 'Contralateral',
        tract: 'Medial defense stream',
        contra: { th2: 'PO', th1: 'VPL', hy: 'ZI', mb_d: 'SCm (med.), PAG', p_pb: 'PB', my: 'LRN' },
        next: ['SCm_2', 'PB_1'],
        note: 'Targets mainly the medial SCm, feeding the ipsilateral brainstem defense stream (SCm_2), plus broad subcortical targets.'
    },
    S10: {
        group: 'SPN', from: 'sc', origin: 'Cervical spinal cord', laterality: 'Contralateral',
        tract: 'Higher-order thalamic stream',
        contra: { th2: 'PO, Eth', hy: 'ZI', mb_d: 'SCm, PAG, IC', my: 'medulla' },
        next: ['TH_4'],
        note: 'Within the thalamus, favors higher-order nuclei (spread-out PO arbors reaching broad cell pools).'
    },
    S12: {
        group: 'SPN', from: 'sc', origin: 'Cervical spinal cord', laterality: 'Ipsilateral',
        tract: 'Spinoreticular tract',
        ipsi: { my: 'LRN, MDRN' },
        next: [],
        note: 'Stays on the same side and terminates in the medulla without ascending to the diencephalon.'
    },
    S13: {
        group: 'SPN', from: 'sc', origin: 'Cervical spinal cord', laterality: 'Ipsilateral',
        tract: 'Non-diencephalic ipsilateral stream',
        ipsi: { p_rf: 'pons', my: 'medulla' },
        next: [],
        note: 'Non-diencephalic subtype that stays on the same side as its cell body, ending in hindbrain nuclei.'
    },
    S14: {
        group: 'SPN', from: 'sc', origin: 'Superficial & deep laminae', laterality: 'Ipsilateral',
        tract: 'Ipsilateral spinoparabrachial',
        ipsi: { p_pb: 'PB', my: 'medulla' },
        next: ['PB_1', 'PB_3', 'PB_6'],
        note: 'One of three parallel PB input classes: reaches the parabrachial nucleus on the same side only.'
    },
    S15: {
        group: 'SPN', from: 'sc', origin: 'Lateral white matter (LWM)', laterality: 'Bilateral',
        tract: 'Bilateral spinoparabrachial',
        ipsi: { p_pb: 'PB', my: 'medulla' },
        contra: { p_pb: 'PB', my: 'medulla' },
        next: ['PB_1', 'PB_3', 'PB_6'],
        note: 'Reaches the parabrachial nucleus on both sides, linking bilateral pain/homeostatic signaling.'
    },
    S16: {
        group: 'SPN', from: 'sc', origin: 'Cervical spinal cord', laterality: 'Contralateral',
        tract: 'Spinocerebellar tract',
        contra: { p_pb: 'PB', cb: 'CBX, CBN', my: 'medulla' },
        next: [],
        note: 'Crosses over and projects prominently to cerebellar cortex and deep nuclei alongside hindbrain collaterals.'
    },
    S17: {
        group: 'SPN', from: 'sc', origin: 'Superficial & deep laminae', laterality: 'Contralateral',
        tract: 'Contralateral spinoparabrachial',
        contra: { p_pb: 'PB', my: 'medulla' },
        next: ['PB_1', 'PB_6'],
        note: 'Reaches the parabrachial nucleus on the opposite side only, complementing S14 (ipsi) and S15 (bilateral).'
    },
    S18: {
        group: 'SPN', from: 'sc', origin: 'Cervical spinal cord', laterality: 'Bilateral',
        tract: 'Non-diencephalic bilateral stream',
        ipsi: { mb_v: 'midbrain', p_rf: 'pons', my: 'medulla' },
        contra: { mb_v: 'midbrain', p_rf: 'pons', my: 'medulla' },
        next: [],
        note: 'Non-diencephalic subtype that projects bilaterally across brainstem regions without reaching the thalamus.'
    },
    S19: {
        group: 'SPN', from: 'sc', origin: 'Cervical spinal cord', laterality: 'Contralateral',
        tract: 'Spinomesencephalic tract',
        contra: { mb_d: 'SCm, IC, PAG' },
        next: ['SCm_1', 'SCm_2', 'SCm_3'],
        note: 'Mainly devoted to contralateral midbrain targets involved in orienting, auditory-tactile integration, and defense.'
    },
    TH_1: {
        group: 'Relay', from: 'th1', origin: 'VPL, VPM (first-order thalamus)', laterality: 'Ipsilateral',
        tract: 'Sensory thalamocortical (L2/3, L4)',
        ipsi: { ctx_sm: 'SSp (L2/3, L4), SSs, AUD, VISC' },
        next: [],
        note: 'Relays ascending spinal input to sensory cortex; VPL/VPM terminals concentrate in middle cortical layers 2/3 and 4.'
    },
    TH_4: {
        group: 'Relay', from: 'th2', origin: 'MD (higher-order thalamus)', laterality: 'Ipsilateral',
        tract: 'Associative / limbic thalamocortical',
        ipsi: { ctx_ho: 'AI, PL, ORB', str: 'striatum (incl. ventral)' },
        next: [],
        note: 'Higher-order thalamic relay targeting associative/limbic cortex (insular, prelimbic, orbital) and striatum.'
    },
    TH_6: {
        group: 'Relay', from: 'th2', origin: 'Thalamus (mixed sensory-motor)', laterality: 'Ipsilateral',
        tract: 'Sensorimotor thalamocortical',
        ipsi: { ctx_sm: 'MOp, MOs, SSp (L1/L5), SSs' },
        next: [],
        note: 'Bridges sensory and motor cortex together; PO neurons preferentially terminate in cortical layers 1 and 5 (55%).'
    },
    TH_7: {
        group: 'Relay', from: 'th1', origin: 'Thalamus (motor-projecting)', laterality: 'Ipsilateral',
        tract: 'Motor thalamocortical',
        ipsi: { ctx_sm: 'MOp, MOs', str: 'striatum' },
        next: [],
        note: 'Relays spinal-recipient thalamic output to primary and secondary motor cortex plus the striatum.'
    },
    HY_5: {
        group: 'Relay', from: 'hy', origin: 'Hypothalamus (spinal-recipient)', laterality: 'Ipsilateral',
        tract: 'Cortico-striatal hypothalamic route',
        ipsi: { ctx_ho: 'cortex', str: 'striatum' },
        next: [],
        note: 'The only non-thalamic relay subtype sharing the thalamus-like output pattern to cortex and striatum.'
    },
    PB_1: {
        group: 'Relay', from: 'p_pb', origin: 'Parabrachial nucleus (PB)', laterality: 'Bilateral',
        tract: 'Ascending PB–midbrain–thalamus',
        ipsi: { th2: 'MD', mb_d: 'SCm, PAG', mb_v: 'MRN' },
        contra: { th2: 'MD (main)', mb_d: 'SCm, PAG', mb_v: 'MRN', p_pb: 'PB (~50%)' },
        next: ['TH_4'],
        note: 'Projects bilaterally to midbrain and MD (mainly contralateral); PB is the sole relay region feeding the thalamus directly.'
    },
    PB_3: {
        group: 'Relay', from: 'p_pb', origin: 'Ipsilateral PB only', laterality: 'Ipsilateral',
        tract: 'PB–amygdala affective pathway',
        ipsi: { amy: 'CEA, BLA, BMA', mb_v: 'MRN' },
        next: [],
        note: 'Projects heavily to central, basolateral, and basomedial amygdala; found exclusively on the same side as spinal input.'
    },
    PB_6: {
        group: 'Relay', from: 'p_pb', origin: 'Parabrachial nucleus (PB)', laterality: 'Ipsilateral',
        tract: 'Descending PB–cerebellar/medullary',
        ipsi: { cb: 'CBX, CBN', my: 'medulla' },
        next: [],
        note: 'Descending parabrachial relay projecting almost entirely ipsilaterally to the cerebellum and medulla.'
    },
    SCm_1: {
        group: 'Relay', from: 'mb_d', origin: 'Lateral SCm', laterality: 'Contralateral',
        tract: 'Lateral orienting pathway',
        contra: { p_rf: 'PMRF, TRN', my: 'PMRF (medulla)' },
        next: [],
        note: 'Receives lateral SCm input (e.g., S8) and crosses to contralateral pontomedullary reticular motor hubs for orienting.'
    },
    SCm_2: {
        group: 'Relay', from: 'mb_d', origin: 'Medial SCm', laterality: 'Ipsilateral',
        tract: 'Medial defense pathway',
        ipsi: { mb_v: 'PPN, CUN', p_rf: 'PMRF', my: 'PMRF (medulla)' },
        next: [],
        note: 'Receives medial SCm input (e.g., S9) and descends ipsilaterally to tegmental and reticular hubs linked to defense.'
    },
    SCm_3: {
        group: 'Relay', from: 'mb_d', origin: 'Medial & lateral SCm', laterality: 'Ipsilateral',
        tract: 'Integrative ascending SCm relay',
        ipsi: { hy: 'LZ', mb_v: 'MRN' },
        next: [],
        note: 'Newly identified subtype spanning both medial and lateral SCm, projecting to lateral hypothalamus and the MRN hub.'
    }
};

function pathWidget(root) {
    const cv = canvases(root);
    const read = root.querySelector('[data-read]');
    const metaEl = root.querySelector('[data-meta]');
    const hoverEl = root.querySelector('[data-hover]');
    const hopsEl = root.querySelector('[data-hops]');
    const buttons = [...root.querySelectorAll('[data-cell]')];

    let id = 'S1';
    let hovered = null; // { key, side }
    let boxRects = [];

    function selectCell(nextId) {
        if (!CELLS[nextId]) return;
        id = nextId;
        const btn = buttons.find(b => b.dataset.cell === nextId) || null;
        press(buttons, btn);
        renderMetaAndHops();
        draw();
    }

    function renderMetaAndHops() {
        const cell = CELLS[id];
        if (metaEl) {
            metaEl.textContent = `Origin: ${cell.origin} · Laterality: ${cell.laterality} · Pathway: ${cell.tract}`;
        }
        if (hopsEl) {
            hopsEl.textContent = '';
            if (cell.next && cell.next.length) {
                const label = document.createElement('span');
                label.className = 'jc-hops-label';
                label.textContent = 'Follow downstream relay: ';
                hopsEl.appendChild(label);
                cell.next.forEach(targetId => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'turing-btn jc-hop-btn';
                    b.textContent = `${targetId} \u2192`;
                    b.addEventListener('click', () => selectCell(targetId));
                    hopsEl.appendChild(b);
                });
            }
        }
    }

    function updateHoverText() {
        if (!hoverEl) return;
        if (!hovered) {
            hoverEl.textContent = 'Hover or tap any brain division on the map to inspect its nuclei and role.';
            return;
        }
        const info = REGION_INFO[hovered.key];
        const cell = CELLS[id];
        const sideLabel = hovered.side === 'contra' ? 'opposite side' : 'same side';
        const hit = cell[hovered.side] && cell[hovered.side][hovered.key];
        hoverEl.textContent = hit
            ? `${info.full} (${sideLabel}) — ${id} targets: ${hit}. ${info.desc}`
            : `${info.full} (${sideLabel}) — no major ${id} target shown here. ${info.desc}`;
    }

    function draw() {
        const { c, w, h } = begin(cv.map);
        const cell = CELLS[id];
        const top = 24;
        const rh = (h - top - 6) / ROWS.length;
        const mid = w / 2;
        const gap = Math.min(34, w * 0.065);
        const y = key => top + (ROWS.findIndex(r => r[0] === key) + 0.5) * rh;
        const boxW = mid - gap - 8;

        text(c, 'opposite side (contralateral)', 8, 14);
        text(c, 'same side as cell body (ipsilateral)', w - 8, 14, MUTED, 'right');
        line(c, mid, top, mid, h - 6, GRID, 1, [3, 4]);

        boxRects = [];
        ROWS.forEach(([key, long, short]) => {
            const name = short && boxW < 185 ? short : long;
            const cy = y(key);
            const by = cy - rh / 2 + 2;
            const bh = rh - 4;
            const isOrigin = cell.from === key;

            [['contra', 8, BLUE], ['ipsi', mid + gap, ORANGE]].forEach(([side, x, color]) => {
                const hit = cell[side] && cell[side][key];
                const isHov = hovered && hovered.key === key && hovered.side === side;
                boxRects.push({ key, side, x, y: by, w: boxW, h: bh });

                if (hit || isHov) {
                    c.fillStyle = hit
                        ? (side === 'contra' ? 'rgba(57, 135, 229, 0.12)' : 'rgba(217, 89, 38, 0.12)')
                        : 'rgba(255, 255, 255, 0.04)';
                    c.fillRect(x, by, boxW, bh);
                }

                c.strokeStyle = isHov ? INK : (hit ? color : (isOrigin && side === 'ipsi' ? MUTED : GRID));
                c.lineWidth = isHov ? 2 : (hit ? 1.8 : 1);
                c.strokeRect(x, by, boxW, bh);

                c.font = '10.5px "Courier New", monospace';
                if (hit) {
                    text(c, name, x + 6, cy - 3, MUTED);
                    c.font = '11px "Courier New", monospace';
                    text(c, hit, x + 6, cy + 10, INK);
                } else {
                    text(c, name, x + 6, cy + 3.5, isHov ? INK : (isOrigin && side === 'ipsi' ? MUTED : DIM));
                }
            });
        });

        // Draw ascending / descending axon tracts from soma along midline into active targets
        const y0 = y(cell.from);
        const xs = mid + gap * 0.5;
        [['ipsi', xs, mid + gap, ORANGE], ['contra', mid - gap * 0.5, mid - gap, BLUE]].forEach(([side, x, edge, color]) => {
            if (!cell[side]) return;
            const entries = Object.keys(cell[side]);
            const ys = entries.map(y);
            if (side === 'contra') line(c, xs, y0, x, y0, color, 2);
            line(c, x, Math.min(y0, ...ys), x, Math.max(y0, ...ys), color, 2);
            entries.forEach(k => {
                const vy = y(k);
                const isHov = hovered && hovered.key === k && hovered.side === side;
                line(c, x, vy, edge, vy, isHov ? INK : color, isHov ? 2.5 : 2);
                dot(c, edge, vy, isHov ? 4.5 : 3.5, isHov ? INK : color);
            });
        });

        // Cell body marker on the ipsilateral side of its origin row
        dot(c, xs, y0, 6, INK);
        dot(c, xs, y0, 2.5, '#101014');

        const list = side => cell[side] ? Object.values(cell[side]).join(', ') : 'none';
        const targetCount = (cell.contra ? Object.keys(cell.contra).length : 0) + (cell.ipsi ? Object.keys(cell.ipsi).length : 0);
        read.textContent = `${id} (${targetCount} major divisions shown). Opposite side: ${list('contra')}. Same side: ${list('ipsi')}. ${cell.note}`;
        updateHoverText();
    }

    function hitTest(e) {
        const r = cv.map.getBoundingClientRect();
        const px = e.clientX - r.left;
        const py = e.clientY - r.top;
        return boxRects.find(b => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) || null;
    }

    cv.map.addEventListener('pointermove', e => {
        const h = hitTest(e);
        const changed = (h?.key !== hovered?.key) || (h?.side !== hovered?.side);
        if (changed) {
            hovered = h ? { key: h.key, side: h.side } : null;
            cv.map.style.cursor = h ? 'pointer' : 'default';
            draw();
        }
    });
    cv.map.addEventListener('pointerdown', e => {
        const h = hitTest(e);
        hovered = h ? { key: h.key, side: h.side } : null;
        draw();
    });
    cv.map.addEventListener('pointerleave', () => {
        if (hovered) {
            hovered = null;
            cv.map.style.cursor = 'default';
            draw();
        }
    });

    buttons.forEach(b => b.addEventListener('click', () => selectCell(b.dataset.cell)));
    renderMetaAndHops();
    draw();
    return { draw };
}

export async function init() {
    const view = openPage('jcProjectome');
    if (!view) return;
    view.add('jcPaths', pathWidget);
}
