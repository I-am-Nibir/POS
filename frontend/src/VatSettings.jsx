// দোকানের ভ্যাট: চালু/বন্ধ, হার, আর ভ্যাটের বাইরের পণ্য (শুধু admin)
import { useEffect, useState } from 'react';
import { api } from './App.jsx';
import { __ } from './i18n.js';

export default function VatSettings() {
  const [f, setF] = useState(null), [products, setProducts] = useState([]), [code, setCode] = useState(''), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false);
  const fail = e => setMsg({ t: e.message, bad: true });
  const fill = v => setF({ enabled: v.enabled, rate: v.rate || '', items: v.items, bin: v.bin || '', inclusive: !!v.inclusive });
  useEffect(() => { api('/vat-settings').then(fill).catch(fail); api('/products').then(setProducts).catch(fail); }, []);
  if (!f) return <p>{msg ? msg.t : __('লোড হচ্ছে...')}</p>;
  const set = x => { setF(v => ({ ...v, ...x })); setMsg(null); setDirty(true); };

  // এক বা একাধিক SKU/বারকোড (কমা, space বা নতুন লাইনে আলাদা)
  const add = () => {
    const found = [], unknown = [];
    for (const c of code.split(/[\s,]+/).filter(Boolean)) {
      const low = c.toLowerCase(), p = products.find(x => x.sku.toLowerCase() === low) || products.find(x => String(x.barcode || '').toLowerCase() === low);
      if (!p) unknown.push(c); else if (![...f.items, ...found].some(x => x.id === p.id)) found.push(p);
    }
    set({ items: [...f.items, ...found] }); setCode(unknown.join(', '));
    if (unknown.length) setMsg({ t: __('এই SKU পাওয়া যায়নি: {0}', [unknown.join(', ')]), bad: true });
  };
  const save = async () => {
    if (f.enabled && !(Number(f.rate) > 0)) return setMsg({ t: __('ভ্যাট চালু করতে আগে শতকরা হার লিখুন'), bad: true });
    setBusy(true); setMsg(null);
    try { fill(await api('/vat-settings', { method: 'PUT', body: { enabled: f.enabled, rate: Number(f.rate) || 0, exemptSkus: f.items.map(x => x.sku), bin: (f.bin || '').trim(), inclusive: !!f.inclusive } })); setDirty(false); setMsg({ t: __('সেভ হয়েছে') }); }
    catch (e) { fail(e); }
    setBusy(false);
  };

  return <div className="form-card">
    <label className="check"><input type="checkbox" checked={f.enabled} onChange={e => set({ enabled: e.target.checked })} />{__('বিক্রিতে ভ্যাট যোগ হবে')}</label>
    <p className="mut">{f.enabled ? __('নিচের তালিকার বাইরে সব পণ্যের দামের সাথে এই হারে ভ্যাট যোগ হবে।') : __('ভ্যাট বন্ধ আছে। কোনো বিলে ভ্যাট যোগ হবে না।')}</p>
    <label>{__('ভ্যাটের হার (%)')}<input type="number" min="0" max="100" step="0.01" value={f.rate} onChange={e => set({ rate: e.target.value })} /></label>
    <label>{__('BIN (NBR)')}{__(' — মুসক নিবন্ধন নম্বর')}<input maxLength={30} placeholder="000000000-0000" value={f.bin || ''} onChange={e => set({ bin: e.target.value })} /></label>
    <label className="check"><input type="checkbox" checked={!!f.inclusive} onChange={e => set({ inclusive: e.target.checked })} />{__('দামে ভ্যাট ধরা আছে (inclusive) — হিসাব এখনো exclusive-ই থাকে, শুধু সংরক্ষণ করা হয়')}</label>
    <h3>{__('ভ্যাটের বাইরের পণ্য')}</h3>
    <div className="inline"><input list="vat-skus" aria-label={__('পণ্যের SKU বা বারকোড')} placeholder={__('পণ্যের SKU বা বারকোড')} value={code} onChange={e => setCode(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><button type="button" disabled={!code.trim()} onClick={add}>{__('যোগ করুন')}</button></div>
    <datalist id="vat-skus">{products.map(p => <option key={p.id} value={p.sku}>{p.name} {p.size} {p.color}</option>)}</datalist>
    {!f.items.length ? <p className="mut">{__('কোনো পণ্য বাদ দেওয়া হয়নি')}</p> : <div className="scroll" style={{ width: '100%' }}><table width="100%"><thead><tr><th>SKU</th><th>{__('পণ্য')}</th><th /></tr></thead><tbody>
      {f.items.map(p => <tr key={p.id}><td>{p.sku}</td><td>{p.name} {p.size} {p.color}</td><td><button type="button" onClick={() => set({ items: f.items.filter(x => x.id !== p.id) })}>{__('মুছুন')}</button></td></tr>)}
    </tbody></table></div>}
    <div className="savebar"><button className="primary" disabled={busy} onClick={save}>{__('সেভ')}</button>{msg ? <span role="status" className={msg.bad ? 'suberr' : 'subok'}>{msg.t}</span> : dirty && <span className="mut">{__('সেভ করলে তবেই কার্যকর হবে')}</span>}</div>
    <p className="note">{__('পুরোনো বিলের ভ্যাট বদলাবে না।')}</p>
  </div>;
}
