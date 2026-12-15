(() => {
    const api = window.sportGoApi;
    const actions = document.querySelector('.header-actions');
    const finishPending = () => document.documentElement.classList.remove('account-pending');
    if (!api || !actions || !api.session()) return finishPending();
    const guestActions = [...actions.childNodes];

    const element = (tag, text, className) => {
        const item = document.createElement(tag);
        if (text) item.textContent = text;
        if (className) item.className = className;
        return item;
    };

    async function renderAccount() {
        try {
            const user = await api.request('auth/me', { auth: true });
            if (!user) return;

            const details = element('details', null, 'home-account-menu');
            const summary = element('summary', null, 'home-account-trigger home-account-trigger--icon-only');
            const icon = element('i', null, 'fa-solid fa-user');
            icon.setAttribute('aria-hidden', 'true');
            summary.setAttribute('aria-label', `Tài khoản${user.fullName ? ': ' + user.fullName : ''}`);
            summary.title = user.fullName || 'Tài khoản';
            summary.append(icon);

            const menu = element('div', null, 'home-account-dropdown');
            menu.append(element('strong', user.fullName || 'Người dùng', 'home-account-identity-name'));
            menu.append(element('span', api.session()?.user?.email || 'Email tài khoản', 'home-account-identity-email'));
            const profileLink = element('a', 'Thông tin tài khoản', '');
            profileLink.href = 'profile.html';
            menu.append(profileLink);
            if (user.role === 'admin') {
                const adminLink = element('a', 'Quản trị SportGo', 'home-account-admin');
                adminLink.href = 'admin/index.html';
                menu.append(adminLink);
            } else if (user.role === 'host') {
                const hostLink = element('a', 'Quản lý chủ sân', 'home-account-admin');
                hostLink.href = '/host/';
                menu.append(hostLink);
            }

            const logout = element('button', 'Đăng xuất', 'home-account-logout');
            logout.type = 'button';
            logout.addEventListener('click', async () => {
                if (!window.confirm('Bạn có chắc chắn muốn đăng xuất không?')) return;
                logout.disabled = true;
                try {
                    await api.request('auth/logout', { method: 'POST', auth: true });
                } catch {
                    // Clear the local session if its server-side token has expired.
                } finally {
                    api.save(null);
                    if (/(?:^|\/)(?:profile|booking-history|change-password|checkout|report-issue)(?:\.html)?\/?$/.test(location.pathname)) {
                        location.replace('index.html');
                        return;
                    }
                    actions.classList.replace('header-actions--authenticated', 'header-actions--guest');
                    actions.replaceChildren(...guestActions);
                }
            });
            menu.append(logout);
            details.append(summary, menu);

            actions.classList.remove('header-actions--guest');
            actions.classList.add('header-actions--authenticated');
            actions.replaceChildren(details);
            if (user.role === 'customer') {
                const wishlist = element('a', null, 'home-account-trigger home-account-trigger--icon-only');
                wishlist.href = 'profile.html?view=wishlist';
                wishlist.title = 'Danh sách sân yêu thích';
                wishlist.setAttribute('aria-label', wishlist.title);
                const heart = element('i', null, 'fa-solid fa-heart');
                heart.setAttribute('aria-hidden', 'true');
                wishlist.append(heart);
                actions.prepend(wishlist);
            }
        } catch (error) {
            if (error.status === 401) api.save(null);
        } finally {
            finishPending();
        }
    }

    renderAccount();
})();
