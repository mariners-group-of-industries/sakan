/** Reads the catalogue, settings and page text that the public site shows. */
import { SEED, hasDatabase, sql } from './db.mjs';
import { DEFAULT_SETTINGS } from './settings.mjs';

export const PRODUCT_COLUMNS = `id, sku, slug, name, spec_tag as "specTag", category, mahogany::float8 as mahogany, teak::float8 as teak, dimensions,
  description, image, gallery, featured, bestseller, active, advance, in_stock as "inStock", sort, updated_at as "updatedAt"`;

export async function getSettings() {
  if (!hasDatabase()) return structuredClone(DEFAULT_SETTINGS);
  const saved = Object.fromEntries((await sql('select key, value from settings')).map((r) => [r.key, r.value]));
  return Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, value]) => {
    if (Array.isArray(value)) return [key, saved[key] ?? value];
    return [key, { ...value, ...saved[key] }];
  }));
}

export async function getStore() {
  let categories, products, content;
  const settings = await getSettings();
  if (hasDatabase()) {
    [categories, products, content] = await Promise.all([
      sql('select id, label, heading, title, intro, summary, highlights, image from categories order by sort, id'),
      sql(`select ${PRODUCT_COLUMNS} from products where active order by sort, id`),
      sql('select key, value from content')
    ]);
    content = Object.fromEntries(content.map((r) => [r.key, r.value]));
  } else {
    // Until the database is connected the site still shows the original catalogue.
    categories = SEED.categories;
    products = SEED.products.map((p) => ({ ...p, gallery: [], inStock: true, active: true, advance: /dressing/i.test(p.name) ? 20 : null }));
    content = {};
  }
  categories = categories.map((c) => ({ ...c, count: products.filter((p) => p.category === c.id).length }));
  return { categories, products, settings, content, ordering: hasDatabase() };
}
