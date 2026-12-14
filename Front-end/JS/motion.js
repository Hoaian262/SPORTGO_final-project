// =====================================================
// motion.js - Scroll animation nhẹ (không phụ thuộc thư viện)
// Dùng: <script src="JS/motion.js"></script> đặt SAU courts-data.js
// =====================================================
(() => {
    const counters = document.querySelectorAll("[data-count]");
    const courts = window.courts;
    if (Array.isArray(courts)) {
        const courtCount = document.querySelector('[data-count="courts"]');
        const sportCount = document.querySelector('[data-count="sports"]');
        if (courtCount) courtCount.textContent = courts.length;
        if (sportCount) sportCount.textContent = new Set(courts.map(court => court.sport)).size;
    }

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;

    document.documentElement.classList.add("js-motion");

    // ---------- 1. Tách chữ tiêu đề hero để trượt lên từng từ ----------
    const heroTitle = document.querySelector(".hero-content h1");
    if (heroTitle) {
        const text = heroTitle.textContent.trim();
        heroTitle.setAttribute("aria-label", text);
        heroTitle.textContent = "";
        text.split(/\s+/).forEach((word, index) => {
            const outer = document.createElement("span");
            outer.className = "hero-word";
            outer.setAttribute("aria-hidden", "true");
            const inner = document.createElement("span");
            inner.style.setProperty("--i", index);
            inner.textContent = word;
            outer.appendChild(inner);
            heroTitle.appendChild(outer);
            heroTitle.appendChild(document.createTextNode(" "));
        });
    }

    // ---------- 2. Reveal khi cuộn ----------
    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
        });
    }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });

    function tag(element, index) {
        if (element.classList.contains("js-reveal")) return;
        element.classList.add("js-reveal");
        element.style.setProperty("--d", `${(index % 6) * 80}ms`);
        observer.observe(element);
    }

    const selectors = [
        ".home-section-heading", ".home-court-card", ".home-ranking-panel",
        ".home-booking-step", ".home-booking-cta", ".home-stat",
        ".about-block", ".detail-section"
    ];
    document.querySelectorAll(selectors.join(",")).forEach(tag);

    // Thẻ sân ở courts.html được render bằng JS -> theo dõi thẻ mới
    const grid = document.getElementById("court-grid");
    if (grid) {
        const tagAll = () => grid.querySelectorAll(".court-card").forEach(tag);
        new MutationObserver(tagAll).observe(grid, { childList: true });
        tagAll();
    }

    // ---------- 3. Thanh tiến độ cuộn + parallax chữ hero ----------
    const bar = document.createElement("div");
    bar.className = "scroll-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);

    const heroContent = document.querySelector("[data-hero-3d] .hero-content");
    let ticking = false;

    function onScroll() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
            const max = document.documentElement.scrollHeight - window.innerHeight;
            bar.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
            if (heroContent) {
                const offset = Math.min(Math.max(window.scrollY, 0), 520);
                heroContent.style.setProperty("--hero-offset", `${offset * 0.18}px`);
                heroContent.style.setProperty("--hero-opacity", String(1 - offset / 520));
            }
            ticking = false;
        });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // ---------- 4. Đếm số khi số liệu xuất hiện ----------
    const counterObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            counterObserver.unobserve(entry.target);
            const el = entry.target;
            const target = Number(el.textContent);
            const duration = 1400;
            const begin = performance.now();
            (function step(now) {
                const p = Math.min((now - begin) / duration, 1);
                el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString("vi-VN");
                if (p < 1) requestAnimationFrame(step);
            })(begin);
        });
    }, { threshold: 0.6 });
    counters.forEach(el => counterObserver.observe(el));
})();
