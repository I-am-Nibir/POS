// রসিদ: প্রিন্ট আর setting পাতার নমুনা দুটোই এই একই HTML থেকে আসে
import JsBarcode from 'jsbarcode';
import { __, tv, when, lang } from './i18n.js';

export const receiptDefaults = {
  paper: '80', printMode: 'manual', name: 'Dokan POS', address: '', phone: '', email: '', website: '', logo: '', logoSize: 'large', nameSize: 'small', bin: '', showBin: false,
  thankYou: 'Thank you for your purchase!', footer: '', showLogo: true, showName: true, showAddress: true, showPhone: true, showEmail: true, showWebsite: false,
  showCustomer: true, showCashier: true, showProductId: false, showTax: true, showDiscount: true, showPayment: true, showBarcode: false, showThankYou: true, showFooter: true,
  showExchangePolicy: true, exchangeDays: 5, exchangePolicyText: '1. Exchange is allowed within {days} days of purchase.\n2. Products must be unused and in their original condition.\n3. Damaged, used or altered products are not eligible for exchange.\n4. Original purchase receipt or invoice is required.\n5. Partial and full exchanges are allowed, subject to the above conditions.',
  exchangeNoRefundText: 'NO RETURN – NO REFUND.', exchangeClosingText: '',
};
const LOGO = { small: ['40%', 14], medium: ['65%', 24], large: ['100%', 38] }; // [প্রস্থ, সর্বোচ্চ উচ্চতা mm]
// Receipt defaults ship in English. When the shop never customised a text
// (stored value still equals the English default), show the Bangla text in
// Bangla mode at print time; customised text is always shown as stored.
const BN_RECEIPT_DEFAULTS = {
  thankYou: 'কেনাকাটার জন্য ধন্যবাদ!',
  exchangePolicyText: '1. কেনার {days} দিনের মধ্যে এক্সচেঞ্জ করা যাবে।\n2. পণ্য অব্যবহৃত ও আসল অবস্থায় থাকতে হবে।\n3. নষ্ট, ব্যবহৃত বা বদলানো পণ্য এক্সচেঞ্জ করা যাবে না।\n4. আসল রসিদ বা ইনভয়েস লাগবে।\n5. উপরের শর্ত মেনে আংশিক ও সম্পূর্ণ এক্সচেঞ্জ করা যাবে।',
  exchangeNoRefundText: 'ফেরত নেই – টাকা ফেরত নেই।'
};
const receiptText = (s, k) => (lang === 'bn' && (s[k] === undefined || s[k] === receiptDefaults[k]) ? BN_RECEIPT_DEFAULTS[k] : (s[k] ?? receiptDefaults[k]));
const NAME = { small: 13, medium: 16, large: 20 };

export const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const text = x => String(x ?? '').trim();
const lines_ = x => esc(text(x)).replace(/\n/g, '<br>');
const num = n => Number(n || 0).toFixed(2);
const row = (k, v, cls = '') => `<div class="line ${cls}"><span>${esc(k)}</span><span>${esc(v)}</span></div>`;
const stamp = v => when(v || new Date().toISOString());

export function receiptCss(s) {
  const paper = s.paper === '58' ? 58 : 80, side = paper === 58 ? 5 : 4;
  const [w, h] = LOGO[s.logoSize] || LOGO.large;
  // Same robust stack as the app: bundled Inter/Hind Siliguri/Noto Sans
  // Bengali when online (see the <link> in receiptHtml), system Bengali
  // fonts (SolaimanLipi/Nirmala UI) when offline.
  const fontStack = `Inter,"Hind Siliguri","Noto Sans Bengali","SolaimanLipi",system-ui,-apple-system,"Segoe UI","Nirmala UI",sans-serif`;
  return `@page{size:${paper}mm 297mm;margin:0}*{box-sizing:border-box;margin:0;padding:0}html{background:#fff}
body{font:12px/1.4 ${fontStack};width:${paper}mm;margin:0 auto;padding:3mm ${side}mm 5mm;color:#000;background:#fff;overflow-wrap:anywhere}
.c{text-align:center}.logo{display:block;width:${w};max-height:${h}mm;object-fit:contain;margin:0 auto 4px}
.name{font-size:${NAME[s.nameSize] || NAME.small}px;font-weight:700;line-height:1.25}.contact{font-size:11px}
hr{border:0;border-top:1px dashed #000;margin:6px 0}.line{display:flex;justify-content:space-between;gap:8px}.line span:last-child{text-align:right}
.head{font-weight:700;border-bottom:1px solid #000;padding-bottom:2px;margin-bottom:2px}.item{padding:3px 0}.item b{display:block;font-weight:600}.item small{display:block;font-size:10px}
.total{font-size:16px;font-weight:700;border-top:1px solid #000;border-bottom:1px solid #000;padding:3px 0;margin:4px 0}
.barcode{margin-top:8px;text-align:center}.barcode svg{display:block;width:100%;height:30px;margin:0 auto}.barcode small{font-size:10px;letter-spacing:1px}
.policy{font-size:10px;line-height:1.35}.policy h4{font-size:11px;text-align:center;margin-bottom:3px}.policy .c{margin-top:4px}
.thanks{margin-top:8px;font-weight:700}.footer{margin-top:4px;font-size:11px}`;
}

export function receiptHeader(s) {
  const contact = [s.showBin && text(s.bin) && `BIN: ${esc(s.bin)}`, s.showAddress && text(s.address) && lines_(s.address), s.showPhone && text(s.phone) && `${esc(__('ফোন'))}: ${esc(s.phone)}`,
    s.showEmail && text(s.email) && esc(s.email), s.showWebsite && text(s.website) && esc(s.website)].filter(Boolean);
  return `<header class="c">${s.showLogo && s.logo ? `<img class="logo" alt="" src="${esc(s.logo)}">` : ''}${s.showName && text(s.name) ? `<div class="name">${esc(s.name)}</div>` : ''}${contact.length ? `<div class="contact">${contact.join('<br>')}</div>` : ''}</header>`;
}

export function receiptHtml(r, lines, total, vat, disc, settings = {}) {
  const s = { ...receiptDefaults, ...settings };
  const rounding = Number(r.rounding || 0);
  // কোনো লাইন লুকালে সাব-টোটালে মিশে যায়, যাতে রসিদের যোগফল মেলে
  const subtotal = Number(total) - rounding - Number(vat) + Number(disc) - (s.showDiscount ? 0 : Number(disc)) + (s.showTax ? 0 : Number(vat));
  let barcode = '';
  if (s.showBarcode && r.invoice) {
    try { const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); JsBarcode(node, String(r.invoice), { format: 'CODE128', displayValue: false, width: 1, height: 30, margin: 0 }); barcode = `<div class="barcode">${node.outerHTML}<small>${esc(r.invoice)}</small></div>`; } catch {}
  }
  const items = lines.map(l => `<div class="item"><b>${esc(l.p.name)}</b>${s.showProductId ? `<small>${esc(l.p.sku || l.p.id)}</small>` : ''}<div class="line"><span>${l.qty} × ${num(l.p.price)}</span><span>${num(l.p.price * l.qty)}</span></div></div>`).join('');
  // পেমেন্টের তথ্য: Sell.jsx পেমেন্টের পর method/paid সেটিংসে পাঠায়, আর
  // রিপ্রিন্ট/রিপোর্ট r-এ পাঠায়। দুই জায়গা থেকেই পড়া হয়, যাতে রসিদে
  // মাধ্যম সবসময় থাকে আর পরিশোধের ঘরে সর্বমোট নয়, ক্রেতার দেওয়া
  // নগদ টাকাটাই দেখায়। r.paid না থাকলে আগের মতো সর্বমোটে ফিরে যাওয়া হতো।
  const method = r.method || settings.method || '';
  let tendered = Number(r.paid ?? settings.paid ?? settings.tender ?? total);
  if (method === 'cash') tendered = Math.max(0, tendered - Number(r.gift || 0) - Number(r.creditUsed || r.creditUse || 0));
  const change = Number(r.change ?? settings.change ?? Math.max(0, tendered - total));
  const due = Number(r.due ?? settings.due ?? Math.max(0, total - tendered));
  const policyText = lines_(String(receiptText(s, 'exchangePolicyText') || '').replaceAll('{days}', String(s.exchangeDays ?? 5)));
  const noRefundText = receiptText(s, 'exchangeNoRefundText');
  const policy = s.showExchangePolicy && (policyText || text(noRefundText) || text(s.exchangeClosingText))
    ? `<hr><section class="policy"><h4>${esc(__('এক্সচেঞ্জ-এর নিয়ম'))}</h4>${policyText ? `<div>${policyText}</div>` : ''}${text(noRefundText) ? `<div class="c"><b>${lines_(noRefundText)}</b></div>` : ''}${text(s.exchangeClosingText) ? `<div class="c">${lines_(s.exchangeClosingText)}</div>` : ''}</section>` : '';
  const thanks = s.showThankYou && text(receiptText(s, 'thankYou')) ? `<div class="c thanks">${lines_(receiptText(s, 'thankYou'))}</div>` : '';
  const footer = s.showFooter && text(s.footer) ? `<div class="c footer">${lines_(s.footer)}</div>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.invoice)}</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Noto+Sans+Bengali:wght@400;600;700&display=swap" rel="stylesheet"><style>${receiptCss(s)}</style></head><body>${receiptHeader(s)}<hr>`
    + row(__('ইনভয়েস'), r.invoice) + row(__('তারিখ'), stamp(r.created_at))
    + (r.status && r.status !== 'completed' ? row(__('অবস্থা'), tv(r.status)) : '')
    + (s.showCustomer ? row(__('কাস্টমার'), r.customer || __('খুচরা ক্রেতা')) : '')
    + (s.showCashier && r.cashier ? row(__('ক্যাশিয়ার'), r.cashier) : '')
    + `<hr><div class="line head"><span>${esc(__('পণ্য'))}</span><span>${esc(__('টাকা'))}</span></div>${items}<hr>`
    + row(__('সাব-টোটাল'), num(subtotal))
    + (s.showDiscount && Number(disc) > 0 ? row(__('ডিসকাউন্ট'), '-' + num(disc)) : '')
    + (s.showTax && Number(vat) > 0 ? row(__('ভ্যাট'), num(vat)) : '')
    + (rounding ? row(__('রাউন্ডিং'), (rounding > 0 ? '+' : '-') + num(Math.abs(rounding))) : '')
    + row(__('সর্বমোট'), '৳' + num(total), 'total')
    + (s.showPayment && method ? row(__('মাধ্যম'), tv(method)) : '')
    + row(method === 'cash' ? __('ক্রেতার দেওয়া টাকা') : __('পরিশোধ'), '৳' + num(tendered))
    + (change > 0 ? row(__('ফেরত টাকা'), '৳' + num(change)) : '')
    + (due > 0 ? row(__('বাকি'), '৳' + num(due)) : '')
    + (Number(r.pointsRedeemed) > 0 ? row(__('ভাঙানো পয়েন্ট'), r.pointsRedeemed) : '')
    + (Number(r.pointsEarned) > 0 ? row(__('অর্জিত পয়েন্ট'), r.pointsEarned) : '')
    + (r.pointsBalance != null ? row(__('মোট পয়েন্ট'), r.pointsBalance) : '')
    + `${barcode}${policy}${thanks || footer ? `<hr>${thanks}${footer}` : ''}</body></html>`;
}

// লোগো ও font আসার পর কাগজের দৈর্ঘ্য রসিদের সমান করে প্রিন্ট
export function printDocument(w, html, paper) {
  w.document.open(); w.document.write(html); w.document.close();
  (async () => {
    try {
      await w.document.fonts?.ready;
      await Promise.all(Array.from(w.document.images).map(img => img.decode().catch(() => {})));
    } catch {}
    await new Promise(done => w.requestAnimationFrame(() => w.requestAnimationFrame(done)));
    const width = paper === '58' ? 58 : 80;
    // দৈর্ঘ্য প্রস্থের কম হলে browser পাতা আড়াআড়ি ধরে
    const height = Math.max(width + 1, Math.ceil(w.document.body.getBoundingClientRect().height * 25.4 / 96) + 2);
    const style = w.document.createElement('style'); style.textContent = `@page{size:${width}mm ${height}mm;margin:0}`; w.document.head.appendChild(style);
    w.focus(); w.print();
  })();
}

export function receipt(r, lines, total, vat, disc, settings = {}, targetWindow = null) {
  const w = targetWindow || window.open('', '_blank', 'width=380,height=700'); if (!w) return false;
  printDocument(w, receiptHtml(r, lines, total, vat, disc, settings), settings.paper);
  return true;
}

// Exchange receipt (GET /api/exchange/:id/receipt) — renders like a sale receipt:
// returned items as negative lines, replacements as positive lines, then top-up
// cash collected, credit (code + value) and due adjustment as footer lines.
export function exchangeReceiptHtml(data, settings = {}) {
  const s = { ...receiptDefaults, ...settings };
  const { exchange, sale, returnedItems, replacements, totals, topUp, credit, dueAdjusted } = data;
  const items = [
    ...(returnedItems || []).map(it => `<div class="item"><b>${esc(it.name)}</b><div class="line"><span>−${it.qty} × ${num(it.unitValue)}</span><span>−${num(it.qty * it.unitValue)}</span></div></div>`),
    ...(replacements || []).map(it => `<div class="item"><b>${esc(it.name)}</b><div class="line"><span>${it.qty} × ${num(it.unitPrice)}</span><span>${num(it.qty * it.unitPrice)}</span></div></div>`)
  ].join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(exchange.code)}</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Noto+Sans+Bengali:wght@400;600;700&display=swap" rel="stylesheet"><style>${receiptCss(s)}</style></head><body>${receiptHeader(s)}<hr>`
    + row(__('এক্সচেঞ্জ নম্বর'), exchange.code) + row(__('তারিখ'), stamp(exchange.createdAt))
    + row(__('ইনভয়েস'), sale.invoice) + row(__('কাস্টমার'), sale.customer || __('খুচরা ক্রেতা'))
    + (exchange.processedBy ? row(__('করেছেন'), exchange.processedBy) : '')
    + (exchange.reason ? row(__('কারণ'), exchange.reason) : '')
    + `<hr><div class="line head"><span>${esc(__('পণ্য'))}</span><span>${esc(__('টাকা'))}</span></div>${items}<hr>`
    + row(__('ফেরত মূল্য'), '−' + num(totals.returnedValue))
    + row(__('নতুন পণ্যের মূল্য'), num(totals.replacementValue))
    + (totals.rounding ? row(__('রাউন্ডিং'), (totals.rounding > 0 ? '+' : '-') + num(Math.abs(totals.rounding))) : '')
    + (topUp?.extraPaid > 0 ? row(__('নগদ নেওয়া হয়েছে'), num(topUp.extraPaid)) : '')
    + (credit && (credit.mode === 'store_credit' || credit.mode === 'voucher') && credit.value > 0 ? row(tv(credit.mode) + (credit.code ? ` (${credit.code})` : ''), num(credit.value)) : '')
    + (credit?.balance > 0 ? row(__('ক্রেডিট ব্যালান্স'), num(credit.balance)) : '')
    + (dueAdjusted ? row(__('বাকি থেকে কাটা হয়েছে'), '−' + num(dueAdjusted)) : '')
    + `<hr><div class="c thanks">${esc(__('ধন্যবাদ!'))}</div></body></html>`;
}
export function printExchangeReceipt(data, settings = {}, targetWindow = null) {
  const w = targetWindow || window.open('', '_blank', 'width=380,height=700'); if (!w) return false;
  printDocument(w, exchangeReceiptHtml(data, settings), settings.paper);
  return true;
}
