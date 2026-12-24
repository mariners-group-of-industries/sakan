/** SAKAN admin panel. Every value from the database goes through esc() before it reaches the page. */
(() => {
  'use strict';

  /* ---------- Helpers ---------- */
  const app = document.getElementById('app');
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const taka = (n) => `৳ ${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const when = (date) => new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const small = (url) => (url || '').replace(/\.webp$/, '-sm.webp');
  const wood = (key) => (key === 'teak' ? 'Segun' : 'Mahogany');
  const STATUS = { new: 'New', confirmed: 'Confirmed', making: 'Being made', shipped: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled' };
  const PAYMENT = { cod: 'Cash on delivery', bkash: 'bKash', nagad: 'Nagad' };
  const status = (key) => `<span class="status ${esc(key)}">${esc(STATUS[key] || key)}</span>`;

  async function api(method, path, body) {
    let response;
    try {
      response = await fetch(`/api${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
    } catch {
      throw new Error('No connection. Please check your internet and try again.');
    }
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && !path.endsWith('/login')) {
      dirty = false;
      start();
    }
    if (!response.ok) throw new Error(data.error || (response.status === 413 ? 'That photo is too large.' : 'Something went wrong. Please try again.'));
    return data;
  }

  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 3500);
  }
  /** Runs an action from a button: no double clicks, and any error is shown. */
  async function run(button, work) {
    if (button?.disabled) return;
    if (button) button.disabled = true;
    try {
      await work();
    } catch (error) {
      toast(error.message);
    } finally {
      if (button) button.disabled = false;
    }
  }

  let dirty = false;
  const setDirty = (value) => {
    dirty = value;
    const note = $('.savebar span');
    if (note) note.textContent = value ? 'You have unsaved changes' : '';
  };
  window.addEventListener('beforeunload', (event) => { if (dirty) event.preventDefault(); });

  /* ---------- Form pieces ---------- */
  const field = (name, label, value = '', { hint = '', type = 'text', attrs = '', area = false, cls = '' } = {}) => `
    <label class="field ${cls}"><span>${label}</span>${area
      ? `<textarea class="input" name="${name}" ${attrs}>${esc(value)}</textarea>`
      : `<input class="input" name="${name}" type="${type}" value="${esc(value)}" ${attrs}>`}${hint ? `<small>${hint}</small>` : ''}</label>`;
  const price = (name, label, value, hint) => field(name, label, value ?? '', { type: 'number', attrs: 'min="0" step="any" inputmode="decimal"', hint });
  const check = (name, label, on, hint = '') => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
  const pick = (name, label, options, value) => `<label class="field"><span>${label}</span>${choices(name, options, value)}</label>`;
  const choices = (name, options, value, attrs = '') => `<select class="input" name="${name}" ${attrs}>${options.map(([key, text]) => `<option value="${esc(key)}" ${String(key) === String(value) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
  const photo = (name, label, url, hint = '') => `
    <div class="photo" data-photo><div class="frame">${url ? `<img src="${esc(small(url))}" alt="">` : 'No photo'}</div>
      <div><span class="label">${label}</span><input type="hidden" name="${name}" value="${esc(url)}">
      <label class="btn small">${url ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" data-upload hidden></label>${hint ? `<small style="display:block;margin-top:6px">${hint}</small>` : ''}</div></div>`;
  const savebar = (label = 'Save changes') => `<div class="savebar"><span></span><button class="btn main" type="submit">${label}</button></div>`;
  const values = (form) => {
    const out = Object.fromEntries(new FormData(form));
    for (const box of $$('input[type="checkbox"][name]', form)) out[box.name] = box.checked;
    return out;
  };

  /* ---------- Photos ---------- */
  function draw(image, width) {
    const scale = Math.min(1, width / image.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL('image/webp', 0.84);
    if (webp.startsWith('data:image/webp')) return webp;
    // Safari can't write WebP; JPG has no transparency, so put white behind it.
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.84);
  }
  async function upload(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode().catch(() => { throw new Error('This file can’t be opened as a photo. Use JPG, PNG or WebP.'); });
      return (await api('POST', '/admin/media', { name: file.name, full: draw(image, 1800), small: draw(image, 640) })).url;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function setPhoto(box, file) {
    if (!file) return;
    const label = $('label.btn', box);
    const input = $('[data-upload]', box);
    label.firstChild.textContent = 'Uploading…';
    input.disabled = true;
    try {
      const url = await upload(file);
      const hidden = $('input[type="hidden"]', box);
      hidden.value = url;
      $('.frame', box).innerHTML = `<img src="${esc(small(url))}" alt="">`;
      hidden.dispatchEvent(new Event('input', { bubbles: true }));
    } catch (error) {
      toast(error.message);
    }
    label.firstChild.textContent = 'Change photo';
    input.disabled = false;
    input.value = '';
  }
  document.addEventListener('change', (event) => {
    if (event.target.matches('[data-upload]')) {
      event.stopPropagation();
      setPhoto(event.target.closest('[data-photo]'), event.target.files[0]);
    }
  }, true);
  for (const type of ['dragover', 'dragleave', 'drop']) {
    document.addEventListener(type, (event) => {
      const box = event.target.closest?.('[data-photo]');
      if (type !== 'dragleave' && event.dataTransfer?.types.includes('Files')) event.preventDefault();
      box?.classList.toggle('over', type === 'dragover');
      if (type === 'drop' && box) setPhoto(box, event.dataTransfer.files[0]);
    });
  }

  /* ---------- Sign in and first setup ---------- */
  const gate = (html) => { app.innerHTML = `<div class="gate">${html}</div>`; };
  function gateForm(path, after) {
    $('form', app).addEventListener('submit', (event) => {
      event.preventDefault();
      run($('button', event.target), async () => {
        const { user } = await api('POST', path, values(event.target));
        after(user);
      });
    });
  }
  let me = null;
  async function start() {
    clearInterval(polling);
    let state;
    try {
      state = await api('GET', '/admin/state');
    } catch (error) {
      gate(`<h1>SAKAN Admin</h1><p class="error">${esc(error.message)}</p><button class="btn" onclick="location.reload()">Try again</button>`);
      return;
    }
    if (!state.connected) {
      gate('<h1>Connect the database</h1><p>The admin panel needs a database to keep orders and changes.</p><ol><li>Open this project in Vercel.</li><li>Go to <b>Storage</b>, create a <b>Neon</b> Postgres database and connect it to the project.</li><li>In <b>Settings → Environment Variables</b> add <code>ADMIN_SETUP_KEY</code> with a secret only you know.</li><li>Redeploy, then reload this page.</li></ol>');
    } else if (state.needsSetup) {
      gate(`<h1>Create the first admin</h1><p>You do this once. The setup key is the <code>ADMIN_SETUP_KEY</code> you saved in Vercel.</p>
        ${state.hasKey ? '' : '<p class="error">ADMIN_SETUP_KEY is not set in Vercel yet. Add it, redeploy and reload this page.</p>'}
        <form>${field('key', 'Setup key', '', { type: 'password', attrs: 'required autocomplete="off"' })}${field('name', 'Your name', '', { attrs: 'required' })}
        ${field('phone', 'Mobile number', '', { type: 'tel', attrs: 'required autocomplete="username" placeholder="01XXXXXXXXX"' })}
        ${field('password', 'Password (at least 8 characters)', '', { type: 'password', attrs: 'required minlength="8" autocomplete="new-password"' })}<button class="btn main">Create admin</button></form>`);
      gateForm('/admin/setup', enter);
    } else if (!state.user) {
      gate(`<h1>SAKAN Admin</h1><p class="soft">Sign in with your admin number.</p>
        <form>${field('phone', 'Mobile number', '', { type: 'tel', attrs: 'required autocomplete="username"' })}${field('password', 'Password', '', { type: 'password', attrs: 'required autocomplete="current-password"' })}<button class="btn main">Sign in</button></form>`);
      gateForm('/admin/login', enter);
    } else enter(state.user);
  }

  /* ---------- Frame and routing ---------- */
  const NAV = [['dashboard', 'Dashboard'], ['orders', 'Orders'], ['products', 'Products'], ['categories', 'Categories'], ['pages', 'Pages: text and photos'], ['rooms', 'Shop the Room'], ['google', 'Google titles'], ['messages', 'Messages'], ['customers', 'Customers'], ['settings', 'Settings']];
  let polling;
  function enter(user) {
    me = user;
    app.innerHTML = `<div class="shell"><aside class="side"><div class="bar"><strong>SAKAN Admin</strong><button type="button" class="menu-btn" aria-expanded="false">Menu <span class="count" data-count="all" hidden></span></button></div>
      <nav aria-label="Admin">${NAV.map(([key, label]) => `<a href="#/${key}" data-nav="${key}">${label}${key === 'orders' || key === 'messages' ? `<span class="count" data-count="${key}" hidden></span>` : ''}</a>`).join('')}</nav>
      <div class="foot"><a href="/" target="_blank" rel="noopener">View the site ↗</a><button type="button" data-signout>Sign out</button></div></aside><main id="main"></main></div>`;
    $('.menu-btn').onclick = (event) => event.currentTarget.setAttribute('aria-expanded', String($('.side').classList.toggle('open')));
    $('[data-signout]').onclick = (event) => run(event.currentTarget, async () => { await api('POST', '/logout', {}); dirty = false; start(); });
    route();
    refreshCounts();
    clearInterval(polling);
    polling = setInterval(() => { if (!document.hidden) refreshCounts(); }, 45_000);
  }
  let knownOrders = null;
  async function refreshCounts() {
    try {
      const summary = await api('GET', '/admin/summary');
      const show = (key, n) => $$(`[data-count="${key}"]`).forEach((el) => { el.textContent = n; el.hidden = !n; });
      show('orders', summary.newOrders);
      show('messages', summary.messages);
      show('all', summary.newOrders + summary.messages);
      document.title = `${summary.newOrders ? `(${summary.newOrders}) ` : ''}SAKAN Admin`;
      if (knownOrders !== null && summary.newOrders > knownOrders) {
        toast('A new order has arrived');
        if (['#/orders', '#/dashboard', ''].includes(location.hash)) route();
      }
      knownOrders = summary.newOrders;
    } catch { /* the next check will try again */ }
  }

  const VIEWS = {};
  let current = '';
  let ticket = 0;
  async function route() {
    if (!me || !$('#main')) return;
    if (dirty && location.hash !== current) {
      if (!confirm('Leave without saving your changes?')) {
        history.replaceState(null, '', current);
        return;
      }
    }
    dirty = false;
    current = location.hash;
    const [name = 'dashboard', ...rest] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const view = VIEWS[name] ? name : 'dashboard';
    $$('[data-nav]').forEach((a) => (a.dataset.nav === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    $('.side').classList.remove('open');
    const mine = (ticket += 1);
    const main = document.createElement('main');
    main.id = 'main';
    try {
      await VIEWS[view](main, ...rest);
    } catch (error) {
      main.innerHTML = `<p class="error">${esc(error.message)}</p><a class="btn" href="#/${view}" onclick="location.reload()">Try again</a>`;
    }
    // A slower page must not replace one opened after it.
    if (mine !== ticket || !$('#main')) return;
    $('#main').replaceWith(main);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  const go = (hash) => { dirty = false; if (location.hash === hash) route(); else location.hash = hash; };

  const head = (title, actions = '', back = '') => `<div class="head"><div>${back}<h1>${title}</h1></div><div class="actions">${actions}</div></div>`;
  const back = (href, label) => `<a class="back" href="${href}">← ${label}</a>`;
  /** Wires a form that saves in place. */
  function saves(main, work) {
    const form = $('form', main);
    form.addEventListener('input', () => setDirty(true));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      run($('.savebar button', form), async () => { await work(form); });
    });
    return form;
  }
  const linkRows = (main) => main.addEventListener('click', (event) => {
    const row = event.target.closest('tr[data-href]');
    if (row && !event.target.closest('a, button, input, select')) location.hash = row.dataset.href;
  });

  /* ---------- Dashboard ---------- */
  VIEWS.dashboard = async (main) => {
    const s = await api('GET', '/admin/summary');
    main.innerHTML = `${head('Dashboard')}
      ${s.todo.phone ? '<div class="notice"><span>Your phone number is not on the site yet, so customers can’t call you.</span><a href="#/settings">Add it</a></div>' : ''}
      ${s.todo.delivery ? '<div class="notice"><span>Delivery charges are not set. Customers see “We confirm by phone”.</span><a href="#/settings">Set charges</a></div>' : ''}
      <div class="stats">
        <a href="#/orders"><strong class="num">${s.newOrders}</strong>New orders</a><a href="#/orders"><strong class="num">${s.open}</strong>Orders in progress</a>
        <a href="#/orders"><strong class="num">${taka(s.monthTotal)}</strong>${s.monthOrders} orders in 30 days</a><a href="#/messages"><strong class="num">${s.messages}</strong>Open messages</a>
      </div>
      <div class="two"><section><h2>Latest orders</h2>${orderTable(s.recent)}</section>
        <section class="panel"><h2>Most ordered</h2>${s.best.length ? `<ul class="plain">${s.best.map((b) => `<li><span>${esc(b.name)}</span><b class="num">${b.qty}</b></li>`).join('')}</ul>` : '<p class="soft">This fills in once orders arrive.</p>'}
        <p class="soft" style="margin:16px 0 0">${s.products} products on the site, ${s.customers} customer accounts</p></section></div>`;
    linkRows(main);
  };

  /* ---------- Orders ---------- */
  const orderTable = (orders) => (orders.length ? `<div class="table-wrap"><table class="cards"><thead><tr><th>Order</th><th>Customer</th><th>Status</th><th class="right">Total</th></tr></thead><tbody>${orders.map((o) => `
    <tr data-href="#/orders/${o.id}" class="${o.seen ? '' : 'unread'}"><td><a href="#/orders/${o.id}" class="num">${esc(o.number)}</a><br><small>${when(o.createdAt)}</small></td>
    <td>${esc(o.name)}<br><small class="num">${esc(o.phone)}</small></td><td>${status(o.status)}</td><td class="right num"><b>${taka(o.total)}</b><br><small>${esc(PAYMENT[o.payment] || o.payment)}${o.paid ? ', paid' : ''}</small></td></tr>`).join('')}</tbody></table></div>`
    : '<div class="table-wrap empty">No orders here yet.</div>');

  VIEWS.orders = async (main, id) => {
    if (id) return orderPage(main, id);
    let page = 1;
    main.innerHTML = `${head('Orders')}<div class="filters"><input class="input" type="search" placeholder="Order number, name or mobile" aria-label="Search orders">${choices('status', [['', 'All statuses'], ...Object.entries(STATUS)], '', 'aria-label="Status"')}</div><div data-list></div>`;
    const load = async () => {
      const query = new URLSearchParams({ q: $('[type="search"]', main).value, status: $('select', main).value, page });
      const { orders, total, pages } = await api('GET', `/admin/orders?${query}`);
      $('[data-list]', main).innerHTML = `${orderTable(orders)}<div class="actions" style="margin-top:14px"><small>${total} ${total === 1 ? 'order' : 'orders'}</small>${pages > 1 ? `<button class="btn small" data-page="-1" ${page <= 1 ? 'disabled' : ''}>Newer</button><small>Page ${page} of ${pages}</small><button class="btn small" data-page="1" ${page >= pages ? 'disabled' : ''}>Older</button>` : ''}</div>`;
    };
    let wait;
    const reload = () => { page = 1; load().catch((e) => toast(e.message)); };
    $('[type="search"]', main).addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(reload, 300); });
    $('select', main).addEventListener('change', reload);
    main.addEventListener('click', (event) => {
      const step = event.target.closest('[data-page]');
      if (step) { page += Number(step.dataset.page); run(step, load); }
    });
    linkRows(main);
    await load();
  };

  async function orderPage(main, id) {
    const { order: o } = await api('GET', `/admin/orders/${id}`);
    if (!o.seen) setTimeout(refreshCounts);
    main.innerHTML = `${head(`Order <span class="num">${esc(o.number)}</span>`, '<button type="button" class="btn" data-print>Print invoice</button><button type="button" class="btn danger" data-delete>Delete</button>', back('#/orders', 'Orders'))}
      <form><div class="two"><div>
        <section class="panel"><h2>Items</h2><div style="overflow-x:auto"><table class="line-items"><thead><tr><th></th><th>Product</th><th class="right">Price</th><th class="right">Qty</th><th class="right">Total</th></tr></thead><tbody>${o.items.map((i) => `
          <tr data-item="${i.id}"><td><img src="${esc(small(i.image))}" alt=""></td><td>${esc(i.name)}<br><small>${wood(i.wood)} · ${esc(i.sku)}</small></td>
          <td class="right"><input class="input price num" data-price type="number" min="0" step="any" value="${i.price}" aria-label="Price"></td><td class="right"><input class="input num" data-qty type="number" min="0" max="999" value="${i.qty}" aria-label="Quantity"></td><td class="right num" data-line></td></tr>`).join('')}</tbody></table></div><small>Set a quantity to 0 to take an item out.</small></section>
        <section class="panel"><h2>Customer</h2><div class="grid">${field('name', 'Name', o.name, { attrs: 'required' })}${field('phone', 'Mobile', o.phone, { type: 'tel', attrs: 'required' })}${field('email', 'Email', o.email, { type: 'email' })}
          ${pick('zone', 'Area', [['dhaka', 'Inside Dhaka'], ['outside', 'Outside Dhaka']], o.zone)}${field('address', 'Delivery address', o.address, { area: true, cls: 'wide', attrs: 'required' })}</div>
          <p style="margin:12px 0 0"><a class="btn small" href="tel:${esc(o.phone)}">Call</a> <a class="btn small" href="https://wa.me/88${esc(o.phone)}" target="_blank" rel="noopener">WhatsApp</a> <small>${o.userId ? 'Has an account' : 'Ordered without an account'}</small></p>
          ${o.note ? `<h3 style="margin-top:18px">Note from customer</h3><p style="white-space:pre-wrap;margin:0">${esc(o.note)}</p>` : ''}</section></div>
      <div><section class="panel"><h2>Status</h2>${choices('status', Object.entries(STATUS), o.status, 'aria-label="Status"')}<small>Ordered ${when(o.createdAt)}</small></section>
        <section class="panel"><h2>Payment</h2><dl class="sums"><div><dt>Items</dt><dd class="num" data-subtotal></dd></div>
          <div><dt><label for="o-del">Delivery</label></dt><dd><input class="input num" id="o-del" name="delivery" type="number" min="0" step="any" value="${o.delivery ?? ''}" placeholder="Not set"></dd></div>
          <div><dt><label for="o-dis">Discount</label></dt><dd><input class="input num" id="o-dis" name="discount" type="number" min="0" step="any" value="${o.discount || ''}" placeholder="0"></dd></div>
          <div class="total"><dt>Total</dt><dd class="num" data-total></dd></div></dl>
          <p style="margin:12px 0 4px">${esc(PAYMENT[o.payment] || o.payment)}${o.paymentRef ? `<br><small>Transaction ID</small> <b class="num">${esc(o.paymentRef)}</b>` : ''}</p>${check('paid', 'Payment received', o.paid)}</section>
        <section class="panel">${field('adminNote', 'Private note', o.adminNote, { area: true, hint: 'Only admins see this.' })}</section></div></div>${savebar('Save order')}</form>`;
    const items = () => $$('[data-item]', main).map((row) => ({ id: Number(row.dataset.item), price: $('[data-price]', row).value, qty: Number($('[data-qty]', row).value), row }));
    const sum = () => {
      let subtotal = 0;
      for (const i of items()) {
        subtotal += i.price * i.qty;
        $('[data-line]', i.row).textContent = taka(i.price * i.qty);
      }
      $('[data-subtotal]', main).textContent = taka(subtotal);
      $('[data-total]', main).textContent = taka(subtotal + Number($('#o-del', main).value) - Number($('#o-dis', main).value));
    };
    const form = saves(main, async (f) => {
      await api('PUT', `/admin/orders/${id}`, { ...values(f), items: items().map(({ row, ...i }) => i) });
      toast('Order saved');
      refreshCounts();
      go(`#/orders/${id}`);
    });
    form.addEventListener('input', sum);
    sum();
    $('[data-print]', main).onclick = () => (dirty ? toast('Save the order before printing') : printInvoice(o));
    $('[data-delete]', main).onclick = (event) => {
      if (confirm(`Delete order ${o.number} for good? To keep a record, set its status to Cancelled instead.`)) run(event.currentTarget, async () => { await api('DELETE', `/admin/orders/${id}`); toast('Order deleted'); refreshCounts(); go('#/orders'); });
    };
  }

  async function printInvoice(o) {
    const { settings: { contact } } = await api('GET', '/admin/settings').catch(() => ({ settings: { contact: {} } }));
    $('.print-only')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<div class="print-only"><header><div><h1>SAKAN Industries Limited</h1><p>${[contact.phone, contact.email, 'www.sakanwood.com'].filter(Boolean).map(esc).join('<br>')}</p></div><div class="right"><h2>Invoice</h2><p><b>${esc(o.number)}</b><br>${new Date(o.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p></div></header>
      <p><b>${esc(o.name)}</b><br>${esc(o.phone)}<br>${esc(o.address)}</p>
      <table><thead><tr><th>Item</th><th class="right">Price</th><th class="right">Qty</th><th class="right">Total</th></tr></thead><tbody>${o.items.map((i) => `<tr><td>${esc(i.name)} (${wood(i.wood)})<br><small>${esc(i.sku)}</small></td><td class="right">${taka(i.price)}</td><td class="right">${i.qty}</td><td class="right">${taka(i.price * i.qty)}</td></tr>`).join('')}
      <tr><td colspan="3" class="right">Delivery</td><td class="right">${o.delivery === null ? 'To confirm' : taka(o.delivery)}</td></tr>${o.discount ? `<tr><td colspan="3" class="right">Discount</td><td class="right">−${taka(o.discount)}</td></tr>` : ''}
      <tr><td colspan="3" class="right"><b>Total</b></td><td class="right"><b>${taka(o.total)}</b></td></tr></tbody></table><p>${esc(PAYMENT[o.payment] || o.payment)}${o.paid ? ', paid' : ''}</p></div>`);
    window.print();
  }

  /* ---------- Products ---------- */
  const moveButtons = (label) => `<button type="button" class="btn small" data-move="-1" aria-label="Move ${label} up">↑</button> <button type="button" class="btn small" data-move="1" aria-label="Move ${label} down">↓</button>`;
  /** Up and down buttons that reorder a list and save the new order. */
  function reorder(main, list, path, render) {
    main.addEventListener('click', (event) => {
      const button = event.target.closest('[data-move]');
      if (!button) return;
      const key = button.closest('tr').dataset.id;
      const from = list.findIndex((x) => String(x.id) === key);
      const to = from + Number(button.dataset.move);
      if (to < 0 || to >= list.length) return;
      [list[from], list[to]] = [list[to], list[from]];
      render();
      $(`tr[data-id="${CSS.escape(key)}"] [data-move="${button.dataset.move}"]`, main)?.focus();
      api('PUT', path, { ids: list.map((x) => x.id) }).catch((error) => { toast(error.message); route(); });
    });
  }

  VIEWS.products = async (main, id) => {
    const [{ products }, { categories }] = await Promise.all([api('GET', '/admin/products'), api('GET', '/admin/categories')]);
    if (id) return productPage(main, id, products, categories);
    main.innerHTML = `${head('Products', '<a class="btn main" href="#/products/new">Add product</a>')}
      <div class="filters"><input class="input" type="search" placeholder="Name or model code" aria-label="Search products">${choices('category', [['', 'All categories'], ...categories.map((c) => [c.id, c.label])], '', 'aria-label="Category"')}</div><div data-list></div>`;
    const render = () => {
      const q = $('[type="search"]', main).value.trim().toLowerCase();
      const category = $('select', main).value;
      const rows = products.filter((p) => (!category || p.category === category) && (!q || `${p.name} ${p.sku}`.toLowerCase().includes(q)));
      const all = !q && !category;
      $('[data-list]', main).innerHTML = rows.length ? `<div class="table-wrap"><table class="cards"><thead><tr><th></th><th>Product</th><th class="right">Mahogany</th><th class="right">Segun</th><th>Shown as</th>${all ? '<th>Order</th>' : ''}</tr></thead><tbody>${rows.map((p) => `
        <tr data-id="${p.id}" data-href="#/products/${p.id}"><td class="media"><img src="${esc(small(p.image))}" alt="" loading="lazy"></td><td><a href="#/products/${p.id}">${esc(p.name)}</a><br><small>${esc(p.sku)} · ${esc(categories.find((c) => c.id === p.category)?.label)}</small></td>
        <td class="right num">${taka(p.mahogany)}</td><td class="right num">${taka(p.teak)}</td><td>${[p.active ? '' : '<span class="status">Hidden</span>', p.inStock ? '' : '<span class="status cancelled">Out of stock</span>', p.featured ? '<span class="status confirmed">On home page</span>' : ''].join(' ')}</td>${all ? `<td style="white-space:nowrap">${moveButtons(esc(p.name))}</td>` : ''}</tr>`).join('')}</tbody></table></div><p style="margin-top:12px"><small>${rows.length} of ${products.length} products</small></p>` : '<div class="table-wrap empty">No products match.</div>';
    };
    $('[type="search"]', main).addEventListener('input', render);
    $('select', main).addEventListener('change', render);
    reorder(main, products, '/admin/products/order', render);
    linkRows(main);
    render();
  };

  function productPage(main, id, products, categories) {
    const fresh = id === 'new';
    const p = fresh ? { gallery: [], active: true, inStock: true, category: categories[0]?.id } : products.find((x) => x.id === Number(id));
    if (!p) throw new Error('This product no longer exists.');
    let gallery = [...p.gallery];
    main.innerHTML = `${head(fresh ? 'Add product' : esc(p.name), fresh ? '' : `${p.active ? `<a class="btn" href="/product/${esc(p.slug)}" target="_blank" rel="noopener">View on site ↗</a>` : ''}<button type="button" class="btn danger" data-delete>Delete</button>`, back('#/products', 'Products'))}
      <form><div class="two"><div>
        <section class="panel"><div class="grid">${field('name', 'Name', p.name, { cls: 'wide', attrs: 'required maxlength="140"' })}${price('mahogany', 'Mahogany price (৳)', p.mahogany)}${price('teak', 'Segun price (৳)', p.teak)}
          ${field('dimensions', 'Size', p.dimensions, { hint: 'Example: 78 × 72 inches' })}${field('specTag', 'Short detail on the card', p.specTag)}${field('description', 'Description', p.description, { area: true, cls: 'wide' })}</div></section>
        <section class="panel"><h2>Photos</h2>${photo('image', 'Main photo', p.image || '', 'A wide photo works best. Large photos are made smaller for you.')}
          <h3 style="margin-top:20px">More photos</h3><div class="gallery"></div><label class="btn small" style="margin-top:10px">Add more photos<input type="file" accept="image/*" multiple data-gallery hidden></label></section></div>
      <div><section class="panel">${pick('category', 'Category', categories.map((c) => [c.id, c.label]), p.category)}<div style="height:14px"></div>${field('sku', 'Model code', p.sku, { hint: fresh ? 'Leave empty to get the next code.' : '' })}</section>
        <section class="panel">${check('active', 'Show on the site', p.active)}${check('inStock', 'In stock', p.inStock, 'When off, customers see “Out of stock” and can’t order it.')}${check('featured', 'Show on the home page', p.featured, 'The first 8 are shown.')}${check('bestseller', 'Best seller', p.bestseller, 'Comes earlier when customers sort by featured.')}</section></div></div>${savebar(fresh ? 'Add product' : 'Save product')}</form>`;
    const showGallery = () => { $('.gallery', main).innerHTML = gallery.map((url, i) => `<div><img src="${esc(small(url))}" alt=""><button type="button" data-remove="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`).join('') || '<small>None yet. Add other angles or details.</small>'; };
    showGallery();
    main.addEventListener('click', (event) => {
      const remove = event.target.closest('[data-remove]');
      if (remove) { gallery.splice(Number(remove.dataset.remove), 1); showGallery(); setDirty(true); }
    });
    $('[data-gallery]', main).addEventListener('change', async (event) => {
      const input = event.target;
      const files = [...input.files];
      input.disabled = true;
      for (const [i, file] of files.entries()) {
        toast(`Uploading photo ${i + 1} of ${files.length}…`);
        try {
          gallery.push(await upload(file));
          showGallery();
          setDirty(true);
        } catch (error) {
          toast(error.message);
          break;
        }
      }
      input.disabled = false;
      input.value = '';
    });
    saves(main, async (form) => {
      const { product } = await api(fresh ? 'POST' : 'PUT', `/admin/products${fresh ? '' : `/${p.id}`}`, { ...values(form), gallery });
      toast('Product saved. The site shows it within a minute.');
      go(`#/products/${product.id}`);
    });
    if (!fresh) $('[data-delete]', main).onclick = (event) => {
      if (confirm(`Delete “${p.name}” for good? To take it off the site for now, turn off “Show on the site”.`)) run(event.currentTarget, async () => { await api('DELETE', `/admin/products/${p.id}`); toast('Product deleted'); go('#/products'); });
    };
  }

  /* ---------- Categories ---------- */
  VIEWS.categories = async (main, id) => {
    const { categories } = await api('GET', '/admin/categories');
    if (!id) {
      main.innerHTML = `${head('Categories', '<a class="btn main" href="#/categories/new">Add category</a>')}<div data-list></div>`;
      const render = () => {
        $('[data-list]', main).innerHTML = `<div class="table-wrap"><table class="cards"><thead><tr><th></th><th>Category</th><th class="right">Products</th><th>Order</th></tr></thead><tbody>${categories.map((c) => `
          <tr data-id="${esc(c.id)}" data-href="#/categories/${esc(c.id)}"><td class="media"><img src="${esc(small(c.image))}" alt=""></td><td><a href="#/categories/${esc(c.id)}">${esc(c.label)}</a><br><small>/collection/${esc(c.id)}</small></td><td class="right num">${c.count}</td><td>${moveButtons(esc(c.label))}</td></tr>`).join('')}</tbody></table></div>`;
      };
      reorder(main, categories, '/admin/categories/order', render);
      linkRows(main);
      render();
      return;
    }
    const fresh = id === 'new';
    const c = fresh ? { highlights: [], count: 0 } : categories.find((x) => x.id === id);
    if (!c) throw new Error('This category no longer exists.');
    main.innerHTML = `${head(fresh ? 'Add category' : esc(c.label), fresh ? '' : '<button type="button" class="btn danger" data-delete>Delete</button>', back('#/categories', 'Categories'))}
      <form><section class="panel"><div class="grid">${field('label', 'Name', c.label, { attrs: 'required maxlength="60"', hint: fresh ? 'Use English letters. They become the page address.' : '' })}${field('heading', 'Heading on its page', c.heading)}
        ${field('intro', 'Introduction on its page', c.intro, { area: true, cls: 'wide', hint: 'Google also uses this as the page description.' })}${field('title', 'Title in Google', c.title, { cls: 'wide' })}
        ${field('summary', 'Text on the Categories page', c.summary, { area: true, cls: 'wide' })}${field('highlights', 'List on the Categories page', c.highlights.join('\n'), { area: true, cls: 'wide', hint: 'One item on each line.' })}</div></section>
        <section class="panel">${photo('image', 'Photo', c.image || '')}</section>${savebar(fresh ? 'Add category' : 'Save category')}</form>`;
    saves(main, async (form) => {
      const data = values(form);
      await api(fresh ? 'POST' : 'PUT', `/admin/categories${fresh ? '' : `/${encodeURIComponent(c.id)}`}`, { ...data, highlights: data.highlights.split('\n') });
      toast('Category saved. The site shows it within a minute.');
      go('#/categories');
    });
    if (!fresh) $('[data-delete]', main).onclick = (event) => {
      if (c.count) toast(`Move or delete its ${c.count} products first`);
      else if (confirm(`Delete the category “${c.label}”?`)) run(event.currentTarget, async () => { await api('DELETE', `/admin/categories/${encodeURIComponent(c.id)}`); toast('Category deleted'); go('#/categories'); });
    };
  };

  /* ---------- Page text and photos ---------- */
  const PAGE_URL = { home: '/', categories: '/categories', collection: '/collection', 'room-view': '/room-view', 'wood-guide': '/wood-guide', contact: '/contact', account: '/account' };
  VIEWS.pages = async (main, page = 'home') => {
    const { pages } = await api('GET', '/admin/content');
    const shown = pages.find((p) => p.page === page) || pages[0];
    const groups = [];
    for (const f of shown.fields) {
      if (groups.at(-1)?.name !== f.group) groups.push({ name: f.group, fields: [] });
      groups.at(-1).fields.push(f);
    }
    const undo = (on) => `<button type="button" class="btn small" data-undo ${on ? '' : 'hidden'}>Use original</button>`;
    main.innerHTML = `${head('Pages: text and photos', PAGE_URL[shown.page] ? `<a class="btn" href="${PAGE_URL[shown.page]}" target="_blank" rel="noopener">View page ↗</a>` : '')}
      <nav class="tabs" aria-label="Pages">${pages.map((p) => `<a href="#/pages/${p.page}" ${p === shown ? 'aria-current="page"' : ''}>${esc(p.label)}</a>`).join('')}</nav>
      <form>${shown.fields.some((f) => f.value.includes('{{count')) ? '<p class="soft">{{count}} is replaced by the number of products. Keep it as it is.</p>' : ''}
      ${groups.map((g) => `<section class="panel">${g.name ? `<h2>${esc(g.name)}</h2>` : ''}<div class="text-fields">${g.fields.map((f) => (f.type === 'image'
        ? `<div class="text-field" data-key="${esc(f.key)}" data-original="${esc(f.original)}">${photo('', 'Photo', f.value)}${undo(f.value !== f.original)}</div>
           <div class="text-field" data-key="${esc(f.altKey)}" data-original="${esc(f.originalAlt)}"><label class="field"><small>What the photo shows (read by Google and screen readers)</small><input class="input" value="${esc(f.alt)}"></label>${undo(f.alt !== f.originalAlt)}</div>`
        : `<div class="text-field" data-key="${esc(f.key)}" data-original="${esc(f.original)}"><textarea class="input" rows="${Math.min(6, Math.ceil(f.value.length / 90))}" aria-label="${esc(f.original.slice(0, 60))}">${esc(f.value)}</textarea>${undo(f.value !== f.original)}</div>`)).join('')}</div></section>`).join('')}${savebar()}</form>`;
    // The photo tag may use a size that has no small copy, such as a logo.
    $$('.frame img', main).forEach((img) => img.addEventListener('error', () => { img.src = img.closest('[data-photo]').querySelector('input[type="hidden"]').value; }, { once: true }));
    const changes = new Map();
    const input = (row) => $('textarea, input[type="hidden"], input.input', row);
    main.addEventListener('input', (event) => {
      const row = event.target.closest('[data-key]');
      if (!row || event.target.matches('[data-upload]')) return;
      const value = input(row).value;
      const same = value === row.dataset.original;
      changes.set(row.dataset.key, same ? null : value);
      row.classList.toggle('changed', !same);
      $('[data-undo]', row).hidden = same;
    });
    main.addEventListener('click', (event) => {
      const button = event.target.closest('[data-undo]');
      if (!button) return;
      const row = button.closest('[data-key]');
      const box = input(row);
      box.value = row.dataset.original;
      if (box.type === 'hidden') $('.frame', row).innerHTML = `<img src="${esc(box.value)}" alt="">`;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    saves(main, async () => {
      if (!changes.size) return toast('Nothing has changed');
      await api('PUT', '/admin/content', { changes: Object.fromEntries(changes) });
      toast('Saved. The site shows it within a minute.');
      go(`#/pages/${shown.page}`);
    });
  };

  /* ---------- Shop the Room ---------- */
  VIEWS.rooms = async (main) => {
    const [{ settings }, { products }] = await Promise.all([api('GET', '/admin/settings'), api('GET', '/admin/products')]);
    const { rooms, suites } = settings;
    const options = products.map((p) => [p.id, `${p.name}${p.active ? '' : ' (hidden)'}`]);
    main.innerHTML = `${head('Shop the Room', '<a class="btn" href="/room-view" target="_blank" rel="noopener">View page ↗</a>')}<p class="soft">Drag a numbered pin to place it on the furniture in the photo.</p><form><div data-rooms></div><button type="button" class="btn" data-add-room>Add room</button><h2 style="margin-top:32px">Full sets</h2><div data-suites></div><button type="button" class="btn" data-add-suite>Add set</button>${savebar()}</form>`;
    const render = () => {
      $('[data-rooms]', main).innerHTML = rooms.map((r, ri) => `<section class="panel" data-room="${ri}"><div class="grid" style="margin-bottom:16px">${field('label', 'Room name', r.label)}${field('alt', 'What the photo shows', r.alt)}${photo('image', 'Room photo', r.image)}</div>
        ${r.image ? `<div class="room-photo"><img src="${esc(r.image)}" alt="">${r.pieces.map((p, i) => `<span class="pin" data-pin="${i}" style="left:${p.x}%;top:${p.y}%">${i + 1}</span>`).join('')}</div>` : '<p class="soft">Add a photo to place pins on it.</p>'}
        ${r.pieces.map((p, i) => `<div class="pin-row" data-piece="${i}"><b>${i + 1}</b><input class="input" name="name" value="${esc(p.name)}" aria-label="Pin ${i + 1} name" placeholder="Short name">${choices('id', options, p.id, `aria-label="Pin ${i + 1} product"`)}<button type="button" class="btn small danger" data-remove-pin="${i}">Remove</button></div>`).join('')}
        <div class="actions" style="margin-top:12px"><button type="button" class="btn small" data-add-pin>Add pin</button><button type="button" class="btn small danger" data-remove-room>Remove room</button></div></section>`).join('');
      $('[data-suites]', main).innerHTML = suites.map((s, si) => `<section class="panel" data-suite="${si}"><div class="grid" style="margin-bottom:14px">${field('title', 'Set name', s.title)}${photo('image', 'Photo', s.image)}</div>
        ${s.products.map((id, i) => `<div class="pin-row" data-suite-item="${i}"><b>${i + 1}</b>${choices('product', options, id, `aria-label="Product ${i + 1}" style="grid-column:2 / 4"`)}<button type="button" class="btn small danger" data-remove-item="${i}">Remove</button></div>`).join('')}
        <div class="actions" style="margin-top:12px"><button type="button" class="btn small" data-add-item>Add product</button><button type="button" class="btn small danger" data-remove-suite>Remove set</button></div></section>`).join('');
    };
    render();
    const at = (el) => {
      const room = el.closest('[data-room]');
      const suite = el.closest('[data-suite]');
      return { room: room && rooms[room.dataset.room], roomIndex: Number(room?.dataset.room), suite: suite && suites[suite.dataset.suite], suiteIndex: Number(suite?.dataset.suite) };
    };
    main.addEventListener('input', (event) => {
      const { room, suite } = at(event.target);
      const { name, value } = event.target;
      const piece = event.target.closest('[data-piece]');
      const item = event.target.closest('[data-suite-item]');
      if (piece) room.pieces[piece.dataset.piece][name] = name === 'id' ? Number(value) : value;
      else if (item) suite.products[item.dataset.suiteItem] = Number(value);
      else if ((room || suite) && name) (room || suite)[name] = value;
      if (room && name === 'image') render();
    });
    main.addEventListener('click', (event) => {
      const button = event.target.closest('button[type="button"]');
      if (!button) return;
      const { room, roomIndex, suite, suiteIndex } = at(button);
      const d = button.dataset;
      if ('addRoom' in d) rooms.push({ id: '', label: '', image: '', alt: '', pieces: [{ id: products[0].id, name: '', x: 50, y: 50 }] });
      else if ('addSuite' in d) suites.push({ title: '', image: '', products: [products[0].id] });
      else if ('addPin' in d) room.pieces.push({ id: products[0].id, name: '', x: 50, y: 50 });
      else if ('removePin' in d) room.pieces.splice(Number(d.removePin), 1);
      else if ('removeRoom' in d) { if (!confirm('Remove this room?')) return; rooms.splice(roomIndex, 1); }
      else if ('addItem' in d) suite.products.push(products[0].id);
      else if ('removeItem' in d) suite.products.splice(Number(d.removeItem), 1);
      else if ('removeSuite' in d) { if (!confirm('Remove this set?')) return; suites.splice(suiteIndex, 1); }
      else return;
      setDirty(true);
      render();
    });
    main.addEventListener('pointerdown', (event) => {
      const pin = event.target.closest('[data-pin]');
      if (!pin) return;
      event.preventDefault();
      const piece = at(pin).room.pieces[pin.dataset.pin];
      const area = pin.parentElement.getBoundingClientRect();
      pin.setPointerCapture(event.pointerId);
      pin.onpointermove = (move) => {
        piece.x = Math.round(Math.min(98, Math.max(2, ((move.clientX - area.left) / area.width) * 100)));
        piece.y = Math.round(Math.min(98, Math.max(2, ((move.clientY - area.top) / area.height) * 100)));
        pin.style.left = `${piece.x}%`;
        pin.style.top = `${piece.y}%`;
        setDirty(true);
      };
      pin.onpointerup = pin.onpointercancel = () => { pin.onpointermove = null; };
    });
    saves(main, async () => {
      await api('PUT', '/admin/settings', { settings: { rooms, suites } });
      toast('Saved. The site shows it within a minute.');
      go('#/rooms');
    });
  };

  /* ---------- Google titles ---------- */
  VIEWS.google = async (main) => {
    const { settings: { seo } } = await api('GET', '/admin/settings');
    const names = { home: 'Home', categories: 'Categories', collection: 'Collection', 'room-view': 'Shop the Room', 'wood-guide': 'Wood Guide', contact: 'Contact' };
    main.innerHTML = `${head('Google titles')}<p class="soft">What people see in Google results. Product pages get theirs from the product, and category pages from the category. {{count}} is replaced by the number of products.</p><form>${Object.entries(names).map(([page, label]) => `
      <section class="panel"><h2>${label}</h2><div class="grid">${field(`${page}.title`, 'Title', seo[page].title, { cls: 'wide', hint: 'Google cuts titles after about 60 characters.', attrs: 'required' })}${field(`${page}.description`, 'Description', seo[page].description, { area: true, cls: 'wide', hint: 'About 160 characters.', attrs: 'required' })}
      ${page === 'collection' ? field('collection.heading', 'Heading on the page', seo.collection.heading, { cls: 'wide', attrs: 'required' }) + field('collection.intro', 'Introduction on the page', seo.collection.intro, { area: true, cls: 'wide', attrs: 'required' }) : ''}</div></section>`).join('')}${savebar()}</form>`;
    saves(main, async (form) => {
      const next = {};
      for (const [key, value] of Object.entries(values(form))) {
        const [page, name] = key.split('.');
        (next[page] ||= {})[name] = value;
      }
      await api('PUT', '/admin/settings', { settings: { seo: next } });
      toast('Saved');
      setDirty(false);
    });
  };

  /* ---------- Settings ---------- */
  VIEWS.settings = async (main) => {
    const { settings: s } = await api('GET', '/admin/settings');
    const points = [0, 1, 2].map((i) => s.productPage.points[i] || { title: '', text: '' });
    main.innerHTML = `${head('Settings')}<form>
      <section class="panel"><h2>Contact on the site</h2><div class="grid">${field('phone', 'Phone', s.contact.phone, { type: 'tel', hint: 'Leave empty to hide.' })}${field('whatsapp', 'WhatsApp', s.contact.whatsapp, { type: 'tel' })}${field('email', 'Email', s.contact.email, { type: 'email' })}</div><p style="margin:12px 0 0"><small>The address and opening hours are under <a href="#/pages/contact">Pages, Contact</a>.</small></p></section>
      <section class="panel"><h2>Delivery charge</h2><div class="grid">${price('dhaka', 'Inside Dhaka (৳)', s.delivery.dhaka)}${price('outside', 'Outside Dhaka (৳)', s.delivery.outside)}</div><p style="margin:12px 0 0"><small>Leave empty to show “We confirm by phone”. Put 0 for free delivery.</small></p></section>
      <section class="panel"><h2>Payment</h2>${check('cod', 'Cash on delivery', s.payment.cod)}<div class="grid" style="margin-top:8px">${field('bkash', 'bKash number', s.payment.bkash, { type: 'tel', hint: 'Customers send money here and type the Transaction ID. Leave empty to turn off.' })}${field('nagad', 'Nagad number', s.payment.nagad, { type: 'tel', hint: 'Leave empty to turn off.' })}</div></section>
      <section class="panel"><h2>Offer</h2>${check('offerOn', 'Show the offer on every product', s.offer.enabled, 'The crossed-out price is worked out from your selling price. Only use it if you really sold at that higher price.')}<div class="grid" style="margin-top:8px">${field('percent', 'Offer (%)', s.offer.percent, { type: 'number', attrs: 'min="1" max="90" required' })}</div></section>
      <section class="panel"><h2>Text on every product page</h2><div class="grid">${field('imageNote', 'Note under the photo', s.productPage.imageNote, { cls: 'wide' })}${points.map((p, i) => field(`pt${i}`, `Point ${i + 1}`, p.title) + field(`px${i}`, `Point ${i + 1} text`, p.text)).join('')}${field('joinery', 'Wood and joinery', s.productPage.joinery, { area: true, cls: 'wide' })}${field('delivery', 'Delivery and care', s.productPage.delivery, { area: true, cls: 'wide' })}</div></section>${savebar()}</form>
      <section class="panel" style="margin-top:32px"><h2>Your password</h2><form data-password class="grid">${field('current', 'Current password', '', { type: 'password', attrs: 'required autocomplete="current-password"' })}${field('next', 'New password (at least 8 characters)', '', { type: 'password', attrs: 'required minlength="8" autocomplete="new-password"' })}<div class="wide"><button class="btn">Change password</button></div></form></section>`;
    saves(main, async (form) => {
      const v = values(form);
      await api('PUT', '/admin/settings', { settings: {
        contact: { phone: v.phone, whatsapp: v.whatsapp, email: v.email }, delivery: { dhaka: v.dhaka, outside: v.outside }, payment: { cod: v.cod, bkash: v.bkash, nagad: v.nagad },
        offer: { enabled: v.offerOn, percent: Number(v.percent) }, productPage: { imageNote: v.imageNote, joinery: v.joinery, delivery: v.delivery, points: [0, 1, 2].map((i) => ({ title: v[`pt${i}`], text: v[`px${i}`] })).filter((p) => p.title) }
      } });
      toast('Settings saved. The site shows them within a minute.');
      setDirty(false);
    });
    $('[data-password]', main).addEventListener('submit', (event) => {
      event.preventDefault();
      run($('button', event.target), async () => { await api('POST', '/me/password', values(event.target)); event.target.reset(); toast('Password changed'); });
    });
  };

  /* ---------- Customers and admins ---------- */
  function ask(title, fields, label, work) {
    const dialog = document.createElement('dialog');
    dialog.innerHTML = `<form><h2 style="margin:0">${title}</h2>${fields}<p class="error" hidden style="margin:0"></p><div class="actions"><button class="btn main">${label}</button><button type="button" class="btn" data-close>Cancel</button></div></form>`;
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove());
    $('[data-close]', dialog).onclick = () => dialog.close();
    $('form', dialog).addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = $('.btn.main', dialog);
      button.disabled = true;
      try {
        await work(values(event.target));
        dialog.close();
      } catch (error) {
        $('.error', dialog).textContent = error.message;
        $('.error', dialog).hidden = false;
        button.disabled = false;
      }
    });
    dialog.showModal();
  }
  VIEWS.customers = async (main) => {
    main.innerHTML = `${head('Customers', '<button type="button" class="btn" data-add-admin>Add admin</button>')}<div class="filters"><input class="input" type="search" placeholder="Name or mobile" aria-label="Search customers"></div><div data-list></div>`;
    let people = [];
    const load = async () => {
      people = (await api('GET', `/admin/customers?${new URLSearchParams({ q: $('[type="search"]', main).value })}`)).customers;
      $('[data-list]', main).innerHTML = people.length ? `<div class="table-wrap"><table class="cards"><thead><tr><th>Name</th><th>Address</th><th class="right">Orders</th><th></th></tr></thead><tbody>${people.map((u) => `<tr data-id="${u.id}"><td><b>${esc(u.name)}</b> ${u.role === 'admin' ? '<span class="status confirmed">Admin</span>' : ''}<br><small class="num">${esc(u.phone)}${u.email ? ` · ${esc(u.email)}` : ''}</small></td><td><small>${esc(u.address)}</small></td>
        <td class="right num">${u.role === 'admin' ? '' : `${u.orders}<br><small>${taka(u.spent)}</small>`}</td><td class="right">${u.id === me.id ? '<small>You</small>' : '<button class="btn small" data-reset>New password</button> <button class="btn small danger" data-delete>Delete</button>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="table-wrap empty">No accounts match. Guests who order without an account are under Orders.</div>';
    };
    let wait;
    $('[type="search"]', main).addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => load().catch((e) => toast(e.message)), 300); });
    main.addEventListener('click', (event) => {
      const user = people.find((u) => u.id === Number(event.target.closest('tr')?.dataset.id));
      if (event.target.closest('[data-reset]')) ask(`New password for ${esc(user.name)}`, field('password', 'Password (at least 8 characters)', '', { attrs: 'required minlength="8" autocomplete="off"', hint: 'Tell the customer yourself. They are signed out everywhere.' }), 'Set password', async (v) => { await api('PUT', `/admin/customers/${user.id}/password`, v); toast('Password changed'); });
      if (event.target.closest('[data-delete]') && confirm(`Delete the account of ${user.name}? Their orders stay.`)) run(event.target, async () => { await api('DELETE', `/admin/customers/${user.id}`); await load(); toast('Account deleted'); });
      if (event.target.closest('[data-add-admin]')) ask('Add admin', '<p class="soft" style="margin:0">An admin can see every order and change everything here.</p>' + field('name', 'Name', '', { attrs: 'required' }) + field('phone', 'Mobile number', '', { type: 'tel', attrs: 'required' }) + field('password', 'Password (at least 8 characters)', '', { attrs: 'required minlength="8" autocomplete="off"' }), 'Add admin', async (v) => { await api('POST', '/admin/admins', v); await load(); toast('Admin added'); });
    });
    await load();
  };

  /* ---------- Messages ---------- */
  VIEWS.messages = async (main) => {
    const { inquiries } = await api('GET', '/admin/inquiries');
    main.innerHTML = `${head('Messages')}<p class="soft">From the form on the contact page.</p>${inquiries.map((m) => `<section class="panel" data-id="${m.id}"><div class="head" style="margin-bottom:10px"><div><b>${esc(m.name)}</b> · <a class="num" href="tel:${esc(m.phone)}">${esc(m.phone)}</a><br><small>${when(m.createdAt)}${[m.wood, m.category].filter(Boolean).map((x) => ` · ${esc(x)}`).join('')}</small></div>
      <div class="actions"><button class="btn small" data-done="${!m.done}">${m.done ? 'Reopen' : 'Mark as done'}</button><button class="btn small danger" data-delete>Delete</button></div></div><p style="margin:0;white-space:pre-wrap;${m.done ? 'color:var(--soft)' : ''}">${esc(m.message) || '<span class="soft">No message</span>'}</p></section>`).join('') || '<div class="table-wrap empty">No messages yet.</div>'}`;
    main.addEventListener('click', (event) => {
      const id = event.target.closest('[data-id]')?.dataset.id;
      const done = event.target.closest('[data-done]');
      const after = async () => { refreshCounts(); await route(); };
      if (done) run(done, async () => { await api('PUT', `/admin/inquiries/${id}`, { done: done.dataset.done === 'true' }); await after(); });
      if (event.target.closest('[data-delete]') && confirm('Delete this message?')) run(event.target, async () => { await api('DELETE', `/admin/inquiries/${id}`); await after(); });
    });
  };

  start();
})();
