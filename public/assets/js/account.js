/** Account page: sign in, register, orders, details and order tracking. */
(() => {
  'use strict';
  const { api, setUser, signedIn, submitForm, formatTaka, escapeHtml: esc, showToast, getWoodLabel, openCheckout, cartSize, paymentText, advanceText, invoiceButton } = window.SAKAN_APP;
  const page = document.getElementById('accountPage');
  const root = document.getElementById('accountRoot');
  const track = document.getElementById('accountTrack');
  const title = document.getElementById('accountTitle');
  const pageTitle = title.textContent;
  const params = new URLSearchParams(window.location.search);
  const STEPS = [['new', 'Received'], ['confirmed', 'Confirmed'], ['making', 'Being made'], ['shipped', 'On the way'], ['delivered', 'Delivered']];
  const icon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  const ICONS = {
    orders: icon('<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
    details: icon('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    password: icon('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    track: icon('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
    signout: icon('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
    admin: icon('<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>'),
    down: icon('<path d="m6 9 6 6 6-6"/>'),
    check: icon('<path d="m5 12 5 5 9-10"/>')
  };
  let mode = 'login';
  let user = null;
  let linked = params.get('order') || ''; // The order this page was opened for.

  /* ---------- Pieces ---------- */
  const field = (name, label, attributes = '', value = '') => {
    const input = `<input class="input-field" id="ac-${name}" name="${name}" value="${esc(value)}" ${attributes}>`;
    return `<div class="form-field"><label for="ac-${name}">${label}</label>${attributes.includes('type="password"')
      ? `<div class="password-box">${input}<button type="button" data-reveal-password aria-label="Show password" aria-controls="ac-${name}">Show</button></div>` : input}</div>`;
  };
  const problem = '<p class="form-error" role="alert" hidden></p>';

  function orderCard(order, open) {
    const at = STEPS.findIndex(([key]) => key === order.status);
    const pieces = order.items.reduce((n, i) => n + i.qty, 0);
    const photo = (i) => esc(i.image.replace(/\.webp$/, '-sm.webp'));
    return `
      <details class="order-card" ${open ? 'open' : ''}>
        <summary>
          <span class="order-thumbs">${order.items.slice(0, 3).map((i) => `<img src="${photo(i)}" alt="" width="60" height="60" loading="lazy">`).join('')}</span>
          <span class="order-id"><strong class="num">${esc(order.number)}</strong><span>${new Date(order.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${pieces} ${pieces === 1 ? 'piece' : 'pieces'}</span></span>
          <span class="order-sum"><strong class="num">${formatTaka(order.total)}</strong><span class="order-status is-${esc(order.status)}">${order.status === 'cancelled' ? 'Cancelled' : STEPS[at]?.[1] || ''}</span></span>
          ${ICONS.down}
        </summary>
        <div class="order-body">
          ${order.status === 'cancelled' ? '<p class="order-cancelled">This order was cancelled.</p>'
            : `<ol class="order-steps">${STEPS.map(([, label], i) => `<li class="${i <= at ? 'is-done' : ''}" ${i === at ? 'aria-current="step"' : ''}><i>${ICONS.check}</i>${label}</li>`).join('')}</ol>`}
          <ul class="order-items">${order.items.map((i) => `
            <li><img src="${photo(i)}" alt="" width="76" height="58" loading="lazy"><span>${esc(i.name)}<small>${getWoodLabel(i.wood)} × ${i.qty}${i.detail ? `. ${esc(i.detail)}` : ''}</small></span><span class="num">${formatTaka(i.price * i.qty)}</span></li>`).join('')}</ul>
          <div class="order-foot">
            <div><h4>Deliver to</h4><p>${esc(order.address)}</p><h4>Payment</h4><p>${order.paid ? 'Paid in full' : paymentText(order)}</p>${invoiceButton(order)}</div>
            <dl>
              <div><dt>Items</dt><dd class="num">${formatTaka(order.subtotal)}</dd></div>
              <div><dt>Delivery</dt><dd class="num">${order.delivery === null ? 'We confirm by phone' : order.delivery ? formatTaka(order.delivery) : 'Free'}</dd></div>
              ${order.carry || order.setup || order.serviceFee ? `<div><dt>${[order.carry && 'Carrying', order.setup && 'Set-up'].filter(Boolean).join(' and ') || 'Carrying and set-up'}</dt><dd class="num">${order.serviceFee === null ? 'We confirm by phone' : formatTaka(order.serviceFee)}</dd></div>` : ''}
              ${order.discount ? `<div><dt>Discount</dt><dd class="num">−${formatTaka(order.discount)}</dd></div>` : ''}
              <div class="is-total"><dt>Total</dt><dd class="num">${formatTaka(order.total)}</dd></div>
              ${order.advance && !order.paid ? `<div class="is-advance"><dt>${advanceText(order)}</dt><dd class="num">${formatTaka(order.advance)}</dd></div><div><dt>Pay on delivery</dt><dd class="num">${formatTaka(order.total - order.advance)}</dd></div>` : ''}
            </dl>
          </div>
        </div>
      </details>`;
  }

  const trackForm = () => `
    <form class="track-form" data-form="track">
      ${field('number', 'Order number', 'required autocomplete="off" placeholder="SK-XXXXXXXX" maxlength="20"', linked)}
      ${field('trackPhone', 'Mobile number on the order', 'required type="tel" inputmode="tel" placeholder="01XXXXXXXXX"')}
      <button class="btn btn-primary" type="submit">Find order</button>${problem}
    </form>`;

  /** The orders we already know, then the form for any other. */
  const tracker = () => `<div data-tracker><div data-known aria-live="polite"></div>
    <details class="track-more" open><summary hidden>${ICONS.track}Track another order${ICONS.down}</summary>${trackForm()}</details></div>`;

  /** Shows the orders of this account and this device, so nobody has to type a number we have. */
  async function loadKnown(openNumber = linked) {
    const box = page.querySelector('[data-tracker]');
    if (!box) return;
    const [device, mine] = await Promise.all([api('GET', '/device/orders'), user ? api('GET', '/my/orders') : { orders: [] }].map((work) => Promise.resolve(work).then((r) => r.orders, () => [])));
    if (!box.isConnected) return;
    const orders = [...new Map([...mine, ...device].map((order) => [order.number, order])).values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const wanted = orders.some((order) => order.number === openNumber) ? openNumber : orders[0]?.number;
    const more = box.querySelector('.track-more');
    const typing = more.contains(document.activeElement) || [...more.querySelectorAll('input')].some((input) => input.value && input.value !== wanted);
    box.querySelector('[data-known]').innerHTML = orders.length ? `<div class="order-list">${orders.map((order) => orderCard(order, order.number === wanted)).join('')}</div>
      ${device.length ? `<p class="account-help track-kept">${user ? 'Orders made without signing in are kept on this device too.' : 'Your orders are kept on this device.'} <button type="button" data-forget>Remove them from this device</button></p>` : ''}` : '';
    more.querySelector('summary').hidden = !orders.length;
    more.open = !orders.length || typing;
    if (linked && linked === wanted) more.querySelector('[name="number"]').value = '';
  }

  /* ---------- Signed out ---------- */
  function showGuest() {
    user = null;
    const joining = mode === 'register';
    const checkout = params.get('next') === 'checkout';
    page.dataset.state = 'guest';
    title.textContent = pageTitle;
    root.innerHTML = `<div class="account-gate">
      <div class="account-switch"><button type="button" data-mode="login" aria-pressed="${!joining}">Sign in</button><button type="button" data-mode="register" aria-pressed="${joining}">Create account</button></div>
      <h2>${joining ? 'Create your account' : 'Welcome back'}</h2>
      <p class="account-help">${checkout ? 'You will go straight back to checkout. Your cart is kept.' : joining ? 'Keep your orders and delivery details in one place.' : 'Sign in with your mobile number. SAKAN staff can use their email.'}</p>
      <form data-form="${mode}">
        ${joining ? field('name', 'Full name', 'required maxlength="120" autocomplete="name"') : ''}
        ${joining ? field('phone', 'Mobile number', 'required type="tel" inputmode="tel" autocomplete="username" placeholder="01XXXXXXXXX"') : field('login', 'Mobile number', 'required autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="01XXXXXXXXX"')}
        ${joining ? field('email', 'Email (optional)', 'type="email" autocomplete="email"') : ''}
        ${field('password', joining ? 'Password (at least 8 characters)' : 'Password', `required type="password" ${joining ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'}`)}
        ${problem}
        <button class="btn btn-primary" type="submit">${joining ? 'Create account' : 'Sign in'}</button>
        ${joining ? '' : '<p class="account-help">Forgot your password? <a href="/contact">Contact us</a> and we will set a new one.</p>'}
      </form></div>`;
    if (!track.firstElementChild) {
      track.innerHTML = `<section class="track-band" id="track"><div class="container"><div><h2>${ICONS.orders}Track an order</h2><p class="account-help">Orders you place on this device show here by themselves. For any other order, use its number.</p></div>${tracker()}</div></section>`;
      return loadKnown();
    }
    return null;
  }

  /* ---------- Signed in ---------- */
  const TABS = [['orders', 'Orders'], ['details', 'Your details'], ['password', 'Password'], ['track', 'Track an order']];
  const PANELS = {
    orders: () => '<h2>Your orders</h2><div class="order-list" data-orders><p class="account-help">Loading your orders…</p></div>',
    details: () => `<h2>Your details</h2><p class="account-help">We fill these in for you at checkout.</p><form data-form="profile">
      <div class="form-grid">
        <div class="form-field--full">${field('name', 'Full name', 'required maxlength="120" autocomplete="name"', user.name)}</div>
        ${field('email', 'Email', 'type="email" autocomplete="email"', user.email)}
        <div class="form-field"><label for="ac-zone">Delivery area</label><select class="select-field" id="ac-zone" name="zone"><option value="dhaka">Inside Dhaka</option><option value="outside" ${user.zone === 'outside' ? 'selected' : ''}>Outside Dhaka</option></select></div>
        <div class="form-field form-field--full"><label for="ac-address">Delivery address</label><textarea class="input-field" id="ac-address" name="address" rows="3" maxlength="500" autocomplete="street-address" placeholder="House, road, area, district">${esc(user.address)}</textarea></div>
      </div>
      <p class="account-help">You sign in with <strong class="num">${esc(user.phone || user.email)}</strong></p>
      ${problem}<button class="btn btn-primary" type="submit">Save details</button></form>`,
    password: () => `<h2>Password</h2><p class="account-help">Changing it signs you out on your other devices.</p><form data-form="password">
      ${field('current', 'Current password', 'required type="password" autocomplete="current-password"')}
      ${field('next', 'New password (at least 8 characters)', 'required type="password" minlength="8" autocomplete="new-password"')}
      ${problem}<button class="btn btn-primary" type="submit">Change password</button></form>`,
    track: () => `<h2>Track an order</h2><p class="account-help">Your orders show here by themselves. For any other order, use its number.</p>${tracker()}`
  };

  function showUser() {
    page.dataset.state = 'user';
    title.textContent = `Hello, ${user.name}`;
    track.innerHTML = '';
    root.innerHTML = `<div class="account-layout">
      <nav class="account-menu" aria-label="Your account">
        ${TABS.map(([key, label]) => `<button type="button" data-tab="${key}">${ICONS[key]}${label}</button>`).join('')}
        ${user.role !== 'customer' ? `<a class="btn-menu" href="/admin">${ICONS.admin}Admin panel</a>` : ''}
        <button type="button" data-signout>${ICONS.signout}Sign out</button>
      </nav><section class="account-panel"></section></div>`;
    showTab();
  }

  function showTab() {
    const wanted = window.location.hash.slice(1);
    const tab = PANELS[wanted] ? wanted : 'orders';
    for (const button of root.querySelectorAll('[data-tab]')) {
      if (button.dataset.tab === tab) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    const panel = document.createElement('section');
    panel.className = 'account-panel';
    panel.innerHTML = PANELS[tab]();
    root.querySelector('.account-panel').replaceWith(panel);
    if (tab === 'orders') loadOrders(panel.querySelector('[data-orders]'));
    if (tab === 'track') loadKnown();
  }

  async function loadOrders(list) {
    try {
      const { orders } = await api('GET', '/my/orders');
      list.innerHTML = orders.map((order, i) => orderCard(order, i === 0)).join('')
        || '<div class="orders-empty"><strong>No orders yet</strong><p>When you order a piece, you can follow it here from our workshop to your door.</p><a class="btn btn-primary" href="/collection">Browse the collection</a></div>';
    } catch (error) {
      list.innerHTML = `<p class="form-error">${esc(error.message)}</p>`;
    }
  }

  function enter(next) {
    const checkout = params.get('next') === 'checkout' && cartSize();
    // The shop's team works in the admin panel.
    if (next.role !== 'customer' && !checkout) return location.assign('/admin');
    user = next;
    setUser(user);
    showUser();
    window.scrollTo(0, 0);
    if (checkout) openCheckout();
  }

  const forms = {
    login: async (fields) => enter((await api('POST', '/login', fields)).user),
    register: async (fields) => enter((await api('POST', '/register', fields)).user),
    profile: async (fields) => {
      user = (await api('PUT', '/me', fields)).user;
      setUser(user);
      title.textContent = `Hello, ${user.name}`;
      showToast('Your details are saved');
    },
    password: async (fields, form) => {
      await api('POST', '/me/password', fields);
      form.reset();
      showToast('Your password is changed');
    },
    track: async (fields, form) => {
      const { order } = await api('POST', '/orders/track', { number: fields.number, phone: fields.trackPhone });
      form.reset();
      linked = '';
      form.elements.number.value = '';
      document.activeElement?.blur();
      await loadKnown(order.number);
      const box = page.querySelector('[data-known]');
      // Without cookies the device can't keep it, so show the order we just found.
      if (!box.textContent.includes(order.number)) box.innerHTML = `<div class="order-list">${orderCard(order, true)}</div>`;
      box.querySelector('.order-card[open]').scrollIntoView({ block: 'nearest' });
    }
  };

  page.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    submitForm(form, form.querySelector('.form-error'), (fields) => forms[form.dataset.form](fields, form));
  });
  page.addEventListener('click', async (event) => {
    const reveal = event.target.closest('[data-reveal-password]');
    if (reveal) {
      const input = reveal.previousElementSibling;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      reveal.textContent = show ? 'Hide' : 'Show';
      reveal.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    }
    const choice = event.target.closest('[data-mode]');
    if (choice) {
      mode = choice.dataset.mode;
      showGuest();
      root.querySelector(`[data-mode="${mode}"]`).focus();
    }
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      window.history.replaceState(null, '', `#${tab.dataset.tab}`);
      showTab();
      tab.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    if (event.target.closest('[data-forget]') && window.confirm('Remove these orders from this device? To see them here again you need the order number and mobile number.')) {
      try {
        await api('DELETE', '/device/orders', {});
        await loadKnown();
        showToast('Removed from this device');
      } catch (error) {
        showToast(error.message);
      }
    }
    if (event.target.closest('[data-signout]')) {
      try {
        await api('POST', '/logout', {});
        setUser(null);
        mode = 'login';
        window.history.replaceState(null, '', window.location.pathname);
        showGuest();
        window.scrollTo(0, 0);
      } catch (error) {
        showToast(error.message);
      }
    }
  });
  document.getElementById('trackLink').addEventListener('click', (event) => {
    const section = document.getElementById('track');
    if (!section) return;
    event.preventDefault();
    section.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    if (section.querySelector('.track-more').open) section.querySelector('input').focus({ preventScroll: true });
  });
  window.addEventListener('hashchange', () => { if (user) showTab(); });

  if (!window.SAKAN_SHOP?.ordering) {
    root.innerHTML = '<div class="account-gate"><h2>Opening soon</h2><p class="account-help">Accounts and online ordering open soon.</p></div>';
    return;
  }
  // Someone who was signed in last time sees that layout while we check.
  if (localStorage.getItem('sakan_uid')) page.dataset.state = 'user';
  signedIn.then(async (found) => {
    user = found;
    if (user) return showUser();
    await showGuest();
    if (window.location.hash === '#track') document.getElementById('track').scrollIntoView();
  });
})();
