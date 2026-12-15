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

    function navigate(value) {
        const target = new URL(value, location.href);
        const targetRoute = routeKey(target.href);

        if (target.origin === location.origin && targetRoute === routeKey(location.href)) {
            if (target.hash && target.hash !== location.hash) location.hash = target.hash;
            return;
        }

        if (isHostRoute(target.href)) {
            let destinationIndex = -1;
            for (let index = entries.length - 1; index >= 0; index--) {
                if (entries[index] === targetRoute) {
                    destinationIndex = index;
                    break;
                }
            }

            if (destinationIndex >= 0 && destinationIndex !== currentIndex) {
                history.go(destinationIndex - currentIndex);
                return;
            }

            entries = entries.slice(0, currentIndex + 1);
            const nextIndex = currentIndex + 1;
            entries[nextIndex] = targetRoute;
            saveEntries();
            write(pendingKey, JSON.stringify({ route: targetRoute, index: nextIndex }));
            const stateNow = history.state && typeof history.state === "object" ? history.state : {};
            try { history.replaceState({ ...stateNow, [historyOwnerKey]: owner, [historyIndexKey]: currentIndex }, ""); } catch { }
        } else {
            clear();
        }

        location.assign(target.href);
    }

    window.hostNavigate = navigate;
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
})();
