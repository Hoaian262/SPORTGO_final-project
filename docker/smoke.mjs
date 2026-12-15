// Node 20+, local demo environment only. Never print tokens or mail bodies.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
const env = readFileSync(new URL('.env',import.meta.url),'utf8');
const password = env.match(/^DEV_DEMO_PASSWORD=(.+)$/m)[1].trim();
for (const script of ['api.js','court-detail.js']) {
    const response=await fetch('http://127.0.0.1:18080/JS/'+script);
    assert.ok(response.ok && !(await response.text()).includes('localhost:5292'));
}
console.log('PASS frontend API routing');
const base='http://127.0.0.1:18080/api/';
let bearer;
async function api(path, body, method=body?'POST':'GET') {
    const headers={'Content-Type':'application/json'};
    if (bearer) headers.Authorization='Bearer '+bearer;
    const response=await fetch(base+path,{method,headers,body:JSON.stringify(body),redirect:'error'});
    if (!response.ok) throw Error(path+' HTTP '+response.status);
    const text=await response.text();
    return text && JSON.parse(text);
}
async function login(email,role){
    bearer=null;
    bearer=(await api('auth/login',{email,password})).access_token;
    const me=await api('auth/me');
    assert.equal(me.role,role);
    console.log('PASS login',role);
}
for (const role of ['customer','host','admin']) await login(role+'@sportgo.test',role);
bearer=null;
const email='qa'+Date.now()+'@sportgo.test';
const inbox='http://127.0.0.1:18025/api/v1/';
async function mail(){
    for(let i=0;i<30;i++){
        const list=await (await fetch(inbox+'messages')).json();
        const msg=list.messages.find(m=>m.To.some(t=>t.Address===email));
        if(msg) return (await fetch(inbox+'message/'+msg.ID)).json();
        await wait(1000);
    }
    throw Error('Mailpit timeout');
}
await api('auth/register',{email,password,fullName:'QA Local'});
const confirmation=await mail();
const tokenHash=confirmation.HTML.match(/token_hash=([a-zA-Z0-9_-]+)/)?.[1];
assert.ok(tokenHash,'Missing verification link');
await api('auth/verify-email',{tokenHash});
console.log('PASS signup, Mailpit, verification');
await login(email,'customer');
assert.equal((await api('customer/welcome-offer')).code,'SPORTGO10');
const venue=(await api('catalog/venues')).items.find(v=>v.slug==='sportgo-demo');
const court=(await api('catalog/venues/'+venue.id)).courts[0];
const day=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
const slotsUrl='catalog/courts/'+court.id+'/slots?date='+day;
const slots=(await api(slotsUrl)).filter(slot=>slot.status==='available');
assert.ok(slots.length>=2,'Need two available demo slots');
async function abandonPending(path,slotId) {
    assert.equal((await api(path)).status,'pending_payment');
    await api(path,undefined,'DELETE');
    const released=(await api(slotsUrl)).find(slot=>slot.id===slotId);
    assert.equal(released?.status,'available','Slot was not released');
}
const booking=await api('bookings',{venueId:venue.id,slotIds:[slots[0].id],contactName:'QA Local',contactPhone:'0900000000',contactEmail:email});
const url='bookings/'+booking.booking_id;
const checkout=await api(url+'/checkout',{services:[],voucherCode:'SPORTGO10'},'PUT');
assert.equal(checkout.discount_amount,15000);
assert.equal(checkout.total_amount,135000);
assert.equal(await api('customer/welcome-offer'),'');
console.log('PASS booking, checkout, voucher reservation');
await abandonPending(url,slots[0].id);
assert.equal((await api('customer/welcome-offer')).code,'SPORTGO10');
console.log('PASS pending booking removed, slot and voucher released');

for (const path of ['host/dashboard','admin/dashboard']) {
    const result=await fetch(base+path,{headers:{Authorization:'Bearer '+bearer}});
    assert.equal(result.status,403);
}
const other=(await api('auth/login',{email:'customer@sportgo.test',password})).access_token;
const reserve=token=>fetch(base+'bookings',{
    method:'POST',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
    body:JSON.stringify({venueId:venue.id,slotIds:[slots[1].id],contactName:'QA Local',contactPhone:'0900000000'})
});
const tokens=[bearer,other];
const results=await Promise.all(tokens.map(reserve));
assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
const winner=results.findIndex(r=>r.status===201);
const held=await results[winner].json();
bearer=tokens[winner];
await abandonPending('bookings/'+held.booking_id,slots[1].id);
bearer=tokens[0];
await api('auth/logout',undefined,'POST');
bearer=null;
console.log('PASS role restrictions, competing customers and logout');
