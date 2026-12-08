// /super: সব দোকানের পরিচালনা। দোকানের login থেকে পুরোপুরি আলাদা token ব্যবহার করে।
import { useEffect, useState } from 'react';
import { __, srv, lang, setLang, onLangChange, day, rl } from './i18n.js';
import { Payments, Plans, Expiry } from './SuperBilling.jsx';
import { ConfirmModal } from './Modal.jsx';
import { LayoutDashboard, Store, PlusCircle, CreditCard, Tags, Wallet, ScrollText, LogOut, RefreshCw, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';

const token = () => sessionStorage.getItem('st');
async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch('/api/super' + path, {
    method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: body && JSON.stringify(body)
  }).catch(() => { throw new Error(__('সার্ভারের সাথে যোগাযোগ করা যায়নি')); });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && token()) { sessionStorage.removeItem('st'); location.reload(); }
    throw new Error(srv(j.error || 'HTTP ' + r.status));
  }
  return j;
}
// দোকানের বিক্রির সময় database-এ UTC হিসেবে zone ছাড়া থাকে
const when = v => v ? new Date(/Z|[+-]\d\d:?\d\d$/.test(v) ? v : v.replace(' ', 'T') + 'Z').toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' }) : '—';

const Lang = () => <div className="lsw"><button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>বাংলা</button><button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button></div>;

function Login({ onDone }) {
  const [f, setF] = useState({ username: '', password: '' }), [error, setError] = useState(''), [enabled, setEnabled] = useState(true);
  const [, setLv] = useState(0); // re-render on language change (App.jsx does the same); otherwise __() strings stay in the old language
  useEffect(() => onLangChange(() => setLv(v => v + 1)), []);
  useEffect(() => { api('/status').then(s => setEnabled(s.enabled)).catch(e => setError(e.message)); }, []);
  const submit = async e => {
    e.preventDefault(); setError('');
    try { sessionStorage.setItem('st', (await api('/login', { method: 'POST', body: f })).token); onDone(); }
    catch (x) { setError(x.message); }
  };
  return <div className="auth"><div style={{ position: 'fixed', top: 16, right: 16 }}><Lang /></div><form className="authc" onSubmit={submit}><h3>{__('Super Admin')}</h3>
    {!enabled && <p>{__('এই server-এ Super Admin চালু করা নেই।')}</p>}
    <input autoFocus placeholder={__('ইউজারনেম')} value={f.username} onChange={e => setF({ ...f, username: e.target.value })} />
    <input type="password" placeholder={__('পাসওয়ার্ড')} value={f.password} onChange={e => setF({ ...f, password: e.target.value })} />
    <button disabled={!enabled}>{__('প্রবেশ')}</button><span style={{ color: '#fca5a5' }}>{error}</span></form></div>;
}

function ShopUsers({ shop, say }) {
  const [users, setUsers] = useState([]), [pass, setPass] = useState({}), [confirmUser, setConfirmUser] = useState(null);
  useEffect(() => { api(`/shops/${shop.id}/users`).then(setUsers).catch(e => say(e.message, true)); }, [shop.id]);
  const reset = async u => {
    try {
      await api(`/shops/${shop.id}/users/${u.id}/password`, { method: 'POST', body: { password: pass[u.id] || '' } });
      setPass({ ...pass, [u.id]: '' }); setUsers(await api(`/shops/${shop.id}/users`)); say(__('{0}-এর পাসওয়ার্ড বদলেছে', [u.username]));
    } catch (e) { say(e.message, true); }
  };
  return <><h4>{shop.name} ({shop.code})</h4><table><thead><tr><th>{__('ইউজারনেম')}</th><th>{__('ভূমিকা')}</th><th>{__('অবস্থা')}</th><th>{__('পাসওয়ার্ড বদলান')}</th></tr></thead><tbody>
    {users.map(u => <tr key={u.id}><td>{u.username}</td><td>{rl(u.role)}</td><td>{u.active ? __('চালু') : __('বন্ধ আছে')}</td>
      <td><input type="password" autoComplete="new-password" placeholder={__('নতুন পাসওয়ার্ড (৮+ অক্ষর)')} value={pass[u.id] || ''} onChange={e => setPass({ ...pass, [u.id]: e.target.value })} />{' '}
        <button disabled={(pass[u.id] || '').length < 8} onClick={() => setConfirmUser(u)}>{__('পাসওয়ার্ড বদলান')}</button></td></tr>)}
  </tbody></table>
  <ConfirmModal open={!!confirmUser} title={__('পাসওয়ার্ড বদলান')} confirmLabel={__('বদলান')}
    message={confirmUser ? __('{0}-এর পাসওয়ার্ড বদলাবেন?', [`${shop.code} / ${confirmUser.username}`]) : ''}
    onConfirm={() => { const u = confirmUser; setConfirmUser(null); reset(u); }} onClose={() => setConfirmUser(null)} /></>;
}

const EMPTY = { shop: '', shopName: '', username: '', password: '' };
const soon = s => s.expires_at && !s.expired && (new Date(s.expires_at) - Date.now()) / 86400000 <= 7;

// ---- আলাদা পেজ ----
function Home({ shops, payments, audit, go, openShop }) {
  const waiting = payments.filter(p => p.status === 'pending');
  const kp = [[Store, __('মোট দোকান'), shops.length, '#3b82f6'], [CheckCircle2, __('চালু দোকান'), shops.filter(s => s.active && !s.expired).length, '#22c55e'],
    [Clock, __('ট্রায়ালে'), shops.filter(s => s.trial && !s.expired).length, '#8b5cf6'], [AlertTriangle, __('মেয়াদ শেষ'), shops.filter(s => s.expired).length, '#ef4444'],
    [Wallet, __('পেমেন্ট অপেক্ষায়'), waiting.length, '#f97316']];
  const exp = shops.filter(soon);
  return <div className="stack">
    <div className="kpis">{kp.map(([I, l, v, c]) => <div key={l} className="kpi"><span className="ic" style={{ background: c }}><I size={20} /></span><div><small>{l}</small><b>{v}</b></div></div>)}</div>
    <div className="g2">
      <div className="card"><h4>{__('অনুমোদনের অপেক্ষায় পেমেন্ট')}</h4>
        {!waiting.length ? <p className="mut">{__('কোনো পেমেন্ট অপেক্ষায় নেই')}</p> : waiting.slice(0, 5).map(p => <p key={p.id}><b>{p.shop}</b> · {__('৳')}{Number(p.amount).toLocaleString('en-IN')} · {p.plan_name}</p>)}
        <button className="primary" onClick={() => go('pay')}>{__('পেমেন্ট পেজে যান')}</button></div>
      <div className="card"><h4>{__('৭ দিনের মধ্যে মেয়াদ শেষ হবে')}</h4>
        {!exp.length ? <p className="mut">{__('তথ্য নেই')}</p> : exp.map(s => <p key={s.id}><a className="lnk2" onClick={() => openShop(s.id)}><b>{s.name}</b></a> ({s.code}) · {day(s.expires_at)}</p>)}</div>
    </div>
    <div className="card"><h4>{__('সাম্প্রতিক কাজ')}</h4>
      {!audit.length ? <p className="mut">{__('তথ্য নেই')}</p> : audit.slice(0, 6).map(a => <p key={a.id}>{when(a.at)} · {a.action} · {a.shop || '—'}</p>)}
      <button onClick={() => go('log')}>{__('সব দেখুন')}</button></div>
  </div>;
}

function Shops({ shops, openShop }) {
  const [q, setQ] = useState('');
  const list = shops.filter(s => !q.trim() || [s.code, s.name].some(v => String(v || '').toLowerCase().includes(q.trim().toLowerCase())));
  return <div className="card"><h3>{__('সব দোকান')} ({shops.length})</h3>
    <input aria-label={__('খুঁজুন')} placeholder={__('দোকানের নাম বা code দিয়ে খুঁজুন')} value={q} onChange={e => setQ(e.target.value)} />
    <div className="scroll"><table><thead><tr>{['দোকানের code', 'দোকানের নাম', 'অবস্থা', 'মেয়াদ', 'বিক্রি সংখ্যা', 'শেষ বিক্রি'].map(h => <th key={h}>{__(h)}</th>)}</tr></thead><tbody>
      {list.map(s => <tr key={s.id} className="clickrow" tabIndex={0} onClick={() => openShop(s.id)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openShop(s.id))}>
        <td><b>{s.code}</b></td><td>{s.name}</td>
        <td style={{ color: s.active ? 'var(--good)' : 'var(--bad)' }}>{s.active ? __('চালু') : __('বন্ধ আছে')}</td>
        <td style={{ color: s.expired ? 'var(--bad)' : undefined }}>{s.expires_at ? day(s.expires_at) : __('আজীবন')}{s.expired ? ' · ' + __('শেষ') : s.trial && s.expires_at ? ' · ' + __('ট্রায়াল') : ''}</td>
        <td>{s.sales}</td><td>{when(s.last_sale)}</td></tr>)}
    </tbody></table></div>
    {!list.length && <p className="mut">{__('কিছু মেলেনি')}</p>}</div>;
}

function ShopDetail({ shop, back, say, reload, toggle }) {
  const [confirmShop, setConfirmShop] = useState(null);
  return <div className="stack">
    <div className="card"><div className="inline"><button onClick={back}>← {__('সব দোকান')}</button><h3 style={{ margin: 0 }}>{shop.name} ({shop.code})</h3></div>
      <div className="totals">
        <div className="tile"><small>{__('অবস্থা')}</small><b style={{ color: shop.active ? 'var(--good)' : 'var(--bad)' }}>{shop.active ? __('চালু') : __('বন্ধ আছে')}</b></div>
        <div className="tile"><small>{__('মেয়াদ')}</small><b>{shop.expires_at ? day(shop.expires_at) : __('আজীবন')}</b></div>
        <div className="tile"><small>{__('ইউজার সংখ্যা')}</small><b>{shop.users}</b></div>
        <div className="tile"><small>{__('পণ্য সংখ্যা')}</small><b>{shop.products}</b></div>
        <div className="tile"><small>{__('বিক্রি সংখ্যা')}</small><b>{shop.sales}</b></div>
        <div className="tile"><small>{__('শেষ বিক্রি')}</small><b>{when(shop.last_sale)}</b></div>
      </div>
      <p className="mut">{__('তৈরি')}: {when(shop.created_at)}</p>
      <button className={shop.active ? 'danger' : 'primary'} onClick={() => shop.active ? setConfirmShop(shop) : toggle(shop)}>{shop.active ? __('দোকান বন্ধ করুন') : __('দোকান চালু করুন')}</button>
    </div>
    <div className="card"><Expiry key={'e' + shop.id} api={api} say={say} shop={shop} reload={reload} /></div>
    <div className="card"><ShopUsers key={'u' + shop.id} shop={shop} say={say} /></div>
    <ConfirmModal open={!!confirmShop} title={__('দোকান বন্ধ করুন')} danger confirmLabel={__('বন্ধ করুন')}
      message={confirmShop ? __('{0} দোকানটি বন্ধ করবেন? ওই দোকানের কেউ ঢুকতে বা বিক্রি করতে পারবে না।', [confirmShop.name]) : ''}
      onConfirm={() => { const sh = confirmShop; setConfirmShop(null); toggle(sh); }} onClose={() => setConfirmShop(null)} />
  </div>;
}

function NewShop({ say, reload, go }) {
  const [f, setF] = useState(EMPTY), [busy, setBusy] = useState(false);
  const create = async e => {
    e.preventDefault(); setBusy(true);
    try { const r = await api('/shops', { method: 'POST', body: f }); setF(EMPTY); say(__('দোকান তৈরি হয়েছে: {0}', [r.code])); await reload(); go('shops'); }
    catch (x) { say(x.message, true); }
    setBusy(false);
  };
  const field = (name, label, type = 'text') => <input required type={type} autoComplete={type === 'password' ? 'new-password' : 'off'} placeholder={label} aria-label={label} value={f[name]} onChange={e => setF({ ...f, [name]: e.target.value })} />;
  return <div className="card"><h3>{__('নতুন দোকান যোগ করুন')}</h3>
    <form className="superform" onSubmit={create}>{field('shopName', __('দোকানের নাম'))}{field('shop', __('দোকানের code'))}{field('username', __('ইউজারনেম'))}{field('password', __('পাসওয়ার্ড (৮+ অক্ষর)'), 'password')}<button disabled={busy}>{__('দোকান তৈরি করুন')}</button></form>
    <p className="mut">{__('দোকান তৈরির পর এই code, ইউজারনেম ও পাসওয়ার্ড দিয়ে দোকানের মালিক লগইন করবেন।')}</p></div>;
}

function Log({ audit }) {
  return <div className="card"><h3>{__('সাম্প্রতিক কাজ')}</h3><div className="scroll"><table><thead><tr><th>{__('সময়')}</th><th>{__('কাজ')}</th><th>{__('দোকান')}</th><th /></tr></thead><tbody>
    {audit.map(a => <tr key={a.id}><td>{when(a.at)}</td><td>{a.action}</td><td>{a.shop || '—'}</td><td>{a.detail === '{}' ? '' : a.detail}</td></tr>)}
  </tbody></table></div></div>;
}

function Panel() {
  const [shops, setShops] = useState([]), [audit, setAudit] = useState([]), [payments, setPayments] = useState([]), [msg, setMsg] = useState(null);
  const [tab, setTab] = useState('home'), [shopId, setShopId] = useState(null);
  const [, setLv] = useState(0);
  useEffect(() => onLangChange(() => setLv(v => v + 1)), []);
  const say = (text, bad) => setMsg({ text, bad });
  const load = () => Promise.all([api('/shops'), api('/audit'), api('/payments')]).then(([s, a, p]) => { setShops(s); setAudit(a); setPayments(p); }).catch(e => say(e.message, true));
  useEffect(() => { load(); }, []);
  const go = t => { setTab(t); setShopId(null); setMsg(null); };
  const openShop = id => { setTab('shops'); setShopId(id); setMsg(null); };
  const toggle = async s => { try { await api(`/shops/${s.id}`, { method: 'PUT', body: { active: !s.active } }); await load(); } catch (e) { say(e.message, true); } };
  const waiting = payments.filter(p => p.status === 'pending').length;
  const NAV = [['home', LayoutDashboard, __('ওভারভিউ')], ['shops', Store, __('দোকান')], ['new', PlusCircle, __('নতুন দোকান')], ['pay', CreditCard, __('পেমেন্ট'), waiting], ['plans', Tags, __('Plan')], ['billing', Wallet, __('টাকা নেওয়ার নম্বর')], ['log', ScrollText, __('সাম্প্রতিক কাজ')]];
  const shop = shops.find(s => s.id === shopId);
  const title = (NAV.find(n => n[0] === tab) || [])[2];
  return <div className="shell super">
    <aside className="aside"><div className="brand">Super Admin</div>
      {NAV.map(([id, I, label, n]) => <button key={id} className={tab === id ? 'on' : ''} title={label} onClick={() => go(id)}><span className="nav-icon"><I size={18} strokeWidth={2.1} /></span><span>{label}</span>{!!n && <span className="badge">{n}</span>}</button>)}
      <div style={{ flex: 1 }} /><Lang /><button onClick={load} title={__('রিফ্রেশ')}><RefreshCw size={18} /><span>{__('রিফ্রেশ')}</span></button>
      <button onClick={() => { sessionStorage.removeItem('st'); location.reload(); }} title={__('লগআউট')}><LogOut size={18} /><span>{__('লগআউট')}</span></button></aside>
    <main className="main"><div className="page">
      <h2 className="ptitle">{tab === 'shops' && shop ? shop.name : title}</h2>
      {msg && <p role="status" style={{ color: msg.bad ? 'var(--bad)' : 'var(--good)', fontWeight: 600 }}>{msg.text}</p>}
      {tab === 'home' && <Home shops={shops} payments={payments} audit={audit} go={go} openShop={openShop} />}
      {tab === 'shops' && (shop ? <ShopDetail key={shop.id} shop={shop} back={() => setShopId(null)} say={say} reload={load} toggle={toggle} /> : <Shops shops={shops} openShop={openShop} />)}
      {tab === 'new' && <NewShop say={say} reload={load} go={go} />}
      {tab === 'pay' && <div className="card"><Payments api={api} say={say} when={when} payments={payments} reload={load} /></div>}
      {tab === 'plans' && <div className="card"><Plans api={api} say={say} part="plans" /></div>}
      {tab === 'billing' && <div className="card"><Plans api={api} say={say} part="billing" /></div>}
      {tab === 'log' && <Log audit={audit} />}
    </div></main>
  </div>;
}

export default function SuperAdmin() {
  const [signedIn, setSignedIn] = useState(() => !!token());
  useEffect(() => { document.title = 'Super Admin'; }, []);
  return signedIn ? <Panel /> : <Login onDone={() => setSignedIn(true)} />;
}
