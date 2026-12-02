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

    const previewBox = document.getElementById('receipt-preview-container');
    const fileInput = document.getElementById('receipt-file');
    if (previewBox && fileInput) {
        previewBox.addEventListener('click', () => {
            fileInput.click();
        });
    }
});

function switchMainTab(tab, event) {
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
        content.style.display = 'none';
    });
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }

    let activeTab = document.getElementById(`tab-${tab}`);
    if (activeTab) {
        activeTab.style.display = 'block';
        activeTab.classList.add('active');
    }

    if (tab === 'shop') {
        document.getElementById('main-nav').style.display = 'flex';
        if (tg.MainButton) {
            tg.MainButton.text = "ПЕРЕЙТИ К ОПЛАТЕ";
            tg.MainButton.show();
        }
    } else {
        if (tg.MainButton) tg.MainButton.hide();
        if (tab === 'profile') loadProfileData();
    }
}

function switchStoreTab(tab, event) {
    currentStoreTab = tab;
    document.querySelectorAll('.sub-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.store-section').forEach(s => {
        s.classList.remove('active');
        s.style.display = 'none';
    });

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }

    let activeSec = document.getElementById(`section-${tab}`);
    if (activeSec) {
        activeSec.style.display = 'block';
        activeSec.classList.add('active');
    }

    if (tab === 'stars') calculateStars();
    else updatePrices();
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

    receiptBase64Data = null;
    document.getElementById('receipt-file').value = '';
    document.getElementById('receipt-placeholder').style.display = 'block';
    let imgPrev = document.getElementById('receipt-img-preview');
    imgPrev.style.display = 'none';
    imgPrev.src = '';
    updateSubmitButton();

    document.querySelectorAll('.tab-content').forEach(c => {
        c.classList.remove('active');
        c.style.display = 'none';
    });
    
    let checkoutTab = document.getElementById('tab-checkout');
    checkoutTab.style.display = 'block';
    checkoutTab.classList.add('active');

    document.getElementById('main-nav').style.display = 'none';
    if (tg.MainButton) tg.MainButton.hide();
}

function selectPayMethod(method, event) {
    selectedPayMethod = method;
    document.querySelectorAll('.pay-method-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.pay-info-box').forEach(box => {
        box.classList.remove('active');
        box.style.display = 'none';
    });
    
    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active');
    }
    let activeBox = document.getElementById(`method-${method}`);
    if (activeBox) {
        activeBox.style.display = 'block';
        activeBox.classList.add('active');
    }
}

function cancelCheckout() {
    document.getElementById('tab-checkout').classList.remove('active');
    document.getElementById('tab-checkout').style.display = 'none';
    
    let shopTab = document.getElementById('tab-shop');
    shopTab.style.display = 'block';
    shopTab.classList.add('active');

    document.getElementById('main-nav').style.display = 'flex';
    if (tg.MainButton) tg.MainButton.show();
}

// Сильное сжатие картинки, чтобы она гарантированно помещалась в лимиты Telegram sendData (<64КБ)
function handleReceiptUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;
            
            // Уменьшаем разрешение до 500px, чтобы сжать размер файла в килобайтах
            const MAX_WIDTH = 500;
            if (width > MAX_WIDTH) {
                height = Math.round((height * MAX_WIDTH) / width);
                width = MAX_WIDTH;
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            // Качество 0.5 дает компактный JPEG, идеальный для передачи через бота
            receiptBase64Data = canvas.toDataURL('image/jpeg', 0.5);

            let imgPrev = document.getElementById('receipt-img-preview');
            imgPrev.src = receiptBase64Data;
            imgPrev.style.display = 'block';
            document.getElementById('receipt-placeholder').style.display = 'none';
            
            updateSubmitButton();
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function updateSubmitButton() {
    let btn = document.getElementById('submit-btn');
    if (receiptBase64Data) {
        btn.disabled = false;
        btn.classList.add('btn-active');
        btn.innerText = "✅ Отправить заказ и чек";
    } else {
        btn.disabled = true;
        btn.classList.remove('btn-active');
        btn.innerText = "⚠️ Прикрепите чек для отправки";
    }
}

function completeOrder() {
    if (!receiptBase64Data) {
        alert("Пожалуйста, загрузите скриншот чека!");
        return;
    }

    currentOrderData.payment_method = selectedPayMethod;
    currentOrderData.receipt_base64 = receiptBase64Data;

    try {
        // Надежная проверка запуска в Telegram (поддерживает и мобильные, и ПК версии)
        if (window.Telegram && window.Telegram.WebApp && (window.Telegram.WebApp.initData || window.Telegram.WebApp.platform)) {
            tg.sendData(JSON.stringify(currentOrderData));
            setTimeout(() => {
                tg.close();
            }, 300);
        } else {
            console.log("Данные заказа (тестовый режим вне Telegram):", currentOrderData);
            alert("⚠️ Тестовый режим: данные сформированы, но вы открыли страницу в обычном браузере, а не внутри клиента Telegram.");
        }
    } catch (err) {
        alert("Ошибка отправки: " + err.message);
    }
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
