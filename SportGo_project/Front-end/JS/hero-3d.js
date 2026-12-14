// =====================================================
// hero-3d.js - Hero 3D cho SportGo (Three.js, không cần build)
// Dùng: <script type="module" src="JS/hero-3d.js"></script>
// Gắn thuộc tính data-hero-3d vào <header class="site-header">
// Lưu ý: ES module không chạy khi mở file:// -> dùng Live Server.
// =====================================================
const host = document.querySelector("[data-hero-3d]");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let THREE;

// ---------- Tạo texture bằng canvas (không cần file ảnh) ----------
function canvasTexture(width, height, draw) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    draw(c.getContext("2d"), width, height);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

function basketballTexture() {
    return canvasTexture(1024, 512, (ctx, w, h) => {
        ctx.fillStyle = "#e86a1f";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#1a1a1a";
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
        [0.25, 0.75].forEach(u => {
            ctx.beginPath(); ctx.moveTo(w * u, 0); ctx.lineTo(w * u, h); ctx.stroke();
        });
        [0, Math.PI].forEach(phase => {
            ctx.beginPath();
            for (let x = 0; x <= w; x += 8) {
                const y = h / 2 + Math.sin((x / w) * Math.PI * 4 + phase) * h * 0.3;
                x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
            }
            ctx.stroke();
        });
    });
}

function tennisTexture() {
    return canvasTexture(1024, 512, (ctx, w, h) => {
        ctx.fillStyle = "#cfe82b";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 9;
        [1, -1].forEach(dir => {
            ctx.beginPath();
            for (let x = 0; x <= w; x += 8) {
                const y = h / 2 + Math.sin((x / w) * Math.PI * 2) * h * 0.28 * dir;
                x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
            }
            ctx.stroke();
        });
    });
}

function pickleballTexture() {
    return canvasTexture(1024, 512, (ctx, w, h) => {
        ctx.fillStyle = "#f0d63a";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "rgba(60, 50, 0, 0.55)";
        for (let row = 0; row < 14; row++) {
            for (let col = 0; col < 32; col++) {
                const x = col * 32 + (row % 2 ? 16 : 0);
                const y = row * 36 + 18;
                ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
            }
        }
    });
}

function makeBall(texture, radius) {
    return new THREE.Mesh(
        new THREE.SphereGeometry(radius, 48, 32),
        new THREE.MeshStandardMaterial({ map: texture, roughness: 0.55, metalness: 0.05 })
    );
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);

// ---------- Khởi tạo cảnh ----------
function start(hostEl) {
    const canvas = document.createElement("canvas");
    canvas.className = "hero-3d-canvas";
    canvas.setAttribute("aria-label", "Rê chuột trong khung bên phải banner để xoay mô hình 3D");
    canvas.setAttribute("role", "img");
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    camera.position.set(0, 0.4, 9);
    camera.lookAt(0, 0, 0);

    // Ánh sáng
    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(4, 6, 6);
    scene.add(key);
    const rim = new THREE.PointLight(0xb7ed62, 18, 20);
    rim.position.set(-3, 2, 3);
    scene.add(rim);

    // Sàn sân (lưới) + hạt bụi sáng
    const grid = new THREE.GridHelper(26, 26, 0xb7ed62, 0x3b7a63);
    grid.position.set(0, -2.6, -2);
    grid.material.transparent = true;
    grid.material.opacity = 0.28;
    scene.add(grid);

    const particleCount = 120;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 16;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particles = new THREE.Points(
        particleGeometry,
        new THREE.PointsMaterial({ color: 0xb7ed62, size: 0.045, transparent: true, opacity: 0.7 })
    );
    scene.add(particles);

    // Nhóm bóng (nằm bên phải để chừa chỗ cho chữ bên trái)
    const world = new THREE.Group();
    scene.add(world);

    const ballDefs = [
        { texture: basketballTexture(), r: 1.15, x: 2.6, y: 0.2, z: 0, speed: 0.9, phase: 0, spin: [0.25, 0.4] },
        { texture: tennisTexture(), r: 0.55, x: 4.5, y: 1.7, z: -1.2, speed: 1.2, phase: 1.5, spin: [0.5, 0.3] },
        { texture: pickleballTexture(), r: 0.62, x: 1.2, y: -1.2, z: 1.2, speed: 1.0, phase: 3, spin: [0.3, 0.6] }
    ];
    const balls = ballDefs.map(def => {
        const mesh = makeBall(def.texture, def.r);
        world.add(mesh);
        return { ...def, mesh };
    });

    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.95, 0.016, 8, 160),
        new THREE.MeshBasicMaterial({ color: 0xb7ed62, transparent: true, opacity: 0.6 })
    );
    ring.position.set(2.6, 0.2, 0);
    ring.rotation.x = Math.PI / 2.4;
    world.add(ring);

    // ---------- Kích thước theo khung hero ----------
    let narrow = false;
    function resize() {
        const w = hostEl.clientWidth;
        const h = hostEl.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        narrow = w < 820;
        world.scale.setScalar(narrow ? 0.62 : 1);
        world.position.x = narrow ? 1.35 : 1.45;
        hostEl.style.setProperty("--hero3d-base", narrow ? "0.55" : "1");
    }
    new ResizeObserver(resize).observe(hostEl);
    hostEl.prepend(canvas);
    resize();

    // ---------- Rê chuột trong vùng bóng để xoay nhẹ cả cụm ----------
    const controlArea = { left: 0.57, right: 0.94, top: 0.03, bottom: 0.95 };
    const targetRotation = { x: world.rotation.x, y: world.rotation.y };
    let previousPointer = null;

    hostEl.addEventListener("pointermove", event => {
        const rect = hostEl.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        if (x < controlArea.left || x > controlArea.right || y < controlArea.top || y > controlArea.bottom) {
            previousPointer = null;
            return;
        }

        if (previousPointer) {
            targetRotation.y += (event.clientX - previousPointer.x) * 0.003;
            targetRotation.x += (event.clientY - previousPointer.y) * 0.0015;
        }
        previousPointer = { x: event.clientX, y: event.clientY };
    }, { passive: true });
    hostEl.addEventListener("pointerleave", () => {
        previousPointer = null;
    });

    // ---------- Vòng lặp (dừng khi hero khuất hoặc tab ẩn) ----------
    let visible = true;
    let looping = false;
    let last = performance.now();
    const startedAt = last;

    function frame(now) {
        if (!visible || document.hidden) {
            looping = false;
            return;
        }
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        const t = now / 1000;

        const intro = clamp((now - startedAt) / 1600, 0, 1);
        const drop = (1 - easeOutBack(intro)) * 4;

        const progress = clamp(window.scrollY / Math.max(hostEl.offsetHeight, 1), 0, 1);

        balls.forEach(ball => {
            const floatY = Math.sin(t * ball.speed + ball.phase) * 0.22;
            ball.mesh.position.set(ball.x, ball.y + floatY + drop, ball.z);
            ball.mesh.rotation.x += dt * ball.spin[0] * (1 + progress * 3);
            ball.mesh.rotation.y += dt * ball.spin[1] * (1 + progress * 3);
        });

        ring.rotation.z += dt * 0.35;
        particles.rotation.y += dt * 0.03;

        world.position.y = progress * 1.8;
        const rotationEase = 1 - Math.exp(-dt * 5);
        world.rotation.y += (targetRotation.y - world.rotation.y) * rotationEase;
        world.rotation.x += (targetRotation.x - world.rotation.x) * rotationEase;
        camera.lookAt(0, 0, 0);

        hostEl.style.setProperty("--hero3d-fade", String(1 - progress * 0.85));

        renderer.render(scene, camera);
        requestAnimationFrame(frame);
    }

    function kick() {
        if (!looping && visible && !document.hidden) {
            looping = true;
            last = performance.now();
            requestAnimationFrame(frame);
        }
    }

    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        kick();
    }).observe(hostEl);
    document.addEventListener("visibilitychange", kick);
    kick();
}

if (host && !reduceMotion && "IntersectionObserver" in window && "ResizeObserver" in window) {
    import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js")
        .then(module => {
            THREE = module;
            start(host);
        })
        .catch(error => {
            console.warn("Hero 3D đã tắt:", error);
            host.querySelector(".hero-3d-canvas")?.remove();
        });
}
