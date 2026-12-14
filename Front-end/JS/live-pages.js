const api = window.sportGoApi;
const query = new URLSearchParams(location.search);
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const dateTime = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh'
});
const venueLink = id => 'courts-details.html?id=' + encodeURIComponent(id) + '&source=api';
const secured = { auth: true };
const write = (path, method, body) => api.request(path, { auth: true, method, body });

function node(tag, text, attributes = {}) {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    for (const [key, value] of Object.entries(attributes)) {
        element.setAttribute(key, value);
    }
    return element;
}

function field(form, label, name, attributes = {}, tag = 'input') {
    const control = node(tag, null, { name, ...attributes });
    const wrapper = node('label', label);
    wrapper.append(control);
    form.append(wrapper);
    return control;
}

function action(label, type = 'submit') {
    return node('button', label, { type, class: 'court-card-button' });
}

function message(text) {
    return node('p', text, { role: 'status', 'aria-live': 'polite' });
}

function link(label, href) {
    return node('a', label, { href, class: 'court-card-button' });
}

function section(title) {
    const main = document.querySelector('main');
    const panel = node('section', null, { class: 'sg-live-panel detail-section' });
    panel.append(node('h1', title));
    main.replaceChildren(panel);
    return panel;
}

function wire(form, status, handler) {
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (form.getAttribute('aria-busy') === 'true') return;
        form.setAttribute('aria-busy', 'true');
        const buttons = [...form.querySelectorAll('button:enabled')];
        for (const button of buttons) button.disabled = true;
        status.textContent = 'Đang xử lý…';
        try {
            await handler(new FormData(form), event.submitter);
        } catch (error) {
            status.textContent = error.message;
        } finally {
            form.removeAttribute('aria-busy');
            for (const button of buttons) button.disabled = false;
        }
    });
}

function requireSession(panel) {
    if (api.session()) return true;
    const destination = location.pathname.split('/').pop() + location.search;
    panel.append(link('Đăng nhập để tiếp tục', 'profile.html?return=' + encodeURIComponent(destination)));
    return false;
}


export { api, query, currency, dateTime, venueLink, secured, write, node, field, action, message, link, section, wire, requireSession };

export function run(page) {
    page().catch(error => {
        const panel = document.querySelector('.sg-live-panel');
        if (panel) panel.append(node('p', error.message, { class: 'sg-state', role: 'alert' }));
    });
}
