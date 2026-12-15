import {__} from './i18n.js';
import { rl, tv, when } from './i18n.js';
const ROLES = ['cashier', 'manager', 'admin'];
import { useState, useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { api, apiPage, receipt } from './App.jsx';
import { ConfirmModal, PromptModal, NoticeModal } from './Modal.jsx';
import { printExchangeReceipt } from './receipt.js';
import { dh } from './tz.js';
import { Camera, Printer, X } from 'lucide-react';
const box = {
    border: '1px solid var(--bd, #e5e7eb)',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    background: 'var(--cd, #fff)'
  },
  b = {
    padding: '6px 12px',
    borderRadius: 6,
    border: '1px solid #0f766e',
    background: '#0f766e',
    color: '#fff',
    cursor: 'pointer'
  };
const tk = n => __("৳") + Number(n || 0).toLocaleString('en-IN');
const num = v => v === '' || v == null ? undefined : +v,
  str = v => v === '' || v == null ? undefined : v;
export function CameraScan({
  onCode
}) {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const v = useRef();
  useEffect(() => {
    if (!on) return;
    let s,
      stop = false;
    (async () => {
      try {
        s = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment'
          }
        });
        v.current.srcObject = s;
        await v.current.play();
        const d = new BarcodeDetector();
        const tick = async () => {
          if (stop) return;
          try {
            const r = await d.detect(v.current);
            if (r[0]) {
              onCode(r[0].rawValue);
              setOn(false);
              return;
            }
          } catch {}
          setTimeout(tick, 300);
        };
        tick();
      } catch {
        setErr(__('ক্যামেরা স্ক্যান সাপোর্ট নেই (Chrome + HTTPS লাগবে)'));
        setOn(false);
      }
    })();
    return () => {
      stop = true;
      s && s.getTracks().forEach(t => t.stop());
    };
  }, [on]);
  return <><button style={b} onClick={() => { setErr(''); setOn(!on); }}><Camera size={16} /> {__('ক্যামেরা স্ক্যান')}</button>{err && <span role="alert" className="err-text" style={{ fontSize: 12 }}>{err}</span>}{on && <video ref={v} style={{
      width: '100%',
      maxWidth: 300
    }} muted playsInline />}</>;
}
export function ProductsPro() {
  // Form labels must be translated at render (not module level): the array
  // was frozen at import, so switching language left these in Bangla.
  const F = [['name', __("নাম")], ['sku', 'SKU'], ['barcode', __("বার্কোড")], ['price', __("বিক্রয় মূল্য")], ['cost', __("কস্ট")], ['stock', __("স্টক")], ['low_stock', __("লো-স্টক লেভেল")], ['size', __("সাইজ")], ['color', __("কালার")], ['category', __("ক্যাটাগরি")], ['brand', __("ব্র্যান্ড")]];
  const [l, setL] = useState([]);
  const [q, setQ] = useState('');
  const [f, setF] = useState({});
  const [id, setId] = useState(null);
  const [e, setE] = useState('');
  const [delProduct, setDelProduct] = useState(null);
  const load = () => api('/products/manage').then(setL);
  useEffect(() => {
    load();
  }, []);
  const save = async () => {
    try {
      const body = {
        name: f.name,
        sku: f.sku,
        barcode: str(f.barcode) ?? (id ? null : undefined),
        price: +f.price,
        cost: num(f.cost),
        stock: num(f.stock),
        low_stock: num(f.low_stock),
        size: str(f.size) ?? (id ? null : undefined),
        color: str(f.color) ?? (id ? null : undefined),
        category: str(f.category) ?? (id ? null : undefined),
        brand: str(f.brand) ?? (id ? null : undefined)
      };
      await api(id ? '/products/' + id : '/products', {
        method: id ? 'PUT' : 'POST',
        body
      });
      setF({});
      setId(null);
      setE('');
      load();
    } catch (x) {
      setE(x.message);
    }
  };
  return <div><div style={box}><b>{id ? __("পণ্য এডিট") : __("নতুন পণ্য")}</b><div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))',
        gap: 6,
        margin: '8px 0'
      }}>
  {F.map(([k, t]) => <input key={k} placeholder={t} value={f[k] ?? ''} onChange={x => setF({
          ...f,
          [k]: x.target.value
        })} />)}</div>
  <button style={b} onClick={save}>{id ? __("আপডেট") : __("যোগ করুন")}</button> {id && <button onClick={() => {
        setId(null);
        setF({});
      }}>{__("বাতিল")}</button>} <span className="err-text">{e}</span></div>
  <input placeholder={__("সার্চ...")} value={q} onChange={x => setQ(x.target.value)} style={{
      marginBottom: 8,
      width: '100%'
    }} />
  <div className="scroll"><table width="100%"><thead><tr><th>{__("নাম")}</th><th>{__("SKU/বার্কোড")}</th><th>{__("সাইজ/কালার")}</th><th>{__("দাম")}</th><th>{__("কস্ট")}</th><th>{__("স্টক")}</th><th></th></tr></thead><tbody>
  {l.filter(p => (p.name + p.sku + (p.barcode || '')).toLowerCase().includes(q.toLowerCase())).map(p => <tr key={p.id}><td>{p.name}</td><td>{p.sku}<br /><small>{p.barcode}</small></td><td>{p.size} {p.color}</td><td>{p.price}</td><td>{p.cost}</td><td style={{
            color: p.stock <= p.low_stock ? 'var(--bad)' : ''
          }}>{p.stock}</td>
   <td><button onClick={() => {
              setId(p.id);
              setF(p);
              document.querySelector('.main')?.scrollTo(0, 0);
              window.scrollTo(0, 0);
            }}>{__("এডিট")}</button> <button onClick={() => setDelProduct(p)}><X size={14} /></button></td></tr>)}</tbody></table></div>
  <ConfirmModal open={!!delProduct} title={__('পণ্য মুছুন')} danger confirmLabel={__('মুছুন')} message={__('মুছবেন?')}
    onConfirm={async () => { const pid = delProduct.id; setDelProduct(null); await api('/products/' + pid, { method: 'DELETE' }); load(); }} onClose={() => setDelProduct(null)} /></div>;
}
export function Promos() {
  const [c, setC] = useState([]);
  const [g, setG] = useState([]);
  const [f, setF] = useState({
    type: 'percent'
  });
  const [amt, setAmt] = useState('');
  const [e, setE] = useState('');
  const [giftCode, setGiftCode] = useState('');
  const load = () => {
    api('/coupons').then(setC);
    api('/giftcards').then(setG);
  };
  useEffect(() => {
    load();
  }, []);
  return <div><div style={box}><b>{__("নতুন কুপন")}</b><div style={{
        display: 'flex',
        gap: 6,
        flexWrap: 'wrap',
        margin: '8px 0'
      }}>
  <input placeholder={__("কোড (EID10)")} value={f.code || ''} onChange={x => setF({
          ...f,
          code: x.target.value
        })} /><select value={f.type} onChange={x => setF({
          ...f,
          type: x.target.value
        })}><option value="percent">{__("শতাংশ %")}</option><option value="fixed">{__("নির্দিষ্ট টাকা")}</option></select>
  <input type="number" placeholder={__("মান")} value={f.value || ''} onChange={x => setF({
          ...f,
          value: x.target.value
        })} /><input type="number" placeholder={__("ন্যূনতম বিল")} value={f.min || ''} onChange={x => setF({
          ...f,
          min: x.target.value
        })} />
  <input type="number" placeholder={__("সর্বোচ্চ ব্যবহার (0=সীমাহীন)")} value={f.max || ''} onChange={x => setF({
          ...f,
          max: x.target.value
        })} /><input type="date" value={f.exp || ''} onChange={x => setF({
          ...f,
          exp: x.target.value
        })} />
  <button style={b} onClick={async () => {
          try {
            await api('/coupons', {
              method: 'POST',
              body: {
                code: f.code,
                type: f.type,
                value: +f.value,
                min_total: +f.min || 0,
                max_uses: +f.max || 0,
                expires: str(f.exp)
              }
            });
            setF({
              type: 'percent'
            });
            setE('');
            load();
          } catch (x) {
            setE(x.message);
          }
        }}>{__("যোগ")}</button><span className="err-text">{e}</span></div>
  {c.map(x => <div key={x.id} className={x.active ? '' : 'dim'} style={{
        display: 'flex',
        justifyContent: 'space-between',
        borderTop: '1px solid #eee',
        padding: 4
      }}><span><b>{x.code}</b> — {x.type === 'percent' ? x.value + '%' : tk(x.value)}{__(" · ন্যূনতম ")}{tk(x.min_total)}{__(" · ব্যবহার ")}{x.used}/{x.max_uses || '∞'} {x.expires && __("· মেয়াদ ") + x.expires}</span><button onClick={async () => {
          await api(`/coupons/${x.id}/toggle`, {
            method: 'PUT'
          });
          load();
        }}>{x.active ? __("বন্ধ করুন") : __("চালু করুন")}</button></div>)}</div>
  <div style={box}><b>{__("গিফট কার্ড তৈরি করুন")}</b><div style={{
        margin: '8px 0'
      }}><input type="number" placeholder={__("টাকা")} value={amt} onChange={x => setAmt(x.target.value)} /> <button style={b} onClick={async () => {
          const r = await api('/giftcards', {
            method: 'POST',
            body: {
              amount: +amt
            }
          });
          setGiftCode(r.code);
          setAmt('');
          load();
        }}>{__("তৈরি করুন")}</button></div>
  {g.map(x => <div key={x.id} style={{
        borderTop: '1px solid #eee',
        padding: 4
      }}><b>{x.code}</b>{__(" — ব্যালান্স ")}{tk(x.balance)} / {tk(x.initial)}</div>)}</div>
  <NoticeModal open={!!giftCode} title={__('গিফট কার্ড তৈরি হয়েছে')} message={__('গিফট কার্ড কোড: ') + giftCode} onClose={() => setGiftCode('')} /></div>;
}
function Bar({
  code
}) {
  const r = useRef();
  useEffect(() => {
    try {
      JsBarcode(r.current, code, {
        format: 'CODE128',
        height: 32,
        fontSize: 10,
        margin: 0,
        width: 1.4
      });
    } catch {}
  }, [code]);
  return <svg ref={r} />;
}
export function Labels() {
  const [l, setL] = useState([]);
  const [sel, setSel] = useState({});          // { [productId]: কপির সংখ্যা }
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [onlySel, setOnlySel] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { api('/products/manage').then(setL).catch(e => setErr(e.message)); }, []);
  const norm = v => String(v || '').trim().toLowerCase();
  const cats = [...new Set(l.map(p => p.category).filter(Boolean))].sort();
  const visible = l.filter(p => (!cat || p.category === cat)
    && (!onlySel || Number(sel[p.id]) > 0)
    && (!norm(q) || [p.name, p.sku, p.barcode, p.size, p.color, p.brand].some(v => norm(v).includes(norm(q)))));
  const setQty = (id, n) => setSel(x => { const y = { ...x }; const v = Math.max(0, Math.floor(Number(n) || 0)); if (v) y[id] = v; else delete y[id]; return y; });
  const bump = (id, d) => setQty(id, (Number(sel[id]) || 0) + d);
  // বার্কোড স্ক্যান করলে ওই পণ্যের একটা কপি যোগ হয়
  const scanAdd = code => {
    const c = norm(code);
    const p = l.find(x => norm(x.barcode) === c || norm(x.sku) === c);
    if (p) { bump(p.id, 1); setMsg(`${p.name} +1`); setQ(''); }
    else setQ(String(code));
  };
  const onKey = e => { if (e.key === 'Enter' && q.trim()) { e.preventDefault(); scanAdd(q); } };
  const allVisibleOne = () => setSel(x => { const y = { ...x }; visible.forEach(p => { if (!y[p.id]) y[p.id] = 1; }); return y; });
  const useStock = () => setSel(() => { const y = {}; visible.forEach(p => { const n = Math.max(0, Math.min(Number(p.stock) || 0, 200)); if (n) y[p.id] = n; }); return y; });
  const clearAll = () => setSel({});
  const total = Object.values(sel).reduce((a, n) => a + (Number(n) || 0), 0);
  const picked = l.filter(p => Number(sel[p.id]) > 0);
  const out = picked.flatMap(p => Array(Number(sel[p.id])).fill(p));
  return <div>
    <div className="noprint" style={box}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        <input placeholder={__("নাম, SKU বা বারকোড লিখুন / স্ক্যান করুন")} value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey} style={{ flex: 1, minWidth: 220 }} />
        <select value={cat} onChange={e => setCat(e.target.value)}><option value="">{__("সব ক্যাটাগরি")}</option>{cats.map(c => <option key={c} value={c}>{c}</option>)}</select>
        <label><input type="checkbox" checked={onlySel} onChange={e => setOnlySel(e.target.checked)} /> {__("শুধু বাছাইকৃত")}</label>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        <button onClick={allVisibleOne}>{__("দেখানো সবাইকে ১ কপি")}</button>
        <button onClick={useStock}>{__("স্টক অনুযায়ী কপি")}</button>
        <button onClick={clearAll}>{__("সব বাদ")}</button>
        <span style={{ flex: 1 }} />
        <b>{__("মোট লেবেল")}: {total} · {__("পণ্য")}: {picked.length}</b>
        <button style={b} disabled={!total} onClick={() => window.print()}>{__("প্রিন্ট")}</button>
      </div>
      {msg && <small style={{ color: 'var(--good)' }}>{msg}</small>}{err && <small className="err-text">{err}</small>}
      <div style={{ maxHeight: 360, overflow: 'auto', marginTop: 6, border: '1px solid #ddd', borderRadius: 6 }}>
        {!visible.length ? <p style={{ padding: 10, margin: 0 }}>{__("কোনো পণ্য মেলেনি")}</p> : visible.map(p => <div key={p.id} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, padding: '6px 8px', alignItems: 'center', borderBottom: '1px solid #eee', background: Number(sel[p.id]) > 0 ? 'rgba(20,184,166,.12)' : 'transparent' }}>
          <div><b>{p.name}</b> {p.size} {p.color} <small className="mut">· {p.sku}{p.barcode ? ' · ' + p.barcode : ''} · {__("স্টক")} {p.stock}</small></div>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button aria-label={__("কমান")} onClick={() => bump(p.id, -1)} disabled={!sel[p.id]}>−</button>
            <input type="number" min="0" aria-label={__("কপি")} style={{ width: 56, textAlign: 'center' }} value={sel[p.id] || ''} onChange={e => setQty(p.id, e.target.value)} />
            <button aria-label={__("বাড়ান")} onClick={() => bump(p.id, 1)}>+</button>
          </div>
        </div>)}
      </div>
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{out.map((p, i) => <div key={i} className="paper" style={{
        width: '50mm', height: '30mm', border: '1px dashed #bbb', padding: 4, textAlign: 'center', fontSize: 10, pageBreakInside: 'avoid', background: '#fff', color: '#111'
      }}>
      <b>{p.name}</b> {p.size} {p.color}<br /><Bar code={p.barcode || p.sku} /><br /><b>{__("৳")}{p.price}</b></div>)}</div>
  </div>;
}
async function dl(t, from, to) {
  const r = await fetch(`/api/export/${t}?from=${from}&to=${to}`, {
    headers: {
      Authorization: 'Bearer ' + sessionStorage.getItem('t')
    }
  });
  if (!r.ok) throw new Error(__("এক্সপোর্ট হয়নি"));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = t + '.xlsx';
  a.click();
}
const COL = { method: 'মাধ্যম', n: 'বিল', total: 'মোট', rounding: 'রাউন্ডিং', category: 'ক্যাটাগরি', qty: 'পরিমাণ', revenue: 'বিক্রি', name: 'পণ্য' };
export function Reports() {
  const [from, setFrom] = useState(dh(-29));
  const [to, setTo] = useState(dh(0));
  const [preset, setPreset] = useState('month');
  const [r, setR] = useState();
  const [receiptCfg, setReceiptCfg] = useState({paper:'80',printMode:'manual'});
  const [printingId, setPrintingId] = useState(null);
  const [exportErr, setExportErr] = useState('');
  const [printErr, setPrintErr] = useState('');
  // Server-side paginated sales list (P1 q/limit/offset + Phase 3 method/user/from/to)
  const [sales, setSales] = useState([]);
  const [salesTotal, setSalesTotal] = useState(0);
  const [salesOffset, setSalesOffset] = useState(0);
  const [sq, setSq] = useState('');
  const [smethod, setSmethod] = useState('');
  const [scashier, setScashier] = useState('');
  const [users, setUsers] = useState([]);
  const [salesLoading, setSalesLoading] = useState(false);
  const PAGE = 50;
  const applyPreset = p => {
    setPreset(p);
    if (p === 'today') { setFrom(dh(0)); setTo(dh(0)); }
    else if (p === 'week') { setFrom(dh(-6)); setTo(dh(0)); }
    else if (p === 'month') { setFrom(dh(-29)); setTo(dh(0)); }
  };
  const loadSales = async (off = salesOffset) => {
    setSalesLoading(true);
    try {
      const qs = new URLSearchParams({ limit: String(PAGE), offset: String(off), from, to });
      if (sq.trim()) qs.set('q', sq.trim());
      if (smethod) qs.set('method', smethod);
      if (scashier) qs.set('user', scashier);
      const { rows, total } = await apiPage('/sales?' + qs.toString());
      setSales(rows); setSalesTotal(total);
    } catch (e) { setPrintErr(e.message); }
    setSalesLoading(false);
  };
  useEffect(() => { api(`/reports/detail?from=${from}&to=${to}`).then(setR); }, [from, to]);
  useEffect(() => { api('/receipt-settings').then(setReceiptCfg).catch(()=>{}); api('/users').then(setUsers).catch(()=>{}); }, []);
  useEffect(() => { const t = setTimeout(() => { setSalesOffset(0); loadSales(0); }, sq ? 350 : 0); return () => clearTimeout(t); }, [from, to, sq, smethod, scashier]); // eslint-disable-line react-hooks/exhaustive-deps
  const reprintSale = async (id) => {
    const printWindow = window.open('', '_blank', 'width=380,height=700');
    if (!printWindow) { setPrintErr(__('রসিদ খুলতে পপ-আপ অনুমতি দিন')); return; }
    setPrintingId(id); setPrintErr('');
    try {
      const data = await api(`/sales/${id}/receipt`);
      const s = data.sale;
      receipt({invoice:s.invoice,rounding:s.rounding,created_at:s.created_at,status:s.status,customer:s.customer,cashier:s.cashier,method:s.method,paid:s.paid,cashReceived:s.cash_received,pointsRedeemed:s.points_redeemed||0,pointsEarned:s.points_earned||0,pointsBalance:s.points_balance,change:Math.max(0,Number(s.paid||0)-Number(s.total||0)),due:Math.max(0,Number(s.total||0)-Number(s.paid||0))}, data.lines, s.total, s.vat, s.discount, receiptCfg, printWindow);
    } catch (e) { printWindow.close(); setPrintErr(e.message); }
    finally { setPrintingId(null); }
  };
  const doDl = async t => { setExportErr(''); try { await dl(t, from, to); } catch (e) { setExportErr(e.message); } };
  const T = ({h,rows,cols}) => { const moneyCols = cols.filter(c=>c!=='qty'&&c!=='n'&&rows.some(x=>typeof x[c]==='number')); return <div style={box}><b>{h}</b><div className="scroll"><table width="100%"><thead><tr>{cols.map(c=><th key={c} className={moneyCols.includes(c)?'num':undefined}>{__(COL[c])}</th>)}</tr></thead><tbody>{rows.map((x,i)=><tr key={i}>{cols.map(c=><td key={c} className={moneyCols.includes(c)?'num':undefined}>{typeof x[c]==='number'&&c!=='qty'&&c!=='n'?tk(x[c]):tv(x[c])}</td>)}</tr>)}</tbody></table></div></div>; };
  const kpi = r ? [
    [__('মোট বিক্রি'), tk(r.byMethod.reduce((a, m) => a + m.total, 0))],
    [__('বিল সংখ্যা'), r.byMethod.reduce((a, m) => a + m.n, 0)],
    [__('সেরা পণ্যের বিক্রি'), tk((r.top[0]?.revenue) || 0)],
    [__('রাউন্ডিং'), tk(r.byMethod.reduce((a, m) => a + (m.rounding || 0), 0))]
  ] : [];
  const salesPages = Math.max(1, Math.ceil(salesTotal / PAGE));
  const salesCur = Math.floor(salesOffset / PAGE) + 1;
  return <div><div className="noprint" style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:12,alignItems:'center'}}>
  <div className="presets"><button className={preset==='today'?'on':''} onClick={()=>applyPreset('today')}>{__('আজ')}</button><button className={preset==='week'?'on':''} onClick={()=>applyPreset('week')}>{__('এই সপ্তাহ')}</button><button className={preset==='month'?'on':''} onClick={()=>applyPreset('month')}>{__('এই মাস')}</button></div>
  <input type="date" value={from} onChange={x=>{setFrom(x.target.value);setPreset('custom')}}/>{__(' থেকে ')}<input type="date" value={to} onChange={x=>{setTo(x.target.value);setPreset('custom')}}/>
  <button style={b} onClick={()=>doDl('sales')}>{__('Excel: বিক্রি')}</button><button style={b} onClick={()=>doDl('expenses')}>{__('Excel: খরচ')}</button><button style={b} onClick={()=>doDl('products')}>{__('Excel: পণ্য/স্টক')}</button><button style={b} onClick={()=>window.print()}>{__('PDF / প্রিন্ট')}</button></div>
  {exportErr && <p role="alert" className="notice bad">{exportErr}</p>}
  {printErr && <p role="alert" className="notice bad">{printErr} <button onClick={()=>setPrintErr('')}>×</button></p>}
  <h3 style={{margin:'0 0 8px'}}>{__('রিপোর্ট: ')}{from} → {to}</h3>
  {r && <div className="totals">{kpi.map(([l, v]) => <div key={l} className="tile"><small>{l}</small><b>{v}</b></div>)}</div>}
  {r&&<><T h={__('পেমেন্ট পদ্ধতি')} rows={r.byMethod} cols={['method','n','total','rounding']}/><T h={__('ক্যাটাগরি অনুযায়ী')} rows={r.byCategory} cols={['category','qty','revenue']}/><T h={__('সেরা ২০ পণ্য')} rows={r.top.map(x=>({...x,name:`${x.name} ${x.size||''} ${x.color||''}`}))} cols={['name','qty','revenue']}/>
  <div style={box}><b>{__('বিক্রির তালিকা')}</b>
  <div className="inline" style={{ marginTop: 8 }}>
    <input placeholder={__('ইনভয়েস / কাস্টমার খুঁজুন')} value={sq} onChange={e=>setSq(e.target.value)} />
    <select aria-label={__('ক্যাশিয়ার')} value={scashier} onChange={e=>setScashier(e.target.value)}><option value="">{__('সব ক্যাশিয়ার')}</option>{users.map(u=><option key={u.id} value={u.id}>{u.username}</option>)}</select>
    <select aria-label={__('পেমেন্ট পদ্ধতি')} value={smethod} onChange={e=>setSmethod(e.target.value)}><option value="">{__('সব পদ্ধতি')}</option>{['cash','card','bkash','nagad','due'].map(m=><option key={m} value={m}>{tv(m)}</option>)}</select>
  </div>
  <div style={{overflowX:'auto'}}><table width="100%"><thead><tr>{['ইনভয়েস','তারিখ','ক্যাশিয়ার','মাধ্যম','অবস্থা'].map(h=><th key={h}>{__(h)}</th>)}<th className="num">{__('মোট')}</th><th className="noprint">{__('রসিদ')}</th></tr></thead><tbody>
  {salesLoading ? <tr><td colSpan="7">{__('লোড হচ্ছে...')}</td></tr> : !sales.length ? <tr><td colSpan="7">{__('তথ্য নেই')}</td></tr> :
  sales.map(s=><tr key={s.id}><td>{s.invoice}</td><td>{when(s.created_at)}</td><td>{s.cashier||'—'}</td><td>{tv(s.method)}</td><td>{tv(s.status)}</td><td className="num">{tk(s.total)}</td><td className="noprint"><button style={b} disabled={printingId===s.id} onClick={()=>reprintSale(s.id)}>{printingId===s.id?'...':<><Printer size={14} /> {__('রসিদ')}</>}</button></td></tr>)}
  </tbody></table></div>
  <div className="inline" style={{ marginTop: 10 }}>
    <button disabled={salesOffset<=0} onClick={()=>{const o=Math.max(0,salesOffset-PAGE);setSalesOffset(o);loadSales(o);}}>{__('আগে')}</button>
    <span>{__('পাতা {0} / {1}', [salesCur, salesPages])} · {__('মোট {0}', [salesTotal])}</span>
    <button disabled={salesOffset+PAGE>=salesTotal} onClick={()=>{const o=salesOffset+PAGE;setSalesOffset(o);loadSales(o);}}>{__('পরে')}</button>
  </div></div></>}</div>;
}
export function Users() {
  const [l, setL] = useState([]);
  const [f, setF] = useState({
    role: 'cashier'
  });
  const [e, setE] = useState('');
  const [resetUser, setResetUser] = useState(null);
  const [delUser, setDelUser] = useState(null);
  const me = JSON.parse(sessionStorage.getItem('u')).id;
  const load = () => api('/users').then(setL);
  useEffect(() => {
    load();
  }, []);
  const up = async (id, body) => {
    try {
      await api('/users/' + id, {
        method: 'PUT',
        body
      });
      setE('');
      load();
    } catch (x) {
      setE(x.message);
    }
  };
  return <div><div style={box}><b>{__("নতুন ইউজার")}</b><div style={{
        display: 'flex',
        gap: 6,
        flexWrap: 'wrap',
        margin: '8px 0'
      }}><input placeholder={__("ইউজারনেম")} value={f.username || ''} onChange={x => setF({
          ...f,
          username: x.target.value
        })} /><input type="password" placeholder={__("পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)")} value={f.password || ''} onChange={x => setF({
          ...f,
          password: x.target.value
        })} />
  <select value={f.role} onChange={x => setF({
          ...f,
          role: x.target.value
        })}>{ROLES.map(r => <option key={r} value={r}>{rl(r)}</option>)}</select>
  <button style={b} onClick={async () => {
          try {
            await api('/users', {
              method: 'POST',
              body: f
            });
            setF({
              role: 'cashier'
            });
            setE('');
            load();
          } catch (x) {
            setE(x.message);
          }
        }}>{__("তৈরি")}</button><span role="alert" className="err-text">{e}</span></div></div>
  <div className="scroll"><table width="100%"><thead><tr><th>{__('ইউজারনেম')}</th><th>{__('ভূমিকা')}</th><th /></tr></thead><tbody>{l.map(u => <tr key={u.id} className={u.active ? '' : 'dim'}><td>{u.username}{u.id === me && __(" (আপনি)")}</td>
   <td><select value={u.role} disabled={u.id === me} onChange={x => up(u.id, {
              role: x.target.value
            })}>{ROLES.map(r => <option key={r} value={r}>{rl(r)}</option>)}</select></td>
   <td><button disabled={u.id === me} onClick={() => up(u.id, {
              active: !u.active
            })}>{u.active ? __("বন্ধ করুন") : __("চালু করুন")}</button> <button onClick={() => setResetUser(u)}>{__("পাসওয়ার্ড রিসেট")}</button> <button disabled={u.id === me} onClick={() => setDelUser(u)}>{__("ইউজার মুছুন")}</button></td></tr>)}</tbody></table></div>
  <PromptModal open={!!resetUser} title={__('পাসওয়ার্ড রিসেট')} initial={{}} submitLabel={__('পাসওয়ার্ড বদলান')}
    fields={[{ key: 'password', label: __('নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)'), type: 'password', required: true, minLength: 8 }]}
    onSubmit={vals => { const u = resetUser; setResetUser(null); up(u.id, { password: vals.password }); }} onClose={() => setResetUser(null)} />
  <ConfirmModal open={!!delUser} title={__('ইউজার মুছুন')} danger confirmLabel={__('মুছুন')}
    message={__('ইউজার মুছবেন?')}
    onConfirm={async () => { const u = delUser; setDelUser(null); try { await api('/users/' + u.id, { method: 'DELETE' }); load(); } catch (x) { setE(x.message); } }} onClose={() => setDelUser(null)} />
  </div>;
}
