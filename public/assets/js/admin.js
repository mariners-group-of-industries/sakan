/** SAKAN admin panel. Every value from the database goes through esc() before it reaches the page. */
(() => {
  'use strict';

  /* ---------- Helpers ---------- */
  const app = document.getElementById('app');
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const taka = (n) => `৳\u00a0${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const when = (date) => new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const day = (date, options = { day: 'numeric', month: 'short' }) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', options);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const small = (url) => (url || '').replace(/\.webp$/, '-sm.webp');
  const wood = (key) => (key === 'teak' ? 'Segun' : 'Mahogany');
  const STATUS = { new: 'New', confirmed: 'Confirmed', making: 'Being made', shipped: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled' };
  const PAYMENT = { cod: 'By phone', bkash: 'bKash', nagad: 'Nagad' };
  const paidText = (o) => (o.paid ? 'Paid in full' : !o.advance ? 'Pay on delivery' : o.advancePaid ? 'Advance received' : o.paymentRef ? 'Check the advance' : 'Advance due');
  const svg = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  const ICON = {
    dashboard: svg('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
    orders: svg('<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
    messages: svg('<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5Z"/>'),
    customers: svg('<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>'),
    products: svg('<path d="M4 11V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v4"/><path d="M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2v-5ZM5 18v2M19 18v2"/>'),
    categories: svg('<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>'),
    pages: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
    rooms: svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    google: svg('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
    team: svg('<circle cx="8" cy="8" r="3.5"/><path d="M2 20a6 6 0 0 1 11-3.3"/><circle cx="17" cy="14" r="2.5"/><path d="M17 16.5V22M17 19.5h2.5"/>'),
    settings: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
    site: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>'),
    signout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
    money: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>'),
    check: svg('<path d="m5 12 5 5 9-10"/>')
  };
  const thumbs = (urls) => `<span class="thumbs">${urls.slice(0, 3).map((url) => `<img src="${esc(small(url))}" alt="" loading="lazy">`).join('')}${urls.length > 3 ? `<b>+${urls.length - 3}</b>` : ''}</span>`;
  const status = (key) => `<span class="status ${esc(key)}">${esc(STATUS[key] || key)}</span>`;

  async function api(method, path, body) {
    let response;
    try {
      response = await fetch(`/api${path}`, method === 'GET' ? {} : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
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
  const gate = (html) => { app.innerHTML = `<div class="gate-page"><div class="gate-photo"><img src="/assets/images/scenes/craft-atelier.webp" alt=""><img class="logo" src="/assets/images/sakan-logo-light.webp" alt="SAKAN" width="150" height="119"></div><div class="gate">${html}</div></div>`; };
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
  /** Hides what this person may not do. The server checks every request again. */
  const can = (rule) => {
    const [module, action] = rule.split('.');
    return me.role === 'admin' || Boolean(me.permissions?.[module]?.includes(action));
  };
  /** Shows a form for reading only. */
  function lock(form) {
    form.classList.add('locked');
    for (const el of $$('input, select, textarea, button', form)) el.disabled = true;
    $$('.savebar, label.btn', form).forEach((el) => el.remove());
    form.insertAdjacentHTML('afterbegin', '<p class="soft">You can look at this, but not change it.</p>');
  }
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
        ${field('login', 'Email or mobile number', '', { attrs: 'required autocomplete="username"' })}
        ${field('password', 'Password (at least 8 characters)', '', { type: 'password', attrs: 'required minlength="8" autocomplete="new-password"' })}<button class="btn main">Create admin</button></form>`);
      gateForm('/admin/setup', enter);
    } else if (!state.user) {
      gate(`<h1>Shop admin</h1><p class="soft">Sign in with the email or mobile number and password you were given.</p>
        <form>${field('login', 'Email or mobile number', '', { attrs: 'required autocomplete="username"' })}${field('password', 'Password', '', { type: 'password', attrs: 'required autocomplete="current-password"' })}<button class="btn main">Sign in</button></form>`);
      gateForm('/admin/login', enter);
    } else enter(state.user);
  }

  /* ---------- Frame and routing ---------- */
  const NAV = [
    ['Shop', [['dashboard', 'Dashboard'], ['orders', 'Orders'], ['messages', 'Messages'], ['customers', 'Customers']]],
    ['Catalogue', [['products', 'Products'], ['categories', 'Categories']]],
    ['Website', [['pages', 'Text and photos'], ['rooms', 'Shop the Room'], ['google', 'Google titles']]],
    ['Manage', [['team', 'Team'], ['settings', 'Settings']]]
  ];
  const mayOpen = (view) => view === 'me' || (view === 'team' ? me.role === 'admin' : can(`${view}.view`));
  const firstView = () => NAV.flatMap(([, links]) => links).map(([key]) => key).find(mayOpen) || 'me';
  const initials = (name) => esc(name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase());
  let polling;
  function enter(user) {
    me = user;
    knownOrders = null;
    const nav = NAV.map(([group, links]) => [group, links.filter(([key]) => mayOpen(key))]).filter(([, links]) => links.length);
    app.innerHTML = `<div class="shell"><aside class="side"><div class="bar"><a class="brand" href="#/${firstView()}"><img src="/assets/images/sakan-logo-light.webp" alt="SAKAN" width="150" height="119"><span>Shop admin</span></a><button type="button" class="menu-btn" aria-expanded="false">Menu <span class="count" data-count="all" hidden></span></button></div>
      <nav aria-label="Admin">${nav.map(([group, links]) => `<h2>${group}</h2>${links.map(([key, label]) => `<a href="#/${key}" data-nav="${key}">${ICON[key]}<span>${label}</span>${key === 'orders' || key === 'messages' ? `<span class="count" data-count="${key}" hidden></span>` : ''}</a>`).join('')}`).join('')}</nav>
      <div class="foot"><a class="person" href="#/me" data-nav="me"><b class="face">${initials(me.name)}</b><span>${esc(me.name)}<small>${esc(me.title || (me.role === 'admin' ? 'Full access' : 'Team'))}</small></span></a><a href="/" target="_blank" rel="noopener">${ICON.site}<span>View the site</span></a><button type="button" data-signout>${ICON.signout}<span>Sign out</span></button></div></aside><main id="main"></main></div>`;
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
      // The owner changed what this person may do.
      if (!dirty && !$('dialog') && JSON.stringify(summary.user) !== JSON.stringify(me)) return enter(summary.user);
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
    const [name = firstView(), ...rest] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const view = Object.hasOwn(VIEWS, name) ? name : firstView();
    $$('[data-nav]').forEach((a) => (a.dataset.nav === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    $('.side').classList.remove('open');
    const mine = (ticket += 1);
    const main = document.createElement('main');
    main.id = 'main';
    try {
      if (!mayOpen(view)) throw new Error('You don’t have access to this page. Ask the owner of the shop.');
      await VIEWS[view](main, ...rest);
    } catch (error) {
      main.innerHTML = `<p class="error">${esc(error.message)}</p>${mayOpen(view) ? `<a class="btn" href="#/${view}" onclick="location.reload()">Try again</a>` : `<a class="btn" href="#/${firstView()}">Go back</a>`}`;
    }
    // A slower page must not replace one opened after it.
    if (mine !== ticket || !$('#main')) return;
    $('#main').replaceWith(main);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  const go = (hash) => { dirty = false; if (location.hash === hash) route(); else location.hash = hash; };

  const head = (title, actions = '', back = '', note = '') => `<div class="head"><div>${back}<h1>${title}</h1>${note ? `<p class="soft">${note}</p>` : ''}</div><div class="actions">${actions}</div></div>`;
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

  /* ---------- Charts ---------- */
  // Every mark carries data-tip (the number) and data-label. The arrow keys move between the marks of one chart.
  const mark = (value, label) => `data-tip="${esc(value)}" data-label="${esc(label)}" role="img" aria-label="${esc(`${label}: ${value}`)}" tabindex="-1"`;
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  tip.append(document.createElement('b'), document.createElement('span'));
  document.body.append(tip);
  function showTip(target) {
    const on = target?.closest?.('[data-tip]');
    tip.hidden = !on;
    if (!on) return;
    tip.firstChild.textContent = on.dataset.tip;
    tip.lastChild.textContent = on.dataset.label;
    const box = on.getBoundingClientRect();
    const half = tip.offsetWidth / 2 + 8;
    tip.style.left = `${Math.min(innerWidth - half, Math.max(half, box.left + box.width / 2))}px`;
    tip.style.top = `${Math.max(8, box.top - tip.offsetHeight - 8)}px`;
  }
  document.addEventListener('pointerover', (event) => showTip(event.target));
  document.addEventListener('focusin', (event) => showTip(event.target));
  document.addEventListener('focusout', () => { tip.hidden = true; });
  // Moving to a mark with the keyboard may scroll the page; its tip goes along.
  document.addEventListener('scroll', () => showTip(document.activeElement), { passive: true, capture: true });
  document.addEventListener('keydown', (event) => {
    const marks = event.target.matches?.('[data-tip]') && $$('[data-tip]', event.target.closest('[data-marks]'));
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (event.key === 'Escape') tip.hidden = true;
    if (!marks || !step) return;
    event.preventDefault();
    const next = marks[marks.indexOf(event.target) + step];
    if (!next) return;
    event.target.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  });
  const table = (heads, rows) => `<details class="chart-table"><summary>Show as a table</summary><div><table><thead><tr>${heads.map((h, i) => `<th class="${i ? 'right' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell, i) => `<td class="${i ? 'right num' : ''}">${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  const nothing = (text) => `<div class="chart-empty"><p>${text}</p></div>`;

  /** Sales as columns: one for each day, week or month. */
  function salesChart(bars, range) {
    const top = Math.max(...bars.map((b) => b.sales));
    if (!top) return nothing('No sales in this time. They are drawn here once orders arrive.');
    const unit = 10 ** Math.floor(Math.log10(top));
    const max = [1, 2, 2.5, 5, 10].map((n) => n * unit).find((n) => n >= top);
    const short = (n) => (n >= 100000 ? `${+(n / 100000).toFixed(2)} lakh` : n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n));
    const name = (b) => (range === '365' ? day(b.from, { month: 'long', year: 'numeric' }) : b.from === b.to ? day(b.from, { weekday: 'short', day: 'numeric', month: 'short' }) : `${day(b.from)} to ${day(b.to)}`);
    const under = { 7: (b) => day(b.from, { weekday: 'short' }), 30: (b, i) => ((bars.length - 1 - i) % 7 === 0 ? day(b.from) : ''), 90: (b, i) => (i % 3 === 0 ? day(b.from) : ''), 365: (b) => day(b.from, { month: 'short' }) }[range];
    return `<div class="chart"><div class="chart-grid" aria-hidden="true">${[1, 0.5, 0].map((f) => `<span style="bottom:${f * 100}%"><i>${short(max * f)}</i></span>`).join('')}</div>
      <div class="chart-bars" data-marks role="group" aria-label="Sales">${bars.map((b) => `<div ${mark(taka(b.sales), `${name(b)}, ${plural(b.orders, 'order')}`)}><i style="height:${(b.sales / max) * 100}%"></i></div>`).join('')}</div>
      <div class="chart-days${{ 30: ' dates', 365: ' months' }[range] || ''}" aria-hidden="true">${bars.map((b, i) => `<span>${under(b, i)}</span>`).join('')}</div></div>${table([{ 90: 'Week', 365: 'Month' }[range] || 'Day', 'Orders', 'Sales'], bars.filter((b) => b.orders).reverse().map((b) => [name(b), b.orders, taka(b.sales)]))}`;
  }
  /** One line for each name, longest first. */
  function lineBars(rows) {
    const most = Math.max(...rows.map((r) => r.sales), 1);
    const all = rows.reduce((sum, r) => sum + r.sales, 0) || 1;
    return `<ul class="line-bars" data-marks>${rows.map((r) => `<li><div ${mark(taka(r.sales), `${r.name}, ${plural(r.qty, 'piece')}, ${Math.round((r.sales / all) * 100)}% of sales`)}><span>${esc(r.name)}</span><span class="track"><i style="width:${(r.sales / most) * 100}%"></i></span><b class="num">${taka(Math.round(r.sales))}</b></div></li>`).join('')}</ul>${table(['Category', 'Pieces', 'Sales'], rows.map((r) => [r.name, r.qty, taka(r.sales)]))}`;
  }
  /** Mahogany against Segun, as one bar. */
  function woodBar(woods) {
    const rows = ['mahogany', 'teak'].map((key) => ({ key, sales: 0, qty: 0, ...woods.find((w) => w.wood === key) }));
    const all = rows[0].sales + rows[1].sales;
    if (!all) return nothing('This fills in once orders arrive.');
    const share = (r) => Math.round((r.sales / all) * 100);
    return `<div class="split" data-marks>${rows.filter((r) => r.sales).map((r) => `<div class="${r.key}" style="flex-grow:${r.sales}" ${mark(taka(r.sales), `${wood(r.key)}, ${share(r)}% of sales`)}>${share(r) >= 15 ? `${share(r)}%` : ''}</div>`).join('')}</div>
      <ul class="legend">${rows.map((r) => `<li><i class="${r.key}"></i><span>${wood(r.key)}<small>${plural(r.qty, 'piece')}</small></span><b class="num">${taka(Math.round(r.sales))}</b></li>`).join('')}</ul>`;
  }

  /* ---------- Dashboard ---------- */
  const RANGES = { 7: ['7 days', 'Sales per day', '7 days before'], 30: ['30 days', 'Sales per day', '30 days before'], 90: ['3 months', 'Sales per week', '3 months before'], 365: ['12 months', 'Sales per month', 'same time a year earlier'] };
  let range = '30';
  /** How a number moved since the period before. More is better for all of them. */
  function change(now, before) {
    const against = RANGES[range][2];
    if (!before) return `<small>${now ? `Nothing in the ${against}` : '&nbsp;'}</small>`;
    const percent = Math.round(((now - before) / before) * 100);
    if (!percent) return `<small>Same as the ${against}</small>`;
    return `<small><b class="${percent > 0 ? 'up' : 'down'}">${percent > 0 ? '▲' : '▼'} ${Math.abs(percent)}%</b> ${percent > 0 ? 'more' : 'less'} than the ${against}</small>`;
  }
  function salesPart(s) {
    const { period: p, before: b } = s;
    const kpi = (label, value, moved) => `<div><span>${label}</span><strong>${value}</strong>${moved}</div>`;
    const average = (x) => (x.orders ? x.sales / x.orders : 0);
    const pipeline = Object.entries(STATUS).map(([key, label]) => {
      const inside = `<i class="dot ${key}"></i>${label}<b class="num">${s.statuses[key] || 0}</b>`;
      return `<li>${can('orders.view') ? `<a href="#/orders/status/${key}">${inside}</a>` : `<span>${inside}</span>`}</li>`;
    }).join('');
    const most = Math.max(1, ...s.best.map((x) => x.qty));
    return `<section class="panel kpis" aria-label="In short">${kpi('Sales', taka(Math.round(p.sales)), change(p.sales, b.sales))}${kpi('Orders', p.orders, change(p.orders, b.orders))}${kpi('Average order', taka(Math.round(average(p))), change(average(p), average(b)))}${kpi('Money received', taka(Math.round(p.received)), change(p.received, b.received))}</section>
      <div class="two"><div><section class="panel"><h2>${RANGES[range][1]}</h2>${salesChart(s.bars, range)}</section>
          <section class="panel"><h2>Sales by category</h2>${s.categories.length ? lineBars(s.categories) : nothing('This fills in once orders arrive.')}</section></div>
        <div><section class="panel"><h2>Mahogany and Segun</h2>${woodBar(s.woods)}</section>
          <section class="panel"><h2>Where these orders are</h2><ul class="pipeline">${pipeline}</ul></section>
          <section class="panel"><h2>Most ordered</h2>${s.best.length ? `<ul class="best">${s.best.map((x) => `<li><img src="${esc(small(x.image))}" alt=""><span>${esc(x.name)}<i style="width:${(x.qty / most) * 100}%"></i></span><b class="num">${x.qty}</b></li>`).join('')}</ul>` : nothing('This fills in once orders arrive.')}</section></div></div>
      <p class="soft"><small>Cancelled orders are left out of sales. Category and wood amounts are before discounts and extra charges.</small></p>`;
  }

  VIEWS.dashboard = async (main) => {
    const load = () => api('GET', `/admin/stats?range=${range}`);
    const s = await load();
    const hour = new Date().getHours();
    const stat = (href, icon, value, label, hot) => {
      const inside = `${ICON[icon]}<strong>${value}</strong><span>${label}</span>`;
      return href ? `<a href="${href}" class="${hot ? 'hot' : ''}">${inside}</a>` : `<div>${inside}</div>`;
    };
    const orders = can('orders.view');
    main.innerHTML = `${head(`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${esc(me.name.split(/\s+/)[0])}`, `${can('products.create') ? '<a class="btn" href="#/products/new">Add product</a>' : ''}${can('orders.create') ? '<a class="btn main" href="#/orders/new">New custom order</a>' : ''}`, `<p class="date">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>`)}
      ${s.todo.phone ? '<div class="notice"><span>Your phone number is not on the site yet, so customers can’t call you.</span><a href="#/settings">Add it</a></div>' : ''}
      ${s.todo.whatsapp ? '<div class="notice"><span>Add your WhatsApp number to turn on the “Customise on WhatsApp” button.</span><a href="#/settings">Add it</a></div>' : ''}
      ${s.todo.wallet ? '<div class="notice"><span>Add a bKash or Nagad number so customers can pay the advance when they order.</span><a href="#/settings">Add it</a></div>' : ''}
      ${s.todo.mail ? '<div class="notice"><span>Invoices are not emailed yet. Add MAIL_USER and MAIL_PASSWORD in Vercel to turn it on.</span></div>' : ''}
      <div class="stats">
        ${stat(orders && '#/orders/status/new', 'orders', s.now.newOrders, s.now.newOrders === 1 ? 'New order to open' : 'New orders to open', s.now.newOrders > 0)}
        ${stat(orders && '#/orders', 'check', s.now.open, 'Orders in progress')}
        ${stat(orders && '#/orders', 'money', taka(Math.round(s.now.due)), 'Still to collect from customers')}
        ${s.messages === null ? '' : stat('#/messages', 'messages', s.messages, 'Open messages')}
      </div>
      ${s.latest ? `<section class="panel flush"><div class="panel-head"><h2>Latest orders</h2><a href="#/orders">All orders</a></div>${orderTable(s.latest.slice(0, 4))}</section>` : ''}
      <div class="range"><h2>How the shop is doing</h2><div class="tabs" role="group" aria-label="Time">${Object.entries(RANGES).map(([key, [label]]) => `<button type="button" data-range="${key}" aria-pressed="${key === range}">${label}</button>`).join('')}</div></div>
      <div data-sales>${salesPart(s)}</div>`;
    const ready = () => $$('[data-marks]', main).forEach((chart) => { const marks = $$('[data-tip]', chart); if (marks.length) marks.at(-1).tabIndex = 0; });
    ready();
    linkRows(main);
    main.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-range]');
      if (!button || button.dataset.range === range) return;
      range = button.dataset.range;
      $$('[data-range]', main).forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      const area = $('[data-sales]', main);
      area.classList.add('waiting');
      const asked = range;
      try {
        const next = await load();
        if (asked !== range) return;
        area.innerHTML = salesPart(next);
        ready();
      } catch (error) {
        toast(error.message);
      }
      if (asked === range) area.classList.remove('waiting');
    });
  };

  /* ---------- Orders ---------- */
  const orderTable = (orders) => (orders.length ? `<div class="table-wrap"><table class="cards orders"><thead><tr><th>Order</th><th></th><th>Customer</th><th>Status</th><th class="right">Total</th></tr></thead><tbody>${orders.map((o) => `
    <tr data-href="#/orders/${o.id}" class="${o.seen ? '' : 'unread'}"><td class="media">${thumbs(o.photos)}</td><td><a href="#/orders/${o.id}" class="num">${esc(o.number)}</a><br><small>${when(o.createdAt)}${o.custom ? ', custom' : ''}</small></td>
    <td>${esc(o.name)}<br><small class="num">${esc(o.phone)}</small></td><td>${status(o.status)}</td><td class="right num"><b>${taka(o.total)}</b><br><small>${paidText(o)}</small></td></tr>`).join('')}</tbody></table></div>`
    : `<div class="empty">${ICON.orders}<p>No orders here yet.</p></div>`);

  VIEWS.orders = async (main, id, only = '') => {
    if (id === 'new' && can('orders.create')) return newOrder(main);
    if (id && id !== 'status') return orderPage(main, id);
    let page = 1;
    let shown = STATUS[only] ? only : '';
    main.innerHTML = `${head('Orders', can('orders.create') ? '<a class="btn main" href="#/orders/new">New custom order</a>' : '')}<div class="filters"><input class="input" type="search" placeholder="Order number, name or mobile" aria-label="Search orders"></div><div class="tabs" role="group" aria-label="Status" data-statuses></div><div data-list></div>`;
    const load = async () => {
      const query = new URLSearchParams({ q: $('[type="search"]', main).value, status: shown, page });
      const { orders, total, pages, statuses } = await api('GET', `/admin/orders?${query}`);
      const all = Object.values(statuses).reduce((a, b) => a + b, 0);
      $('[data-statuses]', main).innerHTML = [['', 'All'], ...Object.entries(STATUS)].map(([key, label]) => `<button type="button" data-status="${key}" aria-pressed="${key === shown}">${label}<b class="num">${key ? statuses[key] || 0 : all}</b></button>`).join('');
      $('[data-list]', main).innerHTML = `<div class="panel flush">${orderTable(orders)}</div><div class="actions" style="margin-top:14px"><small>${total} ${total === 1 ? 'order' : 'orders'}</small>${pages > 1 ? `<button class="btn small" data-page="-1" ${page <= 1 ? 'disabled' : ''}>Newer</button><small>Page ${page} of ${pages}</small><button class="btn small" data-page="1" ${page >= pages ? 'disabled' : ''}>Older</button>` : ''}</div>`;
    };
    let wait;
    const reload = () => { page = 1; load().catch((e) => toast(e.message)); };
    $('[type="search"]', main).addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(reload, 300); });
    main.addEventListener('click', (event) => {
      const tab = event.target.closest('[data-status]');
      if (tab) {
        shown = tab.dataset.status;
        history.replaceState(null, '', shown ? `#/orders/status/${shown}` : '#/orders');
        current = location.hash;
        page = 1;
        run(tab, load);
      }
      const step = event.target.closest('[data-page]');
      if (step) { page += Number(step.dataset.page); run(step, load); }
    });
    linkRows(main);
    await load();
  };

  async function orderPage(main, id) {
    const { order: o, canMail } = await api('GET', `/admin/orders/${id}`);
    const pdf = `/api/orders/${encodeURIComponent(o.number)}/invoice`;
    if (!o.seen) setTimeout(refreshCounts);
    main.innerHTML = `${head(`Order <span class="num">${esc(o.number)}</span>`, `<a class="btn" href="${pdf}?view" target="_blank" rel="noopener" data-saved>Open invoice</a>${o.email && canMail && can('orders.edit') ? '<button type="button" class="btn" data-email data-saved>Email invoice</button>' : ''}${can('orders.delete') ? '<button type="button" class="btn danger" data-delete>Delete</button>' : ''}`, back('#/orders', 'Orders'), `${o.custom ? 'Custom order, made' : 'Ordered'} ${when(o.createdAt)}${o.invoicedAt ? `. Invoice emailed ${when(o.invoicedAt)}` : ''}`)}
      <form><fieldset class="steps"><legend>Status</legend>${Object.entries(STATUS).map(([key, label]) => `<label class="${key}"><input type="radio" name="status" value="${key}" ${key === o.status ? 'checked' : ''}><span>${label}</span></label>`).join('')}</fieldset>
      <div class="two"><div>
        <section class="panel"><h2>Items</h2><div style="overflow-x:auto"><table class="line-items"><thead><tr><th></th><th>Product</th><th class="right">Price</th><th class="right">Qty</th><th class="right">Total</th></tr></thead><tbody>${o.items.map((i) => `
          <tr data-item="${i.id}"><td><img src="${esc(small(i.image))}" alt=""></td><td>${esc(i.name)}<br><small>${wood(i.wood)} · ${esc(i.sku)}${i.detail ? `<br>${esc(i.detail)}` : ''}</small></td>
          <td class="right"><input class="input price num" data-price type="number" min="0" step="any" value="${i.price}" aria-label="Price"></td><td class="right"><input class="input num" data-qty type="number" min="0" max="999" value="${i.qty}" aria-label="Quantity"></td><td class="right num" data-line></td></tr>`).join('')}</tbody></table></div><small>Set a quantity to 0 to take an item out.</small></section>
        <section class="panel"><h2>Customer</h2><div class="grid">${field('name', 'Name', o.name, { attrs: 'required' })}${field('phone', 'Mobile', o.phone, { type: 'tel', attrs: 'required' })}${field('email', 'Email', o.email, { type: 'email' })}
          ${pick('zone', 'Area', [['dhaka', 'Inside Dhaka'], ['outside', 'Outside Dhaka']], o.zone)}${field('address', 'Delivery address', o.address, { area: true, cls: 'wide', attrs: 'required' })}</div>
          <p style="margin:12px 0 0"><a class="btn small" href="tel:${esc(o.phone)}">Call</a> <a class="btn small" href="https://wa.me/88${esc(o.phone)}?text=${encodeURIComponent(orderMessage(o))}" target="_blank" rel="noopener">WhatsApp</a> <small>${o.userId ? 'Has an account' : 'Ordered without an account'}</small></p>
          ${o.note ? `<h3 style="margin-top:18px">Note from customer</h3><p style="white-space:pre-wrap;margin:0">${esc(o.note)}</p>` : ''}</section>
        <section class="panel"><h2>Carrying and set-up</h2>${check('carry', 'Carry to the floor', o.carry)}${check('setup', 'Set it up', o.setup)}<div class="grid" style="margin-top:8px">${field('floor', 'Which floor, and is there a lift?', o.floor)}${price('serviceFee', 'Extra charge (৳)', o.serviceFee, 'Agree this with the customer. Leave empty until then.')}</div></section></div>
      <div><section class="panel"><h2>Payment</h2><dl class="sums"><div><dt>Items</dt><dd class="num" data-subtotal></dd></div>
          <div><dt><label for="o-del">Delivery</label></dt><dd><input class="input num" id="o-del" name="delivery" type="number" min="0" step="any" value="${o.delivery ?? ''}" placeholder="Not set"></dd></div>
          <div><dt><label for="o-dis">Discount</label></dt><dd><input class="input num" id="o-dis" name="discount" type="number" min="0" step="any" value="${o.discount || ''}" placeholder="0"></dd></div>
          <div class="total"><dt>Total</dt><dd class="num" data-total></dd></div>
          <div><dt><label for="o-adv">Advance</label></dt><dd><input class="input num" id="o-adv" name="advance" type="number" min="0" step="any" value="${o.advance || ''}" placeholder="0"></dd></div>
          <div><dt>Pay on delivery</dt><dd class="num" data-due></dd></div></dl>
          <p style="margin:12px 0 4px">Advance: ${esc(PAYMENT[o.payment] || o.payment)}${o.paymentRef ? `<br><small>Transaction ID</small> <b class="num">${esc(o.paymentRef)}</b>` : ''}</p>${check('advancePaid', 'Advance received', o.advancePaid, 'Tick this once the money is in your account. Then start work.')}${check('paid', 'Full payment received', o.paid)}</section>
        <section class="panel">${field('adminNote', 'Private note', o.adminNote, { area: true, hint: 'Only your team sees this.' })}</section></div></div>${savebar('Save order')}</form>`;
    const items = () => $$('[data-item]', main).map((row) => ({ id: Number(row.dataset.item), price: $('[data-price]', row).value, qty: Number($('[data-qty]', row).value), row }));
    const sum = () => {
      let subtotal = 0;
      for (const i of items()) {
        subtotal += i.price * i.qty;
        $('[data-line]', i.row).textContent = taka(i.price * i.qty);
      }
      $('[data-subtotal]', main).textContent = taka(subtotal);
      const total = subtotal + Number($('#o-del', main).value) + Number($('[name="serviceFee"]', main).value) - Number($('#o-dis', main).value);
      $('[data-total]', main).textContent = taka(total);
      $('[data-due]', main).textContent = $('[name="paid"]', main).checked ? taka(0) : taka(total - Number($('#o-adv', main).value));
    };
    const form = saves(main, async (f) => {
      await api('PUT', `/admin/orders/${id}`, { ...values(f), items: items().map(({ row, ...i }) => i) });
      toast('Order saved');
      refreshCounts();
      go(`#/orders/${id}`);
    });
    form.addEventListener('input', sum);
    sum();
    if (!can('orders.edit')) lock(form);
    else if (!can('orders.money')) $$('[data-price], [data-qty], .sums input, [name="serviceFee"], [name="advancePaid"], [name="paid"]', form).forEach((el) => { el.disabled = true; });
    main.addEventListener('click', (event) => {
      if (dirty && event.target.closest('[data-saved]')) { event.preventDefault(); event.stopImmediatePropagation(); toast('Save the order first, so the invoice is right'); }
    }, true);
    $('[data-email]', main)?.addEventListener('click', (event) => run(event.currentTarget, async () => { await api('POST', `/admin/orders/${id}/email`, {}); toast(`Invoice sent to ${o.email}`); }));
    if (can('orders.delete')) $('[data-delete]', main).onclick = (event) => {
      if (confirm(`Delete order ${o.number} for good? To keep a record, set its status to Cancelled instead.`)) run(event.currentTarget, async () => { await api('DELETE', `/admin/orders/${id}`); toast('Order deleted'); refreshCounts(); go('#/orders'); });
    };
  }

  /** A WhatsApp message to the customer about this order. */
  const orderMessage = (o) => `Hello ${o.name}, this is SAKAN.\nOrder ${o.number}\n${o.items.map((i) => `${i.name} × ${i.qty}`).join('\n')}\n\nTotal: ${taka(o.total)}\n${o.paid ? 'Paid in full' : o.advance ? `${o.advancePaid ? 'Advance received' : 'Advance to pay'}: ${taka(o.advance)}\nPay on delivery: ${taka(o.total - o.advance)}` : `Pay on delivery: ${taka(o.total)}`}\n\nSee your order and download the invoice:\n${location.origin}/account?order=${o.number}#track`;

  /* ---------- An order agreed on WhatsApp or by phone ---------- */
  async function newOrder(main) {
    const [{ products }, { settings }] = await Promise.all([api('GET', '/admin/products'), api('GET', '/admin/settings')]);
    const item = () => `<div class="new-item" data-new-item><div class="grid">
      ${pick('productId', 'Start from', [['', 'Something new'], ...products.map((p) => [p.id, `${p.name} (${p.sku})`])], '')}${field('name', 'Item name', '', { attrs: 'required maxlength="140"' })}
      ${field('detail', 'Size, colour and other details', '', { area: true, cls: 'wide', attrs: 'maxlength="300"' })}</div>
      <div class="new-item-row">${pick('wood', 'Wood', [['mahogany', 'Mahogany'], ['teak', 'Segun']], 'mahogany')}${field('price', 'Price for one (৳)', '', { type: 'number', attrs: 'required min="0" step="any" inputmode="decimal"' })}${field('qty', 'Quantity', 1, { type: 'number', attrs: 'required min="1" max="999"' })}<button type="button" class="btn small danger" data-drop>Remove</button></div></div>`;
    main.innerHTML = `${head('New custom order', '', back('#/orders', 'Orders'), 'For an order you agreed with the customer on WhatsApp or by phone.')}
      <form><div class="two"><div>
        <section class="panel"><h2>Items</h2><div data-items>${item()}</div><button type="button" class="btn small" data-more>Add another item</button></section>
        <section class="panel"><h2>Customer</h2><div class="grid">${field('customer', 'Name', '', { attrs: 'required maxlength="120"' })}${field('phone', 'Mobile', '', { type: 'tel', attrs: 'required' })}${field('email', 'Email', '', { type: 'email' })}
          ${pick('zone', 'Area', [['dhaka', 'Inside Dhaka'], ['outside', 'Outside Dhaka']], 'dhaka')}${field('address', 'Delivery address', '', { area: true, cls: 'wide', attrs: 'required maxlength="500"' })}</div></section></div>
      <div><section class="panel"><h2>Payment</h2>${field('advance', 'Advance (%)', settings.advance.custom, { type: 'number', attrs: 'required min="0" max="100"' })}
          <dl class="sums" style="margin-top:14px"><div><dt>Total</dt><dd class="num" data-total></dd></div><div class="total"><dt>Advance</dt><dd class="num" data-advance></dd></div></dl>${can('orders.money') ? check('advancePaid', 'Advance received', false) : ''}</section>
        <section class="panel"><h2>Carrying and set-up</h2>${check('carry', 'Carry to the floor', false)}${check('setup', 'Set it up', false)}${field('floor', 'Which floor, and is there a lift?')}<div style="height:12px"></div>${price('serviceFee', 'Extra charge (৳)', '', 'Leave empty if it is not agreed yet.')}</section></div></div>${savebar('Create order')}</form>`;
    const rows = () => $$('[data-new-item]', main).map((row) => Object.fromEntries($$('[name]', row).map((input) => [input.name, input.value])));
    const sum = () => {
      const items = rows().reduce((total, i) => total + i.price * i.qty, 0);
      $('[data-total]', main).textContent = taka(items + (settings.delivery[$('[name="zone"]', main).value] || 0) + Number($('[name="serviceFee"]', main).value));
      $('[data-advance]', main).textContent = taka(Math.round((items * $('[name="advance"]', main).value) / 100));
    };
    const form = saves(main, async (f) => {
      const v = values(f);
      const { order } = await api('POST', '/admin/orders', { ...v, name: v.customer, items: rows().map((i) => ({ ...i, qty: Number(i.qty) })) });
      toast('Order created');
      go(`#/orders/${order.id}`);
    });
    form.addEventListener('change', (event) => {
      const row = event.target.closest('[data-new-item]');
      if (!row || !['productId', 'wood'].includes(event.target.name)) return;
      const product = products.find((p) => p.id === Number($('[name="productId"]', row).value));
      if (!product) return;
      if (event.target.name === 'productId') $('[name="name"]', row).value = product.name;
      $('[name="price"]', row).value = product[$('[name="wood"]', row).value];
      sum();
    });
    form.addEventListener('input', sum);
    main.addEventListener('click', (event) => {
      if (event.target.closest('[data-more]')) $('[data-items]', main).insertAdjacentHTML('beforeend', item());
      const drop = event.target.closest('[data-drop]');
      if (drop && $$('[data-new-item]', main).length > 1) drop.closest('[data-new-item]').remove();
      sum();
    });
    sum();
  }

  /* ---------- Products ---------- */
  const moveButtons = (label) => `<div class="move"><button type="button" data-move="-1" aria-label="Move ${label} earlier">←</button><button type="button" data-move="1" aria-label="Move ${label} later">→</button></div>`;
  /** Arrow buttons that reorder a list and save the new order. */
  function reorder(main, list, path, render) {
    main.addEventListener('click', (event) => {
      const button = event.target.closest('[data-move]');
      if (!button) return;
      const key = button.closest('[data-id]').dataset.id;
      const from = list.findIndex((x) => String(x.id) === key);
      const to = from + Number(button.dataset.move);
      if (to < 0 || to >= list.length) return;
      [list[from], list[to]] = [list[to], list[from]];
      render();
      $(`[data-id="${CSS.escape(key)}"] [data-move="${button.dataset.move}"]`, main)?.focus();
      api('PUT', path, { ids: list.map((x) => x.id) }).catch((error) => { toast(error.message); route(); });
    });
  }

  VIEWS.products = async (main, id) => {
    const [{ products }, { categories }] = await Promise.all([api('GET', '/admin/products'), api('GET', '/admin/categories')]);
    if (id) return productPage(main, id, products, categories);
    main.innerHTML = `${head('Products', can('products.create') ? '<a class="btn main" href="#/products/new">Add product</a>' : '')}
      <div class="filters"><input class="input" type="search" placeholder="Name or model code" aria-label="Search products">${choices('category', [['', 'All categories'], ...categories.map((c) => [c.id, c.label])], '', 'aria-label="Category"')}</div><div data-list></div>`;
    const render = () => {
      const q = $('[type="search"]', main).value.trim().toLowerCase();
      const category = $('select', main).value;
      const rows = products.filter((p) => (!category || p.category === category) && (!q || `${p.name} ${p.sku}`.toLowerCase().includes(q)));
      const all = !q && !category;
      $('[data-list]', main).innerHTML = rows.length ? `<ul class="tiles">${rows.map((p) => `
        <li data-id="${p.id}" class="${p.active ? '' : 'off'}"><div class="tile-photo"><img src="${esc(small(p.image))}" alt="" loading="lazy"><div>${p.active ? '' : '<span class="status">Hidden</span>'}${p.inStock ? '' : '<span class="status cancelled">Out of stock</span>'}${p.featured ? '<span class="status home">Home page</span>' : ''}</div></div>
        <div class="tile-text"><a href="#/products/${p.id}">${esc(p.name)}</a><small>${esc(p.sku)} · ${esc(categories.find((c) => c.id === p.category)?.label)}</small>
        <dl><div><dt>Mahogany</dt><dd class="num">${taka(p.mahogany)}</dd></div><div><dt>Segun</dt><dd class="num">${taka(p.teak)}</dd></div></dl></div>${all && can('products.edit') ? moveButtons(esc(p.name)) : ''}</li>`).join('')}</ul><p style="margin-top:16px"><small>${rows.length} of ${products.length} products</small></p>` : `<div class="panel empty">${ICON.products}<p>No products match.</p></div>`;
    };
    $('[type="search"]', main).addEventListener('input', render);
    $('select', main).addEventListener('change', render);
    reorder(main, products, '/admin/products/order', render);
    render();
  };

  function productPage(main, id, products, categories) {
    const fresh = id === 'new';
    const p = fresh ? { gallery: [], active: true, inStock: true, category: categories[0]?.id } : products.find((x) => x.id === Number(id));
    if (!p) throw new Error('This product no longer exists.');
    let gallery = [...p.gallery];
    main.innerHTML = `${head(fresh ? 'Add product' : esc(p.name), fresh ? '' : `${p.active ? `<a class="btn" href="/product/${esc(p.slug)}" target="_blank" rel="noopener">View on site ↗</a>` : ''}${can('products.delete') ? '<button type="button" class="btn danger" data-delete>Delete</button>' : ''}`, back('#/products', 'Products'))}
      <form><div class="two"><div>
        <section class="panel"><div class="grid">${field('name', 'Name', p.name, { cls: 'wide', attrs: 'required maxlength="140"' })}${price('mahogany', 'Mahogany price (৳)', p.mahogany)}${price('teak', 'Segun price (৳)', p.teak)}${field('advance', 'Advance (%)', p.advance, { type: 'number', attrs: 'min="0" max="100"', hint: 'Leave empty to use the shop’s usual advance.' })}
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
    if (!can(fresh ? 'products.create' : 'products.edit')) lock($('form', main));
    else if (!fresh && !can('products.money')) $$('[name="mahogany"], [name="teak"], [name="advance"]', main).forEach((el) => { el.disabled = true; });
    if (!fresh && can('products.delete')) $('[data-delete]', main).onclick = (event) => {
      if (confirm(`Delete “${p.name}” for good? To take it off the site for now, turn off “Show on the site”.`)) run(event.currentTarget, async () => { await api('DELETE', `/admin/products/${p.id}`); toast('Product deleted'); go('#/products'); });
    };
  }

  /* ---------- Categories ---------- */
  VIEWS.categories = async (main, id) => {
    const { categories } = await api('GET', '/admin/categories');
    if (!id) {
      main.innerHTML = `${head('Categories', can('categories.create') ? '<a class="btn main" href="#/categories/new">Add category</a>' : '')}<div data-list></div>`;
      const render = () => {
        $('[data-list]', main).innerHTML = `<ul class="tiles wide">${categories.map((c) => `
          <li data-id="${esc(c.id)}"><div class="tile-photo"><img src="${esc(small(c.image))}" alt=""></div><div class="tile-text"><a href="#/categories/${esc(c.id)}">${esc(c.label)}</a><small>${c.count} ${c.count === 1 ? 'product' : 'products'}</small></div>${can('categories.edit') ? moveButtons(esc(c.label)) : ''}</li>`).join('')}</ul>`;
      };
      reorder(main, categories, '/admin/categories/order', render);
      render();
      return;
    }
    const fresh = id === 'new';
    const c = fresh ? { highlights: [], count: 0 } : categories.find((x) => x.id === id);
    if (!c) throw new Error('This category no longer exists.');
    main.innerHTML = `${head(fresh ? 'Add category' : esc(c.label), fresh || !can('categories.delete') ? '' : '<button type="button" class="btn danger" data-delete>Delete</button>', back('#/categories', 'Categories'))}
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
    if (!can(fresh ? 'categories.create' : 'categories.edit')) lock($('form', main));
    if (!fresh && can('categories.delete')) $('[data-delete]', main).onclick = (event) => {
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
    main.innerHTML = `${head('Text and photos', PAGE_URL[shown.page] ? `<a class="btn" href="${PAGE_URL[shown.page]}" target="_blank" rel="noopener">View page ↗</a>` : '')}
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
    if (!can('pages.edit')) lock($('form', main));
  };

  /* ---------- Shop the Room ---------- */
  VIEWS.rooms = async (main) => {
    const [{ settings }, { products }] = await Promise.all([api('GET', '/admin/settings'), api('GET', '/admin/products')]);
    const { rooms, suites } = settings;
    const options = products.map((p) => [p.id, `${p.name}${p.active ? '' : ' (hidden)'}`]);
    main.innerHTML = `${head('Shop the Room', '<a class="btn" href="/room-view" target="_blank" rel="noopener">View page ↗</a>')}${can('rooms.edit') ? '<p class="soft">Drag a numbered pin to place it on the furniture in the photo.</p>' : ''}<form><div data-rooms></div><button type="button" class="btn" data-add-room>Add room</button><h2 style="margin-top:32px">Full sets</h2><div data-suites></div><button type="button" class="btn" data-add-suite>Add set</button>${savebar()}</form>`;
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
      if (!pin || !can('rooms.edit')) return;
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
    if (!can('rooms.edit')) lock($('form', main));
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
    if (!can('google.edit')) lock($('form', main));
  };

  /* ---------- Settings ---------- */
  VIEWS.settings = async (main) => {
    const { settings: s } = await api('GET', '/admin/settings');
    const points = [0, 1, 2].map((i) => s.productPage.points[i] || { title: '', text: '' });
    main.innerHTML = `${head('Settings')}<form>
      <section class="panel"><h2>Contact on the site</h2><div class="grid">${field('phone', 'Phone', s.contact.phone, { type: 'tel', hint: 'Leave empty to hide.' })}${field('whatsapp', 'WhatsApp', s.contact.whatsapp, { type: 'tel' })}${field('email', 'Email', s.contact.email, { type: 'email' })}</div><p style="margin:12px 0 0"><small>The address and opening hours are under <a href="#/pages/contact">Pages, Contact</a>.</small></p></section>
      <section class="panel"><h2>Delivery charge to the building</h2><div class="grid">${price('dhaka', 'Inside Dhaka (৳)', s.delivery.dhaka)}${price('outside', 'Outside Dhaka (৳)', s.delivery.outside)}</div><p style="margin:12px 0 0"><small>Leave empty to show “We confirm by phone”. Put 0 for free delivery.</small></p></section>
      <section class="panel"><h2>Advance payment</h2><div class="grid" style="margin-bottom:14px">${field('standard', 'Usual advance (%)', s.advance.standard, { type: 'number', attrs: 'required min="0" max="100"', hint: 'A product can have its own, on its page under Products.' })}${field('custom', 'Custom orders (%)', s.advance.custom, { type: 'number', attrs: 'required min="0" max="100"' })}</div>${check('cod', 'Customers may order first and pay the advance after you call', s.payment.cod, 'Turn this off to accept only orders that come with a bKash or Nagad payment.')}<div class="grid" style="margin-top:8px">${field('bkash', 'bKash number', s.payment.bkash, { type: 'tel', hint: 'Customers send money here and type the Transaction ID. Leave empty to turn off.' })}${field('nagad', 'Nagad number', s.payment.nagad, { type: 'tel', hint: 'Leave empty to turn off.' })}</div></section>
      <section class="panel"><h2>How-to-order video</h2>${check('filmOn', 'Show the video', !s.tutorial.hide, 'At the bottom of the home page and of Contact.')}<div style="margin-top:8px">${field('video', 'Another video (YouTube link)', s.tutorial.video, { type: 'url', hint: 'Leave empty to show the SAKAN video in English and Bangla that is already on the site.' })}</div></section>
      <section class="panel"><h2>Offer</h2>${check('offerOn', 'Show the offer on every product', s.offer.enabled, 'The crossed-out price is worked out from your selling price. Only use it if you really sold at that higher price.')}<div class="grid" style="margin-top:8px">${field('percent', 'Offer (%)', s.offer.percent, { type: 'number', attrs: 'min="1" max="90" required' })}</div></section>
      <section class="panel"><h2>Text on every product page</h2><div class="grid">${field('imageNote', 'Note under the photo', s.productPage.imageNote, { cls: 'wide' })}${points.map((p, i) => field(`pt${i}`, `Point ${i + 1}`, p.title) + field(`px${i}`, `Point ${i + 1} text`, p.text)).join('')}${field('joinery', 'Wood and joinery', s.productPage.joinery, { area: true, cls: 'wide' })}${field('delivery', 'Delivery and care', s.productPage.delivery, { area: true, cls: 'wide' })}</div></section>${savebar()}</form>`;
    saves(main, async (form) => {
      const v = values(form);
      await api('PUT', '/admin/settings', { settings: {
        contact: { phone: v.phone, whatsapp: v.whatsapp, email: v.email }, delivery: { dhaka: v.dhaka, outside: v.outside }, payment: { cod: v.cod, bkash: v.bkash, nagad: v.nagad }, advance: { standard: v.standard, custom: v.custom }, tutorial: { video: v.video, hide: !v.filmOn },
        offer: { enabled: v.offerOn, percent: Number(v.percent) }, productPage: { imageNote: v.imageNote, joinery: v.joinery, delivery: v.delivery, points: [0, 1, 2].map((i) => ({ title: v[`pt${i}`], text: v[`px${i}`] })).filter((p) => p.title) }
      } });
      toast('Settings saved. The site shows them within a minute.');
      setDirty(false);
    });
    if (!can('settings.edit')) lock($('form', main));
  };

  /* ---------- Customers ---------- */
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
    main.innerHTML = `${head('Customers')}<div class="filters"><input class="input" type="search" placeholder="Name, mobile or email" aria-label="Search customers"></div><div data-list></div>`;
    let people = [];
    const load = async () => {
      people = (await api('GET', `/admin/customers?${new URLSearchParams({ q: $('[type="search"]', main).value })}`)).customers;
      $('[data-list]', main).innerHTML = people.length ? `<div class="table-wrap"><table class="cards"><thead><tr><th>Name</th><th>Address</th><th class="right">Orders</th><th></th></tr></thead><tbody>${people.map((u) => `<tr data-id="${u.id}"><td><b>${esc(u.name)}</b><br><small class="num">${[u.phone, u.email].filter(Boolean).map(esc).join(' · ')}</small></td><td><small>${esc(u.address)}</small></td>
        <td class="right num">${u.orders}<br><small>${taka(u.spent)}</small></td><td class="right">${can('customers.edit') ? '<button class="btn small" data-reset>New password</button> ' : ''}${can('customers.delete') ? '<button class="btn small danger" data-delete>Delete</button>' : ''}</td></tr>`).join('')}</tbody></table></div>` : `<div class="panel empty">${ICON.customers}<p>No accounts match. Guests who order without an account are under Orders.</p></div>`;
    };
    let wait;
    $('[type="search"]', main).addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => load().catch((e) => toast(e.message)), 300); });
    main.addEventListener('click', (event) => {
      const user = people.find((u) => u.id === Number(event.target.closest('tr')?.dataset.id));
      if (event.target.closest('[data-reset]')) ask(`New password for ${esc(user.name)}`, field('password', 'Password (at least 8 characters)', '', { attrs: 'required minlength="8" autocomplete="off"', hint: 'Tell the customer yourself. They are signed out everywhere.' }), 'Set password', async (v) => { await api('PUT', `/admin/customers/${user.id}/password`, v); toast('Password changed'); });
      if (event.target.closest('[data-delete]') && confirm(`Delete the account of ${user.name}? Their orders stay.`)) run(event.target, async () => { await api('DELETE', `/admin/customers/${user.id}`); await load(); toast('Account deleted'); });
    });
    await load();
  };

  /* ---------- Messages ---------- */
  VIEWS.messages = async (main) => {
    const { inquiries } = await api('GET', '/admin/inquiries');
    main.innerHTML = `${head('Messages')}<p class="soft">From the form on the contact page.</p>${inquiries.map((m) => `<section class="panel" data-id="${m.id}"><div class="head" style="margin-bottom:10px"><div><b>${esc(m.name)}</b> · <a class="num" href="tel:${esc(m.phone)}">${esc(m.phone)}</a><br><small>${when(m.createdAt)}${[m.wood, m.category].filter(Boolean).map((x) => ` · ${esc(x)}`).join('')}</small></div>
      <div class="actions">${can('messages.edit') ? `<button class="btn small" data-done="${!m.done}">${m.done ? 'Reopen' : 'Mark as done'}</button>` : ''}${can('messages.delete') ? '<button class="btn small danger" data-delete>Delete</button>' : ''}</div></div><p style="margin:0;white-space:pre-wrap;${m.done ? 'color:var(--soft)' : ''}">${esc(m.message) || '<span class="soft">No message</span>'}</p></section>`).join('') || `<div class="panel empty">${ICON.messages}<p>No messages yet.</p></div>`}`;
    main.addEventListener('click', (event) => {
      const id = event.target.closest('[data-id]')?.dataset.id;
      const done = event.target.closest('[data-done]');
      const after = async () => { refreshCounts(); await route(); };
      if (done) run(done, async () => { await api('PUT', `/admin/inquiries/${id}`, { done: done.dataset.done === 'true' }); await after(); });
      if (event.target.closest('[data-delete]') && confirm('Delete this message?')) run(event.target, async () => { await api('DELETE', `/admin/inquiries/${id}`); await after(); });
    });
  };

  /* ---------- Team ---------- */
  /** A password that is easy to read out: no letters or numbers that look alike. */
  function newPassword() {
    const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
    const pick = () => { for (;;) { const [n] = crypto.getRandomValues(new Uint8Array(1)); if (n < letters.length * 8) return letters[n % letters.length]; } };
    return [4, 4, 4].map((n) => Array.from({ length: n }, pick).join('')).join('-');
  }
  const passwordField = () => `<div class="with-button">${field('password', 'Password (at least 8 characters)', newPassword(), { attrs: 'required minlength="8" maxlength="200" autocomplete="off" spellcheck="false"' })}<button type="button" class="btn" data-new-password>Make another</button></div>`;
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-new-password]');
    if (button) $('input', button.parentElement).value = newPassword();
  });
  /** Shown once, because the password can't be read again later. */
  function signInDetails(person, password) {
    const text = `SAKAN admin panel\n${location.origin}/admin\n${person.email ? `Email: ${person.email}` : `Mobile: ${person.phone}`}\nPassword: ${password}`;
    const dialog = document.createElement('dialog');
    dialog.innerHTML = `<form method="dialog"><h2 style="margin:0">Give this to ${esc(person.name)}</h2><pre class="details">${esc(text)}</pre><p class="soft" style="margin:0">The password is shown only now. If it is lost, set a new one here.</p><div class="actions"><button type="button" class="btn main" data-copy>Copy</button><button class="btn">Done</button></div></form>`;
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove());
    $('[data-copy]', dialog).onclick = async (event) => {
      const button = event.currentTarget;
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied';
      } catch {
        getSelection().selectAllChildren($('.details', dialog));
        button.textContent = 'Selected, now copy it';
      }
    };
    dialog.showModal();
  }
  const lastSeen = (p) => (p.id === me.id ? 'Signed in now' : p.signedInAt ? `Last signed in ${when(p.signedInAt)}` : 'Has not signed in yet');
  const teamBadge = (p) => (!p.active ? '<span class="status cancelled">Paused</span>' : p.role === 'admin' ? '<span class="status delivered">Full access</span>' : '');

  VIEWS.team = async (main, id) => {
    const { team, modules } = await api('GET', '/admin/team');
    if (id) return personPage(main, id, team, modules);
    const opens = (p) => modules.filter((m) => p.permissions[m.key]).map((m) => `<li>${m.label}</li>`).join('');
    main.innerHTML = `${head('Team', '<a class="btn main" href="#/team/new">Add person</a>', '', 'Everyone who can sign in here, and what each of them can open.')}
      <ul class="team">${team.map((p) => `<li class="${p.active ? '' : 'off'}"><div class="team-top"><b class="face">${initials(p.name)}</b><div><a href="#/team/${p.id}">${esc(p.name)}</a>${p.id === me.id ? ' <small>(you)</small>' : ''}<small>${esc(p.title) || (p.role === 'admin' ? 'Owner' : 'No job written')}</small></div>${teamBadge(p)}</div>
        <p class="team-login num">${[p.email, p.phone].filter(Boolean).map(esc).join('<br>')}</p>${p.role === 'admin' ? '<p class="soft">Can do everything, and manages the team.</p>' : `<ul class="opens" aria-label="Can open">${opens(p)}</ul>`}<small>${lastSeen(p)}</small></li>`).join('')}</ul>
      <section class="panel" style="margin-top:28px"><div class="activity-head"><h2>What everyone changed</h2>${choices('who', [['', 'Everyone'], ...team.map((p) => [p.id, p.name])], '', 'aria-label="Person"')}</div><ul class="activity"></ul><button type="button" class="btn small" data-older hidden>Show older</button></section>`;
    const listed = $('.activity', main);
    const older = $('[data-older]', main);
    let last = '';
    const load = async () => {
      const { activity } = await api('GET', `/admin/activity?${new URLSearchParams({ user: $('[name="who"]', main).value, before: last })}`);
      if (!last) listed.innerHTML = activity.length ? '' : '<li class="soft">Nothing yet. Changes made in this panel are listed here for a year.</li>';
      listed.insertAdjacentHTML('beforeend', activity.map((a) => `<li><b class="face">${initials(a.name)}</b><span><b>${esc(a.name)}</b> ${esc(a.action[0].toLowerCase() + a.action.slice(1))}${a.target ? `: ${esc(a.target)}` : ''}</span><small>${when(a.at)}</small></li>`).join(''));
      last = activity.at(-1)?.id || '';
      older.hidden = activity.length < 40;
    };
    $('[name="who"]', main).addEventListener('change', () => { last = ''; load().catch((e) => toast(e.message)); });
    older.onclick = () => run(older, load);
    await load();
  };

  const PRESETS = {
    'Order desk': { orders: ['view', 'create', 'edit', 'money'], messages: ['view', 'edit'], customers: ['view'] },
    'Workshop and delivery': { orders: ['view', 'edit'] },
    Catalogue: { products: ['view', 'create', 'edit', 'money'], categories: ['view', 'create', 'edit'], rooms: ['view', 'edit'] },
    Website: { pages: ['view', 'edit'], rooms: ['view', 'edit'], google: ['view', 'edit'] }
  };
  function personPage(main, id, team, modules) {
    const fresh = id === 'new';
    const p = fresh ? { permissions: {}, role: 'staff', active: true } : team.find((x) => x.id === Number(id));
    if (!p) throw new Error('This person is no longer on the team.');
    const self = p.id === me.id;
    main.innerHTML = `${head(`${fresh ? 'Add person' : esc(p.name)} ${fresh ? '' : teamBadge(p)}`, fresh || self ? '' : `<button type="button" class="btn" data-password>New password</button><button type="button" class="btn" data-active>${p.active ? 'Pause access' : 'Turn access on'}</button><button type="button" class="btn danger" data-delete>Remove</button>`, back('#/team', 'Team'), fresh ? '' : lastSeen(p))}
      <form><section class="panel"><h2>Person</h2><div class="grid">${field('name', 'Name', p.name, { attrs: 'required maxlength="120" autocomplete="off"' })}${field('title', 'Job', p.title, { attrs: 'maxlength="80" autocomplete="off"', hint: 'Such as Order desk. Leave empty if you like.' })}</div></section>
        <section class="panel"><h2>Sign in</h2><div class="grid">${field('email', 'Email', p.email, { type: 'email', attrs: 'autocomplete="off"' })}${field('phone', 'Mobile', p.phone, { type: 'tel', attrs: 'autocomplete="off"' })}</div><p style="margin:8px 0 0"><small>One of them is enough. This person signs in with either, at ${esc(location.host)}/admin.</small></p>${fresh ? `<div style="margin-top:16px">${passwordField()}</div>` : ''}</section>
        ${self ? '<p class="soft">You have full access. Another person with full access can change that.</p>' : `<section class="panel"><h2>What this person can do</h2>
          <div class="grid choice"><label><input type="radio" name="full" value="" ${p.role === 'admin' ? '' : 'checked'}><span><b>Only what I choose</b><small>Tick the parts below.</small></span></label><label><input type="radio" name="full" value="1" ${p.role === 'admin' ? 'checked' : ''}><span><b>Everything</b><small>Also the team and its passwords, like you.</small></span></label></div>
          <div data-access ${p.role === 'admin' ? 'hidden' : ''}><div class="actions presets"><small>Start from:</small>${Object.keys(PRESETS).map((name) => `<button type="button" class="btn small" data-preset="${name}">${name}</button>`).join('')}<button type="button" class="btn small" data-preset="look">Look at everything</button><button type="button" class="btn small" data-preset="">Clear</button></div>
          ${modules.map((m) => `<div class="access" data-module="${m.key}" role="group" aria-label="${m.label}"><label class="check"><input type="checkbox" data-action="view"><span><b>${m.label}</b><small>${m.note}</small></span></label><div>${Object.entries(m.actions).filter(([key]) => key !== 'view').map(([key, label]) => `<label class="chip${key === 'delete' ? ' risky' : ''}"><input type="checkbox" data-action="${key}"><span>${label}</span></label>`).join('') || '<small>Only to look at.</small>'}</div></div>`).join('')}</div></section>`}${savebar(fresh ? 'Add person' : 'Save')}</form>`;
    const boxes = (row) => $$('[data-action]', row);
    const put = (permissions) => $$('[data-module]', main).forEach((row) => boxes(row).forEach((box) => { box.checked = Boolean(permissions[row.dataset.module]?.includes(box.dataset.action)); }));
    const read = () => Object.fromEntries($$('[data-module]', main).map((row) => [row.dataset.module, boxes(row).filter((box) => box.checked).map((box) => box.dataset.action)]).filter(([, actions]) => actions.length));
    put(p.permissions);
    main.addEventListener('change', (event) => {
      if (event.target.name === 'full') $('[data-access]', main).hidden = event.target.value === '1';
      const row = event.target.closest('[data-module]');
      if (!row) return;
      // Nobody can change a page they can't see.
      const [view, ...more] = boxes(row);
      if (event.target === view && !view.checked) more.forEach((box) => { box.checked = false; });
      else if (event.target.checked) view.checked = true;
    });
    main.addEventListener('click', (event) => {
      const preset = event.target.closest('[data-preset]')?.dataset.preset;
      if (preset === undefined) return;
      put(preset === 'look' ? Object.fromEntries(modules.map((m) => [m.key, ['view']])) : PRESETS[preset] || {});
      setDirty(true);
    });
    saves(main, async (form) => {
      const v = values(form);
      const body = { name: v.name, title: v.title, email: v.email, phone: v.phone, full: v.full === '1', permissions: self ? {} : read() };
      if (fresh) {
        await api('POST', '/admin/team', { ...body, password: v.password });
        go('#/team');
        signInDetails(body, v.password);
      } else {
        await api('PUT', `/admin/team/${p.id}`, body);
        toast('Saved. It counts from their next click.');
        go('#/team');
        if (self) refreshCounts();
      }
    });
    if (fresh || self) return;
    $('[data-password]', main).onclick = () => ask(`New password for ${esc(p.name)}`, `<p class="soft" style="margin:0">They are signed out everywhere and use this one from now on.</p>${passwordField()}`, 'Set password', async (v) => { await api('PUT', `/admin/team/${p.id}/password`, v); signInDetails(p, v.password); });
    $('[data-active]', main).onclick = (event) => {
      if (p.active && !confirm(`Pause ${p.name}? They are signed out now and can’t sign in until you turn access on again.`)) return;
      run(event.currentTarget, async () => { await api('PUT', `/admin/team/${p.id}/active`, { active: !p.active }); toast(p.active ? 'Access paused' : 'Access is on again'); go(`#/team/${p.id}`); });
    };
    $('[data-delete]', main).onclick = (event) => {
      if (confirm(`Remove ${p.name} from the team for good? What they changed stays in the list.`)) run(event.currentTarget, async () => { await api('DELETE', `/admin/team/${p.id}`); toast('Removed'); go('#/team'); });
    };
  }

  /* ---------- The person who is signed in ---------- */
  VIEWS.me = async (main) => {
    const open = NAV.flatMap(([, links]) => links).filter(([key]) => mayOpen(key));
    main.innerHTML = `${head('My account', '', '', [me.name, me.title].filter(Boolean).map(esc).join(', '))}
      <section class="panel"><h2>You sign in with</h2><p class="num" style="margin:0">${[me.email, me.phone].filter(Boolean).map(esc).join('<br>')}</p></section>
      <section class="panel"><h2>What you can open</h2>${me.role === 'admin' ? '<p style="margin:0">Everything.</p>' : open.length ? `<ul class="opens">${open.map(([key, label]) => `<li><a href="#/${key}">${label}</a></li>`).join('')}</ul>` : '<p style="margin:0">Nothing yet. Ask the owner of the shop.</p>'}</section>
      <section class="panel"><h2>Change your password</h2><form class="grid">${field('current', 'Current password', '', { type: 'password', attrs: 'required autocomplete="current-password"' })}${field('next', 'New password (at least 8 characters)', '', { type: 'password', attrs: 'required minlength="8" autocomplete="new-password"' })}<div class="wide"><button class="btn main">Change password</button></div></form></section>`;
    $('form', main).addEventListener('submit', (event) => {
      event.preventDefault();
      run($('button', event.target), async () => { await api('POST', '/me/password', values(event.target)); event.target.reset(); toast('Password changed'); });
    });
  };

  start();
})();
