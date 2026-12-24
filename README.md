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
4. Under **Team** add the people who work for you. Tick what each of them may open and change; the server checks it on every request.
5. In the admin panel open **Settings** and add the phone number, delivery charges and payment numbers.

The tables and the first 40 products are created on the first visit. Until a database is connected the site shows those products and ordering stays closed.

## Emailing invoices

Every order can be downloaded as a PDF invoice. To email it as well, add these in Vercel, under Settings, Environment Variables, and redeploy:

| Name | Value |
| --- | --- |
| `MAIL_USER` | The Gmail address that sends the invoices |
| `MAIL_PASSWORD` | A Google app password for it, not the normal password |
| `MAIL_HOST`, `MAIL_FROM` | Only for another mail service: its SMTP server (port 465) and the sender address |

The shop also gets an email about each new order, at the address in Settings or at `MAIL_USER`.

## How it is built

| Folder | What it holds |
| --- | --- |
| `public/` | CSS, JavaScript and the original photos, served as they are |
| `templates/` | HTML of the pages, header, footer and admin panel |
| `lib/server.mjs` | Answers every request: pages, `/api`, uploaded photos, sitemap |
| `lib/access.mjs` | The parts of the admin panel, and what staff can be allowed to do in each |
| `lib/stats.mjs` | The numbers on the dashboard |
| `lib/api.mjs` | Accounts, orders and everything the admin panel does |
| `lib/render.mjs` | Fills the templates, search tags and structured data |
| `lib/content.mjs` | Makes the text and photos in templates editable |
| `lib/invoice.mjs` | Draws the PDF invoice. Its fonts and logo are in `lib/invoice/` |
| `lib/mail.mjs` | Sends the emails |
| `lib/db.mjs` | Database connection and tables. Add new migrations at the end |
| `public/assets/js/room-3d.js` | The 3D rooms on Shop the Room: where the pieces are, and the viewer |
| `tools/rooms-3d/` | The 3D models of those rooms. Not part of the website |
| `api/index.mjs` | Vercel function that runs `lib/server.mjs` |

- Products, categories, settings and orders live in the database. `lib/seed.json` is only the starting catalogue.
- After adding text or a photo to a template, run `node scripts/annotate.mjs` so the admin panel can edit it. `data-no-edit` keeps an element out.
- Prices always come from the database when an order is placed, never from the browser.
- The advance is worked out on the server too: the product's own percent, or the shop's. Custom orders are made in the admin panel.
- The cart stays in the browser, separately for each account and for guests.
- After changing a CSS or JavaScript file, raise its `?v=` number in the templates. Browsers keep the old one for a day otherwise. `/store.js` gets its number by itself.

## Changing a 3D room

The 3D rooms are pictures made from models in Blender. The website only holds the finished pictures, so this is needed only to change a room.

1. Install Blender 4.5 and run `node tools/rooms-3d/assets.mjs` once. It downloads about 300 MB of free (CC0) wood, fabric and plant scans from Poly Haven.
2. Change `furniture.py` or `rooms.py`, then build the room: `blender -b -P tools/rooms-3d/rooms.py -- living`.
3. Make the pictures, one for each wood, and the map of products (about 15 minutes for each picture):

   ```
   blender -b -P tools/rooms-3d/render.py -- living mahogany 5120 48 living-mahogany
   blender -b -P tools/rooms-3d/render.py -- living teak 5120 48 living-teak
   blender -b -P tools/rooms-3d/render.py -- living mahogany 4096 1 living-ids ids=1
   ```

4. Run `npm i --no-save sharp`, then `node tools/rooms-3d/publish.mjs`. Put the directions it prints into `ROOMS` in `public/assets/js/room-3d.js`, and raise `VERSION` there.
