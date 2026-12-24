/**
 * Editable page text and photos.
 *
 * Elements in templates/ carry a data-e key. Each text inside such an element, and each photo,
 * becomes a field the admin panel can change. Run `node scripts/annotate.mjs` after adding
 * new text to a template so it gets a key too; existing keys never change.
 */
import fs from 'node:fs';
import { parse, NodeType } from 'node-html-parser';

const DIR = new URL('../templates/', import.meta.url);
export const PAGES = {
  header: 'Top bar and menu', footer: 'Footer', home: 'Home', categories: 'Categories', collection: 'Collection',
  'room-view': 'Shop the Room', 'wood-guide': 'Wood Guide', contact: 'Contact', product: 'Product pages', account: 'Account', 'not-found': 'Page not found'
};
const fileOf = (page) => (page === 'header' || page === 'footer' ? `partials/${page}.html` : `${page}.html`);

export const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&');
export const smallImage = (url) => (/\.webp$/.test(url) ? url.replace(/\.webp$/, '-sm.webp') : url);

/** The small and large copy of a photo, for srcset: 640px from the admin panel and products, 828px for room photos. */
export const photoSizes = (url) => (/\.webp$/.test(url) ? `${smallImage(url)} ${url.includes('/scenes/') ? 828 : 640}w, ${url} 1600w` : '');

function readFields(source) {
  const fields = [];
  const root = parse(source, { comment: true });
  for (const element of root.querySelectorAll('[data-e]')) {
    const key = element.getAttribute('data-e');
    const section = element.closest('section, header, footer, .topbar');
    const group = section?.querySelector('h1, h2, h3')?.text.replace(/\s+/g, ' ').trim() || '';
    if (element.tagName === 'IMG') {
      const [start, end] = element.range;
      const tag = source.slice(start, end);
      const src = tag.match(/\ssrc="([^"]*)"/);
      const alt = tag.match(/\salt="([^"]*)"/);
      fields.push({ key, type: 'image', group, value: decode(src[1]).replace('-sm.webp', '.webp'), alt: decode(alt?.[1] || ''), start, end, tag });
      continue;
    }
    let n = 0;
    for (const child of element.childNodes) {
      if (child.nodeType !== NodeType.TEXT_NODE || !child.rawText.trim()) continue;
      const [start, end] = child.range;
      const raw = source.slice(start, end);
      const text = raw.trim();
      const offset = raw.indexOf(text);
      fields.push({ key: `${key}.${n}`, type: 'text', group, value: decode(text).replace(/\s+/g, ' '), start: start + offset, end: start + offset + text.length });
      n += 1;
    }
  }
  return fields.sort((a, b) => a.start - b.start);
}

const cache = new Map();
function template(page) {
  if (!cache.has(page)) {
    const source = fs.readFileSync(new URL(fileOf(page), DIR), 'utf8').replace(/\r\n/g, '\n');
    cache.set(page, { source, fields: readFields(source) });
  }
  return cache.get(page);
}

function imageTag(tag, url, alt) {
  let out = tag;
  if (url) {
    const small = /-sm\.webp"/.test(tag) && !/srcset=/.test(tag);
    out = out.replace(/\ssrcset="[^"]*"/, '').replace(/\ssizes="[^"]*"/, '')
      .replace(/\ssrc="[^"]*"/, () => ` src="${escapeHtml(small ? smallImage(url) : url)}"`);
  }
  if (alt !== undefined) out = out.replace(/\salt="[^"]*"/, () => ` alt="${escapeHtml(alt)}"`);
  return out;
}

/** The template with every saved change applied. */
export function applyContent(page, saved) {
  const { source, fields } = template(page);
  let out = '';
  let at = 0;
  for (const field of fields) {
    let next = null;
    if (field.type === 'image') {
      const url = saved[field.key];
      const alt = saved[`${field.key}.alt`];
      if (url !== undefined || alt !== undefined) next = imageTag(field.tag, url, alt);
    } else if (saved[field.key] !== undefined) {
      next = escapeHtml(saved[field.key]);
    }
    if (next === null) continue;
    out += source.slice(at, field.start) + next;
    at = field.end;
  }
  return (out + source.slice(at)).replace(/ data-(?:e="[^"]*"|no-edit)/g, '');
}

/** What the admin panel lists for each page. */
export function contentFields(saved) {
  return Object.entries(PAGES).map(([page, label]) => ({
    page,
    label,
    fields: template(page).fields.flatMap(({ key, type, group, value, alt }) => {
      const field = { key, type, group, original: value, value: saved[key] ?? value };
      return type === 'image' ? [{ ...field, altKey: `${key}.alt`, originalAlt: alt, alt: saved[`${key}.alt`] ?? alt }] : [field];
    })
  }));
}
/** Every key that may be saved, and whether it holds text or a photo address. */
export const contentTypes = () => new Map(contentFields({}).flatMap((p) => p.fields.flatMap((f) => (f.altKey ? [[f.key, 'image'], [f.altKey, 'text']] : [[f.key, 'text']]))));
