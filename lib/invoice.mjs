/** Draws an order as a PDF invoice. */
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(`./invoice/${name}`, import.meta.url));
const INK = '#1f1612';
const SOFT = '#6b5d52';
const LINE = '#ddd3c7';
const ACCENT = '#7c3a13';
const LEFT = 48;
const RIGHT = 547;
const BOTTOM = 742;

export const taka = (n) => `৳ ${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const day = (value) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dhaka' });
const WOODS = { mahogany: 'Mahogany', teak: 'Segun' };
const PAYMENTS = { cod: 'By phone', bkash: 'bKash', nagad: 'Nagad' };
export const extrasOf = (o) => [o.carry && `Carrying to your floor${o.floor ? ` (${o.floor})` : ''}`, o.setup && 'set-up'].filter(Boolean).join(' and ');

/** The rows under the items: label, amount, and how strongly to show it. */
export function totalsOf(o) {
  const extras = extrasOf(o);
  return [
    ['Items', taka(o.subtotal)],
    ['Delivery to the building', o.delivery === null ? 'To confirm' : o.delivery ? taka(o.delivery) : 'Free'],
    ...(extras || o.serviceFee ? [[extras || 'Carrying and set-up', o.serviceFee === null ? 'To confirm' : taka(o.serviceFee)]] : []),
    ...(o.discount ? [['Discount', `−${taka(o.discount)}`]] : []),
    ['Total', taka(o.total), 'strong'],
    ...(o.paid ? [['Paid in full', taka(o.total), 'accent']]
      : o.advance ? [[o.advancePaid ? 'Advance received' : o.paymentRef ? 'Advance sent, being checked' : 'Advance to pay now', taka(o.advance), 'accent'], ['Pay on delivery', taka(o.total - o.advance)]]
        : [['Pay on delivery', taka(o.total)]])
  ];
}

export async function invoicePdf(o, contact = {}) {
  const { default: PDFDocument } = await import('pdfkit');
  const doc = new PDFDocument({ size: 'A4', margin: 0, font: file('HindSiliguri-Regular.ttf'), info: { Title: `Invoice ${o.number}`, Author: 'SAKAN Industries Limited' } });
  const chunks = [];
  const done = new Promise((resolve, reject) => { doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  doc.registerFont('text', file('HindSiliguri-Regular.ttf')).registerFont('bold', file('HindSiliguri-SemiBold.ttf'));
  const write = (text, x, y, { size = 10, font = 'text', color = INK, ...options } = {}) => { doc.font(font).fontSize(size).fillColor(color).text(String(text), x, y, options); return doc.y; };
  const rule = (y, color = LINE, width = 0.7) => doc.moveTo(LEFT, y).lineTo(RIGHT, y).lineWidth(width).strokeColor(color).stroke();

  doc.image(file('logo.png'), LEFT, 40, { width: 78 });
  write('Invoice', 300, 40, { size: 24, font: 'bold', width: RIGHT - 300, align: 'right' });
  write(o.number, 300, 74, { size: 12, font: 'bold', color: ACCENT, width: RIGHT - 300, align: 'right' });
  write(day(o.createdAt), 300, 92, { color: SOFT, width: RIGHT - 300, align: 'right' });
  rule(122, ACCENT, 1.4);

  write('Bill and deliver to', LEFT, 138, { size: 9, color: SOFT });
  let left = write(o.name, LEFT, doc.y, { size: 12, font: 'bold', width: 270 });
  left = write([o.phone, o.email, o.address].filter(Boolean).join('\n'), LEFT, left, { width: 270 });
  write('From', 350, 138, { size: 9, color: SOFT });
  let right = write('SAKAN Industries Limited', 350, doc.y, { size: 12, font: 'bold', width: RIGHT - 350 });
  right = write([contact.phone, contact.email, 'Dhaka, Bangladesh', 'www.sakanwood.com'].filter(Boolean).join('\n'), 350, right, { width: RIGHT - 350 });

  const COLUMNS = [['Item', LEFT, 262, 'left'], ['Price', 318, 80, 'right'], ['Qty', 402, 40, 'right'], ['Amount', 446, RIGHT - 446, 'right']];
  const header = (y) => {
    for (const [label, x, width, align] of COLUMNS) write(label, x, y, { size: 9, color: SOFT, width, align });
    rule(y + 18);
    return y + 26;
  };
  let y = header(Math.max(left, right) + 22);
  for (const i of o.items) {
    const detail = [WOODS[i.wood], i.sku, i.detail].filter(Boolean).join(' · ');
    const height = doc.font('bold').fontSize(10).heightOfString(i.name, { width: 262 }) + doc.font('text').fontSize(9).heightOfString(detail, { width: 262 });
    if (y + height > BOTTOM) { doc.addPage(); y = header(48); }
    const under = write(i.name, LEFT, y, { font: 'bold', width: 262 });
    write(detail, LEFT, under, { size: 9, color: SOFT, width: 262 });
    write(taka(i.price), 318, y, { width: 80, align: 'right' });
    write(i.qty, 402, y, { width: 40, align: 'right' });
    write(taka(i.price * i.qty), 446, y, { width: RIGHT - 446, align: 'right' });
    y += height + 8;
    rule(y - 2);
    y += 6;
  }

  const rows = totalsOf(o);
  if (y + rows.length * 34 + 96 > BOTTOM) { doc.addPage(); y = 48; }
  y += 6;
  for (const [label, amount, look] of rows) {
    const style = { font: look ? 'bold' : 'text', size: look ? 12 : 10, color: look === 'accent' ? ACCENT : INK };
    const height = doc.font(style.font).fontSize(style.size).heightOfString(label, { width: 170 });
    write(label, 270, y, { ...style, width: 170 });
    write(amount, 440, y, { ...style, width: RIGHT - 440, align: 'right' });
    y += height + 5;
  }
  if (o.advance && o.paymentRef) y = write(`${PAYMENTS[o.payment] || o.payment} transaction ID: ${o.paymentRef}`, 270, y, { size: 9, color: SOFT, width: RIGHT - 270, align: 'right' }) + 4;

  y += 18;
  rule(y);
  write([
    ...(o.advance && !o.paid ? [`${o.custom ? 'This is a custom order. ' : ''}We start work once the advance is received. The rest is paid on delivery.`] : []),
    'Delivery is to the entrance of your building. Carrying furniture upstairs and setting it up cost extra, and we agree the price with you first.'
  ].join('\n'), LEFT, y + 10, { size: 9, color: SOFT, width: RIGHT - LEFT });
  write('Thank you for choosing SAKAN.', LEFT, doc.y + 8, { font: 'bold', color: ACCENT });
  doc.end();
  return done;
}
