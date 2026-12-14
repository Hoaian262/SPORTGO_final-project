import { welcomeOnHome } from './welcome-offer.js';

welcomeOnHome().catch(() => {
    // The account page can retry the offer request independently.
    console.warn('Chưa tải được ưu đãi thành viên mới.');
});
