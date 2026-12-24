/** Builds the public pages: text, prices, search tags and structured data all come from the store. */
import { createHash } from 'node:crypto';
import { applyContent, escapeHtml as esc, photoSizes, smallImage } from './content.mjs';
import { canMail } from './mail.mjs';

export const SITE = 'https://www.sakanwood.com';
const BRAND = 'SAKAN Industries Limited';
const SHARE_IMAGE = '/assets/images/og-sakan.jpg';

const taka = (n) => '৳' + n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const two = (n) => String(n).padStart(2, '0');
const productPath = (p) => `/product/${p.slug}`;
const categoryPath = (c) => `/collection/${c.id}`;
const absolute = (url) => (/^https?:/.test(url) ? url : SITE + url);
/** Social sites read JPG best. The original photos have one; uploads are served as they are. */
const shareImage = (url) => (url.startsWith('/assets/') ? url.replace(/\.webp$/, '.jpg') : url);
const clip = (s, max) => (s.length <= max ? s : s.slice(0, s.lastIndexOf(' ', max - 1)).replace(/[\s,.;:–—-]+$/, '') + '…');

/* ---------- Structured data ---------- */
const organization = ({ settings: { contact } }) => ({
  '@type': 'Organization',
  '@id': `${SITE}/#organization`,
  name: BRAND,
  alternateName: ['SAKAN', 'SAKAN Wood'],
  url: `${SITE}/`,
  logo: `${SITE}/assets/images/sakan-logo.png`,
  description: 'Maker of solid Mahogany and Segun furniture and doors in Bangladesh.',
  address: { '@type': 'PostalAddress', addressLocality: 'Dhaka', addressCountry: 'BD' },
  areaServed: { '@type': 'Country', name: 'Bangladesh' },
  ...(contact.phone && { telephone: contact.phone }),
  ...(contact.email && { email: contact.email })
});
const breadcrumb = (trail) => ({
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + url }))
});
const itemList = (products) => ({
  '@type': 'ItemList',
  numberOfItems: products.length,
  itemListElement: products.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, url: SITE + productPath(p) }))
});
const webPage = (type, page, extra = {}) => ({
  '@type': type, '@id': `${SITE + page.url}#webpage`, url: SITE + page.url, name: page.title, description: page.description,
  inLanguage: 'en', isPartOf: { '@id': `${SITE}/#website` }, ...extra
});
const productData = (p, category) => ({
  '@type': 'Product',
  '@id': `${SITE + productPath(p)}#product`,
  name: p.name,
  description: p.description,
  sku: p.sku,
  image: [p.image, ...p.gallery].map((url) => absolute(shareImage(url))),
  url: SITE + productPath(p),
  category: category.label,
  material: ['Mahogany', 'Segun (Teak)'],
  brand: { '@type': 'Brand', name: 'SAKAN' },
  offers: [['Mahogany', p.mahogany, ''], ['Segun (Teak)', p.teak, '?wood=teak']].map(([wood, price, query]) => ({
    '@type': 'Offer', name: `${p.name} in ${wood}`, price: price.toFixed(2), priceCurrency: 'BDT',
    availability: `https://schema.org/${p.inStock ? 'InStock' : 'OutOfStock'}`,
    itemCondition: 'https://schema.org/NewCondition', url: SITE + productPath(p) + query,
    seller: { '@type': 'Organization', '@id': `${SITE}/#organization`, name: BRAND }
  }))
});

/* ---------- Page parts ---------- */
function headTags(page) {
  const lines = [`<title>${esc(page.title)}</title>`, `<meta name="description" content="${esc(page.description)}">`];
  if (page.noindex) {
    lines.push('<meta name="robots" content="noindex, follow">');
  } else {
    const url = SITE + page.url;
    lines.push(
      '<meta name="robots" content="index, follow, max-image-preview:large">',
      `<link rel="canonical" href="${url}">`,
      '<meta property="og:type" content="website">',
      `<meta property="og:site_name" content="${BRAND}">`,
      '<meta property="og:locale" content="en_US">',
      `<meta property="og:title" content="${esc(page.title)}">`,
      `<meta property="og:description" content="${esc(page.description)}">`,
      `<meta property="og:url" content="${url}">`,
      `<meta property="og:image" content="${esc(absolute(shareImage(page.image || SHARE_IMAGE)))}">`,
      `<meta property="og:image:alt" content="${esc(page.imageAlt || 'Solid wood bed by SAKAN in a sunlit bedroom')}">`,
      ...(page.image ? [] : ['<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">']),
      '<meta name="twitter:card" content="summary_large_image">'
    );
  }
  if (page.graph) lines.push(`<script type="application/ld+json">${scriptJson({ '@context': 'https://schema.org', '@graph': page.graph })}</script>`);
  return lines.join('\n  ');
}
export const scriptJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** Fills an element that app.js renders later, so its content is in the HTML from the start. */
function fill(html, id, content) {
  const open = html.match(new RegExp(`<(\\w+)[^>]*\\sid="${id}"[^>]*>`));
  if (!open) throw new Error(`Missing #${id}`);
  const start = open.index + open[0].length;
  return html.slice(0, start) + content + html.slice(html.indexOf(`</${open[1]}>`, start));
}
const slot = (html, name, content) => html.replace(`<!--${name}-->`, () => content);

const cards = (products) => products.map((p) => `
          <article class="product-card">
            <div class="product-media"><a href="${productPath(p)}" class="product-media-link"><img src="${esc(smallImage(p.image))}" alt="${esc(p.name)}" loading="lazy" width="480" height="360"></a></div>
            <div class="product-body">
              <h3 class="product-title"><a href="${productPath(p)}">${esc(p.name)}</a></h3>
              <p>${esc(p.dimensions)}. Mahogany ${taka(p.mahogany)}, Segun ${taka(p.teak)}.</p>
            </div>
          </article>`).join('');

const categoryCards = (categories) => categories.map((c) => `
          <a href="${categoryPath(c)}" class="cat-card">
            <div class="cat-card-media"><img src="${esc(smallImage(c.image))}" alt="${esc(c.label)} furniture" loading="lazy" width="400" height="300"></div>
            <div class="cat-card-body"><h3 class="cat-card-title">${esc(c.label)}</h3><span class="cat-card-count num">${two(c.count)}</span></div>
          </a>`).join('');

const categoryGallery = (categories) => categories.map((c, i) => `
          <article class="category-feature-card">
            <div class="category-feature-media"><img src="${esc(smallImage(c.image))}" alt="${esc(c.label)} furniture"${i ? ' loading="lazy"' : ''} width="600" height="450"></div>
            <div class="category-feature-body">
              <span class="category-feature-count num">${two(c.count)} Solid Wood Models</span>
              <h2 class="category-feature-title">${esc(c.label)}</h2>
              <p class="category-feature-desc">${esc(c.summary)}</p>
              <ul class="category-item-list">${c.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
              <div class="category-feature-foot"><a href="${categoryPath(c)}" class="btn btn-primary btn-sm">Explore ${esc(c.label)} →</a></div>
            </div>
          </article>`).join('');

function suiteCards({ settings, products }) {
  return settings.suites.map((suite) => {
    const pieces = suite.products.map((id) => products.find((p) => p.id === id)).filter(Boolean);
    if (!pieces.length) return '';
    return `
          <article class="suite-card">
            <div class="suite-card-media"><img src="${esc(smallImage(suite.image))}" alt="${esc(suite.title)}" loading="lazy" width="640" height="400"></div>
            <div class="suite-card-body">
              <span class="category-feature-count">${pieces.length} Coordinated Pieces</span>
              <h3>${esc(suite.title)}</h3>
              <ul class="suite-pieces">${pieces.map((p) => `<li><a href="${productPath(p)}">#${two(p.id)} ${esc(p.name)}</a></li>`).join('')}</ul>
              <div style="margin-top:auto; padding-top:12px; display:flex; gap:8px;">
                <button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-add-suite="${pieces.map((p) => p.id).join(',')}">Add Full Suite to Cart</button>
                <a href="/collection/${esc(pieces[0].category)}" class="btn btn-secondary btn-sm">Inspect</a>
              </div>
            </div>
          </article>`;
  }).join('');
}

function contactLines({ settings: { contact } }) {
  const tel = (n) => n.replace(/[^\d+]/g, '');
  const line = (href, text) => `<div class="num" style="color:var(--ink-secondary); margin-top:4px;"><a href="${esc(href)}">${esc(text)}</a></div>`;
  return [
    contact.phone && line(`tel:${tel(contact.phone)}`, contact.phone),
    contact.email && line(`mailto:${contact.email}`, contact.email)
  ].filter(Boolean).join('');
}

const WHATSAPP_ICON = '<svg class="whatsapp-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 1.8a8.2 8.2 0 1 1-4.2 15.25l-.3-.18-2.95.77.79-2.87-.2-.31A8.2 8.2 0 0 1 12 3.8Zm-3.3 4c-.2 0-.5.08-.75.35-.26.28-1 .96-1 2.35s1.02 2.73 1.16 2.92c.14.19 2 3.05 4.84 4.28 2.4.94 2.88.76 3.4.71.52-.05 1.68-.69 1.91-1.35.24-.66.24-1.23.17-1.35-.07-.12-.26-.19-.54-.33-.28-.14-1.68-.83-1.94-.92-.26-.1-.45-.14-.64.14-.19.28-.73.92-.9 1.11-.17.19-.33.21-.61.07-.28-.14-1.2-.44-2.28-1.4-.84-.75-1.41-1.68-1.58-1.96-.16-.28-.02-.44.13-.58.13-.13.28-.33.42-.5.14-.16.19-.28.28-.47.1-.19.05-.35-.02-.5-.07-.14-.64-1.54-.87-2.1-.23-.55-.46-.48-.64-.48l-.54-.01Z"/></svg>';
/** The WhatsApp button under the desk's hours. */
function contactChat({ settings: { contact } }) {
  if (!contact.whatsapp) return '';
  const href = `https://wa.me/${whatsappNumber(contact)}?text=${encodeURIComponent('Hello SAKAN, I would like to know about your furniture.')}`;
  return `<a class="btn contact-chat" href="${esc(href)}" target="_blank" rel="noopener">${WHATSAPP_ICON}<span>Chat on WhatsApp<small class="num">${esc(contact.whatsapp)}</small></span></a>`;
}
const whatsappNumber = (contact) => contact.whatsapp.replace(/\D/g, '').replace(/^01/, '8801');

/** The how-to-order film in both languages. Each step starts at its second. */
const FILMS = {
  en: {
    file: '/assets/video/how-to-order-en', length: 106, name: 'English', play: 'Play the video', note: '1:46 minutes, in English', title: 'How to order furniture from SAKAN',
    steps: [[10, 'Choose furniture'], [21, 'Check the advance'], [32, 'Enter your details'], [45, 'Choose delivery'], [57, 'Send the advance'], [67, 'Save your invoice'], [73, 'Track your order'], [82, 'Order your own design']]
  },
  bn: {
    file: '/assets/video/how-to-order', length: 103, name: 'বাংলা', play: 'ভিডিও দেখুন', note: '১:৪৩ মিনিট, বাংলায়', title: 'SAKAN থেকে যেভাবে ফার্নিচার অর্ডার করবেন',
    steps: [[11, 'ফার্নিচার বেছে নিন'], [21, 'অ্যাডভান্স দেখুন'], [31, 'নিজের তথ্য দিন'], [44, 'ডেলিভারি বাছুন'], [55, 'অ্যাডভান্স পাঠান'], [65, 'ইনভয়েস রাখুন'], [71, 'অর্ডার ট্র্যাক করুন'], [79, 'নিজের ডিজাইনে অর্ডার']]
  }
};
const FILM_VERSION = 2;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const hasOwnFilm = ({ tutorial }) => !tutorial.hide && !tutorial.video;

/** The film with its steps and languages. app.js changes the language. */
function film({ tutorial }) {
  if (tutorial.hide) return '';
  if (tutorial.video) {
    const id = new URL(tutorial.video).searchParams.get('v');
    return `<div class="film"><div class="film-screen"><iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}" title="How to order from SAKAN" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div></div>`;
  }
  const films = Object.fromEntries(Object.entries(FILMS).map(([lang, f]) => [lang, { ...f, src: `${f.file}.mp4?v=${FILM_VERSION}`, poster: `${f.file}.webp?v=${FILM_VERSION}` }]));
  const { en } = films;
  return `<div class="film" data-film="${esc(JSON.stringify(films))}">
            <div class="film-screen">
              <video controls playsinline preload="none" width="1920" height="1080" poster="${en.poster}" src="${en.src}" aria-label="${en.title}"></video>
              <button type="button" class="film-play" hidden><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.500v17l14-8.500z"/></svg><span><span data-play>${en.play}</span><small>${en.note}</small></span></span></button>
            </div>
            <div class="film-side">
              <div class="film-languages" role="group" aria-label="Language of the video">${Object.entries(films).map(([lang, f]) => `<button type="button" lang="${lang}" data-language="${lang}" aria-pressed="${lang === 'en'}">${f.name}</button>`).join('')}</div>
              <ol class="film-steps">${en.steps.map(([at, name], i) => `
                <li><button type="button"><b class="num">${i < 7 ? i + 1 : '+'}</b><span>${name}</span><time class="num">${clock(at)}</time></button></li>`).join('')}
              </ol>
            </div>
          </div>`;
}
const filmData = () => Object.entries(FILMS).map(([lang, f]) => ({
  '@type': 'VideoObject', name: f.title, description: 'How to choose furniture, pay the advance, place the order and track it on sakanwood.com.',
  thumbnailUrl: `${SITE + f.file}.jpg`, contentUrl: `${SITE + f.file}.mp4`, uploadDate: '2026-12-24T00:00:00+06:00', duration: `PT${Math.floor(f.length / 60)}M${f.length % 60}S`, inLanguage: lang
}));

/** The parts of "How to order" that follow the shop's settings. */
function howTo(html, { settings, products }) {
  const { contact, payment, advance } = settings;
  const wallets = [payment.bkash && 'bKash', payment.nagad && 'Nagad'].filter(Boolean).join(' or ');
  const own = Map.groupBy(products.filter((p) => p.advance !== null && p.advance !== advance.standard), (p) => p.advance);
  const chat = `https://wa.me/${whatsappNumber(contact)}?text=${encodeURIComponent('Hello SAKAN, I want a custom order. The piece, size, colour or design I want: ')}`;
  html = slot(html, 'howto-video', film(settings));
  html = slot(html, 'howto-pay', wallets ? `Send it by ${wallets} at checkout${payment.cod ? ', or after we call you' : ''}. You pay the rest on delivery.` : 'We call you and tell you how to pay it. You pay the rest on delivery.');
  html = slot(html, 'howto-invoice', `Download it as a PDF as soon as you order.${canMail() ? ' Give your email and we send it there too.' : ''}`);
  html = slot(html, 'howto-advance', [[advance.standard, own.size ? 'Most furniture' : 'All furniture'], ...[...own].map(([rate, list]) => [rate, list.slice(0, 4).map((p) => p.name).join(', ') + (list.length > 4 ? ` and ${list.length - 4} more` : '')]), [advance.custom, 'Custom orders']]
    .map(([rate, label]) => `<div><dt>${rate}%</dt><dd>${esc(label)}</dd></div>`).join(''));
  return slot(html, 'howto-custom', contact.whatsapp ? `<a class="btn btn-whatsapp" href="${esc(chat)}" target="_blank" rel="noopener">Message us on WhatsApp</a>` : '<a class="btn btn-whatsapp" href="#inquiryForm">Send us your idea</a>');
}

const NAV = { home: '/', categories: '/categories', collection: '/collection', product: '/collection', 'room-view': '/room-view', 'wood-guide': '/wood-guide', contact: '/contact' };

// Browsers that can will fetch a page while its link is being pressed or pointed at, so it opens at once.
const PREFETCH = `<script type="speculationrules">${JSON.stringify({ prefetch: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: ['/admin*', '/api/*', '/account*', '/media/*', '/assets/*'] } }] }, eagerness: 'moderate' }] })}</script>`;

function build(store, name, page, edit = (html) => html) {
  const nav = NAV[name];
  const header = applyContent('header', store.content)
    .replace(new RegExp(`<a href="${nav}" class="nav-link"`), `<a href="${nav}" class="nav-link is-active"${name === 'product' ? '' : ' aria-current="page"'}`);
  const footer = slot(applyContent('footer', store.content), 'footer-categories',
    store.categories.map((c) => `\n            <li><a href="${categoryPath(c)}">${esc(c.label)}</a></li>`).join('') + '\n          ');
  let html = applyContent(name, store.content);
  html = slot(slot(html, 'header', header), 'footer', footer);
  html = edit(html);
  const counts = (text) => text.replace(/\{\{count(?:\.([\w-]+))?\}\}/g, (_, id) => String(id ? store.categories.find((c) => c.id === id)?.count ?? 0 : store.products.length));
  page = { ...page, title: counts(page.title), description: counts(page.description) };
  if (page.graph) page.graph = page.graph(page);
  html = html.replace('src="/store.js"', `src="/store.js?v=${storeVersion(store)}"`);
  return counts(slot(html, 'head', `${headTags(page)}\n  ${PREFETCH}`));
}

/* ---------- Pages ---------- */
const MAIN = { home: ['/', 'Home', 'WebPage'], categories: ['/categories', 'Categories', 'CollectionPage'], 'room-view': ['/room-view', 'Shop the Room', 'WebPage'], 'wood-guide': ['/wood-guide', 'Wood Guide', 'WebPage'], contact: ['/contact', 'Contact', 'ContactPage'] };

function mainPage(store, name) {
  const [url, label, type] = MAIN[name];
  const graph = name === 'home'
    ? (page) => [organization(store), { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'SAKAN', alternateName: BRAND, inLanguage: 'en', publisher: { '@id': `${SITE}/#organization` } }, webPage(type, page, { about: { '@id': `${SITE}/#organization` } })]
    : (page) => [webPage(type, page), breadcrumb([['Home', '/'], [label, url]]), ...(name === 'contact' && hasOwnFilm(store.settings) ? filmData() : [])];
  return build(store, name, { url, ...store.settings.seo[name], graph }, (html) => {
    if (name === 'home') {
      html = slot(html, 'category-cards', categoryCards(store.categories));
      html = store.settings.tutorial.hide ? html.replace(/<!--film-section-->[\s\S]*?<!--\/film-section-->/, '') : slot(html, 'film', film(store.settings)).replace(/<!--\/?film-section-->/g, '');
      html = fill(html, 'featuredProductGrid', cards(store.products.filter((p) => p.featured).slice(0, 8)));
    }
    if (name === 'categories') html = slot(html, 'category-gallery', categoryGallery(store.categories));
    if (name === 'contact') html = howTo(slot(slot(html, 'contact-lines', contactLines(store)), 'contact-chat', contactChat(store)), store);
    if (name === 'room-view') {
      const [first] = store.settings.rooms;
      html = slot(html, 'suites', suiteCards(store));
      html = slot(html, 'room-picker', store.settings.rooms.map((r, i) => `
            <button type="button" data-room="${esc(r.id)}" aria-pressed="${!i}"><img src="${esc(smallImage(r.image))}" alt="">${esc(r.label)}</button>`).join(''));
      if (first) html = html.replace(/(<img[^>]*id="roomPhoto"[^>]*\ssrc=")[^"]*(" alt=")[^"]*"/, (_, a, b) => `${a}${esc(first.image)}" srcset="${esc(photoSizes(first.image))}" sizes="(max-width: 900px) 100vw, 60vw${b}${esc(first.alt)}"`);
    }
    return html;
  });
}

function collectionPage(store, category) {
  const products = category ? store.products.filter((p) => p.category === category.id) : store.products;
  const all = store.settings.seo.collection;
  const page = category
    ? {
        url: categoryPath(category),
        title: category.title,
        description: clip(`${category.intro}${products.length ? ` ${products.length} designs from ${taka(Math.min(...products.map((p) => p.mahogany)))}.` : ''}`, 165),
        image: category.image || undefined,
        imageAlt: category.label
      }
    : { url: '/collection', title: all.title, description: all.description };
  const trail = [['Home', '/'], ['Collection', '/collection'], ...(category ? [[category.label, page.url]] : [])];
  page.graph = (p) => [webPage('CollectionPage', p, { mainEntity: itemList(products) }), breadcrumb(trail)];
  return build(store, 'collection', page, (html) => {
    if (category) html = html.replace('data-page="collection"', `data-page="collection" data-category="${esc(category.id)}"`);
    html = fill(html, 'collectionHeading', esc((category || all).heading));
    html = fill(html, 'collectionIntro', esc((category || all).intro));
    html = fill(html, 'productGrid', cards(products));
    return fill(html, 'catalogCountText', `${products.length} models`);
  });
}

function productPage(store, p) {
  const category = store.categories.find((c) => c.id === p.category);
  const full = `${p.name} Price in Bangladesh | SAKAN`;
  const page = {
    url: productPath(p),
    title: full.length <= 65 ? full : `${p.name} Price | SAKAN`,
    description: clip(`${p.name}${p.dimensions ? `, ${p.dimensions}` : ''}. Mahogany ${taka(p.mahogany)}, Segun ${taka(p.teak)}. ${p.description}`, 160),
    image: p.image,
    imageAlt: p.name,
    graph: () => [productData(p, category), breadcrumb([['Home', '/'], [category.label, categoryPath(category)], [p.name, productPath(p)]])]
  };
  let related = store.products.filter((x) => x.category === p.category && x.id !== p.id);
  if (related.length < 4) related = related.concat(store.products.filter((x) => x.category !== p.category && x.featured));
  return build(store, 'product', page, (html) => {
    html = html.replace('data-page="product"', `data-page="product" data-product-id="${p.id}"`);
    html = fill(html, 'pdpBreadcrumb', `<a href="/">Home</a><a href="${categoryPath(category)}">${esc(category.label)}</a><span aria-current="page">${esc(p.name)}</span>`);
    html = fill(html, 'pdpRoot', `
          <div class="pdp-gallery-col"><div class="pdp-stage"><img src="${esc(p.image)}" alt="${esc(p.name)}" fetchpriority="high" width="960" height="720"></div></div>
          <div class="pdp-info-col">
            <h1 class="pdp-title">${esc(p.name)}</h1>
            <p class="pdp-description">${esc(p.description)}</p>
            <dl class="pdp-spec-list">
              <div><dt>Model Code</dt><dd>${esc(p.sku)}</dd></div>
              <div><dt>Dimensions</dt><dd>${esc(p.dimensions)}</dd></div>
              <div><dt>Specification</dt><dd>${esc(p.specTag)}</dd></div>
              <div><dt>Mahogany Option</dt><dd>${taka(p.mahogany)}</dd></div>
              <div><dt>Segun Option</dt><dd>${taka(p.teak)}</dd></div>
            </dl>
          </div>`);
    html = fill(html, 'pdpRelatedTitle', `More in ${esc(category.label)}`);
    return fill(html, 'pdpRelatedGrid', cards(related.slice(0, 4)));
  });
}

const notFound = (store) => ({ status: 404, html: build(store, 'not-found', { title: 'Page not found | SAKAN', description: 'This page does not exist.', noindex: true }) });

/** Answers a public path with { html }, { redirect } or a 404 page. */
export function renderPath(store, pathname, query) {
  const go = (to) => {
    const rest = new URLSearchParams(query);
    rest.delete('id');
    rest.delete('category');
    if (rest.get('wood') === 'mahogany') rest.delete('wood');
    const tail = rest.toString();
    return { redirect: to + (tail ? `?${tail}` : '') };
  };
  if (pathname.endsWith('.html')) return { redirect: (pathname.slice(0, -5).replace(/\/index$/, '/') || '/') + (query.toString() ? `?${query}` : '') };
  if (pathname === '/home') return go('/');
  if (pathname === '/timber-guide') return go('/wood-guide');
  if (pathname === '/product') return go(store.products.find((p) => p.id === Number(query.get('id'))) ? productPath(store.products.find((p) => p.id === Number(query.get('id')))) : '/collection');
  if (pathname === '/collection') {
    const category = store.categories.find((c) => c.id === query.get('category'));
    return category ? go(categoryPath(category)) : { html: collectionPage(store) };
  }
  const main = Object.keys(MAIN).find((name) => MAIN[name][0] === pathname);
  if (main) return { html: mainPage(store, main) };
  if (pathname === '/account') return { html: build(store, 'account', { title: 'Your Account | SAKAN', description: 'Sign in to see your SAKAN orders, or track an order.', noindex: true }) };
  const [, kind, id, extra] = pathname.split('/');
  if (!extra && kind === 'collection') {
    const category = store.categories.find((c) => c.id === id);
    if (category) return { html: collectionPage(store, category) };
  }
  if (!extra && kind === 'product') {
    const product = store.products.find((p) => p.slug === id);
    if (product) return { html: productPage(store, product) };
  }
  return notFound(store);
}

export function sitemap(store) {
  const urls = [
    ...['/', '/categories', '/collection', '/room-view', '/wood-guide', '/contact'].map((url) => ({ url })),
    ...store.categories.filter((c) => c.count).map((c) => ({ url: categoryPath(c) })),
    ...store.products.map((p) => ({ url: productPath(p), image: absolute(shareImage(p.image)), date: p.updatedAt }))
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(({ url, image, date }) => `  <url><loc>${SITE}${url}</loc>${date ? `<lastmod>${new Date(date).toISOString().slice(0, 10)}</lastmod>` : ''}${image ? `<image:image><image:loc>${esc(image)}</image:loc></image:image>` : ''}</url>`).join('\n')}
</urlset>
`;
}

/** The catalogue as app.js reads it. */
const versions = new WeakMap();
/** Changes with the products and settings, so browsers can keep /store.js?v=… for good. */
export function storeVersion(store) {
  if (!versions.has(store)) versions.set(store, createHash('sha256').update(storeScript(store)).digest('hex').slice(0, 12));
  return versions.get(store);
}
export function storeScript({ categories, products, settings, ordering }) {
  const { seo, suites, ...shop } = settings;
  const count = (s) => s.replace(/\{\{count\}\}/g, String(products.length));
  const all = { id: 'all', label: 'All Furniture', count: products.length, heading: count(seo.collection.heading), title: count(seo.collection.title), intro: count(seo.collection.intro) };
  const slim = products.map(({ active, sort, updatedAt, ...p }) => p);
  return `window.SAKAN_SHOP = ${scriptJson({ ...shop, ordering, mail: canMail() })};
window.SAKAN_CATEGORIES = ${scriptJson([all, ...categories.map(({ id, label, count: n, heading, title, intro }) => ({ id, label, count: n, heading, title, intro }))])};
window.SAKAN_PRODUCTS = ${scriptJson(slim)};
`;
}
