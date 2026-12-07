import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.TEST_API_URL || 'http://127.0.0.1:5000';
const email = `upload-${randomUUID()}@example.org`;
const password = randomUUID();

async function request(path, options, expected) {
  const response = await fetch(new URL(path, base), options);
  assert.equal(response.status, expected, `${path} returned ${response.status}`);
  console.log(response.status, path);
  return response.json();
}

function postJson(body) {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

const registered = await request('/api/auth/register', postJson({ email, password, name: 'Upload test' }), 201);
const login = await request('/api/auth/login', postJson({ email, password }), 200);
assert.ok(login.token);
const headers = { Authorization: `Bearer ${login.token}` };
const me = await request('/api/auth/me', { headers }, 200);
assert.equal(me.id, registered.user.id);
assert.equal(me.email, email);

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC', 'base64');
const body = new FormData();
body.append('image', new Blob([png], { type: 'image/png' }), 'test.png');
const image = await request('/api/upload', { method: 'POST', headers, body }, 200);
assert.ok(image.publicId);
assert.equal(new URL(image.url).protocol, 'https:');
const photo = await fetch(image.url);
assert.equal(photo.status, 200);
assert.match(photo.headers.get('content-type') || '', /^image\//);
assert.ok((await photo.arrayBuffer()).byteLength);
console.log('Auth + upload passed', image.url);
