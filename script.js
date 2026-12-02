let tg = window.Telegram.WebApp;
tg.expand();

let currentStoreTab = 'stars';
let selectedMonths = 3;
let selectedPayMethod = 'card';
let currentOrderData = {};
let receiptBase64Data = null;

const rates = {
    RUB: { star: 2.2, prem: { 3: 1300, 6: 2200, 12: 3800 }, symbol: '₽', reqs: 'Сбер / Тинькофф: 2202 2000 0000 0000 (Иван И.)' },
    UZS: { star: 350, prem: { 3: 210000, 6: 360000, 12: 620000 }, symbol: 'сум', reqs: 'UzCard/Humo: 8600 0000 0000 0000 (Иван И.)' },
    KZT: { star: 13.5, prem: { 3: 7500, 6: 13000, 12: 22000 }, symbol: '₸', reqs: 'Kaspi / Halyk: 4400 4300 0000 0000 (Иван И.)' }
};

const tonRates = { RUB: 550, UZS: 65000, KZT: 2500 };

document.addEventListener("DOMContentLoaded", function() {
    if (tg.MainButton) {
        tg.MainButton.text = "ПЕРЕЙТИ К ОПЛАТЕ";
        tg.MainButton.color = "#3390ec";
        tg.MainButton.textColor = "#ffffff";
        tg.MainButton.show();

        Telegram.WebApp.onEvent('mainButtonClicked', function(){
            prepareCheckout();
        });
    }

    // Клик по блоку превью открывает выбор файла
    const previewBox = document.getElementById('receipt-preview-container');
    const fileInput = document.getElementById('receipt-file');
    if (previewBox && fileInput) {
        previewBox.addEventListener('click', () => fileInput.click());
    }
});

function switchMainTab(tab, event) {
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }

    if (tab === 'shop') {
        document.getElementById('tab-shop').classList.add('active');
        if (tg.MainButton) {
            tg.MainButton.text = "ПЕРЕЙТИ К ОПЛАТЕ";
            tg.MainButton.show();
        }
    } else if (tab === 'profile') {
        document.getElementById('tab-profile').classList.add('active');
        loadProfileData();
        if (tg.MainButton) tg.MainButton.hide();
    } else if (tab === 'help') {
        document.getElementById('tab-help').classList.add('active');
        if (tg.MainButton) tg.MainButton.hide();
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
    let curr = document.getElementById('currency').value;
    let r = rates[curr];

    document.getElementById('p-3').innerText = r.prem[3].toLocaleString() + ' ' + r.symbol;
    document.getElementById('p-6').innerText = r.prem[6].toLocaleString() + ' ' + r.symbol;
    document.getElementById('p-12').innerText = r.prem[12].toLocaleString() + ' ' + r.symbol;

    if (currentStoreTab === 'stars') calculateStars();
}

function calculateStars() {
    let curr = document.getElementById('currency').value;
    let amount = parseInt(document.getElementById('stars-amount').value) || 50;
    if (amount < 50) amount = 50;
    let total = amount * rates[curr].star;
    document.getElementById('stars-total').innerText = total.toLocaleString() + ' ' + rates[curr].symbol;
}

function selectTariff(months, el) {
    selectedMonths = months;
    document.querySelectorAll('.tariff-card').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
}

function prepareCheckout() {
    let curr = document.getElementById('currency').value;
    let targetInput = document.getElementById('target-username').value.trim();
    let target = targetInput.replace(/^@/, '');

    let user = tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
    if (!target && user) {
        target = user.username || user.id.toString();
    }

    let amount = currentStoreTab === 'stars' ? (parseInt(document.getElementById('stars-amount').value) || 50) : selectedMonths;
    let price = currentStoreTab === 'stars' ? amount * rates[curr].star : rates[curr].prem[selectedMonths];
    let tonVal = (price / tonRates[curr]).toFixed(2);

    currentOrderData = {
        item_type: currentStoreTab,
        currency: curr,
        amount: amount,
        target_username: target,
        price_sell: price,
        ton_amount: tonVal
    };

    document.getElementById('inv-item').innerText = currentStoreTab === 'stars' ? `${amount} ⭐ Stars` : `Telegram Premium (${amount} мес.)`;
    document.getElementById('inv-target').innerText = target || 'Ваш аккаунт';
    document.getElementById('curr-label').innerText = curr;
    document.getElementById('reqs-text').innerText = rates[curr].reqs;
    document.getElementById('price-fiat-val').innerText = price.toLocaleString() + ' ' + rates[curr].symbol;
    document.getElementById('price-ton-val').innerText = tonVal + ' TON';

    // Сбрасываем чек при новом входе в оплату
    receiptBase64Data = null;
    document.getElementById('receipt-file').value = '';
    document.getElementById('receipt-placeholder').style.display = 'block';
    let imgPrev = document.getElementById('receipt-img-preview');
    imgPrev.style.display = 'none';
    imgPrev.src = '';
    updateSubmitButton();

    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-checkout').classList.add('active');
    document.getElementById('main-nav').style.display = 'none';
    if (tg.MainButton) tg.MainButton.hide();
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
    if (tg.MainButton) tg.MainButton.show();
}

// Обработка загруженного чека и конвертация в Base64
function handleReceiptUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        receiptBase64Data = e.target.result; // Base64 строка

        let imgPrev = document.getElementById('receipt-img-preview');
        imgPrev.src = receiptBase64Data;
        imgPrev.style.display = 'block';
        document.getElementById('receipt-placeholder').style.display = 'none';

        updateSubmitButton();
    };
    reader.readAsDataURL(file);
}

function updateSubmitButton() {
    let btn = document.getElementById('submit-btn');
    if (receiptBase64Data) {
        btn.disabled = false;
        btn.innerText = "✅ Отправить заказ и чек";
    } else {
        btn.disabled = true;
        btn.innerText = "⚠️ Прикрепите чек для отправки";
    }
}

function completeOrder() {
    if (!receiptBase64Data) {
        alert("Пожалуйста, загрузите скриншот чека!");
        return;
    }

    currentOrderData.payment_method = selectedPayMethod;
    currentOrderData.receipt_base64 = receiptBase64Data; // Передаем чек

    tg.sendData(JSON.stringify(currentOrderData));
    setTimeout(() => {
        tg.close();
    }, 150);
}

function loadProfileData() {
    let user = tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
    if (user) {
        document.getElementById('prof-id').innerText = user.id;
        document.getElementById('prof-username').innerText = user.username ? '@' + user.username : 'Не установлен';
    } else {
        document.getElementById('prof-id').innerText = '918768588';
        document.getElementById('prof-username').innerText = '@yosaysoy';
    }
    document.getElementById('prof-orders').innerText = '0';
    document.getElementById('prof-spent').innerText = '0 ⭐';
}

updatePrices();
