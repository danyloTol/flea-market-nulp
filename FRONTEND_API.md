# API для фронтенду

Запусти `npm run dev` окремо в `server/` та `client/`. У браузері відкрий адресу з термінала Vite. Запити з відносним шляхом `/api` Vite передає в Express на порту 5000. Для розгорнутого клієнта налаштуй на хостингу проксі з таким самим шляхом.

## Приклади запитів і відповідей

Приклади відповідей скорочено до полів, потрібних клієнту. Ідентифікатори та токен умовні. JSON надсилай із `Content-Type: application/json`.

| Дія | Запит | Успішна відповідь |
| --- | --- | --- |
| Вхід | `POST /api/auth/login` з `{"email":"student@example.org","password":"<password>"}` | 200 · `{"message":"Успішний вхід","token":"<jwt>","user":{"id":"u1","name":"Олена"}}` |
| Фото | `POST /api/upload` з FormData, одне поле `image` типу File, до 5 МіБ | 200 · `{"url":"https://res.cloudinary.com/example/image/upload/book.jpg","publicId":"fleamarket-nulp/book"}` |
| Створення | `POST /api/products` з Bearer-токеном та `{"title":"Підручник","description":"Лінійна алгебра","location":"ГУК","price":80,"categoryId":"c1","images":["https://res.cloudinary.com/example/image/upload/book.jpg"]}` | 201 · `{"message":"Оголошення успішно створено","product":{"id":"p1","categoryId":"c1","status":"ACTIVE"}}` |
| Каталог | `GET /api/products?page=1&limit=1` | 200 · `{"data":[{"id":"p1","title":"Підручник","category":{"id":"c1","slug":"textbooks"}}],"pagination":{"page":1,"limit":1,"total":1,"totalPages":1}}` |
| Деталі | `GET /api/products/p1`, підстав фактичний `data[0].id` з каталогу | 200 · `{"id":"p1","title":"Підручник","price":80,"user":{"id":"u1","name":"Олена"}}`. Для відсутнього ID — 404. |
| Власні оголошення | `GET /api/products/mine?page=1&limit=12` з Bearer-токеном | 200 · `{"data":[{"id":"p1","status":"ACTIVE"}],"pagination":{"page":1,"limit":12,"total":1,"totalPages":1}}`. Включає також продані товари власника. |

Для захищених запитів передай заголовок `Authorization: Bearer <jwt>` із поля `token` після входу. Власника сервер визначає за токеном. Для створення потрібен дійсний `categoryId` з БД. У каталозі його можна взяти з `product.category.id`.

Для кожного фото виконай окремий запит. Браузер сам встановить заголовок multipart із межею частин. У поле `images` при створенні передай масив отриманих URL або `[]`.

```js
const body = new FormData();
body.append('image', file); // file з input.files
const uploaded = await fetch('/api/upload', { method: 'POST', body });
if (!uploaded.ok) throw new Error('Не вдалося завантажити фото');
const { url } = await uploaded.json();
```

## Перевірка в браузері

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
