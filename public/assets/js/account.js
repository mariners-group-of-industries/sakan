/** Account page: sign in, register, orders, profile and order tracking. */
(() => {
  'use strict';
  const { api, setUser, signedIn, submitForm, formatTaka, escapeHtml: esc, showToast, getWoodLabel, openCheckout, cartSize, PAYMENTS } = window.SAKAN_APP;
  const root = document.getElementById('accountRoot');
  const params = new URLSearchParams(window.location.search);
  const STEPS = [['new', 'Received'], ['confirmed', 'Confirmed'], ['making', 'Being made'], ['shipped', 'On the way'], ['delivered', 'Delivered']];
  let mode = 'login';

  const field = (name, label, attributes = '', value = '') => `
    <div class="form-field"><label for="ac-${name}">${label}</label><input class="input-field" id="ac-${name}" name="${name}" value="${esc(value)}" ${attributes}></div>`;
  const problem = '<p class="form-error" role="alert" hidden></p>';

  function orderCard(order) {
    const at = STEPS.findIndex(([key]) => key === order.status);
    return `
      <article class="order-card">
        <header><h3 class="num">${esc(order.number)}</h3><span>${new Date(order.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span></header>
        ${order.status === 'cancelled' ? '<p class="order-cancelled">This order was cancelled.</p>'
          : `<ol class="order-steps">${STEPS.map(([, label], i) => `<li class="${i <= at ? 'is-done' : ''}" ${i === at ? 'aria-current="step"' : ''}>${label}</li>`).join('')}</ol>`}
        <ul class="order-items">${order.items.map((i) => `
          <li><img src="${esc(i.image.replace(/\.webp$/, '-sm.webp'))}" alt="" width="64" height="48" loading="lazy">
            <span>${esc(i.name)}<small>${getWoodLabel(i.wood)} × ${i.qty}</small></span><span class="num">${formatTaka(i.price * i.qty)}</span></li>`).join('')}</ul>
        <dl class="order-sums">
          <div><dt>Delivery</dt><dd class="num">${order.delivery === null ? 'We confirm by phone' : order.delivery ? formatTaka(order.delivery) : 'Free'}</dd></div>
          ${order.discount ? `<div><dt>Discount</dt><dd class="num">−${formatTaka(order.discount)}</dd></div>` : ''}
          <div class="is-total"><dt>Total</dt><dd class="num">${formatTaka(order.total)}</dd></div>
          <div><dt>Payment</dt><dd>${PAYMENTS[order.payment] || esc(order.payment)}${order.paid ? ', paid' : ''}</dd></div>
          <div><dt>Deliver to</dt><dd>${esc(order.address)}</dd></div>
        </dl>
      </article>`;
  }

  const trackPanel = () => `
    <section class="account-panel" id="track">
      <h2>Track an order</h2>
      <form data-form="track">
        ${field('number', 'Order number', 'required autocomplete="off" placeholder="SK-XXXXXXXX" maxlength="20"', params.get('order') || '')}
        ${field('trackPhone', 'Mobile number used for the order', 'required type="tel" inputmode="tel" placeholder="01XXXXXXXXX"')}
        ${problem}<button class="btn btn-secondary" type="submit">Find order</button>
      </form>
      <div class="order-list" data-track-result style="margin-top:20px"></div>
    </section>`;

  function showGuest() {
    const joining = mode === 'register';
    const next = params.get('next') === 'checkout' ? '<p class="account-help" style="margin-bottom:16px">Sign in and you will go straight back to checkout. Your cart is kept.</p>' : '';
    root.innerHTML = `<div class="account account--guest">
      <section class="account-panel">
        <div class="account-switch"><button type="button" data-mode="login" aria-pressed="${!joining}">Sign in</button><button type="button" data-mode="register" aria-pressed="${joining}">Create account</button></div>
        ${next}
        <form data-form="${mode}">
          ${joining ? field('name', 'Full name', 'required maxlength="120" autocomplete="name"') : ''}
          ${field('phone', 'Mobile number', 'required type="tel" inputmode="tel" autocomplete="username" placeholder="01XXXXXXXXX"')}
          ${joining ? field('email', 'Email (optional)', 'type="email" autocomplete="email"') : ''}
          ${field('password', joining ? 'Password (at least 8 characters)' : 'Password', `required type="password" ${joining ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'}`)}
          ${problem}
          <button class="btn btn-primary" type="submit">${joining ? 'Create account' : 'Sign in'}</button>
          ${joining ? '' : '<p class="account-help">Forgot your password? <a href="/contact">Contact us</a> and we will set a new one for you.</p>'}
        </form>
      </section>
      ${trackPanel()}
    </div>`;
  }

  async function showUser(user) {
    root.innerHTML = `<div class="account">
      <div class="account-bar"><p>Hello, <strong>${esc(user.name)}</strong></p><div>
        ${user.role === 'admin' ? '<a class="btn btn-primary" href="/admin">Open admin panel</a>' : ''}
        <button type="button" class="btn btn-secondary" data-signout>Sign out</button></div></div>
      <section><h2>Your orders</h2><div class="order-list" data-orders><p class="account-help">Loading your orders…</p></div></section>
      <div class="account account--guest">
        <section class="account-panel"><h2>Your details</h2><form data-form="profile">
          ${field('name', 'Full name', 'required maxlength="120" autocomplete="name"', user.name)}
          ${field('email', 'Email', 'type="email" autocomplete="email"', user.email)}
          ${field('address', 'Delivery address', 'maxlength="500" autocomplete="street-address"', user.address)}
          <div class="form-field"><label for="ac-zone">Delivery area</label><select class="select-field" id="ac-zone" name="zone">
            <option value="dhaka">Inside Dhaka</option><option value="outside" ${user.zone === 'outside' ? 'selected' : ''}>Outside Dhaka</option></select></div>
          <p class="account-help">Sign in with: <span class="num">${esc(user.phone || user.email)}</span></p>
          ${problem}<button class="btn btn-primary" type="submit">Save details</button></form></section>
        <section class="account-panel"><h2>Change password</h2><form data-form="password">
          ${field('current', 'Current password', 'required type="password" autocomplete="current-password"')}
          ${field('next', 'New password (at least 8 characters)', 'required type="password" minlength="8" autocomplete="new-password"')}
          ${problem}<button class="btn btn-primary" type="submit">Change password</button></form></section>
        ${trackPanel()}
      </div></div>`;
    const list = root.querySelector('[data-orders]');
    try {
      const { orders } = await api('GET', '/my/orders');
      list.innerHTML = orders.map(orderCard).join('') || '<p class="account-help">No orders yet. <a href="/collection">Browse the collection</a>.</p>';
    } catch (error) {
      list.innerHTML = `<p class="form-error">${esc(error.message)}</p>`;
    }
  }

  function enter(user) {
    setUser(user);
    showUser(user);
    if (params.get('next') === 'checkout' && cartSize()) openCheckout();
  }

  const forms = {
    login: async (fields) => enter((await api('POST', '/login', fields)).user),
    register: async (fields) => enter((await api('POST', '/register', fields)).user),
    profile: async (fields) => {
      const { user } = await api('PUT', '/me', fields);
      setUser(user);
      root.querySelector('.account-bar strong').textContent = user.name;
      showToast('Your details are saved');
    },
    password: async (fields, form) => {
      await api('POST', '/me/password', fields);
      form.reset();
      showToast('Your password is changed');
    },
    track: async (fields) => {
      const result = root.querySelector('[data-track-result]');
      result.innerHTML = '';
      const { order } = await api('POST', '/orders/track', { number: fields.number, phone: fields.trackPhone });
      result.innerHTML = orderCard(order);
    }
  };

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    submitForm(form, form.querySelector('.form-error'), (fields) => forms[form.dataset.form](fields, form));
  });
  root.addEventListener('click', async (event) => {
    const tab = event.target.closest('[data-mode]');
    if (tab) {
      mode = tab.dataset.mode;
      showGuest();
      root.querySelector(`[data-mode="${mode}"]`).focus();
    }
    if (event.target.closest('[data-signout]')) {
      try {
        await api('POST', '/logout', {});
        setUser(null);
        mode = 'login';
        showGuest();
      } catch (error) {
        showToast(error.message);
      }
    }
  });

  if (!window.SAKAN_SHOP?.ordering) {
    root.innerHTML = '<p>Accounts and online ordering open soon.</p>';
    return;
  }
  signedIn.then((user) => {
    if (user) showUser(user);
    else showGuest();
    if (window.location.hash === '#track') document.getElementById('track')?.scrollIntoView();
  });
})();
