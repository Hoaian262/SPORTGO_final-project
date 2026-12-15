// Shared by the static build and the local HTTP server.
export function headerFor(source, page, host) {
    const variant = host ? 'host' : 'customer';
    const start = '<template id="' + variant + '">';
    const content = source.split(start)[1]?.split('</template>')[0].trim();
    if (!content) throw new Error('Missing header template: ' + variant);
    if (host) return content;

    const current = page === 'courts-details.html' || page === 'preview-court.html'
        ? 'courts.html' : page;
    return content.replace(/<a href="([^"]+)"( class="account-icon")?>/g, (tag, href) =>
        href === current ? tag.replace('>', ' aria-current="page">') : tag);
}

async function mount(placeholder) {
    const name = placeholder.dataset.layout;
    const url = new URL('../components/' + name + '.html', import.meta.url);
    const response = await fetch(url);
    if (!response.ok) throw new Error(name + ': HTTP ' + response.status);
    const html = await response.text();
    const host = location.pathname.includes('/host/');
    const page = location.pathname.split('/').pop() || 'index.html';
    // Scripts inserted with outerHTML do not run on the local server.
    if (name === 'header' && !host && window.sportGoApi?.session()?.access_token) {
        document.documentElement.classList.add('account-pending');
        document.documentElement.classList.toggle('wishlist-pending', sessionStorage.getItem('sportgo.showWishlist') === '1');
    }
    placeholder.outerHTML = name === 'header' ? headerFor(html, page, host) : html;
    if (name === 'header' && !host) await import('./home-header.js');
}

if (typeof document !== 'undefined') {
    for (const placeholder of document.querySelectorAll('[data-layout]')) {
        mount(placeholder).catch(error => {
            console.error('SportGo layout', error);
            placeholder.textContent = 'Không tải được thành phần trang. Vui lòng tải lại.';
        });
    }
}
