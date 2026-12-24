/**
 * SAKAN INDUSTRIES LIMITED — Multi-Page Storefront Application
 * Shared interactive runtime across all 6 dedicated module pages:
 * index.html, categories.html, collection.html, room-view.html,
 * wood-guide.html, and contact.html.
 */

(() => {
  'use strict';

  const PRODUCTS = window.SAKAN_PRODUCTS || [];
  const CATEGORIES = window.SAKAN_CATEGORIES || [];
  const PAGE = document.body.dataset.page || 'home';

  const params = new URLSearchParams(window.location.search);
  const initialCat = params.get('category');
  const validCat = CATEGORIES.some((c) => c.id === initialCat) ? initialCat : 'all';
  const initialProductId = Number(params.get('id')) || 1;
  const initialPdpWood = params.get('wood') === 'teak' ? 'teak'
    : (params.get('wood') === 'mahogany' ? 'mahogany' : (localStorage.getItem('sakan_wood') || 'mahogany'));

  const state = {
    globalWood: localStorage.getItem('sakan_wood') || 'mahogany',
    cardWoodOverrides: {},
    category: validCat,
    search: params.get('q') || '',
    sort: 'serial',
    wishlistOnly: params.get('wishlist') === '1',
    pdpId: PRODUCTS.some((p) => p.id === initialProductId) ? initialProductId : 1,
    pdpWood: initialPdpWood,
    quickViewId: 1,
    quickViewWood: 'mahogany',
    heroSlide: 0,
    wishlist: JSON.parse(localStorage.getItem('sakan_wishlist') || '[]'),
    compare: JSON.parse(localStorage.getItem('sakan_compare') || '[]'),
    cart: JSON.parse(localStorage.getItem('sakan_cart') || '[]')
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const OFFER_DISCOUNT_RATE = 0.20;

  function getRegularPrice(offerPrice) {
    return Math.round(offerPrice / (1 - OFFER_DISCOUNT_RATE));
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

  function getCardWood(productId) {
    return state.cardWoodOverrides[productId] || state.globalWood;
  }

  function getWoodLabel(wood) {
    return wood === 'teak' ? 'Segun' : 'Mahogany';
  }

  function saveState() {
    localStorage.setItem('sakan_wood', state.globalWood);
    localStorage.setItem('sakan_wishlist', JSON.stringify(state.wishlist));
    localStorage.setItem('sakan_compare', JSON.stringify(state.compare));
    localStorage.setItem('sakan_cart', JSON.stringify(state.cart));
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

      <dialog id="quickViewDialog" class="modal-dialog" closedby="any" aria-labelledby="qvTitle">
        <div class="modal-header">
          <h1 class="modal-title" id="qvTitle">Product Details</h1>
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
          <h1 class="modal-title" id="cartDrawerTitle">Your Shopping Cart</h1>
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
          <h1 class="modal-title" id="checkoutTitle">Confirm Order &amp; Inquiry</h1>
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
          <h1 class="modal-title" id="compareTitle">Compare Solid Wood Models</h1>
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
          <h1 class="modal-title" id="searchDialogTitle">Search Collection</h1>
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
          <h1 class="modal-title" id="mobileNavTitle">SAKAN</h1>
          <form method="dialog">
            <button type="submit" class="icon-btn" value="close" aria-label="Close menu" autofocus>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
            </button>
          </form>
        </div>
        <nav class="drawer-body" aria-label="Mobile navigation" style="display:flex; flex-direction:column; gap:8px;">
          <a href="index.html" class="nav-link ${PAGE === 'home' ? 'is-active' : ''}">Home</a>
          <a href="categories.html" class="nav-link ${PAGE === 'categories' ? 'is-active' : ''}">Categories</a>
          <a href="collection.html" class="nav-link ${PAGE === 'collection' ? 'is-active' : ''}">Collection (40)</a>
          <a href="room-view.html" class="nav-link ${PAGE === 'room-view' ? 'is-active' : ''}">Shop the Room</a>
          <a href="wood-guide.html" class="nav-link ${PAGE === 'wood-guide' ? 'is-active' : ''}">Wood Guide</a>
          <a href="contact.html" class="nav-link ${PAGE === 'contact' ? 'is-active' : ''}">Contact</a>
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
    const regularPrice = getRegularPrice(activePrice);
    const altWood = wood === 'mahogany' ? 'teak' : 'mahogany';
    const altPrice = p[altWood];
    const altLabel = altWood === 'teak' ? 'Segun' : 'Mahogany';
    const isSaved = state.wishlist.includes(p.id);
    const isCompared = state.compare.includes(p.id);

    const detailUrl = `product.html?id=${p.id}&wood=${wood}`;

    return `
      <article class="product-card" data-product-id="${p.id}">
        <div class="product-media">
          <a href="${detailUrl}" class="product-media-link" aria-label="View details for ${p.name}">
            <img src="${p.image}" alt="${p.name}" loading="lazy" width="480" height="360">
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
              <div class="price-row-inline">
                <span class="price-regular">${formatTaka(regularPrice)}</span>
                <span class="offer-pill">20% OFF</span>
              </div>
              <span class="price-main">${formatTaka(activePrice)}</span>
              <span class="price-alt">${altLabel}: ${formatTaka(altPrice)}</span>
            </div>
            <button type="button" class="add-cart-btn" data-add-cart="${p.id}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 5v14"></path><path d="M5 12h14"></path>
              </svg>
              <span>Add</span>
            </button>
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
    if (catId === 'all') url.searchParams.delete('category');
    else url.searchParams.set('category', catId);
    window.history.replaceState({}, '', url);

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
      list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.bestseller) - Number(a.bestseller) || a.id - b.id);
    } else {
      list = [...list].sort((a, b) => a.id - b.id);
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

    // Coordinates are percentages of the original room photograph.
    const rooms = {
      living: {
        alt: 'Living room overlooking a woodland garden',
        pieces: [
          { id: 9, name: 'Sofa set', x: 28, y: 77 },
          { id: 10, name: 'Tea table', x: 81, y: 83 },
          { id: 7, name: 'Dining set', x: 12, y: 62 },
          { id: 13, name: 'Side table', x: 53, y: 71 },
          { id: 39, name: 'Wood door', x: 41, y: 40 }
        ]
      },
      bedroom: {
        alt: 'Sunlit bedroom with a wooden bed and bedside table',
        pieces: [
          { id: 1, name: 'King bed', x: 77, y: 66 },
          { id: 13, name: 'Nightstand', x: 53, y: 62 }
        ]
      },
      dining: {
        alt: 'Dining room with a long wooden table and serving furniture',
        pieces: [
          { id: 7, name: 'Dining set', x: 52, y: 68 },
          { id: 24, name: 'Serving trolley', x: 10, y: 65 }
        ]
      }
    };
    const roomPhoto = $('#roomPhoto');
    const pins = $('#roomPins');
    const productImage = $('#roomProductImage');
    const save = $('.room-save', explorer);
    const finishes = $('.room-finishes', explorer);
    const lightbox = $('#roomLightbox');
    const roomButtons = $$('[data-room]', explorer);
    let pieces;
    let position;
    let product;

    // Fade only after the new photograph has loaded, never when changing wood.
    for (const photo of [roomPhoto, productImage]) {
      photo.addEventListener('load', () => {
        if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
          photo.animate?.([{ opacity: 0.5 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' });
        }
      });
    }

    $('.room-offer', explorer).textContent = `${OFFER_DISCOUNT_RATE * 100}% off`;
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
      $('#roomDetails').href = `product.html?id=${product.id}&wood=${wood}`;
      $('#roomAdd').setAttribute('aria-label', `Add to Cart: ${product.name}, ${getWoodLabel(wood)}`);
    }

    function syncWishlist() {
      save.setAttribute('aria-pressed', String(state.wishlist.includes(product.id)));
    }

    function showPiece(index) {
      position = (index + pieces.length) % pieces.length;
      product = PRODUCTS.find(item => item.id === pieces[position].id);
      $$('.hotspot-pin', pins).forEach((pin, i) => {
        pin.setAttribute('aria-pressed', String(i === position));
      });
      $('#piecePosition').textContent = `${String(position + 1).padStart(2, '0')} / ${String(pieces.length).padStart(2, '0')}`;
      productImage.src = product.image;
      productImage.alt = product.name;
      $('#roomProductCode').textContent = `${product.sku}  ·  ${getCategoryLabel(product.category)}`;
      $('#roomProductTitle').textContent = product.name;
      $('#roomDimensions').textContent = product.dimensions;
      for (const label of $$('.room-finish', finishes)) {
        const price = product[$('input', label).value];
        $('strong', label).textContent = formatTaka(price);
        $('s', label).textContent = formatTaka(getRegularPrice(price));
      }
      save.dataset.wishlist = product.id;
      $('#roomAdd').dataset.addCart = product.id;
      syncWood();
      syncWishlist();
    }

    function showRoom(button) {
      const room = rooms[button.dataset.room];
      pieces = room.pieces;
      for (const option of roomButtons) option.setAttribute('aria-pressed', String(option === button));
      roomPhoto.src = $('img', button).src;
      roomPhoto.alt = room.alt;
      roomPhoto.parentElement.dataset.scene = button.dataset.room;
      pins.innerHTML = pieces.map(({ name, x, y }, i) => `
        <button type="button" class="hotspot-pin" style="left:${x}%;top:${y}%" data-piece="${i}"
                aria-label="${i + 1}. ${name}" aria-controls="hotspotCard">
          <span class="pin-number">${i + 1}</span>
          <span class="pin-caption" data-placement="${x < 15 ? 'left-edge' : y < 50 ? 'upper' : 'center'}" aria-hidden="true">${name}</span>
        </button>
      `).join('');
      showPiece(0);
    }

    for (const button of roomButtons) {
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-pressed') !== 'true') showRoom(button);
      });
    }
    pins.addEventListener('click', event => {
      const pin = event.target.closest('[data-piece]');
      if (pin) showPiece(Number(pin.dataset.piece));
    });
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
    return { syncWood, syncWishlist };
  }

  /* ==========================================================================
     Dedicated Product Details Page Renderer (product.html)
     ========================================================================== */
  function renderProductDetailPage() {
    const root = $('#pdpRoot');
    if (!root) return;
    const p = PRODUCTS.find((item) => item.id === state.pdpId) || PRODUCTS[0];
    if (!p) return;

    document.title = `${p.name} — SAKAN Industries Limited`;

    const prevId = p.id <= 1 ? PRODUCTS.length : p.id - 1;
    const nextId = p.id >= PRODUCTS.length ? 1 : p.id + 1;
    const prevProd = PRODUCTS.find((x) => x.id === prevId);
    const nextProd = PRODUCTS.find((x) => x.id === nextId);
    const pager = $('#pdpPager');
    if (pager && prevProd && nextProd) {
      pager.innerHTML = `
        <a href="product.html?id=${prevProd.id}&wood=${state.pdpWood}" aria-label="Previous model: ${prevProd.name}">← #${String(prevProd.id).padStart(2, '0')}</a>
        <a href="product.html?id=${nextProd.id}&wood=${state.pdpWood}" aria-label="Next model: ${nextProd.name}">#${String(nextProd.id).padStart(2, '0')} →</a>
      `;
    }

    const activePrice = p[state.pdpWood];
    const regularPrice = getRegularPrice(activePrice);
    const savings = getSavingsAmount(activePrice);
    const diff = p.teak - p.mahogany;
    const isSaved = state.wishlist.includes(p.id);
    const isCompared = state.compare.includes(p.id);

    root.innerHTML = `
      <div class="pdp-gallery-col">
        <div class="pdp-stage">
          <img src="${p.image}" alt="${p.name}" fetchpriority="high" width="960" height="720">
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
        <p class="pdp-image-note">Image is illustrative; please confirm the design and finish before ordering.</p>

        <div class="pdp-craft-strip">
          <div class="pdp-craft-pill">
            <strong>100% Solid Hardwood</strong>
            <span>Kiln-seasoned wood with zero veneer core</span>
          </div>
          <div class="pdp-craft-pill">
            <strong>Mortise &amp; Tenon</strong>
            <span>Precision architectural wood joinery</span>
          </div>
          <div class="pdp-craft-pill">
            <strong>Satin Lacquer Seal</strong>
            <span>Hand-rubbed finish highlighting natural grain</span>
          </div>
        </div>
      </div>

      <div class="pdp-info-col">
        <h1 class="pdp-title">${p.name}</h1>

        <div class="pdp-price-header">
          <div class="pdp-price-stack">
            <div class="pdp-price-was">
              <span class="price-regular">${formatTaka(regularPrice)}</span>
              <span class="offer-pill">20% OFF</span>
            </div>
            <span class="pdp-price-main">${formatTaka(activePrice)}</span>
          </div>
          <div style="text-align:right;">
            <span class="pdp-savings-text" style="display:block;">You save ${formatTaka(savings)}</span>
            <span class="pdp-price-note">${getWoodLabel(state.pdpWood)} · Factory Direct</span>
          </div>
        </div>

        <p class="pdp-timber-label">Select Solid Wood</p>
        <div class="pdp-timber-grid" role="group" aria-label="Choose solid wood for ${p.name}">
          <button type="button" class="pdp-timber-card" data-pdp-wood="mahogany" aria-pressed="${state.pdpWood === 'mahogany'}">
            <span class="price-tile-label"><span class="wood-dot wood-dot--mahogany"></span>Mahogany Wood</span>
            <span class="price-regular">${formatTaka(getRegularPrice(p.mahogany))}</span>
            <span class="qv-wood-price">${formatTaka(p.mahogany)}</span>
            <span class="pdp-timber-sub">Warm walnut-sienna grain</span>
          </button>
          <button type="button" class="pdp-timber-card" data-pdp-wood="teak" aria-pressed="${state.pdpWood === 'teak'}">
            <span class="price-tile-label"><span class="wood-dot wood-dot--teak"></span>Segun Wood</span>
            <span class="price-regular">${formatTaka(getRegularPrice(p.teak))}</span>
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
          <button type="button" class="btn btn-primary" style="flex:1;" id="pdpAddCartBtn">
            Add to Cart · <span class="num">${formatTaka(activePrice)}</span>
          </button>
        </div>

        <div class="pdp-secondary-row">
          <a href="contact.html?model=${encodeURIComponent(p.sku + ' — ' + p.name)}" class="btn btn-secondary" style="flex:1;">Request Custom Size</a>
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
              Crafted from 100% kiln-seasoned solid hardwood treated against borers and seasonal humidity shifts. All structural joints use mortise-and-tenon carpentry finished in multi-coat architectural satin lacquer.
            </div>
          </details>

          <details class="pdp-acc">
            <summary>
              <span>Delivery, Installation &amp; Care</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>
            </summary>
            <div class="pdp-acc-body">
              Delivered nationwide in protective crating with white-glove assembly by SAKAN technicians. Wipe gently along the natural wood grain with a soft dry microfiber cloth and use coasters beneath hot or chilled serveware.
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
              <span class="price-tile-label"><span class="wood-dot wood-dot--mahogany"></span>Mahogany <span class="offer-pill">20% OFF</span></span>
              <span class="price-regular">${formatTaka(getRegularPrice(p.mahogany))}</span>
              <span class="qv-wood-price">${formatTaka(p.mahogany)}</span>
            </button>
            <button type="button" class="qv-wood-btn" data-qv-wood="teak" aria-pressed="${state.quickViewWood === 'teak'}">
              <span class="price-tile-label"><span class="wood-dot wood-dot--teak"></span>Segun <span class="offer-pill">20% OFF</span></span>
              <span class="price-regular">${formatTaka(getRegularPrice(p.teak))}</span>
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
            <button type="button" class="btn btn-primary" style="flex:1;" id="qvAddCartBtn">
              Add to Cart · <span class="num">${formatTaka(p[state.quickViewWood])}</span>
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

  function addToCart(productId, wood, qty = 1) {
    const p = PRODUCTS.find((item) => item.id === Number(productId));
    if (!p) return;
    const chosenWood = wood || getCardWood(p.id);
    const existing = state.cart.find((item) => item.id === p.id && item.wood === chosenWood);
    if (existing) existing.qty += qty;
    else state.cart.push({ id: p.id, wood: chosenWood, qty });

    saveState();
    updateHeaderBadges();
    renderCartDrawer();
    showToast(`Added ${p.name} (${getWoodLabel(chosenWood)}) to cart`);
  }

  function addSuiteToCart(ids) {
    ids.forEach((id) => {
      const p = PRODUCTS.find((item) => item.id === Number(id));
      if (!p) return;
      const chosenWood = state.globalWood;
      const existing = state.cart.find((item) => item.id === p.id && item.wood === chosenWood);
      if (existing) existing.qty += 1;
      else state.cart.push({ id: p.id, wood: chosenWood, qty: 1 });
    });
    saveState();
    updateHeaderBadges();
    renderCartDrawer();
    showToast(`Added ${ids.length} coordinated pieces (${getWoodLabel(state.globalWood)}) to cart`);
  }

  function updateCartQty(productId, wood, delta) {
    const idx = state.cart.findIndex((i) => i.id === productId && i.wood === wood);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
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
          <img src="${p.image}" alt="${p.name}" width="76" height="58">
          <div>
            <h2 class="cart-item-title">${p.name}</h2>
            <span class="cart-item-wood">
              <span class="wood-dot wood-dot--${item.wood}"></span>
              ${getWoodLabel(item.wood)} · <span class="num">${formatTaka(unit)}</span>
            </span>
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
      <div class="cart-summary-lines">
        <div class="cart-summary-line">
          <span>Regular Total</span>
          <span class="price-regular">${formatTaka(regularTotal)}</span>
        </div>
        <div class="cart-summary-line cart-summary-line--savings">
          <span>20% Offer Savings</span>
          <span class="num">−${formatTaka(savingsTotal)}</span>
        </div>
      </div>
      <div class="cart-subtotal-row">
        <span>Total Payable</span>
        <strong>${formatTaka(total)}</strong>
      </div>
      <div style="display:flex; gap:10px;">
        <button type="button" class="btn btn-primary" style="flex:1;" id="openCheckoutBtn">Request Order</button>
        <button type="button" class="btn btn-secondary" id="clearCartBtn">Clear</button>
      </div>
    `;
  }

  function openCheckoutModal() {
    const cartDrawer = $('#cartDrawer');
    if (cartDrawer && cartDrawer.open) cartDrawer.close();

    const body = $('#checkoutBody');
    const dlg = $('#checkoutDialog');
    if (!body || !dlg) return;

    const total = getCartTotal();
    const regularTotal = getCartRegularTotal();
    const savingsTotal = Math.max(0, regularTotal - total);
    const summaryRows = state.cart.map((item) => {
      const p = PRODUCTS.find((x) => x.id === item.id);
      if (!p) return '';
      return `
        <div style="display:flex; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px solid var(--border-hairline); font-size:13px;">
          <span>${p.name} <span style="color:var(--ink-muted);">(${getWoodLabel(item.wood)} × ${item.qty})</span></span>
          <span>
            <span class="price-regular" style="margin-right:6px;">${formatTaka(getRegularPrice(p[item.wood]) * item.qty)}</span>
            <strong class="num">${formatTaka(p[item.wood] * item.qty)}</strong>
          </span>
        </div>
      `;
    }).join('');

    body.innerHTML = `
      <div style="background:var(--bg-canvas); border:1px solid var(--border-hairline); border-radius:var(--radius-card); padding:16px; margin-bottom:20px;">
        ${summaryRows}
        <div style="display:flex; justify-content:space-between; padding-top:10px; font-size:13px; color:var(--status-success); font-weight:500;">
          <span>20% Offer Savings</span>
          <span class="num">−${formatTaka(savingsTotal)}</span>
        </div>
        <div style="display:flex; justify-content:space-between; padding-top:8px; font-size:16px;">
          <strong>Total Payable</strong>
          <strong class="num" style="color:var(--accent);">${formatTaka(total)}</strong>
        </div>
      </div>
      <form id="checkoutForm" class="form-grid">
        <div class="form-field">
          <label for="coName">Full Name</label>
          <input type="text" id="coName" class="input-field" required placeholder="Your full name">
        </div>
        <div class="form-field">
          <label for="coPhone">Mobile Number</label>
          <input type="tel" id="coPhone" class="input-field" required placeholder="+880 17XX-XXXXXX">
        </div>
        <div class="form-field form-field--full">
          <label for="coAddr">Delivery Address</label>
          <input type="text" id="coAddr" class="input-field" required placeholder="House, Road, Area, City">
        </div>
        <div class="form-field form-field--full" style="display:flex; gap:10px; flex-wrap:wrap; flex-direction:row;">
          <button type="submit" class="btn btn-primary" style="flex:1;">Confirm Order Request</button>
          <button type="button" class="btn btn-secondary" id="copyQuoteBtn">Copy Summary</button>
        </div>
      </form>
    `;
    dlg.showModal();
  }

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
            <img src="${p.image}" alt="${p.name}" width="320" height="240">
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
      <a href="product.html?id=${p.id}&wood=${state.globalWood}" class="search-result-item">
        <img src="${p.image}" alt="" width="60" height="46">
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
      if (!paused) timer = setTimeout(() => {
        setHeroSlide(state.heroSlide + 1);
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
    window.addEventListener('scroll', () => {
      $('#siteHeader')?.classList.toggle('is-scrolled', window.scrollY > 12);
    }, { passive: true });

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
      if (target.closest('#pdpZoomBtn')) {
        const p = PRODUCTS.find((item) => item.id === state.pdpId);
        const lb = $('#pdpLightbox');
        const lbImg = $('#pdpLightboxImg');
        const lbTitle = $('#pdpLightboxTitle');
        if (p && lb && lbImg && lbTitle) {
          lbImg.src = p.image;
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
      if (target.closest('#copyQuoteBtn')) {
        const lines = state.cart.map((i) => {
          const p = PRODUCTS.find((x) => x.id === i.id);
          return p ? `#${p.id} ${p.name} (${getWoodLabel(i.wood)}) x ${i.qty} = ${formatTaka(p[i.wood] * i.qty)}` : '';
        });
        lines.push(`Estimated Total: ${formatTaka(getCartTotal())}`);
        navigator.clipboard?.writeText(`SAKAN INDUSTRIES LIMITED — Order Summary\n${lines.join('\n')}`);
        showToast('Order summary copied to clipboard');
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
          window.location.href = 'collection.html?wishlist=1';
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
        const nextId = state.quickViewId <= 1 ? PRODUCTS.length : state.quickViewId - 1;
        openQuickView(nextId);
        return;
      }
      if (target.closest('#qvNextBtn')) {
        const nextId = state.quickViewId >= PRODUCTS.length ? 1 : state.quickViewId + 1;
        openQuickView(nextId);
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

    $('#inquiryForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      e.currentTarget.reset();
      showToast('Thank you — our SAKAN showroom team will contact you shortly');
    });

    document.addEventListener('submit', (e) => {
      if (e.target.id === 'checkoutForm') {
        e.preventDefault();
        state.cart = [];
        saveState();
        updateHeaderBadges();
        renderCartDrawer();
        $('#checkoutDialog')?.close();
        showToast('Order request received — our showroom desk will confirm shortly');
      }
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
    const vh = window.innerHeight || 900;

    elements.forEach((el) => {
      if (el.dataset.revealBound === '1') return;
      el.dataset.revealBound = '1';

      const isMediaCard = el.matches('.bento-card, .editorial-tile, .product-card, .category-feature-card, .suite-card, .atelier-photo-card');
      el.setAttribute('data-reveal', isMediaCard ? 'scale' : 'up');

      const parent = el.parentElement || document.body;
      const idx = parentCounts.get(parent) || 0;
      parentCounts.set(parent, idx + 1);
      el.style.setProperty('--reveal-delay', `${(idx % 4) * 80}ms`);

      // Immediately reveal anything already visible in the initial viewport
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.94 && rect.bottom > 0) {
        requestAnimationFrame(() => el.classList.add('is-revealed'));
      } else {
        observer.observe(el);
      }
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

  // Pre-fill model on contact.html if navigated from a product page
  const prefillModel = params.get('model');
  const inqMessage = $('#inqMessage');
  if (prefillModel && inqMessage && !inqMessage.value) {
    inqMessage.value = `Custom size / consultation inquiry for: ${prefillModel}\n`;
  }
})();
