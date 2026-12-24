/** Who may do what in the admin panel.
    A full admin ('admin') can do everything. Staff ('staff') can do only what a full admin ticked for them under Team. */

/** Every module, with what can be allowed in it. "view" always comes with the others. */
export const MODULES = [
  { key: 'dashboard', label: 'Dashboard', note: 'Sales, charts and what sells best', actions: { view: 'See' } },
  { key: 'orders', label: 'Orders', note: 'Orders, invoices and custom orders', actions: { view: 'See', create: 'Make custom orders', edit: 'Change status and details', money: 'Change prices and payments', delete: 'Delete' } },
  { key: 'messages', label: 'Messages', note: 'From the contact page', actions: { view: 'See', edit: 'Mark as done', delete: 'Delete' } },
  { key: 'customers', label: 'Customers', note: 'Customer accounts and their contact details', actions: { view: 'See', edit: 'Set new passwords', delete: 'Delete' } },
  { key: 'products', label: 'Products', note: 'Everything in the catalogue', actions: { view: 'See', create: 'Add, with a price', edit: 'Change text, photos and stock', money: 'Change prices', delete: 'Delete' } },
  { key: 'categories', label: 'Categories', note: 'How the catalogue is grouped', actions: { view: 'See', create: 'Add', edit: 'Change', delete: 'Delete' } },
  { key: 'pages', label: 'Text and photos', note: 'What every page of the site says', actions: { view: 'See', edit: 'Change' } },
  { key: 'rooms', label: 'Shop the Room', note: 'Room photos, pins and full sets', actions: { view: 'See', edit: 'Change' } },
  { key: 'google', label: 'Google titles', note: 'What people see in Google', actions: { view: 'See', edit: 'Change' } },
  { key: 'settings', label: 'Settings', note: 'Phone, delivery, advance, bKash and offer', actions: { view: 'See', edit: 'Change' } }
];

export const isTeam = (user) => user?.role === 'admin' || user?.role === 'staff';

/** `rule` is 'module.action', several of them (any one is enough), 'team' for everyone who may sign in here, or 'owner'.
    Anything else, such as a route without a rule, is only for full admins. */
export function can(user, rule) {
  if (user?.role === 'admin') return true;
  if (user?.role !== 'staff') return false;
  if (rule === 'team') return true;
  return [rule].flat().some((one) => {
    const [module, action] = String(one).split('.');
    const allowed = user.permissions?.[module];
    return Boolean(action) && Array.isArray(allowed) && allowed.includes(action);
  });
}

/** Keeps only modules and actions that exist. */
export function cleanPermissions(value) {
  const out = {};
  for (const { key, actions } of MODULES) {
    const given = Array.isArray(value?.[key]) ? value[key] : [];
    const allowed = Object.keys(actions).filter((action) => given.includes(action));
    if (allowed.length) out[key] = allowed.includes('view') ? allowed : ['view', ...allowed];
  }
  return out;
}

/** The module that owns each setting. */
export const settingModule = (key) => ({ rooms: 'rooms', suites: 'rooms', seo: 'google' })[key] || 'settings';
