const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
const THEME_STORAGE_KEY = 'magashop-theme';
let currentTheme = localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';

function applyTheme(theme, persist = false) {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = currentTheme;
    const isDark = currentTheme === 'dark';
    const toggle = document.getElementById('theme-toggle');
    if (toggle) {
        toggle.setAttribute('aria-pressed', String(isDark));
        toggle.setAttribute('aria-label', isDark ? 'Включить светлую тему' : 'Включить тёмную тему');
        const icon = toggle.querySelector('.theme-toggle-icon');
        if (icon) icon.textContent = isDark ? '☀' : '☾';
    }
    const background = isDark ? '#07110b' : '#f5faf6';
    if (tg) {
        if (tg.setHeaderColor) tg.setHeaderColor(background);
        if (tg.setBackgroundColor) tg.setBackgroundColor(background);
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.content = background;
    if (persist) localStorage.setItem(THEME_STORAGE_KEY, currentTheme);
}

applyTheme(currentTheme);
if (tg) {
    tg.ready();
    tg.expand();
    if (tg.MainButton) tg.MainButton.hide();
}

function decodeBase64UrlJson(encoded) {
    if (!encoded) return null;
    try {
        let base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
        while (base64.length % 4) base64 += '=';
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        const jsonStr = new TextDecoder('utf-8').decode(bytes);
        return JSON.parse(jsonStr);
    } catch (e) {
        console.warn('Ошибка декодирования параметров:', e);
        return null;
    }
}

const urlParams = new URLSearchParams(window.location.search);
const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
const botPayload = decodeBase64UrlJson(hashParams.get('d') || urlParams.get('d'));
if (hashParams.has('d') || urlParams.has('d')) {
    hashParams.delete('d');
    urlParams.delete('d');
    const cleanUrl = `${window.location.pathname}${urlParams.toString() ? `?${urlParams}` : ''}${hashParams.toString() ? `#${hashParams}` : ''}`;
    window.history.replaceState({}, document.title, cleanUrl);
}

const CURRENCY_SYMBOLS = { RUB: '₽', UZS: 'сум', KZT: '₸' };

const rates = {
    RUB: { star: 2.2, prem: { 3: 1300, 6: 2200, 12: 3800 }, ton: 550, symbol: '₽', reqs: 'Уточните реквизиты в боте' },
    UZS: { star: 350, prem: { 3: 210000, 6: 360000, 12: 620000 }, ton: 65000, symbol: 'сум', reqs: 'Уточните реквизиты в боте' },
    KZT: { star: 13.5, prem: { 3: 7500, 6: 13000, 12: 22000 }, ton: 2500, symbol: '₸', reqs: 'Уточните реквизиты в боте' }
};

let tonWallet = 'Уточните адрес в боте';
let helpLinks = {
    admin: 'https://t.me/telegram',
    dev: 'https://t.me/telegram',
    channel: 'https://t.me/telegram'
};
let profileStats = {
    id: null,
    username: '',
    fullName: '',
    orders: 0,
    stars: 0,
    premiums: 0,
    joinedDate: '',
    history: []
};

// Применяем актуальные данные, переданные ботом
if (botPayload) {
    if (botPayload.ton) tonWallet = botPayload.ton;

    if (botPayload.r) {
        ['RUB', 'UZS', 'KZT'].forEach((curr) => {
            const src = botPayload.r[curr];
            if (!src) return;
            rates[curr] = {
                star: Number(src.s) || rates[curr].star,
                ton: Number(src.t) || rates[curr].ton,
                prem: {
                    3: Number(src.p?.[0]) || rates[curr].prem[3],
                    6: Number(src.p?.[1]) || rates[curr].prem[6],
                    12: Number(src.p?.[2]) || rates[curr].prem[12]
                },
                symbol: CURRENCY_SYMBOLS[curr],
                reqs: src.q || rates[curr].reqs
            };
        });
    }

    if (botPayload.h) {
        if (botPayload.h.a) helpLinks.admin = botPayload.h.a;
        if (botPayload.h.d) helpLinks.dev = botPayload.h.d;
        if (botPayload.h.c) helpLinks.channel = botPayload.h.c;
    }

    if (botPayload.u) {
        profileStats = {
            id: botPayload.u.id || null,
            username: botPayload.u.un || '',
            fullName: botPayload.u.fn || '',
            orders: Number(botPayload.u.or || 0),
            stars: Number(botPayload.u.st || 0),
            premiums: Number(botPayload.u.pr || 0),
            joinedDate: botPayload.u.jd || '',
            history: Array.isArray(botPayload.u.hi) ? botPayload.u.hi : []
        };
    }
}

let currentStoreTab = 'stars';
let currentCurrency = 'RUB';
let selectedMonths = 3;
let selectedPayMethod = 'card';
let currentOrderData = {};
let toastTimer = null;

function haptic(style = 'light') {
    if (tg && tg.HapticFeedback) {
        tg.HapticFeedback.impactOccurred(style);
    }
}

function showToast(msg) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.innerText = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

function showNotice(msg) {
    if (tg && tg.showAlert) {
        tg.showAlert(msg);
    } else {
        showToast(msg);
    }
}

function copyText(text, label = 'Скопировано в буфер обмена') {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
            if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
            showToast(label);
        }).catch(() => showToast('Не удалось скопировать'));
    } else {
        showToast(label);
    }
}

function copyElementText(elementId) {
    const el = document.getElementById(elementId);
    if (el) copyText(el.innerText.trim(), 'Реквизиты скопированы');
}

function getResolvedUser() {
    const tgUser = tg && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
    const id = tgUser?.id || profileStats.id;
    const username = tgUser?.username || profileStats.username || '';
    const tgFullName = tgUser ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') : '';
    const fullName = tgFullName || profileStats.fullName || (username ? `@${username}` : 'Покупатель');
    const photoUrl = tgUser?.photo_url || '';
    return { id, username, fullName, photoUrl };
}

document.addEventListener('DOMContentLoaded', () => {
    applyTheme(currentTheme);
    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) themeToggle.addEventListener('click', () => {
        applyTheme(currentTheme === 'dark' ? 'light' : 'dark', true);
        haptic('light');
    });
    document.getElementById('ton-wallet-text').innerText = tonWallet;
    document.getElementById('help-link-admin').href = helpLinks.admin;
    document.getElementById('help-link-dev').href = helpLinks.dev;
    document.getElementById('help-link-channel').href = helpLinks.channel;

    updatePrices();
    loadProfileData();
    setHistorySnapshotLabel();
});

function switchMainTab(tab, event) {
    haptic('light');
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }

    if (tab === 'shop') {
        document.getElementById('tab-shop').classList.add('active');
    } else if (tab === 'profile') {
        document.getElementById('tab-profile').classList.add('active');
        loadProfileData();
    } else if (tab === 'help') {
        document.getElementById('tab-help').classList.add('active');
    }
}

function switchStoreTab(tab, event) {
    haptic('light');
    currentStoreTab = tab;
    document.querySelectorAll('.sub-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.store-section').forEach(s => s.classList.remove('active'));

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }

    if (tab === 'stars') {
        document.getElementById('section-stars').classList.add('active');
        calculateStars();
    } else {
        document.getElementById('section-premium').classList.add('active');
        updatePrices();
    }
}

function selectCurrency(curr, el) {
    haptic('light');
    currentCurrency = curr;
    document.querySelectorAll('.curr-pill').forEach(p => p.classList.remove('active'));
    if (el) el.classList.add('active');
    updatePrices();
}

function setStarsPreset(val, el) {
    haptic('light');
    document.getElementById('stars-amount').value = val;
    document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
    if (el) el.classList.add('active');
    calculateStars();
}

function onStarsInput() {
    const val = parseInt(document.getElementById('stars-amount').value, 10);
    document.querySelectorAll('.preset-chip').forEach(c => {
        const chipVal = parseInt(c.innerText.replace(/\D/g, ''), 10);
        c.classList.toggle('active', chipVal === val);
    });
    calculateStars();
}

function getValidatedStarsAmount() {
    let amount = parseInt(document.getElementById('stars-amount').value, 10) || 50;
    if (amount < 50) amount = 50;
    if (amount > 1000000) amount = 1000000;
    return amount;
}

function formatMoney(num, symbol) {
    return Number(num).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ' + symbol;
}

function updatePrices() {
    const r = rates[currentCurrency];
    [3, 6, 12].forEach((m) => {
        const price = r.prem[m];
        const ton = r.ton > 0 ? (price / r.ton).toFixed(2) : '0.00';
        document.getElementById(`p-${m}`).innerText = formatMoney(price, r.symbol);
        document.getElementById(`pt-${m}`).innerText = `≈ ${ton} TON`;
    });

    calculateStars();
}

function calculateStars() {
    const r = rates[currentCurrency];
    const amount = getValidatedStarsAmount();
    const total = amount * r.star;
    const ton = r.ton > 0 ? (total / r.ton).toFixed(2) : '0.00';

    document.getElementById('stars-total').innerText = formatMoney(total, r.symbol);
    document.getElementById('stars-ton-equiv').innerText = `≈ ${ton} TON`;
}

function selectTariff(months, el) {
    haptic('light');
    selectedMonths = months;
    document.querySelectorAll('.tariff-card').forEach(c => c.classList.remove('active'));
    if (el) el.classList.add('active');
}

function fillSelfRecipient() {
    haptic('light');
    const user = getResolvedUser();
    const input = document.getElementById('target-username');
    if (user.username) {
        input.value = user.username;
        updateRecipientPreview();
        showToast(`Указан ваш @${user.username}`);
    } else {
        input.value = '';
        showNotice('У вашего аккаунта не задан @username в Telegram. Введите @username получателя вручную.');
    }
}

function clearRecipient() {
    const input = document.getElementById('target-username');
    input.value = '';
    updateRecipientPreview();
    input.focus();
}

function updateRecipientPreview() {
    const input = document.getElementById('target-username');
    const preview = document.getElementById('recipient-preview');
    const image = document.getElementById('recipient-avatar');
    const fallback = document.getElementById('recipient-avatar-fallback');
    const handle = input.value.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
    if (!handle) {
        preview.hidden = true;
        image.removeAttribute('src');
        return;
    }

    preview.hidden = false;
    document.getElementById('recipient-preview-name').textContent = handle;
    fallback.textContent = handle.charAt(0).toUpperCase() || '?';
    image.hidden = true;
    fallback.hidden = false;
    image.onerror = () => { image.hidden = true; fallback.hidden = false; };
    image.onload = () => { image.hidden = false; fallback.hidden = true; };

    const user = getResolvedUser();
    const ownHandle = String(user.username || '').toLowerCase();
    const photoUrl = ownHandle === handle.toLowerCase() && user.photoUrl
        ? user.photoUrl
        : `https://t.me/i/userpic/320/${encodeURIComponent(handle)}.jpg`;
    image.src = photoUrl;
}

function prepareCheckout() {
    haptic('medium');
    const r = rates[currentCurrency];
    const targetInput = document.getElementById('target-username').value.trim();
    let target = targetInput.replace(/^@/, '');

    const user = getResolvedUser();
    if (!target) {
        if (!user.username) {
            showNotice('У вашего аккаунта не задан @username в Telegram. Введите @username получателя вручную.');
            return;
        }
        target = user.username;
    }

    const amount = currentStoreTab === 'stars' ? getValidatedStarsAmount() : selectedMonths;
    const price = currentStoreTab === 'stars' ? amount * r.star : r.prem[selectedMonths];
    const tonVal = r.ton > 0 ? (price / r.ton).toFixed(2) : '0.00';

    currentOrderData = {
        item_type: currentStoreTab,
        currency: currentCurrency,
        amount: amount,
        target_username: target
    };

    document.getElementById('inv-item').innerText =
        currentStoreTab === 'stars' ? `${amount.toLocaleString('ru-RU')} ⭐ Звёзд` : `Telegram Premium (${amount} мес.)`;
    document.getElementById('inv-target').innerText = `@${target}`;
    document.getElementById('curr-label').innerText = currentCurrency;
    document.getElementById('reqs-text').innerText = r.reqs;
    document.getElementById('ton-wallet-text').innerText = tonWallet;
    document.getElementById('price-fiat-val').innerText = formatMoney(price, r.symbol);
    document.getElementById('price-ton-val').innerText = `${tonVal} TON`;

    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-checkout').classList.add('active');
    document.getElementById('main-nav').style.display = 'none';
}

function selectPayMethod(method, event) {
    haptic('light');
    selectedPayMethod = method;
    document.querySelectorAll('.pay-method-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.pay-info-box').forEach(box => box.classList.remove('active'));

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }
    document.getElementById(`method-${method}`).classList.add('active');
}

function cancelCheckout() {
    haptic('light');
    document.getElementById('tab-checkout').classList.remove('active');
    document.getElementById('tab-shop').classList.add('active');
    document.getElementById('main-nav').style.display = 'flex';
}

function completeOrder() {
    if (!tg) {
        showNotice('Откройте приложение внутри Telegram.');
        return;
    }

    haptic('medium');
    currentOrderData.payment_method = selectedPayMethod;
    const payload = JSON.stringify(currentOrderData);

    if (new Blob([payload]).size > 4096) {
        showNotice('Размер данных заказа превышает лимит Telegram.');
        return;
    }

    try {
        tg.sendData(payload);
    } catch (err) {
        showNotice('Ошибка отправки: ' + (err && err.message ? err.message : err));
    }
}

function loadProfileData() {
    const user = getResolvedUser();

    document.getElementById('prof-name').innerText = user.fullName;
    document.getElementById('prof-username').innerText = user.username ? `@${user.username}` : 'Юзернейм не задан';
    document.getElementById('prof-id').innerText = user.id ? String(user.id) : '—';
    document.getElementById('prof-joined').innerText = profileStats.joinedDate
        ? `В магазине с ${profileStats.joinedDate}`
        : 'Аккаунт Telegram';

    document.getElementById('prof-orders').innerText = profileStats.orders.toLocaleString('ru-RU');
    document.getElementById('prof-stars').innerText = profileStats.stars.toLocaleString('ru-RU');
    document.getElementById('prof-premiums').innerText = profileStats.premiums.toLocaleString('ru-RU');
    renderPurchaseHistory();

    const imgEl = document.getElementById('prof-avatar-img');
    const fallbackEl = document.getElementById('prof-avatar-fallback');

    const initials = user.fullName
        .replace(/^@/, '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0].toUpperCase())
        .join('') || '?';
    fallbackEl.innerText = initials;

    const candidateUrl = user.photoUrl || (user.username ? `https://t.me/i/userpic/320/${user.username}.jpg` : '');
    if (candidateUrl) {
        imgEl.onerror = () => {
            imgEl.style.display = 'none';
            fallbackEl.style.display = 'flex';
        };
        imgEl.onload = () => {
            imgEl.style.display = 'block';
            fallbackEl.style.display = 'none';
        };
        imgEl.src = candidateUrl;
    } else {
        imgEl.style.display = 'none';
        fallbackEl.style.display = 'flex';
    }
}

function copyUserId() {
    const idVal = document.getElementById('prof-id').innerText;
    if (idVal && idVal !== '—') {
        copyText(idVal, 'ID аккаунта скопирован');
    }
}

function openTgLink(url) {
    haptic('light');
    if (tg && tg.openTelegramLink && url.startsWith('https://t.me/')) {
        tg.openTelegramLink(url);
        return false;
    }
    if (tg && tg.openLink) {
        tg.openLink(url);
        return false;
    }
    return true;
}

function setHistorySnapshotLabel() {
    const label = document.getElementById('history-sync-status');
    if (!label) return;
    if (!botPayload || !botPayload.ts) {
        label.textContent = 'Для свежих цен и реквизитов запросите /shop у бота';
        label.dataset.state = 'offline';
        return;
    }
    const updatedAt = new Date(Number(botPayload.ts) * 1000);
    const when = updatedAt.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    label.textContent = `Данные на ${when}`;
    label.dataset.state = 'snapshot';
}

function refreshCheckoutQuote() {
    if (!document.getElementById('tab-checkout')?.classList.contains('active')) return;
    const data = currentOrderData;
    const rate = rates[data.currency];
    if (!rate || !data.item_type) return;
    const amount = Number(data.amount || 0);
    const price = data.item_type === 'stars' ? amount * rate.star : Number(rate.prem[amount] || 0);
    const tonAmount = rate.ton > 0 ? (price / rate.ton).toFixed(2) : '0.00';
    const itemLabel = data.item_type === 'stars'
        ? `${amount.toLocaleString('ru-RU')} ⭐ Звёзд`
        : `Telegram Premium (${amount} мес.)`;
    document.getElementById('inv-item').innerText = itemLabel;
    document.getElementById('inv-target').innerText = `@${data.target_username || ''}`;
    document.getElementById('reqs-text').innerText = rate.reqs;
    document.getElementById('ton-wallet-text').innerText = tonWallet;
    document.getElementById('curr-label').innerText = data.currency;
    document.getElementById('price-fiat-val').innerText = formatMoney(price, rate.symbol);
    document.getElementById('price-ton-val').innerText = `${tonAmount} TON`;
}

function renderPurchaseHistory() {
    const host = document.getElementById('purchase-history');
    if (!host) return;
    host.replaceChildren();
    const items = profileStats.history || [];
    if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'story-empty';
        empty.innerHTML = '<span class="story-empty-icon">✦</span><strong>Заказов пока нет</strong><span>После покупки здесь появятся товары и их статусы.</span>';
        host.appendChild(empty);
        return;
    }
    const symbols = { RUB: '₽', UZS: 'сум', KZT: '₸' };
    const statuses = {
        completed: ['Выполнен', 'done'], pending: ['Проверяется', 'pending'],
        awaiting_receipt: ['Нужен чек', 'pending'], processing: ['Выполняется', 'processing'],
        rejected: ['Отклонён', 'failed'], cancelled: ['Отменён', 'failed'], error: ['Нужна помощь', 'failed']
    };
    items.forEach(item => {
        const premium = item.t === 'premium';
        const row = document.createElement('article');
        row.className = `story-item status-${statuses[item.s] ? statuses[item.s][1] : 'pending'}`;
        const icon = document.createElement('span');
        icon.className = 'story-icon';
        icon.textContent = premium ? '♛' : '✦';
        icon.setAttribute('aria-hidden', 'true');
        const copy = document.createElement('div');
        copy.className = 'story-copy';
        const name = document.createElement('div');
        name.className = 'story-name';
        name.textContent = premium ? `Premium · ${Number(item.a).toLocaleString('ru-RU')} мес.` : `${Number(item.a).toLocaleString('ru-RU')} звёзд`;
        const orderId = document.createElement('span');
        orderId.className = 'story-order-id';
        orderId.textContent = item.i ? `Заказ #${item.i}` : 'Заказ';
        const date = document.createElement('div');
        date.className = 'story-date';
        const parsedDate = item.d ? new Date(String(item.d).replace(' ', 'T')) : null;
        date.textContent = parsedDate && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
            : 'Дата не указана';
        const statusInfo = statuses[item.s] || ['Статус уточняется', 'pending'];
        const status = document.createElement('span');
        status.className = `story-status ${statusInfo[1]}`;
        status.textContent = statusInfo[0];
        copy.append(orderId, name, date, status);
        const price = document.createElement('strong');
        price.className = 'story-price';
        price.textContent = `${Number(item.p || 0).toLocaleString('ru-RU')} ${symbols[item.c] || item.c || ''}`.trim();
        row.append(icon, copy, price);
        host.appendChild(row);
    });
}
