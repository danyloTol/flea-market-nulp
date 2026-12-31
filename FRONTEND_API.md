# API для фронтенду

Запусти `npm run dev` окремо в `server/` та `client/`. У браузері відкрий адресу з термінала Vite. Запити з відносним шляхом `/api` Vite передає в Express на порту 5000. Для розгорнутого клієнта налаштуй на хостингу проксі з таким самим шляхом.

## Як додати запит у клієнт

Функції запитів розміщуй у відповідному модулі `client/src/api/`. Компоненти React
викликають ці функції й відповідають за стани завантаження, помилки та повторної спроби.

- Для публічного маршруту використовуй `apiFetch('/categories', { signal })`.
- Для захищеного маршруту використовуй `authFetch('/products/mine', token, { signal })`.
  Токен із `useAuth()` передавай у функцію модуля. Заголовок Bearer додає `authFetch`.
- Передавай шлях з одним початковим `/`, без префікса `/api`. Модуль `http.ts`
  додає `VITE_API_BASE_URL` або стандартний префікс `/api`.
- Для відповіді з JSON викликай `readJson<T>(response)` і перевіряй структуру
  даних у модулі. Для запитів без тіла відповіді використовуй `ensureOk(response)`.

### Обробка помилок

| `ApiError.kind` | Що сталося | Поведінка клієнта |
| --- | --- | --- |
| `http` | Сервер повернув помилку | `status` містить HTTP-код. Для 502, 503 і 504 клієнт показує власне повідомлення, навіть якщо проксі повернув HTML. |
| `network` | Збій мережі | Запропонуй перевірити з’єднання. |
| `timeout` | Спрацював тайм-аут запиту | Запропонуй повторити спробу. |
| `invalid-response` | Не вдалося прочитати JSON або перевірити дані | Покажи помилку замість порожнього результату. |
| `session` | Під час запиту змінилася сесія | Не повторюй дію від імені іншого користувача. |

Для помилок без HTTP-коду `status` дорівнює 0. Скасування через `AbortController`
зберігає `AbortError`. Після скасування не оновлюй стан компонента.
Для відсутнього оголошення `getProductDetails` повертає `null` на HTTP 404.

## Авторизація та відновлення сесії

Використовуй один домен для клієнта й проксі `/api`. Браузер сам надсилає cookie
`refreshToken` для шляху `/api/auth`. Вона має атрибути `HttpOnly`, `SameSite=Lax`
і, за умови `NODE_ENV=production`, `Secure`. Запити входу, реєстрації, оновлення
та виходу використовують `credentials: 'include'`.

| Маршрут | Що передати | Результат |
| --- | --- | --- |
| `POST /api/auth/register` | JSON із `name`, `email` і `password` | 201, `user`, `token` і cookie. Для зайнятої адреси — 409. |
| `POST /api/auth/login` | JSON із `email` і `password` | 200, `user`, `token` і cookie. Неправильні дані — 401, блокування — 403. |
| `POST /api/auth/refresh` | Cookie, без тіла | 200, `{"token":"<jwt>"}` і нова cookie. Недійсна сесія — 401. |
| `GET /api/auth/me` | Bearer JWT | 200 і профіль користувача з актуальною роллю. |
| `POST /api/auth/logout` | Cookie, без тіла | 204 без JSON. Сервер відкликає поточну сесію й очищає cookie. У разі 503 повтори вихід. |

Клієнт тримає JWT у пам’яті протягом роботи сторінки. Після перезавантаження
викликає `refresh`, а потім `me`. Запис у БД містить хеш refresh-токена.
Кожне оновлення замінює хеш і зберігає кінцевий строк сесії — 14 днів від входу.

JWT діє 15 хвилин. Для захищених дій використовуй `authFetch` із
`client/src/api/session.ts`. Після 401 клієнт спільно оновлює токен для паралельних
запитів і повторює кожен щонайбільше один раз у межах тієї самої сесії.
Відповідь 403 не запускає оновлення. Якщо `refresh` повернув 401, потрібен новий вхід.

## Приклади запитів і відповідей

Приклади відповідей скорочено до полів, потрібних клієнту. Ідентифікатори та токен умовні. JSON надсилай із `Content-Type: application/json`.

| Дія | Запит | Успішна відповідь |
| --- | --- | --- |
| Вхід | `POST /api/auth/login` з `{"email":"student@example.org","password":"<password>"}` | 200 · `{"message":"Успішний вхід","token":"<jwt>","user":{"id":"u1","name":"Олена"}}` |
| Фото | `POST /api/upload` з Bearer-токеном і FormData, поле `image` типу File, менше 5 МіБ | 200 · `{"url":"https://res.cloudinary.com/example/image/upload/book.jpg","publicId":"fleamarket-nulp/book"}` |
| Створення | `POST /api/products` з Bearer-токеном та `{"title":"Підручник","description":"Лінійна алгебра","location":"Головний навчальний корпус (ГУК)","price":80,"categoryId":"c1","images":["https://res.cloudinary.com/example/image/upload/book.jpg"]}` | 201 · `{"message":"Оголошення успішно створено","product":{"id":"p1","categoryId":"c1","status":"ACTIVE"}}` |
| Каталог | `GET /api/products?page=1&limit=1` | 200 · `{"data":[{"id":"p1","title":"Підручник","category":{"id":"c1","slug":"textbooks"}}],"pagination":{"page":1,"limit":1,"total":1,"totalPages":1}}` |
| Деталі | `GET /api/products/p1`, підстав фактичний `data[0].id` з каталогу | 200 · `{"id":"p1","title":"Підручник","price":80,"user":{"id":"u1","name":"Олена"}}`. Для відсутнього ID — 404. |
| Власні оголошення | `GET /api/products/mine?page=1&limit=12` з Bearer-токеном | 200 · `{"data":[{"id":"p1","status":"ACTIVE"}],"pagination":{"page":1,"limit":12,"total":1,"totalPages":1}}`. Включає також продані товари власника. |

Для захищених запитів передай заголовок `Authorization: Bearer <jwt>` із поля `token` після входу. Власника сервер визначає за токеном. Для створення потрібен дійсний `categoryId` з БД. У каталозі його можна взяти з `product.category.id`.

Для кожного фото виконай окремий запит. Браузер сам встановить заголовок multipart із межею частин. У поле `images` при створенні передай масив отриманих URL або `[]`.

```js
import { uploadProductImage } from '../api/products';

async function uploadPhotos(files, token) {
  const urls = [];
  for (const file of files) {
    urls.push(await uploadProductImage(file, token));
  }
  return urls;
}
```

### Налаштування профілю

Усі запити потребують Bearer-токена. Початкові значення повертає `GET /api/auth/me`.

| Запит | Тіло та результат |
|---|---|
| `PATCH /api/users/me` | Змінені поля серед `name`, `institute`, `telegram`, `showEmail`, `showTelegram`. Повертає оновлений профіль. |
| `PUT /api/users/me/avatar` | Multipart-поле `image` з JPEG, PNG або WebP менше ніж 5 МіБ. Повертає `avatarUrl`. |
| `DELETE /api/users/me/avatar` | Повертає `avatarUrl: null`. При конфлікті змін (409) онови профіль. |
| `PATCH /api/users/me/password` | `currentPassword` і `newPassword` (від 8 символів, до 72 байтів UTF-8). Успіх 204 завершує всі сесії. |
| `DELETE /api/users/me` | JSON з полем `currentPassword`. Успіх 204 означає незворотне видалення акаунта, оголошень, обраного й сесій. |

За замовчуванням обидва контакти видимі. У деталях оголошення приховані контакти мають значення `null`. У каталозі й обраному поля контактів відсутні.

### Відновлення пароля

- `POST /api/auth/forgot-password` приймає `{ "email": "student@example.org" }`. Відповідь 202 не підтверджує існування акаунта або доставку листа. Якщо сервіс пошти не налаштовано, сервер повертає 503.
- Клієнт читає токен із фрагмента `/reset-password#token=...` і прибирає його з адресного рядка. Після оновлення вкладки потрібно повторно відкрити лист.
- `POST /api/auth/reset-password` приймає `token` та `newPassword` у JSON. Після 204 потрібен повторний вхід. Код 400 означає невалідний токен або пароль, 429 — перевищення ліміту спроб.

### Фотографії оголошень

Для нових фото використовуйте точні URL із `POST /api/upload` того самого користувача. Завантаження можна прив’язати протягом 24 годин до одного оголошення. Якщо сервер відхилив прострочене фото, завантажте файл повторно. Під час редагування передавайте повний список URL у потрібному порядку. Порожній масив прибирає всі фото, а пропущене поле залишає їх без змін. Сервер сам видаляє від’єднані файли, завантажені після міграції.

### Модерація оголошень

- `POST /api/moderation/reports` — авторизований користувач передає `productId`, `reason` (SPAM, FRAUD, PROHIBITED, MISLEADING або OTHER) та за бажанням `details` до 500 символів. Для OTHER опис обов’язковий.
- `GET /api/moderation/reports?view=pending&page=1` — модератор отримує до 15 записів і прапорець `hasMore`. Доступні режими `pending`, `hidden`, `history`.
- `PATCH /api/moderation/reports/:id` — модератор передає `action` (DISMISS, HIDE або RESTORE). Для HIDE потрібна причина `reason` до 500 символів. Власник бачить її в полі `hiddenReason` власного оголошення.

### Публічний профіль і каталог

`GET /api/categories?catalog=1` повертає категорії в `data`, місця передачі в `locations` та попередні назви в `legacy`. Для створення вибирай `data[].id` і точне значення `locations[].name`. Стару локацію можна залишити під час редагування. Для нових оголошень використовуй чинний довідник.

Фільтри каталогу приймають `condition=NEW` або `condition=USED`, точну назву `location` і `categoryId`. Для безкоштовних товарів передавай `maxPrice=0`. Пошук із параметра сторінки `q` передавай до API як `search`.

Для оголошень продавця доступні `sort=newest` (типово), `sort=asc` і `sort=desc` за ціною.

`GET /api/users/:id?page=1` повертає `profile`, `data` та `pagination`. На сторінці до 12 активних оголошень. Для заблокованого або відсутнього продавця відповідь 404.

`GET /api/products` підтримує `sortBy=price|createdAt` та `order=asc|desc`. За замовчуванням першими йдуть новіші оголошення. Для схожих товарів клієнт запитує до п’яти оголошень тієї самої категорії, відкидає поточне й показує до чотирьох.

### Редагування оголошення

`PATCH /api/products/:id` доступний власнику з `Authorization: Bearer <accessToken>`. Передавай лише змінені поля з переліку `title`, `description`, `price`, `location`, `categoryId`, `images`, `condition`. При створенні й редагуванні `condition` приймає `NEW`, `USED` або `null`. Статус продажу змінюється окремо.

Поле `images` замінює весь список фотографій. Передай до трьох URL у потрібному порядку, перший стане обкладинкою. Масив `[]` прибирає всі фото з оголошення. Якщо поле пропустити, фотографії залишаться без змін.

Якщо PATCH завершився помилкою, форма зберігає введені дані та URL уже завантажених фото для повторної спроби.

### Обране

Усі три запити потребують Bearer-токена. Сервер визначає користувача за сесією.
Використовуй `getFavorites`, `getFavoriteIds` і `setFavorite` з `client/src/api/favorites.ts`.

| Запит | Результат |
|---|---|
| `GET /api/favorites?page=1&limit=12` | 200 · `{ data, pagination }`. Спочатку останні збережені товари. Максимум 50 на сторінку. |
| `POST /api/favorites/:productId` | 204 · Додає активне оголошення. Повторний запит не створює дубліката. Для проданого, прихованого чи відсутнього товару повертає 404. |
| `DELETE /api/favorites/:productId` | 204 · Видаляє лише запис поточного користувача. Повторне видалення також повертає 204. |

Відповіді 204 не мають тіла. Продані товари залишаються в списку зі статусом
`SOLD`. Оголошення заблокованого продавця не входять у список та загальну кількість.

## Перевірка в браузері

1. Увійди в тестовий акаунт і відкрий профіль. У DevTools → Application → Cookies
   перевір наявність `refreshToken` з позначкою HttpOnly. У Local Storage не має бути JWT.
2. Онови сторінку. У Network перевір успішні `POST /api/auth/refresh` і `GET /api/auth/me`.
3. Вийди з акаунта. Перевір код 204, видалення cookie й гостьовий стан після F5.
   За відсутності cookie відповідь 401 на початковий `refresh` очікувана.

### Перевірка публічного каталогу

Виконай у консолі на сторінці Vite. У тестовому каталозі має бути хоча б одне активне оголошення.

```js
async function getJson(path) {
  const response = await fetch(path);
  if (response.status !== 200) throw new Error(path + ' → HTTP ' + response.status);
  return response.json();
}
const health = await getJson('/api/health');
if (health.status !== 'ok') throw new Error('Некоректний healthcheck');
const { data } = await getJson('/api/products?limit=1');
if (!data[0]?.id) throw new Error('У каталозі немає активного оголошення');
const details = await getJson('/api/products/' + encodeURIComponent(data[0].id));
if (details.id !== data[0].id) throw new Error('ID товару не збігається');
console.log('API OK', health.status, details.id, details.title);
```
