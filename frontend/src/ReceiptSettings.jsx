// রসিদের setting; ডান পাশের নমুনাই আসল প্রিন্ট
import { useEffect, useMemo, useState } from 'react';
import { api } from './App.jsx';
import { __, lang } from './i18n.js';
import { receiptDefaults, receiptHtml } from './receipt.js';
import { prepareLogo } from './logo.js';

const toggles = [['showBin', 'BIN (মুসক নম্বর)'], ['showLogo', 'লোগো'], ['showName', 'দোকানের নাম'], ['showAddress', 'ঠিকানা'], ['showPhone', 'ফোন'], ['showEmail', 'ইমেইল'], ['showWebsite', 'ওয়েবসাইট'], ['showCustomer', 'কাস্টমারের তথ্য'], ['showCashier', 'ক্যাশিয়ারের নাম'], ['showProductId', 'পণ্যের SKU'], ['showTax', 'ভ্যাট'], ['showDiscount', 'ডিসকাউন্ট'], ['showPayment', 'পেমেন্ট পদ্ধতি'], ['showBarcode', 'ইনভয়েস বারকোড'], ['showThankYou', 'ধন্যবাদ বার্তা'], ['showFooter', 'নিচের বার্তা'], ['showExchangePolicy', 'এক্সচেঞ্জ-এর নিয়ম']];
const sizes = [['small', 'ছোট'], ['medium', 'মাঝারি'], ['large', 'বড়']];

export default function ReceiptSettings() {
  const [s, setS] = useState(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null), [height, setHeight] = useState(500);
  const fail = e => setMsg({ t: e.message, bad: true });
  useEffect(() => { api('/receipt-settings').then(x => setS({ ...receiptDefaults, ...x })).catch(fail); }, []);
  const html = useMemo(() => s && receiptHtml(
    { invoice: 'INV-DEMO-0001', cashier: 'admin', method: 'cash', paid: 800, change: 100 },
    [{ p: { name: __('নমুনা পণ্য ১'), sku: 'SKU-001', price: 500 }, qty: 1 }, { p: { name: __('নমুনা পণ্য ২'), sku: 'SKU-002', price: 125 }, qty: 2 }],
    700, 0, 50, { ...s, name: s.name || __('দোকানের নাম') }), [s, lang]);
  if (!s) return <p>{msg ? msg.t : __('লোড হচ্ছে...')}</p>;

  const change = (k, v) => { setS(x => ({ ...x, [k]: v })); setMsg(null); };
  const save = async () => {
    setBusy(true); setMsg(null);
    try { await api('/receipt-settings', { method: 'PUT', body: s }); setMsg({ t: __('সেভ হয়েছে') }); } catch (e) { fail(e); }
    setBusy(false);
  };
  const logo = async source => {
    try { change('logo', await prepareLogo(source)); } catch { setMsg({ t: __('এই ছবিটি পড়া যায়নি। PNG বা JPG দিন।'), bad: true }); }
  };
  const upload = e => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    if (file.size > 5_000_000) return setMsg({ t: __('লোগোর ফাইল ৫ MB-এর ছোট হতে হবে'), bad: true });
    const reader = new FileReader(); reader.onload = () => logo(reader.result); reader.readAsDataURL(file);
  };
  const input = (k, label) => <label>{__(label)}<input value={s[k] || ''} onChange={e => change(k, e.target.value)} /></label>;
  const check = (k, label) => <label key={k} className="check"><input type="checkbox" checked={!!s[k]} onChange={e => change(k, e.target.checked)} />{__(label)}</label>;
  const select = (k, label, options) => <label>{__(label)}<select value={s[k]} onChange={e => change(k, e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{__(t)}</option>)}</select></label>;

  return <div className="receipt-grid">
    <section className="stack">
      <div className="form-card"><h3>{__('লোগো ও দোকানের নাম')}</h3>
        <label>{__('লোগো')}<input type="file" accept="image/*" onChange={upload} /></label>
        <p className="mut">{__('চারপাশের সাদা বা ফাঁকা জায়গা নিজে থেকে কেটে ফেলা হয়, তাই লোগো বড় দেখায়।')}</p>
        {s.logo && <div className="inline"><img className="paper logo-thumb" src={s.logo} alt={__('লোগো')} /><button type="button" onClick={() => logo(s.logo)}>{__('ফাঁকা জায়গা কাটুন')}</button><button type="button" onClick={() => change('logo', '')}>{__('লোগো মুছুন')}</button></div>}
        {select('logoSize', 'লোগোর মাপ', sizes)}
        {input('name', 'দোকান / ব্র্যান্ড-এর নাম')}
        {select('nameSize', 'নামের মাপ', sizes)}
      </div>
      <div className="form-card"><h3>{__('দোকানের তথ্য')}</h3>{input('address', 'ঠিকানা')}{input('phone', 'ফোন')}{input('email', 'ইমেইল')}{input('website', 'ওয়েবসাইট')}{input('thankYou', 'ধন্যবাদ বার্তা')}{input('footer', 'নিচের বার্তা')}</div>
      <div className="form-card"><h3>{__('রসিদে কী কী দেখাবে')}</h3><div className="checks">{toggles.map(([k, l]) => check(k, l))}</div></div>
      <fieldset className="form-card" disabled={!s.showExchangePolicy}><h3>{__('রসিদে এক্সচেঞ্জ-এর নিয়ম')}</h3>
        <label>{__('কত দিনের মধ্যে এক্সচেঞ্জ')}<input type="number" min="0" max="365" value={s.exchangeDays} onChange={e => change('exchangeDays', Math.max(0, Math.min(365, Number(e.target.value) || 0)))} /></label>
        <label>{__('নিয়মের লেখা')}<textarea rows={7} value={s.exchangePolicyText} onChange={e => change('exchangePolicyText', e.target.value)} /></label>
        {input('exchangeNoRefundText', 'টাকা ফেরত নেই, সেই বার্তা')}{input('exchangeClosingText', 'নিয়মের নিচের লাইন (ঐচ্ছিক)')}
      </fieldset>
      <div className="form-card"><h3>{__('রসিদের আকার')}</h3>
        {select('paper', 'কাগজের মাপ', [['58', '58mm'], ['80', '80mm']])}
        {select('printMode', 'পেমেন্ট-এর পরে', [['manual', 'হাতে প্রিন্ট'], ['auto', 'নিজে থেকে প্রিন্ট উইন্ডো খুলবে']])}
      </div>
      <div className="savebar"><button className="primary" onClick={save} disabled={busy}>{busy ? '...' : __('সেভ')}</button>{msg && <span role="status" className={msg.bad ? 'suberr' : 'subok'}>{msg.t}</span>}</div>
    </section>
    <aside className="preview"><h3>{__('নমুনা রসিদ')}</h3>
      <iframe title={__('নমুনা রসিদ')} sandbox="allow-same-origin" srcDoc={html} style={{ width: s.paper === '58' ? 220 : 303, height }}
        onLoad={e => { const body = e.target.contentDocument?.body; if (body) setHeight(Math.ceil(body.getBoundingClientRect().height) + 2); }} />
      <small>{__('প্রিন্টে ঠিক এমনই আসবে; শুধু বিলের তথ্য বদলাবে।')}</small>
    </aside>
  </div>;
}
