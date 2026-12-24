/** Runs the real server against an in-memory Postgres. Run: npm test */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import zlib from 'node:zlib';

process.env.ADMIN_SETUP_KEY = 'test-setup-key';
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
const { default: handler } = await import('../lib/server.mjs');
const { localDatabase } = await import('../scripts/local-db.mjs');

const server = http.createServer(handler);
let base;
let db;
let address = 1;
/** A browser with its own cookie and network address. */
function visitor() {
  const jar = {};
  const ip = `10.0.0.${(address += 1)}`;
  return async (method, path, body, headers = {}) => {
    const response = await fetch(base + path, {
      method, redirect: 'manual', body: body && JSON.stringify(body),
      headers: { 'x-real-ip': ip, ...(Object.keys(jar).length && { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }), ...(method !== 'GET' && { origin: base, 'content-type': 'application/json' }), ...headers }
    });
    const set = response.headers.get('set-cookie');
    if (set) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(set); jar[name] = value; }
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* a page */ }
    return { status: response.status, headers: response.headers, text, data, cookie: set };
  };
}
const { useMailer } = await import('../lib/mail.mjs');
const sent = [];
const guest = visitor();
const admin = visitor();
const rahim = { name: 'Rahim Uddin', phone: '+880 1712-345678', password: 'long password' };
const checkout = (extra = {}) => ({ clientKey: crypto.randomUUID(), name: 'Karim', phone: '01812345678', address: 'House 1, Dhaka', zone: 'dhaka', payment: 'cod', items: [{ id: 1, wood: 'teak', qty: 2 }], ...extra });
const priceOf = async (id, wood) => Number((await db.query(`select ${wood} as p from products where id = $1`, [id])).rows[0].p);

before(async () => {
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
});
after(async () => { server.close(); await db?.close(); });

test('without a database the site still shows the catalogue and refuses orders', async () => {
  for (const path of ['/', '/collection', '/product/king-size-bed', '/store.js', '/sitemap.xml']) {
    const { status } = await guest('GET', path);
    assert.ok([200, 404].includes(status), path);
  }
  assert.match((await guest('GET', '/store.js')).text, /"ordering":false/);
  assert.equal((await guest('GET', '/api/me')).data.user, null);
  assert.equal((await guest('POST', '/api/orders', checkout())).status, 503);
  assert.equal((await guest('GET', '/api/admin/orders')).status, 401);
  db = await localDatabase();
});

test('browsers keep the shop data only until something in it changes', async () => {
  const link = async () => (await guest('GET', '/')).text.match(/src="(\/store\.js\?v=\w+)"/)[1];
  const now = await link();
  assert.match((await guest('GET', now)).headers.get('cache-control'), /immutable/);
  assert.match((await guest('GET', '/store.js?v=old')).headers.get('cache-control'), /max-age=0/);
  await db.query('update products set mahogany = mahogany + 10 where id = 2');
  try {
    assert.notEqual(await link(), now);
    assert.doesNotMatch((await guest('GET', now)).headers.get('cache-control'), /immutable/);
  } finally {
    await db.query('update products set mahogany = mahogany - 10 where id = 2');
  }
});

test('the first admin needs the setup key, and there is only one setup', async () => {
  const body = { name: 'Owner', login: '01911111111', password: 'admin password' };
  assert.equal((await guest('POST', '/api/admin/setup', { ...body, key: 'wrong' })).status, 403);
  assert.equal((await admin('POST', '/api/admin/setup', { ...body, key: 'test-setup-key' })).status, 200);
  assert.equal((await guest('POST', '/api/admin/setup', { ...body, login: '01911111112', key: 'test-setup-key' })).status, 409);
  assert.equal((await admin('GET', '/api/admin/state')).data.user.role, 'admin');
});

test('a guest can order, and the server sets the price', async () => {
  const unit = await priceOf(1, 'teak');
  assert.equal((await guest('POST', '/api/orders', checkout({ expectedSubtotal: 1, items: [{ id: 1, wood: 'teak', qty: 2, price: 1 }] }))).status, 409);
  const body = checkout({ expectedSubtotal: unit * 2 });
  const { status, data } = await guest('POST', '/api/orders', body);
  assert.equal(status, 200);
  assert.equal(data.order.total, unit * 2);
  assert.equal(data.order.delivery, 0, 'free to the building');
  assert.equal(data.order.advance, Math.round(unit * 2 * 0.1));
  assert.equal('adminNote' in data.order, false);
  const again = await guest('POST', '/api/orders', body);
  assert.equal(again.data.order.number, data.order.number, 'the same checkout makes one order');
  const both = checkout({ expectedSubtotal: unit * 2 });
  const [a, b] = await Promise.all([guest('POST', '/api/orders', both), guest('POST', '/api/orders', both)]);
  assert.equal(a.data.order.number, b.data.order.number);
  assert.equal((await guest('POST', '/api/orders/track', { number: data.order.number, phone: '01812345678' })).status, 200);
  assert.equal((await guest('POST', '/api/orders/track', { number: data.order.number, phone: '01812345679' })).status, 404);
});

test('bad orders are refused', async () => {
  const unit = await priceOf(1, 'teak');
  const send = async (extra) => (await visitor()('POST', '/api/orders', checkout({ expectedSubtotal: unit * 2, ...extra }))).status;
  assert.equal(await send({ phone: '123' }), 400);
  assert.equal(await send({ items: [] }), 400);
  assert.equal(await send({ items: [{ id: 1, wood: 'teak', qty: -2 }] }), 400);
  assert.equal(await send({ items: [{ id: 9999, wood: 'teak', qty: 1 }] }), 409);
  assert.equal(await send({ payment: 'bkash', paymentRef: 'X' }), 400);
  assert.equal(await send({ name: '' }), 400);
});

test('customers see only their own orders', async () => {
  const a = visitor();
  const b = visitor();
  const made = await a('POST', '/api/register', rahim);
  assert.equal(made.data.user.phone, '01712345678');
  assert.match(made.cookie, /HttpOnly; SameSite=Lax/);
  assert.equal((await b('POST', '/api/register', { ...rahim, phone: '01712345679' })).status, 200);
  assert.equal((await b('POST', '/api/register', rahim)).status, 409);
  await a('POST', '/api/orders', checkout({ expectedSubtotal: (await priceOf(1, 'teak')) * 2 }));
  assert.equal((await a('GET', '/api/my/orders')).data.orders.length, 1);
  assert.equal((await b('GET', '/api/my/orders')).data.orders.length, 0);
  assert.equal((await guest('GET', '/api/my/orders')).status, 401);
  assert.equal((await a('POST', '/api/me/password', { current: 'nope nope', next: 'another password' })).status, 400);
  assert.equal((await a('POST', '/api/me/password', { current: rahim.password, next: 'another password' })).status, 200);
  assert.equal((await a('GET', '/api/me')).data.user.name, rahim.name);
  await a('POST', '/api/logout', {});
  assert.equal((await a('GET', '/api/me')).data.user, null);
  assert.equal((await a('POST', '/api/login', { phone: rahim.phone, password: rahim.password })).status, 401);
  assert.equal((await a('POST', '/api/login', { phone: rahim.phone, password: 'another password' })).status, 200);
});

test('a device shows its own guest orders without a number, and nobody else sees them', async () => {
  const unit = await priceOf(1, 'teak');
  const numbers = async (who) => (await who('GET', '/api/device/orders')).data.orders.map((o) => o.number);
  const place = async (who) => who('POST', '/api/orders', checkout({ expectedSubtotal: unit * 2 }));
  const mine = visitor();
  assert.deepEqual(await numbers(mine), []);
  const first = await place(mine);
  assert.match(first.cookie, /^sakan_device=.+HttpOnly; SameSite=Lax/);
  const second = await place(mine);
  assert.deepEqual(await numbers(mine), [second.data.order.number, first.data.order.number]);
  const seen = (await mine('GET', '/api/device/orders')).data.orders[0];
  for (const secret of ['id', 'userId', 'adminNote', 'seen']) assert.ok(!(secret in seen) && !(secret in first.data.order), secret);
  assert.equal((await db.query('select 1 from device_orders where device = $1', [first.cookie.split(/[=;]/)[1]])).rows.length, 0, 'the key itself is not stored');

  const other = visitor();
  assert.deepEqual(await numbers(other), []);
  const { number } = first.data.order;
  assert.equal((await other('POST', '/api/orders/track', { number, phone: '01899999999' })).status, 404);
  assert.deepEqual(await numbers(other), []);
  assert.equal((await other('POST', '/api/orders/track', { number, phone: '01812345678' })).status, 200);
  assert.deepEqual(await numbers(other), [number], 'typed once, then kept');
  assert.equal((await other('DELETE', '/api/device/orders', {})).status, 200);
  assert.deepEqual(await numbers(other), []);
  assert.equal((await numbers(mine)).length, 2);

  // An account's orders are not left behind on the device after signing out.
  await mine('POST', '/api/register', { ...rahim, phone: '01766666666' });
  const own = (await place(mine)).data.order.number;
  await mine('POST', '/api/orders/track', { number: own, phone: '01812345678' });
  assert.deepEqual((await mine('GET', '/api/my/orders')).data.orders.map((o) => o.number), [own]);
  await mine('POST', '/api/logout', {});
  assert.ok(!(await numbers(mine)).includes(own));
  assert.equal((await numbers(mine)).length, 2);
});

test('every admin route is closed to customers and guests', async () => {
  const customer = visitor();
  await customer('POST', '/api/register', { ...rahim, phone: '01799999999' });
  const routes = [['GET', 'summary'], ['GET', 'stats'], ['GET', 'orders'], ['GET', 'orders/1'], ['PUT', 'orders/1'], ['DELETE', 'orders/1'], ['GET', 'products'], ['POST', 'products'], ['PUT', 'products/1'], ['PUT', 'products/order'], ['DELETE', 'products/1'],
    ['GET', 'categories'], ['POST', 'categories'], ['PUT', 'categories/x'], ['PUT', 'categories/order'], ['DELETE', 'categories/x'], ['POST', 'media'], ['GET', 'content'], ['PUT', 'content'], ['GET', 'settings'], ['PUT', 'settings'], ['GET', 'customers'],
    ['GET', 'team'], ['POST', 'team'], ['PUT', 'team/1'], ['PUT', 'team/1/password'], ['PUT', 'team/1/active'], ['DELETE', 'team/1'], ['GET', 'activity'], ['POST', 'orders'], ['POST', 'orders/1/email'], ['PUT', 'customers/1/password'], ['DELETE', 'customers/1'], ['GET', 'inquiries'], ['PUT', 'inquiries/1'], ['DELETE', 'inquiries/1']];
  for (const [method, path] of routes) {
    const body = method === 'GET' ? undefined : {};
    assert.equal((await customer(method, `/api/admin/${path}`, body)).status, 403, `${method} ${path}`);
    assert.equal((await visitor()(method, `/api/admin/${path}`, body)).status, 401, `${method} ${path}`);
  }
  assert.equal((await customer('POST', '/api/admin/login', { login: '01799999999', password: rahim.password })).status, 401);
});

test('an admin can sign in by email, a customer with the same email cannot', async () => {
  const address = 'Boss@Shop.example';
  const customer = visitor();
  await customer('POST', '/api/register', { ...rahim, phone: '01788888888', email: address });
  assert.equal((await visitor()('POST', '/api/admin/login', { login: address, password: rahim.password })).status, 401);
  assert.equal((await admin('POST', '/api/admin/team', { name: 'Boss', email: address, full: true, password: 'boss password' })).status, 200);
  assert.equal((await admin('POST', '/api/admin/team', { name: 'Boss 2', email: address, full: true, password: 'boss password' })).status, 409);
  const boss = visitor();
  assert.equal((await boss('POST', '/api/admin/login', { login: address, password: rahim.password })).status, 401);
  assert.equal((await boss('POST', '/api/admin/login', { login: address, password: 'boss password' })).status, 200);
  assert.equal((await boss('GET', '/api/admin/summary')).status, 200);
  // The same email opens the panel from the shop's own sign-in page; a customer's email does not work there.
  const atShop = visitor();
  assert.equal((await atShop('POST', '/api/login', { login: address, password: rahim.password })).status, 401);
  assert.equal((await atShop('POST', '/api/login', { login: address, password: 'boss password' })).data.user.role, 'admin');
  assert.equal((await atShop('GET', '/api/admin/summary')).status, 200);
  assert.equal((await visitor()('POST', '/api/login', { login: '01788888888', password: rahim.password })).data.user.role, 'customer');
  assert.equal((await admin('GET', '/api/admin/customers?q=boss')).data.customers.length, 1, 'the team is not in the list of customers');
});

test('changes from another site are refused', async () => {
  assert.equal((await admin('PUT', '/api/admin/settings', { settings: {} }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await admin('PUT', '/api/admin/settings', { settings: {} }, { 'content-type': 'text/plain' })).status, 415);
});

test('guessing a password is stopped', async () => {
  const thief = visitor();
  let last;
  for (let i = 0; i < 9; i += 1) last = (await thief('POST', '/api/login', { phone: '01911111111', password: `guess ${i}` })).status;
  assert.equal(last, 429);
});

test('the admin can edit orders, and totals follow', async () => {
  const { orders } = (await admin('GET', '/api/admin/orders?q=karim')).data;
  assert.ok(orders.length >= 2);
  const { order } = (await admin('GET', `/api/admin/orders/${orders[0].id}`)).data;
  const edit = { ...order, status: 'confirmed', paid: true, delivery: 1500, discount: 500, advance: 1000, adminNote: 'secret', items: [{ id: order.items[0].id, qty: 1, price: 10000 }] };
  const saved = await admin('PUT', `/api/admin/orders/${order.id}`, edit);
  assert.equal(saved.data.order.total, 11000);
  const tracked = await guest('POST', '/api/orders/track', { number: order.number, phone: order.phone });
  assert.equal(tracked.data.order.status, 'confirmed');
  assert.doesNotMatch(tracked.text, /secret/);
  assert.equal((await admin('PUT', `/api/admin/orders/${order.id}`, { ...edit, discount: 99999 })).status, 400);
  assert.equal((await admin('GET', `/api/admin/orders/${order.id}`)).data.order.total, 11000, 'a refused edit changes nothing');
  assert.equal((await admin('GET', '/api/admin/summary')).status, 200);
});

test('products, photos and categories show on the site', async () => {
  const pixel = `data:image/png;base64,${Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082', 'hex').toString('base64')}`;
  const { data: { url } } = await admin('POST', '/api/admin/media', { name: 'a.png', full: pixel, small: pixel });
  const photo = await guest('GET', url);
  assert.equal(photo.headers.get('content-type'), 'image/png');
  assert.equal((await guest('GET', url.replace('.webp', '-sm.webp'))).status, 200);
  assert.equal((await admin('POST', '/api/admin/media', { full: `data:image/png;base64,${Buffer.from('<script>').toString('base64')}`, small: pixel })).status, 400);

  await admin('POST', '/api/admin/categories', { label: 'Garden & Patio', intro: 'Outdoor pieces.', image: url });
  const made = await admin('POST', '/api/admin/products', { name: 'Garden <b>Bench</b> 60"', category: 'garden-and-patio', mahogany: 5000, teak: 9000.5, image: url, gallery: [url] });
  assert.equal(made.status, 200, made.text);
  const { product } = made.data;
  assert.equal(product.name, 'Garden bBench/b 60″');
  const page = await guest('GET', `/product/${product.slug}`);
  assert.match(page.text, /application\/ld\+json/);
  assert.match(page.text, /৳9,000.50/);
  assert.match((await guest('GET', '/collection/garden-and-patio')).text, new RegExp(product.slug));
  assert.match((await guest('GET', '/sitemap.xml')).text, new RegExp(product.slug));
  assert.equal((await admin('DELETE', '/api/admin/categories/garden-and-patio', {})).status, 409);

  assert.equal((await admin('PUT', `/api/admin/products/${product.id}`, { ...product, inStock: false })).status, 200);
  assert.match((await guest('GET', `/product/${product.slug}`)).text, /OutOfStock/);
  const order = checkout({ items: [{ id: product.id, wood: 'mahogany', qty: 1 }], expectedSubtotal: 5000 });
  assert.equal((await guest('POST', '/api/orders', order)).status, 409);
  await admin('PUT', `/api/admin/products/${product.id}`, { ...product, active: false });
  assert.equal((await guest('GET', `/product/${product.slug}`)).status, 404);
  assert.equal((await admin('PUT', '/api/admin/products/order', { ids: [2, 1] })).status, 200);
  assert.equal((await admin('DELETE', `/api/admin/products/${product.id}`, {})).status, 200);
  assert.equal((await admin('DELETE', '/api/admin/categories/garden-and-patio', {})).status, 200);
});

test('page text is escaped, and the original comes back', async () => {
  const { pages } = (await admin('GET', '/api/admin/content')).data;
  const field = pages.find((p) => p.page === 'home').fields.find((f) => f.type === 'text');
  const before = (await guest('GET', '/')).text;
  await admin('PUT', '/api/admin/content', { changes: { [field.key]: 'New <script>alert(1)</script> text' } });
  const page = (await guest('GET', '/')).text;
  assert.match(page, /New &lt;script&gt;alert\(1\)&lt;\/script&gt; text/);
  await admin('PUT', '/api/admin/content', { changes: { [field.key]: null } });
  assert.equal((await guest('GET', '/')).text, before);
  assert.equal((await admin('PUT', '/api/admin/content', { changes: { nonsense: 'x' } })).status, 400);
});

test('settings reach the shop, and bKash needs a transaction ID', async () => {
  const { settings } = (await admin('GET', '/api/admin/settings')).data;
  const saved = await admin('PUT', '/api/admin/settings', { settings: { ...settings, delivery: { dhaka: '1000', outside: '' }, payment: { cod: true, bkash: '01711111111' }, contact: { phone: '01711111111' }, offer: { enabled: false, percent: 20 } } });
  assert.equal(saved.status, 200, saved.text);
  assert.match((await guest('GET', '/contact')).text, /tel:01711111111/);
  const unit = await priceOf(2, 'mahogany');
  const order = (extra) => visitor()('POST', '/api/orders', checkout({ items: [{ id: 2, wood: 'mahogany', qty: 1 }], expectedSubtotal: unit, payment: 'bkash', ...extra }));
  assert.equal((await order({})).status, 400);
  const paid = await order({ paymentRef: 'TX123' });
  assert.equal(paid.data.order.total, unit + 1000);
  assert.equal((await admin('PUT', '/api/admin/settings', { settings: { payment: {} } })).status, 400);
});

test('messages reach the admin', async () => {
  assert.equal((await guest('POST', '/api/inquiries', { name: 'Mina', phone: '০১৭১২৩৪৫৬৭৮', message: 'Custom door' })).status, 200);
  const { inquiries } = (await admin('GET', '/api/admin/inquiries')).data;
  assert.equal(inquiries[0].phone, '01712345678');
});

test('old addresses move to the new ones', async () => {
  for (const [from, to] of [['/index.html', '/'], ['/timber-guide', '/wood-guide'], ['/timber-guide.html', '/timber-guide'], ['/collection?category=bedroom', '/collection/bedroom'], ['/product', '/collection'], ['/home', '/']]) {
    const { status, headers } = await guest('GET', from);
    assert.equal(status, 308, from);
    assert.equal(headers.get('location'), to);
  }
  assert.match((await guest('GET', '/.//evil.example/x.html')).headers.get('location'), /^\/[^/]/, 'never to another site');
  assert.equal((await guest('GET', '/%E0%A4%A')).status < 500, true);
});

test('the dashboard adds up, in every range, and leaves cancelled orders out of sales', async () => {
  const add = (list) => list.reduce((a, b) => a + b, 0);
  // Nine days back: outside the last 7 days, inside the 7 before them.
  await db.query("update orders set created_at = now() - interval '9 days' where id = (select min(id) from orders where status <> 'cancelled')");
  const { rows: [real] } = await db.query("select count(*)::int as n, count(*) filter (where status <> 'cancelled')::int as sold, coalesce(sum(total) filter (where status <> 'cancelled'), 0)::float8 as total, (select sum(i.price * i.qty)::float8 from order_items i join orders o on o.id = i.order_id where o.status <> 'cancelled') as items from orders");
  assert.ok(real.n > 0);
  for (const [range, bars] of [['30', 30], ['90', 13], ['365', 12]]) {
    const { data } = await admin('GET', `/api/admin/stats?range=${range}`);
    assert.equal(data.bars.length, bars, range);
    assert.equal(add(data.bars.map((d) => d.orders)), real.sold, range);
    assert.equal(add(data.bars.map((d) => d.sales)), real.total, range);
    assert.equal(data.period.sales, real.total, range);
    assert.equal(data.before.orders, 0, range);
    assert.equal(add(Object.values(data.statuses)), real.n, range);
    assert.equal(add(data.categories.map((c) => c.sales)), real.items, range);
    assert.equal(add(data.woods.map((w) => w.sales)), real.items, range);
  }
  const week = (await admin('GET', '/api/admin/stats?range=7')).data;
  assert.equal(week.bars.length, 7);
  assert.equal(week.period.orders, real.sold - 1);
  assert.equal(week.before.orders, 1);
  assert.ok(week.latest.every((o) => o.photos.length));
  assert.equal((await admin('GET', '/api/admin/stats?range=constructor')).data.range, '30');
});

test('the advance follows each product, and carrying is agreed later', async () => {
  const [bed, dressing] = [await priceOf(1, 'mahogany'), await priceOf(6, 'mahogany')];
  const items = [{ id: 1, wood: 'mahogany', qty: 1 }, { id: 6, wood: 'mahogany', qty: 2 }];
  const body = checkout({ items, expectedSubtotal: bed + dressing * 2, carry: 'on', advance: 1 });
  assert.equal((await visitor()('POST', '/api/orders', body)).status, 400, 'which floor?');
  const { data: { order } } = await visitor()('POST', '/api/orders', { ...body, floor: '4th, no lift', setup: 'on' });
  assert.equal(order.advance, Math.round(bed * 0.1 + dressing * 2 * 0.2));
  assert.deepEqual([order.carry, order.floor, order.setup, order.serviceFee, order.total], [true, '4th, no lift', true, null, bed + dressing * 2 + order.delivery]);

  const { orders: [{ id }] } = (await admin('GET', `/api/admin/orders?q=${order.number}`)).data;
  const { order: full } = (await admin('GET', `/api/admin/orders/${id}`)).data;
  const saved = await admin('PUT', `/api/admin/orders/${id}`, { ...full, serviceFee: 1500, advancePaid: true });
  assert.deepEqual([saved.data.order.total, saved.data.order.advance, saved.data.order.advancePaid], [order.total + 1500, order.advance, true]);
  assert.equal((await admin('PUT', `/api/admin/orders/${id}`, { ...full, advance: 9999999 })).status, 400);
});

test('an invoice opens only for people who may see the order', async () => {
  const mine = visitor();
  const { number } = (await mine('POST', '/api/orders', checkout({ name: 'মোঃ করিম', expectedSubtotal: (await priceOf(1, 'teak')) * 2 }))).data.order;
  const path = `/api/orders/${number}/invoice`;
  const pdf = await mine('GET', path);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.match(pdf.headers.get('content-disposition'), new RegExp(`^attachment; filename="SAKAN-${number}.pdf"$`));
  assert.ok(pdf.text.startsWith('%PDF-'));
  assert.equal((await admin('GET', path)).status, 200);
  const other = visitor();
  assert.equal((await other('GET', path)).status, 404);
  await other('POST', '/api/register', { ...rahim, phone: '01755555555' });
  assert.equal((await other('GET', path)).status, 404);
});

test('the invoice is emailed only when there is an address, and a broken mail server never stops an order', async () => {
  const body = async (extra) => checkout({ expectedSubtotal: (await priceOf(1, 'teak')) * 2, ...extra });
  assert.equal((await visitor()('POST', '/api/orders', await body({ email: 'a@b.example' }))).data.emailing, false, 'not set up yet');
  useMailer({ sendMail: async (message) => { sent.push(message); } });
  await admin('PUT', '/api/admin/settings', { settings: { contact: { phone: '', whatsapp: '01712345678', email: 'shop@sakan.example' } } });
  const wait = async (n) => { for (let i = 0; i < 100 && sent.length < n; i += 1) await new Promise((r) => setTimeout(r, 20)); };

  const without = await visitor()('POST', '/api/orders', await body());
  assert.equal(without.data.emailing, false);
  await wait(1);
  assert.deepEqual(sent.map((m) => m.to), ['shop@sakan.example']);

  sent.length = 0;
  const order = await body({ email: 'karim@example.com', name: '<b>Karim</b>' });
  const buyer = visitor();
  const { data } = await buyer('POST', '/api/orders', order);
  assert.equal(data.emailing, true);
  await wait(2);
  const letter = sent.find((m) => m.to.address === 'karim@example.com');
  assert.equal(letter.attachments[0].filename, `SAKAN-${data.order.number}.pdf`);
  assert.equal(letter.attachments[0].content.subarray(0, 5).toString(), '%PDF-');
  assert.ok(!letter.html.includes('<b>Karim'));
  await buyer('POST', '/api/orders', order);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(sent.length, 2, 'sending the same order twice emails it once');

  useMailer({ sendMail: async () => { throw new Error('mail server is down'); } });
  assert.equal((await visitor()('POST', '/api/orders', await body({ email: 'c@d.example' }))).status, 200);
  const [{ id }] = (await admin('GET', `/api/admin/orders?q=${data.order.number}`)).data.orders;
  assert.equal((await admin('POST', `/api/admin/orders/${id}/email`, {})).status, 502);
  useMailer(undefined);
  assert.equal((await admin('POST', `/api/admin/orders/${id}/email`, {})).status, 409);
});

test('the admin writes up a custom order with half in advance', async () => {
  const body = { name: 'Nadia', phone: '01811111111', address: 'Sylhet', zone: 'outside', advance: 50, serviceFee: '', items: [{ name: 'Wardrobe', detail: '8 feet, three doors', wood: 'teak', price: 90001, qty: 1 }, { name: 'King bed', price: 50000, qty: 1, wood: 'mahogany', productId: '1' }] };
  assert.equal((await guest('POST', '/api/admin/orders', body)).status, 401);
  assert.equal((await admin('POST', '/api/admin/orders', { ...body, items: [] })).status, 400);
  const { order } = (await admin('POST', '/api/admin/orders', body)).data;
  assert.deepEqual([order.custom, order.status, order.total, order.advance, order.items[0].detail], [true, 'confirmed', 140001, 70001, '8 feet, three doors']);
  assert.ok(order.items.every((i) => i.image));
  assert.equal((await visitor()('POST', '/api/orders/track', { number: order.number, phone: '01811111111' })).data.order.total, 140001);
});

test('how to order follows the settings', async () => {
  const save = (settings) => admin('PUT', '/api/admin/settings', { settings });
  assert.equal((await save({ tutorial: { video: 'https://evil.example/watch?v=abcdefghijk' } })).status, 400);
  assert.equal((await save({ advance: { standard: 101, custom: 50 } })).status, 400);
  await save({ tutorial: { video: 'https://youtu.be/abcdefghijk?si=x' }, advance: { standard: 15, custom: 60 }, payment: { cod: true, bkash: '01712345678', nagad: '' } });
  const { text } = await guest('GET', '/contact');
  for (const part of ['youtube-nocookie.com/embed/abcdefghijk', '<dt>15%</dt>', '<dt>20%</dt><dd>Classic Solid Wood Dressing Table', '<dt>60%</dt>', 'Send it by bKash at checkout', 'https://wa.me/8801712345678?text=']) assert.ok(text.includes(part), part);
  assert.ok(!text.includes('<!--howto'));
  await save({ tutorial: { video: '' } });
  for (const page of ['/', '/contact']) {
    const { text: html } = await guest('GET', page);
    assert.ok(html.includes('/assets/video/how-to-order.mp4') && html.includes('src="/assets/video/how-to-order-en.mp4') && !html.includes('<iframe') && !html.includes('film-section'), page);
  }
  await save({ tutorial: { video: '', hide: true } });
  for (const page of ['/', '/contact']) assert.ok(!/how-to-order\.mp4|film-guide|VideoObject/.test((await guest('GET', page)).text), page);
  await save({ tutorial: { video: '', hide: false } });
});

test('staff can do only what was ticked for them, whatever they send', async () => {
  const login = { email: 'staff@shop.example', password: 'staff password' };
  const details = { name: 'Nadia', title: 'Order desk', email: login.email };
  assert.equal((await admin('POST', '/api/admin/team', { ...details, password: login.password, permissions: { orders: [], nothing: ['view'] } })).status, 400, 'no access chosen');
  const { data: { id } } = await admin('POST', '/api/admin/team', { ...details, password: login.password, permissions: { orders: ['edit'], nothing: ['view'] } });
  const staff = visitor();
  const { data: { user } } = await staff('POST', '/api/admin/login', { login: login.email, password: login.password });
  assert.deepEqual([user.role, user.permissions], ['staff', { orders: ['view', 'edit'] }]);

  const { orders } = (await staff('GET', '/api/admin/orders')).data;
  const { order } = (await staff('GET', `/api/admin/orders/${orders[0].id}`)).data;
  const url = `/api/admin/orders/${order.id}`;
  const change = { ...order, status: 'shipped', discount: 100, advance: 0, advancePaid: !order.advancePaid, paid: !order.paid, items: order.items.map((i) => ({ id: i.id, qty: 1, price: 1 })) };
  const saved = (await staff('PUT', url, change)).data.order;
  assert.equal(saved.status, 'shipped');
  for (const key of ['total', 'discount', 'advance', 'advancePaid', 'paid', 'items']) assert.deepEqual(saved[key], order[key], `${key} needs the permission for payments`);
  assert.equal((await staff('GET', `/api/orders/${order.number}/invoice`)).status, 200);

  // Every admin route except the few these permissions open, the team's own among them.
  const open = new Set(['GET /admin/summary', 'GET /admin/orders', 'GET /admin/orders/:id', 'PUT /admin/orders/:id', 'POST /admin/orders/:id/email', 'GET /admin/state', 'POST /admin/setup', 'POST /admin/login']);
  const { readFileSync } = await import('node:fs');
  const routes = [...readFileSync(new URL('../lib/api.mjs', import.meta.url), 'utf8').matchAll(/^ {2}'((?:GET|POST|PUT|DELETE) \/admin[^']*)'/gm)].map((m) => m[1]);
  assert.ok(routes.length > 35);
  for (const route of routes.filter((r) => !open.has(r))) {
    const [method, path] = route.split(' ');
    assert.equal((await staff(method, `/api${path.replace(':id', id)}`, method === 'GET' ? undefined : { full: true, permissions: {}, active: true })).status, 403, route);
  }
  assert.equal((await admin('GET', '/api/admin/team')).data.team.find((p) => p.id === id).role, 'staff');

  // A change of access counts from the next click.
  const access = (permissions) => admin('PUT', `/api/admin/team/${id}`, { ...details, permissions });
  assert.equal((await access({ products: ['edit'], rooms: ['edit'], orders: ['create'] })).status, 200);
  assert.equal((await staff('PUT', url, change)).status, 403);
  const settings = (await staff('GET', '/api/admin/settings')).data.settings;
  assert.deepEqual(Object.keys(settings).sort(), ['advance', 'delivery', 'rooms', 'suites'], 'no payment numbers');
  assert.equal((await staff('PUT', '/api/admin/settings', { settings: { suites: settings.suites } })).status, 200);
  assert.equal((await staff('PUT', '/api/admin/settings', { settings: { suites: settings.suites, payment: { bkash: '01700000000' } } })).status, 403);
  const [product] = (await staff('GET', '/api/admin/products')).data.products;
  const edited = (await staff('PUT', `/api/admin/products/${product.id}`, { ...product, specTag: 'Edited by staff', teak: 1, advance: 0 })).data.product;
  assert.deepEqual([edited.specTag, edited.teak, edited.advance], ['Edited by staff', product.teak, product.advance]);
  assert.equal((await staff('DELETE', `/api/admin/products/${product.id}`, {})).status, 403);

  // Everything they did is written down with their name.
  const log = (await admin('GET', `/api/admin/activity?user=${id}`)).data.activity;
  assert.ok(log.length >= 3 && log.every((a) => a.name === 'Nadia'));
  assert.ok(log.some((a) => a.target.includes(order.number) && a.target.includes('now On the way')));
});

test('the owner can pause, reset and remove people, but not lock out the shop', async () => {
  const { team } = (await admin('GET', '/api/admin/team')).data;
  const person = team.find((p) => p.name === 'Nadia');
  const owner = team.find((p) => p.name === 'Owner');
  assert.ok(person.signedInAt && !('password_hash' in person));
  const staff = visitor();
  const enter = (password) => staff('POST', '/api/admin/login', { login: person.email, password });
  assert.equal((await enter('staff password')).status, 200);
  assert.equal((await admin('PUT', `/api/admin/team/${person.id}/active`, { active: false })).status, 200);
  assert.equal((await staff('GET', '/api/admin/summary')).status, 401, 'signed out at once');
  assert.equal((await enter('staff password')).status, 403);
  await admin('PUT', `/api/admin/team/${person.id}/active`, { active: true });
  await admin('PUT', `/api/admin/team/${person.id}/password`, { password: 'another password' });
  assert.equal((await enter('staff password')).status, 401);
  assert.equal((await enter('another password')).status, 200);
  assert.equal((await staff('PUT', '/api/me', { name: 'Nadia', email: '' })).status, 400, 'the email is how they sign in');
  assert.equal((await admin('DELETE', `/api/admin/customers/${person.id}`, {})).status, 200);
  assert.equal((await staff('GET', '/api/admin/summary')).status, 200, 'the customer page can’t remove a colleague');
  assert.equal((await admin('DELETE', `/api/admin/team/${person.id}`, {})).status, 200);
  assert.equal((await staff('GET', '/api/admin/summary')).status, 401);

  assert.equal((await admin('PUT', `/api/admin/team/${owner.id}/active`, { active: false })).status, 400);
  assert.equal((await admin('DELETE', `/api/admin/team/${owner.id}`, {})).status, 400);
  assert.equal((await admin('PUT', `/api/admin/team/${owner.id}`, { name: 'Owner', phone: owner.phone, permissions: { orders: ['view'] } })).status, 200);
  assert.equal((await admin('GET', '/api/admin/team')).data.team.find((p) => p.id === owner.id).role, 'admin', 'the owner keeps full access');
});

test('every 3D room has its pictures, and a product under every number', async () => {
  const { ROOMS } = await import('../public/assets/js/room-3d.js');
  const folder = new URL('../public/assets/images/rooms-3d/', import.meta.url);
  const { rows } = await db.query('select id from products');
  const sold = new Set(rows.map((row) => row.id));
  for (const [room, { pieces }] of Object.entries(ROOMS)) {
    for (const wood of ['mahogany', 'teak']) for (const size of ['sm', 'md', 'lg']) assert.ok(fs.existsSync(new URL(`${room}-${wood}-${size}.webp`, folder)), `${room} ${wood} ${size}`);
    const ids = zlib.gunzipSync(fs.readFileSync(new URL(`${room}.ids`, folder)));
    assert.equal(ids.length, 4096 * 2048);
    for (const piece of pieces) {
      assert.ok(sold.has(piece.id), `${room}: product ${piece.id}`);
      // The number stands on, or right beside, the piece it names.
      const [x, y] = [Math.round((piece.yaw / 360 + 0.5) * 4096), Math.round((0.5 - piece.pitch / 180) * 2048)];
      let near = false;
      for (let dy = -45; dy <= 45 && !near; dy += 3) for (let dx = -45; dx <= 45; dx += 3) near ||= ids[(y + dy) * 4096 + ((x + dx + 4096) % 4096)] === piece.id;
      assert.ok(near, `${room}: number of ${piece.name} is off`);
    }
  }
});
