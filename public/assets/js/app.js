/**
 * SAKAN INDUSTRIES LIMITED — Multi-Page Storefront Application
 * Shared by every storefront page. Products, categories and settings come from /store.js.
 */

(() => {
  'use strict';

  const PRODUCTS = window.SAKAN_PRODUCTS || [];
  const CATEGORIES = window.SAKAN_CATEGORIES || [];
  const SHOP = window.SAKAN_SHOP || { ordering: false, offer: {}, contact: {}, delivery: {}, payment: {}, advance: { standard: 10, custom: 50 }, productPage: { points: [] }, rooms: [] };
  const PAGE = document.body.dataset.page || 'home';

  const params = new URLSearchParams(window.location.search);
  // Category and product pages name their own content; old ?category= and ?id= links still work.
  const initialCat = document.body.dataset.category || params.get('category');
  const validCat = CATEGORIES.some((c) => c.id === initialCat) ? initialCat : 'all';
  const initialProductId = Number(document.body.dataset.productId || params.get('id')) || 1;
  const initialPdpWood = params.get('wood') === 'teak' ? 'teak'
    : (params.get('wood') === 'mahogany' ? 'mahogany' : (localStorage.getItem('sakan_wood') || 'mahogany'));

  const readList = (key) => {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };
  // The cart and wishlist stay on this device, and each account has its own.
  const owner = () => localStorage.getItem('sakan_uid') || 'guest';
  const own = (name) => `sakan_${name}:${owner()}`;
  for (const name of ['cart', 'wishlist']) {
    const old = localStorage.getItem(`sakan_${name}`);
    if (old !== null) {
      if (localStorage.getItem(`sakan_${name}:guest`) === null) localStorage.setItem(`sakan_${name}:guest`, old);
      localStorage.removeItem(`sakan_${name}`);
    }
  }
  const readCart = (key = own('cart')) => readList(key).filter((i) => i && i.qty > 0 && (!PRODUCTS.length || PRODUCTS.some((p) => p.id === i.id)));

  const state = {
    user: null,
    pdpPhoto: 0,
    globalWood: localStorage.getItem('sakan_wood') || 'mahogany',
    cardWoodOverrides: {},
    category: validCat,
    search: params.get('q') || '',
    sort: 'serial',
    wishlistOnly: params.get('wishlist') === '1',
    pdpId: PRODUCTS.some((p) => p.id === initialProductId) ? initialProductId : PRODUCTS[0]?.id,
    pdpWood: initialPdpWood,
    quickViewId: 1,
    quickViewWood: 'mahogany',
    heroSlide: 0,
    wishlist: readList(own('wishlist')),
    compare: readList('sakan_compare').filter((id) => PRODUCTS.some((p) => p.id === id)),
    cart: readCart()
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const OFFER = SHOP.offer.enabled ? SHOP.offer.percent : 0;
  const offerPill = OFFER ? `<span class="offer-pill">${OFFER}% OFF</span>` : '';
  const wasPrice = (price) => (OFFER ? `<span class="price-regular">${formatTaka(getRegularPrice(price))}</span>` : '');
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  const advanceRate = (p) => p.advance ?? SHOP.advance.standard;
  const advanceOf = (price, rate) => Math.round((price * rate) / 100);
  const WHATSAPP_ICON = '<svg class="whatsapp-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 1.8a8.2 8.2 0 1 1-4.2 15.25l-.3-.18-2.95.77.79-2.87-.2-.31A8.2 8.2 0 0 1 12 3.8Zm-3.3 4c-.2 0-.5.08-.75.35-.26.28-1 .96-1 2.35s1.02 2.73 1.16 2.92c.14.19 2 3.05 4.84 4.28 2.4.94 2.88.76 3.4.71.52-.05 1.68-.69 1.91-1.35.24-.66.24-1.23.17-1.35-.07-.12-.26-.19-.54-.33-.28-.14-1.68-.83-1.94-.92-.26-.1-.45-.14-.64.14-.19.28-.73.92-.9 1.11-.17.19-.33.21-.61.07-.28-.14-1.2-.44-2.28-1.4-.84-.75-1.41-1.68-1.58-1.96-.16-.28-.02-.44.13-.58.13-.13.28-.33.42-.5.14-.16.19-.28.28-.47.1-.19.05-.35-.02-.5-.07-.14-.64-1.54-.87-2.1-.23-.55-.46-.48-.64-.48l-.54-.01Z"/></svg>';
  /** A WhatsApp chat with the message already typed, or null while the shop has no WhatsApp number. */
  const whatsappLink = (message) => {
    const number = String(SHOP.contact.whatsapp || '').replace(/\D/g, '').replace(/^01/, '8801');
    return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : null;
  };

  /** Calls the shop's API; throws an Error with a message fit to show. */
  async function api(method, path, body) {
    let response;
    try {
      response = await fetch(`/api${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
    } catch {
      throw new Error('No connection. Please check your internet and try again.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: response.status });
    return data;
  }

  function getRegularPrice(offerPrice) {
    return Math.round(offerPrice / (1 - OFFER / 100));
  }

  function getSavingsAmount(offerPrice) {
    return Math.max(0, getRegularPrice(offerPrice) - offerPrice);
  }

  function formatTaka(amount) {
    const hasFraction = Math.round(amount * 100) % 100 !== 0;
    const formatted = amount.toLocaleString('en-IN', {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: hasFraction ? 2 : 0
    });
    return `৳ ${formatted}`;
  }

  function getCategoryLabel(catId) {
    const cat = CATEGORIES.find((c) => c.id === catId);
    return cat ? cat.label : catId;
  }

  function productUrl(p, wood) {
    return `/product/${p.slug}${wood === 'teak' ? '?wood=teak' : ''}`;
  }

  function smallImage(p) {
    return p.image.replace(/\.webp$/, '-sm.webp');
  }

  // As in render.mjs: photos sent in the admin panel have a 640px copy, room photos an 828px one.
  function photoSizes(url) {
    if (!/\.webp$/.test(url)) return '';
    const small = url.includes('/scenes/') ? 828 : 640;
    return `${url.replace(/\.webp$/, '-sm.webp')} ${small}w, ${url} 1600w`;
  }

  function getCardWood(productId) {
    return state.cardWoodOverrides[productId] || state.globalWood;
  }

  function getWoodLabel(wood) {
    return wood === 'teak' ? 'Segun' : 'Mahogany';
  }

  function saveState() {
    localStorage.setItem('sakan_wood', state.globalWood);
    localStorage.setItem(own('wishlist'), JSON.stringify(state.wishlist));
    localStorage.setItem('sakan_compare', JSON.stringify(state.compare));
    localStorage.setItem(own('cart'), JSON.stringify(state.cart));
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
  }

  /* ==========================================================================
     Inject Shared Native <dialog> Suite, Compare Tray & Toast Across All Pages
     ========================================================================== */
  function injectSharedOverlays() {
    if (!$('#scrollProgress')) {
      document.body.insertAdjacentHTML('afterbegin', '<div class="scroll-progress" id="scrollProgress" aria-hidden="true"></div>');
    }
    if ($('#quickViewDialog')) return;
    const html = `
      <div class="compare-tray" id="compareTray" hidden aria-live="polite">
        <div class="compare-tray-items" id="compareTrayItems"></div>
        <button type="button" class="btn btn-primary btn-sm" id="openCompareBtn">Compare</button>
        <button type="button" class="btn btn-ghost btn-sm" style="color: var(--ink-on-dark-muted);" id="clearCompareBtn">Clear</button>
      </div>

      <button type="button" class="to-top" id="toTop" aria-label="Back to top">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"></path><path d="m6 11 6-6 6 6"></path></svg>
      </button>

      <dialog id="quickViewDialog" class="modal-dialog" closedby="any" aria-labelledby="qvTitle">
        <div class="modal-header">
          <h2 class="modal-title" id="qvTitle">Product Details</h2>
          <div style="display:flex; align-items:center; gap:6px;">
            <button type="button" class="icon-btn" id="qvPrevBtn" aria-label="Previous product">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"></path></svg>
            </button>
            <button type="button" class="icon-btn" id="qvNextBtn" aria-label="Next product">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>
            </button>
            <form method="dialog">
              <button type="submit" class="icon-btn" value="close" aria-label="Close quick view" autofocus>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
              </button>
            </form>
          </div>
        </div>
        <div class="modal-body" id="qvBody"></div>
      </dialog>

      <dialog id="cartDrawer" class="drawer-dialog" closedby="any" aria-labelledby="cartDrawerTitle">
        <div class="modal-header">
          <h2 class="modal-title" id="cartDrawerTitle">Your Shopping Cart</h2>
          <form method="dialog">
            <button type="submit" class="icon-btn" value="close" aria-label="Close cart" autofocus>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
            </button>
          </form>
        </div>
        <div class="drawer-body" id="cartDrawerBody"></div>
        <div class="drawer-footer" id="cartDrawerFooter"></div>
      </dialog>

      <dialog id="checkoutDialog" class="modal-dialog modal-dialog--narrow" closedby="any" aria-labelledby="checkoutTitle">
        <div class="modal-header">
          <h2 class="modal-title" id="checkoutTitle">Checkout</h2>
          <form method="dialog">
            <button type="submit" class="icon-btn" value="close" aria-label="Close checkout" autofocus>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
            </button>
          </form>
        </div>
        <div class="modal-body" id="checkoutBody"></div>
      </dialog>

      <dialog id="compareDialog" class="modal-dialog" closedby="any" aria-labelledby="compareTitle">
        <div class="modal-header">
          <h2 class="modal-title" id="compareTitle">Compare Solid Wood Models</h2>
          <form method="dialog">
            <button type="submit" class="icon-btn" value="close" aria-label="Close compare" autofocus>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
            </button>
          </form>
        </div>
        <div class="modal-body" id="compareBody"></div>
      </dialog>

      <dialog id="searchDialog" class="modal-dialog" closedby="any" aria-labelledby="searchDialogTitle">
        <div class="modal-header">
          <h2 class="modal-title" id="searchDialogTitle">Search Collection</h2>
          <form method="dialog">
            <button type="submit" class="icon-btn" value="close" aria-label="Close search">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
            </button>
          </form>
        </div>
        <div class="modal-body">
          <label for="modalSearchInput" class="sr-only">Search catalog</label>
          <input type="search" id="modalSearchInput" class="input-field" autofocus placeholder="Search by furniture name, room, or model number (e.g., King Bed, Sofa, Door)...">
          <div class="search-results-list" id="modalSearchResults"></div>
        </div>
      </dialog>

      <dialog id="mobileNavDialog" class="drawer-dialog drawer-dialog--left" closedby="any" aria-labelledby="mobileNavTitle">
        <div class="modal-header">
          <h2 class="modal-title" id="mobileNavTitle">SAKAN</h2>
          <form method="dialog">
            <button type="submit" class="icon-btn" value="close" aria-label="Close menu" autofocus>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
            </button>
          </form>
        </div>
        <nav class="drawer-body" aria-label="Mobile navigation" style="display:flex; flex-direction:column; gap:8px;">
          <a href="/" class="nav-link ${PAGE === 'home' ? 'is-active' : ''}">Home</a>
          <a href="/categories" class="nav-link ${PAGE === 'categories' ? 'is-active' : ''}">Categories</a>
          <a href="/collection" class="nav-link ${PAGE === 'collection' ? 'is-active' : ''}">Collection (${PRODUCTS.length})</a>
          <a href="/room-view" class="nav-link ${PAGE === 'room-view' ? 'is-active' : ''}">Shop the Room</a>
          <a href="/wood-guide" class="nav-link ${PAGE === 'wood-guide' ? 'is-active' : ''}">Wood Guide</a>
          <a href="/contact" class="nav-link ${PAGE === 'contact' ? 'is-active' : ''}">Contact</a>
          <a href="/account" class="nav-link ${PAGE === 'account' ? 'is-active' : ''}">My Account &amp; Orders</a>
        </nav>
      </dialog>

      <div class="toast" id="toast" role="status" aria-live="polite"></div>
    `;
    document.body.insertAdjacentHTML('beforeend', html);
  }

  /* ==========================================================================
     Modern Web Guidance: Dialog Reset & Light-Dismiss Fallback
     ========================================================================== */
  function installDialogFallbacks() {
    $$('dialog').forEach((dialog) => {
      dialog.addEventListener('close', () => {
        dialog.returnValue = '';
      });
    });

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dialog of $$('dialog[closedby="any"]')) {
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => {
          pressedOutside = outside(e, dialog);
        });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e, dialog)) dialog.close();
        });
      }
    }
  }

  function syncGlobalWoodUI() {
    $$('[data-global-wood]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.globalWood === state.globalWood));
    });
  }

  /* ==========================================================================
     Shared Product Card Renderer (Used on Home Featured & Full Collection Page)
     ========================================================================== */
  function renderProductCard(p) {
    const wood = getCardWood(p.id);
    const activePrice = p[wood];
    const altWood = wood === 'mahogany' ? 'teak' : 'mahogany';
    const altPrice = p[altWood];
    const altLabel = altWood === 'teak' ? 'Segun' : 'Mahogany';
    const isSaved = state.wishlist.includes(p.id);
    const isCompared = state.compare.includes(p.id);

    const detailUrl = productUrl(p, wood);

    return `
      <article class="product-card" data-product-id="${p.id}">
        <div class="product-media">
          <a href="${detailUrl}" class="product-media-link" aria-label="View details for ${p.name}">
            <img src="${smallImage(p)}" alt="${p.name}" loading="lazy" width="480" height="360">
          </a>
          <span class="product-serial">#${String(p.id).padStart(2, '0')}</span>
          <div class="product-actions">
            <button type="button" class="card-action-btn" data-quickview="${p.id}" aria-label="Quick view ${p.name}" title="Quick View">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
            </button>
            <button type="button" class="card-action-btn ${isSaved ? 'is-active' : ''}" data-wishlist="${p.id}" aria-label="Save ${p.name} to wishlist" aria-pressed="${isSaved}" title="Wishlist">
              <svg viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path>
              </svg>
            </button>
            <button type="button" class="card-action-btn ${isCompared ? 'is-active' : ''}" data-compare="${p.id}" aria-label="Compare ${p.name}" aria-pressed="${isCompared}" title="Compare">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m16 3 4 4-4 4"></path><path d="M20 7H4"></path>
                <path d="m8 21-4-4 4-4"></path><path d="M4 17h16"></path>
              </svg>
            </button>
          </div>
        </div>

        <div class="product-body">
          <div class="product-cat-label">
            <span>${getCategoryLabel(p.category)}</span>
            <span>${p.specTag}</span>
          </div>

          <h3 class="product-title">
            <a href="${detailUrl}">${p.name}</a>
          </h3>

          <div class="card-wood-selector" role="group" aria-label="Select wood for ${p.name}">
            <button type="button" class="wood-chip" data-card-wood="${p.id}:mahogany" aria-pressed="${wood === 'mahogany'}">
              <span class="wood-dot wood-dot--mahogany" aria-hidden="true"></span>
              <span>Mahogany</span>
            </button>
            <button type="button" class="wood-chip" data-card-wood="${p.id}:teak" aria-pressed="${wood === 'teak'}">
              <span class="wood-dot wood-dot--teak" aria-hidden="true"></span>
              <span>Segun</span>
            </button>
          </div>

          <div class="product-footer">
            <div class="price-block">
              ${OFFER ? `<div class="price-row-inline">${wasPrice(activePrice)}${offerPill}</div>` : ''}
              <span class="price-main">${formatTaka(activePrice)}</span>
              <span class="price-alt">${altLabel}: ${formatTaka(altPrice)}</span>
            </div>
            ${p.inStock ? `<button type="button" class="add-cart-btn" data-add-cart="${p.id}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 5v14"></path><path d="M5 12h14"></path>
              </svg>
              <span>Add</span>
            </button>` : '<span class="stock-out">Out of stock</span>'}
          </div>
        </div>
      </article>
    `;
  }

  /* ==========================================================================
     Page-Specific Renderers
     ========================================================================== */
  function renderFeaturedGrid() {
    const grid = $('#featuredProductGrid');
    if (!grid) return;
    const picks = PRODUCTS.filter((p) => p.featured).slice(0, 8);
    grid.innerHTML = picks.map(renderProductCard).join('');
    observeScrollReveals(grid);
  }

  function renderCategoryTabs() {
    const tablist = $('#categoryTablist');
    if (!tablist) return;
    tablist.innerHTML = CATEGORIES.map((cat) => {
      const selected = state.category === cat.id;
      return `
        <button
          type="button"
          class="tab-btn"
          role="tab"
          id="tab-${cat.id}"
          data-cat="${cat.id}"
          aria-selected="${selected}"
          tabindex="${selected ? '0' : '-1'}"
          ${selected ? 'focusgroupstart' : ''}
        >
          <span>${cat.label}</span>
          <span class="tab-count">${cat.count}</span>
        </button>
      `;
    }).join('');

    const panel = $('#catalogPanel');
    if (panel) panel.setAttribute('aria-labelledby', `tab-${state.category}`);
  }

  function selectCategory(catId, focusTab = false) {
    state.category = catId;
    const url = new URL(window.location.href);
    url.searchParams.delete('category');
    url.pathname = catId === 'all' ? '/collection' : `/collection/${catId}`;
    window.history.replaceState({}, '', url);

    const category = CATEGORIES.find((c) => c.id === catId);
    if (category) {
      document.title = category.title;
      const heading = $('#collectionHeading');
      const intro = $('#collectionIntro');
      if (heading) heading.textContent = category.heading;
      if (intro) intro.textContent = category.intro;
    }

    renderCategoryTabs();
    renderCatalog();
    const activeTab = $(`#tab-${catId}`);
    if (activeTab) {
      activeTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (focusTab) activeTab.focus();
    }
  }

  function renderCatalog() {
    const grid = $('#productGrid');
    const countEl = $('#catalogCountText');
    if (!grid) return;

    const q = state.search.trim().toLowerCase();
    let list = PRODUCTS.filter((p) => {
      if (state.category !== 'all' && p.category !== state.category) return false;
      if (state.wishlistOnly && !state.wishlist.includes(p.id)) return false;
      if (q) {
        const hay = `${p.id} ${p.sku} ${p.name} ${p.specTag} ${p.dimensions} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const priceKey = state.globalWood;
    if (state.sort === 'price-asc') {
      list = [...list].sort((a, b) => a[priceKey] - b[priceKey]);
    } else if (state.sort === 'price-desc') {
      list = [...list].sort((a, b) => b[priceKey] - a[priceKey]);
    } else if (state.sort === 'featured') {
      list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.bestseller) - Number(a.bestseller));
    }

    if (countEl) {
      countEl.textContent = `${list.length} ${list.length === 1 ? 'model' : 'models'}`;
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align:center; padding: 48px 16px; background: var(--bg-surface); border:1px solid var(--border-hairline); border-radius: var(--radius-card);">
          <p style="margin:0 0 12px; color:var(--ink-secondary);">No solid wood pieces match your current filter.</p>
          <button type="button" class="btn btn-secondary btn-sm" id="resetCatalogFiltersBtn">Reset Filters</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map(renderProductCard).join('');
    observeScrollReveals(grid);
  }

  function initRoomExplorer() {
    const explorer = $('.room-explorer');
    if (!explorer) return;

    // Pins whose product is no longer sold are left out.
    const rooms = Object.fromEntries(SHOP.rooms.map((room) => [room.id, { ...room, pieces: room.pieces.filter((x) => PRODUCTS.some((p) => p.id === x.id)) }]));
    const roomPhoto = $('#roomPhoto');
    const pins = $('#roomPins');
    const productImage = $('#roomProductImage');
    const save = $('.room-save', explorer);
    const finishes = $('.room-finishes', explorer);
    const lightbox = $('#roomLightbox');
    const roomButtons = $$('[data-room]', explorer).filter((button) => {
      const usable = rooms[button.dataset.room]?.pieces.length > 0;
      button.hidden = !usable;
      return usable;
    });
    if (!roomButtons.length) {
      explorer.hidden = true;
      return;
    }
    const stage = $('.room-3d', explorer);
    const pins3d = $('.room-3d-pins', explorer);
    const list = $('.room-list', explorer);
    const full = $('.room-full', explorer);
    let room;
    let pieces;
    let position;
    let product;
    let three;           // the 3D module, its viewer and rooms, once someone has opened it
    let in3d = false;

    const setPhoto = (photo, url, sizes) => {
      if (photo.getAttribute('src') === url) return;
      photo.sizes = sizes;
      photo.srcset = photoSizes(url);
      photo.src = url;
    };

    // Fade only after the new photograph has loaded, never when changing wood.
    for (const photo of [roomPhoto, productImage]) {
      photo.addEventListener('load', () => {
        if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
          photo.animate?.([{ opacity: 0.5 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' });
        }
      });
    }

    $('.room-offer', explorer).textContent = OFFER ? `${OFFER}% off` : '';
    $('.room-offer', explorer).hidden = !OFFER;
    for (const wood of ['mahogany', 'teak']) {
      finishes.insertAdjacentHTML('beforeend', `
        <label class="room-finish">
          <input type="radio" name="roomWood" value="${wood}">
          <span class="finish-name"><span class="wood-dot wood-dot--${wood}" aria-hidden="true"></span>${getWoodLabel(wood)}</span>
          <span class="finish-prices num"><strong></strong><s></s></span>
        </label>
      `);
    }

    function syncWood() {
      const wood = getCardWood(product.id);
      for (const input of $$('input', finishes)) input.checked = input.value === wood;
      $('#roomDetails').href = productUrl(product, wood);
      $('#roomAdd').setAttribute('aria-label', `Add to Cart: ${product.name}, ${getWoodLabel(wood)}`);
      if (in3d) three.viewer.woods(Object.fromEntries(pieces.map((piece) => [piece.id, getCardWood(piece.id)])));
    }

    function syncWishlist() {
      save.setAttribute('aria-pressed', String(state.wishlist.includes(product.id)));
    }

    function showPiece(index, look = true) {
      position = (index + pieces.length) % pieces.length;
      product = PRODUCTS.find(item => item.id === pieces[position].id);
      for (const pin of $$('[data-piece]', explorer)) pin.setAttribute('aria-pressed', String(Number(pin.dataset.piece) === position));
      if (in3d) {
        if (look) stage.classList.add('is-touched');
        three.viewer.select(pieces[position], look);
        const chip = list.children[position];
        list.scrollTo({ left: chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
      }
      $('#piecePosition').textContent = `${String(position + 1).padStart(2, '0')} / ${String(pieces.length).padStart(2, '0')}`;
      setPhoto(productImage, product.image, '(max-width: 600px) 40vw, 480px');
      productImage.alt = product.name;
      $('#roomProductCode').textContent = `${product.sku}  ·  ${getCategoryLabel(product.category)}`;
      $('#roomProductTitle').textContent = product.name;
      $('#roomDimensions').textContent = product.dimensions;
      for (const label of $$('.room-finish', finishes)) {
        const price = product[$('input', label).value];
        $('strong', label).textContent = formatTaka(price);
        $('s', label).textContent = OFFER ? formatTaka(getRegularPrice(price)) : '';
      }
      save.dataset.wishlist = product.id;
      $('#roomAdd').dataset.addCart = product.id;
      $('#roomAdd').disabled = !product.inStock;
      syncWood();
      syncWishlist();
    }

    const pinHtml = (name, i, placement, style = '') => `
        <button type="button" class="hotspot-pin" ${style} data-piece="${i}"
                aria-label="${i + 1}. ${name}" aria-controls="hotspotCard">
          <span class="pin-number">${i + 1}</span>
          <span class="pin-caption" data-placement="${placement}" aria-hidden="true">${name}</span>
        </button>
      `;

    function showRoom(button) {
      room = button.dataset.room;
      for (const option of roomButtons) option.setAttribute('aria-pressed', String(option === button));
      if (in3d && !pieces3d(room).length) return showView(false);
      if (in3d) {
        pieces = pieces3d(room);
        pins3d.innerHTML = pieces.map(({ name }, i) => pinHtml(name, i, 'center')).join('');
        list.innerHTML = pieces.map(({ name }, i) => `<button type="button" data-piece="${i}"><span class="num">${i + 1}</span>${name}</button>`).join('');
        pieces = pieces.map((piece, i) => ({ ...piece, element: pins3d.children[i] }));
        three.viewer.show(room, pieces);
      } else {
        pieces = rooms[room].pieces;
        setPhoto(roomPhoto, rooms[room].image, '(max-width: 900px) 100vw, 60vw');
        roomPhoto.alt = rooms[room].alt;
        roomPhoto.parentElement.dataset.scene = room;
        pins.innerHTML = pieces.map(({ name, x, y }, i) => pinHtml(name, i, x < 15 ? 'left-edge' : y < 50 ? 'upper' : 'center', `style="left:${x}%;top:${y}%"`)).join('');
      }
      showPiece(0, false);
    }

    /* ---- Photo or 3D ---- */
    const viewButtons = $$('[data-view]', explorer);
    const pieces3d = (id) => (three?.ROOMS[id]?.pieces || []).filter((x) => PRODUCTS.some((p) => p.id === x.id));

    async function open3d() {
      if (three?.viewer) return;
      three = { ...(await import('/assets/js/room-3d.js?v=2')) };
      const touched = () => stage.classList.add('is-touched');
      three.viewer = three.createViewer($('canvas', stage), {
        pick(id) {
          touched();
          showPiece(pieces.findIndex((piece) => piece.id === id), false);
        },
        moved: touched,
        busy: (busy) => { $('.room-loading', stage).textContent = busy ? 'Loading 3D room…' : ''; },
        lost: leave3d
      });
    }

    // Older phones and lost connections go back to the photo.
    function leave3d(error) {
      console.warn(error);
      three = null;
      $('.room-mode', explorer).hidden = true;
      if (in3d) showView(false);
      showToast('The 3D view is not available right now');
    }

    function showView(on) {
      const kept = product?.id;
      in3d = on;
      explorer.classList.toggle('is-3d', on);
      if (!on) fullScreen(false);
      stage.hidden = !on;
      roomPhoto.parentElement.hidden = on;
      $('.room-pieces', explorer).hidden = !on;
      $('.room-expand', explorer).hidden = on;
      full.hidden = !on;
      for (const button of viewButtons) button.setAttribute('aria-pressed', String((button.dataset.view === '3d') === on));
      showRoom(roomButtons.find((button) => button.dataset.room === room));
      const same = pieces.findIndex((piece) => piece.id === kept);
      if (same > 0) showPiece(same);
    }

    function fullScreen(on) {
      if (explorer.classList.contains('is-full') === on) return;
      explorer.classList.toggle('is-full', on);
      full.setAttribute('aria-pressed', String(on));
      full.setAttribute('aria-label', on ? 'Close full screen' : 'Full screen');
      for (let part = explorer; part !== document.body; part = part.parentElement) {
        for (const other of part.parentElement.children) {
          if (other !== part && !other.matches('dialog, script, .toast')) other.inert = on;
        }
      }
      document.documentElement.classList.toggle('has-full-room', on);
    }

    for (const button of viewButtons) {
      const wants3d = button.dataset.view === '3d';
      if (wants3d) button.addEventListener('pointerenter', () => import('/assets/js/room-3d.js?v=2').catch(() => {}), { once: true });
      button.addEventListener('click', async () => {
        if (wants3d === in3d) return;
        try {
          if (wants3d) await open3d();
          if (wants3d !== in3d) showView(wants3d);
        } catch (error) {
          leave3d(error);
        }
      });
    }
    full.addEventListener('click', () => fullScreen(!explorer.classList.contains('is-full')));
    explorer.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && explorer.classList.contains('is-full')) {
        fullScreen(false);
        full.focus();
      }
    });
    for (const button of $$('[data-zoom]', stage)) button.addEventListener('click', () => three.viewer.zoom(Number(button.dataset.zoom)));

    for (const button of roomButtons) {
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-pressed') !== 'true') showRoom(button);
      });
    }
    for (const group of [pins, pins3d, list]) {
      group.addEventListener('click', event => {
        const pin = event.target.closest('[data-piece]');
        if (pin) showPiece(Number(pin.dataset.piece));
      });
    }
    for (const button of $$('[data-piece-step]', explorer)) {
      button.addEventListener('click', () => showPiece(position + Number(button.dataset.pieceStep)));
    }
    finishes.addEventListener('change', event => {
      state.cardWoodOverrides[product.id] = event.target.value;
      syncWood();
    });
    for (const button of $$('[data-enlarge]', explorer)) {
      button.addEventListener('click', () => {
        const source = document.getElementById(button.dataset.enlarge);
        const photo = $('img', lightbox);
        photo.src = source.src;
        photo.alt = source.alt;
        lightbox.showModal();
      });
    }
    showRoom(roomButtons[0]);
    if (location.hash === '#3d') viewButtons.find((button) => button.dataset.view === '3d').click();
    return { syncWood, syncWishlist };
  }

  /* ==========================================================================
     Dedicated Product Details Page Renderer (product.html)
     ========================================================================== */
  function neighbours(productId) {
    const at = PRODUCTS.findIndex((x) => x.id === productId);
    return [PRODUCTS.at(at - 1), PRODUCTS[(at + 1) % PRODUCTS.length]];
  }

  function renderProductDetailPage() {
    const root = $('#pdpRoot');
    if (!root) return;
    const p = PRODUCTS.find((item) => item.id === state.pdpId) || PRODUCTS[0];
    if (!p) return;

    // Old /product?id= links move to the product's own page.
    if (!document.body.dataset.productId) {
      window.location.replace(params.has('id') ? productUrl(p, state.pdpWood) : '/collection');
      return;
    }

    const [prevProd, nextProd] = neighbours(p.id);
    const pager = $('#pdpPager');
    if (pager && prevProd && nextProd) {
      pager.innerHTML = `
        <a href="${productUrl(prevProd, state.pdpWood)}" aria-label="Previous model: ${prevProd.name}">← #${String(prevProd.id).padStart(2, '0')}</a>
        <a href="${productUrl(nextProd, state.pdpWood)}" aria-label="Next model: ${nextProd.name}">#${String(nextProd.id).padStart(2, '0')} →</a>
      `;
    }

    const activePrice = p[state.pdpWood];
    const savings = getSavingsAmount(activePrice);
    const photos = [p.image, ...p.gallery];
    const photo = photos[state.pdpPhoto] || p.image;
    const diff = p.teak - p.mahogany;
    const isSaved = state.wishlist.includes(p.id);
    const isCompared = state.compare.includes(p.id);

    root.innerHTML = `
      <div class="pdp-gallery-col">
        <div class="pdp-stage">
          <img src="${photo}" alt="${p.name}" fetchpriority="high" width="960" height="720">
          <span class="pdp-finish-badge">
            <span class="wood-dot wood-dot--${state.pdpWood}" aria-hidden="true"></span>
            <span>Selected Finish: ${getWoodLabel(state.pdpWood)}</span>
          </span>
          <button type="button" class="pdp-zoom-btn" id="pdpZoomBtn" aria-label="Enlarge photograph">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" x2="16.65" y1="21" y2="16.65"></line>
              <line x1="11" x2="11" y1="8" y2="14"></line>
              <line x1="8" x2="14" y1="11" y2="11"></line>
            </svg>
            <span>Enlarge View</span>
          </button>
        </div>
        ${photos.length > 1 ? `<div class="pdp-thumbs">${photos.map((url, i) => `
          <button type="button" data-pdp-photo="${i}" aria-pressed="${url === photo}" aria-label="Photo ${i + 1} of ${photos.length}"><img src="${smallImage({ image: url })}" alt="" width="88" height="66"></button>`).join('')}</div>` : ''}
        ${SHOP.productPage.imageNote ? `<p class="pdp-image-note">${SHOP.productPage.imageNote}</p>` : ''}

        <div class="pdp-craft-strip">
          ${SHOP.productPage.points.map((point) => `<div class="pdp-craft-pill"><strong>${point.title}</strong><span>${point.text}</span></div>`).join('')}
        </div>
      </div>

      <div class="pdp-info-col">
        <h1 class="pdp-title">${p.name}</h1>
        <p class="pdp-description">${p.description}</p>

        <div class="pdp-price-header">
          <div class="pdp-price-stack">
            ${OFFER ? `<div class="pdp-price-was">${wasPrice(activePrice)}${offerPill}</div>` : ''}
            <span class="pdp-price-main">${formatTaka(activePrice)}</span>
          </div>
          <div style="text-align:right;">
            ${OFFER ? `<span class="pdp-savings-text" style="display:block;">You save ${formatTaka(savings)}</span>` : ''}
            <span class="pdp-price-note">${getWoodLabel(state.pdpWood)} · Factory Direct</span>
          </div>
        </div>

        <p class="pdp-timber-label">Select Solid Wood</p>
        <div class="pdp-timber-grid" role="group" aria-label="Choose solid wood for ${p.name}">
          <button type="button" class="pdp-timber-card" data-pdp-wood="mahogany" aria-pressed="${state.pdpWood === 'mahogany'}">
            <span class="price-tile-label"><span class="wood-dot wood-dot--mahogany"></span>Mahogany Wood</span>
            ${wasPrice(p.mahogany)}
            <span class="qv-wood-price">${formatTaka(p.mahogany)}</span>
            <span class="pdp-timber-sub">Warm walnut-sienna grain</span>
          </button>
          <button type="button" class="pdp-timber-card" data-pdp-wood="teak" aria-pressed="${state.pdpWood === 'teak'}">
            <span class="price-tile-label"><span class="wood-dot wood-dot--teak"></span>Segun Wood</span>
            ${wasPrice(p.teak)}
            <span class="qv-wood-price">${formatTaka(p.teak)}</span>
            <span class="pdp-timber-sub">Oil-rich golden Segun (+${formatTaka(diff)})</span>
          </button>
        </div>

        <div class="pdp-actions-row">
          <div class="qty-stepper">
            <button type="button" id="pdpQtyMinus" aria-label="Decrease quantity">−</button>
            <input type="number" id="pdpQtyInput" value="1" min="1" max="50" aria-label="Quantity">
            <button type="button" id="pdpQtyPlus" aria-label="Increase quantity">+</button>
          </div>
          <button type="button" class="btn btn-primary" style="flex:1;" id="pdpAddCartBtn" ${p.inStock ? '' : 'disabled'}>
            ${p.inStock ? `Add to Cart · <span class="num">${formatTaka(activePrice)}</span>` : 'Out of stock'}
          </button>
          <button type="button" class="icon-btn" data-wishlist="${p.id}" aria-label="Save to wishlist" aria-pressed="${isSaved}" style="border:1px solid var(--border-medium);" title="Save to Wishlist">
            <svg viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path>
            </svg>
          </button>
          <button type="button" class="icon-btn ${isCompared ? 'is-active' : ''}" data-compare="${p.id}" aria-label="Compare model" aria-pressed="${isCompared}" style="border:1px solid var(--border-medium);" title="Compare">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m16 3 4 4-4 4"></path><path d="M20 7H4"></path>
              <path d="m8 21-4-4 4-4"></path><path d="M4 17h16"></path>
            </svg>
          </button>
        </div>

        <dl class="pdp-terms">
          <div><dt>Advance to start</dt><dd><strong class="num">${formatTaka(advanceOf(activePrice, advanceRate(p)))}</strong> (${advanceRate(p)}%), the rest on delivery</dd></div>
          <div><dt>Delivery</dt><dd>${SHOP.delivery.dhaka === 0 && SHOP.delivery.outside === 0 ? 'Free to the entrance of your building' : 'To the entrance of your building'}. Carrying upstairs and set-up cost extra.</dd></div>
        </dl>

        <div class="pdp-custom">
          <div><strong>Want another size, colour or design?</strong><p>Talk to us first and we agree the price together. Custom orders need ${SHOP.advance.custom}% in advance.</p></div>
          ${customButton(p)}
        </div>

        <div class="pdp-accordions">
          <details class="pdp-acc" open>
            <summary>
              <span>Dimensions &amp; Specifications</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>
            </summary>
            <div class="pdp-acc-body">
              <dl class="pdp-spec-list">
                <div><dt>Model Code</dt><dd class="num">${p.sku}</dd></div>
                <div><dt>Collection</dt><dd>${getCategoryLabel(p.category)}</dd></div>
                <div><dt>Dimensions</dt><dd>${p.dimensions}</dd></div>
                <div><dt>Specification</dt><dd>${p.specTag}</dd></div>
                <div><dt>Mahogany Option</dt><dd class="num">${formatTaka(p.mahogany)}</dd></div>
                <div><dt>Segun Option</dt><dd class="num">${formatTaka(p.teak)}</dd></div>
              </dl>
            </div>
          </details>

          <details class="pdp-acc">
            <summary>
              <span>Wood Provenance &amp; Joinery</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>
            </summary>
            <div class="pdp-acc-body">
              ${SHOP.productPage.joinery}
            </div>
          </details>

          <details class="pdp-acc">
            <summary>
              <span>Delivery, Installation &amp; Care</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>
            </summary>
            <div class="pdp-acc-body">
              ${SHOP.productPage.delivery}
            </div>
          </details>
        </div>
      </div>
    `;

    // Related Products Grid
    const relTitle = $('#pdpRelatedTitle');
    const relGrid = $('#pdpRelatedGrid');
    if (relTitle) relTitle.textContent = `More in ${getCategoryLabel(p.category)}`;
    if (relGrid) {
      let related = PRODUCTS.filter((x) => x.category === p.category && x.id !== p.id);
      if (related.length < 4) {
        const extras = PRODUCTS.filter((x) => x.category !== p.category && x.featured);
        related = related.concat(extras);
      }
      relGrid.innerHTML = related.slice(0, 4).map(renderProductCard).join('');
      observeScrollReveals(relGrid);
    }
  }

  /* ==========================================================================
     Quick View, Cart, Checkout, Compare & Live Search
     ========================================================================== */
  function openQuickView(productId) {
    const p = PRODUCTS.find((item) => item.id === Number(productId));
    if (!p) return;
    state.quickViewId = p.id;
    state.quickViewWood = getCardWood(p.id);
    renderQuickViewBody();
    const dlg = $('#quickViewDialog');
    if (dlg && !dlg.open) dlg.showModal();
  }

  function renderQuickViewBody() {
    const p = PRODUCTS.find((item) => item.id === state.quickViewId);
    const body = $('#qvBody');
    const title = $('#qvTitle');
    if (!p || !body || !title) return;

    title.textContent = p.name;
    const diff = p.teak - p.mahogany;
    const isSaved = state.wishlist.includes(p.id);

    body.innerHTML = `
      <div class="quickview-grid">
        <div class="quickview-media">
          <img src="${p.image}" alt="${p.name}" width="640" height="480">
        </div>
        <div>
          <div class="quickview-meta">
            <span class="mrp-cat-tag">${getCategoryLabel(p.category)}</span>
            <span class="num">${p.sku} · #${String(p.id).padStart(2, '0')}</span>
            <span>· ${p.dimensions}</span>
          </div>
          <p style="margin:8px 0 0; font-size:var(--text-sm); color:var(--ink-secondary);">${p.description}</p>

          <div class="quickview-wood-options" role="group" aria-label="Choose solid wood">
            <button type="button" class="qv-wood-btn" data-qv-wood="mahogany" aria-pressed="${state.quickViewWood === 'mahogany'}">
              <span class="price-tile-label"><span class="wood-dot wood-dot--mahogany"></span>Mahogany ${offerPill}</span>
              ${wasPrice(p.mahogany)}
              <span class="qv-wood-price">${formatTaka(p.mahogany)}</span>
            </button>
            <button type="button" class="qv-wood-btn" data-qv-wood="teak" aria-pressed="${state.quickViewWood === 'teak'}">
              <span class="price-tile-label"><span class="wood-dot wood-dot--teak"></span>Segun ${offerPill}</span>
              ${wasPrice(p.teak)}
              <span class="qv-wood-price">${formatTaka(p.teak)}</span>
            </button>
          </div>

          <p style="margin:0; font-size:var(--text-xs); color:var(--ink-muted);">
            Segun upgrade difference: <strong class="num">+${formatTaka(diff)}</strong>
          </p>

          <div class="qty-row">
            <div class="qty-stepper">
              <button type="button" id="qvQtyMinus" aria-label="Decrease quantity">−</button>
              <input type="number" id="qvQtyInput" value="1" min="1" max="50" aria-label="Quantity">
              <button type="button" id="qvQtyPlus" aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="btn btn-primary" style="flex:1;" id="qvAddCartBtn" ${p.inStock ? '' : 'disabled'}>
              ${p.inStock ? `Add to Cart · <span class="num">${formatTaka(p[state.quickViewWood])}</span>` : 'Out of stock'}
            </button>
            <button type="button" class="icon-btn" data-wishlist="${p.id}" aria-label="Save to wishlist" aria-pressed="${isSaved}" style="border:1px solid var(--border-medium);">
              <svg viewBox="0 0 24 24" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path>
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function customButton(p) {
    const chat = whatsappLink(`Hello SAKAN, I want to customise this piece:\n${p.name} (${p.sku}), ${getWoodLabel(state.pdpWood)}\n${window.location.origin}/product/${p.slug}\n\nThe size, colour or design I want: `);
    return chat ? `<a class="btn btn-whatsapp" href="${escapeHtml(chat)}" target="_blank" rel="noopener">${WHATSAPP_ICON}Customise on WhatsApp</a>`
      : `<a class="btn btn-secondary" href="/contact?model=${encodeURIComponent(`${p.sku} — ${p.name}`)}">Ask for a custom order</a>`;
  }

  function addToCart(productId, wood, qty = 1) {
    const p = PRODUCTS.find((item) => item.id === Number(productId));
    if (!p) return;
    const chosenWood = wood || getCardWood(p.id);
    const added = putInCart([p], chosenWood, qty);
    showToast(added ? `Added ${p.name} (${getWoodLabel(chosenWood)}) to cart` : `${p.name} is out of stock right now`);
  }

  function putInCart(products, wood, qty) {
    const available = products.filter((p) => p.inStock);
    for (const p of available) {
      const existing = state.cart.find((item) => item.id === p.id && item.wood === wood);
      if (existing) existing.qty = Math.min(50, existing.qty + qty);
      else state.cart.push({ id: p.id, wood, qty: Math.min(50, qty) });
    }
    saveState();
    updateHeaderBadges();
    renderCartDrawer();
    return available.length;
  }

  function addSuiteToCart(ids) {
    const added = putInCart(ids.map((id) => PRODUCTS.find((p) => p.id === id)).filter(Boolean), state.globalWood, 1);
    showToast(added ? `Added ${added} coordinated ${added === 1 ? 'piece' : 'pieces'} (${getWoodLabel(state.globalWood)}) to cart` : 'These pieces are out of stock right now');
  }

  function updateCartQty(productId, wood, delta) {
    const idx = state.cart.findIndex((i) => i.id === productId && i.wood === wood);
    if (idx === -1) return;
    state.cart[idx].qty = Math.min(50, state.cart[idx].qty + delta);
    if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
    saveState();
    updateHeaderBadges();
    renderCartDrawer();
  }

  function getCartTotal() {
    return state.cart.reduce((sum, item) => {
      const p = PRODUCTS.find((x) => x.id === item.id);
      return sum + (p ? p[item.wood] * item.qty : 0);
    }, 0);
  }

  const getCartAdvance = () => Math.round(state.cart.reduce((sum, item) => {
    const p = PRODUCTS.find((x) => x.id === item.id);
    return sum + (p ? (p[item.wood] * item.qty * advanceRate(p)) / 100 : 0);
  }, 0));

  function getCartRegularTotal() {
    return state.cart.reduce((sum, item) => {
      const p = PRODUCTS.find((x) => x.id === item.id);
      return sum + (p ? getRegularPrice(p[item.wood]) * item.qty : 0);
    }, 0);
  }

  function updateHeaderBadges() {
    const totalQty = state.cart.reduce((sum, i) => sum + i.qty, 0);
    const cartBadge = $('#cartBadge');
    if (cartBadge) {
      cartBadge.textContent = String(totalQty);
      cartBadge.dataset.empty = String(totalQty === 0);
    }
    const wlBadge = $('#wishlistBadge');
    if (wlBadge) {
      wlBadge.textContent = String(state.wishlist.length);
      wlBadge.dataset.empty = String(state.wishlist.length === 0);
    }
  }

  function renderCartDrawer() {
    const body = $('#cartDrawerBody');
    const footer = $('#cartDrawerFooter');
    if (!body || !footer) return;

    if (state.cart.length === 0) {
      body.innerHTML = `<p style="color:var(--ink-secondary); text-align:center; padding: 48px 12px;">Your cart is empty. Select Mahogany or Segun on any furniture piece to add it.</p>`;
      footer.innerHTML = '';
      return;
    }

    body.innerHTML = state.cart.map((item) => {
      const p = PRODUCTS.find((x) => x.id === item.id);
      if (!p) return '';
      const unit = p[item.wood];
      return `
        <div class="cart-item">
          <img src="${smallImage(p)}" alt="${p.name}" width="76" height="58">
          <div>
            <h2 class="cart-item-title">${p.name}</h2>
            <span class="cart-item-wood">
              <span class="wood-dot wood-dot--${item.wood}"></span>
              ${getWoodLabel(item.wood)} · <span class="num">${formatTaka(unit)}</span>
            </span>
            ${p.inStock ? '' : '<span class="stock-out">Out of stock: remove to continue</span>'}
            <div class="cart-item-controls">
              <button type="button" class="cart-qty-btn" data-cart-delta="${p.id}:${item.wood}:-1" aria-label="Decrease quantity">−</button>
              <span class="num" style="min-width:20px; text-align:center; font-size:13px;">${item.qty}</span>
              <button type="button" class="cart-qty-btn" data-cart-delta="${p.id}:${item.wood}:1" aria-label="Increase quantity">+</button>
            </div>
          </div>
          <div style="text-align:right;">
            <div class="num" style="font-weight:600; font-size:14px;">${formatTaka(unit * item.qty)}</div>
            <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px; margin-top:4px; color:var(--ink-muted);" data-cart-remove="${p.id}:${item.wood}" aria-label="Remove item">×</button>
          </div>
        </div>
      `;
    }).join('');

    const total = getCartTotal();
    const regularTotal = getCartRegularTotal();
    const savingsTotal = Math.max(0, regularTotal - total);
    footer.innerHTML = `
      <div class="cart-summary-lines" ${OFFER ? '' : 'hidden'}>
        <div class="cart-summary-line">
          <span>Regular Total</span>
          <span class="price-regular">${formatTaka(regularTotal)}</span>
        </div>
        <div class="cart-summary-line cart-summary-line--savings">
          <span>${OFFER}% Offer Savings</span>
          <span class="num">−${formatTaka(savingsTotal)}</span>
        </div>
      </div>
      <div class="cart-subtotal-row">
        <span>Subtotal</span>
        <strong>${formatTaka(total)}</strong>
      </div>
      <div class="cart-summary-line cart-advance"><span>Advance to start work</span><strong class="num">${formatTaka(getCartAdvance())}</strong></div>
      <div style="display:flex; gap:10px;">
        <button type="button" class="btn btn-primary" style="flex:1;" id="openCheckoutBtn" ${state.cart.some((i) => !PRODUCTS.find((p) => p.id === i.id)?.inStock) ? 'disabled' : ''}>Checkout</button>
        <button type="button" class="btn btn-secondary" id="clearCartBtn">Clear</button>
      </div>
    `;
  }

  /* ---------- Checkout ---------- */
  const PAYMENTS = { cod: 'After you call me', bkash: 'bKash', nagad: 'Nagad' };
  /** How an order is paid, in words. Orders from before advances were paid on delivery. */
  const paymentText = (order) => (!order.advance ? (order.payment === 'cod' ? 'Cash on delivery' : PAYMENTS[order.payment]) : `Advance ${order.payment === 'cod' ? 'after we call you' : `by ${PAYMENTS[order.payment]}`}, the rest on delivery`);
  const advanceText = (order) => (order.advancePaid ? 'Advance received' : order.paymentRef ? 'Advance sent, being checked' : 'Advance to pay');
  const invoiceButton = (order, style = 'btn-secondary') => `<a class="btn ${style}" href="/api/orders/${encodeURIComponent(order.number)}/invoice" download>Download invoice (PDF)</a>`;
  let checkoutKey = '';

  function deliveryText(zone) {
    const fee = SHOP.delivery[zone];
    return fee === null || fee === undefined ? 'We confirm by phone' : fee === 0 ? 'Free' : formatTaka(fee);
  }

  function openCheckoutModal() {
    $('#cartDrawer')?.close();
    const body = $('#checkoutBody');
    const dlg = $('#checkoutDialog');
    if (!body || !dlg || !state.cart.length) return;
    $('#checkoutTitle').textContent = 'Checkout';
    if (!SHOP.ordering) {
      body.innerHTML = '<p>Online ordering opens soon. Your cart is kept on this device.</p>';
      dlg.showModal();
      return;
    }
    // One key per checkout, so pressing the button twice can't make two orders.
    checkoutKey = crypto.randomUUID();
    const user = state.user?.role === 'customer' ? state.user : null;
    const value = (key) => escapeHtml(user?.[key]);
    const zone = user?.zone || 'dhaka';
    const methods = ['bkash', 'nagad', 'cod'].filter((key) => SHOP.payment[key]);

    body.innerHTML = `
      <form id="checkoutForm" class="checkout">
        ${user ? `<p class="checkout-who">Ordering as <strong>${value('name')}</strong>. This order will show in <a href="/account">your account</a>.</p>`
          : '<p class="checkout-who">You can order without an account. Have one? <a href="/account?next=checkout">Sign in</a>.</p>'}
        <div class="form-grid">
          <div class="form-field"><label for="coName">Full name</label><input type="text" id="coName" name="name" class="input-field" required maxlength="120" autocomplete="name" value="${value('name')}"></div>
          <div class="form-field"><label for="coPhone">Mobile number</label><input type="tel" id="coPhone" name="phone" class="input-field" required inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="${value('phone')}"></div>
          <div class="form-field form-field--full"><label for="coEmail">Email (optional)</label><input type="email" id="coEmail" name="email" class="input-field" autocomplete="email" value="${value('email')}">${SHOP.mail ? '<small class="field-hint">We email your invoice here. You can also download it after ordering.</small>' : ''}</div>
          <div class="form-field form-field--full"><label for="coAddr">Delivery address</label><textarea id="coAddr" name="address" class="input-field" rows="2" required maxlength="500" autocomplete="street-address" placeholder="House, road, area, district">${value('address')}</textarea></div>
        </div>
        <fieldset class="choice-set"><legend>Delivery area</legend>
          ${[['dhaka', 'Inside Dhaka'], ['outside', 'Outside Dhaka']].map(([key, label]) => `
            <label class="choice"><input type="radio" name="zone" value="${key}" ${key === zone ? 'checked' : ''}><span>${label}<small class="num">${deliveryText(key)}</small></span></label>`).join('')}
        </fieldset>
        <fieldset class="choice-set"><legend>Delivery stops at the entrance of your building. Need more help? We agree the extra charge with you by phone.</legend>
          <label class="choice"><input type="checkbox" name="carry" id="coCarry"><span>Carry it to my floor<small>Extra charge</small></span></label>
          <label class="choice"><input type="checkbox" name="setup"><span>Set it up for me<small>Extra charge</small></span></label>
        </fieldset>
        <div class="form-field" id="coFloorField" hidden><label for="coFloor">Which floor, and is there a lift?</label><input type="text" id="coFloor" name="floor" class="input-field" maxlength="80" placeholder="Example: 4th floor, no lift"></div>
        <fieldset class="choice-set"><legend>How will you pay the advance of <strong class="num">${formatTaka(getCartAdvance())}</strong>?</legend>
          ${methods.map((key, i) => `<label class="choice"><input type="radio" name="payment" value="${key}" ${i ? '' : 'checked'}><span>${PAYMENTS[key]}${key === 'cod' ? '<small>We tell you how to pay</small>' : ''}</span></label>`).join('')}
        </fieldset>
        <div class="form-field" id="coRefField" hidden>
          <p class="checkout-pay" id="coPayNote"></p>
          <label for="coRef">Transaction ID</label><input type="text" id="coRef" name="paymentRef" class="input-field" maxlength="60" autocomplete="off">
        </div>
        <details class="checkout-more"><summary>Add a note (optional)</summary>
          <div class="form-grid">
            <div class="form-field form-field--full"><label for="coNote">Note for us</label><textarea id="coNote" name="note" class="input-field" rows="2" maxlength="1000"></textarea></div>
          </div>
        </details>
        <div class="checkout-summary" id="coSummary"></div>
        <p class="form-error" id="coError" role="alert" hidden></p>
        <button type="submit" class="btn btn-primary checkout-submit">Place order</button>
      </form>`;
    syncCheckout();
    dlg.showModal();
  }

  function syncCheckout() {
    const form = $('#checkoutForm');
    if (!form) return;
    const { zone, payment, carry, setup } = Object.fromEntries(new FormData(form));
    $('#coFloorField').hidden = !carry;
    $('#coFloor').required = Boolean(carry);
    const total = getCartTotal() + (SHOP.delivery[zone] || 0);
    const advance = getCartAdvance();
    const mobile = payment !== 'cod';
    $('#coRefField').hidden = !mobile;
    $('#coRef').required = mobile;
    if (mobile) $('#coPayNote').textContent = `Send ${formatTaka(advance)} to our ${PAYMENTS[payment]} number ${SHOP.payment[payment]}, then type the Transaction ID here.`;
    const rows = state.cart.map((item) => {
      const p = PRODUCTS.find((x) => x.id === item.id);
      return `<div><span>${p.name} <small>${getWoodLabel(item.wood)} × ${item.qty}</small></span><span class="num">${formatTaka(p[item.wood] * item.qty)}</span></div>`;
    }).join('');
    $('#coSummary').innerHTML = `${rows}
      <div><span>Delivery to your building</span><span class="num">${deliveryText(zone)}</span></div>
      ${carry || setup ? `<div><span>${[carry && 'Carrying', setup && 'Set-up'].filter(Boolean).join(' and ')}</span><span>We confirm by phone</span></div>` : ''}
      <div class="checkout-total"><strong>Total${SHOP.delivery[zone] == null ? ' before delivery' : ''}</strong><strong class="num">${formatTaka(total)}</strong></div>
      <div class="checkout-advance"><strong>Advance</strong><strong class="num">${formatTaka(advance)}</strong></div>
      <div><span>Pay on delivery</span><span class="num">${formatTaka(total - advance)}</span></div>`;
  }

  /** Shows a form's error, and keeps its button from being pressed twice while it sends. */
  async function submitForm(form, errorEl, work) {
    const button = $('[type="submit"]', form);
    if (button.disabled) return;
    button.disabled = true;
    errorEl.hidden = true;
    try {
      await work(Object.fromEntries(new FormData(form)));
    } catch (error) {
      errorEl.textContent = error.message;
      errorEl.hidden = false;
      errorEl.scrollIntoView({ block: 'nearest' });
    } finally {
      button.disabled = false;
    }
  }

  function placeOrder(form) {
    return submitForm(form, $('#coError'), async (fields) => {
      const sent = state.cart.map((i) => ({ ...i }));
      const { order, emailing } = await api('POST', '/orders', { ...fields, clientKey: checkoutKey, items: sent, expectedSubtotal: getCartTotal() });
      state.cart = [];
      saveState();
      updateHeaderBadges();
      renderCartDrawer();
      $('#checkoutTitle').textContent = 'Order placed';
      $('#checkoutBody').innerHTML = `
        <div class="order-done">
          <p>Thank you, ${escapeHtml(order.name)}. We have your order and will call <strong class="num">${escapeHtml(order.phone)}</strong> to confirm it.</p>
          <p class="order-number"><small>Order number</small><strong class="num">${escapeHtml(order.number)}</strong></p>
          <div class="checkout-summary">
            <div><span>Total${order.delivery === null ? ' before delivery' : ''}</span><strong class="num">${formatTaka(order.total)}</strong></div>
            <div class="checkout-advance"><strong>${advanceText(order)}</strong><strong class="num">${formatTaka(order.advance)}</strong></div>
            <div><span>Pay on delivery</span><span class="num">${formatTaka(order.total - order.advance)}</span></div>
          </div>
          <p>${order.payment === 'cod' ? 'We start work once we receive the advance. We tell you how to pay it when we call.' : 'We check your payment and then start work.'}</p>
          ${emailing ? `<p>We are also emailing the invoice to <strong>${escapeHtml(order.email)}</strong>.</p>` : ''}
          <p class="order-hint">${state.user ? 'You can follow this order in your account any time.' : 'You can follow this order on this device any time. On another device, use this number and your mobile number.'}</p>
          <div class="order-actions">${invoiceButton(order, 'btn-primary')}<a class="btn btn-secondary" href="${state.user ? '/account' : `/account?order=${encodeURIComponent(order.number)}#track`}">See order status</a>
          <button type="button" class="btn btn-secondary" id="copyOrderBtn" data-number="${escapeHtml(order.number)}">Copy number</button></div>
        </div>`;
      for (let box = $('#checkoutBody'); box; box = box.parentElement) { box.scrollTop = 0; if (box.id === 'checkoutDialog') break; }
    });
  }

  /* ---------- Account on this device ---------- */
  function setUser(user) {
    const next = user ? String(user.id) : 'guest';
    const before = owner();
    state.user = user;
    if (next !== before) {
      // Things picked before signing in move into the account's own cart; another account's never do.
      const guest = before === 'guest' ? { cart: readCart(), wishlist: readList(own('wishlist')) } : null;
      if (guest) for (const name of ['cart', 'wishlist']) localStorage.removeItem(own(name));
      if (user) localStorage.setItem('sakan_uid', next);
      else localStorage.removeItem('sakan_uid');
      state.cart = readCart();
      state.wishlist = readList(own('wishlist'));
      for (const item of guest?.cart || []) {
        const same = state.cart.find((i) => i.id === item.id && i.wood === item.wood);
        if (same) same.qty = Math.min(50, same.qty + item.qty);
        else state.cart.push(item);
      }
      state.wishlist = [...new Set([...state.wishlist, ...(guest?.wishlist || [])])];
      saveState();
      updateHeaderBadges();
      renderCartDrawer();
      renderFeaturedGrid();
      renderCatalog();
      renderProductDetailPage();
      roomExplorer?.syncWishlist();
    }
    const link = $('#accountLink');
    if (link) {
      link.classList.toggle('is-signed-in', Boolean(user));
      link.setAttribute('aria-label', user ? `Your account: ${user.name}` : 'Sign in or track an order');
    }
  }
  const signedIn = SHOP.ordering ? api('GET', '/me').then(({ user }) => { setUser(user); return user; }).catch(() => null) : Promise.resolve(null);
  window.SAKAN_APP = { api, setUser, signedIn, submitForm, formatTaka, escapeHtml, showToast, getWoodLabel, openCheckout: openCheckoutModal, cartSize: () => state.cart.length, paymentText, advanceText, invoiceButton };

  function toggleWishlist(productId) {
    const id = Number(productId);
    const idx = state.wishlist.indexOf(id);
    if (idx === -1) {
      state.wishlist.push(id);
      showToast('Saved to wishlist');
    } else {
      state.wishlist.splice(idx, 1);
      showToast('Removed from wishlist');
    }
    saveState();
    updateHeaderBadges();
    roomExplorer?.syncWishlist();
    renderFeaturedGrid();
    renderCatalog();
    renderProductDetailPage();
    if ($('#quickViewDialog')?.open) renderQuickViewBody();
  }

  function toggleCompare(productId) {
    const id = Number(productId);
    const idx = state.compare.indexOf(id);
    if (idx === -1) {
      if (state.compare.length >= 3) {
        showToast('You can compare up to 3 pieces side by side');
        return;
      }
      state.compare.push(id);
    } else {
      state.compare.splice(idx, 1);
    }
    saveState();
    renderFeaturedGrid();
    renderCatalog();
    renderProductDetailPage();
    renderCompareTray();
  }

  function renderCompareTray() {
    const tray = $('#compareTray');
    const wrap = $('#compareTrayItems');
    if (!tray || !wrap) return;

    if (state.compare.length === 0) {
      tray.hidden = true;
      return;
    }
    tray.hidden = false;
    wrap.innerHTML = state.compare.map((id) => {
      const p = PRODUCTS.find((x) => x.id === id);
      if (!p) return '';
      return `
        <span class="compare-chip">
          <span>#${p.id} ${p.name}</span>
          <button type="button" data-compare="${p.id}" aria-label="Remove from compare">×</button>
        </span>
      `;
    }).join('');
  }

  function openCompareDialog() {
    const body = $('#compareBody');
    const dlg = $('#compareDialog');
    if (!body || !dlg) return;

    const items = state.compare.map((id) => PRODUCTS.find((p) => p.id === id)).filter(Boolean);
    body.innerHTML = `
      <div class="compare-grid">
        ${items.map((p) => `
          <div class="compare-col">
            <img src="${smallImage(p)}" alt="${p.name}" width="320" height="240">
            <div class="compare-col-body">
              <div>
                <div class="num" style="font-size:12px; color:var(--ink-muted);">${p.sku} · ${getCategoryLabel(p.category)}</div>
                <h2 style="margin:4px 0 0; font-size:15px; font-weight:600;">${p.name}</h2>
              </div>
              <div class="compare-spec-row">
                <span>Mahogany</span>
                <strong class="num" style="color:var(--wood-mahogany);">${formatTaka(p.mahogany)}</strong>
              </div>
              <div class="compare-spec-row">
                <span>Segun</span>
                <strong class="num">${formatTaka(p.teak)}</strong>
              </div>
              <div class="compare-spec-row">
                <span>Dimensions</span>
                <span>${p.dimensions}</span>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-add-cart="${p.id}">Add to Cart</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    dlg.showModal();
  }

  function renderModalSearch(query) {
    const wrap = $('#modalSearchResults');
    if (!wrap) return;
    const q = query.trim().toLowerCase();
    const matches = (q
      ? PRODUCTS.filter((p) => `${p.id} ${p.sku} ${p.name} ${p.specTag} ${p.description}`.toLowerCase().includes(q))
      : PRODUCTS.filter((p) => p.featured)
    ).slice(0, 8);

    wrap.innerHTML = matches.map((p) => `
      <a href="${productUrl(p, state.globalWood)}" class="search-result-item">
        <img src="${smallImage(p)}" alt="" width="60" height="46">
        <div style="min-width:0; flex:1;">
          <div style="font-size:14px; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${p.name}</div>
          <div class="num" style="font-size:12px; color:var(--ink-muted);">
            Mahogany: ${formatTaka(p.mahogany)} · Segun: ${formatTaka(p.teak)}
          </div>
        </div>
      </a>
    `).join('');
  }

  function setHeroSlide(idx) {
    const slides = $$('.hero-slide');
    if (!slides.length) return;
    state.heroSlide = ((idx % slides.length) + slides.length) % slides.length;
    slides.forEach((slide, i) => slide.classList.toggle('is-active', i === state.heroSlide));
    $$('[data-hero-target]').forEach(button => {
      button.setAttribute('aria-current', String(Number(button.dataset.heroTarget) === state.heroSlide));
    });
  }

  function startHeroAutoplay() {
    const hero = $('.hero');
    if (!hero || $$('.hero-slide').length < 2) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer;
    let visible = true;
    function syncPlayback() {
      clearTimeout(timer);
      const paused = document.hidden || !visible || reducedMotion.matches;
      hero.classList.toggle('is-motion-paused', paused);
      if (!paused) timer = setTimeout(async () => {
        const from = state.heroSlide;
        const mine = timer;
        const slides = $$('.hero-slide img', hero);
        await slides[(from + 1) % slides.length]?.decode().catch(() => {}); // On a slow line, wait for the photo.
        if (timer !== mine || state.heroSlide !== from) return;
        setHeroSlide(from + 1);
        syncPlayback();
      }, 2000);
    }
    hero.addEventListener('click', event => {
      if (event.target.closest('[data-hero-target]')) syncPlayback();
    });
    document.addEventListener('visibilitychange', syncPlayback);
    reducedMotion.addEventListener('change', syncPlayback);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        syncPlayback();
      }).observe(hero);
    }
    syncPlayback();
  }


  /* ==========================================================================
     Event Delegation
     ========================================================================== */
  function initEvents() {
    const header = $('#siteHeader');
    const toTop = $('#toTop');
    const onScroll = () => {
      header?.classList.toggle('is-scrolled', window.scrollY > 12);
      toTop.classList.toggle('is-visible', window.scrollY > window.innerHeight);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    toTop.addEventListener('click', (event) => {
      window.scrollTo({ top: 0 }); // Smooth, unless the visitor asked for less motion: see html in style.css.
      if (!event.detail) $('a', header)?.focus({ preventScroll: true }); // The keyboard goes up too.
    });

    document.addEventListener('click', (e) => {
      const target = e.target;

      const woodBtn = target.closest('[data-global-wood]');
      if (woodBtn) {
        state.globalWood = woodBtn.dataset.globalWood;
        state.cardWoodOverrides = {};
        state.pdpWood = state.globalWood;
        saveState();
        syncGlobalWoodUI();
        renderFeaturedGrid();
        renderCatalog();
        roomExplorer?.syncWood();
        renderProductDetailPage();
        return;
      }

      const pdpWoodBtn = target.closest('[data-pdp-wood]');
      if (pdpWoodBtn) {
        state.pdpWood = pdpWoodBtn.dataset.pdpWood;
        renderProductDetailPage();
        return;
      }

      if (target.closest('#pdpQtyMinus')) {
        const inp = $('#pdpQtyInput');
        if (inp) inp.value = String(Math.max(1, Number(inp.value) - 1));
        return;
      }
      if (target.closest('#pdpQtyPlus')) {
        const inp = $('#pdpQtyInput');
        if (inp) inp.value = String(Math.min(50, Number(inp.value) + 1));
        return;
      }
      if (target.closest('#pdpAddCartBtn')) {
        const qty = Math.max(1, Number($('#pdpQtyInput')?.value || 1));
        addToCart(state.pdpId, state.pdpWood, qty);
        return;
      }
      const pdpPhotoBtn = target.closest('[data-pdp-photo]');
      if (pdpPhotoBtn) {
        state.pdpPhoto = Number(pdpPhotoBtn.dataset.pdpPhoto);
        renderProductDetailPage();
        $(`[data-pdp-photo="${state.pdpPhoto}"]`)?.focus();
        return;
      }
      if (target.closest('#pdpZoomBtn')) {
        const p = PRODUCTS.find((item) => item.id === state.pdpId);
        const lb = $('#pdpLightbox');
        const lbImg = $('#pdpLightboxImg');
        const lbTitle = $('#pdpLightboxTitle');
        if (p && lb && lbImg && lbTitle) {
          lbImg.src = [p.image, ...p.gallery][state.pdpPhoto] || p.image;
          lbImg.alt = p.name;
          lbTitle.textContent = p.name;
          lb.showModal();
        }
        return;
      }

      const cardWoodBtn = target.closest('[data-card-wood]');
      if (cardWoodBtn) {
        const [idStr, wood] = cardWoodBtn.dataset.cardWood.split(':');
        state.cardWoodOverrides[Number(idStr)] = wood;
        renderFeaturedGrid();
        renderCatalog();
        renderProductDetailPage();
        return;
      }

      const tabBtn = target.closest('.tab-btn[data-cat]');
      if (tabBtn) {
        selectCategory(tabBtn.dataset.cat);
        return;
      }

      const heroTarget = target.closest('[data-hero-target]');
      if (heroTarget) {
        setHeroSlide(Number(heroTarget.dataset.heroTarget));
        return;
      }

      const qvBtn = target.closest('[data-quickview]');
      if (qvBtn) {
        openQuickView(qvBtn.dataset.quickview);
        return;
      }

      const qvWoodBtn = target.closest('[data-qv-wood]');
      if (qvWoodBtn) {
        state.quickViewWood = qvWoodBtn.dataset.qvWood;
        renderQuickViewBody();
        return;
      }

      const addCartBtn = target.closest('[data-add-cart]');
      if (addCartBtn) {
        addToCart(Number(addCartBtn.dataset.addCart));
        return;
      }

      const addSuiteBtn = target.closest('[data-add-suite]');
      if (addSuiteBtn) {
        const ids = addSuiteBtn.dataset.addSuite.split(',').map(Number);
        addSuiteToCart(ids);
        return;
      }

      const wlBtn = target.closest('[data-wishlist]');
      if (wlBtn) {
        toggleWishlist(wlBtn.dataset.wishlist);
        return;
      }

      const cmpBtn = target.closest('[data-compare]');
      if (cmpBtn) {
        toggleCompare(cmpBtn.dataset.compare);
        return;
      }

      const cartDelta = target.closest('[data-cart-delta]');
      if (cartDelta) {
        const [id, wood, d] = cartDelta.dataset.cartDelta.split(':');
        updateCartQty(Number(id), wood, Number(d));
        return;
      }

      const cartRem = target.closest('[data-cart-remove]');
      if (cartRem) {
        const [id, wood] = cartRem.dataset.cartRemove.split(':');
        updateCartQty(Number(id), wood, -9999);
        return;
      }

      const searchPick = target.closest('[data-search-pick]');
      if (searchPick) {
        $('#searchDialog')?.close();
        openQuickView(Number(searchPick.dataset.searchPick));
        return;
      }

      if (target.closest('#resetCatalogFiltersBtn')) {
        state.category = 'all';
        state.search = '';
        state.wishlistOnly = false;
        const inp = $('#catalogSearchInput');
        if (inp) inp.value = '';
        $('#wishlistOnlyBtn')?.setAttribute('aria-pressed', 'false');
        selectCategory('all');
        return;
      }

      if (target.closest('#qvQtyMinus')) {
        const inp = $('#qvQtyInput');
        if (inp) inp.value = String(Math.max(1, Number(inp.value) - 1));
        return;
      }
      if (target.closest('#qvQtyPlus')) {
        const inp = $('#qvQtyInput');
        if (inp) inp.value = String(Math.min(50, Number(inp.value) + 1));
        return;
      }
      if (target.closest('#qvAddCartBtn')) {
        const qty = Math.max(1, Number($('#qvQtyInput')?.value || 1));
        addToCart(state.quickViewId, state.quickViewWood, qty);
        $('#quickViewDialog')?.close();
        return;
      }
      if (target.closest('#openCheckoutBtn')) {
        openCheckoutModal();
        return;
      }
      if (target.closest('#clearCartBtn')) {
        state.cart = [];
        saveState();
        updateHeaderBadges();
        renderCartDrawer();
        return;
      }
      const copyOrder = target.closest('#copyOrderBtn');
      if (copyOrder) {
        navigator.clipboard?.writeText(copyOrder.dataset.number).then(() => showToast('Order number copied'), () => {});
        return;
      }
      if (target.closest('#openCartBtn') || target.closest('#footerOpenCart')) {
        renderCartDrawer();
        $('#cartDrawer')?.showModal();
        return;
      }
      if (target.closest('#openSearchBtn')) {
        const inp = $('#modalSearchInput');
        if (inp) inp.value = '';
        renderModalSearch('');
        $('#searchDialog')?.showModal();
        return;
      }
      if (target.closest('#openMobileNavBtn')) {
        $('#mobileNavDialog')?.showModal();
        return;
      }
      if (target.closest('#wishlistFilterHeaderBtn')) {
        if (PAGE === 'collection') {
          state.wishlistOnly = !state.wishlistOnly;
          $('#wishlistOnlyBtn')?.setAttribute('aria-pressed', String(state.wishlistOnly));
          renderCatalog();
        } else {
          window.location.href = '/collection?wishlist=1';
        }
        return;
      }
      if (target.closest('#openCompareBtn')) {
        openCompareDialog();
        return;
      }
      if (target.closest('#clearCompareBtn')) {
        state.compare = [];
        saveState();
        renderFeaturedGrid();
        renderCatalog();
        renderCompareTray();
        return;
      }
      if (target.closest('#qvPrevBtn')) {
        openQuickView(neighbours(state.quickViewId)[0].id);
        return;
      }
      if (target.closest('#qvNextBtn')) {
        openQuickView(neighbours(state.quickViewId)[1].id);
        return;
      }
    });

    $('#categoryTablist')?.addEventListener('keydown', (e) => {
      const tabs = $$('.tab-btn', e.currentTarget);
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      let next = idx;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      else return;
      e.preventDefault();
      selectCategory(tabs[next].dataset.cat, true);
    });

    const catSearch = $('#catalogSearchInput');
    if (catSearch) {
      catSearch.value = state.search;
      catSearch.addEventListener('input', (e) => {
        state.search = e.target.value;
        renderCatalog();
      });
    }

    $('#catalogSortSelect')?.addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderCatalog();
    });

    const wlFilterBtn = $('#wishlistOnlyBtn');
    if (wlFilterBtn) {
      wlFilterBtn.setAttribute('aria-pressed', String(state.wishlistOnly));
      wlFilterBtn.addEventListener('click', (e) => {
        state.wishlistOnly = !state.wishlistOnly;
        e.currentTarget.setAttribute('aria-pressed', String(state.wishlistOnly));
        renderCatalog();
      });
    }

    $('#modalSearchInput')?.addEventListener('input', (e) => {
      renderModalSearch(e.target.value);
    });

    document.addEventListener('submit', (e) => {
      if (e.target.id === 'checkoutForm') {
        e.preventDefault();
        placeOrder(e.target);
      }
      if (e.target.id === 'inquiryForm') {
        e.preventDefault();
        const form = e.target;
        submitForm(form, $('#inquiryError'), async (fields) => {
          await api('POST', '/inquiries', fields);
          form.reset();
          showToast('Thank you. We have your message and will call you.');
        });
      }
    });
    document.addEventListener('change', (e) => {
      if (e.target.closest('#checkoutForm')) syncCheckout();
    });
    // Keep the cart right when the shop is open in two tabs.
    window.addEventListener('storage', (e) => {
      if (e.key !== own('cart') && e.key !== 'sakan_uid') return;
      state.cart = readCart();
      updateHeaderBadges();
      renderCartDrawer();
      if ($('#checkoutForm')) $('#checkoutDialog').close();
    });
  }

  /* ==========================================================================
     Scroll Animations: Progress Fallback & Staggered IntersectionObserver
     ========================================================================== */
  let revealObserver = null;
  const REVEAL_SELECTORS = [
    '.section-head',
    '.pillar-item',
    '.bento-card',
    '.cat-card',
    '.category-feature-card',
    '.product-card',
    '.editorial-tile',
    '.hotspot-canvas',
    '.hotspot-detail-card',
    '.suite-card',
    '.timber-card',
    '.atelier-photo-card',
    '.process-card',
    '.contact-info-item',
    '.contact-form-card',
    '.pdp-craft-pill',
    '.pdp-info-col',
    '.wg-head',
    '.wg-pair > article',
    '.wg-edge-item',
    '.wg-table tr',
    '.wg-four > article',
    '.wg-browse',
    '.footer-top > div'
  ].join(', ');

  function initScrollProgressFallback() {
    const bar = $('#scrollProgress');
    if (!bar) return;
    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    if (CSS.supports('animation-timeline', 'scroll()')) return;

    const update = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.transform = `scaleX(${ratio})`;
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  function ensureRevealObserver() {
    if (revealObserver) return revealObserver;
    revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0, rootMargin: '0px 0px -24px 0px' }
    );
    return revealObserver;
  }

  function observeScrollReveals(root = document) {
    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    if (!('IntersectionObserver' in window)) return;

    document.documentElement.classList.add('has-scroll-anim');
    const observer = ensureRevealObserver();
    const elements = $$(REVEAL_SELECTORS, root);

    // Stagger siblings within each grid; cap the delay so large catalogs stay responsive.
    const parentCounts = new Map();

    elements.forEach((el) => {
      if (el.dataset.revealBound === '1') return;
      el.dataset.revealBound = '1';

      const isMediaCard = el.matches('.bento-card, .editorial-tile, .product-card, .category-feature-card, .suite-card, .atelier-photo-card');
      el.setAttribute('data-reveal', isMediaCard ? 'scale' : 'up');

      const parent = el.parentElement || document.body;
      const idx = parentCounts.get(parent) || 0;
      parentCounts.set(parent, idx + 1);
      el.style.setProperty('--reveal-delay', `${(idx % 4) * 60}ms`);
      // The observer also reports what is on the screen already; measuring here would lay the page out once per card.
      observer.observe(el);
    });
  }

  /* ==========================================================================
     Initialize
     ========================================================================== */
  injectSharedOverlays();
  installDialogFallbacks();
  initEvents();
  syncGlobalWoodUI();
  renderFeaturedGrid();
  renderCategoryTabs();
  renderCatalog();
  const roomExplorer = initRoomExplorer();
  renderProductDetailPage();
  renderCompareTray();
  updateHeaderBadges();
  startHeroAutoplay();
  initScrollProgressFallback();
  observeScrollReveals(document);
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (event) => {
    if (event.matches) {
      revealObserver?.disconnect();
      document.documentElement.classList.remove('has-scroll-anim');
      $$('[data-reveal]').forEach(el => el.classList.add('is-revealed'));
    } else {
      observeScrollReveals(document);
    }
  });

  /* The how-to-order film. Changing the language keeps the place: the same step, equally far in. */
  for (const box of $$('[data-film]')) {
    const films = JSON.parse(box.dataset.film);
    const video = $('video', box);
    const cover = $('.film-play', box);
    const languages = $$('[data-language]', box);
    const steps = $$('.film-steps button', box);
    let film = films.en;
    let begun = false;

    const digits = (text) => (film === films.bn ? String(text).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) : String(text));
    const clock = (s) => digits(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    const stepAt = (time) => film.steps.findLastIndex(([at]) => time >= at);
    const part = (index) => {
      const from = index < 0 ? 0 : film.steps[index][0];
      return [from, (film.steps[index + 1]?.[0] ?? film.length) - from];
    };

    function mark() {
      const now = begun ? stepAt(video.currentTime) : -1;
      steps.forEach((step, i) => {
        step.toggleAttribute('aria-current', i === now);
        if (i === now) {
          const [from, length] = part(i);
          step.style.setProperty('--done', Math.min(1, (video.currentTime - from) / length).toFixed(3));
        }
      });
    }
    function start(at) {
      if (at !== undefined) {
        if (video.readyState) video.currentTime = at;
        else video.addEventListener('loadedmetadata', () => { video.currentTime = at; }, { once: true });
      }
      begun = true;
      video.controls = true;
      cover.hidden = true;
      video.play().catch(() => {});
    }
    function speak(lang) {
      const index = stepAt(video.currentTime);
      const [from, length] = part(index);
      const share = (video.currentTime - from) / length;
      const playing = begun && !video.paused;
      film = films[lang];
      for (const button of languages) button.setAttribute('aria-pressed', String(button.dataset.language === lang));
      video.poster = film.poster;
      video.setAttribute('aria-label', film.title);
      cover.lang = $('.film-steps', box).lang = lang;
      $('[data-play]', cover).textContent = film.play;
      $('small', cover).textContent = film.note;
      steps.forEach((step, i) => {
        $('b', step).textContent = i < 7 ? digits(i + 1) : '+';
        $('span', step).textContent = film.steps[i][1];
        $('time', step).textContent = clock(film.steps[i][0]);
      });
      video.src = film.src;
      if (!begun) return;
      const [newFrom, newLength] = part(index);
      const at = newFrom + share * newLength;
      if (playing) return start(at);
      video.preload = 'metadata';
      video.addEventListener('loadedmetadata', () => { video.currentTime = at; }, { once: true });
    }

    video.controls = false;
    cover.hidden = false;
    cover.addEventListener('click', () => {
      start();
      video.focus();
    });
    steps.forEach((step, i) => step.addEventListener('click', () => {
      start(film.steps[i][0]);
      video.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }));
    for (const button of languages) {
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-pressed') === 'true') return;
        speak(button.dataset.language);
        localStorage.setItem('sakan_film', button.dataset.language);
      });
    }
    video.addEventListener('timeupdate', mark);
    video.addEventListener('ended', () => {
      if (document.fullscreenElement === video) document.exitFullscreen();
      begun = false;
      video.controls = false;
      cover.hidden = false;
      video.load();
      mark();
    });
    if (localStorage.getItem('sakan_film') === 'bn') speak('bn');
  }

  // Pre-fill model on contact.html if navigated from a product page
  const prefillModel = params.get('model');
  const inqMessage = $('#inqMessage');
  if (prefillModel && inqMessage && !inqMessage.value) {
    inqMessage.value = `Custom size / consultation inquiry for: ${prefillModel}\n`;
  }
})();
