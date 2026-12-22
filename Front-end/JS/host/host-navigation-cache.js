(() => {
    const api = window.sportGoApi;
    const session = api?.session?.();
    const sessionUser = session?.user?.id || session?.user?.email || session?.userId || "host-session";
    const owner = String(sessionUser);
    const historyIndexKey = "sportGoHostNavigationIndex";
    const historyOwnerKey = "sportGoHostNavigationOwner";
    const entriesKey = `sportGoHostNavigationEntries:${encodeURIComponent(owner)}`;
    const pendingKey = `sportGoHostNavigationPending:${encodeURIComponent(owner)}`;

    const read = key => {
        try { return sessionStorage.getItem(key); } catch { return null; }
    };
    const write = (key, value) => {
        try { sessionStorage.setItem(key, value); } catch { }
    };
    const remove = key => {
        try { sessionStorage.removeItem(key); } catch { }
    };
    const routeKey = value => {
        const url = new URL(value, location.href);
        const pathname = url.pathname === "/host/" ? "/host/index.html" : url.pathname;
        return `${pathname}${url.search}`;
    };
    const isHostRoute = value => {
        const url = new URL(value, location.href);
        return url.origin === location.origin && (url.pathname === "/host" || url.pathname.startsWith("/host/"));
    };
    const saveEntries = () => write(entriesKey, JSON.stringify(entries));

    let entries = [];
    try { entries = JSON.parse(read(entriesKey) || "[]"); } catch { entries = []; }

    const state = history.state && typeof history.state === "object" ? history.state : {};
    const pending = (() => {
        try { return JSON.parse(read(pendingKey) || "null"); } catch { return null; }
    })();
    const currentRoute = routeKey(location.href);
    let currentIndex;

    if (state[historyOwnerKey] === owner && Number.isInteger(state[historyIndexKey])) {
        currentIndex = state[historyIndexKey];
    } else if (pending?.route === currentRoute && Number.isInteger(pending.index)) {
        currentIndex = pending.index;
        try { history.replaceState({ ...state, [historyOwnerKey]: owner, [historyIndexKey]: currentIndex }, ""); } catch { }
        remove(pendingKey);
    } else {
        entries = [currentRoute];
        currentIndex = 0;
        try { history.replaceState({ ...state, [historyOwnerKey]: owner, [historyIndexKey]: currentIndex }, ""); } catch { }
    }

    entries[currentIndex] = currentRoute;
    saveEntries();

    function clear() {
        remove(entriesKey);
        remove(pendingKey);
    }
    window.hostNavigationCache = { clear };

    let navigationSequence = 0;
    const loadedPageScripts = new Set([...document.querySelectorAll('script[src*="/JS/host/"]')]
        .map(script => new URL(script.getAttribute("src"), location.href).pathname.split("/").pop())
        .filter(name => !/host-layout|host-support|host-navigation-cache/.test(name)));
    const sharedStyle = href => /(?:^|\/)(?:host\.css|host-support\.css|responsive\.css|all\.min\.css)$/.test(new URL(href, location.href).pathname) ||
        new URL(href, location.href).hostname === "fonts.googleapis.com";
    document.querySelectorAll('link[rel~="stylesheet"][href]').forEach(link => {
        if (!sharedStyle(link.href)) link.dataset.hostRouteStyle = "";
    });

    async function syncRouteStyles(next, target) {
        const wanted = [...next.querySelectorAll('link[rel~="stylesheet"][href]')]
            .map(source => new URL(source.getAttribute("href"), target.href))
            .filter(url => url.origin === location.origin && !sharedStyle(url.href));
        const current = [...document.querySelectorAll("link[data-host-route-style]")];
        const currentUrls = new Set(current.map(link => link.href));
        const additions = wanted.filter(url => !currentUrls.has(url.href));

        await Promise.all(additions.map(url => new Promise(resolve => {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = url.href;
            link.dataset.hostRouteStyle = "";
            link.onload = resolve;
            link.onerror = resolve;
            document.head.append(link);
            setTimeout(resolve, 4000);
        })));
        for (const link of current) if (!wanted.some(url => url.href === link.href)) link.remove();
    }

    async function renderRoute(target, push = true) {
        const sequence = ++navigationSequence;
        if (window.hostReady && !(await window.hostReady)) return;
        const response = await fetch(target.href, { headers: { "X-Requested-With": "SportGo-Host" } });
        if (!response.ok) throw new Error(`Không thể mở trang Host (${response.status}).`);
        const html = await response.text();
        if (sequence !== navigationSequence) return;
        const next = new DOMParser().parseFromString(html, "text/html");
        await syncRouteStyles(next, target);
        if (sequence !== navigationSequence) return;
        const currentArea = document.querySelector(".main-area");
        const nextArea = next.querySelector(".main-area");
        if (!currentArea || !nextArea) throw new Error("Trang Host đích không có layout hợp lệ.");

        const nextHeader = nextArea.querySelector(".top-header");
        const currentHeader = currentArea.querySelector(".top-header");
        if (nextHeader && currentHeader) currentHeader.replaceWith(nextHeader);
        for (const child of [...currentArea.children]) if (!child.matches(".top-header")) child.remove();
        for (const child of [...nextArea.children]) if (!child.matches(".top-header")) currentArea.append(child);
        document.querySelectorAll("body > :not(.host-layout):not(script):not(.toast-container):not(.support-contact-overlay)").forEach(node => node.remove());
        for (const child of [...next.body.children]) {
            if (child.matches(".host-layout, script")) continue;
            document.body.append(document.importNode(child, true));
        }
        document.title = next.title;
        document.querySelectorAll("#sidebar .menu-item").forEach(item => {
            const itemUrl = new URL(item.href, location.href);
            item.classList.toggle("active", itemUrl.pathname === target.pathname);
        });
        if (push) history.pushState({ ...(history.state || {}), sportGoHostSpa: true }, "", target.href);
        window.scrollTo(0, 0);

        const pageScripts = [...next.querySelectorAll('script[src*="/JS/host/"]')]
            .filter(script => !/host-layout|host-support|host-navigation-cache/.test(script.getAttribute("src")));
        for (const script of pageScripts) {
            const sourceUrl = new URL(script.getAttribute("src"), target.href);
            const name = sourceUrl.pathname.split("/").pop();
            if (!loadedPageScripts.has(name)) {
                if (script.type === "module") await import(sourceUrl.href);
                else await new Promise((resolve, reject) => {
                    const loaded = document.createElement("script");
                    loaded.src = sourceUrl.href;
                    loaded.onload = resolve;
                    loaded.onerror = reject;
                    document.body.append(loaded);
                });
                loadedPageScripts.add(name);
            }
            if (sequence !== navigationSequence) return;
            window.dispatchEvent(new CustomEvent("host:page-load", {
                detail: { script: name }
            }));
        }
    }

    function navigate(value, push = true) {
        const target = new URL(value, location.href);
        const targetRoute = routeKey(target.href);

        if (target.origin === location.origin && targetRoute === routeKey(location.href)) {
            if (target.hash && target.hash !== location.hash) location.hash = target.hash;
            return;
        }

        if (isHostRoute(target.href)) {
            renderRoute(target, push).catch(error => {
                console.error("SportGo Host navigation", error);
                window.showToast?.("Không thể tải trang. Vui lòng thử lại.", "error");
            });
            return;
        }
        clear();
        location.assign(target.href);
    }

    window.hostNavigate = navigate;
    window.addEventListener("popstate", () => {
        if (isHostRoute(location.href)) renderRoute(new URL(location.href), false).catch(error => {
            console.error("SportGo Host navigation", error);
            window.showToast?.("Không thể tải trang. Vui lòng thử lại.", "error");
        });
    });
    document.addEventListener("click", event => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const eventElement = event.target instanceof Element ? event.target : event.target.parentElement;
        const link = eventElement?.closest("a[href]");
        if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;

        const target = new URL(link.href, location.href);
        if (target.origin !== location.origin || !isHostRoute(target.href)) return;

        event.preventDefault();
        navigate(target.href);
    });
    document.addEventListener("click", event => {
        const element = event.target instanceof Element ? event.target : event.target.parentElement;
        if (!element?.closest("#profileTrigger, #profileDropdown")) document.getElementById("profileDropdown")?.classList.remove("show");
        if (element?.closest("#mobileMenuBtn")) document.getElementById("sidebar")?.classList.toggle("mobile-open");
        if (element?.closest("#notificationBtn")) { event.preventDefault(); navigate("/host/notifications.html"); }
        if (element?.closest("[data-profile-action='profile']")) { event.preventDefault(); navigate("/host/profile.html"); }
        if (element?.closest("[data-profile-action='password']")) { event.preventDefault(); navigate("/host/change-password.html"); }
        if (element?.closest("#profileTrigger")) {
            const dropdown = document.getElementById("profileDropdown");
            dropdown?.classList.toggle("show");
        }
        if (element?.closest("#logoutBtn")) {
            if (!confirm("Bạn có chắc chắn muốn đăng xuất?")) return;
            const api = window.sportGoApi;
            Promise.resolve(api?.session() ? api.request("auth/logout", { method: "POST", auth: true }) : null)
                .catch(() => {})
                .finally(() => {
                    window.hostNavigationCache?.clear?.();
                    api?.save(null);
                    location.replace("../index.html");
                });
        }
    }, true);
})();
