// Brain 3D Viewer using Three.js
export function initializeBrainViewer() {
    const container = document.getElementById('brainContainer');
    if (!container) return;

    // Load Three.js dynamically
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
    script.onload = () => {
        // Load GLTFLoader
        const loaderScript = document.createElement('script');
        loaderScript.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js';
        loaderScript.onload = () => initThreeJS();
        document.head.appendChild(loaderScript);
    };
    document.head.appendChild(script);

    function initThreeJS() {
        const width = container.clientWidth;
        const height = container.clientHeight;

        // Scene
        const scene = new THREE.Scene();

        // Camera — orbit around a fixed target (brain stays put)
        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        const target = new THREE.Vector3(0, 0, 0);
        let spherical = {
            radius: 22,
            theta: 0,          // yaw (left/right)
            phi: Math.PI / 2.2 // pitch from +Y
        };
        const minRadius = 14;
        const maxRadius = 28;
        const minPhi = 0.2;
        const maxPhi = Math.PI - 0.2;
        const orbitSensitivity = 0.005;

        function updateCamera() {
            const { radius, theta, phi } = spherical;
            camera.position.x = target.x + radius * Math.sin(phi) * Math.sin(theta);
            camera.position.y = target.y + radius * Math.cos(phi);
            camera.position.z = target.z + radius * Math.sin(phi) * Math.cos(theta);
            camera.lookAt(target);
        }
        updateCamera();

        // Renderer
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(width, height);
        renderer.setPixelRatio(window.devicePixelRatio);
        renderer.setClearColor(0x000000, 0);
        container.appendChild(renderer.domElement);

        // Lighting
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
        scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(5, 10, 7);
        scene.add(directionalLight);

        const backLight = new THREE.DirectionalLight(0xffffff, 0.3);
        backLight.position.set(-5, -5, -5);
        scene.add(backLight);

        // Brain model (fixed orientation; camera orbits)
        let brain = null;
        let autoRotate = true;
        let isDragging = false;
        let previousMouseX = 0;
        let previousMouseY = 0;

        // Material - changes based on dark/light mode
        function getBrainMaterial() {
            const isDarkMode = document.body.classList.contains('dark-mode');
            return new THREE.MeshStandardMaterial({
                color: isDarkMode ? 0xeeeeee : 0xffb6c1,  // White in dark, pink in light
                roughness: 0.6,
                metalness: 0.1,
                flatShading: false
            });
        }

        // Load GLB model
        const loader = new THREE.GLTFLoader();
        loader.load('files/brain.glb',
            (gltf) => {
                brain = gltf.scene;
                brain.traverse((child) => {
                    if (child.isMesh) {
                        child.material = getBrainMaterial();
                    }
                });
                brain.rotation.x = -0.3;
                scene.add(brain);
            },
            (progress) => { },
            (error) => console.error('Error loading brain:', error)
        );

        // Update material when dark mode changes
        const observer = new MutationObserver(() => {
            if (brain) {
                brain.traverse((child) => {
                    if (child.isMesh) {
                        child.material = getBrainMaterial();
                    }
                });
            }
        });
        observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

        function onPointerDown(e) {
            isDragging = true;
            autoRotate = false;
            previousMouseX = e.clientX;
            previousMouseY = e.clientY;
            if (e.pointerId != null && container.setPointerCapture) {
                try { container.setPointerCapture(e.pointerId); } catch (_) { }
            }
        }

        function onPointerMove(e) {
            if (!isDragging) return;
            const deltaX = e.clientX - previousMouseX;
            const deltaY = e.clientY - previousMouseY;
            // Drag right → orbit left so the model appears to follow the cursor
            spherical.theta -= deltaX * orbitSensitivity;
            spherical.phi -= deltaY * orbitSensitivity;
            spherical.phi = Math.max(minPhi, Math.min(maxPhi, spherical.phi));
            updateCamera();
            previousMouseX = e.clientX;
            previousMouseY = e.clientY;
            if (window.ditherActivity) {
                window.ditherActivity.swirl(deltaX, deltaY);
            }
        }

        function onPointerUp(e) {
            isDragging = false;
            if (e && e.pointerId != null && container.releasePointerCapture) {
                try { container.releasePointerCapture(e.pointerId); } catch (_) { }
            }
        }

        container.addEventListener('pointerdown', onPointerDown);
        container.addEventListener('pointermove', onPointerMove);
        container.addEventListener('pointerup', onPointerUp);
        container.addEventListener('pointercancel', onPointerUp);

        // Zoom (change orbit radius)
        container.addEventListener('wheel', (e) => {
            e.preventDefault();
            spherical.radius += e.deltaY * 0.02;
            spherical.radius = Math.max(minRadius, Math.min(maxRadius, spherical.radius));
            updateCamera();
            if (window.ditherActivity) {
                const rect = container.getBoundingClientRect();
                window.ditherActivity.pulse(rect.left + rect.width / 2, rect.top + rect.height / 2, 0.4, e.deltaY > 0 ? -0.18 : 0.25, 0.45);
            }
        }, { passive: false });

        // Animation loop
        function animate() {
            requestAnimationFrame(animate);

            if (brain && autoRotate) {
                spherical.theta += 0.003;
                updateCamera();
            }

            renderer.render(scene, camera);
        }
        animate();

        // Handle resize
        window.addEventListener('resize', () => {
            const w = container.clientWidth;
            const h = container.clientHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        });
    }
}
