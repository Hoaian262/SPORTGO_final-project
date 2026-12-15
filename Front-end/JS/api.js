(() => {
    const configured = document.querySelector('meta[name="sportgo-api-url"]')?.content;
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    // Docker exposes the static site and the API proxy together on port 18080.
    // Keep the direct backend fallback for the standalone frontend development
    // server, which uses port 5292 for the API.
    const dockerLocal = local && location.port === '18080';
    const base = (configured || (dockerLocal ? location.origin : local ? 'http://localhost:5292' : location.origin)).replace(/\/$/, '');
    const key = 'sportgoAuthSession';
    let refreshing;
    let sessionVersion = 0;

    function session() {
        try {
            const current = JSON.parse(sessionStorage.getItem(key));
            if (!current || current.user?.email || !current.access_token) return current;

            const payload = current.access_token.split('.')[1];
            if (!payload) return current;
            const base64 = payload.replaceAll('-', '+').replaceAll('_', '/');
            const bytes = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), char => char.charCodeAt(0));
            const email = JSON.parse(new TextDecoder().decode(bytes)).email;
            if (email) current.user = { ...(current.user || {}), email };
            return current;
        } catch {
            return null;
        }
    }

    function store(value) {
        if (value) sessionStorage.setItem(key, JSON.stringify(value));
        else sessionStorage.removeItem(key);
    }

    function save(value) {
        sessionVersion++;
        refreshing = null;
        sessionStorage.removeItem('sportgo.showWishlist');
        store(value);
    }

    async function refresh(current, version) {
        try {
            const updated = await request('auth/refresh', {
                method: 'POST', body: { refreshToken: current.refresh_token }
            }, false);
            if (version === sessionVersion) store(updated);
        } catch (error) {
            if (version === sessionVersion) save(null);
            throw error;
        } finally {
            if (version === sessionVersion) refreshing = null;
        }
    }

    async function request(path, { method = 'GET', body, auth = false, keepalive = false } = {}, retry = true) {
        const version = sessionVersion;
        const current = auth ? session() : null;
        const headers = {};
        if (current?.access_token) headers.Authorization = 'Bearer ' + current.access_token;
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        const response = await fetch(base + '/api/' + path, {
            method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive
        });
        if (response.status === 401 && current?.refresh_token && retry) {
            // A delayed 401 may arrive after another request has already refreshed.
            if (version === sessionVersion && current.refresh_token === session()?.refresh_token) {
                refreshing ??= refresh(current, version);
                await refreshing;
            }
            if (version === sessionVersion) return request(path, { method, body, auth, keepalive }, false);
        }
        const data = response.headers.get('content-type')?.includes('json') ? await response.json() : null;
        if (!response.ok) {
            const error = new Error(data?.title || 'Không thể xử lý yêu cầu. Vui lòng thử lại.');
            error.status = response.status;
            throw error;
        }
        // Presentation hint for the next page while the header rechecks auth/me.
        if (path === 'auth/me' && auth && version === sessionVersion) {
            if (data?.role === 'customer') sessionStorage.setItem('sportgo.showWishlist', '1');
            else sessionStorage.removeItem('sportgo.showWishlist');
        }
        return data;
    }

    window.sportGoApi = { request, session, save };

    const path = location.pathname.toLowerCase();
    if (!path.includes('/host/') && !path.includes('/admin/')) {
        const moduleUrl = new URL('./welcome-offer.js', document.currentScript.src);
        import(moduleUrl.href)
            .then(({ scheduleVisitorOffer }) => scheduleVisitorOffer())
            .catch(error => console.warn('SportGo welcome offer', error));
    }
})();
