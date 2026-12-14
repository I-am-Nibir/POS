// বাকি খাতা: যাদের কাছে টাকা পাওনা, সবাই এক জায়গায়। কাস্টমারে এক ক্লিকে তার সব বাকি-সংক্রান্ত তথ্য:
// কোন কোন ইনভয়েসে কত বাকি, কত দিনের পুরনো, আগের জমার রেকর্ড, আর সেখান থেকেই আদায়।
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './App.jsx';
import { __, when } from './i18n.js';
import { ConfirmModal } from './Modal.jsx';
import { payLabel, printDueReceipt } from './Extra.jsx';
import { Phone } from 'lucide-react';
const money = n => '৳' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const r2 = n => Math.round(Number(n) * 100) / 100;

export default function DueHub({ onDetail }) {
  const me = JSON.parse(sessionStorage.getItem('u') || '{}');
  const [list, setList] = useState(null), [ageing, setAgeing] = useState({}), [q, setQ] = useState(''), [sel, setSel] = useState(null);
  const [d, setD] = useState(null), [err, setErr] = useState(''), [pay, setPay] = useState({ amount: '', method: 'cash' });
  const [confirm, setConfirm] = useState(null), [busy, setBusy] = useState(false), [done, setDone] = useState(null), [blocked, setBlocked] = useState(false);
  const panel = useRef(null), doneRef = useRef(null);

  const loadList = () => {
    api('/customers').then(r => setList(r.filter(c => Number(c.due) > 0))).catch(e => setErr(e.message));
    api('/reports/due-ageing?type=customer').then(r => setAgeing({ totals: r.totals, byId: Object.fromEntries((r.customers || []).map(c => [c.id, c])) })).catch(() => {});
  };
  const loadDetail = id => api(`/customers/${id}/detail`).then(setD).catch(e => setErr(e.message));
  useEffect(loadList, []);
  useEffect(() => { if (sel) { setD(null); setPay({ amount: '', method: 'cash' }); setErr(''); loadDetail(sel); setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); } }, [sel]); // eslint-disable-line

  useEffect(() => { if (done) doneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [done]);
  const rows = useMemo(() => (list || []).filter(c => !q.trim() || [c.name, c.phone].some(v => String(v || '').toLowerCase().includes(q.trim().toLowerCase()))).sort((a, b) => b.due - a.due), [list, q]);
  const total = (list || []).reduce((a, c) => a + Number(c.due), 0);
  const cust = (list || []).find(c => c.id === sel) || d?.customer;
  const old = ageing.totals ? Number(ageing.totals['61-90'] || 0) + Number(ageing.totals['90+'] || 0) : null;

  const ask = () => {
    const amount = r2(pay.amount);
    if (!(amount > 0)) return setErr(__('সঠিক টাকার পরিমাণ লিখুন'));
    if (amount > Number(cust.due) + 0.005) return setErr(__('বাকির চেয়ে বেশি জমা নেওয়া যাবে না'));
    setErr(''); setConfirm({ amount, method: pay.method, dueAfter: Math.max(0, r2(Number(cust.due) - amount)) });
  };
  const collect = async () => {
    setBusy(true);
    try {
      const r = await api(`/customers/${cust.id}/pay`, { method: 'POST', body: { amount: confirm.amount, method: confirm.method } });
      setConfirm(null); setDone(r.payment); setPay({ amount: '', method: 'cash' }); loadList(); loadDetail(cust.id);
      printDueReceipt(r.payment, () => setBlocked(true));
    } catch (e) { setConfirm(null); setErr(e.message); }
    setBusy(false);
  };

  if (!list) return <p>{err || __('লোড হচ্ছে...')}</p>;
  return <div className="stack">
    <h2 className="due-title">{__('বাকি খাতা')}</h2>
    {done && <div ref={doneRef} role="status" className="due-success">
      <div className="due-success-title">{__('জমা হয়েছে')}</div>
      <div>{__('রসিদ নম্বর')}: <b>{done.receipt_no}</b></div>
      <div>{__('জমা')}: <b>{money(done.amount)}</b> · {__('এখন বাকি')}: <b>{money(done.due_after)}</b></div>
      <div className="inline" style={{ marginTop: 10 }}><button className="primary" onClick={() => printDueReceipt(done, () => setBlocked(true))}>{__('রসিদ প্রিন্ট')}</button><button onClick={() => setDone(null)}>{__('বন্ধ')}</button></div>
    </div>}
    {blocked && <p className="notice bad" role="alert">{__('রসিদ খুলতে পপ-আপ অনুমতি দিন')}</p>}
    <div className="totals">
      <div className="tile"><small>{__('মোট বাকি')}</small><b>{money(total)}</b></div>
      <div className="tile"><small>{__('বাকিওয়ালা কাস্টমার')}</small><b>{list.length}</b></div>
      {old !== null && <div className="tile"><small>{__('৬০ দিনের বেশি পুরনো')}</small><b>{money(old)}</b></div>}
    </div>
    <section className="card">
      <input aria-label={__('খুঁজুন')} placeholder={__('নাম বা ফোন দিয়ে খুঁজুন')} value={q} onChange={e => setQ(e.target.value)} />
      {!rows.length ? <p className="mut">{list.length ? __('কিছু মেলেনি') : __('কারও বাকি নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('নাম')}</th><th>{__('ফোন')}</th><th className="num">{__('বাকি')}</th><th>{__('সবচেয়ে পুরনো বাকি')}</th></tr></thead><tbody>
        {rows.map(c => <React.Fragment key={c.id}><tr key={c.id} className={'clickrow' + (sel === c.id ? ' on' : '')} tabIndex={0} onClick={() => setSel(c.id)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSel(c.id))}>
          <td><b>{c.name}</b></td><td>{c.phone || '—'}</td><td className="num"><b>{money(c.due)}</b></td><td>{ageing.byId?.[c.id]?.oldestSale || '—'}</td></tr>
          {sel === c.id && cust && <tr className="dueinline"><td colSpan={4}>
                <section className="card" ref={panel}>
                  <div className="inline" style={{ justifyContent: 'space-between' }}>
                    <h3 style={{ margin: 0 }}>{cust.name}</h3><button onClick={() => { setSel(null); setD(null); }}>{__('বন্ধ')} ×</button>
                  </div>
                  <p>{cust.phone ? <a href={'tel:' + cust.phone}><Phone size={14} /> {cust.phone}</a> : '—'}{cust.address ? ` · ${cust.address}` : ''}</p>
                  <div className="totals">
                    <div className="tile"><small>{__('এখন বাকি')}</small><b>{money(cust.due)}</b></div>
                    {d && Object.entries(d.dueAgeing?.buckets || {}).filter(([, v]) => v > 0).map(([k, v]) => <div key={k} className="tile"><small>{k} {__('দিন')}</small><b>{money(v)}</b></div>)}
                  </div>
                  <h4>{__('বাকি আদায়')}</h4>
                  <div className="inline">
                    <input type="number" min="0" step="0.01" aria-label={__('কত টাকা পেলেন?')} placeholder={__('কত টাকা পেলেন?')} value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} />
                    <button onClick={() => setPay({ ...pay, amount: String(cust.due) })}>{__('পুরো বাকি')}</button>
                    <select value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })}>{['cash', 'bkash', 'nagad', 'card'].map(m => <option key={m} value={m}>{__(payLabel[m])}</option>)}</select>
                    <button className="primary" onClick={ask}>{__('জমা নিন')}</button>
                  </div>
                  {err && <p role="alert" className="err-text">{err}</p>}
                  {!d ? <p>{__('লোড হচ্ছে...')}</p> : <>
                    <h4>{__('যে ইনভয়েসগুলোর বাকি আছে')}</h4>
                    {!d.dueAgeing?.sales?.length ? <p className="mut">{__('তথ্য নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('ইনভয়েস')}</th><th>{__('তারিখ')}</th><th className="num">{__('মোট')}</th><th className="num">{__('বাকি')}</th><th>{__('বয়স')}</th></tr></thead><tbody>
                      {d.dueAgeing.sales.map(s => <tr key={s.saleId}><td>{s.invoice}</td><td>{s.date}</td><td className="num">{money(s.total)}</td><td className="num"><b>{money(s.remaining)}</b></td><td>{s.ageDays} {__('দিন')}</td></tr>)}
                    </tbody></table></div>}
                    <h4>{__('জমার রেকর্ড')}</h4>
                    {!d.duePayments?.length ? <p className="mut">{__('এখনো কোনো জমা নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('রসিদ নম্বর')}</th><th>{__('তারিখ')}</th><th className="num">{__('জমা')}</th><th className="num">{__('এখন বাকি')}</th><th>{__('মাধ্যম')}</th><th></th></tr></thead><tbody>
                      {d.duePayments.map(p => <tr key={p.id}><td>{p.receipt_no}</td><td>{when(p.created_at)}</td><td className="num">{money(p.amount)}</td><td className="num">{money(p.due_after)}</td><td>{__(payLabel[p.method] || p.method)}</td><td><button onClick={() => printDueReceipt({ ...p, customer: cust.name }, () => setBlocked(true))}>{__('রসিদ প্রিন্ট')}</button></td></tr>)}
                    </tbody></table></div>}
                    {d.sales?.length > 0 && <><h4>{__('সাম্প্রতিক কেনাকাটা')}</h4><div className="scroll"><table><thead><tr><th>{__('ইনভয়েস')}</th><th>{__('তারিখ')}</th><th className="num">{__('মোট')}</th><th>{__('মাধ্যম')}</th></tr></thead><tbody>
                      {d.sales.slice(0, 10).map(s => <tr key={s.id}><td>{s.invoice}</td><td>{when(s.created_at)}</td><td className="num">{money(s.total)}</td><td>{s.method}</td></tr>)}
                    </tbody></table></div></>}
                    {onDetail && <p><button onClick={() => onDetail(cust.id)}>{__('কাস্টমারের পূর্ণ পেজ')}</button></p>}
                  </>}
                </section>
          </td></tr>}
        </React.Fragment>)}
      </tbody></table></div>}
    </section>
    <ConfirmModal open={!!confirm} title={__('বাকি আদায় নিশ্চিত করুন')} confirmLabel={__('জমা নিন')} busy={busy} variant="warn"
      rows={confirm && cust ? [[__('কাস্টমার'), cust.name], [__('জমা'), money(confirm.amount), true], [__('মাধ্যম'), __(payLabel[confirm.method] || confirm.method)], [__('জমার পর বাকি'), money(confirm.dueAfter)]] : null}
      onConfirm={collect} onClose={() => setConfirm(null)} />
  </div>;
}
