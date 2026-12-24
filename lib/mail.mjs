/** Emails invoices to customers, and tells the shop about new orders. Off until MAIL_USER and MAIL_PASSWORD are set. */
import { escapeHtml as esc } from './content.mjs';
import { invoicePdf, totalsOf } from './invoice.mjs';

const SITE = 'https://www.sakanwood.com';
let transport;
/** Tests hand in their own sender. */
export const useMailer = (next) => { transport = next; };
export const canMail = () => Boolean(transport || (process.env.MAIL_USER && process.env.MAIL_PASSWORD));

async function send(message) {
  if (!transport) {
    const { default: nodemailer } = await import('nodemailer');
    transport = nodemailer.createTransport({
      host: process.env.MAIL_HOST || 'smtp.gmail.com', port: 465, secure: true, connectionTimeout: 8000, socketTimeout: 15000,
      auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASSWORD }
    });
  }
  return transport.sendMail({ from: { name: 'SAKAN Industries Limited', address: process.env.MAIL_FROM || process.env.MAIL_USER || 'orders@localhost' }, ...message });
}

const rows = (o) => totalsOf(o).map(([label, amount, look]) => `<tr><td style="padding:5px 0;${look ? 'font-weight:bold' : ''}">${esc(label)}</td><td align="right" style="padding:5px 0;${look ? 'font-weight:bold' : ''}">${esc(amount)}</td></tr>`).join('');
const page = (o, heading, intro, link, action) => `<div style="background:#f7f3ed;padding:24px 12px;font-family:Arial,sans-serif;color:#1f1612;font-size:16px;line-height:1.5"><div style="max-width:560px;margin:auto;background:#fff;border-radius:10px;padding:28px">
<img src="${SITE}/assets/images/sakan-logo.png" alt="SAKAN" width="90" style="display:block;margin-bottom:20px"><h1 style="font-size:22px;margin:0 0 8px">${esc(heading)}</h1><p style="margin:0 0 18px">${esc(intro)}</p>
<p style="margin:0 0 6px;font-weight:bold">Order ${esc(o.number)}</p><table width="100%" style="border-collapse:collapse;font-size:15px">${o.items.map((i) => `<tr><td style="padding:5px 0;border-bottom:1px solid #eee">${esc(i.name)} × ${i.qty}</td><td align="right" style="padding:5px 0;border-bottom:1px solid #eee">৳ ${(i.price * i.qty).toLocaleString('en-IN')}</td></tr>`).join('')}${rows(o)}</table>
<p style="margin:22px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#7c3a13;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px">${esc(action)}</a></p></div></div>`;

export async function mailInvoice(o, contact) {
  const link = `${SITE}/account?order=${o.number}#track`;
  const intro = `Hello ${o.name}, your invoice is attached as a PDF. ${o.advance && !o.advancePaid && !o.paid ? 'We start work once the advance is received.' : ''}`.trim();
  await send({
    to: { name: o.name, address: o.email }, ...(contact.email && { replyTo: contact.email }), subject: `Your SAKAN invoice ${o.number}`,
    text: `${intro}\n\n${totalsOf(o).map(([label, amount]) => `${label}: ${amount}`).join('\n')}\n\nFollow your order: ${link}`,
    html: page(o, 'Thank you for your order', intro, link, 'Follow your order'),
    attachments: [{ filename: `SAKAN-${o.number}.pdf`, content: await invoicePdf(o, contact), contentType: 'application/pdf' }]
  });
}

export async function mailShop(o, contact) {
  const to = contact.email || process.env.MAIL_USER;
  if (!to) return;
  const intro = `${o.name}, ${o.phone}. ${o.address}`;
  await send({ to, subject: `New order ${o.number}`, text: `${intro}\n${SITE}/admin#/orders/${o.id}`, html: page(o, 'New order', intro, `${SITE}/admin#/orders/${o.id}`, 'Open in the admin panel') });
}
