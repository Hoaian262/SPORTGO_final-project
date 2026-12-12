(() => {
    const configured = document.querySelector('meta[name="sportgo-api-url"]')?.content;
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    const base = (configured || (local ? 'http://localhost:5292' : location.origin)).replace(/\/$/, '');
    const key = 'sportgoAuthSession';
    let refreshing;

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

    function save(value) {
        if (value) sessionStorage.setItem(key, JSON.stringify(value));
        else sessionStorage.removeItem(key);
    }

    async function request(path, { method = 'GET', body, auth = false } = {}, retry = true) {
        const current = auth ? session() : null;
        const headers = {};
        if (current?.access_token) headers.Authorization = 'Bearer ' + current.access_token;
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        const response = await fetch(base + '/api/' + path, {
            method, headers, body: body === undefined ? undefined : JSON.stringify(body)
        });
        if (response.status === 401 && current?.refresh_token && retry) {
            if (!refreshing) {
                refreshing = request('auth/refresh', {
                    method: 'POST', body: { refreshToken: current.refresh_token }
                }, false).then(save).catch(error => {
                    save(null);
                    throw error;
                }).finally(() => { refreshing = null; });
            }
            await refreshing;
            return request(path, { method, body, auth }, false);
        }
        const data = response.headers.get('content-type')?.includes('json') ? await response.json() : null;
        if (!response.ok) {
            const error = new Error(data?.title || 'Không thể xử lý yêu cầu. Vui lòng thử lại.');
            error.status = response.status;
            throw error;
        }
        return data;
    }

    window.sportGoApi = { request, session, save };
})();
