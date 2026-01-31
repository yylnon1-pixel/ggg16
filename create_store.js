const tg = window.Telegram.WebApp;
// Проверь актуальность ссылки ngrok!
const BACKEND_URL = "https://petrificant-phung-elliptically.ngrok-free.dev";
const API_URL = `${BACKEND_URL}/api`;

let currentType = 'products';

// Инициализация страницы
function initCreatePage() {
    tg.expand();
    tg.ready();
    
    // Настраиваем системную кнопку "Назад"
    tg.BackButton.show();
    tg.BackButton.onClick(() => {
        window.location.href = 'index.html';
    });

    // Красим хедер в цвет темы Telegram
    tg.setHeaderColor(tg.themeParams.bg_color);
    tg.setBackgroundColor(tg.themeParams.bg_color);
}

// Предпросмотр выбранного фото
function previewFile() {
    const preview = document.getElementById('previewImg');
    const plus = document.getElementById('plusIcon');
    const file = document.getElementById('shopAvatar').files[0];
    const reader = new FileReader();

    reader.onloadend = function () {
        preview.src = reader.result;
        preview.style.display = 'block';
        plus.style.display = 'none';
    }

    if (file) {
        reader.readAsDataURL(file);
    } else {
        preview.src = "";
        preview.style.display = 'none';
        plus.style.display = 'block';
    }
}

// Переключение между Товарами и Услугами
function setType(type) {
    currentType = type;
    document.getElementById('btn-prod').classList.toggle('active', type === 'products');
    document.getElementById('btn-serv').classList.toggle('active', type === 'services');
}

// Главная функция отправки данных
async function processCreate() {
    const name = document.getElementById('shopName').value.trim();
    const desc = document.getElementById('shopDesc').value.trim();
    const avatarInput = document.getElementById('shopAvatar');
    const userId = tg.initDataUnsafe?.user?.id || 0;

    // Валидация
    if (!name) {
        tg.showAlert("Название магазина не может быть пустым!");
        return;
    }

    // Показываем прогресс на главной кнопке Telegram
    tg.MainButton.setText("РЕГИСТРАЦИЯ...").show().showProgress();

    const formData = new FormData();
    formData.append('name', name);
    formData.append('description', desc);
    formData.append('category', currentType);
    formData.append('owner_id', userId);

    // Добавляем файл, если он выбран (имя поля 'file' соответствует backend)
    if (avatarInput.files[0]) {
        formData.append('file', avatarInput.files[0]);
    }

    try {
        const response = await fetch(`${API_URL}/stores/create`, {
            method: 'POST',
            body: formData // Fetch сам установит нужные заголовки для FormData
        });

        const result = await response.json();
        console.log('create_store response', response.status, result);

        if (response.ok) {
            tg.showAlert("Ура! Ваш бизнес успешно создан.");
            const storeId = result.id || (result.store && result.store.id);
            window.location.href = `store_admin.html?id=${storeId}`;
        } else {
            tg.showAlert(result.detail || "Ошибка при создании магазина");
            if (response.status === 400) {
                window.location.href = 'index.html';
            }
        }
    } catch (e) {
        tg.showAlert("Нет связи с сервером. Попробуйте позже.");
        console.error("Fetch error:", e);
    } finally {
        tg.MainButton.hide();
    }
}

// Запуск при загрузке
initCreatePage();