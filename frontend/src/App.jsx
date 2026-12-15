import {__} from './i18n.js';
import { rl, tv, srv, lang, setLang, onLangChange } from './i18n.js';
import { adoptOldStorage } from './store.js';
import { useState, useEffect } from 'react';
import { receipt } from './receipt.js';
import { ShoppingCart, Package, Users as UsersIcon, Boxes, Wallet, Tag, Printer, BarChart3, ShieldCheck, LogOut, LayoutDashboard, Moon, Sun, ArrowLeftRight, Trophy, ChevronDown, UserRound, CreditCard, Coins, Percent, FileText, ClipboardList, ClipboardCheck, PieChart, BookOpen, Type, Settings } from 'lucide-react';
import { Customers, Stock, Finance } from './Extra.jsx';
import SellPOS from './Sell.jsx';
import Dash from './Dash.jsx';
import ReceiptSettings from './ReceiptSettings.jsx';
import LoyaltySettings from './LoyaltySettings.jsx';
import RoundingSettings from './RoundingSettings.jsx';
import VatSettings from './VatSettings.jsx';
import Exchange from './Exchange.jsx';
import Subscription, { subText } from './Subscription.jsx';
import { saveSub } from './offline.js';
import { ProductsPro, Promos, Labels, Reports, Users, CameraScan } from './Extra2.jsx';
import DueHub from './Due.jsx';
import { AuditLog, CustomerDetail, PurchaseOrders, SupplierLedger, StocktakeScreen, P1Reports } from './P1Screens.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
const S = {
    font: 'system-ui,sans-serif'
  },
  card = {
    border: '1px solid var(--bd, #ddd)',
    borderRadius: 8,
    padding: 12
  },
  btn = {
    padding: '8px 14px',
    borderRadius: 6,
    border: '1px solid #0f766e',
    background: '#0f766e',
    color: '#fff',
    cursor: 'pointer'
  };
const tok = () => sessionStorage.getItem('t');
adoptOldStorage();
export async function api(p, o = {}) {
  const r = await fetch('/api' + p, {
    ...o,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + tok()
    },
    body: o.body && JSON.stringify(o.body)
  }).catch(() => {
    throw new TypeError(__("সার্ভারের সাথে যোগাযোগ করা যায়নি"));
  });
  const raw = await r.text();
  let j;
  try { j = raw ? JSON.parse(raw) : {}; }
  catch {
    const hint = raw.trim().startsWith('<!DOCTYPE') || raw.trim().startsWith('<html')
      ? 'Server returned an HTML page instead of API JSON. Check that the latest backend is deployed and that /api requests reach the backend.'
      : 'Server returned an invalid response.';
    throw new Error(hint + ' (HTTP ' + r.status + ')');
  }
  if (!r.ok) {
    if (r.status === 401 && tok()) {
      sessionStorage.clear();
      location.reload();
    }
    if (r.status === 402) dispatchEvent(new Event('sub-expired'));
    throw Object.assign(new Error(srv(j.error || ('HTTP ' + r.status))), { status: r.status });
  }
  return j;
}
// Same as api() but returns {rows, total} using the X-Total-Count header,
// for server-side paginated lists (audit, purchase orders, stocktakes, sales).
export async function apiPage(p, o = {}) {
  const r = await fetch('/api' + p, {
    ...o,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok() },
    body: o.body && JSON.stringify(o.body)
  }).catch(() => { throw new TypeError(__("সার্ভারের সাথে যোগাযোগ করা যায়নি")); });
  const raw = await r.text();
  let j;
  try { j = raw ? JSON.parse(raw) : {}; } catch { throw new Error('Server returned an invalid response. (HTTP ' + r.status + ')'); }
  if (!r.ok) {
    if (r.status === 401 && tok()) { sessionStorage.clear(); location.reload(); }
    if (r.status === 402) dispatchEvent(new Event('sub-expired'));
    throw Object.assign(new Error(srv(j.error || ('HTTP ' + r.status))), { status: r.status });
  }
  return { rows: Array.isArray(j) ? j : (j.rows || []), total: Number(r.headers.get('X-Total-Count') || (Array.isArray(j) ? j.length : 0)) };
}
export default function App() {
  const [user, setUser] = useState(() => JSON.parse(sessionStorage.getItem('u') || 'null'));
  const [tab, setTab] = useState(() => {
    const u = JSON.parse(sessionStorage.getItem('u') || 'null');
    return u && u.role !== 'cashier' ? 'dash' : 'pos';
  });
  const [dark, setDark] = useState(() => localStorage.getItem('dashTheme') === 'dark');
  const [, setLangVersion] = useState(0);
  const [fontSize, setFontSize] = useState(() => localStorage.getItem('fontSize') === 'large' ? 'large' : 'normal');
  const [custDetailId, setCustDetailId] = useState(null);
  useEffect(() => onLangChange(() => setLangVersion(v => v + 1)), []);
  const [expanded, setExpanded] = useState(() => ({ finance: ['accounts','exchange'].includes(tab), customers: ['cust','due','loyalty'].includes(tab), stock: ['po','ledger','stocktake'].includes(tab), reports: ['rep2','p1rep'].includes(tab), admin: ['audit','receipt','vat','rounding','users'].includes(tab) }));
  // v15.3: navigating to a child tab from anywhere (e.g. Dash shortcuts) opens its parent group
  const GROUP_TABS = { customers:['cust','due','loyalty'], stock:['po','ledger','stocktake'], finance:['accounts','exchange'], reports:['rep2','p1rep'], admin:['audit','receipt','vat','rounding','users'] };
  useEffect(() => { const g = Object.keys(GROUP_TABS).find(k => GROUP_TABS[k].includes(tab)); if (g) setExpanded(x => x[g] ? x : ({ ...x, [g]: true })); }, [tab]);
  const [sub, setSub] = useState(null);
  const gotSub = s => { saveSub(s); setSub(s); };
  useEffect(() => {
    if (!user) { setSub(null); return; }
    const check = () => api('/subscription').then(gotSub).catch(() => {});
    check();
    const timer = setInterval(check, 5 * 60e3);
    addEventListener('sub-expired', check);
    return () => { clearInterval(timer); removeEventListener('sub-expired', check); };
  }, [user, tab]);
  if (!user) return <Auth onLogin={u => {
    setUser(u);
    setTab(u.role !== 'cashier' ? 'dash' : 'pos');
  }} />;
  const mgr = user.role !== 'cashier';
  const NAV = [
    { id:'dash', label:__("ড্যাশবোর্ড"), icon:LayoutDashboard, show:mgr },
    { id:'pos', label:__("বিক্রি"), icon:ShoppingCart, show:true },
    { id:'products', label:__("পণ্য"), icon:Package, show:mgr },
    { id:'customers', label:__("কাস্টমার"), icon:UsersIcon, show:true, children:[{id:'cust',label:__("কাস্টমার তালিকা"),icon:UserRound,show:true},{id:'due',label:__("বাকি খাতা"),icon:Wallet,show:mgr},{id:'loyalty',label:__("রিওয়ার্ড পয়েন্ট"),icon:Trophy,show:user.role==='admin'}] },
    { id:'stock', label:__("স্টক/সাপ্লায়ার"), icon:Boxes, show:mgr, children:[{id:'po',label:__("পারচেজ অর্ডার"),icon:ClipboardList,show:mgr},{id:'ledger',label:__("সাপ্লায়ার লেজার"),icon:BookOpen,show:mgr},{id:'stocktake',label:__("স্টকটেক"),icon:ClipboardCheck,show:mgr}] },
    { id:'reports', label:__("রিপোর্ট"), icon:BarChart3, show:mgr, children:[{id:'rep2',label:__("সাধারণ রিপোর্ট"),icon:BarChart3,show:mgr},{id:'p1rep',label:__("উন্নত রিপোর্ট"),icon:PieChart,show:mgr}] },
    { id:'finance', label:__("হিসাব"), icon:Wallet, show:mgr, children:[{id:'accounts',label:__("দৈনিক হিসাব (বিক্রি-লাভ-খরচ)"),icon:CreditCard,show:mgr},{id:'exchange',label:__("পণ্য বদল"),icon:ArrowLeftRight,show:mgr}] },
    { id:'promo', label:__("কুপন/গিফট"), icon:Tag, show:mgr },
    { id:'labels', label:__("লেবেল"), icon:Printer, show:mgr },
    { id:'admin', label:__("অ্যাডমিন প্যানেল"), icon:Settings, show:user.role==='admin', children:[{id:'audit',label:__("অডিট লগ"),icon:FileText,show:user.role==='admin'},{id:'receipt',label:__("রসিদের সেটিং"),icon:Printer,show:user.role==='admin'},{id:'vat',label:__("ভ্যাট"),icon:Percent,show:user.role==='admin'},{id:'rounding',label:__("রাউন্ডিং"),icon:Coins,show:user.role==='admin'},{id:'users',label:__("ইউজার"),icon:ShieldCheck,show:user.role==='admin'}] },
    { id:'sub', label:__("সাবস্ক্রিপশন"), icon:CreditCard, show:user.role==='admin' }
  ];
  const allNav = NAV.flatMap(n => [n,...(n.children||[])]);
  const label = (allNav.find(n => n.id === tab) || {}).label;
  const renderNavItem = (item, nested=false) => <button key={item.id} className={(tab===item.id?'on ':'')+(nested?'nav-subitem':'')} title={item.label} onClick={()=>setTab(item.id)}><span className="nav-icon"><item.icon size={18} strokeWidth={2.1}/></span><span>{item.label}</span></button>;
  // মেয়াদ শেষ বা ৩ দিনের কম থাকলে সবাই দেখে; trial চলাকালে admin সবসময় দেখে
  const warn = sub && sub.expiresAt && tab !== 'sub' && (sub.expired || sub.daysLeft <= 3 || (sub.trial && user.role === 'admin'));
  return <div className={'shell' + (tab === 'pos' ? ' posmode' : '') + (fontSize === 'large' ? ' font-large' : '')}>
  <aside className={'aside' + (tab === 'pos' && NAV.some(n => n.children && expanded[n.id]) ? ' wide' : '')}><div className="brand">{tab === 'pos' ? 'D' : 'Dokan POS'}</div>
   {NAV.filter(n=>n.show).map(item=>item.children ? <div className="nav-group" key={item.id}><button className={'nav-parent '+(item.children.some(c=>c.id===tab)?'on':'')} title={item.label} onClick={()=>setExpanded(x=>({...x,[item.id]:!x[item.id]}))}><span className="nav-icon"><item.icon size={18} strokeWidth={2.1}/></span><span>{item.label}</span><ChevronDown className={'nav-chevron '+(expanded[item.id]?'open':'')} size={15}/></button>{expanded[item.id]&&<div className="nav-children">{item.children.filter(c=>c.show).map(c=>renderNavItem(c,true))}</div>}</div> : renderNavItem(item))}
   <div style={{
        flex: 1
      }} /><div className="who"><span>{user.shop?.name} ({user.shop?.code})<br />{user.username} · {rl(user.role)}</span></div>
   <LangSwitch /><button title={__("থিম")} onClick={() => {
        localStorage.setItem('dashTheme', dark ? 'light' : 'dark');
        setDark(!dark);
      }}>{dark ? <Sun size={18} /> : <Moon size={18} />}<span>{dark ? __("লাইট থিম") : __("ডার্ক থিম")}</span></button>
   <button title={__("ফন্টের আকার")} onClick={() => { const next = fontSize === 'large' ? 'normal' : 'large'; localStorage.setItem('fontSize', next); setFontSize(next); }}><Type size={18} /><span>{fontSize === 'large' ? __("ছোট ফন্ট") : __("বড় ফন্ট")}</span></button>
   <button title={__("লগআউট")} onClick={() => {
        sessionStorage.clear();
        setUser(null);
      }}><LogOut size={18} /><span>{__("লগআউট")}</span></button></aside>
  <main className={'main' + (dark ? ' dark' : '')}><ErrorBoundary>{warn && <div role="status" className={'subbar' + (sub.expired ? ' bad' : '')}><span>{subText(sub)}</span>{user.role === 'admin' && <button type="button" onClick={() => setTab('sub')}>{__("বিস্তারিত")}</button>}</div>}{tab === 'pos' ? <SellPOS onExchange={() => setTab('exchange')} dark={dark} onToggleTheme={() => { localStorage.setItem('dashTheme', dark ? 'light' : 'dark'); setDark(!dark); }} /> : <><h2 className="ptitle">{label}</h2><div className="page">
   {tab === 'dash' && <Dash onNavigate={setTab} />}{tab === 'products' && <ProductsPro />}{tab === 'promo' && <Promos />}{tab === 'labels' && <Labels />}{tab === 'rep2' && <Reports />}{tab === 'users' && <Users />}{tab === 'receipt' && <ReceiptSettings />}{tab === 'vat' && <VatSettings />}{tab === 'loyalty' && <LoyaltySettings />}{tab === 'cust' && (custDetailId ? <CustomerDetail customerId={custDetailId} onBack={() => setCustDetailId(null)} onOpenCustomers={() => setCustDetailId(null)} /> : <Customers onDetail={setCustDetailId} />)}{tab === 'due' && <DueHub onDetail={id => { setCustDetailId(id); setTab('cust'); }} />}{tab === 'stock' && <Stock />}{tab === 'accounts' && <Finance />}{tab === 'exchange' && <Exchange />}{tab === 'rounding' && <RoundingSettings />}{tab === 'audit' && <AuditLog />}{tab === 'po' && <PurchaseOrders />}{tab === 'ledger' && <SupplierLedger />}{tab === 'stocktake' && <StocktakeScreen />}{tab === 'p1rep' && <P1Reports />}{tab === 'sub' && <Subscription onChange={gotSub} />}</div></>}</ErrorBoundary></main></div>;
}
const lastShop = () => { try { return localStorage.getItem('lastShop') || ''; } catch { return ''; } };
function LangSwitch({
  style
}) {
  return <div className="lsw" style={style}><button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>{__("বাংলা")}</button><button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button></div>;
}
function Auth({
  onLogin
}) {
  const [st, setSt] = useState(null);
  const [f, setF] = useState(() => ({
    shop: lastShop(),
    shopName: '',
    username: '',
    password: '',
    confirm: '',
    key: ''
  }));
  const [e, setE] = useState('');
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    fetch('/api/setup/status').then(r => r.json()).then(setSt).catch(() => setSt({
      needed: false
    }));
  }, []);
  const done = r => {
    sessionStorage.setItem('t', r.token);
    sessionStorage.setItem('u', JSON.stringify(r.user));
    try { localStorage.setItem('lastShop', r.user.shop.code); } catch {}
    adoptOldStorage();
    onLogin(r.user);
  };
  const creating = !!st && (st.needed || adding);
  const go = async ev => {
    ev.preventDefault();
    setE('');
    try {
      const shop = f.shop.trim().toLowerCase();
      if (!shop) return setE(__("দোকানের code লিখুন"));
      if (creating) {
        if (!/^[a-z0-9][a-z0-9-]{1,29}$/.test(shop)) return setE(__("দোকানের code-এ শুধু ইংরেজি অক্ষর, সংখ্যা ও - চলবে (২ থেকে ৩০টা)"));
        if (!f.shopName.trim()) return setE(__("দোকানের নাম লিখুন"));
        if (f.password.length < 8) return setE(__("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে"));
        if (f.password !== f.confirm) return setE(__("দুটি পাসওয়ার্ড মেলেনি"));
        done(await api('/setup', {
          method: 'POST',
          body: {
            shop,
            shopName: f.shopName,
            username: f.username,
            password: f.password,
            key: f.key || undefined
          }
        }));
      } else done(await api('/login', {
        method: 'POST',
        body: {
          shop,
          username: f.username,
          password: f.password
        }
      }));
    } catch (x) {
      setE(x.message);
    }
  };
  const set = k => x => setF({
    ...f,
    [k]: x.target.value
  });
  if (!st) return null;
  return <div className="auth"><LangSwitch style={{
      position: 'absolute',
      top: 16,
      right: 16
    }} /><form onSubmit={go} className="authc">
  <div className="brand" style={{
        fontSize: 28,
        padding: 0
      }}>Dokan POS</div>
  <h3 style={{
        margin: 0
      }}>{st.needed ? __("প্রথমবার সেটআপ") : creating ? __("নতুন দোকান") : __("লগইন")}</h3>{creating && <p style={{
        margin: 0,
        opacity: .7,
        fontSize: 13
      }}>{__("আপনার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন। এটাই মূল অ্যাকাউন্ট হবে।")}</p>}
  {creating && <input placeholder={__("দোকানের নাম")} value={f.shopName} onChange={set('shopName')} />}
  <input placeholder={__("দোকানের code")} autoCapitalize="none" value={f.shop} onChange={set('shop')} />
  <input autoFocus placeholder={__("ইউজারনেম")} value={f.username} onChange={set('username')} />
  <input type="password" placeholder={__("পাসওয়ার্ড")} value={f.password} onChange={set('password')} />
  {creating && <input type="password" placeholder={__("পাসওয়ার্ড আবার লিখুন")} value={f.confirm} onChange={set('confirm')} />}
  {creating && st.keyRequired && <input placeholder={__("সেটআপ কী")} value={f.key} onChange={set('key')} />}
  <button style={btn}>{creating ? __("অ্যাকাউন্ট তৈরি করুন") : __("প্রবেশ")}</button>{!st.needed && st.keyRequired && <button type="button" style={{ ...btn, background: 'transparent', color: 'inherit', textDecoration: 'underline' }} onClick={() => { setAdding(!adding); setE(''); setF({ ...f, shop: adding ? lastShop() : '', password: '', confirm: '' }); }}>{adding ? __("লগইনে ফিরে যান") : __("নতুন দোকান খুলুন")}</button>}{e && <span style={{
        color: '#f87171'
      }}>{e}</span>}</form></div>;
}
function Products() {
  const [items, setItems] = useState([]);
  const [f, setF] = useState({
    name: '',
    sku: '',
    price: '',
    stock: '',
    vat_rate: 0
  });
  const [e, setE] = useState('');
  const load = () => api('/products').then(setItems);
  useEffect(() => {
    load();
  }, []);
  const save = async () => {
    try {
      await api('/products', {
        method: 'POST',
        body: {
          name: f.name,
          sku: f.sku,
          price: +f.price,
          stock: +f.stock,
          vat_rate: +f.vat_rate,
          size: f.size || undefined,
          color: f.color || undefined,
          category: f.category || undefined
        }
      });
      setE('');
      setF({
        name: '',
        sku: '',
        price: '',
        stock: '',
        vat_rate: 0
      });
      load();
    } catch (x) {
      setE(x.message);
    }
  };
  return <div><div style={{
      display: 'flex',
      gap: 6,
      flexWrap: 'wrap',
      marginBottom: 12
    }}>
  {['name', 'sku', 'price', 'stock', 'vat_rate', 'size', 'color', 'category'].map(k => <input key={k} placeholder={k} value={f[k]} onChange={e => setF({
        ...f,
        [k]: e.target.value
      })} />)}
  <button style={btn} onClick={save}>{__("যোগ করুন")}</button><span className="err-text">{e}</span></div>
  <table width="100%"><thead><tr><th align="left">{__("নাম")}</th><th>SKU</th><th>{__("দাম")}</th><th>{__("স্টক")}</th></tr></thead>
  <tbody>{items.map(p => <tr key={p.id}><td>{p.name}</td><td>{p.sku}</td><td>{p.price}</td><td>{p.stock}</td></tr>)}</tbody></table></div>;
}
function Report() {
  const [r, setR] = useState();
  useEffect(() => {
    api('/reports/daily').then(setR);
  }, []);
  if (!r) return null;
  return <div style={{
    display: 'grid',
    gap: 12
  }}><div style={card}>{__("আজকের অর্ডার: ")}<b>{r.summary.orders}</b>{__(" | বিক্রি: ")}<b>{__("৳")}{r.summary.revenue}</b>{__(" | ভ্যাট: ৳")}{r.summary.vat}</div>
  <div style={card}><b>{__("সেরা পণ্য")}</b>{r.top.map(t => <div key={t.name}>{t.name} — {t.qty}</div>)}</div>
  <div style={card}><b>{__("কম স্টক")}</b>{r.lowStock.map(t => <div key={t.name} className="err-text">{t.name} — {t.stock}</div>)}</div></div>;
}

export { receipt };
