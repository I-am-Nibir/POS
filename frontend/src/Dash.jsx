import {__} from './i18n.js';
import { useState, useEffect } from 'react';
import { TrendingUp, ShoppingBag, Wallet, AlertTriangle, Coins, Percent } from 'lucide-react';
import { api } from './App.jsx';
import { when } from './i18n.js';
import { dh } from './tz.js';
import { ConfirmModal } from './Modal.jsx';
import { ShiftPanel } from './P1Screens.jsx';
const tk = n => __("৳") + Math.round(Number(n || 0)).toLocaleString('en-IN');
// One card's load state: each card loads, errors and renders independently,
// so one failed API never blanks the whole dashboard.
function useCard(load) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { let live = true; load().then(d => { if (live) setData(d); }).catch(e => { if (live) setError(e.message); }); return () => { live = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, retry: () => { setError(''); setData(null); load().then(setData).catch(e => setError(e.message)); } };
}
function Skeleton({ label }) {
  return <div className="kpi skeleton" aria-busy="true"><span className="ic" style={{ background: '#94a3b8' }} /><div><small>{label}</small><b>…</b></div></div>;
}
function CardError({ label, error, retry }) {
  return <div className="kpi"><span className="ic" style={{ background: '#dc2626' }}>!</span><div><small>{label}</small><b className="err-text" style={{ fontSize: 14 }}>{error}</b><button onClick={retry}>{__('আবার চেষ্টা করুন')}</button></div></div>;
}
function DemoData() {
  const [st, setSt] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [confirmClear, setConfirmClear] = useState(false);
  const load = () => api('/demo/status').then(setSt).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);
  const run = async (path, options) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await api(path, options); location.reload(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  if (error && !st) return <div className="card"><h4>{__('ডেমো ডেটা')}</h4><p className="err-text">{error}</p></div>;
  if (!st) return <div className="card"><h4>{__('ডেমো ডেটা')}</h4><p>{__('লোড হচ্ছে...')}</p></div>;
  return <div className="card demo-card"><h4>{__('ডেমো ডেটা')} · {st.hidden ? __('লুকানো') : __('দেখানো হচ্ছে')}</h4>
    <p className="mut">{__('পরীক্ষার জন্য ৫০টি পণ্য, ১০০ জন কাস্টমার, ৫টি সাপ্লায়ার, বিক্রি ও খরচের নমুনা ডেটা।')}</p>
    <div className="demo-actions">
      <button disabled={busy || st.seeded} onClick={() => run('/demo/seed',{method:'POST'})}>{__('ডেমো ডেটা যোগ করুন')}</button>
      {st.seeded && <button disabled={busy} onClick={() => run('/demo/visibility',{method:'PUT',body:{hide:!st.hidden}})}>{st.hidden ? __('ডেমো ডেটা দেখান') : __('ডেমো ডেটা লুকান')}</button>}
      {st.seeded && <button disabled={busy} className="demo-delete" onClick={() => setConfirmClear(true)}>{__('ডেমো ডেটা মুছুন')}</button>}
    </div>
    {error && <p className="err-text">{error}</p>}
    {st.seeded && <p className="mut demo-counts">{__('পণ্য')}: {st.counts.products} · {__('কাস্টমার')}: {st.counts.customers} · {__('বিক্রি')}: {st.counts.sales} · {__('সাপ্লায়ার')}: {st.counts.suppliers} · {__('খরচ')}: {st.counts.expenses}</p>}
    <ConfirmModal open={confirmClear} title={__('ডেমো ডেটা মুছুন')} danger confirmLabel={__('মুছুন')}
      message={__('সব ডেমো ডেটা মুছে ফেলবেন?')}
      onConfirm={() => { setConfirmClear(false); run('/demo/clear', { method: 'POST' }); }} onClose={() => setConfirmClear(false)} />
  </div>;
}
function Onboarding({ onNavigate }) {
  const [st, setSt] = useState(null);
  useEffect(() => {
    Promise.allSettled([api('/products'), api('/sales?limit=1'), api('/receipt-settings'), api('/vat-settings'), api('/users')]).then(([pr, sa, rc, vt, us]) => setSt({
      products: pr.status === 'fulfilled' ? pr.value.length : 0,
      sales: sa.status === 'fulfilled' ? (Array.isArray(sa.value) ? sa.value.length : 0) : 0,
      receiptSet: rc.status === 'fulfilled' && !!(rc.value.name || rc.value.phone),
      vatSet: vt.status === 'fulfilled' && !!vt.value.enabled,
      cashiers: us.status === 'fulfilled' ? us.value.length : 0
    }));
  }, []);
  if (!st) return null;
  const items = [
    { done: st.products > 0, label: __('প্রথম পণ্য যোগ করুন'), tab: 'products', cta: __('পণ্য যোগ করুন') },
    { done: st.receiptSet, label: __('রসিদের তথ্য বসান (দোকানের নাম/ফোন)'), tab: 'receipt', cta: __('রসিদ সেট করুন') },
    { done: st.vatSet, label: __('ভ্যাট (মুসক) সেট করুন'), tab: 'vat', cta: __('ভ্যাট সেট করুন') },
    { done: st.cashiers > 1, label: __('ক্যাশিয়ার আমন্ত্রণ করুন (ইউজার যোগ)'), tab: 'users', cta: __('ইউজার যোগ করুন') },
    { done: st.sales > 0, label: __('প্রথম বিক্রি করুন'), tab: 'pos', cta: __('বিক্রি শুরু করুন') }
  ];
  const done = items.filter(i => i.done).length;
  if (done === items.length) return null;
  return <div className="card" style={{ marginBottom: 12 }}>
    <h4 style={{ margin: '0 0 4px' }}>{__('শুরু করুন — {0}/{1} সম্পন্ন', [done, items.length])}</h4>
    <p className="mut" style={{ margin: '0 0 10px' }}>{__('দোকানটি চালু করতে বাকি ধাপগুলো শেষ করুন।')}</p>
    <div style={{ display: 'grid', gap: 8 }}>
      {items.map((it, i) => <div key={i} className="li"><span>{it.done ? '✓ ' : '○ '}{it.label}</span>{!it.done && onNavigate && <button onClick={() => onNavigate(it.tab)}>{it.cta}</button>}</div>)}
    </div>
  </div>;
}
export default function Dash({ onNavigate }) {
  // Payment-method labels must be translated at render (not module level):
  // the map was frozen at import, so switching language left these in Bangla.
  const MN = {
    cash: __("ক্যাশ"),
    card: __("কার্ড"),
    bkash: __("বিকাশ"),
    nagad: __("নগদ"),
    due: __("বাকি")
  };
  const to = dh(0), m0 = to.slice(0, 8) + '01';
  const s14 = useCard(() => api(`/reports/series?group=day&from=${dh(-13)}&to=${to}`));
  const sm = useCard(() => api(`/reports/series?group=day&from=${m0}&to=${to}`));
  const det = useCard(() => api(`/reports/detail?from=${to}&to=${to}`));
  const cs = useCard(() => api('/customers'));
  const pr = useCard(() => api('/products'));
  const sales = useCard(() => api('/sales'));
  const days = Array.from({ length: 14 }, (_, i) => {
    const k = dh(i - 13);
    return (s14.data || []).find(r => r.period === k) || { period: k, revenue: 0 };
  });
  const todayFull = (s14.data || []).find(r => r.period === to) || { revenue: 0, returns: 0, cogs: 0, expenses: 0, profit: 0 };
  const today = days[13], mx = Math.max(1, ...days.map(x => x.revenue));
  const sum = k => (sm.data || []).reduce((a, r) => a + r[k], 0), pf = sum('profit');
  const due = (cs.data || []).reduce((a, c) => a + c.due, 0);
  const low = (pr.data || []).filter(p => p.stock <= p.low_stock);
  const orders = (det.data?.byMethod || []).reduce((a, m) => a + m.n, 0);
  const tm = Math.max(1, ...(det.data?.byMethod || []).map(m => m.total));
  const K = [
    [TrendingUp, __("আজকের বিক্রি"), s14.data ? tk(today.revenue) : null, '#14b8a6', s14],
    [ShoppingBag, __("আজকের অর্ডার"), det.data ? orders : null, '#3b82f6', det],
    [Wallet, __("এ মাসের বিক্রি"), sm.data ? tk(sum('revenue')) : null, '#8b5cf6', sm],
    [Percent, pf >= 0 ? __("এ মাসের নিট লাভ") : __("এ মাসের নিট ক্ষতি"), sm.data ? tk(Math.abs(pf)) : null, pf >= 0 ? '#22c55e' : '#ef4444', sm],
    [Coins, __("কাস্টমারের বাকি"), cs.data ? tk(due) : null, '#f97316', cs],
    [AlertTriangle, __("কম স্টকের পণ্য"), pr.data ? low.length : null, '#ef4444', pr]
  ];
  return <div>
    <Onboarding onNavigate={onNavigate} />
    <div className="kpis">{K.map(([I, l, v, c, card]) => {
      if (card.error) return <CardError key={l} label={l} error={card.error} retry={card.retry} />;
      if (v === null) return <Skeleton key={l} label={l} />;
      return <div key={l} className="kpi"><span className="ic" style={{ background: c }}><I size={20} /></span><div><small>{l}</small><b>{v}</b></div></div>;
    })}</div>
    {s14.data && <div className="card today-sum"><h4>{__("আজকের হিসাব")}</h4>
      <div className="sum-grid">
        <div><small>{__("বিক্রি")}</small><b>{tk(todayFull.revenue)}</b></div>
        <div><small>{__("পণ্য ফেরত")}</small><b>− {tk(todayFull.returns)}</b></div>
        <div><small>{__("পণ্যের খরচ")}</small><b>− {tk(todayFull.cogs)}</b></div>
        <div><small>{__("অন্যান্য খরচ")}</small><b>− {tk(todayFull.expenses)}</b></div>
        <div className={'sum-profit ' + (todayFull.profit >= 0 ? 'good' : 'bad')}><small>{todayFull.profit >= 0 ? __("আজকের নিট লাভ") : __("আজকের নিট ক্ষতি")}</small><b>{tk(Math.abs(todayFull.profit))}</b></div>
      </div>
      <div className="inline"><button onClick={() => onNavigate('accounts')}>{__("দৈনিক খরচ যোগ ও পুরো হিসাব দেখুন")}</button></div>
    </div>}
    <div className="g2">
      <div className="card"><h4>{__("গত ১৪ দিনের বিক্রি")}</h4>
        {s14.error ? <p className="err-text">{s14.error} <button onClick={s14.retry}>{__('আবার চেষ্টা করুন')}</button></p>
        : !s14.data ? <p className="skeleton-bar">{__('লোড হচ্ছে...')}</p>
        : <svg viewBox="0 0 600 190" width="100%" role="img" aria-label={__('গত ১৪ দিনের বিক্রি')}>
          <line x1="40" x2="40" y1="10" y2="150" stroke="currentColor" opacity="0.3" />
          <line x1="40" x2="590" y1="150" y2="150" stroke="currentColor" opacity="0.3" />
          <text x="36" y="18" fontSize="11" textAnchor="end" fill="currentColor">{tk(mx)}</text>
          <text x="36" y="82" fontSize="11" textAnchor="end" fill="currentColor">{tk(mx / 2)}</text>
          <text x="36" y="152" fontSize="11" textAnchor="end" fill="currentColor">0</text>
          {days.map((x, i) => {
            const h = x.revenue / mx * 120;
            return <g key={x.period}>
              <rect x={i * 40 + 48} y={150 - h} width="24" height={h || 1} rx="3" fill="#14b8a6"><title>{x.period}: {tk(x.revenue)}</title></rect>
              {x.revenue > 0 && <text x={i * 40 + 60} y={Math.max(12, 146 - h)} fontSize="11" textAnchor="middle" fill="currentColor">{Math.round(x.revenue)}</text>}
              <text x={i * 40 + 60} y="166" fontSize="11" textAnchor="middle" fill="currentColor">{x.period.slice(8)}</text>
            </g>;
          })}
        </svg>}
      </div>
      <div className="card"><h4>{__("আজকের পেমেন্ট পদ্ধতি")}</h4>
        {det.error ? <p className="err-text">{det.error} <button onClick={det.retry}>{__('আবার চেষ্টা করুন')}</button></p>
        : !det.data ? <p>{__('লোড হচ্ছে...')}</p>
        : <>{!det.data.byMethod.length && <p className="mut">{__("আজ এখনো বিক্রি নেই")}</p>}{det.data.byMethod.map(m => <div key={m.method} style={{ marginBottom: 10 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{MN[m.method] || m.method} ({m.n})</span><b>{tk(m.total)}</b></div><div className="bar"><i style={{ width: m.total / tm * 100 + '%' }} /></div></div>)}</>}
      </div>
    </div>
    <div className="g3">
      <div className="card"><h4>{__("আজকের সেরা পণ্য")}</h4>
        {det.error ? <p className="err-text">{det.error}</p> : !det.data ? <p>{__('লোড হচ্ছে...')}</p> : <>{!det.data.top.length && <p className="mut">{__("তথ্য নেই")}</p>}{det.data.top.slice(0, 6).map((t, i) => <div key={i} className="li"><span>{t.name} {t.size} {t.color}</span><b>{t.qty}{__(" পিস")}</b></div>)}</>}
      </div>
      <div className="card"><h4>{__("কম স্টক")}</h4>
        {pr.error ? <p className="err-text">{pr.error}</p> : !pr.data ? <p>{__('লোড হচ্ছে...')}</p> : <>{!low.length && <p className="mut">{__("সব পণ্যের স্টক ঠিক আছে")}</p>}{low.slice(0, 8).map(p => <div key={p.id} className="li"><span>{p.name} {p.size} {p.color}</span><b className="err-text">{p.stock}</b></div>)}</>}
      </div>
      <div className="card"><h4>{__("সাম্প্রতিক বিক্রি")}</h4>
        {sales.error ? <p className="err-text">{sales.error}</p> : !sales.data ? <p>{__('লোড হচ্ছে...')}</p> : <>{!sales.data.length && <p className="mut">{__("তথ্য নেই")}</p>}{sales.data.slice(0, 8).map(s => <div key={s.id} className="li"><span>{s.invoice}<br /><small className="mut">{when(s.created_at)} · {MN[s.method] || s.method}</small></span><b style={{ textDecoration: s.status === 'refunded' ? 'line-through' : 'none' }}>{tk(s.total)}</b></div>)}</>}
      </div>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }} className="dash-foot">
      <ShiftPanel />
      <DemoData />
    </div>
  </div>;
}
