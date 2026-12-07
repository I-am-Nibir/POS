// /super: সব দোকানের পরিচালনা। দোকানের login থেকে পুরোপুরি আলাদা token ব্যবহার করে।
import { useEffect, useState } from 'react';
import { __, srv, lang, setLang, onLangChange, day, rl } from './i18n.js';
import { Payments, Plans, Expiry } from './SuperBilling.jsx';
import { ConfirmModal } from './Modal.jsx';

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
function Panel() {
  const [shops, setShops] = useState([]), [audit, setAudit] = useState([]), [open, setOpen] = useState(null), [f, setF] = useState(EMPTY), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false), [payments, setPayments] = useState([]), [expiry, setExpiry] = useState(null), [confirmShop, setConfirmShop] = useState(null);
  const [, setLv] = useState(0); // re-render on language change (ShopUsers + SuperBilling render inside Panel, so they follow)
  useEffect(() => onLangChange(() => setLv(v => v + 1)), []);
  const say = (text, bad) => setMsg({ text, bad });
  const load = () => Promise.all([api('/shops'), api('/audit'), api('/payments')]).then(([s, a, p]) => { setShops(s); setAudit(a); setPayments(p); }).catch(e => say(e.message, true));
  useEffect(() => { load(); }, []);
  const toggle = async s => {
    try { await api(`/shops/${s.id}`, { method: 'PUT', body: { active: !s.active } }); await load(); } catch (e) { say(e.message, true); }
  };
  const create = async e => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { const r = await api('/shops', { method: 'POST', body: f }); setF(EMPTY); say(__('দোকান তৈরি হয়েছে: {0}', [r.code])); await load(); }
    catch (x) { say(x.message, true); }
    setBusy(false);
  };
  const field = (name, label, type = 'text') => <input required type={type} autoComplete={type === 'password' ? 'new-password' : 'off'} placeholder={label} value={f[name]} onChange={e => setF({ ...f, [name]: e.target.value })} />;
  return <div className="main super"><div className="page">
    <div className="superhead"><h2 className="ptitle">{__('Super Admin')}</h2><Lang /><button onClick={load}>{__('রিফ্রেশ')}</button><button onClick={() => { sessionStorage.removeItem('st'); location.reload(); }}>{__('লগআউট')}</button></div>
    {msg && <p role="status" style={{ color: msg.bad ? 'var(--bad)' : 'var(--good)', fontWeight: 600 }}>{msg.text}</p>}
    <Payments api={api} say={say} when={when} payments={payments} reload={load} />
    <h3>{__('সব দোকান')} ({shops.length})</h3>
    <div className="scroll"><table><thead><tr>{['দোকানের code', 'দোকানের নাম', 'অবস্থা', 'মেয়াদ', 'ইউজার সংখ্যা', 'পণ্য সংখ্যা', 'বিক্রি সংখ্যা', 'শেষ বিক্রি', 'তৈরি'].map(h => <th key={h}>{__(h)}</th>)}<th /></tr></thead><tbody>
      {shops.map(s => <tr key={s.id}><td><b>{s.code}</b></td><td>{s.name}</td><td style={{ color: s.active ? 'var(--good)' : 'var(--bad)' }}>{s.active ? __('চালু') : __('বন্ধ আছে')}</td><td style={{ color: s.expired ? 'var(--bad)' : undefined }}>{s.expires_at ? day(s.expires_at) : __('আজীবন')}{s.expired ? ' · ' + __('শেষ') : s.trial && s.expires_at ? ' · ' + __('ট্রায়াল') : ''}</td><td>{s.users}</td><td>{s.products}</td><td>{s.sales}</td><td>{when(s.last_sale)}</td><td>{when(s.created_at)}</td>
        <td className="acts"><button onClick={() => setOpen(open === s.id ? null : s.id)}>{__('user দেখুন')}</button> <button onClick={() => setExpiry(expiry === s.id ? null : s.id)}>{__('মেয়াদ')}</button> <button onClick={() => s.active ? setConfirmShop(s) : toggle(s)}>{s.active ? __('বন্ধ করুন') : __('চালু করুন')}</button></td></tr>)}
    <ConfirmModal open={!!confirmShop} title={__('দোকান বন্ধ করুন')} danger confirmLabel={__('বন্ধ করুন')}
      message={confirmShop ? __('{0} দোকানটি বন্ধ করবেন? ওই দোকানের কেউ ঢুকতে বা বিক্রি করতে পারবে না।', [confirmShop.name]) : ''}
      onConfirm={() => { const sh = confirmShop; setConfirmShop(null); toggle(sh); }} onClose={() => setConfirmShop(null)} />
    </tbody></table></div>
    {shops.find(s => s.id === open) && <ShopUsers key={open} shop={shops.find(s => s.id === open)} say={say} />}
    {shops.find(s => s.id === expiry) && <Expiry key={expiry} api={api} say={say} shop={shops.find(s => s.id === expiry)} reload={load} />}
    <Plans api={api} say={say} />
    <h3>{__('নতুন দোকান যোগ করুন')}</h3>
    <form className="superform" onSubmit={create}>{field('shopName', __('দোকানের নাম'))}{field('shop', __('দোকানের code'))}{field('username', __('ইউজারনেম'))}{field('password', __('পাসওয়ার্ড'), 'password')}<button disabled={busy}>{__('দোকান তৈরি করুন')}</button></form>
    <h3>{__('সাম্প্রতিক কাজ')}</h3>
    <div className="scroll"><table><thead><tr><th>{__('সময়')}</th><th>{__('কাজ')}</th><th>{__('দোকান')}</th><th /></tr></thead><tbody>
      {audit.map(a => <tr key={a.id}><td>{when(a.at)}</td><td>{a.action}</td><td>{a.shop || '—'}</td><td>{a.detail === '{}' ? '' : a.detail}</td></tr>)}
    </tbody></table></div>
  </div></div>;
}

export default function SuperAdmin() {
  const [signedIn, setSignedIn] = useState(() => !!token());
  useEffect(() => { document.title = 'Super Admin'; }, []);
  return signedIn ? <Panel /> : <Login onDone={() => setSignedIn(true)} />;
}
