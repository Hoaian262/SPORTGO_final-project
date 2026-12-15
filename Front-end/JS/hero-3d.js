// =====================================================
// hero-3d.js - Hero 3D cho SportGo (Three.js, không cần build)
// Dùng: <script type="module" src="JS/hero-3d.js"></script>
// Gắn thuộc tính data-hero-3d vào <header class="site-header">
// Chỉ chuyển động tự động, không tương tác chuột.
// Lưu ý: ES module không chạy khi mở file:// -> dùng Live Server.
// =====================================================
const host = document.querySelector("[data-hero-3d]");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let THREE;

const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);

// ---------- Nhiễu 3D ----------
function hash(x, y, z) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Khoảng cách tới hạt gần nhất: tạo da sần
function pebble(x, y, z) {
    const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
    const sx = x - cx < 0.5 ? -1 : 1, sy = y - cy < 0.5 ? -1 : 1, sz = z - cz < 0.5 ? -1 : 1;
    let best = 9;
    for (let i = 0; i < 8; i++) {
        const a = cx + (i & 1 ? sx : 0), b = cy + (i & 2 ? sy : 0), c = cz + (i & 4 ? sz : 0);
        const dx = a + 0.2 + 0.6 * hash(a, b, c) - x;
        const dy = b + 0.2 + 0.6 * hash(b, c, a) - y;
        const dz = c + 0.2 + 0.6 * hash(c, a, b) - z;
        best = Math.min(best, dx * dx + dy * dy + dz * dz);
    }
    return Math.sqrt(best);
}

// ---------- Vẽ texture theo từng điểm trên mặt cầu (không méo ở hai cực) ----------
function sphereMaps(width, shade) {
    const height = width / 2;
    const canvases = [0, 1].map(() => Object.assign(document.createElement("canvas"), { width, height }));
    const contexts = canvases.map(c => c.getContext("2d"));
    const images = contexts.map(ctx => ctx.createImageData(width, height));
    for (let py = 0; py < height; py++) {
        const theta = ((py + 0.5) / height) * Math.PI;
        const sin = Math.sin(theta), y = Math.cos(theta);
        for (let px = 0; px < width; px++) {
            const phi = ((px + 0.5) / width) * Math.PI * 2;
            const out = shade(-Math.cos(phi) * sin, y, Math.sin(phi) * sin);
            const i = (py * width + px) * 4;
            images[0].data.set([out.color[0], out.color[1], out.color[2], 255], i);
            const bump = out.height * 255;
            images[1].data.set([bump, bump, bump, 255], i);
        }
    }
    return canvases.map((canvas, n) => {
        contexts[n].putImageData(images[n], 0, 0);
        const texture = new THREE.CanvasTexture(canvas);
        if (n === 0) texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        return texture;
    });
}

function ball(radius, width, shade, options = {}) {
    const [map, bumpMap] = sphereMaps(width, shade);
    return new THREE.Mesh(
        new THREE.SphereGeometry(radius, 96, 64),
        new THREE.MeshPhysicalMaterial({ map, bumpMap, bumpScale: 2, roughness: 0.6, ...options })
    );
}

// ---------- Bóng rổ: 8 múi, rãnh đen, da sần ----------
function basketball(radius) {
    return ball(radius, 512, (x, y, z) => {
        const side = (y / 0.86) ** 2 + (z / 0.54) ** 2 - 1;
        const gradient = 2 * Math.hypot(y / 0.7396, z / 0.2916) || 1;
        const seam = Math.min(Math.abs(y), Math.abs(z), Math.abs(side) / gradient);
        const line = 1 - smooth(0.011, 0.019, seam);
        const dot = 1 - smooth(0.25, 0.6, pebble(x * 34, y * 34, z * 34));
        const leather = mix([200, 82, 20], [240, 121, 36], dot);
        return {
            color: mix(leather, [28, 17, 12], line),
            height: line > 0.5 ? 0 : 0.45 + dot * 0.4 * smooth(0.02, 0.04, seam)
        };
    }, { clearcoat: 0.25, clearcoatRoughness: 0.5 });
}

// ---------- Bóng đá: 12 ngũ giác + 20 lục giác, có đường may ----------
function soccer(radius) {
    const p = (1 + Math.sqrt(5)) / 2, q = 1 / p;
    const norm = v => { const l = Math.hypot(...v); return v.map(n => n / l); };
    const signs = [-1, 1];
    const pentagons = [], hexagons = [];
    signs.forEach(a => signs.forEach(b => {
        pentagons.push([0, a, b * p], [a, b * p, 0], [b * p, 0, a]);
        hexagons.push([a * q, 0, b * p], [0, b * p, a * q], [b * p, a * q, 0]);
        signs.forEach(c => hexagons.push([a, b, c]));
    }));
    // Trọng số giữ cạnh ngũ giác đúng tỉ lệ của bóng thật
    const faces = [...pentagons.map(v => [...norm(v), 0.9743, true]), ...hexagons.map(v => [...norm(v), 1, false])];
    return ball(radius, 512, (x, y, z) => {
        let first = -9, second = -9, black = false;
        for (const [a, b, c, weight, isPentagon] of faces) {
            const score = (x * a + y * b + z * c) * weight;
            if (score > first) { second = first; first = score; black = isPentagon; }
            else if (score > second) second = score;
        }
        const edge = first - second;
        const seam = 1 - smooth(0.003, 0.008, edge);
        const grain = (pebble(x * 70, y * 70, z * 70) - 0.4) * 10;
        const panel = black ? [24 + grain, 38 + grain, 34 + grain] : [244 + grain, 246 + grain, 241 + grain];
        return { color: mix(panel, [110, 122, 115], seam), height: smooth(0.002, 0.04, edge) };
    }, { bumpScale: 2.5, roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.4 });
}

// ---------- Tennis: đường may cong đúng dạng, lông nỉ ----------
function tennis(radius) {
    const seamPoints = [];
    const a = 0.72, b = 0.28, c = 2 * Math.sqrt(a * b);
    for (let i = 0; i < 240; i++) {
        const t = (i / 240) * Math.PI * 2;
        seamPoints.push([a * Math.cos(t) + b * Math.cos(3 * t), c * Math.sin(2 * t), a * Math.sin(t) - b * Math.sin(3 * t)]);
    }
    return ball(radius, 384, (x, y, z) => {
        let near = 9;
        for (const [u, v, w] of seamPoints) near = Math.min(near, (x - u) ** 2 + (y - v) ** 2 + (z - w) ** 2);
        const fuzz = pebble(x * 60, y * 60, z * 60) - 0.45;
        const distance = Math.sqrt(near) + fuzz * 0.02;
        const line = 1 - smooth(0.035, 0.05, distance);
        const felt = [199 + fuzz * 70, 226 + fuzz * 60, 38 + fuzz * 40];
        return {
            color: mix(felt, [246, 248, 234], line),
            height: clamp(0.5 + fuzz * 0.6) * smooth(0.02, 0.09, distance)
        };
    }, { roughness: 0.95, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xeaff8a) });
}

// ---------- Pickleball: 40 lỗ xuyên thật, chia đều mặt cầu ----------
function pickleball(radius) {
    const holes = Array.from({ length: 40 }, (_, i) => {
        const y = 1 - (2 * (i + 0.5)) / 40, r = Math.sqrt(1 - y * y), angle = i * 2.39996;
        return [Math.cos(angle) * r, y, Math.sin(angle) * r];
    });
    const nearest = (x, y, z) => Math.acos(clamp(Math.max(...holes.map(h => x * h[0] + y * h[1] + z * h[2])), -1, 1));
    const [alpha] = sphereMaps(512, (x, y, z) => {
        const solid = nearest(x, y, z) > 0.12 ? 255 : 0;
        return { color: [solid, solid, solid], height: 0 };
    });
    alpha.colorSpace = THREE.NoColorSpace;
    const outer = ball(radius, 512, (x, y, z) => {
        const rim = 1 - smooth(0.125, 0.165, nearest(x, y, z));
        const mould = 1 - smooth(0.004, 0.009, Math.abs(y));
        return { color: mix(mix([232, 244, 56], [176, 190, 30], rim), [190, 205, 36], mould), height: 1 - rim };
    }, { alphaMap: alpha, alphaTest: 0.5, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.25 });
    const inner = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 0.93, 64, 48),
        new THREE.MeshStandardMaterial({ color: 0x8c9a18, side: THREE.BackSide, alphaMap: alpha, alphaTest: 0.5 })
    );
    outer.add(inner);
    return outer;
}

// ---------- Quả cầu lông: đế nút, 16 lông vũ, 2 vòng chỉ ----------
function featherTexture() {
    const canvas = Object.assign(document.createElement("canvas"), { width: 128, height: 384 });
    const ctx = canvas.getContext("2d");
    ctx.beginPath();
    ctx.moveTo(60, 384);
    ctx.bezierCurveTo(52, 250, 2, 190, 6, 80);
    ctx.bezierCurveTo(10, 4, 118, 4, 122, 80);
    ctx.bezierCurveTo(126, 190, 76, 250, 68, 384);
    ctx.closePath();
    ctx.fillStyle = "#fbfcf8";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(120, 135, 125, 0.35)";
    ctx.lineWidth = 1.4;
    for (let y = 20; y < 340; y += 7) {
        ctx.beginPath();
        ctx.moveTo(0, y - 34); ctx.lineTo(64, y); ctx.lineTo(128, y - 34);
        ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = "#d9d5c4";
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(64, 384); ctx.lineTo(64, 40); ctx.stroke();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
}

function shuttlecock(scale) {
    const group = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xf7f5ea, roughness: 0.7 });
    const add = (geometry, material, y) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.y = y;
        group.add(mesh);
        return mesh;
    };
    add(new THREE.SphereGeometry(0.34, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white, -0.72);
    add(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 48), white, -0.62);
    add(new THREE.CylinderGeometry(0.346, 0.346, 0.09, 48, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x096047, roughness: 0.4 }), -0.6);

    const bottom = 0.26, top = 0.72, low = -0.52, high = 0.82;
    const feather = new THREE.PlaneGeometry(0.34, 1, 1, 12);
    const material = new THREE.MeshStandardMaterial({
        map: featherTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8,
        emissive: 0xffffff, emissiveIntensity: 0.12
    });
    const length = Math.hypot(high - low, top - bottom);
    const tilt = Math.atan2(top - bottom, high - low);
    for (let i = 0; i < 16; i++) {
        const holder = new THREE.Group();
        holder.rotation.y = (i / 16) * Math.PI * 2;
        const mesh = new THREE.Mesh(feather, material);
        mesh.scale.y = length;
        mesh.position.set(0, (low + high) / 2, (bottom + top) / 2);
        mesh.rotation.set(tilt, 0.18, 0, "YXZ");
        holder.add(mesh);
        group.add(holder);
    }
    [-0.26, 0].forEach(y => {
        const r = bottom + ((y - low) / (high - low)) * (top - bottom);
        add(new THREE.TorusGeometry(r, 0.014, 8, 96), white, y).rotation.x = Math.PI / 2;
    });
    group.scale.setScalar(scale);
    return group;
}

// ---------- Vầng sáng mềm ----------
function glow(size, opacity) {
    const canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, "rgba(183,237,98,1)");
    gradient.addColorStop(1, "rgba(183,237,98,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(canvas), transparent: true, opacity, depthWrite: false
    }));
    sprite.scale.setScalar(size);
    return sprite;
}

// Quỹ đạo mảnh có một "vệ tinh" sáng chạy quanh
function orbit(radius, tiltX, tiltZ) {
    const group = new THREE.Group();
    group.rotation.set(tiltX, 0, tiltZ);
    const material = new THREE.MeshBasicMaterial({ color: 0xb7ed62, transparent: true, opacity: 0.45 });
    const line = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.009, 8, 200), material);
    const trail = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.024, 8, 64, 0.7),
        new THREE.MeshBasicMaterial({ color: 0xd8ff9a })
    );
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), trail.material);
    head.position.set(Math.cos(0.7) * radius, Math.sin(0.7) * radius, 0);
    head.add(glow(0.45, 0.8));
    trail.add(head);
    group.add(line, trail);
    return { group, trail };
}

// ---------- Khởi tạo cảnh ----------
function start(hostEl) {
    const canvas = document.createElement("canvas");
    canvas.className = "hero-3d-canvas";
    canvas.setAttribute("aria-hidden", "true"); // chỉ để trang trí
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
    camera.position.set(0, 0, 11);

    // Ánh sáng 3 điểm: chính, phụ, viền lime
    scene.add(new THREE.HemisphereLight(0xffffff, 0x1d4a3a, 1.5));
    [[0xfff4e2, 2.2, -3, 5, 6], [0xbfe3ff, 0.5, 6, 0, 3], [0xb7ed62, 2.4, 5, 2, -4]].forEach(([color, power, x, y, z]) => {
        const light = new THREE.DirectionalLight(color, power);
        light.position.set(x, y, z);
        scene.add(light);
    });

    const world = new THREE.Group();
    scene.add(world);

    const halo = glow(5.4, 0.28);
    halo.position.z = -1.5;
    world.add(halo);

    const orbits = [orbit(2.0, 1.28, 0.16), orbit(2.55, 1.2, -0.3)];
    orbits.forEach(o => world.add(o.group));

    // [vật thể, x, y, z, biên độ nổi, tốc độ, pha, tốc độ quay, góc nghiêng]
    const items = [
        [basketball(1.08), 0, 0, 0, 0.12, 0.9, 0, 0.28, 0.35],
        [soccer(0.56), -1.95, 1.05, -0.5, 0.18, 1.1, 2.1, 0.4, -0.3],
        [tennis(0.42), 1.9, 1.2, -0.3, 0.2, 1.3, 1.2, 0.55, 0.5],
        [pickleball(0.5), -1.45, -1.25, 1.0, 0.16, 1.0, 3.4, 0.45, 0.4],
        [shuttlecock(0.82), 2.0, -0.95, 0.5, 0.18, 0.85, 4.6, 0.6, -0.7]
    ].map(([object, x, y, z, lift, speed, phase, spin, tilt]) => {
        const holder = new THREE.Group();
        holder.rotation.z = tilt;
        holder.add(object);
        world.add(holder);
        return { holder, object, x, y, z, lift, speed, phase, spin, tilt };
    });

    // Hạt sáng
    const positions = new Float32Array(70 * 3).map((_, i) => (Math.random() - 0.5) * [9, 6, 4][i % 3]);
    const dust = new THREE.Points(
        new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(positions, 3)),
        new THREE.PointsMaterial({ color: 0xd8ff9a, size: 0.035, transparent: true, opacity: 0.65 })
    );
    world.add(dust);

    // ---------- Đặt cụm vào nửa phải, tự co theo khung hero ----------
    let baseY = 0;
    function resize() {
        const w = hostEl.clientWidth;
        const h = hostEl.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
        const halfW = halfH * camera.aspect;
        const narrow = w < 820;
        const room = narrow ? halfW * 1.7 : halfW * 0.95;       // bề ngang dành cho cụm
        world.scale.setScalar(clamp(Math.min(room / 5.4, (halfH * 2 * 0.7) / 3.8), 0.3, 1.1));
        world.position.x = narrow ? 0 : halfW * 0.46;
        baseY = -halfH * (narrow ? 0.2 : 0.08);                  // chừa chỗ cho menu phía trên
        hostEl.style.setProperty("--hero3d-base", narrow ? "0.45" : "1");
    }
    new ResizeObserver(resize).observe(hostEl);
    hostEl.prepend(canvas);
    resize();

    // ---------- Vòng lặp (dừng khi hero khuất hoặc tab ẩn) ----------
    let visible = true;
    let looping = false;
    const startedAt = performance.now();

    function frame(now) {
        if (!visible || document.hidden) {
            looping = false;
            return;
        }
        const t = (now - startedAt) / 1000;
        const progress = clamp(window.scrollY / Math.max(hostEl.offsetHeight, 1));

        items.forEach((item, i) => {
            const intro = clamp((t - i * 0.12) / 1.3);          // rơi vào lần lượt
            const float = Math.sin(t * item.speed + item.phase);
            item.holder.position.set(item.x, item.y + float * item.lift + (1 - easeOutBack(intro)) * 4, item.z);
            item.holder.rotation.z = item.tilt + float * 0.08;
            item.object.rotation.y = t * item.spin + item.phase;
        });
        orbits[0].trail.rotation.z = t * 0.9;
        orbits[1].trail.rotation.z = -t * 0.6 + 2;
        halo.material.opacity = 0.24 + Math.sin(t * 1.2) * 0.06;
        dust.rotation.y = Math.sin(t * 0.15) * 0.3;
        dust.position.y = Math.sin(t * 0.4) * 0.12;
        world.position.y = baseY + progress * 1.8;

        hostEl.style.setProperty("--hero3d-fade", String(1 - progress * 0.85));
        renderer.render(scene, camera);
        requestAnimationFrame(frame);
    }

    function kick() {
        if (!looping && visible && !document.hidden) {
            looping = true;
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

function loadHero() {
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

if (host && !reduceMotion && !navigator.connection?.saveData &&
    matchMedia("(min-width: 769px) and (pointer: fine)").matches &&
    "IntersectionObserver" in window && "ResizeObserver" in window) {
    const schedule = () => {
        if (window.requestIdleCallback) window.requestIdleCallback(loadHero);
        else setTimeout(loadHero, 0);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
}
