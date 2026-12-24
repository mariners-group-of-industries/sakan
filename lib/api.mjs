/** Every /api route. Handlers receive { req, res, body, query, params, user, log } and return JSON. */
import { randomBytes, randomUUID, randomInt } from 'node:crypto';
import { hasDatabase, sql, transaction } from './db.mjs';
import { checkPassword, clearLimit, currentUser, deviceOf, endAllSessions, endSession, fail, hashPassword, keepDevice, limit, sameSecret, startSession, wastePassword } from './auth.mjs';
import { MODULES, can, cleanPermissions, isTeam, settingModule } from './access.mjs';
import { PAGES, contentFields, contentTypes } from './content.mjs';
import { DEFAULT_SETTINGS, ORDER_STATUSES } from './settings.mjs';
import { dashboard } from './stats.mjs';
import { PRODUCT_COLUMNS, getSettings } from './store.mjs';
import { invoicePdf } from './invoice.mjs';
import { canMail, mailInvoice, mailShop } from './mail.mjs';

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
const percent = (value, label) => {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isInteger(n) || n < 0 || n > 100) throw fail(400, `${label} must be a whole number from 0 to 100.`);
  return n;
};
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
  o.advance::float8 as advance, o.advance_paid as "advancePaid", o.custom, o.carry, o.floor, o.setup, o.service_fee::float8 as "serviceFee", o.invoiced_at as "invoicedAt",
  o.admin_note as "adminNote", o.seen, o.created_at as "createdAt"`;
const ITEMS = `(select coalesce(json_agg(json_build_object('id', i.id, 'productId', i.product_id, 'sku', i.sku, 'name', i.name, 'detail', i.detail, 'wood', i.wood,
  'price', i.price::float8, 'qty', i.qty, 'image', i.image) order by i.id), '[]') from order_items i where i.order_id = o.id) as items`;
const PHOTOS = `(select coalesce(json_agg(i.image order by i.id), '[]') from order_items i where i.order_id = o.id) as photos`;
/** What the customer may see: no internal notes. */
const customerOrder = ({ id: _id, userId, adminNote, seen, invoicedAt, ...order }) => order;
const orderById = async (orderId) => (await sql(`select ${ORDER_COLUMNS}, ${ITEMS} from orders o where o.id = $1`, [orderId]))[0];
/** What the customer wants done past the entrance of the building. The charge is agreed by phone. */
const extras = (body) => {
  const carry = Boolean(body.carry);
  return [carry, carry ? text(body.floor, 'Floor', { max: 80, required: true }) : '', Boolean(body.setup)];
};
const advanceOf = (items) => Math.round(items.reduce((sum, i) => sum + (i.price * i.qty * i.advance) / 100, 0));
async function emailInvoice(order) {
  const { contact } = await getSettings();
  await mailInvoice(order, contact);
  await sql('update orders set invoiced_at = now() where id = $1', [order.id]);
}
/** Sends the emails for a new order after the answer has gone out, so a slow mail server never holds up an order. */
async function announce(order) {
  if (!canMail()) return;
  const { contact } = await getSettings();
  const work = Promise.allSettled([order.email && emailInvoice(order), mailShop(order, contact)])
    .then((all) => { for (const { reason } of all) if (reason) console.error(`Email for ${order.number}`, reason); });
  const { waitUntil } = await import('@vercel/functions');
  waitUntil(work);
}
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const orderNumber = () => 'SK-' + Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

async function placeOrder({ req, body, user }) {
  const clientKey = text(body.clientKey, 'Order', { max: 60, required: true });
  const contact = {
    name: text(body.name, 'Name', { max: 120, required: true }), phone: phone(body.phone), email: email(body.email),
    address: text(body.address, 'Delivery address', { max: 500, required: true }), zone: zone(body.zone), note: text(body.note, 'Note', { max: 1000 })
  };
  const services = extras(body);
  const wanted = list(body.items, 60).map((i) => ({ id: id(i.id), wood: i.wood === 'teak' ? 'teak' : 'mahogany', qty: Number(i.qty) }));
  if (!wanted.length) throw fail(400, 'Your cart is empty.');
  if (wanted.some((i) => !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 50)) throw fail(400, 'Choose a quantity from 1 to 50 for each item.');

  const settings = await getSettings();
  const payment = ['cod', 'bkash', 'nagad'].includes(body.payment) && settings.payment[body.payment] ? body.payment : null;
  if (!payment) throw fail(400, 'Choose a payment method.');
  const paymentRef = text(body.paymentRef, 'Transaction ID', { max: 60, required: payment !== 'cod' });
  const sent = async () => (await sql(`select ${ORDER_COLUMNS}, ${ITEMS} from orders o where o.client_key = $1`, [clientKey]))[0];
  const again = await sent();
  if (again) return { order: again };
  await limit(`order:${req.ip}`, 12, 60);

  try {
    await transaction(async (query) => {
      // Prices always come from the database, never from the browser.
      const products = await query('select id, sku, name, image, mahogany::float8 as mahogany, teak::float8 as teak, in_stock, advance from products where active and id = any($1::int[])', [wanted.map((i) => i.id)]);
      const items = wanted.map((i) => {
        const p = products.find((x) => x.id === i.id);
        if (!p) throw fail(409, 'An item in your cart is no longer sold. Please remove it and try again.');
        if (!p.in_stock) throw fail(409, `${p.name} is out of stock right now. Please remove it and try again.`);
        return { ...i, sku: p.sku, name: p.name, image: p.image, price: p[i.wood], advance: p.advance ?? settings.advance.standard };
      });
      const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
      // The customer agreed to the total on screen; if a price changed since, show the new one first.
      if (Math.abs(subtotal - Number(body.expectedSubtotal)) > 0.01) throw fail(409, 'A price has changed since you opened this page. Please reload, check the new total and order again.');
      const delivery = settings.delivery[contact.zone];
      const [order] = await query(
        `insert into orders(number, client_key, user_id, name, phone, email, address, zone, note, payment, payment_ref, subtotal, delivery, total, advance, carry, floor, setup)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) returning id`,
        [orderNumber(), clientKey, user?.role === 'customer' ? user.id : null, contact.name, contact.phone, contact.email, contact.address, contact.zone, contact.note, payment, paymentRef, subtotal, delivery, subtotal + (delivery || 0), advanceOf(items), ...services]
      );
      for (const i of items) {
        await query('insert into order_items(order_id, product_id, sku, name, wood, price, qty, image) values ($1,$2,$3,$4,$5,$6,$7,$8)', [order.id, i.id, i.sku, i.name, i.wood, i.price, i.qty, i.image]);
      }
    });
  } catch (error) {
    // A double click can send the same order twice; answer with the one that was saved.
    if (error.code === '23505') {
      const saved = await sent();
      if (saved) return { order: saved };
    }
    throw error;
  }
  if (user?.role === 'customer') await sql("update users set address = $2, zone = $3 where id = $1 and address = ''", [user.id, contact.address, contact.zone]);
  return { order: await sent(), fresh: true };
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
const PRODUCT_FIELDS = 'sku, name, spec_tag, category, mahogany, teak, dimensions, description, image, gallery, featured, bestseller, active, in_stock, advance';
async function productValues(body) {
  const category = text(body.category, 'Category', { required: true });
  if (!(await sql('select 1 from categories where id = $1', [category])).length) throw fail(400, 'Choose a category.');
  return [
    plain(body.sku, 'Model code', { max: 40, required: true }), plain(body.name, 'Name', { max: 140, required: true }), plain(body.specTag, 'Short detail', { max: 80 }),
    category, money(body.mahogany, 'Mahogany price'), money(body.teak, 'Segun price'), plain(body.dimensions, 'Size', { max: 120 }),
    plain(body.description, 'Description', { max: 2000 }), image(body.image) || (() => { throw fail(400, 'Add a main photo.'); })(),
    JSON.stringify(list(body.gallery, 12).map((g) => image(g)).filter(Boolean)), Boolean(body.featured), Boolean(body.bestseller), body.active !== false, body.inStock !== false,
    body.advance === '' || body.advance === null || body.advance === undefined ? null : percent(body.advance, 'Advance')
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
  advance: (v) => ({ standard: percent(v.standard, 'Advance'), custom: percent(v.custom, 'Advance for custom orders') }),
  tutorial: (v) => {
    const link = text(v.video, 'Video link', { max: 300 });
    const found = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/.exec(link);
    if (link && !found) throw fail(400, 'Paste a YouTube link, such as https://youtu.be/…');
    return { video: found ? `https://www.youtube.com/watch?v=${found[1]}` : '', hide: v.hide === true };
  },
  payment: (v) => {
    const out = { cod: Boolean(v.cod), bkash: v.bkash ? phone(v.bkash) : '', nagad: v.nagad ? phone(v.nagad) : '' };
    if (!out.cod && !out.bkash && !out.nagad) throw fail(400, 'Keep at least one way to pay the advance.');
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
const publicUser = (u) => u && { id: u.id, role: u.role, name: u.name, phone: u.phone, email: u.email, address: u.address, zone: u.zone, ...(isTeam(u) && { title: u.title, permissions: u.permissions }) };

async function login({ req, res, body }, role) {
  // Customer emails are neither unique nor checked, so only the team can use theirs to sign in.
  const name = String(body.login ?? body.phone ?? '');
  const byEmail = name.includes('@');
  const number = byEmail ? email(name) : phone(name);
  const key = `login:${number}:${req.ip}`;
  await limit(`login:${req.ip}`, 40, 15);
  await limit(key, 8, 15);
  await limit(`login:${number}`, 100, 60);
  const given = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  const [user] = await sql(byEmail ? "select * from users where email = $1 and role <> 'customer'" : 'select * from users where phone = $1', [number]);
  const right = user ? await checkPassword(given, user.password_hash) : await wastePassword(given);
  if (!user || !right || (role && !isTeam(user))) throw fail(401, role === 'admin' ? 'The email, mobile number or password is not right.' : `The ${byEmail ? 'email' : 'mobile number'} or password is not right.${byEmail ? ' Customers sign in with their mobile number.' : ''}`);
  if (!user.active) throw fail(403, 'This account is paused. Please ask the owner of the shop.');
  await clearLimit(key);
  await sql('update users set signed_in_at = now() where id = $1', [user.id]);
  await startSession(req, res, user);
  return { user: publicUser(user) };
}

/* ---------- Team ---------- */
const NOT_ALLOWED = 'You don’t have access to this. Ask the owner of the shop.';
const LOGIN_TAKEN = 'This email or mobile number already has an account.';
const STATUS_NAMES = { new: 'New', confirmed: 'Confirmed', making: 'Being made', shipped: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled' };
const taka = (n) => `৳${Number(n).toLocaleString('en-IN')}`;
const teamDetails = (body) => {
  const values = [text(body.name, 'Name', { max: 120, required: true }), text(body.title, 'Job', { max: 80 }), body.phone ? phone(body.phone) : null, email(body.email)];
  if (!values[2] && !values[3]) throw fail(400, 'Add an email or a mobile number to sign in with.');
  return values;
};
const teamAccess = (body) => {
  if (body.full === true) return ['admin', '{}'];
  const permissions = cleanPermissions(body.permissions);
  if (!Object.keys(permissions).length) throw fail(400, 'Choose at least one thing this person can open.');
  return ['staff', JSON.stringify(permissions)];
};
/** Prices, quantities and payments sent from the order page. */
function orderSums(body) {
  const items = list(body.items, 60).map((i) => ({ id: id(i.id), qty: Number(i.qty), price: money(i.price, 'Price') }));
  if (!items.length || items.some((i) => !Number.isInteger(i.qty) || i.qty < 0 || i.qty > 999) || items.every((i) => i.qty === 0)) throw fail(400, 'Keep at least one item in the order. To drop the whole order, set its status to Cancelled.');
  return { items, delivery: optionalMoney(body.delivery, 'Delivery charge'), discount: money(body.discount || 0, 'Discount'), fee: optionalMoney(body.serviceFee, 'Carrying and set-up'), advance: money(body.advance || 0, 'Advance') };
}
async function record(user, entries) {
  await sql("delete from activity where at < now() - interval '1 year'");
  for (const [action, target = ''] of entries) await sql('insert into activity(user_id, name, action, target) values ($1,$2,$3,$4)', [user.id, user.name, action, String(target).slice(0, 300)]);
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
    if (isTeam(user) && !user.phone && !email(body.email)) throw fail(400, 'You sign in with your email, so it can’t be empty.');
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
    const { order, fresh } = await placeOrder(ctx);
    if (!order.userId) await rememberOrder(ctx, order);
    if (fresh) await announce(order).catch((error) => console.error(`Email for ${order.number}`, error));
    return { order: customerOrder(order), emailing: Boolean(order.email) && canMail() };
  },
  // Only for its owner, a device that knows the order, or someone who works with orders.
  'GET /orders/:number/invoice': async ({ req, params, user }) => {
    await limit(`invoice:${req.ip}`, 60, 15);
    const [order] = await sql(`select ${ORDER_COLUMNS}, ${ITEMS} from orders o where o.number = $1 and ($2 or o.user_id = $3
      or exists (select 1 from device_orders d where d.order_id = o.id and d.device = $4))`, [params.number.toUpperCase(), can(user, 'orders.view'), user?.id ?? null, deviceOf(req)]);
    if (!order) throw fail(404, 'This invoice can’t be opened here. Find the order on the account page first.');
    return { pdf: await invoicePdf(order, (await getSettings()).contact), name: `SAKAN-${order.number}.pdf` };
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
    connected: hasDatabase(), needsSetup: hasDatabase() ? !(await hasAdmin()) : false, hasKey: Boolean(setupKey()), user: isTeam(user) ? publicUser(user) : null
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
      return (await query("insert into users(role, name, phone, email, password_hash, signed_in_at) values ('admin',$1,$2,$3,$4,now()) returning *", values))[0];
    }).catch((e) => { throw taken(e, 'This mobile number already has a customer account. Use another number for the admin.'); });
    await startSession(req, res, user);
    return { user: publicUser(user) };
  },
  'POST /admin/login': (ctx) => login(ctx, 'admin'),
  // The numbers in the menu. The panel asks for them again and again, so this stays small.
  'GET /admin/summary': { auth: 'team', run: async ({ user }) => {
    const [[orders], [messages]] = await Promise.all([
      can(user, 'orders.view') ? sql('select count(*)::int as n from orders where not seen') : [{ n: 0 }],
      can(user, 'messages.view') ? sql('select count(*)::int as n from inquiries where not done') : [{ n: 0 }]
    ]);
    return { newOrders: orders.n, messages: messages.n, user: publicUser(user) };
  } },
  'GET /admin/stats': { auth: 'dashboard.view', run: async ({ query, user }) => {
    const [stats, settings, messages, latest] = await Promise.all([dashboard(query.get('range')), getSettings(),
      can(user, 'messages.view') ? sql('select count(*)::int as n from inquiries where not done') : null,
      can(user, 'orders.view') ? sql(`select ${ORDER_COLUMNS}, ${PHOTOS} from orders o order by o.id desc limit 6`) : null]);
    const todo = can(user, 'settings.edit') ? { phone: !settings.contact.phone, whatsapp: !settings.contact.whatsapp, wallet: !settings.payment.bkash && !settings.payment.nagad, mail: !canMail() } : {};
    return { ...stats, messages: messages && messages[0].n, latest, todo };
  } },
  'GET /admin/orders': { auth: 'orders.view', run: async ({ query }) => {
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
  'GET /admin/orders/:id': { auth: 'orders.view', run: async ({ params, user }) => {
    const order = await orderById(id(params.id));
    if (!order) throw fail(404, 'This order no longer exists.');
    // Someone who can only look doesn't take the order off the others' list.
    if (!order.seen && can(user, 'orders.edit')) await sql('update orders set seen = true where id = $1', [order.id]);
    return { order, canMail: canMail() };
  } },
  // Orders agreed on WhatsApp or by phone, with the shop's own prices.
  'POST /admin/orders': { auth: 'orders.create', run: async ({ body, user, log }) => {
    const items = list(body.items, 20).map((i) => ({
      name: text(i.name, 'Item name', { max: 140, required: true }), detail: text(i.detail, 'Size and details', { max: 300 }), wood: i.wood === 'teak' ? 'teak' : 'mahogany',
      price: money(i.price, 'Price'), qty: Number(i.qty), product: i.productId ? id(i.productId) : null
    }));
    if (!items.length || items.some((i) => !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 999)) throw fail(400, 'Add at least one item, with a quantity of 1 or more.');
    const { delivery } = await getSettings();
    const area = zone(body.zone);
    const fee = optionalMoney(body.serviceFee, 'Carrying and set-up');
    const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const share = percent(body.advance, 'Advance');
    const values = [orderNumber(), text(body.name, 'Name', { max: 120, required: true }), phone(body.phone), email(body.email), text(body.address, 'Address', { max: 500, required: true }), area,
      subtotal, delivery[area], subtotal + (delivery[area] || 0) + (fee || 0), advanceOf(items.map((i) => ({ ...i, advance: share }))), Boolean(body.advancePaid) && can(user, 'orders.money'), fee, ...extras(body)];
    const created = await transaction(async (query) => {
      const [order] = await query(`insert into orders(number, name, phone, email, address, zone, subtotal, delivery, total, advance, advance_paid, service_fee, carry, floor, setup, custom, seen, status)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,true,true,'confirmed') returning id`, values);
      for (const i of items) {
        const [product] = i.product ? await query('select sku, image from products where id = $1', [i.product]) : [];
        await query('insert into order_items(order_id, product_id, sku, name, detail, wood, price, qty, image) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [order.id, product ? i.product : null, product?.sku || 'Custom', i.name, i.detail, i.wood, i.price, i.qty, product?.image || '/assets/images/scenes/craft-atelier.webp']);
      }
      return order.id;
    });
    const order = await orderById(created);
    log('Made a custom order', `${order.number}, ${taka(order.total)}`);
    return { order };
  } },
  'POST /admin/orders/:id/email': { auth: 'orders.edit', run: async ({ params, log }) => {
    const order = await orderById(id(params.id));
    if (!order) throw fail(404, 'This order no longer exists.');
    if (!order.email) throw fail(400, 'This order has no email address.');
    if (!canMail()) throw fail(409, 'Email is not set up yet. Add MAIL_USER and MAIL_PASSWORD in Vercel.');
    try {
      await emailInvoice(order);
    } catch (error) {
      console.error(`Email for ${order.number}`, error);
      throw fail(502, 'The email could not be sent. Check the address, then MAIL_USER and MAIL_PASSWORD in Vercel.');
    }
    log('Emailed an invoice', `${order.number} to ${order.email}`);
    return {};
  } },
  'PUT /admin/orders/:id': { auth: 'orders.edit', run: async ({ params, body, user, log }) => {
    const orderId = id(params.id);
    if (!ORDER_STATUSES.includes(body.status)) throw fail(400, 'Choose a status.');
    const values = [text(body.name, 'Name', { max: 120, required: true }), phone(body.phone), email(body.email), text(body.address, 'Address', { max: 500, required: true }), zone(body.zone), text(body.adminNote, 'Private note', { max: 2000 }), body.status, ...extras(body)];
    const before = await orderById(orderId);
    if (!before) throw fail(404, 'This order no longer exists.');
    // Without that permission, whatever was sent about prices and payments is left alone.
    const sums = can(user, 'orders.money') ? orderSums(body) : null;
    await transaction(async (query) => {
      const found = await query('update orders set name=$2, phone=$3, email=$4, address=$5, zone=$6, admin_note=$7, status=$8, carry=$9, floor=$10, setup=$11, updated_at=now() where id=$1 returning id', [orderId, ...values]);
      if (!found.length) throw fail(404, 'This order no longer exists.');
      if (!sums) return;
      const { items, delivery, discount, fee, advance } = sums;
      for (const i of items) {
        if (i.qty === 0) await query('delete from order_items where id = $1 and order_id = $2', [i.id, orderId]);
        else await query('update order_items set qty = $3, price = $4 where id = $1 and order_id = $2', [i.id, orderId, i.qty, i.price]);
      }
      const [{ subtotal }] = await query('select coalesce(sum(price * qty), 0)::float8 as subtotal from order_items where order_id = $1', [orderId]);
      const total = subtotal + (delivery || 0) + (fee || 0) - discount;
      if (total < 0) throw fail(400, 'The discount is larger than the order.');
      if (advance > total) throw fail(400, 'The advance is larger than the total. Lower the advance too.');
      await query('update orders set delivery=$2, discount=$3, subtotal=$4, total=$5, service_fee=$6, advance=$7, advance_paid=$8, paid=$9 where id=$1',
        [orderId, delivery, discount, subtotal, total, fee, advance, Boolean(body.advancePaid), Boolean(body.paid)]);
    });
    const order = await orderById(orderId);
    log('Changed an order', [order.number, order.status !== before.status && `now ${STATUS_NAMES[order.status]}`, order.total !== before.total && `total ${taka(before.total)} to ${taka(order.total)}`, order.advance !== before.advance && `advance ${taka(before.advance)} to ${taka(order.advance)}`,
      order.advancePaid !== before.advancePaid && (order.advancePaid ? 'advance received' : 'advance not received'), order.paid !== before.paid && (order.paid ? 'paid in full' : 'not paid in full')].filter(Boolean).join(', '));
    return { order };
  } },
  'DELETE /admin/orders/:id': { auth: 'orders.delete', run: async ({ params, log }) => {
    const [gone] = await sql('delete from orders where id = $1 returning number, name, total::float8 as total', [id(params.id)]);
    if (gone) log('Deleted an order', `${gone.number}, ${gone.name}, ${taka(gone.total)}`);
    return {};
  } },

  'GET /admin/products': { auth: ['products.view', 'orders.create', 'rooms.view'], run: async () => ({ products: await sql(`select ${PRODUCT_COLUMNS} from products order by sort, id`) }) },
  'POST /admin/products': { auth: 'products.create', run: async ({ body, log }) => {
    const [{ next }] = await sql('select coalesce(max(id), 0) + 1 as next from products');
    const values = await productValues({ ...body, sku: body.sku || `SKN-${String(next).padStart(3, '0')}` });
    const base = slugify(values[1]) || 'product';
    const used = new Set((await sql('select slug from products')).map((r) => r.slug));
    let slug = base;
    for (let n = 2; used.has(slug); n += 1) slug = `${base}-${n}`;
    const [product] = await sql(`insert into products(${PRODUCT_FIELDS}, slug, sort) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16,(select coalesce(max(sort),0)+1 from products)) returning ${PRODUCT_COLUMNS}`, [...values, slug])
      .catch((e) => { throw taken(e, 'Another product already uses this model code.'); });
    log('Added a product', product.name);
    return { product };
  } },
  'PUT /admin/products/order': { auth: 'products.edit', run: async ({ body, log }) => {
    const ids = list(body.ids, 5000).map(id);
    await sql('update products p set sort = o.n from unnest($1::int[]) with ordinality as o(id, n) where p.id = o.id', [ids]);
    log('Changed the order of products');
    return {};
  } },
  'PUT /admin/products/:id': { auth: 'products.edit', run: async ({ params, body, user, log }) => {
    const [before] = await sql('select mahogany::float8 as mahogany, teak::float8 as teak, advance from products where id = $1', [id(params.id)]);
    if (!before) throw fail(404, 'This product no longer exists.');
    const values = await productValues(can(user, 'products.money') ? body : { ...body, ...before });
    const [product] = await sql(`update products set (${PRODUCT_FIELDS}) = ($2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16), updated_at = now() where id = $1 returning ${PRODUCT_COLUMNS}`, [id(params.id), ...values])
      .catch((e) => { throw taken(e, 'Another product already uses this model code.'); });
    if (!product) throw fail(404, 'This product no longer exists.');
    log('Changed a product', [product.name, ...[['mahogany', 'Mahogany'], ['teak', 'Segun']].map(([key, label]) => Number(product[key]) !== before[key] && `${label} ${taka(before[key])} to ${taka(product[key])}`)].filter(Boolean).join(', '));
    return { product };
  } },
  'DELETE /admin/products/:id': { auth: 'products.delete', run: async ({ params, log }) => {
    const [gone] = await sql('delete from products where id = $1 returning name', [id(params.id)]);
    if (gone) log('Deleted a product', gone.name);
    return {};
  } },

  'GET /admin/categories': { auth: ['categories.view', 'products.view'], run: async () => ({ categories: await sql('select c.*, (select count(*)::int from products p where p.category = c.id) as count from categories c order by sort, id') }) },
  'POST /admin/categories': { auth: 'categories.create', run: async ({ body, log }) => {
    const values = categoryValues(body);
    const slug = slugify(values[0]);
    if (!slug) throw fail(400, 'Use some English letters in the name; they become the page address.');
    await sql('insert into categories(id, label, heading, title, intro, summary, highlights, image, sort) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,(select coalesce(max(sort),0)+1 from categories))', [slug, ...values])
      .catch((e) => { throw taken(e, 'A category with this name already exists.'); });
    log('Added a category', values[0]);
    return {};
  } },
  'PUT /admin/categories/order': { auth: 'categories.edit', run: async ({ body, log }) => {
    await sql('update categories c set sort = o.n from unnest($1::text[]) with ordinality as o(id, n) where c.id = o.id', [list(body.ids, 200).map(String)]);
    log('Changed the order of categories');
    return {};
  } },
  'PUT /admin/categories/:id': { auth: 'categories.edit', run: async ({ params, body, log }) => {
    const values = categoryValues(body);
    await sql('update categories set (label, heading, title, intro, summary, highlights, image) = ($2,$3,$4,$5,$6,$7::jsonb,$8) where id = $1', [params.id, ...values]);
    log('Changed a category', values[0]);
    return {};
  } },
  'DELETE /admin/categories/:id': { auth: 'categories.delete', run: async ({ params, log }) => {
    if ((await sql('select 1 from products where category = $1 limit 1', [params.id])).length) throw fail(409, 'Move or delete the products in this category first.');
    const [gone] = await sql('delete from categories where id = $1 returning label', [params.id]);
    if (gone) log('Deleted a category', gone.label);
    return {};
  } },

  'POST /admin/media': { auth: ['products.create', 'products.edit', 'categories.create', 'categories.edit', 'pages.edit', 'rooms.edit'], run: async ({ body }) => {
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
  'GET /admin/content': { auth: 'pages.view', run: async () => ({ pages: contentFields(Object.fromEntries((await sql('select key, value from content')).map((r) => [r.key, r.value]))) }) },
  'PUT /admin/content': { auth: 'pages.edit', run: async ({ body, log }) => {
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
    log('Changed text or photos', `${[...new Set(changes.map(([key]) => PAGES[key.split('.')[0]]))].join(', ')}, ${changes.length} ${changes.length === 1 ? 'change' : 'changes'}`);
    return {};
  } },
  // Each person gets only the settings of the modules they may open.
  'GET /admin/settings': { auth: ['settings.view', 'rooms.view', 'google.view', 'orders.create'], run: async ({ user }) => ({ settings: Object.fromEntries(Object.entries(await getSettings())
    .filter(([key]) => can(user, `${settingModule(key)}.view`) || (['delivery', 'advance'].includes(key) && can(user, 'orders.create')))) }) },
  'PUT /admin/settings': { auth: ['settings.edit', 'rooms.edit', 'google.edit'], run: async ({ body, user, log }) => {
    const changes = Object.entries(body.settings || {}).map(([key, value]) => {
      if (!Object.hasOwn(CLEAN_SETTINGS, key)) throw fail(400, 'Unknown setting.');
      if (!can(user, `${settingModule(key)}.edit`)) throw fail(403, NOT_ALLOWED);
      return [key, JSON.stringify(CLEAN_SETTINGS[key](value || {}))];
    });
    await transaction(async (query) => {
      for (const change of changes) await query('insert into settings(key, value) values ($1,$2::jsonb) on conflict (key) do update set value = excluded.value', change);
    });
    const changed = new Set(changes.map(([key]) => settingModule(key)));
    if (changed.size) log('Changed', MODULES.filter((m) => changed.has(m.key)).map((m) => m.label).join(', '));
    return {};
  } },

  'GET /admin/customers': { auth: 'customers.view', run: async ({ query }) => {
    const q = (query.get('q') || '').trim().slice(0, 80).replace(/[\\%_]/g, '\\$&');
    return { customers: await sql(`select u.id, u.name, u.phone, u.email, u.address, u.created_at as "createdAt", count(o.id)::int as orders, coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0)::float8 as spent
      from users u left join orders o on o.user_id = u.id where u.role = 'customer' and ($1 = '' or u.name ilike '%'||$1||'%' or u.phone ilike '%'||$1||'%' or u.email ilike '%'||$1||'%') group by u.id order by u.id desc limit 300`, [q]) };
  } },
  'PUT /admin/customers/:id/password': { auth: 'customers.edit', run: async ({ params, body, log }) => {
    const hash = await hashPassword(password(body.password));
    const [person] = await sql("update users set password_hash = $2 where id = $1 and role = 'customer' returning name", [id(params.id), hash]);
    if (!person) throw fail(404, 'This account no longer exists.');
    await endAllSessions(id(params.id));
    log('Set a new password for a customer', person.name);
    return {};
  } },
  'DELETE /admin/customers/:id': { auth: 'customers.delete', run: async ({ params, log }) => {
    const [gone] = await sql("delete from users where id = $1 and role = 'customer' returning name, phone", [id(params.id)]);
    if (gone) log('Deleted a customer account', `${gone.name}, ${gone.phone}`);
    return {};
  } },

  /* The team. Only full admins get here, so nobody can give themselves more than they have. */
  'GET /admin/team': { auth: 'owner', run: async () => ({ modules: MODULES, team: await sql(`select id, role, name, title, phone, email, permissions, active, signed_in_at as "signedInAt", created_at as "createdAt" from users where role <> 'customer' order by role, active desc, id`) }) },
  'POST /admin/team': { auth: 'owner', run: async ({ body, log }) => {
    const access = teamAccess(body);
    const values = [...teamDetails(body), ...access, await hashPassword(password(body.password))];
    const [person] = await sql('insert into users(name, title, phone, email, role, permissions, password_hash) values ($1,$2,$3,$4,$5,$6::jsonb,$7) returning id, name', values)
      .catch((e) => { throw taken(e, LOGIN_TAKEN); });
    log('Added to the team', person.name);
    return { id: person.id };
  } },
  'PUT /admin/team/:id': { auth: 'owner', run: async ({ params, body, user, log }) => {
    const target = id(params.id);
    // Your own access can't be changed, so the shop always keeps one full admin.
    const access = target === user.id ? ['admin', '{}'] : teamAccess(body);
    const [person] = await sql("update users set name=$2, title=$3, phone=$4, email=$5, role=$6, permissions=$7::jsonb where id=$1 and role <> 'customer' returning name", [target, ...teamDetails(body), ...access])
      .catch((e) => { throw taken(e, LOGIN_TAKEN); });
    if (!person) throw fail(404, 'This person is no longer on the team.');
    log('Changed the details or access of', person.name);
    return {};
  } },
  'PUT /admin/team/:id/password': { auth: 'owner', run: async ({ params, body, user, log }) => {
    if (id(params.id) === user.id) throw fail(400, 'Change your own password under My account.');
    const hash = await hashPassword(password(body.password));
    const [person] = await sql("update users set password_hash = $2 where id = $1 and role <> 'customer' returning name", [id(params.id), hash]);
    if (!person) throw fail(404, 'This person is no longer on the team.');
    await endAllSessions(id(params.id));
    log('Set a new password for', person.name);
    return {};
  } },
  'PUT /admin/team/:id/active': { auth: 'owner', run: async ({ params, body, user, log }) => {
    if (id(params.id) === user.id) throw fail(400, 'You can’t pause the account you are using.');
    const [person] = await sql("update users set active = $2 where id = $1 and role <> 'customer' returning name", [id(params.id), Boolean(body.active)]);
    if (!person) throw fail(404, 'This person is no longer on the team.');
    if (!body.active) await endAllSessions(id(params.id));
    log(body.active ? 'Turned access back on for' : 'Paused', person.name);
    return {};
  } },
  'DELETE /admin/team/:id': { auth: 'owner', run: async ({ params, user, log }) => {
    if (id(params.id) === user.id) throw fail(400, 'You can’t delete the account you are using.');
    const [gone] = await sql("delete from users where id = $1 and role <> 'customer' returning name", [id(params.id)]);
    if (gone) log('Removed from the team', gone.name);
    return {};
  } },
  'GET /admin/activity': { auth: 'owner', run: async ({ query }) => {
    const person = Number(query.get('user')) || 0;
    const before = Number(query.get('before')) || 2_147_483_647;
    return { activity: await sql('select id, name, action, target, at from activity where ($1 = 0 or user_id = $1) and id < $2 order by id desc limit 40', [person, before]) };
  } },

  'GET /admin/inquiries': { auth: 'messages.view', run: async () => ({ inquiries: await sql('select id, name, phone, wood, category, message, done, created_at as "createdAt" from inquiries order by done, id desc limit 300') }) },
  'PUT /admin/inquiries/:id': { auth: 'messages.edit', run: async ({ params, body, log }) => {
    const [message] = await sql('update inquiries set done = $2 where id = $1 returning name', [id(params.id), Boolean(body.done)]);
    if (message) log(body.done ? 'Finished a message' : 'Reopened a message', message.name);
    return {};
  } },
  'DELETE /admin/inquiries/:id': { auth: 'messages.delete', run: async ({ params, log }) => {
    const [gone] = await sql('delete from inquiries where id = $1 returning name', [id(params.id)]);
    if (gone) log('Deleted a message', gone.name);
    return {};
  } }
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
  const guarded = parts[0] === 'admin' && !['state', 'setup', 'login'].includes(parts[1]);
  if ((guarded || route.auth) && !user) throw fail(401, 'Please sign in.');
  if (guarded && !can(user, route.auth)) throw fail(403, isTeam(user) ? NOT_ALLOWED : 'Only the shop’s team can do this.');
  const body = req.method === 'GET' ? {} : await req.json();
  const params = Object.fromEntries(route.parts.flatMap((p, i) => (p.startsWith(':') ? [[p.slice(1), parts[i]]] : [])));
  const entries = [];
  const result = await route.run({ req, res, body, query, params, user, log: (...entry) => entries.push(entry) });
  // What was done is done, even if it could not be written down.
  if (guarded && entries.length) await record(user, entries).catch((error) => console.error('Activity', error));
  return result;
}
