// Phase 2 (P1) frontend screens — see v15/P1_API.md for the API contracts.
// Audit log, customer detail (edit/merge/delete + history + due ageing),
// purchase orders, supplier ledger + edit, stocktake, and the P1 reports
// (VAT incl. BIN, expiring, stock valuation, due ageing).
import { useState, useEffect } from 'react';
import { __, tv, when } from './i18n.js';
import { api, apiPage } from './App.jsx';
import { dh } from './tz.js';
import { ConfirmModal, PromptModal, Modal } from './Modal.jsx';
import { X } from 'lucide-react';

const money = n => '৳' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const PAGE = 50;

function Pager({ offset, total, onPage }) {
  const pages = Math.max(1, Math.ceil((total || 0) / PAGE));
  const cur = Math.floor(offset / PAGE) + 1;
  return <div className="inline" style={{ marginTop: 10 }}>
    <button disabled={offset <= 0} onClick={() => onPage(Math.max(0, offset - PAGE))}>{__('আগে')}</button>
    <span>{__('পাতা {0} / {1}', [cur, pages])} · {__('মোট {0}', [total || 0])}</span>
    <button disabled={offset + PAGE >= (total || 0)} onClick={() => onPage(offset + PAGE)}>{__('পরে')}</button>
  </div>;
}

function Status({ msg }) {
  if (!msg) return null;
  return <p role="status" className={'notice ' + (msg.bad ? 'bad' : 'good')}>{msg.t}</p>;
}

// ---------------- Audit log ----------------
export function AuditLog() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [f, setF] = useState({ action: '', user: '', from: '', to: '' });
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(false);
  const load = async (off = offset) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: String(PAGE), offset: String(off) });
      if (f.action.trim()) qs.set('action', f.action.trim());
      if (f.user.trim()) qs.set('user', f.user.trim());
      if (f.from) qs.set('from', f.from);
      if (f.to) qs.set('to', f.to);
      const { rows: r, total: t } = await apiPage('/audit?' + qs.toString());
      setRows(r); setTotal(t); setMsg(null);
    } catch (e) { setMsg({ t: e.message, bad: true }); }
    setLoading(false);
  };
  useEffect(() => { load(0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="stack">
    <div className="card"><h3>{__('অডিট লগ')}</h3>
      <div className="inline">
        <input placeholder={__('কাজ (action), যেমন sale_create')} value={f.action} onChange={e => setF({ ...f, action: e.target.value })} />
        <input placeholder={__('ইউজার আইডি')} value={f.user} onChange={e => setF({ ...f, user: e.target.value })} />
        <input type="date" value={f.from} onChange={e => setF({ ...f, from: e.target.value })} />
        <input type="date" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} />
        <button className="primary" onClick={() => { setOffset(0); load(0); }}>{__('খুঁজুন')}</button>
      </div>
      <Status msg={msg} />
      {loading ? <p>{__('লোড হচ্ছে...')}</p> : !rows.length ? <p className="mut">{__('তথ্য নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('সময়')}</th><th>{__('ইউজার')}</th><th>{__('কাজ')}</th><th>{__('বিস্তারিত')}</th></tr></thead><tbody>
        {rows.map(a => <tr key={a.id}><td>{when(a.at)}</td><td>{a.username || a.user_id || '—'}</td><td>{a.action}</td><td style={{ maxWidth: 320, overflowWrap: 'anywhere' }}>{a.detail && a.detail !== '{}' ? a.detail : '—'}</td></tr>)}
      </tbody></table></div>}
      <Pager offset={offset} total={total} onPage={o => { setOffset(o); load(o); }} />
    </div>
  </div>;
}

// ---------------- Customer detail ----------------
export function CustomerDetail({ customerId, onBack, onOpenCustomers }) {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState(null);
  const [edit, setEdit] = useState(null);
  const [mergeTo, setMergeTo] = useState('');
  const [customers, setCustomers] = useState([]);
  const [confirmDel, setConfirmDel] = useState(false);
  const [confirmMerge, setConfirmMerge] = useState(false);
  const load = () => api(`/customers/${customerId}/detail`).then(setD).catch(e => setMsg({ t: e.message, bad: true }));
  useEffect(() => { load(); api('/customers').then(setCustomers).catch(() => {}); }, [customerId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="stack"><p>{msg ? msg.t : __('লোড হচ্ছে...')}</p><button onClick={onBack}>{__('ফিরে যান')}</button></div>;
  const c = d.customer;
  const buckets = d.dueAgeing?.buckets || {};
  const saveEdit = async vals => {
    try {
      await api(`/customers/${c.id}`, { method: 'PUT', body: { name: vals.name, phone: vals.phone || null, address: vals.address || null, note: vals.note || null } });
      setEdit(null); setMsg({ t: __('সেভ হয়েছে') }); load();
    } catch (e) { setMsg({ t: e.message, bad: true }); }
  };
  const doMerge = async () => {
    try {
      const r = await api('/customers/merge', { method: 'POST', body: { fromId: c.id, toId: Number(mergeTo) } });
      setConfirmMerge(false); setMsg({ t: __('মার্জ হয়েছে — বাকি {0}, পয়েন্ট {1}', [money(r.dueMoved), r.pointsMoved]) });
      if (onOpenCustomers) onOpenCustomers();
    } catch (e) { setMsg({ t: e.message, bad: true }); }
  };
  const doDelete = async () => {
    try { await api(`/customers/${c.id}`, { method: 'DELETE' }); setConfirmDel(false); if (onBack) onBack(); }
    catch (e) { setMsg({ t: e.message, bad: true }); setConfirmDel(false); }
  };
  return <div className="stack">
    <Status msg={msg} />
    <div className="card">
      <div className="inline"><button onClick={onBack}>← {__('ফিরে যান')}</button><h3 style={{ margin: 0 }}>{c.name}</h3></div>
      <p>{c.phone || '—'} · {__('বাকি')}: <b>{money(c.due)}</b> · {__('পয়েন্ট')}: <b>{c.points || 0}</b></p>
      <p className="mut">{c.address || ''}{c.note ? ` · ${c.note}` : ''}</p>
      <div className="inline">
        <button onClick={() => setEdit({ name: c.name, phone: c.phone || '', address: c.address || '', note: c.note || '' })}>{__('এডিট')}</button>
        <button onClick={() => setConfirmDel(true)}>{__('মুছুন')}</button>
      </div>
      <h4>{__('বাকির এজিং')}</h4>
      <p>{Object.entries(buckets).map(([k, v]) => `${k}: ${money(v)}`).join(' · ') || __('বাকি নেই')}</p>
      <h4>{__('মার্জ করুন')}</h4>
      <div className="inline">
        <select value={mergeTo} onChange={e => setMergeTo(e.target.value)}><option value="">{__('কাস্টমার বাছুন')}</option>
          {customers.filter(x => x.id !== c.id).map(x => <option key={x.id} value={x.id}>{x.name} {x.phone || ''}</option>)}
        </select>
        <button disabled={!mergeTo} onClick={() => setConfirmMerge(true)}>{__('মার্জ করুন')}</button>
      </div>
      <p className="mut">{__('মার্জ করলে বাকি, পয়েন্ট, বিক্রি ও খতিয়ান অন্য কাস্টমারে চলে যাবে, আর এই কাস্টমার লুকিয়ে যাবে।')}</p>
    </div>
    <div className="card"><h3>{__('কেনার ইতিহাস')}</h3>
      {!d.sales?.length ? <p className="mut">{__('তথ্য নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('ইনভয়েস')}</th><th>{__('তারিখ')}</th><th>{__('মোট')}</th><th>{__('পেমেন্ট')}</th><th>{__('অবস্থা')}</th></tr></thead><tbody>
        {d.sales.map(s => <tr key={s.id}><td>{s.invoice}</td><td>{when(s.created_at)}</td><td>{money(s.total)}</td><td>{tv(s.method)}</td><td>{tv(s.status)}</td></tr>)}
      </tbody></table></div>}
    </div>
    <div className="card"><h3>{__('বাকি বিক্রি (এজিং)')}</h3>
      {!d.dueAgeing?.sales?.length ? <p className="mut">{__('বাকি নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('ইনভয়েস')}</th><th>{__('তারিখ')}</th><th>{__('মোট')}</th><th>{__('বাকি')}</th><th>{__('দিন')}</th><th>{__('বাকেট')}</th></tr></thead><tbody>
        {d.dueAgeing.sales.map(s => <tr key={s.saleId}><td>{s.invoice}</td><td>{s.date}</td><td>{money(s.total)}</td><td>{money(s.remaining)}</td><td>{s.ageDays}</td><td>{s.bucket}</td></tr>)}
      </tbody></table></div>}
    </div>
    <PromptModal open={!!edit} title={__('কাস্টমার এডিট')} initial={edit || {}} submitLabel={__('সেভ')}
      fields={[{ key: 'name', label: __('নাম'), required: true }, { key: 'phone', label: __('ফোন') }, { key: 'address', label: __('ঠিকানা') }, { key: 'note', label: __('নোট'), type: 'textarea' }]}
      onSubmit={saveEdit} onClose={() => setEdit(null)} />
    <ConfirmModal open={confirmDel} title={__('কাস্টমার মুছুন')} danger confirmLabel={__('মুছুন')}
      message={__('এই কাস্টমারটি লুকিয়ে যাবে (সফট ডিলিট)। বাকি, পয়েন্ট বা স্টোর ক্রেডিট থাকলে মোছা যাবে না।')}
      onConfirm={doDelete} onClose={() => setConfirmDel(false)} />
    <ConfirmModal open={confirmMerge} title={__('মার্জ নিশ্চিত করুন')} confirmLabel={__('মার্জ করুন')}
      message={__('এই কাস্টমারের সব বাকি, পয়েন্ট ও ইতিহাস অন্য কাস্টমারে চলে যাবে। এই কাজ ফেরানো যাবে না।')}
      onConfirm={doMerge} onClose={() => setConfirmMerge(false)} />
  </div>;
}

// ---------------- Purchase orders ----------------
export function PurchaseOrders() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [q, setQ] = useState('');
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [msg, setMsg] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState({ supplierId: '', note: '', expectedDate: '', items: [{ id: '', qty: 1, cost: '' }] });
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = async (off = offset) => {
    try {
      const { rows: r, total: t } = await apiPage(`/purchase-orders?limit=${PAGE}&offset=${off}&q=${encodeURIComponent(q)}`);
      setRows(r); setTotal(t);
    } catch (e) { setMsg({ t: e.message, bad: true }); }
  };
  useEffect(() => { load(0); api('/suppliers').then(setSuppliers).catch(() => {}); api('/products').then(setProducts).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const openDetail = id => api(`/purchase-orders/${id}`).then(setDetail).catch(e => setMsg({ t: e.message, bad: true }));
  const create = async () => {
    const items = form.items.filter(i => i.id && Number(i.qty) > 0).map(i => ({ id: Number(i.id), qty: Number(i.qty), cost: Number(i.cost) || 0 }));
    if (!form.supplierId || !items.length) return setMsg({ t: __('সাপ্লায়ার ও অন্তত একটি পণ্য বাছুন'), bad: true });
    setBusy(true);
    try {
      const r = await api('/purchase-orders', { method: 'POST', body: { supplierId: Number(form.supplierId), items, note: form.note || undefined, expectedDate: form.expectedDate || undefined } });
      setMsg({ t: __('পারচেজ অর্ডার তৈরি: {0}', [r.poNumber]) }); setShowForm(false); setForm({ supplierId: '', note: '', expectedDate: '', items: [{ id: '', qty: 1, cost: '' }] }); load(0);
    } catch (e) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  };
  const setStatus = async (id, status) => {
    try { await api(`/purchase-orders/${id}/status`, { method: 'PUT', body: { status } }); openDetail(id); load(); }
    catch (e) { setMsg({ t: e.message, bad: true }); }
  };
  const receive = async id => {
    setBusy(true);
    try { const r = await api(`/purchase-orders/${id}/receive`, { method: 'POST', body: {} }); setMsg({ t: __('রিসিভ হয়েছে — মোট {0}, অবস্থা {1}', [money(r.total), tv(r.status)]) }); openDetail(id); load(); }
    catch (e) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  };
  return <div className="stack">
    <Status msg={msg} />
    <div className="card"><h3>{__('পারচেজ অর্ডার')}</h3>
      <div className="inline">
        <input placeholder={__('খুঁজুন (PO নম্বর / সাপ্লায়ার)')} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && load(0)} />
        <button onClick={() => load(0)}>{__('খুঁজুন')}</button>
        <button className="primary" onClick={() => setShowForm(s => !s)}>{__('নতুন অর্ডার')}</button>
      </div>
      {showForm && <div className="form-card" style={{ marginTop: 10 }}>
        <label>{__('সাপ্লায়ার')}<select value={form.supplierId} onChange={e => setForm({ ...form, supplierId: e.target.value })}><option value="">{__('বাছুন')}</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        {form.items.map((it, i) => <div key={i} className="inline">
          <select value={it.id} onChange={e => setForm({ ...form, items: form.items.map((v, j) => j === i ? { ...v, id: e.target.value } : v) })}><option value="">{__('পণ্য বাছুন')}</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} · {money(p.cost || p.price)}</option>)}</select>
          <input className="short" type="number" min="1" placeholder={__('পরিমাণ')} value={it.qty} onChange={e => setForm({ ...form, items: form.items.map((v, j) => j === i ? { ...v, qty: e.target.value } : v) })} />
          <input className="short" type="number" min="0" step="0.01" placeholder={__('কস্ট')} value={it.cost} onChange={e => setForm({ ...form, items: form.items.map((v, j) => j === i ? { ...v, cost: e.target.value } : v) })} />
          <button onClick={() => setForm({ ...form, items: form.items.filter((_, j) => j !== i) })}><X size={14} /></button>
        </div>)}
        <button onClick={() => setForm({ ...form, items: [...form.items, { id: '', qty: 1, cost: '' }] })}>{__('+ পণ্য যোগ করুন')}</button>
        <label>{__('নোট')}<input value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label>
        <label>{__('আসার তারিখ')}<input type="date" value={form.expectedDate} onChange={e => setForm({ ...form, expectedDate: e.target.value })} /></label>
        <button className="primary" disabled={busy} onClick={create}>{busy ? '...' : __('অর্ডার তৈরি')}</button>
      </div>}
      {!rows.length ? <p className="mut">{__('তথ্য নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('PO')}</th><th>{__('সাপ্লায়ার')}</th><th>{__('অবস্থা')}</th><th>{__('মোট')}</th><th>{__('তারিখ')}</th><th /></tr></thead><tbody>
        {rows.map(r => <tr key={r.id}><td><b>{r.po_number}</b></td><td>{r.supplier_name || '—'}</td><td>{tv(r.status)}</td><td>{money(r.total)}</td><td>{when(r.created_at)}</td><td><button onClick={() => openDetail(r.id)}>{__('বিস্তারিত')}</button></td></tr>)}
      </tbody></table></div>}
      <Pager offset={offset} total={total} onPage={o => { setOffset(o); load(o); }} />
    </div>
    {detail && <div className="card"><h3>{detail.po_number} · {tv(detail.status)}</h3>
      <p>{detail.supplier_name} {detail.supplier_phone ? `· ${detail.supplier_phone}` : ''} · {__('মোট')}: <b>{money(detail.total)}</b></p>
      <div className="scroll"><table><thead><tr><th>{__('পণ্য')}</th><th>{__('পরিমাণ')}</th><th>{__('রিসিভ')}</th><th>{__('কস্ট')}</th><th>{__('ব্যাচ')}</th><th>{__('মেয়াদ')}</th></tr></thead><tbody>
        {(detail.items || []).map(it => <tr key={it.id}><td>{it.product_name}</td><td>{it.qty}</td><td>{it.received_qty}</td><td>{money(it.cost)}</td><td>{it.batch_no || '—'}</td><td>{it.expiry_date || '—'}</td></tr>)}
      </tbody></table></div>
      <div className="inline" style={{ marginTop: 10 }}>
        {detail.status === 'draft' && <><button onClick={() => setStatus(detail.id, 'ordered')}>{__('অর্ডার করুন')}</button><button onClick={() => setStatus(detail.id, 'cancelled')}>{__('বাতিল')}</button></>}
        {detail.status === 'ordered' && <><button className="primary" disabled={busy} onClick={() => receive(detail.id)}>{__('সব রিসিভ করুন')}</button><button onClick={() => setStatus(detail.id, 'cancelled')}>{__('বাতিল')}</button></>}
        <button onClick={() => setDetail(null)}>{__('বন্ধ')}</button>
      </div>
    </div>}
  </div>;
}

// ---------------- Supplier ledger + edit ----------------
export function SupplierLedger() {
  const [suppliers, setSuppliers] = useState([]);
  const [sel, setSel] = useState('');
  const [ledger, setLedger] = useState(null);
  const [msg, setMsg] = useState(null);
  const [edit, setEdit] = useState(null);
  const [payOpen, setPayOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const loadSup = () => api('/suppliers').then(setSuppliers).catch(e => setMsg({ t: e.message, bad: true }));
  useEffect(() => { loadSup(); }, []);
  const open = id => { setSel(String(id)); api(`/suppliers/${id}/ledger`).then(setLedger).catch(e => setMsg({ t: e.message, bad: true })); };
  const saveEdit = async vals => {
    try { await api(`/suppliers/${sel}`, { method: 'PUT', body: { name: vals.name, phone: vals.phone || null, address: vals.address || null } }); setEdit(null); setMsg({ t: __('সেভ হয়েছে') }); loadSup(); open(sel); }
    catch (e) { setMsg({ t: e.message, bad: true }); }
  };
  const doPay = async vals => {
    try { await api(`/suppliers/${sel}/pay`, { method: 'POST', body: { amount: Number(vals.amount), method: vals.method || 'cash', note: vals.note || undefined } }); setPayOpen(false); setMsg({ t: __('জমা হয়েছে') }); open(sel); loadSup(); }
    catch (e) { setMsg({ t: e.message, bad: true }); }
  };
  const doDelete = async () => {
    try { await api(`/suppliers/${sel}`, { method: 'DELETE' }); setConfirmDel(false); setLedger(null); setSel(''); loadSup(); }
    catch (e) { setMsg({ t: e.message, bad: true }); setConfirmDel(false); }
  };
  return <div className="stack">
    <Status msg={msg} />
    <div className="card"><h3>{__('সাপ্লায়ার লেজার')}</h3>
      <div className="inline">
        <select value={sel} onChange={e => e.target.value && open(e.target.value)}><option value="">{__('সাপ্লায়ার বাছুন')}</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name} · {__('পাওনা')} {money(s.due)}</option>)}</select>
        {ledger && <><button onClick={() => setEdit({ name: ledger.supplier.name, phone: ledger.supplier.phone || '', address: ledger.supplier.address || '' })}>{__('এডিট')}</button>
        <button className="primary" onClick={() => setPayOpen(true)}>{__('পেমেন্ট দিন')}</button>
        <button onClick={() => setConfirmDel(true)}>{__('মুছুন')}</button></>}
      </div>
      {ledger && <>
        <p><b>{ledger.supplier.name}</b> · {ledger.supplier.phone || '—'} · {ledger.supplier.address || ''}</p>
        <div className="totals">
          <div className="tile"><small>{__('মোট কেনা')}</small><b>{money(ledger.totals.purchased)}</b></div>
          <div className="tile"><small>{__('মোট পরিশোধ')}</small><b>{money(ledger.totals.paid)}</b></div>
          <div className="tile"><small>{__('পাওনা')}</small><b>{money(ledger.totals.due)}</b></div>
        </div>
        <h4>{__('কেনা')}</h4>
        {!ledger.purchases?.length ? <p className="mut">{__('তথ্য নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('তারিখ')}</th><th>{__('মোট')}</th><th>{__('পরিশোধ')}</th><th>{__('পণ্য')}</th></tr></thead><tbody>
          {ledger.purchases.map(p => <tr key={p.id}><td>{when(p.created_at)}</td><td>{money(p.total)}</td><td>{money(p.paid)}</td><td>{(p.items || []).map(i => `${i.product_name} ×${i.qty}`).join(', ')}</td></tr>)}
        </tbody></table></div>}
        <h4>{__('পেমেন্ট')}</h4>
        {!ledger.payments?.length ? <p className="mut">{__('তথ্য নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('তারিখ')}</th><th>{__('টাকা')}</th><th>{__('মাধ্যম')}</th><th>{__('নোট')}</th><th>{__('দিয়েছেন')}</th></tr></thead><tbody>
          {ledger.payments.map(p => <tr key={p.id}><td>{when(p.created_at)}</td><td>{money(p.amount)}</td><td>{tv(p.method)}</td><td>{p.note || '—'}</td><td>{p.paid_by_name || '—'}</td></tr>)}
        </tbody></table></div>}
      </>}
    </div>
    <PromptModal open={!!edit} title={__('সাপ্লায়ার এডিট')} initial={edit || {}} submitLabel={__('সেভ')}
      fields={[{ key: 'name', label: __('নাম'), required: true }, { key: 'phone', label: __('ফোন') }, { key: 'address', label: __('ঠিকানা') }]}
      onSubmit={saveEdit} onClose={() => setEdit(null)} />
    <PromptModal open={payOpen} title={__('সাপ্লায়ার পেমেন্ট')} initial={{ method: 'cash' }} submitLabel={__('জমা দিন')}
      fields={[{ key: 'amount', label: __('টাকা'), type: 'number', required: true, min: 0 }, { key: 'method', label: __('মাধ্যম') }, { key: 'note', label: __('নোট') }]}
      onSubmit={doPay} onClose={() => setPayOpen(false)} />
    <ConfirmModal open={confirmDel} title={__('সাপ্লায়ার মুছুন')} danger confirmLabel={__('মুছুন')}
      message={__('পাওনা থাকলে বা খোলা পারচেজ অর্ডার থাকলে মোছা যাবে না।')}
      onConfirm={doDelete} onClose={() => setConfirmDel(false)} />
  </div>;
}

// ---------------- Stocktake ----------------
export function StocktakeScreen() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState(null);
  const [products, setProducts] = useState([]);
  const [msg, setMsg] = useState(null);
  const [counts, setCounts] = useState({});
  const [busy, setBusy] = useState(false);
  const load = async (off = offset) => {
    try { const { rows: r, total: t } = await apiPage(`/stocktakes?limit=${PAGE}&offset=${off}`); setRows(r); setTotal(t); }
    catch (e) { setMsg({ t: e.message, bad: true }); }
  };
  useEffect(() => { load(0); api('/products').then(setProducts).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const open = id => api(`/stocktakes/${id}`).then(d => { setDetail(d); const c = {}; (d.items || []).forEach(i => { c[i.product_id] = i.counted_qty; }); setCounts(c); }).catch(e => setMsg({ t: e.message, bad: true }));
  const create = async () => {
    try { const r = await api('/stocktakes', { method: 'POST', body: {} }); setMsg({ t: __('স্টকটেক শুরু হয়েছে') }); open(r.id); load(); }
    catch (e) { setMsg({ t: e.message, bad: true }); }
  };
  const count = async productId => {
    const qty = Number(counts[productId]);
    if (!Number.isFinite(qty) || qty < 0) return setMsg({ t: __('সঠিক পরিমাণ লিখুন'), bad: true });
    try { const r = await api(`/stocktakes/${detail.id}/count`, { method: 'POST', body: { productId: Number(productId), countedQty: qty } }); setMsg({ t: __('গোনা হয়েছে — সিস্টেম {0}, গোনা {1}', [r.systemQty, r.countedQty]) }); open(detail.id); }
    catch (e) { setMsg({ t: e.message, bad: true }); }
  };
  const complete = async () => {
    setBusy(true);
    try { const r = await api(`/stocktakes/${detail.id}/complete`, { method: 'POST', body: {} }); setMsg({ t: __('সম্পূর্ণ হয়েছে — {0}টি পণ্য সমন্বয় হয়েছে', [r.adjusted]) }); open(detail.id); load(); }
    catch (e) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  };
  return <div className="stack">
    <Status msg={msg} />
    <div className="card"><h3>{__('স্টকটেক')}</h3>
      <button className="primary" onClick={create}>{__('নতুন স্টকটেক শুরু')}</button>
      {!rows.length ? <p className="mut">{__('তথ্য নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('ID')}</th><th>{__('অবস্থা')}</th><th>{__('আইটেম')}</th><th>{__('শুরু করেছেন')}</th><th>{__('তারিখ')}</th><th /></tr></thead><tbody>
        {rows.map(r => <tr key={r.id}><td>#{r.id}</td><td>{tv(r.status)}</td><td>{r.items}</td><td>{r.started_by_name || '—'}</td><td>{when(r.created_at)}</td><td><button onClick={() => open(r.id)}>{__('খুলুন')}</button></td></tr>)}
      </tbody></table></div>}
      <Pager offset={offset} total={total} onPage={o => { setOffset(o); load(o); }} />
    </div>
    {detail && <div className="card"><h3>{__('স্টকটেক')} #{detail.id} · {tv(detail.status)}</h3>
      <p className="mut">{__('প্রতিটি পণ্যের গোনা সংখ্যা লিখে সেভ করুন। সম্পূর্ণ করলে স্টক সমন্বয় হবে।')}</p>
      <div className="scroll"><table><thead><tr><th>{__('পণ্য')}</th><th>{__('SKU')}</th><th>{__('সিস্টেম')}</th><th>{__('গোনা')}</th><th /></tr></thead><tbody>
        {(detail.items || []).map(it => <tr key={it.product_id}><td>{it.product_name}</td><td>{it.sku}</td><td>{it.system_qty}</td>
          <td><input className="short" type="number" min="0" disabled={detail.status !== 'open'} value={counts[it.product_id] ?? ''} onChange={e => setCounts({ ...counts, [it.product_id]: e.target.value })} /></td>
          <td>{detail.status === 'open' && <button onClick={() => count(it.product_id)}>{__('সেভ')}</button>}</td></tr>)}
      </tbody></table></div>
      {detail.status === 'open' && <div className="inline" style={{ marginTop: 10 }}>
        <select value="" onChange={e => { if (e.target.value) { setCounts(c => ({ ...c, [e.target.value]: '' })); setDetail(d => ({ ...d, items: [...(d.items || []), { product_id: Number(e.target.value), product_name: products.find(p => String(p.id) === e.target.value)?.name, sku: products.find(p => String(p.id) === e.target.value)?.sku, system_qty: products.find(p => String(p.id) === e.target.value)?.stock ?? 0, counted_qty: '' }] })); } }}>
          <option value="">{__('পণ্য যোগ করুন')}</option>
          {products.filter(p => !(detail.items || []).some(i => String(i.product_id) === String(p.id))).map(p => <option key={p.id} value={p.id}>{p.name} · {__('স্টক')} {p.stock}</option>)}
        </select>
        <button className="primary" disabled={busy} onClick={complete}>{__('সম্পূর্ণ করুন')}</button>
      </div>}
    </div>}
  </div>;
}

// ---------------- P1 reports: VAT / expiry / valuation / due ageing ----------------
export function P1Reports() {
  const [tab, setTab] = useState('vat');
  const [from, setFrom] = useState(dh(-29));
  const [to, setTo] = useState(dh(0));
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(false);
  const [days, setDays] = useState(30);
  const [bin, setBin] = useState('');
  const [dueType, setDueType] = useState('customer');
  const load = async () => {
    setLoading(true); setMsg(null);
    try {
      if (tab === 'vat') { setData(await api(`/reports/vat?from=${from}&to=${to}`)); setBin((await api('/vat-settings').catch(() => ({}))).bin || ''); }
      else if (tab === 'expiring') setData(await api(`/reports/expiring?days=${days}`));
      else if (tab === 'valuation') setData(await api('/reports/stock-valuation'));
      else if (tab === 'due') setData(await api(`/reports/due-ageing?type=${dueType}`));
      else if (tab === 'dead') setData(await api(`/reports/dead-stock?days=${days}`));
      else if (tab === 'fast') setData(await api(`/reports/fast-moving?from=${from}&to=${to}&limit=20`));
    } catch (e) { setMsg({ t: e.message, bad: true }); }
    setLoading(false);
  };
  useEffect(() => { load(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="stack">
    <div className="card"><h3>{__('উন্নত রিপোর্ট')}</h3>
      <div className="inline">
        {[['vat', 'মুসক (VAT)'], ['expiring', 'মেয়াদ শেষ'], ['valuation', 'স্টক ভ্যালুয়েশন'], ['due', 'বাকির এজিং'], ['dead', 'ডেড স্টক'], ['fast', 'দ্রুত বিক্রি']].map(([id, label]) => <button key={id} className={tab === id ? 'primary' : ''} onClick={() => setTab(id)}>{__(label)}</button>)}
      </div>
      {(tab === 'vat' || tab === 'fast') && <div className="inline"><input type="date" value={from} onChange={e => setFrom(e.target.value)} />{__(' থেকে ')}<input type="date" value={to} onChange={e => setTo(e.target.value)} /></div>}
      {(tab === 'expiring' || tab === 'dead') && <div className="inline"><label>{__('দিন')}<input className="short" type="number" min="1" value={days} onChange={e => setDays(e.target.value)} /></label></div>}
      {tab === 'due' && <div className="inline"><select value={dueType} onChange={e => setDueType(e.target.value)}><option value="customer">{__('কাস্টমার')}</option><option value="supplier">{__('সাপ্লায়ার')}</option></select></div>}
      <button className="primary" onClick={load}>{__('লোড করুন')}</button>
      <Status msg={msg} />
      {loading ? <p>{__('লোড হচ্ছে...')}</p> : data && tab === 'vat' && <div>
        {bin && <p><b>BIN:</b> {bin}</p>}
        <div className="totals">
          <div className="tile"><small>{__('মোট বিক্রি')}</small><b>{money(data.totalSales)}</b></div>
          <div className="tile"><small>{__('করযোগ্য')}</small><b>{money(data.taxable)}</b></div>
          <div className="tile"><small>{__('করমুক্ত')}</small><b>{money(data.exempt)}</b></div>
          <div className="tile"><small>{__('আউটপুট ভ্যাট')}</small><b>{money(data.outputVat)}</b></div>
          <div className="tile"><small>{__('এক্সচেঞ্জে ফেরত ভ্যাট')}</small><b>{money(data.exchangeReturnedVat)}</b></div>
          <div className="tile"><small>{__('নিট ভ্যাট')}</small><b>{money(data.netVat)}</b></div>
        </div>
        <div className="scroll"><table><thead><tr><th>{__('হার')}</th><th className="num">{__('বেইস')}</th><th className="num">{__('ভ্যাট')}</th></tr></thead><tbody>
          {(data.byRate || []).map((r, i) => <tr key={i}><td>{r.rate}%</td><td className="num">{money(r.base)}</td><td className="num">{money(r.vat)}</td></tr>)}
        </tbody></table></div>
      </div>}
      {data && tab === 'expiring' && <div>
        <p>{__('আগামী {0} দিনে মেয়াদ শেষ হবে', [data.days])} · {__('আজ')}: {data.today}</p>
        {!data.products?.length ? <p className="mut">{__('তথ্য নেই')}</p> : <div className="scroll"><table><thead><tr><th>{__('পণ্য')}</th><th>{__('স্টক')}</th><th>{__('ব্যাচ')}</th><th>{__('মেয়াদ')}</th><th>{__('বাকি দিন')}</th></tr></thead><tbody>
          {data.products.map(p => <tr key={p.id} style={p.daysLeft < 0 ? { color: 'var(--bad)', fontWeight: 600 } : undefined}><td>{p.name}</td><td>{p.stock}</td><td>{p.batch_no || '—'}</td><td>{p.expiry_date}</td><td>{p.daysLeft}</td></tr>)}
        </tbody></table></div>}
      </div>}
      {data && tab === 'valuation' && <div>
        <p>{__('মোট স্টক মূল্য')}: <b>{money(data.total)}</b></p>
        <div className="scroll"><table><thead><tr><th>{__('পণ্য')}</th><th>{__('SKU')}</th><th>{__('স্টক')}</th><th className="num">{__('কস্ট')}</th><th className="num">{__('মূল্য')}</th><th>{__('ব্যাচ')}</th><th>{__('মেয়াদ')}</th></tr></thead><tbody>
          {(data.products || []).map(p => <tr key={p.id}><td>{p.name}</td><td>{p.sku}</td><td>{p.stock}</td><td className="num">{money(p.cost)}</td><td className="num">{money(p.value)}</td><td>{p.batch_no || '—'}</td><td>{p.expiry_date || '—'}</td></tr>)}
        </tbody></table></div>
      </div>}
      {data && tab === 'due' && <div>
        <div className="totals">{Object.entries(data.totals || {}).map(([k, v]) => <div key={k} className="tile"><small>{k} {__('দিন')}</small><b>{money(v)}</b></div>)}</div>
        <div className="scroll"><table><thead><tr><th>{__('নাম')}</th><th>{__('ফোন')}</th><th className="num">{__('বাকি')}</th><th className="num">0-30</th><th className="num">31-60</th><th className="num">61-90</th><th className="num">90+</th></tr></thead><tbody>
          {(data.customers || data.suppliers || []).map(r => <tr key={r.id}><td>{r.name}</td><td>{r.phone || '—'}</td><td className="num">{money(r.due)}</td><td className="num">{money(r.buckets?.['0-30'])}</td><td className="num">{money(r.buckets?.['31-60'])}</td><td className="num">{money(r.buckets?.['61-90'])}</td><td className="num">{money(r.buckets?.['90+'])}</td></tr>)}
        </tbody></table></div>
      </div>}
      {data && tab === 'dead' && <div className="scroll"><table><thead><tr><th>{__('পণ্য')}</th><th>{__('স্টক')}</th><th className="num">{__('কস্ট')}</th><th className="num">{__('মূল্য')}</th></tr></thead><tbody>
        {(data || []).map(p => <tr key={p.id}><td>{p.name}</td><td>{p.stock}</td><td className="num">{money(p.cost)}</td><td className="num">{money(p.value)}</td></tr>)}
      </tbody></table></div>}
      {data && tab === 'fast' && <div className="scroll"><table><thead><tr><th>{__('পণ্য')}</th><th>{__('পরিমাণ')}</th><th className="num">{__('বিক্রি')}</th></tr></thead><tbody>
        {(Array.isArray(data) ? data : []).map((p, i) => <tr key={i}><td>{p.name}</td><td>{p.qty}</td><td className="num">{money(p.revenue)}</td></tr>)}
      </tbody></table></div>}
    </div>
  </div>;
}

// ---------------- Shift panel (moved out of the Sell toolbox into the dashboard) ----------------
export function ShiftPanel() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('open');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const tk = n => '৳' + Number(n || 0).toLocaleString('en-IN');
  const submit = async vals => {
    const amount = Number(vals.amount);
    if (!Number.isFinite(amount) || amount < 0) return setMsg({ t: __('সঠিক টাকার পরিমাণ লিখুন'), bad: true });
    setBusy(true);
    try {
      const r = await api('/shifts/' + mode, { method: 'POST', body: mode === 'open' ? { opening: amount } : { closing: amount } });
      setOpen(false);
      setMsg({ t: mode === 'open' ? __('শিফট চালু হয়েছে') : __('হিসাব অনুযায়ী {0} · গুনে পাওয়া {1} · গরমিল {2}', [tk(r.expected), tk(r.counted), tk(r.difference)]) });
    } catch (e) { setMsg({ t: e.message, bad: true }); }
    setBusy(false);
  };
  return <div className="card">
    <h4>{__('শিফট')}</h4>
    <div className="inline">
      <button onClick={() => { setMode('open'); setOpen(true); }}>{__('শিফট খুলুন')}</button>
      <button onClick={() => { setMode('close'); setOpen(true); }}>{__('শিফট বন্ধ')}</button>
    </div>
    {msg && <p role="status" className={msg.bad ? 'suberr' : 'subok'}>{msg.t}</p>}
    <PromptModal open={open} title={mode === 'open' ? __('শিফট খুলুন') : __('শিফট বন্ধ')}
      initial={{}} submitLabel={__('ঠিক আছে')}
      fields={[{ key: 'amount', label: mode === 'open' ? __('ওপেনিং ক্যাশ (৳)') : __('ড্রয়ারে এখন মোট ক্যাশ (৳)'), type: 'number', required: true, min: 0 }]}
      onSubmit={submit} onClose={() => setOpen(false)} />
    {busy && <p>{__('লোড হচ্ছে...')}</p>}
  </div>;
}
