import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../Front-end/JS/api.js', import.meta.url), 'utf8');
const expired = { access_token: 'old', refresh_token: 'initial' };
const renewed = { access_token: 'new', refresh_token: 'rotated' };

function client(fetch, port = '') {
    const window = {};
    const storage = new Map();
    runInNewContext(source, {
        window, fetch, document: { querySelector: () => null }, location: {hostname:'localhost', port, origin:`http://localhost${port ? ':' + port : ''}`, pathname:'/admin/index.html'},
        sessionStorage: {
            getItem: k => storage.get(k) ?? null,
            setItem: (k,v) => storage.set(k,v),
            removeItem: k => storage.delete(k)
        }
    });
    window.sportGoApi.save(expired);
    return window.sportGoApi;
}

test('uses the Docker frontend origin for proxied API requests', async () => {
    let requestedUrl;
    const api = client(async url => {
        requestedUrl = url;
        return Response.json(true);
    }, '18080');

    assert.equal(await api.request('auth/me'), true);
    assert.equal(requestedUrl, 'http://localhost:18080/api/auth/me');
});

test('concurrent and delayed unauthorized responses share one rotation', async () => {
    let count = 0;
    const delayed = Promise.withResolvers();
    const api = client(async (url, options) => {
        if (url.endsWith('/refresh')) {
            count++;
            return Response.json(renewed);
        }
        if (options.headers.Authorization === 'Bearer new') return Response.json(true);
        if (url.endsWith('/late')) await delayed.promise;
        return new Response(null, {status:401});
    });
    const get = path => api.request(path, {auth:true});
    const late = get('late');
    assert.deepEqual(await Promise.all([get('one'),get('two')]), [true,true]);
    delayed.resolve();
    assert.equal(await late,true);
    assert.equal(count,1);
});

for (const next of [null, {access_token:'other'}]) {
    test('pending refresh cannot undo ' + (next ? 'account switch' : 'logout'), async () => {
        const started = Promise.withResolvers();
        const finish = Promise.withResolvers();
        let writes = 0;
        const api = client(async url => {
            if (url.endsWith('/refresh')) {
                started.resolve();
                await finish.promise;
                return Response.json(renewed);
            }
            writes++;
            return new Response(null,{status:401});
        });
        const write = api.request('bookings',{method:'POST',auth:true});
        await started.promise;
        api.save(next);
        finish.resolve();
        await assert.rejects(write);
        assert.equal(api.session()?.access_token,next?.access_token);
        assert.equal(writes,1);
    });
}
