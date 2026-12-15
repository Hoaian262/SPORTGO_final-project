import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL('../Front-end/JS/' + name, import.meta.url), 'utf8');
const checkout = source('checkout.js');
const draft = JSON.stringify({ venueId: 'a', date: '2026-12-21', slots: [{ id: 'x' }, { id: 'y' }] });

function redirect(search, stored = draft) {
    let target;
    const form = {};
    runInNewContext(checkout, {
        URLSearchParams,
        document: { getElementById: () => form },
        sessionStorage: { getItem: key => key === 'sportgoApiPendingBooking' ? stored : null },
        location: { search, replace: url => { target = url; } },
    });
    return form.hidden ? 'empty' : target;
}

test('Restore a matching selection and preserve the requested slot order', () => {
    assert.equal(redirect(''), 'checkout.html?venue=a&date=2026-12-21&slot=x&slot=y');
    assert.equal(redirect('?venue=a&slots=y,x'), 'checkout.html?venue=a&date=2026-12-21&slot=y&slot=x');
});

test('Do not merge unrelated booking, venue, date or slots with a draft', () => {
    assert.equal(redirect('?booking=b&extra=1'), 'checkout.html?booking=b');
    assert.equal(redirect('?venue=b&extra=1'), 'checkout.html?venue=b');
    assert.equal(redirect('?venue=a&slots=z'), 'checkout.html?venue=a&slot=z');
    assert.equal(redirect('?venue=a&slots=x,x'), 'checkout.html?venue=a&slot=x&slot=x');
    assert.equal(redirect('?date=2026-12-22&venue=a'), 'checkout.html?venue=a&date=2026-12-22');
});

test('Invalid storage leaves the local empty checkout available', () => {
    for (const value of [null, '{', '{"venueId":"a","slots":[null]}']) {
        assert.equal(redirect('', value), 'empty');
    }
});

test('Keep API address and use local text only for missing addresses', () => {
    const window = {};
    runInNewContext(source('courts-data.js'), { window });
    const format = window.sportGoFormatVenueAddress;
    assert.equal(format({ address: '12 Main, West' }, '12 Main, East District'), '12 Main, West');
    assert.equal(format({ address: '  ' }, '12 Main'), '12 Main');
    assert.equal(format({ address: '12 Main, West', district: 'West' }), '12 Main, West');
});
