import { initDitherBackground } from './dither-bg.js';
import { initDitherGuys } from './dither-guys.js';
import { initializeBrainViewer } from './brain-3d.js';
import { initializeBrainSimulator } from './brain/simulator.js';
import { initializeGlobe } from './globe.js';
import { initializeTuringWidget } from './turing.js';
import { initializeHopfieldWidget } from './hopfield.js';
import { initializeBoidsWidget } from './boids.js';

// Papers with interactive figures: slug -> files its module needs (the module is js/journal-club/<slug>.js)
const PAPER_FILES = {
    'rotational-neural-dynamics': ['files/journal-club/rotational-network.json'],
    'discrete-steps-lip': [],
    'somatosensory-projectome': [],
    'reaching-dynamics': []
};

// Update the browser's cached copies if the server has newer ones, so a freshly
// fetched page is never paired with an old script
function refresh(urls) {
    return Promise.all(urls.map(url => fetch(url, { cache: 'no-cache' }).catch(() => {})));
}

let currentTab = 'intro';

// Apple-glass interactive specular sheen + shimmer sweep
function initAppleGlass() {
    function triggerShimmer(el) {
        if (!el) return;
        el.classList.remove('glass-shimmer');
        void el.offsetWidth;
        el.classList.add('glass-shimmer');
    }

    window.triggerGlassShimmer = function () {
        triggerShimmer(document.querySelector('nav'));
        triggerShimmer(document.querySelector('#content .content-box'));
    };

    let activeGlass = null;
    window.addEventListener('pointermove', (e) => {
        const target = e.target && e.target.closest ? e.target.closest('nav, .content-box') : null;
        if (activeGlass && activeGlass !== target) {
            activeGlass.style.setProperty('--glass-hover', '0');
        }
        activeGlass = target;
        if (target) {
            const rect = target.getBoundingClientRect();
            target.style.setProperty('--gx', `${(e.clientX - rect.left).toFixed(1)}px`);
            target.style.setProperty('--gy', `${(e.clientY - rect.top).toFixed(1)}px`);
            target.style.setProperty('--glass-hover', '1');
        }
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
        if (activeGlass) {
            activeGlass.style.setProperty('--glass-hover', '0');
            activeGlass = null;
        }
    });

    setTimeout(() => {
        if (window.triggerGlassShimmer) window.triggerGlassShimmer();
    }, 180);
}

export function toggleDarkMode() {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    const toggle = document.getElementById('dark-toggle');
    if (toggle) toggle.textContent = isDark ? 'LIGHT' : 'DARK';
    localStorage.setItem('darkMode', isDark ? 'true' : 'false');
    if (window.triggerGlassShimmer) window.triggerGlassShimmer();
    if (window.ditherActivity && toggle) {
        const rect = toggle.getBoundingClientRect();
        window.ditherActivity.pulse(rect.left + rect.width / 2, rect.top + rect.height / 2, 0.9, 0.35, 1.1);
    }
}

export async function loadTab(tabName) {
    try {
        if (window.brainSimulatorCleanup) {
            window.brainSimulatorCleanup();
            window.brainSimulatorCleanup = null;
        }
        if (window.loadTabCleanup) {
            window.loadTabCleanup();
            window.loadTabCleanup = null;
        }
        if (window.ditherActivity) {
            window.ditherActivity.setNeuralRate(0);
            if (currentTab !== tabName) window.ditherActivity.onTabChange();
        }

        document.querySelectorAll('nav a').forEach(link => link.classList.remove('active'));
        const activeLink = document.getElementById(tabName + '-tab');
        if (activeLink) activeLink.classList.add('active');

        const contentEl = document.getElementById('content');
        contentEl.innerHTML = '<div class="content-box"><div class="loading">Loading...</div></div>';

        // Bypass browser cache so updated tab HTML always loads immediately
        const response = await fetch(`pages/${tabName}.html?v=${Date.now()}`, { cache: 'no-store' });
        if (!response.ok) throw new Error('Failed to load page');

        const html = await response.text();
        contentEl.innerHTML = html;

        if (window.triggerGlassShimmer) {
            requestAnimationFrame(() => window.triggerGlassShimmer());
        }
        if (window.ditherGuys) {
            requestAnimationFrame(() => {
                window.ditherGuys.onTabChange(tabName);
            });
        }

        if (tabName === 'brain') {
            initializeBrainSimulator();
        } else if (tabName === 'intro') {
            try {
                initializeBrainViewer();
            } catch (e) {
                console.error('Brain viewer init error:', e);
            }
        } else if (tabName === 'telos') {
            try {
                initializeTuringWidget();
            } catch (e) {
                console.error('Turing widget init error:', e);
            }
            try {
                initializeHopfieldWidget();
            } catch (e) {
                console.error('Hopfield widget init error:', e);
            }
            try {
                initializeBoidsWidget();
            } catch (e) {
                console.error('Boids widget init error:', e);
            }
        } else if (tabName === 'globe') {
            try {
                initializeGlobe();
            } catch (e) {
                console.error('Globe init error:', e);
            }
        }

        currentTab = tabName;
    } catch (error) {
        console.error('Error loading tab:', tabName, error);
        document.getElementById('content').innerHTML = `
            <div class="content-box">
                <p>Error loading pages/${tabName}.html: ${error.message}</p>
            </div>
        `;
    }
}

// Bring one section of a paper page into view and mark it
function showSection(id) {
    const el = id && document.getElementById(id);
    if (!el) return;
    el.classList.add('jc-target');
    el.scrollIntoView({ block: 'start' });
}

// Load a Paper Notes page inside the Stuff tab, optionally at one of its sections
export async function openPaper(slug, section) {
    try {
        if (window.brainSimulatorCleanup) {
            window.brainSimulatorCleanup();
            window.brainSimulatorCleanup = null;
        }
        if (window.loadTabCleanup) {
            window.loadTabCleanup();
            window.loadTabCleanup = null;
        }
        if (window.ditherActivity) {
            window.ditherActivity.setNeuralRate(0);
            window.ditherActivity.onTabChange();
        }

        document.querySelectorAll('nav a').forEach(link => link.classList.remove('active'));
        const stuffLink = document.getElementById('telos-tab');
        if (stuffLink) stuffLink.classList.add('active');

        const contentEl = document.getElementById('content');
        contentEl.innerHTML = '<div class="content-box"><div class="loading">Loading...</div></div>';

        const response = await fetch(`pages/journal-club/${slug}.html?v=${Date.now()}`, { cache: 'no-store' });
        if (!response.ok) throw new Error('Failed to load paper page');

        const html = await response.text();
        contentEl.innerHTML = html;
        window.scrollTo(0, 0);
        showSection(section);
        const landed = window.scrollY, page = contentEl.querySelector('.paper-page');

        if (window.triggerGlassShimmer) {
            requestAnimationFrame(() => window.triggerGlassShimmer());
        }
        if (window.ditherGuys) {
            requestAnimationFrame(() => {
                window.ditherGuys.onTabChange('journal-club');
            });
        }

        currentTab = `paper:${slug}`;

        if (PAPER_FILES[slug]) {
            try {
                const script = `js/journal-club/${slug}.js`;
                await refresh([script, 'js/journal-club/common.js', ...PAPER_FILES[slug]]);
                const paper = await import(`./journal-club/${slug}.js`);
                await paper.init();
                // Rendering the equations moves the text, so go back to the section
                // unless the reader has scrolled away in the meantime
                if (section && page) {
                    await page.mathReady;
                    if (page.isConnected && Math.abs(window.scrollY - landed) < 5) showSection(section);
                }
            } catch (e) {
                console.error('Paper figures init error:', e);
            }
        }
    } catch (error) {
        console.error('Error loading paper:', slug, error);
        document.getElementById('content').innerHTML = `
            <div class="content-box">
                <p>Error loading paper: ${error.message}</p>
            </div>
        `;
    }
}

// Expose handlers for inline nav/toggle triggers
window.loadTab = loadTab;
window.openPaper = openPaper;
window.toggleDarkMode = toggleDarkMode;
window.initializeBrainSimulator = initializeBrainSimulator;

function initSite() {
    initDitherBackground();
    initAppleGlass();

    // Default to dark mode unless user explicitly chose light
    if (localStorage.getItem('darkMode') !== 'false') {
        document.body.classList.add('dark-mode');
        const toggle = document.getElementById('dark-toggle');
        if (toggle) toggle.textContent = 'LIGHT';
    }

    initDitherGuys();
    loadTab('intro');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSite);
} else {
    initSite();
}
