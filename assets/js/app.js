/**
 * SAKAN INDUSTRIES LIMITED — Flagship Showroom & Interactive MRP Application
 * Built with Modern Web Guidance standards: native <dialog> modals & drawers,
 * light-dismiss fallback, accessible keyboard tablist, container-query table,
 * timber variant switching, wishlist, compare tray, and persistent cart.
 */

(() => {
  'use strict';

  const PRODUCTS = window.SAKAN_PRODUCTS || [];
  const CATEGORIES = window.SAKAN_CATEGORIES || [];

  const state = {
    globalWood: localStorage.getItem('sakan_wood') || 'mahogany',
    cardWoodOverrides: {},
    category: 'all',
    search: '',
    sort: 'serial',
    wishlistOnly: false,
    showAllProducts: false,
    mrpSearch: '',
    mrpCategory: 'all',
    activeHotspotId: 9,
    quickViewId: 1,
    quickViewWood: 'mahogany',
    heroSlide: 0,
    wishlist: JSON.parse(localStorage.getItem('sakan_wishlist') || '[]'),
    compare: JSON.parse(localStorage.getItem('sakan_compare') || '[]'),
    cart: JSON.parse(localStorage.getItem('sakan_cart') || '[]')
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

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
    return wood === 'teak' ? 'Segun Teak' : 'Mahogany';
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
     Modern Web Guidance: Native <dialog> Close Reset & Light-Dismiss Fallback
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
     Accessible Category Tablist
     ========================================================================== */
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
    if (catId !== 'all') state.showAllProducts = true;
    renderCategoryTabs();
    renderCatalog();
    const activeTab = $(`#tab-${catId}`);
    if (activeTab) {
      activeTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (focusTab) activeTab.focus();
    }
  }

  /* ==========================================================================
     Catalog Filtering, Sorting & Card Grid
     ========================================================================== */
  function getFilteredProducts() {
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

    return list;
  }

  function renderCatalog() {
    const grid = $('#productGrid');
    const countEl = $('#catalogCountText');
    const moreWrap = $('#catalogMoreWrap');
    const moreBtn = $('#toggleShowAllBtn');
    if (!grid) return;

    const filtered = getFilteredProducts();
    const isFiltering = state.category !== 'all' || state.search.trim() !== '' || state.wishlistOnly;
    const limit = (!isFiltering && !state.showAllProducts) ? 12 : filtered.length;
    const visible = filtered.slice(0, limit);

    if (countEl) {
      countEl.textContent = `Showing ${visible.length} of ${filtered.length}`;
    }

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align:center; padding: 48px 16px; background: var(--bg-surface); border:1px solid var(--border-hairline); border-radius: var(--radius-card);">
          <p style="margin:0 0 12px; color:var(--ink-secondary);">No solid wood pieces match your current filter.</p>
          <button type="button" class="btn btn-secondary btn-sm" id="resetCatalogFiltersBtn">Reset Filters</button>
        </div>
      `;
      if (moreWrap) moreWrap.hidden = true;
      return;
    }

    grid.innerHTML = visible.map((p) => {
      const wood = getCardWood(p.id);
      const activePrice = p[wood];
      const altWood = wood === 'mahogany' ? 'teak' : 'mahogany';
      const altPrice = p[altWood];
      const altLabel = altWood === 'teak' ? 'Teak' : 'Mahogany';
      const isSaved = state.wishlist.includes(p.id);
      const isCompared = state.compare.includes(p.id);

      return `
        <article class="product-card" data-product-id="${p.id}">
          <div class="product-media">
            <img src="${p.image}" alt="${p.name}" loading="lazy" width="480" height="360">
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
              <button type="button" data-quickview="${p.id}">${p.name}</button>
            </h3>

            <div class="card-wood-selector" role="group" aria-label="Select timber for ${p.name}">
              <button type="button" class="wood-chip" data-card-wood="${p.id}:mahogany" aria-pressed="${wood === 'mahogany'}">
                <span class="wood-dot wood-dot--mahogany" aria-hidden="true"></span>
                <span>Mahogany</span>
              </button>
              <button type="button" class="wood-chip" data-card-wood="${p.id}:teak" aria-pressed="${wood === 'teak'}">
                <span class="wood-dot wood-dot--teak" aria-hidden="true"></span>
                <span>Segun Teak</span>
              </button>
            </div>

            <div class="product-footer">
              <div class="price-block">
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
    }).join('');

    if (moreWrap && moreBtn) {
      if (isFiltering || filtered.length <= 12) {
        moreWrap.hidden = true;
      } else {
        moreWrap.hidden = false;
        moreBtn.textContent = state.showAllProducts
          ? 'Show Compact Grid'
          : `View All 40 Furniture Pieces (+${filtered.length - 12})`;
      }
    }
  }

  /* ==========================================================================
     Interactive "Shop The Room" Hotspot Detail Card
     ========================================================================== */
  function renderHotspotCard() {
    const card = $('#hotspotCard');
    if (!card) return;
    const p = PRODUCTS.find((item) => item.id === state.activeHotspotId) || PRODUCTS[8];

    $$('.hotspot-pin').forEach((pin) => {
      pin.setAttribute('aria-pressed', String(Number(pin.dataset.hotspotId) === p.id));
    });

    card.innerHTML = `
      <div class="hotspot-preview-thumb">
        <img src="${p.image}" alt="${p.name}" width="480" height="360">
      </div>
      <div>
        <div class="product-cat-label" style="margin-bottom:6px;">
          <span class="num">${p.sku} · #${String(p.id).padStart(2, '0')}</span>
          <span>${getCategoryLabel(p.category)}</span>
        </div>
        <h3 style="margin:0 0 8px; font-family:var(--font-serif); font-size:var(--text-2xl); font-weight:600; line-height:1.15;">${p.name}</h3>
        <p style="margin:0; font-size:var(--text-sm); color:var(--ink-secondary);">${p.description}</p>
      </div>
      <div class="hotspot-price-pair">
        <div class="price-tile">
          <span class="price-tile-label"><span class="wood-dot wood-dot--mahogany"></span>Mahogany MRP</span>
          <span class="price-tile-value">${formatTaka(p.mahogany)}</span>
        </div>
        <div class="price-tile">
          <span class="price-tile-label"><span class="wood-dot wood-dot--teak"></span>Segun Teak MRP</span>
          <span class="price-tile-value">${formatTaka(p.teak)}</span>
        </div>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" style="flex:1;" data-add-cart="${p.id}">Add to Cart (${getWoodLabel(state.globalWood)})</button>
        <button type="button" class="btn btn-secondary" data-quickview="${p.id}">Details</button>
      </div>
    `;
  }

  /* ==========================================================================
     Official Complete 40-Item MRP Price List Table
     ========================================================================== */
  function renderMrpCategoryOptions() {
    const sel = $('#mrpCategoryFilter');
    if (!sel) return;
    sel.innerHTML = CATEGORIES.map((c) => (
      `<option value="${c.id}" ${state.mrpCategory === c.id ? 'selected' : ''}>${c.label} (${c.count})</option>`
    )).join('');
  }

  function renderMrpTable() {
    const tbody = $('#mrpTableBody');
    const countEl = $('#mrpCountText');
    if (!tbody) return;

    const q = state.mrpSearch.trim().toLowerCase();
    const rows = PRODUCTS.filter((p) => {
      if (state.mrpCategory !== 'all' && p.category !== state.mrpCategory) return false;
      if (q) {
        const hay = `${p.id} ${p.sku} ${p.name} ${p.specTag} ${p.dimensions} ${p.mahogany} ${p.teak}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (countEl) {
      countEl.textContent = `${rows.length} ${rows.length === 1 ? 'model' : 'models'}`;
    }

    tbody.innerHTML = rows.map((p) => `
      <tr>
        <td class="num" style="color:var(--ink-muted);">${String(p.id).padStart(2, '0')}</td>
        <th scope="row">
          <div class="mrp-prod-cell">
            <img src="${p.image}" alt="" class="mrp-thumb" loading="lazy" width="48" height="36">
            <div>
              <span>${p.name}</span>
              <span class="mrp-prod-sub">${p.dimensions} · ${p.sku}</span>
            </div>
          </div>
        </th>
        <td><span class="mrp-cat-tag">${getCategoryLabel(p.category)}</span></td>
        <td class="is-num mrp-price-mahogany">${formatTaka(p.mahogany)}</td>
        <td class="is-num mrp-price-teak">${formatTaka(p.teak)}</td>
        <td class="is-num">
          <div class="mrp-row-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-quickview="${p.id}">Details</button>
            <button type="button" class="btn btn-primary btn-sm" data-add-cart="${p.id}">+ Add</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  function exportMrpCsv() {
    const header = ['Sl.', 'SKU', 'Product Name', 'Dimensions', 'Category', 'Mahogany MRP (BDT)', 'Segun Teak MRP (BDT)'];
    const lines = [
      'SAKAN INDUSTRIES LIMITED,,,,,,',
      'Official Furniture MRP Price List | All Prices in BDT,,,,,,',
      header.join(','),
      ...PRODUCTS.map((p) => [
        p.id,
        p.sku,
        `"${p.name.replace(/"/g, '""')}"`,
        `"${p.dimensions.replace(/"/g, '""')}"`,
        `"${getCategoryLabel(p.category)}"`,
        p.mahogany,
        p.teak
      ].join(','))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SAKAN-Official-MRP-Price-List.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Official MRP price sheet exported as CSV');
  }

  /* ==========================================================================
     Quick View Native <dialog>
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
              <span class="price-tile-label"><span class="wood-dot wood-dot--mahogany"></span>Mahogany Wood</span>
              <span class="qv-wood-price">${formatTaka(p.mahogany)}</span>
            </button>
            <button type="button" class="qv-wood-btn" data-qv-wood="teak" aria-pressed="${state.quickViewWood === 'teak'}">
              <span class="price-tile-label"><span class="wood-dot wood-dot--teak"></span>Segun Teak Wood</span>
              <span class="qv-wood-price">${formatTaka(p.teak)}</span>
            </button>
          </div>

          <p style="margin:0; font-size:var(--text-xs); color:var(--ink-muted);">
            Segun Teak upgrade difference: <strong class="num">+${formatTaka(diff)}</strong> (official factory MRP)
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

  /* ==========================================================================
     Cart Management & Slide-Out Drawer (<dialog>)
     ========================================================================== */
  function addToCart(productId, wood, qty = 1) {
    const p = PRODUCTS.find((item) => item.id === Number(productId));
    if (!p) return;
    const chosenWood = wood || getCardWood(p.id);
    const existing = state.cart.find((item) => item.id === p.id && item.wood === chosenWood);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({ id: p.id, wood: chosenWood, qty });
    }
    saveState();
    updateHeaderBadges();
    renderCartDrawer();
    showToast(`Added ${p.name} (${getWoodLabel(chosenWood)}) to cart`);
  }

  function updateCartQty(productId, wood, delta) {
    const idx = state.cart.findIndex((i) => i.id === productId && i.wood === wood);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) {
      state.cart.splice(idx, 1);
    }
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
      body.innerHTML = `<p style="color:var(--ink-secondary); text-align:center; padding: 48px 12px;">Your cart is empty. Select Mahogany or Segun Teak on any furniture piece to add it.</p>`;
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
    footer.innerHTML = `
      <div class="cart-subtotal-row">
        <span>Total MRP</span>
        <strong>${formatTaka(total)}</strong>
      </div>
      <div style="display:flex; gap:10px;">
        <button type="button" class="btn btn-primary" style="flex:1;" id="openCheckoutBtn">Request Order / Quote</button>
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
    const summaryRows = state.cart.map((item) => {
      const p = PRODUCTS.find((x) => x.id === item.id);
      if (!p) return '';
      return `
        <div style="display:flex; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px solid var(--border-hairline); font-size:13px;">
          <span>${p.name} <span style="color:var(--ink-muted);">(${getWoodLabel(item.wood)} × ${item.qty})</span></span>
          <strong class="num">${formatTaka(p[item.wood] * item.qty)}</strong>
        </div>
      `;
    }).join('');

    body.innerHTML = `
      <div style="background:var(--bg-canvas); border:1px solid var(--border-hairline); border-radius:var(--radius-card); padding:16px; margin-bottom:20px;">
        ${summaryRows}
        <div style="display:flex; justify-content:space-between; padding-top:12px; font-size:16px;">
          <strong>Total Official MRP</strong>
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
          <button type="button" class="btn btn-secondary" id="copyQuoteBtn">Copy Quote</button>
        </div>
      </form>
    `;
    dlg.showModal();
  }

  /* ==========================================================================
     Wishlist & Compare Tray (<dialog>)
     ========================================================================== */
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
    renderCatalog();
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
    renderCatalog();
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
                <span>Mahogany MRP</span>
                <strong class="num" style="color:var(--wood-mahogany);">${formatTaka(p.mahogany)}</strong>
              </div>
              <div class="compare-spec-row">
                <span>Segun Teak MRP</span>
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

  /* ==========================================================================
     Live Search Modal
     ========================================================================== */
  function renderModalSearch(query) {
    const wrap = $('#modalSearchResults');
    if (!wrap) return;
    const q = query.trim().toLowerCase();
    const matches = (q
      ? PRODUCTS.filter((p) => `${p.id} ${p.sku} ${p.name} ${p.specTag} ${p.description}`.toLowerCase().includes(q))
      : PRODUCTS.filter((p) => p.featured)
    ).slice(0, 8);

    wrap.innerHTML = matches.map((p) => `
      <button type="button" class="search-result-item" data-search-pick="${p.id}">
        <img src="${p.image}" alt="" width="60" height="46">
        <div style="min-width:0; flex:1;">
          <div style="font-size:14px; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${p.name}</div>
          <div class="num" style="font-size:12px; color:var(--ink-muted);">
            Mahogany: ${formatTaka(p.mahogany)} · Teak: ${formatTaka(p.teak)}
          </div>
        </div>
      </button>
    `).join('');
  }

  /* ==========================================================================
     Hero Slide Switcher
     ========================================================================== */
  function setHeroSlide(idx) {
    state.heroSlide = idx;
    $$('.hero-slide').forEach((s, i) => s.classList.toggle('is-active', i === idx));
    $$('.hero-slide-btn').forEach((b, i) => b.setAttribute('aria-current', String(i === idx)));
  }

  /* ==========================================================================
     Event Delegation & Wiring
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
        saveState();
        syncGlobalWoodUI();
        renderCatalog();
        renderHotspotCard();
        return;
      }

      const cardWoodBtn = target.closest('[data-card-wood]');
      if (cardWoodBtn) {
        const [idStr, wood] = cardWoodBtn.dataset.cardWood.split(':');
        state.cardWoodOverrides[Number(idStr)] = wood;
        renderCatalog();
        return;
      }

      const tabBtn = target.closest('.tab-btn[data-cat]');
      if (tabBtn) {
        selectCategory(tabBtn.dataset.cat);
        return;
      }

      const jumpCat = target.closest('[data-jump-category]');
      if (jumpCat) {
        selectCategory(jumpCat.dataset.jumpCategory);
        $('#catalog')?.scrollIntoView({ behavior: 'smooth' });
        return;
      }

      const heroTarget = target.closest('[data-hero-target]');
      if (heroTarget) {
        setHeroSlide(Number(heroTarget.dataset.heroTarget));
        return;
      }

      const hotspotPin = target.closest('[data-hotspot-id]');
      if (hotspotPin) {
        state.activeHotspotId = Number(hotspotPin.dataset.hotspotId);
        renderHotspotCard();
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
        $('#catalogSearchInput').value = '';
        $('#wishlistOnlyBtn')?.setAttribute('aria-pressed', 'false');
        renderCategoryTabs();
        renderCatalog();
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
        lines.push(`Total Official MRP: ${formatTaka(getCartTotal())}`);
        navigator.clipboard?.writeText(`SAKAN INDUSTRIES LIMITED — Official Quotation\n${lines.join('\n')}`);
        showToast('Quotation copied to clipboard');
        return;
      }
      if (target.closest('[data-close-mobile]')) {
        $('#mobileNavDialog')?.close();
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

    $('#catalogSearchInput')?.addEventListener('input', (e) => {
      state.search = e.target.value;
      renderCatalog();
    });

    $('#catalogSortSelect')?.addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderCatalog();
    });

    $('#wishlistOnlyBtn')?.addEventListener('click', (e) => {
      state.wishlistOnly = !state.wishlistOnly;
      e.currentTarget.setAttribute('aria-pressed', String(state.wishlistOnly));
      renderCatalog();
    });

    $('#wishlistFilterHeaderBtn')?.addEventListener('click', () => {
      state.wishlistOnly = true;
      $('#wishlistOnlyBtn')?.setAttribute('aria-pressed', 'true');
      renderCatalog();
      $('#catalog')?.scrollIntoView({ behavior: 'smooth' });
    });

    $('#toggleShowAllBtn')?.addEventListener('click', () => {
      state.showAllProducts = !state.showAllProducts;
      renderCatalog();
    });

    $('#mrpSearchInput')?.addEventListener('input', (e) => {
      state.mrpSearch = e.target.value;
      renderMrpTable();
    });

    $('#mrpCategoryFilter')?.addEventListener('change', (e) => {
      state.mrpCategory = e.target.value;
      renderMrpTable();
    });

    $('#printMrpBtn')?.addEventListener('click', () => window.print());
    $('#footerPrintMrp')?.addEventListener('click', () => window.print());
    $('#downloadCsvBtn')?.addEventListener('click', exportMrpCsv);

    $('#openCartBtn')?.addEventListener('click', () => {
      renderCartDrawer();
      $('#cartDrawer')?.showModal();
    });
    $('#footerOpenCart')?.addEventListener('click', () => {
      renderCartDrawer();
      $('#cartDrawer')?.showModal();
    });

    $('#openSearchBtn')?.addEventListener('click', () => {
      const inp = $('#modalSearchInput');
      if (inp) inp.value = '';
      renderModalSearch('');
      $('#searchDialog')?.showModal();
    });

    $('#modalSearchInput')?.addEventListener('input', (e) => {
      renderModalSearch(e.target.value);
    });

    $('#openMobileNavBtn')?.addEventListener('click', () => {
      $('#mobileNavDialog')?.showModal();
    });

    $('#openCompareBtn')?.addEventListener('click', openCompareDialog);
    $('#clearCompareBtn')?.addEventListener('click', () => {
      state.compare = [];
      saveState();
      renderCatalog();
      renderCompareTray();
    });

    $('#qvPrevBtn')?.addEventListener('click', () => {
      const nextId = state.quickViewId <= 1 ? PRODUCTS.length : state.quickViewId - 1;
      openQuickView(nextId);
    });
    $('#qvNextBtn')?.addEventListener('click', () => {
      const nextId = state.quickViewId >= PRODUCTS.length ? 1 : state.quickViewId + 1;
      openQuickView(nextId);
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
     Initialize
     ========================================================================== */
  installDialogFallbacks();
  initEvents();
  syncGlobalWoodUI();
  renderCategoryTabs();
  renderMrpCategoryOptions();
  renderCatalog();
  renderHotspotCard();
  renderMrpTable();
  renderCompareTray();
  updateHeaderBadges();
})();
