// Check the saved local server via pgAdmin's browser API, without logging credentials.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const env = readFileSync(new URL('.env',import.meta.url),'utf8');
const root='http://127.0.0.1:15050';
let cookie='', csrf='';
async function request(path, body) {
    const form=body instanceof URLSearchParams;
    const headers={cookie,'X-pgA-CSRFToken':csrf,Origin:root,Referer:root+'/login'};
    if(body && !form) headers['Content-Type']='application/json';
    const res=await fetch(root+path,{
        method:body?'POST':'GET',redirect:'manual',headers,
        body:form?body:JSON.stringify(body)
    });
    for(const c of res.headers.getSetCookie())
        if(c.startsWith('pga4_session=')) cookie=c.split(';')[0];
    const html=await res.text();
    csrf=html.match(/"csrfToken": "([^"]+)"/)?.[1] || csrf;
    assert.ok(res.ok || (form && res.status===302),path+' HTTP '+res.status);
    return html;
}
await request('/login');
await request('/authenticate/login',new URLSearchParams({
    email:'admin@sportgo.localhost.com',
    password:env.match(/^DEV_PGADMIN_PASSWORD=(.+)$/m)[1].trim(),csrf_token:csrf
}));
await request('/browser/');
const result=JSON.parse(await request('/browser/server/connect/1/1',{
    password:env.match(/^DEV_DB_PASSWORD=(.+)$/m)[1].trim(), save_password:false
}));
assert.ok(result.success && result.data.connected && result.data.db==='sportgo');
console.log('PASS pgAdmin login and connection to sportgo');
