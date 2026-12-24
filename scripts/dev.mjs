/** Local site with its own database in .data/. Run: npm run dev */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localDatabase } from './local-db.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.mp4': 'video/mp4' };

export async function startSite({ port = 5500, dataDir = path.join(ROOT, '.data'), setupKey = 'local-setup' } = {}) {
  process.env.ADMIN_SETUP_KEY ||= setupKey;
  if (!process.env.DATABASE_URL) await localDatabase(dataDir);
  const { default: handler } = await import('../lib/server.mjs');
  const server = http.createServer((req, res) => {
    const file = path.join(PUBLIC, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (file.startsWith(PUBLIC + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      const headers = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
      // Video players ask for one part at a time.
      const { size } = fs.statSync(file);
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      if (range && Number(range[1]) < size) {
        const [start, end] = [Number(range[1]), Math.min(Number(range[2] || size), size - 1)];
        res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { ...headers, 'Content-Length': size });
      return fs.createReadStream(file).pipe(res);
    }
    return handler(req, res);
  });
  await new Promise((resolve) => server.listen(port, resolve));
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 5500;
  await startSite({ port });
  console.log(`Site:  http://localhost:${port}\nAdmin: http://localhost:${port}/admin  (setup key: ${process.env.ADMIN_SETUP_KEY})`);
}
