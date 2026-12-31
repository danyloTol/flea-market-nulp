import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.TEST_API_URL || 'http://127.0.0.1:5001';
async function request(method, path, expected, token, body) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(new URL('/api/' + path, base), {
    method, headers, body: JSON.stringify(body),
  });
  assert.equal(res.status, expected, method + ' ' + path + ' returned ' + res.status);
  return res.json();
}

const { data: categories, locations } = await request('GET', 'categories?catalog=1', 200);
assert.ok(locations[0]?.name, 'Apply the catalog directory migration before testing');
assert.ok(categories[0]?.id, 'Seed test categories before running this test');
await request('GET', 'products/mine', 401);
const accounts = [];
for (const name of ['Alice', 'Bob']) {
  const email = randomUUID() + '@example.org';
  const { token, user } = await request('POST', 'auth/register', 201, null, {
    name, email, password: randomUUID(),
  });
  const ids = [];
  for (const title of ['First listing', 'Second listing']) {
    const { product } = await request('POST', 'products', 201, token, {
      title, description: 'Ownership test listing', location: locations[0].name, categoryId: categories[0].id,
    });
    ids.push(product.id);
  }
  accounts.push({ token, user, ids });
}

for (const [index, owner] of accounts.entries()) {
  const other = accounts[1 - index];
  const path = 'products/' + owner.ids[0];
  await request('PATCH', path + '/status', 403, other.token, { status: 'SOLD' });
  await request('DELETE', path, 403, other.token);
  assert.equal((await request('GET', path, 200)).status, 'ACTIVE');
  await request('PATCH', path + '/status', 200, owner.token, { status: 'SOLD' });
  const list = await request('GET', 'products/mine?userId=' + other.user.id, 200, owner.token);
  assert.equal(list.pagination.total, 2);
  assert.ok(list.data.every(item => item.userId === owner.user.id));
  assert.deepEqual(new Map(list.data.map(item => [item.id, item.status])),
    new Map([[owner.ids[0], 'SOLD'], [owner.ids[1], 'ACTIVE']]));
}

for (const { token, ids } of accounts) {
  for (const id of ids) {
    await request('DELETE', 'products/' + id, 200, token);
    await request('GET', 'products/' + id, 404);
  }
  assert.equal((await request('GET', 'products/mine', 200, token)).pagination.total, 0);
}
console.log('Two-account ownership test passed.');
