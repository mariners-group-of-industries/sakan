/** Entry point for every request that isn't a file in public/. */
import fs from 'node:fs';
import { sql, hasDatabase } from './db.mjs';
import { handleApi } from './api.mjs';
import { fail } from './auth.mjs';
import { SITE, renderPath, sitemap, storeScript, storeVersion } from './render.mjs';
import { getStore } from './store.mjs';

const MAX_BODY = 4_400_000;
// The CDN keeps public pages for a few seconds, so a change in the admin panel shows within a minute.
const PAGE_CACHE = 'public, max-age=0, s-maxage=15, stale-while-revalidate=30';
const adminPage = fs.readFileSync(new URL('../templates/admin/index.html', import.meta.url), 'utf8');

async function readJson(req) {
  let raw;
  let parsed;
  try {
    parsed = req.body; // Vercel reads the body itself, and throws here when it isn't JSON.
  } catch {
    throw fail(400, 'The request could not be read.');
  }
  if (parsed !== undefined) {
    raw = typeof parsed === 'string' || Buffer.isBuffer(parsed) ? String(parsed) : JSON.stringify(parsed);
  } else {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) throw fail(413, 'That file is too large.');
      chunks.push(chunk);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  try {
    const value = JSON.parse(raw || '{}');
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch { /* answered below */ }
  throw fail(400, 'The request could not be read.');
}

function send(res, status, type, body, cache = 'no-store') {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  res.end(body);
}

export default async function handler(incoming, res) {
  const url = new URL(incoming.url, 'http://localhost');
  // One slash at the start: "//host" would send a redirect to another site.
  const pathname = `/${url.pathname.replace(/^\/+|\/+$/g, '')}`;
  const forwarded = incoming.headers['x-forwarded-for'];
  const req = {
    method: incoming.method, headers: incoming.headers, host: incoming.headers['x-forwarded-host'] || incoming.headers.host,
    secure: incoming.headers['x-forwarded-proto'] === 'https',
    ip: incoming.headers['x-real-ip'] || (forwarded ? String(forwarded).split(',')[0].trim() : incoming.socket?.remoteAddress) || 'unknown',
    json: () => readJson(incoming)
  };
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const api = pathname.startsWith('/api/');
  try {
    if (api) {
      const answer = await handleApi(req, res, pathname, url.searchParams);
      if (!answer.pdf) return send(res, 200, 'application/json; charset=utf-8', JSON.stringify(answer));
      res.setHeader('Content-Disposition', `${url.searchParams.has('view') ? 'inline' : 'attachment'}; filename="${answer.name}"`);
      return send(res, 200, 'application/pdf', answer.pdf);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw fail(405, 'Not allowed.');
    if (pathname === '/admin') {
      res.setHeader('X-Robots-Tag', 'noindex');
      return send(res, 200, 'text/html; charset=utf-8', adminPage);
    }
    if (pathname === '/robots.txt') return send(res, 200, 'text/plain; charset=utf-8', `User-agent: *\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`, PAGE_CACHE);

    const media = /^\/media\/([0-9a-f]{18})(-sm)?\.webp$/.exec(pathname);
    if (media && hasDatabase()) {
      const [row] = await sql(media[2] ? 'select small_mime as mime, small as bytes from media where id = $1' : 'select mime, bytes from media where id = $1', [media[1]]);
      if (row) return send(res, 200, row.mime, Buffer.from(row.bytes), 'public, max-age=31536000, s-maxage=31536000, immutable');
    }

    const store = await getStore();
    if (pathname === '/store.js') return send(res, 200, 'text/javascript; charset=utf-8', storeScript(store),
      url.searchParams.get('v') === storeVersion(store) ? 'public, max-age=31536000, immutable' : PAGE_CACHE);
    if (pathname === '/sitemap.xml') return send(res, 200, 'application/xml; charset=utf-8', sitemap(store), PAGE_CACHE);
    const page = renderPath(store, pathname, url.searchParams);
    if (page.redirect) {
      res.statusCode = 308;
      res.setHeader('Location', page.redirect);
      res.setHeader('Cache-Control', PAGE_CACHE);
      return res.end();
    }
    return send(res, page.status || 200, 'text/html; charset=utf-8', page.html, PAGE_CACHE);
  } catch (error) {
    const status = error.status || (error instanceof URIError ? 400 : 500);
    if (status === 500) console.error(`${incoming.method} ${pathname}`, error);
    const message = error.expose || error.status ? error.message : 'Something went wrong. Please try again.';
    if (api) return send(res, status, 'application/json; charset=utf-8', JSON.stringify({ error: message }));
    return send(res, status, 'text/html; charset=utf-8', '<!doctype html><meta charset="utf-8"><title>SAKAN</title><p style="font:18px Arial;margin:15vh auto;max-width:34em;padding:0 20px">This page can’t load right now. Please try again in a minute.</p>');
  }
}
