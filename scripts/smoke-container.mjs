// Signs in to a freshly started container as the admin in ADMIN_EMAIL and
// ADMIN_PASSWORD. Usage: node scripts/smoke-container.mjs [address]
import assert from 'node:assert/strict';

const base = process.argv[2] ?? 'http://127.0.0.1:3000';

const page = await fetch(`${base}/books`);
assert.equal(page.status, 200);
assert.match(await page.text(), /<div id="root">/);

const csrf = await fetch(`${base}/auth/csrf`);
const cookie = csrf.headers.getSetCookie()[0]?.split(';')[0];
assert.ok(cookie, 'no session cookie');
const { data } = await csrf.json();

const signIn = await fetch(`${base}/auth/login`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-csrf-token': data.csrfToken,
    cookie,
  },
  body: JSON.stringify({
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  }),
});
assert.equal(signIn.status, 200, await signIn.text());
console.log('The admin can sign in.');
