import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { headerFor } from './JS/layout.js';

const root = realpathSync(dirname(fileURLToPath(import.meta.url)));
const header = readFileSync(join(root, 'components/header.html'), 'utf8');
const footer = readFileSync(join(root, 'components/footer.html'), 'utf8');
const output = join(root, 'dist');
const apiUrl = URL.parse(process.env.SPORTGO_API_URL?.trim() ?? '');
if (!apiUrl || apiUrl.protocol !== 'https:' || apiUrl.username || apiUrl.password ||
    apiUrl.pathname !== '/' || apiUrl.search || apiUrl.hash) {
    throw new Error('Set SPORTGO_API_URL to the HTTPS origin of the Render service, without /api.');
}

if (existsSync(output)) {
    if (realpathSync(output) !== output) throw new Error('dist must be a directory inside the frontend.');
    rmSync(output, { recursive: true });
}
mkdirSync(output);

const assets = {
    CSS: /\.css$/i,
    JS: /\.js$/i,
    images: /\.(?:avif|gif|ico|jpe?g|png|svg|webp)$/i
};
function copyAssets(source, target, allowed) {
    mkdirSync(target, { recursive: true });
    for (const entry of readdirSync(source, { withFileTypes: true })) {
        const sourcePath = join(source, entry.name);
        const targetPath = join(target, entry.name);
        if (entry.isDirectory()) {
            copyAssets(sourcePath, targetPath, allowed);
        } else if (entry.isFile() && allowed.test(entry.name)) {
            cpSync(sourcePath, targetPath);
        }
    }
}

for (const [directory, allowed] of Object.entries(assets)) {
    const source = join(root, directory);
    const target = join(output, directory);
    copyAssets(source, target, allowed);
}

function resourceHints(page) {
    const hints = new Set();
    if (page.includes('JS/api.js')) {
        hints.add(`<link rel="preconnect" href="${apiUrl.origin}" crossorigin>`);
    }
    // Start fetching entry points without changing execution order.
    for (const [, module, src] of page.matchAll(/<script (type="module" )?src="((?:\.\.\/)?JS\/[\w/-]+\.js(?:\?v=\d+)?)"/g)) {
        if (module) {
            hints.add(`<link rel="modulepreload" href="${src}">`);
        } else if (/\/(api|host-layout)\.js/.test(src)) {
            hints.add(`<link rel="preload" as="script" href="${src}">`);
        }
    }
    return [...hints].join('\n    ');
}

for (const directory of ['', 'host', 'admin']) {
    const source = join(root, directory);
    const destination = join(output, directory);
    mkdirSync(destination, { recursive: true });
    if (directory) copyAssets(source, destination, /\.(?:css|js)$/i);
    for (const entry of readdirSync(source, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
        const html = readFileSync(join(source, entry.name), 'utf8');
        const meta = `<meta name="sportgo-api-url" content="${apiUrl.origin}">`;
        let page = html.replace('</head>', `    ${meta}\n</head>`);
        if (page === html) throw new Error(`Missing closing head in ${join(directory, entry.name)}`);

        if (page.includes('data-layout="header"')) {
            const host = directory === 'host';
            page = page.replace('<div data-layout="header"></div>', () => headerFor(header, entry.name, host))
                .replace('<div data-layout="footer"></div>', () => footer)
                .replace(/<script type="module" src="(?:\.\.\/)?JS\/layout\.js"><\/script>/,
                    host ? '' : '<script src="JS/home-header.js"></script>');
        }

        const hints = resourceHints(page);
        if (hints) page = page.replace('</head>', `    ${hints}\n</head>`);
        writeFileSync(join(destination, entry.name), page);
    }
}

console.log('SportGo static site built in dist/');
