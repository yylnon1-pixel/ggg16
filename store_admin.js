const tg = window.Telegram.WebApp;
const BACKEND_URL = "https://petrificant-phung-elliptically.ngrok-free.dev";
const API_URL = `${BACKEND_URL}/api`;


const urlParams = new URLSearchParams(window.location.search);
let currentStoreId = urlParams.get('id');

// Переменные состояния
let storeCategory = 'goods';
let selectedStars = 0;

// Обязательные заголовки для работы через ngrok
const requestHeaders = {
    "ngrok-skip-browser-warning": "true",
    "Content-Type": "application/json"
};

async function initStorePage() {
    tg.expand();
    tg.BackButton.show();
    tg.BackButton.onClick(() => { window.location.href = 'index.html'; });

    const currentUserId = String(tg.initDataUnsafe?.user?.id || 0);

    try {
        let storeData;
        if (!currentStoreId) {
            // Добавили заголовки ngrok
            const resp = await fetch(`${API_URL}/stores/`, { headers: requestHeaders });
            const allStores = await resp.json();
            storeData = allStores.find(s => String(s.owner_id) === currentUserId);
            if (storeData) currentStoreId = storeData.id;
        } else {
            // Добавили заголовки ngrok и поправили путь к API
            const resp = await fetch(`${API_URL}/stores/${currentStoreId}`, { headers: requestHeaders });
            storeData = await resp.json();
        }

        if (!storeData) {
            tg.showAlert("Магазин не найден!");
            window.location.href = 'index.html';
            return;
        }

        // restore favorite state
        const favKey = `fav_store_${storeData.id}`;
        const favBtn = document.getElementById('favBtn');
        if (favBtn) {
            const isFav = localStorage.getItem(favKey) === '1';
            favBtn.innerText = isFav ? '♥' : '♡';
            if (isFav) favBtn.classList.add('fav-active');
        }

        storeCategory = storeData.category || 'goods';
        const fileSection = document.getElementById('fileUploadSection');
        if (fileSection) {
            fileSection.style.display = storeCategory === 'goods' ? 'block' : 'none';
        }

        document.getElementById('storeName').innerText = storeData.name;
        document.getElementById('storeDescription').innerText = storeData.description || "Без описания";
        
        // --- ИСПРАВЛЕНО: Путь к аватарке ---
        let rawAvatar = storeData.avatar_url || "";
        const cleanAvatar = rawAvatar.replace(/^\//, '');
        const avatarUrl = rawAvatar.startsWith('http') 
            ? rawAvatar 
            : `${API_URL}/${cleanAvatar || 'static/placeholder.png'}`;
        const avatarEl = document.getElementById('storeAvatar');
        avatarEl.src = avatarUrl;
        avatarEl.loading = 'lazy';

        const rating = storeData.rating || 5.0;
        const reviews = storeData.reviews_count || 0;
        document.getElementById('ratingValue').innerText = reviews > 0 ? rating.toFixed(1) : "Новый";
        document.getElementById('ratingCount').innerText = reviews > 0 ? `(${reviews} отзывов)` : "";

        const isOwner = String(storeData.owner_id) === currentUserId;
        const adminControls = document.getElementById('adminControls');
        if (adminControls) {
            if (isOwner) {
                adminControls.style.display = 'flex';
                document.getElementById('itemsTitle').innerText = "Мои товары";
            } else {
                adminControls.style.display = 'none';
                document.getElementById('itemsTitle').innerText = "Товары магазина";
            }
        }

        renderProducts(storeData.items || [], isOwner);

        // hide skeletons if any
        const skeletons = document.querySelectorAll('.skeleton');
        skeletons.forEach(s => s.remove());

    } catch (e) {
        console.error("Store Init Error:", e);
        tg.showAlert("Ошибка связи с сервером");
    }
}

// Покупка
async function buyItem(itemId) {
    try {
        tg.MainButton.setText("Создаем счет...").show().showProgress();

        const response = await fetch(`${API_URL}/orders/create`, {
            method: 'POST',
            headers: requestHeaders, // Используем общие заголовки
            body: JSON.stringify({
                item_id: itemId,
                customer_id: tg.initDataUnsafe?.user?.id
            })
        });

        const data = await response.json();
        tg.MainButton.hide();

        if (response.ok && data.pay_url) {
            tg.openLink(data.pay_url);
            tg.showPopup({
                title: "Счет сформирован",
                message: "Оплатите заказ во всплывающем окне.",
                buttons: [{type: 'ok'}]
            });
        } else {
            tg.showAlert("Ошибка: " + (data.detail || "Не удалось создать счет"));
        }
    } catch (e) {
        tg.MainButton.hide();
        tg.showAlert("Ошибка при создании заказа");
    }
}

// Favorites
function toggleFavorite() {
    const urlParams = new URLSearchParams(window.location.search);
    const id = urlParams.get('id');
    if (!id) return;
    const key = `fav_store_${id}`;
    const cur = localStorage.getItem(key) === '1';
    localStorage.setItem(key, cur ? '0' : '1');
    const btn = document.getElementById('favBtn');
    if (btn) {
        btn.innerText = cur ? '♡' : '♥';
        btn.classList.toggle('fav-active', !cur);
    }
}

// Share store link
function shareStore() {
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) return;
    const url = `${location.origin}${location.pathname}?id=${id}`;
    if (navigator.share) {
        navigator.share({ title: document.getElementById('storeName').innerText, url }).catch(()=>{});
    } else {
        navigator.clipboard.writeText(url).then(()=>{
            tg.showAlert('Ссылка скопирована в буфер обмена');
        }).catch(()=>{
            tg.showAlert('Не удалось скопировать ссылку');
        });
    }
}

// Отзыв
async function submitReview() {
    if (selectedStars === 0) return tg.showAlert("Выберите количество звезд");

    const data = {
        store_id: parseInt(currentStoreId),
        rating: selectedStars,
        comment: document.getElementById('reviewComment').value
    };

    try {
        const resp = await fetch(`${API_URL}/reviews/create`, {
            method: 'POST',
            headers: requestHeaders,
            body: JSON.stringify(data)
        });

        if (resp.ok) {
            tg.showAlert("Спасибо за отзыв!");
            closeRatingSheet();
            initStorePage(); 
        }
    } catch (e) {
        tg.showAlert("Ошибка при отправке отзыва");
    }
}

// Отрисовка товаров
function renderProducts(items, isOwner) {
    const grid = document.getElementById('myItemsGrid');
    if (!grid) return;
    
    if (items.length === 0) {
        grid.innerHTML = '<p style="color:var(--hint-color); padding:20px; grid-column:1/3; text-align:center;">Товаров пока нет.</p>';
        return;
    }

    grid.innerHTML = items.map(item => {
        // --- ИСПРАВЛЕНО: Путь к картинке товара ---
        let rawImg = item.image_url || "";
        const cleanImg = rawImg.replace(/^\//, '');
        const itemImg = rawImg.startsWith('http') 
            ? rawImg 
            : `${API_URL}/${cleanImg || 'static/item-placeholder.png'}`;
            
        return `
            <div class="store-card" style="display: flex; flex-direction: column; height: auto; padding: 10px; background: var(--sec-bg-color); border-radius: 12px;">
                <img src="${itemImg}" style="width:100%; height:120px; object-fit:cover; border-radius:10px; margin-bottom:8px;" onerror="this.onerror=null;this.src='${BACKEND_URL}/static/avatars/shop_8455066951.jfif'">
                <div style="flex:1; text-align: left;">
                    <h4 style="margin:0; font-size:14px;">${item.name}</h4>
                    <p style="margin:5px 0; font-size:15px; color:var(--btn-color); font-weight:bold;">${item.price} ₽</p>
                </div>
                ${isOwner ? 
                    `<button onclick="deleteItem(${item.id})" style="background:none; border:none; padding:5px; margin-top:5px; color:red; font-size:12px;">🗑 Удалить</button>` : 
                    `<button onclick="buyItem(${item.id})" style="background:var(--btn-color); color:white; border:none; border-radius:8px; padding:8px; width:100%; font-weight:600; font-size:12px;">Купить</button>`
                }
            </div>
        `;
    }).join('');
}

// Создание товара
async function createNewItem() {
    const name = document.getElementById('itemName').value.trim();
    const price = document.getElementById('itemPrice').value;
    const desc = document.getElementById('itemDesc').value.trim();
    const fileInput = document.getElementById('itemFileInput');
    const digitalFile = document.getElementById('digitalFile');

    if (!name || !price) return tg.showAlert("Заполните название и цену!");

    const formData = new FormData();
    formData.append('name', name);
    formData.append('price', price);
    formData.append('description', desc);
    formData.append('store_id', currentStoreId);
    
    if (fileInput.files[0]) formData.append('file', fileInput.files[0]);
    
    if (storeCategory === 'goods' && digitalFile && digitalFile.files[0]) {
        formData.append('digital_content', digitalFile.files[0]);
    }

    tg.MainButton.setText("Публикуем...").show().showProgress();

    try {
        const response = await fetch(`${API_URL}/products/create`, {
            method: 'POST',
            headers: { "ngrok-skip-browser-warning": "true" }, // Важно: для FormData Content-Type не ставим!
            body: formData
        });

        if (response.ok) {
            tg.showAlert("Успешно добавлено!");
            closeItemSheet();
            initStorePage();
        } else {
            tg.showAlert("Ошибка при создании товара");
        }
    } catch (e) {
        tg.showAlert("Нет связи с сервером");
    } finally {
        tg.MainButton.hide();
        tg.MainButton.hideProgress();
    }
}

// Удаление товара
async function deleteItem(id) {
    tg.showConfirm("Вы уверены?", async (ok) => {
        if (ok) {
                try {
                    const resp = await fetch(`${API_URL}/products/${id}`, { 
                        method: 'DELETE',
                        headers: requestHeaders
                    });
                if (resp.ok) initStorePage();
            } catch (e) {
                tg.showAlert("Ошибка удаления");
            }
        }
    });
}

// Остальные функции (rating, sheets) без изменений
function setRating(n) {
    selectedStars = n;
    const stars = document.querySelectorAll('.stars-selector span');
    stars.forEach((s, i) => {
        if (i < n) {
            s.innerText = '★';
            s.classList.add('star-active');
        } else {
            s.innerText = '☆';
            s.classList.remove('star-active');
        }
    });
}

function openRatingSheet() {
    document.getElementById('ratingSheet').classList.add('show');
    document.getElementById('ratingOverlay').style.display = 'block';
}

function closeRatingSheet() {
    document.getElementById('ratingSheet').classList.remove('show');
    document.getElementById('ratingOverlay').style.display = 'none';
}

function openItemSheet() {
    document.getElementById('itemSheet').classList.add('show');
    document.getElementById('itemOverlay').style.display = 'block';
}

function closeItemSheet() {
    document.getElementById('itemSheet').classList.remove('show');
    document.getElementById('itemOverlay').style.display = 'none';
}

function previewItemImage(input) {
    const file = input.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const preview = document.getElementById('itemPreview');
            preview.src = e.target.result;
            preview.style.display = 'block';
            document.getElementById('itemPlusIcon').style.display = 'none';
        }
        reader.readAsDataURL(file);
    }
}

initStorePage();