/** Every /api route. Handlers receive { req, res, body, query, params, user } and return JSON. */
import { randomBytes, randomUUID, randomInt } from 'node:crypto';
import { hasDatabase, sql, transaction } from './db.mjs';
import { checkPassword, clearLimit, currentUser, deviceOf, endAllSessions, endSession, fail, hashPassword, keepDevice, limit, sameSecret, startSession, wastePassword } from './auth.mjs';
import { contentFields, contentTypes } from './content.mjs';
import { DEFAULT_SETTINGS, ORDER_STATUSES } from './settings.mjs';
import { PRODUCT_COLUMNS, getSettings } from './store.mjs';

/* ---------- Checking input ---------- */
const text = (value, label, { max = 200, required = false } = {}) => {
  const out = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  if (required && !out) throw fail(400, `${label} is required.`);
  if (out.length > max) throw fail(400, `${label} is too long.`);
  return out;
};
/** Catalogue text is placed straight into pages, so it can't contain markup. A straight quote becomes an inch mark. */
const plain = (value, label, options) => text(value, label, options).replace(/[<>]/g, '').replace(/"/g, '″');
const phone = (value) => {
  let digits = String(value ?? '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '');
  if (digits.startsWith('880')) digits = digits.slice(2);
  if (!/^01[3-9]\d{8}$/.test(digits)) throw fail(400, 'Enter an 11-digit mobile number, such as 01712345678.');
  return digits;
};
const email = (value) => {
  const out = text(value, 'Email', { max: 200 }).toLowerCase();
  if (out && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(out)) throw fail(400, 'Enter a valid email address, or leave it empty.');
  return out;
};
/** Admins sign in with an email address or a mobile number. */
const adminLogin = (value) => (String(value ?? '').includes('@') ? { email: email(value), phone: null } : { email: '', phone: phone(value) });
const password = (value) => {
  if (typeof value !== 'string' || value.length < 8) throw fail(400, 'Use at least 8 characters for the password.');
  if (value.length > 200) throw fail(400, 'That password is too long.');
  return value;
};
const money = (value, label) => {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(n) || n < 0 || n > 99_999_999) throw fail(400, `${label} must be a number of 0 or more.`);
  return Math.round(n * 100) / 100;
};
const optionalMoney = (value, label) => (value === '' || value === null || value === undefined ? null : money(value, label));
const image = (value, label = 'Photo') => {
  const out = text(value, label, { max: 300 });
  if (out && !/^\/(assets|media)\/[\w./-]+$/.test(out)) throw fail(400, `${label} must be an uploaded photo.`);
  return out;
};
const list = (value, max = 50) => (Array.isArray(value) ? value.slice(0, max) : []);
const zone = (value) => (['dhaka', 'outside'].includes(value) ? value : 'dhaka');
const id = (value) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > 2_147_483_647) throw fail(404, 'Not found.');
  return n;
};
const slugify = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

/* ---------- Orders ---------- */
const ORDER_COLUMNS = `o.id, o.number, o.user_id as "userId", o.name, o.phone, o.email, o.address, o.zone, o.note, o.payment, o.payment_ref as "paymentRef", o.paid,
  o.subtotal::float8 as subtotal, o.delivery::float8 as delivery, o.discount::float8 as discount, o.total::float8 as total, o.status,
  o.admin_note as "adminNote", o.seen, o.created_at as "createdAt"`;
const ITEMS = `(select coalesce(json_agg(json_build_object('id', i.id, 'productId', i.product_id, 'sku', i.sku, 'name', i.name, 'wood', i.wood,
  'price', i.price::float8, 'qty', i.qty, 'image', i.image) order by i.id), '[]') from order_items i where i.order_id = o.id) as items`;
const PHOTOS = `(select coalesce(json_agg(i.image order by i.id), '[]') from order_items i where i.order_id = o.id) as photos`;
/** What the customer may see: no internal notes. */
const customerOrder = ({ id: _id, userId, adminNote, seen, ...order }) => order;
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const orderNumber = () => 'SK-' + Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

async function placeOrder({ req, body, user }) {
  const clientKey = text(body.clientKey, 'Order', { max: 60, required: true });
  const contact = {
    name: text(body.name, 'Name', { max: 120, required: true }), phone: phone(body.phone), email: email(body.email),
    address: text(body.address, 'Delivery address', { max: 500, required: true }), zone: zone(body.zone), note: text(body.note, 'Note', { max: 1000 })
  };
  const wanted = list(body.items, 60).map((i) => ({ id: id(i.id), wood: i.wood === 'teak' ? 'teak' : 'mahogany', qty: Number(i.qty) }));
  if (!wanted.length) throw fail(400, 'Your cart is empty.');
  if (wanted.some((i) => !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 50)) throw fail(400, 'Choose a quantity from 1 to 50 for each item.');

  const settings = await getSettings();
  const payment = ['cod', 'bkash', 'nagad'].includes(body.payment) && settings.payment[body.payment] ? body.payment : null;
  if (!payment) throw fail(400, 'Choose a payment method.');
  const paymentRef = text(body.paymentRef, 'Transaction ID', { max: 60, required: payment !== 'cod' });
  const sent = async () => (await sql(`select ${ORDER_COLUMNS}, ${ITEMS} from orders o where o.client_key = $1`, [clientKey]))[0];
  const again = await sent();
  if (again) return again;
  await limit(`order:${req.ip}`, 12, 60);

  try {
    await transaction(async (query) => {
      // Prices always come from the database, never from the browser.
      const products = await query('select id, sku, name, image, mahogany::float8 as mahogany, teak::float8 as teak, in_stock from products where active and id = any($1::int[])', [wanted.map((i) => i.id)]);
      const items = wanted.map((i) => {
        const p = products.find((x) => x.id === i.id);
        if (!p) throw fail(409, 'An item in your cart is no longer sold. Please remove it and try again.');
        if (!p.in_stock) throw fail(409, `${p.name} is out of stock right now. Please remove it and try again.`);
        return { ...i, sku: p.sku, name: p.name, image: p.image, price: p[i.wood] };
      });
      const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
      // The customer agreed to the total on screen; if a price changed since, show the new one first.
      if (Math.abs(subtotal - Number(body.expectedSubtotal)) > 0.01) throw fail(409, 'A price has changed since you opened this page. Please reload, check the new total and order again.');
      const delivery = settings.delivery[contact.zone];
      const [order] = await query(
        `insert into orders(number, client_key, user_id, name, phone, email, address, zone, note, payment, payment_ref, subtotal, delivery, total)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
        [orderNumber(), clientKey, user?.role === 'customer' ? user.id : null, contact.name, contact.phone, contact.email, contact.address, contact.zone, contact.note, payment, paymentRef, subtotal, delivery, subtotal + (delivery || 0)]
      );
      for (const i of items) {
        await query('insert into order_items(order_id, product_id, sku, name, wood, price, qty, image) values ($1,$2,$3,$4,$5,$6,$7,$8)', [order.id, i.id, i.sku, i.name, i.wood, i.price, i.qty, i.image]);
      }
    });
  } catch (error) {
    // A double click can send the same order twice; answer with the one that was saved.
    if (error.code === '23505') {
      const saved = await sent();
      if (saved) return saved;
    }
    throw error;
  }
  if (user?.role === 'customer') await sql("update users set address = $2, zone = $3 where id = $1 and address = ''", [user.id, contact.address, contact.zone]);
  return sent();
}

/** Lets this device show the order again without its number. An account's own orders stay behind its sign-in. */
async function rememberOrder({ req, res, user }, order) {
  if (user?.role === 'customer' && order.userId === user.id) return;
  try {
    await sql('insert into device_orders(device, order_id) values ($1, $2) on conflict do nothing', [keepDevice(req, res), order.id]);
  } catch (error) {
    console.error('Order not kept on the device', error); // The order itself is safe, so the customer still gets it.
  }
}

/* ---------- Catalogue ---------- */
const PRODUCT_FIELDS = 'sku, name, spec_tag, category, mahogany, teak, dimensions, description, image, gallery, featured, bestseller, active, in_stock';
async function productValues(body) {
  const category = text(body.category, 'Category', { required: true });
  if (!(await sql('select 1 from categories where id = $1', [category])).length) throw fail(400, 'Choose a category.');
  return [
    plain(body.sku, 'Model code', { max: 40, required: true }), plain(body.name, 'Name', { max: 140, required: true }), plain(body.specTag, 'Short detail', { max: 80 }),
    category, money(body.mahogany, 'Mahogany price'), money(body.teak, 'Segun price'), plain(body.dimensions, 'Size', { max: 120 }),
    plain(body.description, 'Description', { max: 2000 }), image(body.image) || (() => { throw fail(400, 'Add a main photo.'); })(),
    JSON.stringify(list(body.gallery, 12).map((g) => image(g)).filter(Boolean)), Boolean(body.featured), Boolean(body.bestseller), body.active !== false, body.inStock !== false
  ];
}
const taken = (error, message) => (error.code === '23505' ? fail(409, message) : error);

function categoryValues(body) {
  const label = plain(body.label, 'Name', { max: 60, required: true });
  return [
    label, plain(body.heading, 'Page heading', { max: 120 }) || label, plain(body.title, 'Google title', { max: 120 }) || `${label} Furniture in Bangladesh | SAKAN`,
    plain(body.intro, 'Introduction', { max: 400 }), plain(body.summary, 'Summary', { max: 400 }),
    JSON.stringify(list(body.highlights, 10).map((h) => plain(h, 'Highlight', { max: 80 })).filter(Boolean)), image(body.image)
  ];
}

const CLEAN_SETTINGS = {
  contact: (v) => ({ phone: plain(v.phone, 'Phone', { max: 40 }), whatsapp: plain(v.whatsapp, 'WhatsApp', { max: 40 }), email: email(v.email) }),
  offer: (v) => {
    const percent = Number(v.percent);
    if (!Number.isInteger(percent) || percent < 1 || percent > 90) throw fail(400, 'The offer must be a whole number from 1 to 90.');
    return { enabled: Boolean(v.enabled), percent };
  },
  delivery: (v) => ({ dhaka: optionalMoney(v.dhaka, 'Delivery charge'), outside: optionalMoney(v.outside, 'Delivery charge') }),
  payment: (v) => {
    const out = { cod: Boolean(v.cod), bkash: v.bkash ? phone(v.bkash) : '', nagad: v.nagad ? phone(v.nagad) : '' };
    if (!out.cod && !out.bkash && !out.nagad) throw fail(400, 'Keep at least one payment method.');
    return out;
  },
  productPage: (v) => ({
    imageNote: plain(v.imageNote, 'Photo note', { max: 300 }), joinery: plain(v.joinery, 'Joinery text', { max: 1500 }), delivery: plain(v.delivery, 'Delivery text', { max: 1500 }),
    points: list(v.points, 3).map((p) => ({ title: plain(p.title, 'Point', { max: 60 }), text: plain(p.text, 'Point', { max: 160 }) }))
  }),
  rooms: (v) => {
    const rooms = list(v, 8).map((r) => ({
      id: slugify(text(r.id || r.label, 'Room')) || randomUUID().slice(0, 8), label: plain(r.label, 'Room name', { max: 40, required: true }),
      image: image(r.image, 'Room photo') || (() => { throw fail(400, 'Every room needs a photo.'); })(), alt: plain(r.alt, 'Photo description', { max: 200 }),
      pieces: list(r.pieces, 12).map((p) => ({ id: id(p.id), name: plain(p.name, 'Pin name', { max: 40, required: true }), x: Math.min(98, Math.max(2, Number(p.x) || 50)), y: Math.min(98, Math.max(2, Number(p.y) || 50)) }))
    }));
    if (!rooms.length || rooms.some((r) => !r.pieces.length)) throw fail(400, 'Keep at least one room, with at least one product in each.');
    if (new Set(rooms.map((r) => r.id)).size !== rooms.length) throw fail(400, 'Give every room a different name.');
    return rooms;
  },
  suites: (v) => list(v, 12).map((s) => ({ title: plain(s.title, 'Suite name', { max: 80, required: true }), image: image(s.image, 'Suite photo'), products: list(s.products, 12).map(id) })),
  seo: (v) => Object.fromEntries(Object.entries(DEFAULT_SETTINGS.seo).map(([page, fields]) => [page,
    Object.fromEntries(Object.keys(fields).map((f) => [f, plain(v?.[page]?.[f], `${page} ${f}`, { max: 400, required: true })]))]))
};

const setupKey = () => process.env.ADMIN_SETUP_KEY || '';
const hasAdmin = async () => (await sql("select 1 from users where role = 'admin' limit 1")).length > 0;
const publicUser = (u) => u && { id: u.id, role: u.role, name: u.name, phone: u.phone, email: u.email, address: u.address, zone: u.zone };

async function login({ req, res, body }, role) {
  // Customer emails are neither unique nor checked, so only admins can use theirs to sign in.
  const byEmail = role === 'admin' && String(body.login ?? '').includes('@');
  const number = byEmail ? email(body.login) : phone(role === 'admin' ? body.login : body.phone);
  const key = `login:${number}:${req.ip}`;
  await limit(`login:${req.ip}`, 40, 15);
  await limit(key, 8, 15);
  await limit(`login:${number}`, 100, 60);
  const given = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  const [user] = await sql(byEmail ? "select * from users where email = $1 and role = 'admin'" : 'select * from users where phone = $1', [number]);
  const right = user ? await checkPassword(given, user.password_hash) : await wastePassword(given);
  if (!user || !right || (role && user.role !== role)) throw fail(401, role === 'admin' ? 'The email, mobile number or password is not right.' : 'The mobile number or password is not right.');
  await clearLimit(key);
  await startSession(req, res, user);
  return { user: publicUser(user) };
}

/* ---------- Routes ---------- */
const ROUTES = {
  'GET /me': async ({ user }) => ({ user: publicUser(user) }),
  'POST /register': async ({ req, res, body }) => {
    await limit(`register:${req.ip}`, 10, 60);
    const values = [text(body.name, 'Name', { max: 120, required: true }), phone(body.phone), email(body.email), await hashPassword(password(body.password))];
    const [user] = await sql('insert into users(name, phone, email, password_hash) values ($1,$2,$3,$4) returning *', values)
      .catch((e) => { throw taken(e, 'This mobile number already has an account. Please sign in.'); });
    await startSession(req, res, user);
    return { user: publicUser(user) };
  },
  'POST /login': (ctx) => login(ctx),
  'POST /logout': async ({ req, res }) => { await endSession(req, res); return {}; },
  'PUT /me': { auth: 'user', run: async ({ user, body }) => {
    const [saved] = await sql('update users set name=$2, email=$3, address=$4, zone=$5 where id=$1 returning *',
      [user.id, text(body.name, 'Name', { max: 120, required: true }), email(body.email), text(body.address, 'Address', { max: 500 }), zone(body.zone)])
      .catch((e) => { throw taken(e, 'Another admin already uses this email.'); });
    return { user: publicUser(saved) };
  } },
  'POST /me/password': { auth: 'user', run: async ({ req, res, user, body }) => {
    await limit(`password:${user.id}`, 8, 15);
    const [row] = await sql('select password_hash from users where id = $1', [user.id]);
    if (!(await checkPassword(String(body.current ?? '').slice(0, 200), row.password_hash))) throw fail(400, 'Your current password is not right.');
    await sql('update users set password_hash = $2 where id = $1', [user.id, await hashPassword(password(body.next))]);
    await endAllSessions(user.id);
    await startSession(req, res, user);
    return {};
  } },
  'GET /my/orders': { auth: 'user', run: async ({ user }) => ({ orders: (await sql(`select ${ORDER_COLUMNS}, ${ITEMS} from orders o where o.user_id = $1 order by o.id desc limit 100`, [user.id])).map(customerOrder) }) },
  'POST /orders': async (ctx) => {
    const order = await placeOrder(ctx);
    if (!order.userId) await rememberOrder(ctx, order);
    return { order: customerOrder(order) };
  },
  'GET /device/orders': async ({ req }) => {
    const device = deviceOf(req);
    return { orders: device ? (await sql(`select ${ORDER_COLUMNS}, ${ITEMS} from orders o join device_orders d on d.order_id = o.id where d.device = $1 order by o.id desc limit 50`, [device])).map(customerOrder) : [] };
  },
  'DELETE /device/orders': async ({ req }) => {
    await sql('delete from device_orders where device = $1', [deviceOf(req)]);
    return {};
  },
  'POST /orders/track': async (ctx) => {
    const { req, body } = ctx;
    await limit(`track:${req.ip}`, 20, 15);
    const [order] = await sql(`select ${ORDER_COLUMNS}, ${ITEMS} from orders o where o.number = $1 and o.phone = $2`, [text(body.number, 'Order number', { max: 20, required: true }).toUpperCase(), phone(body.phone)]);
    if (!order) throw fail(404, 'No order matches that number and mobile. Please check both.');
    await rememberOrder(ctx, order);
    return { order: customerOrder(order) };
  },
  'POST /inquiries': async ({ req, body }) => {
    await limit(`inquiry:${req.ip}`, 8, 60);
    await sql('insert into inquiries(name, phone, wood, category, message) values ($1,$2,$3,$4,$5)',
      [text(body.name, 'Name', { max: 120, required: true }), phone(body.phone), text(body.wood, 'Wood', { max: 40 }), text(body.category, 'Interest', { max: 60 }), text(body.message, 'Message', { max: 3000 })]);
    return {};
  },

  /* Admin */
  'GET /admin/state': async ({ user }) => ({
    connected: hasDatabase(), needsSetup: hasDatabase() ? !(await hasAdmin()) : false, hasKey: Boolean(setupKey()), user: user?.role === 'admin' ? publicUser(user) : null
  }),
  'POST /admin/setup': async ({ req, res, body }) => {
    await limit(`setup:${req.ip}`, 8, 60);
    if (!setupKey()) throw fail(403, 'Add ADMIN_SETUP_KEY to the site settings in Vercel first.');
    if (!sameSecret(body.key ?? '', setupKey())) throw fail(403, 'The setup key is not right.');
    const { phone: number, email: address } = adminLogin(body.login);
    const values = [text(body.name, 'Name', { max: 120, required: true }), number, address, await hashPassword(password(body.password))];
    const user = await transaction(async (query) => {
      await query('select pg_advisory_xact_lock(7252602)');
      if ((await query("select 1 from users where role = 'admin' limit 1")).length) throw fail(409, 'An admin already exists. Please sign in.');
      return (await query("insert into users(role, name, phone, email, password_hash) values ('admin',$1,$2,$3,$4) returning *", values))[0];
    }).catch((e) => { throw taken(e, 'This mobile number already has a customer account. Use another number for the admin.'); });
    await startSession(req, res, user);
    return { user: publicUser(user) };
  },
  'POST /admin/login': (ctx) => login(ctx, 'admin'),
  'GET /admin/summary': { auth: 'admin', run: async () => {
    const [totals] = await sql(`select count(*) filter (where not seen)::int as "newOrders", count(*) filter (where status not in ('delivered','cancelled'))::int as open,
      count(*) filter (where created_at > now() - interval '30 days' and status <> 'cancelled')::int as "monthOrders",
      coalesce(sum(total) filter (where created_at > now() - interval '30 days' and status <> 'cancelled'), 0)::float8 as "monthTotal" from orders`);
    const [[{ messages }], [{ customers }], [{ products }], recent, best, settings, days, statuses] = await Promise.all([
      sql('select count(*)::int as messages from inquiries where not done'), sql("select count(*)::int as customers from users where role = 'customer'"),
      sql('select count(*)::int as products from products where active'), sql(`select ${ORDER_COLUMNS}, ${PHOTOS} from orders o order by o.id desc limit 6`),
      sql(`select i.name, max(i.image) as image, sum(i.qty)::int as qty from order_items i join orders o on o.id = i.order_id where o.status <> 'cancelled' group by i.name order by 3 desc, 1 limit 5`), getSettings(),
      sql(`with today as (select (now() at time zone 'Asia/Dhaka')::date as d)
        select to_char(day, 'YYYY-MM-DD') as day, count(o.id)::int as orders, coalesce(sum(o.total), 0)::float8 as total
        from today, generate_series(today.d - 29, today.d, interval '1 day') as day
        left join orders o on (o.created_at at time zone 'Asia/Dhaka')::date = day::date and o.status <> 'cancelled' group by day order by day`),
      sql('select status, count(*)::int as n from orders group by status')
    ]);
    return { ...totals, messages, customers, products, recent, best, days, statuses: Object.fromEntries(statuses.map((r) => [r.status, r.n])), todo: { phone: !settings.contact.phone, delivery: settings.delivery.dhaka === null || settings.delivery.outside === null } };
  } },
  'GET /admin/orders': { auth: 'admin', run: async ({ query }) => {
    const page = Math.max(1, Number(query.get('page')) || 1);
    const status = ORDER_STATUSES.includes(query.get('status')) ? query.get('status') : '';
    const q = (query.get('q') || '').trim().slice(0, 80).replace(/[\\%_]/g, '\\$&');
    const where = "($1 = '' or o.status = $1) and ($2 = '' or o.number ilike '%'||$2||'%' or o.name ilike '%'||$2||'%' or o.phone ilike '%'||$2||'%')";
    const [orders, [{ n }], statuses] = await Promise.all([
      sql(`select ${ORDER_COLUMNS}, ${PHOTOS} from orders o where ${where} order by o.id desc limit 30 offset $3`, [status, q, (page - 1) * 30]),
      sql(`select count(*)::int as n from orders o where ${where}`, [status, q]),
      sql('select status, count(*)::int as n from orders group by status')
    ]);
    return { orders, total: n, pages: Math.ceil(n / 30) || 1, statuses: Object.fromEntries(statuses.map((r) => [r.status, r.n])) };
  } },
  'GET /admin/orders/:id': { auth: 'admin', run: async ({ params }) => {
    const [order] = await sql(`select ${ORDER_COLUMNS}, ${ITEMS} from orders o where o.id = $1`, [id(params.id)]);
    if (!order) throw fail(404, 'This order no longer exists.');
    if (!order.seen) await sql('update orders set seen = true where id = $1', [order.id]);
    return { order };
  } },
  'PUT /admin/orders/:id': { auth: 'admin', run: async ({ params, body }) => {
    const orderId = id(params.id);
    if (!ORDER_STATUSES.includes(body.status)) throw fail(400, 'Choose a status.');
    const items = list(body.items, 60).map((i) => ({ id: id(i.id), qty: Number(i.qty), price: money(i.price, 'Price') }));
    if (!items.length || items.some((i) => !Number.isInteger(i.qty) || i.qty < 0 || i.qty > 999) || items.every((i) => i.qty === 0)) throw fail(400, 'Keep at least one item in the order. To drop the whole order, set its status to Cancelled.');
    const delivery = optionalMoney(body.delivery, 'Delivery charge');
    const discount = money(body.discount || 0, 'Discount');
    const values = [text(body.name, 'Name', { max: 120, required: true }), phone(body.phone), email(body.email), text(body.address, 'Address', { max: 500, required: true }), zone(body.zone), text(body.adminNote, 'Private note', { max: 2000 })];
    await transaction(async (query) => {
      if (!(await query('select id from orders where id = $1 for update', [orderId])).length) throw fail(404, 'This order no longer exists.');
      for (const i of items) {
        if (i.qty === 0) await query('delete from order_items where id = $1 and order_id = $2', [i.id, orderId]);
        else await query('update order_items set qty = $3, price = $4 where id = $1 and order_id = $2', [i.id, orderId, i.qty, i.price]);
      }
      const [{ subtotal }] = await query('select coalesce(sum(price * qty), 0)::float8 as subtotal from order_items where order_id = $1', [orderId]);
      const total = subtotal + (delivery || 0) - discount;
      if (total < 0) throw fail(400, 'The discount is larger than the order.');
      await query(`update orders set name=$2, phone=$3, email=$4, address=$5, zone=$6, admin_note=$7, status=$8, paid=$9, delivery=$10, discount=$11, subtotal=$12, total=$13, updated_at=now() where id=$1`,
        [orderId, ...values, body.status, Boolean(body.paid), delivery, discount, subtotal, total]);
    });
    return { order: (await sql(`select ${ORDER_COLUMNS}, ${ITEMS} from orders o where o.id = $1`, [orderId]))[0] };
  } },
  'DELETE /admin/orders/:id': { auth: 'admin', run: async ({ params }) => { await sql('delete from orders where id = $1', [id(params.id)]); return {}; } },

  'GET /admin/products': { auth: 'admin', run: async () => ({ products: await sql(`select ${PRODUCT_COLUMNS} from products order by sort, id`) }) },
  'POST /admin/products': { auth: 'admin', run: async ({ body }) => {
    const [{ next }] = await sql('select coalesce(max(id), 0) + 1 as next from products');
    const values = await productValues({ ...body, sku: body.sku || `SKN-${String(next).padStart(3, '0')}` });
    const base = slugify(values[1]) || 'product';
    const used = new Set((await sql('select slug from products')).map((r) => r.slug));
    let slug = base;
    for (let n = 2; used.has(slug); n += 1) slug = `${base}-${n}`;
    const [product] = await sql(`insert into products(${PRODUCT_FIELDS}, slug, sort) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,(select coalesce(max(sort),0)+1 from products)) returning ${PRODUCT_COLUMNS}`, [...values, slug])
      .catch((e) => { throw taken(e, 'Another product already uses this model code.'); });
    return { product };
  } },
  'PUT /admin/products/order': { auth: 'admin', run: async ({ body }) => {
    const ids = list(body.ids, 5000).map(id);
    await sql('update products p set sort = o.n from unnest($1::int[]) with ordinality as o(id, n) where p.id = o.id', [ids]);
    return {};
  } },
  'PUT /admin/products/:id': { auth: 'admin', run: async ({ params, body }) => {
    const values = await productValues(body);
    const [product] = await sql(`update products set (${PRODUCT_FIELDS}) = ($2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15), updated_at = now() where id = $1 returning ${PRODUCT_COLUMNS}`, [id(params.id), ...values])
      .catch((e) => { throw taken(e, 'Another product already uses this model code.'); });
    if (!product) throw fail(404, 'This product no longer exists.');
    return { product };
  } },
  'DELETE /admin/products/:id': { auth: 'admin', run: async ({ params }) => { await sql('delete from products where id = $1', [id(params.id)]); return {}; } },

  'GET /admin/categories': { auth: 'admin', run: async () => ({ categories: await sql('select c.*, (select count(*)::int from products p where p.category = c.id) as count from categories c order by sort, id') }) },
  'POST /admin/categories': { auth: 'admin', run: async ({ body }) => {
    const values = categoryValues(body);
    const slug = slugify(values[0]);
    if (!slug) throw fail(400, 'Use some English letters in the name; they become the page address.');
    await sql('insert into categories(id, label, heading, title, intro, summary, highlights, image, sort) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,(select coalesce(max(sort),0)+1 from categories))', [slug, ...values])
      .catch((e) => { throw taken(e, 'A category with this name already exists.'); });
    return {};
  } },
  'PUT /admin/categories/order': { auth: 'admin', run: async ({ body }) => {
    await sql('update categories c set sort = o.n from unnest($1::text[]) with ordinality as o(id, n) where c.id = o.id', [list(body.ids, 200).map(String)]);
    return {};
  } },
  'PUT /admin/categories/:id': { auth: 'admin', run: async ({ params, body }) => {
    await sql('update categories set (label, heading, title, intro, summary, highlights, image) = ($2,$3,$4,$5,$6,$7::jsonb,$8) where id = $1', [params.id, ...categoryValues(body)]);
    return {};
  } },
  'DELETE /admin/categories/:id': { auth: 'admin', run: async ({ params }) => {
    if ((await sql('select 1 from products where category = $1 limit 1', [params.id])).length) throw fail(409, 'Move or delete the products in this category first.');
    await sql('delete from categories where id = $1', [params.id]);
    return {};
  } },

  'POST /admin/media': { auth: 'admin', run: async ({ body }) => {
    const read = (data) => {
      const match = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(typeof data === 'string' ? data : '');
      if (!match) throw fail(400, 'Use a JPG, PNG or WebP photo.');
      const bytes = Buffer.from(match[2], 'base64');
      const head = bytes.subarray(0, 12).toString('latin1');
      const real = head.startsWith('\x89PNG') ? 'image/png' : head.startsWith('\xff\xd8') ? 'image/jpeg' : head.startsWith('RIFF') && head.endsWith('WEBP') ? 'image/webp' : '';
      if (real !== match[1]) throw fail(400, 'This file is not a photo we can read.');
      return [real, bytes];
    };
    const [mime, bytes] = read(body.full);
    const [smallMime, small] = read(body.small);
    const key = randomBytes(9).toString('hex');
    await sql('insert into media(id, name, mime, bytes, small_mime, small) values ($1,$2,$3,$4,$5,$6)', [key, text(body.name, 'File name', { max: 200 }), mime, bytes, smallMime, small]);
    return { url: `/media/${key}.webp` };
  } },
  'GET /admin/content': { auth: 'admin', run: async () => ({ pages: contentFields(Object.fromEntries((await sql('select key, value from content')).map((r) => [r.key, r.value]))) }) },
  'PUT /admin/content': { auth: 'admin', run: async ({ body }) => {
    const known = contentTypes();
    const changes = Object.entries(body.changes || {}).slice(0, 500);
    if (changes.some(([key]) => !known.has(key))) throw fail(400, 'This page has changed. Please reload and try again.');
    await transaction(async (query) => {
      for (const [key, value] of changes) {
        // null puts the original back.
        if (value === null) await query('delete from content where key = $1', [key]);
        else await query('insert into content(key, value) values ($1,$2) on conflict (key) do update set value = excluded.value', [key, known.get(key) === 'image' ? image(value) : text(value, 'Text', { max: 3000 })]);
      }
    });
    return {};
  } },
  'GET /admin/settings': { auth: 'admin', run: async () => ({ settings: await getSettings() }) },
  'PUT /admin/settings': { auth: 'admin', run: async ({ body }) => {
    const changes = Object.entries(body.settings || {}).map(([key, value]) => {
      if (!Object.hasOwn(CLEAN_SETTINGS, key)) throw fail(400, 'Unknown setting.');
      return [key, JSON.stringify(CLEAN_SETTINGS[key](value || {}))];
    });
    await transaction(async (query) => {
      for (const change of changes) await query('insert into settings(key, value) values ($1,$2::jsonb) on conflict (key) do update set value = excluded.value', change);
    });
    return { settings: await getSettings() };
  } },

  'GET /admin/customers': { auth: 'admin', run: async ({ query }) => {
    const q = (query.get('q') || '').trim().slice(0, 80).replace(/[\\%_]/g, '\\$&');
    return { customers: await sql(`select u.id, u.name, u.phone, u.email, u.address, u.role, u.created_at as "createdAt", count(o.id)::int as orders, coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0)::float8 as spent
      from users u left join orders o on o.user_id = u.id where ($1 = '' or u.name ilike '%'||$1||'%' or u.phone ilike '%'||$1||'%' or u.email ilike '%'||$1||'%') group by u.id order by u.role, u.id desc limit 300`, [q]) };
  } },
  'POST /admin/admins': { auth: 'admin', run: async ({ body }) => {
    const { phone: number, email: address } = adminLogin(body.login);
    await sql("insert into users(role, name, phone, email, password_hash) values ('admin',$1,$2,$3,$4)", [text(body.name, 'Name', { max: 120, required: true }), number, address, await hashPassword(password(body.password))])
      .catch((e) => { throw taken(e, 'This email or mobile number already has an account.'); });
    return {};
  } },
  'PUT /admin/customers/:id/password': { auth: 'admin', run: async ({ params, body, user }) => {
    const target = id(params.id);
    if (target === user.id) throw fail(400, 'Change your own password under Settings.');
    await sql('update users set password_hash = $2 where id = $1', [target, await hashPassword(password(body.password))]);
    await endAllSessions(target);
    return {};
  } },
  'DELETE /admin/customers/:id': { auth: 'admin', run: async ({ params, user }) => {
    if (id(params.id) === user.id) throw fail(400, 'You can’t delete the account you are using.');
    await sql('delete from users where id = $1', [id(params.id)]);
    return {};
  } },
  'GET /admin/inquiries': { auth: 'admin', run: async () => ({ inquiries: await sql('select id, name, phone, wood, category, message, done, created_at as "createdAt" from inquiries order by done, id desc limit 300') }) },
  'PUT /admin/inquiries/:id': { auth: 'admin', run: async ({ params, body }) => { await sql('update inquiries set done = $2 where id = $1', [id(params.id), Boolean(body.done)]); return {}; } },
  'DELETE /admin/inquiries/:id': { auth: 'admin', run: async ({ params }) => { await sql('delete from inquiries where id = $1', [id(params.id)]); return {}; } }
};

const TABLE = Object.entries(ROUTES).map(([route, handler]) => {
  const [method, path] = route.split(' ');
  const { auth = null, run = handler } = typeof handler === 'function' ? {} : handler;
  return { method, parts: path.split('/').slice(1), auth, run };
});

export async function handleApi(req, res, pathname, query) {
  const parts = pathname.split('/').slice(2).map(decodeURIComponent);
  const matches = TABLE.filter((r) => r.parts.length === parts.length && r.parts.every((p, i) => p.startsWith(':') || p === parts[i]));
  const route = matches.find((r) => r.method === req.method);
  if (!route) throw fail(matches.length ? 405 : 404, 'Not found.');

  // Only pages on this site may change anything.
  if (req.method !== 'GET') {
    const origin = req.headers.origin;
    if (!origin || URL.parse(origin)?.host !== req.host) throw fail(403, 'This request came from another site.');
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw fail(415, 'Send JSON.');
  }
  const user = hasDatabase() ? await currentUser(req) : null;
  // Admin routes must stay closed whatever their own code does.
  const needed = parts[0] === 'admin' && !['state', 'setup', 'login'].includes(parts[1]) ? 'admin' : route.auth;
  if (needed && !user) throw fail(401, 'Please sign in.');
  if (needed === 'admin' && user.role !== 'admin') throw fail(403, 'Only an admin can do this.');
  const body = req.method === 'GET' ? {} : await req.json();
  const params = Object.fromEntries(route.parts.flatMap((p, i) => (p.startsWith(':') ? [[p.slice(1), parts[i]]] : [])));
  return route.run({ req, res, body, query, params, user });
}
