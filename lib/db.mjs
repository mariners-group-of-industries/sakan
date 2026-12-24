/** Postgres access. Production uses DATABASE_URL; scripts/dev.mjs and the tests plug in PGlite. */
import fs from 'node:fs';
import { DEFAULT_SETTINGS } from './settings.mjs';

export const SEED = JSON.parse(fs.readFileSync(new URL('./seed.json', import.meta.url), 'utf8'));

const connectionString = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
let adapter = null;
let ready = null;

export const hasDatabase = () => Boolean(adapter || connectionString());
export function useAdapter(next) {
  adapter = next;
  ready = null;
}

async function connect() {
  if (adapter) return adapter;
  const [{ default: pg }, { attachDatabasePool }] = await Promise.all([import('pg'), import('@vercel/functions')]);
  const pool = new pg.Pool({ connectionString: connectionString(), max: 4, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  pool.on('error', (error) => console.error('Idle database connection failed', error.message));
  // Vercel pauses idle functions; this closes idle connections first, so none is stale on the next visit.
  attachDatabasePool(pool);
  adapter = {
    query: async (text, params) => (await pool.query(text, params)).rows,
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await work(async (text, params) => (await client.query(text, params)).rows);
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }
  };
  return adapter;
}

async function database() {
  if (!hasDatabase()) throw Object.assign(new Error('The shop can’t take orders or messages right now. Please try again later.'), { status: 503 });
  ready ||= connect().then(async (db) => {
    await db.transaction(migrate);
    return db;
  }).catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Runs one query and returns its rows. */
export const sql = async (text, params = []) => (await database()).query(text, params);
export const transaction = async (work) => (await database()).transaction(work);

/* Each entry runs once, in order. Add new entries at the end; never edit one that has shipped. */
const MIGRATIONS = [
  [
    `create table categories (
      id text primary key, label text not null, heading text not null, title text not null, intro text not null default '',
      summary text not null default '', highlights jsonb not null default '[]', image text not null default '', sort integer not null default 0)`,
    `create table products (
      id serial primary key, sku text not null unique, slug text not null unique, name text not null, spec_tag text not null default '',
      category text not null references categories(id), mahogany numeric(12,2) not null check (mahogany >= 0), teak numeric(12,2) not null check (teak >= 0),
      dimensions text not null default '', description text not null default '', image text not null default '', gallery jsonb not null default '[]',
      featured boolean not null default false, bestseller boolean not null default false, active boolean not null default true,
      in_stock boolean not null default true, sort integer not null default 0, updated_at timestamptz not null default now())`,
    'create table settings (key text primary key, value jsonb not null)',
    'create table content (key text primary key, value text not null)',
    `create table media (id text primary key, name text not null default '', mime text not null, bytes bytea not null,
      small_mime text not null, small bytea not null, created_at timestamptz not null default now())`,
    `create table users (id serial primary key, role text not null default 'customer' check (role in ('customer','admin')),
      name text not null, phone text not null unique, email text not null default '', address text not null default '', zone text not null default '',
      password_hash text not null, created_at timestamptz not null default now())`,
    `create table sessions (token_hash text primary key, user_id integer not null references users(id) on delete cascade, expires_at timestamptz not null)`,
    'create index sessions_user on sessions(user_id)',
    `create table orders (id serial primary key, number text not null unique, client_key text unique, user_id integer references users(id) on delete set null,
      name text not null, phone text not null, email text not null default '', address text not null, zone text not null default '', note text not null default '',
      payment text not null default 'cod', payment_ref text not null default '', paid boolean not null default false,
      subtotal numeric(12,2) not null, delivery numeric(12,2), discount numeric(12,2) not null default 0, total numeric(12,2) not null,
      status text not null default 'new', admin_note text not null default '', seen boolean not null default false,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now())`,
    'create index orders_created on orders(created_at desc)',
    'create index orders_user on orders(user_id)',
    `create table order_items (id serial primary key, order_id integer not null references orders(id) on delete cascade, product_id integer,
      sku text not null, name text not null, wood text not null, price numeric(12,2) not null, qty integer not null check (qty > 0), image text not null default '')`,
    'create index order_items_order on order_items(order_id)',
    `create table inquiries (id serial primary key, name text not null, phone text not null, wood text not null default '', category text not null default '',
      message text not null default '', done boolean not null default false, created_at timestamptz not null default now())`,
    'create table attempts (key text not null, at timestamptz not null default now())',
    'create index attempts_key on attempts(key, at)'
  ],
  // Admins can sign in with an email address instead of a mobile number.
  [
    'alter table users alter column phone drop not null',
    "create unique index users_admin_email on users(email) where role = 'admin' and email <> ''"
  ],
  // Orders made or looked up on a device without signing in, so that device can show them again.
  [
    'create table device_orders (device text not null, order_id integer not null references orders(id) on delete cascade, primary key (device, order_id))',
    'create index device_orders_order on device_orders(order_id)'
  ],
  // Advance payments, custom orders, carrying and set-up. A product without its own advance uses the shop's.
  [
    'alter table products add column advance integer check (advance between 0 and 100)',
    "update products set advance = 20 where name ilike '%dressing%'",
    `alter table orders add column advance numeric(12,2) not null default 0, add column advance_paid boolean not null default false,
      add column custom boolean not null default false, add column carry boolean not null default false, add column floor text not null default '',
      add column setup boolean not null default false, add column service_fee numeric(12,2), add column invoiced_at timestamptz`,
    "alter table order_items add column detail text not null default ''",
    // Delivery to the building is free now; a charge the shop typed in itself stays.
    `update settings set value = jsonb_build_object('dhaka', coalesce(nullif(value->'dhaka', 'null'::jsonb), '0'::jsonb), 'outside', coalesce(nullif(value->'outside', 'null'::jsonb), '0'::jsonb)) where key = 'delivery'`
  ],
  // People who may open only some parts of the admin panel, and a log of what everyone changed there.
  [
    'alter table users drop constraint users_role_check',
    "alter table users add constraint users_role_check check (role in ('customer','staff','admin'))",
    `alter table users add column permissions jsonb not null default '{}', add column title text not null default '',
      add column active boolean not null default true, add column signed_in_at timestamptz`,
    'drop index users_admin_email',
    "create unique index users_team_email on users(email) where role <> 'customer' and email <> ''",
    `create table activity (id serial primary key, user_id integer references users(id) on delete set null, name text not null,
      action text not null, target text not null default '', at timestamptz not null default now())`,
    'create index activity_at on activity(at)'
  ]
];

async function migrate(query) {
  await query('select pg_advisory_xact_lock(7252601)');
  await query('create table if not exists migrations (id integer primary key, at timestamptz not null default now())');
  const done = new Set((await query('select id from migrations')).map((row) => row.id));
  for (const [id, statements] of MIGRATIONS.entries()) {
    if (done.has(id)) continue;
    for (const statement of statements) await query(statement);
    if (id === 0) await seed(query);
    await query('insert into migrations(id) values ($1)', [id]);
  }
}

async function seed(query) {
  for (const [i, c] of SEED.categories.entries()) {
    await query(
      'insert into categories(id,label,heading,title,intro,summary,highlights,image,sort) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)',
      [c.id, c.label, c.heading, c.title, c.intro, c.summary, JSON.stringify(c.highlights), c.image, i + 1]
    );
  }
  for (const p of SEED.products) {
    await query(
      `insert into products(id,sku,slug,name,spec_tag,category,mahogany,teak,dimensions,description,image,featured,bestseller,sort)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [p.id, p.sku, p.slug, p.name, p.specTag, p.category, p.mahogany, p.teak, p.dimensions, p.description, p.image, p.featured, p.bestseller, p.id]
    );
  }
  await query("select setval(pg_get_serial_sequence('products','id'), (select max(id) from products))");
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await query('insert into settings(key,value) values ($1,$2::jsonb)', [key, JSON.stringify(value)]);
  }
}
