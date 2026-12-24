/** Gives every text and photo in templates/ a data-e key, so the admin panel can edit it. Keeps existing keys. */
import fs from 'node:fs';
import { parse, NodeType } from 'node-html-parser';

const DIR = new URL('../templates/', import.meta.url);
const SKIP = 'script, style, svg, option, noscript, head, .topbar-controls, .brand-meta svg, [data-no-edit]';
for (const file of ['partials/header.html', 'partials/footer.html', ...fs.readdirSync(DIR).filter((f) => f.endsWith('.html'))]) {
  const url = new URL(file, DIR);
  const source = fs.readFileSync(url, 'utf8');
  const root = parse(source, { comment: true });
  const name = file.replace(/^partials\//, '').replace('.html', '');
  let next = Math.max(0, ...[...source.matchAll(/data-e="[\w-]+\.(\d+)"/g)].map((m) => Number(m[1])));
  const inserts = [];
  for (const element of root.querySelectorAll('*')) {
    if (element.hasAttribute('data-e') || element.closest(SKIP)) continue;
    const photo = element.tagName === 'IMG' && element.getAttribute('src');
    const text = element.childNodes.some((c) => c.nodeType === NodeType.TEXT_NODE && /[\p{L}\p{N}]/u.test(c.rawText));
    if (!photo && !text) continue;
    next += 1;
    inserts.push([element.range[0] + 1 + element.rawTagName.length, ` data-e="${name}.${next}"`]);
  }
  let out = source;
  for (const [at, attribute] of inserts.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + attribute + out.slice(at);
  if (out !== source) fs.writeFileSync(url, out);
  console.log(`${file}: ${inserts.length} new`);
}
