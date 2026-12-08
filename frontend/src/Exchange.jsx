// পণ্য বদল (cash refund নেই)
import React, { useEffect, useState } from 'react';
import { api } from './App.jsx';
import { printExchangeReceipt } from './receipt.js';
import { __, tv, when } from './i18n.js';
import { roundingFor, roundingDefaults } from './rounding.js';
import { vatRate, vatDefaults } from './vat.js';
import { Printer } from 'lucide-react';
import { CameraScan } from './Extra2.jsx';
const money = n => '৳' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = n => Math.round(n * 100) / 100;


// অনেক পণ্য থাকলে dropdown-এ খোঁজা কঠিন: নাম/SKU/বারকোড লিখে বা স্ক্যান করে বাছা যায়।
// বারকোড স্ক্যানার (কিবোর্ডের মতো) বা ক্যামেরা, দুটোই চলে; ঠিক মিললে Enter-এ সরাসরি বসে যায়।
export function ProductPicker({ products, value, onPick }) {
  const [q, setQ] = useState('');
  const sel = products.find(p => String(p.id) === String(value));
  const norm = x => String(x || '').trim().toLowerCase();
  const exact = c => products.find(p => norm(p.barcode) === norm(c) || norm(p.sku) === norm(c));
  const list = norm(q) ? products.filter(p => [p.name, p.sku, p.barcode, p.size, p.color, p.brand].some(v => norm(v).includes(norm(q)))).slice(0, 8) : [];
  const pick = p => { onPick(p.id); setQ(''); };
  const scan = code => { const p = exact(code); if (p) pick(p); else setQ(String(code)); };
  if (sel) return <span className="picked"><b>{sel.name} {sel.size} {sel.color}</b> <small>· {money(sel.price)} · {__('স্টক')} {sel.stock}</small> <button type="button" onClick={() => onPick('')}>{__('বদলান')}</button></span>;
  return <span className="picker">
    <input aria-label={__('পণ্য খুঁজুন')} placeholder={__('নাম, SKU বা বারকোড লিখুন / স্ক্যান করুন')} value={q} autoFocus
      onChange={e => setQ(e.target.value)}
      onKeyDown={e => { if (e.key !== 'Enter') return; e.preventDefault(); const p = exact(q) || (list.length === 1 ? list[0] : null); if (p) pick(p); }} />
    <CameraScan onCode={scan} />
    {list.length > 0 && <ul className="picklist">{list.map(p => <li key={p.id}><button type="button" disabled={p.stock <= 0} onClick={() => pick(p)}>{p.name} {p.size} {p.color} · {money(p.price)} · {__('স্টক')} {p.stock}</button></li>)}</ul>}
    {norm(q) && !list.length && <small className="mut">{__('কোনো পণ্য মেলেনি')}</small>}
  </span>;
}

export default function Exchange() {
  const me = JSON.parse(sessionStorage.getItem('u') || '{}');
  const [cfg, setCfg] = useState(null), [creditCfg, setCreditCfg] = useState({ expiryDays: 365 }), [rule, setRule] = useState(roundingDefaults), [vatRule, setVatRule] = useState(vatDefaults),
    [invoice, setInvoice] = useState(''), [data, setData] = useState(null), [qty, setQty] = useState({}), [condition, setCondition] = useState({}),
    [reps, setReps] = useState([]), [products, setProducts] = useState([]), [history, setHistory] = useState([]), [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(null), [extra, setExtra] = useState(''),
    [printingId, setPrintingId] = useState(null),
    [receiptCfg, setReceiptCfg] = useState({ paper: '80', printMode: 'manual' });
  const fail = e => setMsg({ t: e.message, bad: true });
  const printReceipt = async id => {
    setPrintingId(id);
    try {
      const data = await api(`/exchange/${id}/receipt`);
      const bin = (await api('/vat-settings').catch(() => ({}))).bin || '';
      if (!printExchangeReceipt(data, { ...receiptCfg, bin })) setMsg({ t: __('রসিদ খুলতে পপ-আপ অনুমতি দিন'), bad: true });
    } catch (e) { fail(e); }
    setPrintingId(null);
  };
  const load = () => {
    api('/exchange/settings').then(setCfg).catch(fail); api('/exchange/history').then(setHistory).catch(fail); api('/products').then(setProducts).catch(fail);
    api('/rounding-settings').then(setRule).catch(() => {}); api('/vat-settings').then(setVatRule).catch(() => {}); api('/receipt-settings').then(setReceiptCfg).catch(() => {}); if (me.role === 'admin') api('/credit/settings').then(setCreditCfg).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  const find = async () => {
    setMsg(null); setData(null);
    try { const x = await api('/exchange/invoice/' + encodeURIComponent(invoice.trim())); setData(x); setQty({}); setCondition({}); setReps([]); setExtra(''); setInvoice(x.sale.invoice); }
    catch (e) { fail(e); }
  };
  const save = (path, body) => async () => { try { await api(path, { method: 'PUT', body }); setMsg({ t: __('সেভ হয়েছে') }); } catch (e) { fail(e); } };

  // preview-এর হিসাব server-এর মতোই
  const sale = data?.sale;
  const discountFactor = sale?.subtotal ? Math.max(0, 1 - Number(sale.discount || 0) / Number(sale.subtotal)) : 1;
  const paidFactor = sale && sale.total - sale.rounding > 0 ? sale.total / (sale.total - sale.rounding) : 1;
  const returnValue = line => {
    const q = Number(qty[line.sale_item_id] || 0);
    if (!q || (condition[line.sale_item_id] || 'unused_original') !== 'unused_original') return 0;
    return (Number(line.price || 0) * discountFactor + (Number(line.qty) ? Number(line.vat || 0) / Number(line.qty) : 0)) * paidFactor * q;
  };
  const replacementValue = line => {
    const p = products.find(x => String(x.id) === String(line.productId));
    const amount = Number(p?.price || 0) * Number(line.qty || 0);
    return amount + r2(amount * (p ? vatRate(vatRule, p.id) : 0) / 100);
  };
  const returned = data ? r2(data.lines.reduce((a, l) => a + returnValue(l), 0)) : 0;
  const replacement = r2(reps.reduce((a, l) => a + replacementValue(l), 0));
  const diff = r2(replacement - returned);
  const roundBy = diff > 0 ? roundingFor(diff, rule, 'cash') : 0;
  const collect = diff > 0 ? r2(diff + roundBy) : 0;
  const mode = cfg?.lowerPriceMode || 'store_credit';
  const dueAdjust = diff < 0 && mode !== 'no_credit' ? Math.min(Number(data?.customerDue || 0), -diff) : 0;
  const credit = diff < 0 && mode !== 'no_credit' ? r2(-diff - dueAdjust) : 0;
  const received = Number(extra || 0);
  const changeDue = diff > 0 && received > collect ? r2(received - collect) : 0;
  const hasReturn = data?.lines.some(x => Number(qty[x.sale_item_id] || 0) > 0), hasRep = reps.some(x => x.productId);

  const submit = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await api('/exchange', { method: 'POST', body: {
        invoice,
        items: data.lines.filter(x => Number(qty[x.sale_item_id] || 0) > 0).map(x => ({ saleItemId: x.sale_item_id, qty: Number(qty[x.sale_item_id]), condition: condition[x.sale_item_id] || 'unused_original' })),
        replacements: reps.filter(x => x.productId).map(x => ({ productId: Number(x.productId), qty: Number(x.qty) })),
        extraPaid: Number(extra || 0),
      } });
      const parts = [__('এক্সচেঞ্জ সম্পন্ন: {0}', [r.code]), __('ফেরত {0}, নতুন পণ্য {1}', [money(r.returned), money(r.replacement)])];
      if (r.changeGiven > 0) parts.push(`${__('কাস্টমারকে ফেরত দিন')}: ${money(r.changeGiven)}`);
      if (r.dueAdjusted > 0) parts.push(`${money(r.dueAdjusted)} ${__('বাকি থেকে কাটা হয়েছে')}`);
      if (r.creditMode !== 'none' && r.creditValue > 0) parts.push(`${tv(r.creditMode)}: ${money(r.creditValue)} ${r.voucherCode || ''}`);
      setMsg({ t: parts.join(' · ') }); setData(null); setInvoice(''); setQty({}); setReps([]); load();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  if (!cfg) return <p>{msg ? msg.t : __('লোড হচ্ছে...')}</p>;
  const status = msg && <p role="status" className={'notice ' + (msg.bad ? 'bad' : 'good')}>{msg.t}</p>;
  const check = (k, label) => <label className="check"><input type="checkbox" checked={!!cfg[k]} onChange={e => setCfg({ ...cfg, [k]: e.target.checked })} />{__(label)}</label>;
  return <div className="stack">
    {status}
    <section className="card"><h3>{__('ইনভয়েস দিয়ে এক্সচেঞ্জ')}</h3>
      <div className="inline"><input placeholder={__('ইনভয়েস নম্বর লিখুন বা স্ক্যান করুন')} value={invoice} onChange={e => setInvoice(e.target.value)} onKeyDown={e => e.key === 'Enter' && invoice.trim() && find()} /><CameraScan onCode={c => setInvoice(String(c))} /><button className="primary" disabled={!invoice.trim()} onClick={find}>{__('ইনভয়েস খুঁজুন')}</button></div>
      {data && <>
        <p><b>{sale.invoice}</b> · {when(sale.created_at)} · {money(sale.total)} · {__('{0} দিন আগের', [data.age])}</p>
        {!data.eligible ? <p className="notice bad">{__('এই ইনভয়েস এক্সচেঞ্জ করা যাবে না। মেয়াদ, ইনভয়েস-এর অবস্থা ও সেটিং দেখুন।')}</p> : <>
          <h4>{__('যে পণ্য ফেরত আসছে')}</h4>
          <div className="scroll"><table><thead><tr>{['পণ্য', 'বিক্রি', 'আগে বদলানো', 'বাকি আছে', 'পরিমাণ', 'অবস্থা', 'ফেরত মূল্য'].map(h => <th key={h}>{__(h)}</th>)}</tr></thead><tbody>
            {data.lines.map(x => <tr key={x.sale_item_id}><td>{x.name}</td><td>{x.qty}</td><td>{x.exchanged}</td><td>{x.qty - x.exchanged}</td>
              <td><input className="short" aria-label={__('পরিমাণ')} type="number" min="0" max={x.qty - x.exchanged} value={qty[x.sale_item_id] || ''} onChange={e => setQty({ ...qty, [x.sale_item_id]: Math.min(x.qty - x.exchanged, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} /></td>
              <td><select aria-label={__('অবস্থা')} value={condition[x.sale_item_id] || 'unused_original'} onChange={e => setCondition({ ...condition, [x.sale_item_id]: e.target.value })}>{['unused_original', 'used', 'damaged', 'altered'].map(c => <option key={c} value={c}>{tv(c)}</option>)}</select></td>
              <td><b className={returnValue(x) > 0 ? 'good' : ''}>{returnValue(x) > 0 ? money(returnValue(x)) : '—'}</b></td></tr>)}
          </tbody></table></div>
          <h4>{__('বদলে যে পণ্য যাচ্ছে')}</h4>
          {reps.map((x, i2) => <div key={i2} className="inline">
            <ProductPicker products={products} value={x.productId} onPick={id => setReps(a => a.map((v, j) => j === i2 ? { ...v, productId: id } : v))} />
            <input className="short" aria-label={__('পরিমাণ')} type="number" min="1" value={x.qty} onChange={e => setReps(a => a.map((v, j) => j === i2 ? { ...v, qty: Math.max(1, Math.floor(Number(e.target.value) || 1)) } : v))} />
            <b>{money(replacementValue(x))}</b><button onClick={() => setReps(a => a.filter((_, j) => j !== i2))}>{__('মুছুন')}</button></div>)}
          <button onClick={() => setReps(a => [...a, { productId: '', qty: 1 }])}>{__('+ পণ্য যোগ করুন')}</button>
          <div className="totals">
            <div className="tile"><small>{__('ফেরত পণ্যের মূল্য')}</small><b>{money(returned)}</b></div>
            <div className="tile"><small>{__('নতুন পণ্যের মূল্য')}</small><b>{money(replacement)}</b></div>
          </div>
          {hasReturn && hasRep && (diff > 0 ? <div className="notice warn"><small>{__('ক্রেতাকে আরও দিতে হবে')}</small><div className="big">{money(collect)}</div>
            {roundBy !== 0 && <small>{__('রাউন্ডিং')} {roundBy > 0 ? '+' : '−'}{money(Math.abs(roundBy))}</small>}
            <div className="inline"><label>{__('কাস্টমার যা দিয়েছেন')} <input type="number" min="0" step="0.01" value={extra} onChange={e => setExtra(e.target.value)} /></label><button onClick={() => setExtra(String(collect))}>{__('ঠিক টাকা')}</button></div>
            {changeDue > 0 && <div className="notice warn"><b>{__('ফেরত দিন')}: {money(changeDue)}</b></div>}
          </div> : diff < 0 ? <div className="notice good"><small>{mode === 'no_credit' ? __('বাকি থাকা পার্থক্য (অ্যাডমিন সেটিং অনুযায়ী ক্রেডিট নেই)') : tv(mode)}</small><div className="big">{money(mode === 'no_credit' ? -diff : credit)}</div>
            {dueAdjust > 0 && <div>{money(dueAdjust)} {__('আগে কাস্টমারের বাকি থেকে কাটা হবে')}</div>}</div>
            : <div className="notice"><b>{__('দামের কোনো পার্থক্য নেই')}</b></div>)}
          <p className="mut">{__('ফেরত মূল্য ধরা হয় আসল বিক্রির দাম, ভ্যাট ও ডিসকাউন্ট অনুযায়ী; নতুন পণ্যের বর্তমান দাম। শুধু অব্যবহৃত পণ্য নেওয়া হয়। টাকা ফেরত দেওয়া হয় না।')}</p>
          <button className="primary" disabled={busy || !hasReturn || !hasRep || collect > Number(extra || 0)} onClick={submit}>{busy ? '...' : __('এক্সচেঞ্জ সম্পন্ন করুন')}</button>
        </>}
      </>}
    </section>
    <section className="card"><h3>{__('এক্সচেঞ্জ-এর তালিকা')}</h3>
      {!history.length ? <p className="mut">{__('তথ্য নেই')}</p> : <div className="scroll"><table><thead><tr>{['এক্সচেঞ্জ নম্বর', 'ইনভয়েস', 'করেছেন', 'ফেরত', 'নতুন পণ্য', 'পার্থক্যের ব্যবস্থা', 'তারিখ'].map(h => <th key={h}>{__(h)}</th>)}<th>{__('রসিদ')}</th></tr></thead><tbody>
        {history.map(x => <tr key={x.id}><td>{x.code}</td><td>{x.invoice}</td><td>{x.processed_by_name}</td><td>{money(x.returned_value)}</td><td>{money(x.replacement_value)}</td><td>{tv(x.credit_mode)}</td><td>{when(x.created_at)}</td><td><button disabled={printingId === x.id} onClick={() => printReceipt(x.id)}>{printingId === x.id ? '...' : <><Printer size={14} /> {__('রসিদ')}</>}</button></td></tr>)}
      </tbody></table></div>}
    </section>
    {me.role === 'admin' && <section className="card form-card"><h3>{__('এক্সচেঞ্জ-এর সেটিং')}</h3>
      {check('enabled', 'এক্সচেঞ্জ চালু')}{check('allowPartial', 'আংশিক এক্সচেঞ্জ')}{check('allowFull', 'সম্পূর্ণ এক্সচেঞ্জ')}
      <label>{__('কত দিনের মধ্যে')}<input type="number" min="0" max="365" value={cfg.days} onChange={e => setCfg({ ...cfg, days: Number(e.target.value) })} /></label>
      <label>{__('নতুন পণ্যের দাম কম হলে')}<select value={cfg.lowerPriceMode} onChange={e => setCfg({ ...cfg, lowerPriceMode: e.target.value })}>{['store_credit', 'voucher', 'no_credit'].map(m => <option key={m} value={m}>{tv(m)}</option>)}</select></label>
      <label>{__('যে ক্যাটাগরি বদলানো যাবে না (কমা দিয়ে লিখুন)')}<input value={(cfg.excludedCategories || []).join(',')} onChange={e => setCfg({ ...cfg, excludedCategories: e.target.value.split(',') })} /></label>
      <button className="primary" onClick={save('/exchange/settings', { ...cfg, excludedCategories: (cfg.excludedCategories || []).map(x => x.trim()).filter(Boolean) })}>{__('সেভ')}</button>
    </section>}
    {me.role === 'admin' && <section className="card form-card"><h3>{__('স্টোর ক্রেডিট ও ভাউচার')}</h3>
      <label>{__('দেওয়ার পর কত দিন মেয়াদ')}<input type="number" min="1" max="3650" value={creditCfg.expiryDays || ''} onChange={e => setCreditCfg({ ...creditCfg, expiryDays: Number(e.target.value) })} /></label>
      <p className="mut">{__('স্টোর ক্রেডিট কাস্টমারের হিসাবে থাকে। ভাউচার একবারই ব্যবহার করা যায়; বাকি অংশ বাতিল হয়।')}</p>
      <button className="primary" onClick={save('/credit/settings', creditCfg)}>{__('সেভ')}</button>
    </section>}
  </div>;
}
