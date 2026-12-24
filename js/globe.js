// Globe initializer
export function initializeGlobe() {
    setTimeout(() => {
        const canvas = document.getElementById('globeCanvas');
        if (!canvas) {
            console.error('Globe canvas not found');
            return;
        }

        // Use full window dimensions
        let width = window.innerWidth;
        let height = window.innerHeight;
        canvas.width = width;
        canvas.height = height;

        console.log('Globe canvas dimensions:', width, height);

        // Load Three.js dynamically
        function loadThreeJS(callback) {
            if (window.THREE && window.THREE.OrbitControls) {
                console.log('Three.js already loaded');
                callback();
                return;
            }
            if (window.THREE) {
                // Three.js loaded but not OrbitControls
                console.log('Loading OrbitControls...');
                const controlsScript = document.createElement('script');
                controlsScript.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js';
                controlsScript.onload = callback;
                document.head.appendChild(controlsScript);
                return;
            }
            console.log('Loading Three.js...');
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
            script.onload = () => {
                console.log('Three.js loaded, loading OrbitControls...');
                // Load OrbitControls
                const controlsScript = document.createElement('script');
                controlsScript.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js';
                controlsScript.onload = () => {
                    console.log('OrbitControls loaded');
                    callback();
                };
                document.head.appendChild(controlsScript);
            };
            document.head.appendChild(script);
        }

        loadThreeJS(() => initGlobeScene());

        function initGlobeScene() {
            console.log('Initializing globe scene...');
            // Three.js setup
            const scene = new THREE.Scene();
            scene.background = new THREE.Color(0x000011);

            const camera = new THREE.PerspectiveCamera(45, canvas.width / canvas.height, 0.1, 1000);
            camera.position.z = 3;

            const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
            renderer.setSize(canvas.width, canvas.height);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

            // Orbit controls
            const controls = new THREE.OrbitControls(camera, renderer.domElement);
            controls.enableDamping = true;
            controls.dampingFactor = 0.05;
            controls.minDistance = 1.5;
            controls.maxDistance = 10;
            controls.enablePan = false;

            // Create Earth - high resolution sphere
            const geometry = new THREE.SphereGeometry(1, 128, 128);

            // Load high-res texture from NASA Blue Marble
            const textureLoader = new THREE.TextureLoader();
            const earthTexture = textureLoader.load(
                'https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg',
                (texture) => {
                    console.log('Earth texture loaded');
                    // Enable anisotropic filtering for better quality at angles
                    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
                    renderer.render(scene, camera);
                },
                undefined,
                (err) => { console.error('Texture load error:', err); }
            );

            const material = new THREE.MeshPhongMaterial({
                map: earthTexture,
                bumpScale: 0.05,
                shininess: 5,
            });

            const earth = new THREE.Mesh(geometry, material);
            scene.add(earth);

            // Add atmosphere glow
            const atmosphereGeom = new THREE.SphereGeometry(1.02, 64, 64);
            const atmosphereMat = new THREE.MeshBasicMaterial({
                color: 0x4488ff,
                transparent: true,
                opacity: 0.1,
                side: THREE.BackSide
            });
            const atmosphere = new THREE.Mesh(atmosphereGeom, atmosphereMat);
            scene.add(atmosphere);

            // Lighting
            const ambientLight = new THREE.AmbientLight(0x333333);
            scene.add(ambientLight);

            const sunLight = new THREE.DirectionalLight(0xffffff, 1.5);
            sunLight.position.set(5, 3, 5);
            scene.add(sunLight);

            // Stars background
            const starsGeometry = new THREE.BufferGeometry();
            const starPositions = [];
            for (let i = 0; i < 2000; i++) {
                const r = 100;
                const theta = Math.random() * Math.PI * 2;
                const phi = Math.acos(2 * Math.random() - 1);
                starPositions.push(
                    r * Math.sin(phi) * Math.cos(theta),
                    r * Math.sin(phi) * Math.sin(theta),
                    r * Math.cos(phi)
                );
            }
            starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
            const starsMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 0.5 });
            const stars = new THREE.Points(starsGeometry, starsMaterial);
            scene.add(stars);

            // Predefined pins - add your locations here
            const pins = [
                { title: "Boston, Massachusetts", note: "Home (for now)", lat: 42.3601, lng: -71.0589 },
                { title: "Chapel Hill, NC", note: "Birthplace", lat: 35.9132, lng: -79.0558 },
                { title: "Hershey, PA", note: "High School", lat: 40.2854, lng: -76.6505 },
                { title: "Black Rock City, NV", note: "Burning Man 2x", lat: 40.7864, lng: -119.2065 },
                { title: "Landmannalaugar, Iceland", note: "Beautiful painted mountains", lat: 63.9930, lng: -19.0617 },
                { title: "Lake Como, Italy", note: "Nice place", lat: 46.0160, lng: 9.2572 },
                { title: "San Jose, Costa Rica", note: "Volcanic sand and rainforests with monkeys", lat: 9.9281, lng: -84.0907 },
                { title: "Madrid, Spain", note: "Cured meats and fast trains", lat: 40.4168, lng: -3.7038 },
                { title: "Rovinj, Croatia", note: "Clear and harmless jelly fish", lat: 45.0812, lng: 13.6387 }
            ];

            const pinMeshes = [];
            const raycaster = new THREE.Raycaster();
            const mouse = new THREE.Vector2();

            // Convert lat/lng to 3D position
            function latLngToVector3(lat, lng, radius = 1.01) {
                const phi = (90 - lat) * (Math.PI / 180);
                const theta = (lng + 180) * (Math.PI / 180);
                return new THREE.Vector3(
                    -radius * Math.sin(phi) * Math.cos(theta),
                    radius * Math.cos(phi),
                    radius * Math.sin(phi) * Math.sin(theta)
                );
            }

            // Create pin mesh - teardrop/pin shape
            function createPinMesh(lat, lng, color = 0xff3333) {
                const group = new THREE.Group();

                // Pin head (small sphere) - on top, away from globe
                const headGeom = new THREE.SphereGeometry(0.012, 12, 12);
                const headMat = new THREE.MeshBasicMaterial({ color: color });
                const head = new THREE.Mesh(headGeom, headMat);
                head.position.y = 0.025;

                // Pin stem (thin cone pointing down into globe)
                const stemGeom = new THREE.ConeGeometry(0.004, 0.025, 8);
                const stemMat = new THREE.MeshBasicMaterial({ color: 0xcccccc });
                const stem = new THREE.Mesh(stemGeom, stemMat);
                stem.position.y = 0.0125;

                group.add(head);
                group.add(stem);

                // Position and orient the pin - pointing outward from globe center
                const pos = latLngToVector3(lat, lng, 1.0);
                group.position.copy(pos);
                group.lookAt(new THREE.Vector3(0, 0, 0));
                group.rotateX(-Math.PI / 2);

                return group;
            }

            // Create all pins
            function renderPins() {
                pins.forEach((pin, i) => {
                    const mesh = createPinMesh(pin.lat, pin.lng, 0xff4444);
                    scene.add(mesh);
                    pinMeshes.push({ mesh, data: pin });
                });
            }

            // Show pin modal
            function showPinModal(pin) {
                const modal = document.getElementById('pinModal');
                if (modal) {
                    document.getElementById('modalTitle').textContent = pin.title;
                    document.getElementById('modalNote').textContent = pin.note;
                    modal.classList.add('visible');
                }
            }

            // Close modal
            const closeBtn = document.getElementById('closeModal');
            if (closeBtn) {
                closeBtn.addEventListener('click', () => {
                    document.getElementById('pinModal').classList.remove('visible');
                });
            }

            // Click handler for pins
            canvas.addEventListener('click', (event) => {
                const rect = canvas.getBoundingClientRect();
                mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
                mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

                raycaster.setFromCamera(mouse, camera);

                // Check if clicked on a pin
                const allPinMeshes = pinMeshes.flatMap(pm => pm.mesh.children);
                const pinIntersects = raycaster.intersectObjects(allPinMeshes);
                if (pinIntersects.length > 0) {
                    const clickedMesh = pinIntersects[0].object.parent;
                    const pinData = pinMeshes.find(pm => pm.mesh === clickedMesh);
                    if (pinData) {
                        showPinModal(pinData.data);
                    }
                }
            });

            // Close modal on background click
            const pinModal = document.getElementById('pinModal');
            if (pinModal) {
                pinModal.addEventListener('click', (e) => {
                    if (e.target.id === 'pinModal') {
                        e.target.classList.remove('visible');
                    }
                });
            }

            // Render pins
            renderPins();

            // Handle resize - use full window
            function onResize() {
                const w = window.innerWidth;
                const h = window.innerHeight;
                canvas.width = w;
                canvas.height = h;
                camera.aspect = w / h;
                camera.updateProjectionMatrix();
                renderer.setSize(w, h);
            }
            window.addEventListener('resize', onResize);
            // Call resize immediately to ensure proper sizing
            onResize();

            // Animation loop
            let animationId;
            function animate() {
                animationId = requestAnimationFrame(animate);
                controls.update();
                renderer.render(scene, camera);
            }
            console.log('Starting globe animation');
            animate();

            // Cleanup on tab change
            const originalLoadTab = window.loadTabCleanup || (() => { });
            window.loadTabCleanup = () => {
                if (animationId) cancelAnimationFrame(animationId);
                originalLoadTab();
            };

        } // end initGlobeScene
    }, 100);
}
