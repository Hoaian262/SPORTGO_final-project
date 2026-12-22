import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../Front-end/dist/', import.meta.url));
const site = 'https://frontend-check.invalid';
const api = new URL(process.env.SPORTGO_API_URL).origin;
const pages = [
    'index.html', 'about.html', 'booking-history.html', 'change-password.html',
    'checkout.html', 'contact.html', 'courts-details.html', 'courts.html',
    'payment-result.html', 'profile.html', 'host/index.html', 'admin/index.html',
    'booking-guide.html', 'cancellation-policy.html', 'faq.html', 'preview-checkout.html',
    'preview-court.html', 'privacy-policy.html', 'report-issue.html', 'terms-of-use.html',
    'host/bookings.html', 'host/notifications.html', 'host/schedules.html',
    'host/services.html', 'host/venues.html', 'host/profile.html', 'host/change-password.html'
];

function checkTarget(value, from) {
    if (!value || value.startsWith('#')) return;
    const url = new URL(value, `${site}/${from}`);
    if (url.origin !== site) return;
    const parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
    if (url.pathname.endsWith('/')) parts.push('index.html');
    let directory = dist;
    for (const part of parts) {
        assert.ok(readdirSync(directory).includes(part), `${from}: target missing or wrong case: ${value}`);
        directory = join(directory, part);
    }
}

for (const page of pages) {
    checkTarget('/' + page, 'index.html');
    const html = readFileSync(join(dist, page), 'utf8');
    assert.doesNotMatch(html, /data-layout=|src="(?:\.\.\/)?JS\/layout\.js"/, page);
    const customer = !page.includes('/') && !['contact.html', 'payment-result.html'].includes(page);
    if (customer) {
        assert.equal(html.match(/class="header-container"/g)?.length, 1, page);
        assert.equal(html.match(/class="site-footer"/g)?.length ?? 0, Number(customer), page);
        assert.equal(html.match(/src="(?:\.\.\/)?JS\/api\.js/g)?.length, 1, page);
        assert.equal(html.match(/src="JS\/home-header\.js/g)?.length ?? 0, Number(customer), page);
    }
    if (['host/profile.html', 'host/change-password.html'].includes(page)) {
        assert.equal(html.match(/class="host-layout"/g)?.length, 1, page);
        assert.equal(html.match(/class="top-header"/g)?.length, 1, page);
        assert.equal(html.match(/class="site-footer"/g)?.length ?? 0, 0, page);
        assert.equal(html.match(/src="\.\.\/JS\/api\.js/g)?.length, 1, page);
        assert.equal(html.match(/src="\.\.\/JS\/host\/host-layout\.js/g)?.length, 1, page);
        assert.equal(html.match(/src="JS\/home-header\.js/g)?.length ?? 0, 0, page);
    }
    assert.ok(html.includes(`<meta name="sportgo-api-url" content="${api}">`), `${page}: API origin missing`);
    for (const [, target] of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/gi)) checkTarget(target, page);
}

function* filesWithin(directory, prefix = '') {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const relative = prefix + entry.name;
        if (entry.isDirectory()) yield* filesWithin(join(directory, entry.name), relative + '/');
        else if (entry.isFile()) yield relative;
    }
}

const builtFiles = [...filesWithin(dist)];
for (const from of builtFiles.filter(file => file.endsWith('.css'))) {
    const css = readFileSync(join(dist, from), 'utf8');
    for (const [, doubleQuoted, singleQuoted, bare] of css.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/gi)) {
        checkTarget(doubleQuoted ?? singleQuoted ?? bare, from);
    }
}

for (const from of builtFiles.filter(file => file.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', join(dist, from)], { stdio: 'inherit' });
    const js = readFileSync(join(dist, from), 'utf8');
    for (const [, target] of js.matchAll(/\bfrom\s*["'](\.\.?\/[^"']+)["']/g)) checkTarget(target, from);
}

console.log(`${pages.length} pages, production API origin, static links and JavaScript checked.`);
