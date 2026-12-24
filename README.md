# sakan

Online shop of **SAKAN Industries Limited**: solid Mahogany and Segun furniture, with customer accounts, guest checkout and an admin panel.

## Run it locally

```bash
npm install
npm run dev
```

- Site: `http://localhost:5500`
- Admin panel: `http://localhost:5500/admin` (local setup key: `local-setup`)

The local site keeps its own database in `.data/`. Delete that folder to start again. Run the tests with `npm test`.

The live database is the Neon project `sakan`, linked with `neon link` and described in `neon.ts`. `neon deploy` writes its address to `.env.local`, which Git ignores. `npm run dev` does not read that file, so local work never touches real orders.

## Put it live on Vercel

1. In the Vercel project open **Storage**, create a **Neon** Postgres database (Singapore) and connect it to the project. This sets `DATABASE_URL`.
2. In **Settings → Environment Variables** add `ADMIN_SETUP_KEY`: a long secret only you know.
3. Redeploy, open `/admin` and create the first admin with that key and an email or mobile number. The key works once.
4. In the admin panel open **Settings** and add the phone number, delivery charges and payment numbers.

The tables and the first 40 products are created on the first visit. Until a database is connected the site shows those products and ordering stays closed.

## How it is built

| Folder | What it holds |
| --- | --- |
| `public/` | CSS, JavaScript and the original photos, served as they are |
| `templates/` | HTML of the pages, header, footer and admin panel |
| `lib/server.mjs` | Answers every request: pages, `/api`, uploaded photos, sitemap |
| `lib/api.mjs` | Accounts, orders and everything the admin panel does |
| `lib/render.mjs` | Fills the templates, search tags and structured data |
| `lib/content.mjs` | Makes the text and photos in templates editable |
| `lib/db.mjs` | Database connection and tables. Add new migrations at the end |
| `api/index.mjs` | Vercel function that runs `lib/server.mjs` |

- Products, categories, settings and orders live in the database. `lib/seed.json` is only the starting catalogue.
- After adding text or a photo to a template, run `node scripts/annotate.mjs` so the admin panel can edit it. `data-no-edit` keeps an element out.
- Prices always come from the database when an order is placed, never from the browser.
- The cart stays in the browser, separately for each account and for guests.
- After changing a CSS or JavaScript file, raise its `?v=` number in the templates.
