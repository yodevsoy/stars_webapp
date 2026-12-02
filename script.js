const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) {
    tg.ready();
    tg.expand();
}

const urlParams = new URLSearchParams(window.location.search);
const tonWalletFromUrl = urlParams.get('ton') || '';
const ordersFromUrl = urlParams.get('orders') || '0';
const starsFromUrl = urlParams.get('stars') || '0';

let currentStoreTab = 'stars';
let selectedMonths = 3;
let selectedPayMethod = 'card';
let currentOrderData = {};

const rates = {
    RUB: { star: 2.2, prem: { 3: 1300, 6: 2200, 12: 3800 }, symbol: '₽', reqs: 'Сбер / Тинькофф: 2202 2000 0000 0000' },
    UZS: { star: 350, prem: { 3: 210000, 6: 360000, 12: 620000 }, symbol: 'сум', reqs: 'UzCard/Humo: 8600 0000 0000 0000' },
    KZT: { star: 13.5, prem: { 3: 7500, 6: 13000, 12: 22000 }, symbol: '₸', reqs: 'Kaspi / Halyk: 4400 4300 0000 0000' }
};

const tonRates = { RUB: 550, UZS: 65000, KZT: 2500 };

document.addEventListener('DOMContentLoaded', function () {
    if (tg && tg.MainButton) {
        tg.MainButton.text = 'ПЕРЕЙТИ К ОПЛАТЕ';
        tg.MainButton.color = '#3390ec';
        tg.MainButton.textColor = '#ffffff';
        tg.MainButton.show();

        tg.onEvent('mainButtonClicked', function () {
            prepareCheckout();
        });
    }

    if (tonWalletFromUrl) {
        const tonEl = document.getElementById('ton-wallet-text');
        if (tonEl) tonEl.innerText = tonWalletFromUrl;
    }

    updatePrices();
});

function showNotice(msg) {
    if (tg && tg.showAlert) {
        tg.showAlert(msg);
    } else {
        alert(msg);
    }
}

function copyElementText(elementId) {
    const el = document.getElementById(elementId);
    if (!el || !navigator.clipboard) return;
    navigator.clipboard.writeText(el.innerText).then(() => {
        if (tg && tg.HapticFeedback) {
            tg.HapticFeedback.notificationOccurred('success');
        }
        showNotice('Скопировано в буфер обмена!');
    }).catch(() => {});
}

function switchMainTab(tab, event) {
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }

    if (tab === 'shop') {
        document.getElementById('tab-shop').classList.add('active');
        if (tg && tg.MainButton) {
            tg.MainButton.text = 'ПЕРЕЙТИ К ОПЛАТЕ';
            tg.MainButton.show();
        }
    } else if (tab === 'profile') {
        document.getElementById('tab-profile').classList.add('active');
        loadProfileData();
        if (tg && tg.MainButton) tg.MainButton.hide();
    } else if (tab === 'help') {
        document.getElementById('tab-help').classList.add('active');
        if (tg && tg.MainButton) tg.MainButton.hide();
    }
}

function switchStoreTab(tab, event) {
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

function updatePrices() {
    const curr = document.getElementById('currency').value;
    const r = rates[curr];

    document.getElementById('p-3').innerText = r.prem[3].toLocaleString() + ' ' + r.symbol;
    document.getElementById('p-6').innerText = r.prem[6].toLocaleString() + ' ' + r.symbol;
    document.getElementById('p-12').innerText = r.prem[12].toLocaleString() + ' ' + r.symbol;

    if (currentStoreTab === 'stars') calculateStars();
}

function getValidatedStarsAmount() {
    let amount = parseInt(document.getElementById('stars-amount').value, 10) || 50;
    if (amount < 50) amount = 50;
    return amount;
}

function calculateStars() {
    const curr = document.getElementById('currency').value;
    const amount = getValidatedStarsAmount();
    const total = amount * rates[curr].star;
    document.getElementById('stars-total').innerText = total.toLocaleString() + ' ' + rates[curr].symbol;
}

function selectTariff(months, el) {
    selectedMonths = months;
    document.querySelectorAll('.tariff-card').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
}

function prepareCheckout() {
    const curr = document.getElementById('currency').value;
    const targetInput = document.getElementById('target-username').value.trim();
    let target = targetInput.replace(/^@/, '');

    const user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
    if (!target && user) {
        if (!user.username) {
            showNotice('У вас не установлен @username в Telegram. Введите @username получателя вручную.');
            return;
        }
        target = user.username;
    }

    const amount = currentStoreTab === 'stars' ? getValidatedStarsAmount() : selectedMonths;
    const price = currentStoreTab === 'stars' ? amount * rates[curr].star : rates[curr].prem[selectedMonths];
    const tonVal = (price / tonRates[curr]).toFixed(2);

    currentOrderData = {
        item_type: currentStoreTab,
        currency: curr,
        amount: amount,
        target_username: target
    };

    document.getElementById('inv-item').innerText =
        currentStoreTab === 'stars' ? `${amount} ⭐ Stars` : `Telegram Premium (${amount} мес.)`;
    document.getElementById('inv-target').innerText = target || 'Ваш аккаунт';
    document.getElementById('curr-label').innerText = curr;
    document.getElementById('reqs-text').innerText = rates[curr].reqs;
    document.getElementById('price-fiat-val').innerText = price.toLocaleString() + ' ' + rates[curr].symbol;
    document.getElementById('price-ton-val').innerText = tonVal + ' TON';

    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-checkout').classList.add('active');
    document.getElementById('main-nav').style.display = 'none';
    if (tg && tg.MainButton) tg.MainButton.hide();
}

function selectPayMethod(method, event) {
    selectedPayMethod = method;
    document.querySelectorAll('.pay-method-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.pay-info-box').forEach(box => box.classList.remove('active'));

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }
    document.getElementById(`method-${method}`).classList.add('active');
}

function cancelCheckout() {
    document.getElementById('tab-checkout').classList.remove('active');
    document.getElementById('tab-shop').classList.add('active');
    document.getElementById('main-nav').style.display = 'flex';
    if (tg && tg.MainButton) tg.MainButton.show();
}

function completeOrder() {
    if (!tg) {
        showNotice('Откройте приложение внутри Telegram.');
        return;
    }

    currentOrderData.payment_method = selectedPayMethod;
    const payload = JSON.stringify(currentOrderData);

    // Telegram WebApp.sendData имеет жёсткий лимит 4096 байт
    if (new Blob([payload]).size > 4096) {
        showNotice('Размер данных заказа превышает лимит Telegram (4096 байт).');
        return;
    }

    try {
        tg.sendData(payload);
    } catch (err) {
        showNotice('Ошибка отправки: ' + (err && err.message ? err.message : err));
    }
}

function loadProfileData() {
    const user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
    if (user) {
        document.getElementById('prof-id').innerText = user.id;
        document.getElementById('prof-username').innerText = user.username ? '@' + user.username : 'Не установлен';
    } else {
        document.getElementById('prof-id').innerText = 'Не определено';
        document.getElementById('prof-username').innerText = 'Не определено';
    }
    document.getElementById('prof-orders').innerText = ordersFromUrl;
    document.getElementById('prof-spent').innerText = `${starsFromUrl} ⭐`;
}
