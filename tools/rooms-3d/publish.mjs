/**
 * Turns the renders in work/out into the files the site shows, and prints where each piece is
 * (for ROOMS in public/assets/js/room-3d.js). Needs: npm i --no-save sharp. Run: node tools/rooms-3d/publish.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';

const FROM = process.env.RENDERS || path.join(import.meta.dirname, 'work', 'out');
const TO = path.join(import.meta.dirname, '..', '..', 'public', 'assets', 'images', 'rooms-3d');
fs.mkdirSync(TO, { recursive: true });

for (const room of ['living', 'bedroom', 'dining']) {
  for (const wood of ['mahogany', 'teak']) {
    const from = path.join(FROM, `${room}-${wood}.png`);
    if (!fs.existsSync(from)) { console.log('missing', from); continue; }
    for (const [size, width, quality] of [['sm', 1024, 62], ['md', 4096, 84], ['lg', 5120, 90]]) {
      const to = path.join(TO, `${room}-${wood}-${size}.webp`);
      await sharp(from).resize(width).webp({ quality, smartSubsample: true, effort: 6 }).toFile(to);
      console.log(path.basename(to), Math.round(fs.statSync(to).size / 1024), 'KB');
    }
  }
  const map = path.join(FROM, `${room}-ids.png`);
  if (!fs.existsSync(map)) { console.log('missing', map); continue; }
  const { data, info: { width: W, height: H } } = await sharp(map).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  // A point unlike its neighbours is noise.
  for (let i = W + 1; i < data.length - W - 1; i++) {
    if ([-1, 1, -W, W].filter((k) => data[i + k] !== data[i]).length > 2) data[i] = data[i - 1];
  }
  fs.writeFileSync(path.join(TO, `${room}.ids`), zlib.gzipSync(data, { level: 9 }));
  const seen = {};
  for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) if (data[y * W + x]) (seen[data[y * W + x]] ||= []).push([(x / W) * 2 * Math.PI, 90 - (y / H) * 180]);
  for (const [id, points] of Object.entries(seen)) {
    const mean = (f) => points.reduce((sum, p) => sum + f(p), 0) / points.length;
    console.log(`  ${room} ${id}: yaw ${(((Math.atan2(mean((p) => Math.sin(p[0])), mean((p) => Math.cos(p[0]))) * 180) / Math.PI + 360) % 360 - 180).toFixed(1)}, pitch ${mean((p) => p[1]).toFixed(1)}`);
  }
}
