import {__} from './i18n.js';
import { ph, cat, tv, when } from './i18n.js';
import { esc, receiptDefaults, receiptCss, receiptHeader, printDocument } from './receipt.js';
import React, { useState, useEffect, useRef } from 'react';
import { api } from './App.jsx';
import { dh } from './tz.js';
import { ConfirmModal, PromptModal } from './Modal.jsx';
import { normalizePhone } from './phone.js';
import { X } from 'lucide-react';
const box = {
    border: '1px solid #ddd',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12
  },
  b = {
    padding: '6px 12px',
    borderRadius: 6,
    border: '1px solid #0f766e',
    background: '#0f766e',
    color: '#fff',
    cursor: 'pointer'
  };
function Form({
  fields,
  onSubmit,
  label,
  options = {}
}) {
  const [f, setF] = useState({});
  const [e, setE] = useState('');
  return <div style={{
    display: 'flex',
    gap: 6,
    flexWrap: 'wrap',
    marginBottom: 8
  }}>{fields.map(k => options[k] ? <select key={k} aria-label={ph(k)} value={f[k] || ''} onChange={x => setF({ ...f, [k]: x.target.value })}><option value="">{ph(k)}</option>{options[k].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select> : <input key={k} placeholder={ph(k)} aria-label={ph(k)} value={f[k] || ''} onChange={x => setF({
      ...f,
      [k]: x.target.value
    })} />)}
  <button style={b} onClick={async () => {
      try {
        await onSubmit(f);
        setF({});
        setE('');
      } catch (x) {
        setE(x.message);
      }
    }}>{label}</button><span className="err-text">{e}</span></div>;
}

export const payLabel={cash:'ক্যাশ',bkash:'বিকাশ',nagad:'নগদ (Nagad)',card:'কার্ড',exchange:'এক্সচেঞ্জে সমন্বয়'};
export function printDueReceipt(p, onPopupBlocked){
  const w=window.open('','_blank','width=380,height=600');if(!w){if(onPopupBlocked)onPopupBlocked();return}
  const row=(k,v)=>`<div class="line"><span>${esc(k)}</span><b>${esc(v)}</b></div>`,tk=n=>'৳'+Number(n).toFixed(2);
  api('/receipt-settings').catch(()=>({})).then(saved=>{
    const s={...receiptDefaults,...saved};
    printDocument(w,`<!doctype html><meta charset="utf-8"><title>${esc(p.receipt_no)}</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Noto+Sans+Bengali:wght@400;600;700&display=swap" rel="stylesheet"><style>${receiptCss(s)}</style><body>${receiptHeader(s)}<p class="c"><b>${esc(__('বাকি আদায়ের রসিদ'))}</b></p><hr>${row(__('রসিদ নম্বর'),p.receipt_no)}${row(__('তারিখ'),when(p.created_at))}${row(__('কাস্টমার'),p.customer)}${row(__('ফোন'),p.phone||'—')}<hr>${row(__('আগের বাকি'),tk(p.due_before))}${row(__('জমা'),tk(p.amount))}${row(__('এখন বাকি'),tk(p.due_after))}${row(__('মাধ্যম'),__(payLabel[p.method]||p.method))}${row(__('গ্রহণকারী'),p.collected_by_name||'—')}<hr>`,s.paper);
  });
}

export function Customers({ onDetail }) {
  const me=JSON.parse(sessionStorage.getItem('u')||'{}');
  const [l,setL]=useState([]);
  const [expandedCustomer,setExpandedCustomer]=useState(null);
  const [ledgerTab,setLedgerTab]=useState('credit');
  const [ledgerData,setLedgerData]=useState(null);
  const [ledgerLoading,setLedgerLoading]=useState(false);
  const [ledgerError,setLedgerError]=useState('');
  const [pay,setPay]=useState(null);
  const [paying,setPaying]=useState(false);
  const [payErr,setPayErr]=useState('');
  const [popupBlocked,setPopupBlocked]=useState(false);
  const [lastPayment,setLastPayment]=useState(null);
  const [payments,setPayments]=useState([]);
  const [confirmPay,setConfirmPay]=useState(null);
  const [receiptCfg,setReceiptCfg]=useState({printMode:'manual'});
  const successRef=useRef(null);
  const canSeePayments=me.role!=='cashier';
  const load=()=>{api('/customers').then(setL);if(canSeePayments)api('/due-payments').then(setPayments).catch(()=>{})};
  useEffect(()=>{load()},[]);
  useEffect(()=>{api('/receipt-settings').then(s=>{if(s&&typeof s.printMode==='string')setReceiptCfg({printMode:s.printMode})}).catch(()=>{})},[]);
  useEffect(()=>{if(lastPayment)successRef.current?.scrollIntoView({behavior:'smooth',block:'start'})},[lastPayment]);
  const requestCollect=()=>{const amount=Number(pay.amount);if(!(amount>0)){setPayErr(__('সঠিক টাকার পরিমাণ লিখুন'));return}
    const cust=l.find(c=>c.id===pay.id),due=Number(cust?.due||0);
    setPayErr('');
    setConfirmPay({id:pay.id,name:cust?.name||'',amount,method:pay.method,dueAfter:Math.max(0,Math.round((due-amount)*100)/100)})};
  const collect=async()=>{if(!confirmPay)return;
    setPaying(true); setPayErr('');
    try{const r=await api(`/customers/${confirmPay.id}/pay`,{method:'POST',body:{amount:confirmPay.amount,method:confirmPay.method}});setPay(null);setConfirmPay(null);setLastPayment(r.payment);load();
      if(receiptCfg.printMode==='auto')printDueReceipt(r.payment,()=>setPopupBlocked(true))}
    catch(e){setConfirmPay(null);setPayErr(e.message)}finally{setPaying(false)}};
  const showLedger=async(customer,tab='credit')=>{
    if(expandedCustomer?.id===customer.id && ledgerTab===tab){setExpandedCustomer(null);setLedgerData(null);return}
    setExpandedCustomer(customer);setLedgerTab(tab);setLedgerData(null);setLedgerError('');setLedgerLoading(true);
    try{const data=await api(`/customers/${customer.id}/${tab==='credit'?'credit':'points'}-ledger`);setLedgerData(data)}
    catch(e){setLedgerError(e.message)}
    finally{setLedgerLoading(false)}
  };
  const money=n=>'৳'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2});
  const ledgerPanel=(customer)=><tr key={`ledger-${customer.id}`}><td colSpan="5" style={{padding:'10px 12px',background:'var(--panel, #f8fafc)'}}>
    <div className="ledger" style={{border:'1px solid var(--border, #d1d5db)',borderRadius:9,padding:12}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}>
        <b>{customer.name} · {__('কাস্টমারের খতিয়ান')}</b>
        <button onClick={()=>{setExpandedCustomer(null);setLedgerData(null)}}>{__('বন্ধ')} ×</button>
      </div>
      <div style={{display:'flex',gap:8,margin:'10px 0'}}>
        <div className="seg" role="group"><button aria-pressed={ledgerTab==='credit'} onClick={()=>showLedger(customer,'credit')}>{ledgerTab==='credit'&&'✓ '}{__('ক্রেডিট খতিয়ান')}</button>
        <button aria-pressed={ledgerTab==='points'} onClick={()=>showLedger(customer,'points')}>{ledgerTab==='points'&&'✓ '}{__('পয়েন্ট খতিয়ান')}</button></div>
      </div>
      {ledgerLoading?<p>{__('লোড হচ্ছে...')}</p>:ledgerError?<p className="err-text">{ledgerError}</p>:ledgerData&&<>
        <p style={{margin:'6px 0 10px'}}><b>{__('বর্তমান ব্যালেন্স')}:</b> {ledgerTab==='credit'?money(ledgerData.balance):`${ledgerData.balance||0} ${__('পয়েন্ট')}`}</p>
        <div style={{overflowX:'auto'}}>
          {ledgerTab==='credit'?<table width="100%"><thead><tr>{['তারিখ','ধরন','রেফারেন্স','টাকা','পরে ব্যালেন্স','বিবরণ'].map(h=><th key={h}>{__(h)}</th>)}</tr></thead><tbody>
            {ledgerData.entries?.length?ledgerData.entries.map(x=><tr key={x.id}><td>{when(x.created_at)}</td><td>{tv(x.kind)}</td><td>{x.code||x.source_id||'—'}</td><td align="right">{money(x.amount)}</td><td align="right">{money(x.balance_after)}</td><td>{x.description||'—'}</td></tr>):<tr><td colSpan="6">{__('তথ্য নেই')}</td></tr>}
          </tbody></table>:<table width="100%"><thead><tr>{['তারিখ','ধরন','পয়েন্ট','পরে ব্যালেন্স','বিবরণ'].map(h=><th key={h}>{__(h)}</th>)}</tr></thead><tbody>
            {ledgerData.entries?.length?ledgerData.entries.map(x=><tr key={x.id}><td>{when(x.created_at)}</td><td>{tv(x.kind)}</td><td align="right">{['redeem','exchange_reverse'].includes(x.kind)?'-':''}{x.points}</td><td align="right">{x.balance_after}</td><td>{x.description||'—'}</td></tr>):<tr><td colSpan="5">{__('তথ্য নেই')}</td></tr>}
          </tbody></table>}
        </div>
      </>}
    </div>
  </td></tr>;
  return <div>
    {lastPayment&&<div ref={successRef} role="status" className="due-success">
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:8}}>
        <div>
          <div className="due-success-title">{__('জমা হয়েছে')}</div>
          <div>{__('রসিদ নম্বর')}: <b>{lastPayment.receipt_no}</b></div>
          <div>{__('জমা')}: <b>{money(lastPayment.amount)}</b> · {__('এখন বাকি')}: <b>{money(lastPayment.due_after)}</b></div>
        </div>
        <button aria-label={__('বন্ধ')} onClick={()=>setLastPayment(null)}>×</button>
      </div>
      <div style={{marginTop:10}}><button style={b} onClick={()=>printDueReceipt(lastPayment,()=>setPopupBlocked(true))}>{__('রসিদ প্রিন্ট')}</button></div>
    </div>}
    {popupBlocked&&<div className="msg err" role="alert">{__('রসিদ খুলতে পপ-আপ অনুমতি দিন')} <button onClick={()=>setPopupBlocked(false)}>×</button></div>}
    <ConfirmModal open={!!confirmPay} title={__('বাকি আদায় নিশ্চিত করুন')} confirmLabel={__('জমা নিন')} busy={paying} variant="warn"
      rows={confirmPay?[[__('কাস্টমার'),confirmPay.name],[__('জমা'),money(confirmPay.amount),true],[__('মাধ্যম'),__(payLabel[confirmPay.method]||confirmPay.method)],[__('জমার পর বাকি'),money(confirmPay.dueAfter)]]:null}
      onConfirm={collect} onClose={()=>setConfirmPay(null)} />
    <Form label={__('কাস্টমার যোগ')} fields={['name','phone']} onSubmit={async f=>{const s=String(f.phone||'').trim();if(!s)throw new Error(__('ফোন নম্বর দিতে হবে'));const phone=normalizePhone(s);if(!phone)throw new Error(__('সঠিক ফোন নম্বর লিখুন'));await api('/customers',{method:'POST',body:{name:f.name,phone}});load()}} />
    <div style={{overflowX:'auto'}}><table width="100%"><thead><tr><th align="left">{__('নাম')}</th><th>{__('ফোন')}</th><th>{__('বাকি')}</th><th>{__('পয়েন্ট')}</th><th></th></tr></thead><tbody>
      {l.map(c=><React.Fragment key={c.id}>
        <tr><td>{c.name}</td><td>{c.phone}</td><td>{money(c.due)}</td><td>{c.points||0}</td><td style={{whiteSpace:'nowrap'}}>
          {onDetail&&<button onClick={()=>onDetail(c.id)}>{__('বিস্তারিত')}</button>}
          {me.role!=='cashier'&&<button onClick={()=>showLedger(c,'credit')}>{expandedCustomer?.id===c.id?__('খতিয়ান বন্ধ'):__('খতিয়ান')}</button>}
          {c.due>0&&<button onClick={()=>{setPayErr('');setPay({id:c.id,amount:'',method:'cash'})}}>{__('বাকি আদায়')}</button>}
        </td></tr>
        {pay?.id===c.id&&<tr><td colSpan="5"><div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',padding:8}}>
          <b>{c.name}</b>
          <input type="number" min="0" step="0.01" autoFocus placeholder={__('কত টাকা পেলেন?')} value={pay.amount} onChange={e=>setPay({...pay,amount:e.target.value})} />
          <select value={pay.method} onChange={e=>setPay({...pay,method:e.target.value})}>{['cash','bkash','nagad','card'].map(m=><option key={m} value={m}>{__(payLabel[m])}</option>)}</select>
          <button style={b} disabled={paying} onClick={requestCollect}>{__('জমা নিন')}</button>
          <button onClick={()=>setPay(null)}>{__('বাতিল')}</button>
          {payErr&&<span role="alert" className="err-text">{payErr}</span>}
        </div></td></tr>}
        {expandedCustomer?.id===c.id&&ledgerPanel(c)}
      </React.Fragment>)}
    </tbody></table></div>
    {canSeePayments&&<div style={{...box,marginTop:16}}><b>{__('বাকি জমার রেকর্ড')}</b><div style={{overflowX:'auto'}}><table width="100%"><thead><tr>{['রসিদ নম্বর','তারিখ','কাস্টমার','জমা','এখন বাকি','মাধ্যম','গ্রহণকারী'].map(h=><th key={h} align="left">{__(h)}</th>)}<th></th></tr></thead><tbody>
      {payments.length?payments.map(p=><tr key={p.id}><td>{p.receipt_no}</td><td>{when(p.created_at)}</td><td>{p.customer}</td><td>{money(p.amount)}</td><td>{money(p.due_after)}</td><td>{__(payLabel[p.method]||p.method)}</td><td>{p.collected_by_name||'—'}</td><td><button onClick={()=>printDueReceipt(p,()=>setPopupBlocked(true))}>{__('রসিদ')}</button></td></tr>):<tr><td colSpan="8">{__('এখনো কোনো জমা নেই')}</td></tr>}
    </tbody></table></div></div>}
  </div>;
}
export function Stock() {
  const [sup, setSup] = useState([]);
  const [pr, setPr] = useState([]);
  const [m, setM] = useState('');
  const [paySup, setPaySup] = useState(null);
  const [payErr, setPayErr] = useState('');
  const load = () => {
    api('/suppliers').then(setSup);
    api('/products').then(setPr);
  };
  useEffect(() => {
    load();
  }, []);
  const supOpts = sup.map(s => [s.id, s.name]), prOpts = pr.map(p => [p.id, `${p.name} ${p.size || ''} ${p.color || ''} (${__('স্টক ')}${p.stock})`]);
  return <div><div style={box}><b>{__("সাইজ × কালার ভ্যারিয়েন্ট একসাথে")}</b><Form label={__("তৈরি")} fields={['name', 'baseSku', 'price', 'cost', 'sizes (M,L,XL)', 'colors (Red,Blue)', 'stock']} onSubmit={async f => {
        const r = await api('/products/matrix', {
          method: 'POST',
          body: {
            name: f.name,
            baseSku: f.baseSku,
            price: +f.price,
            cost: +f.cost || 0,
            sizes: (f['sizes (M,L,XL)'] || '').split(',').map(x => x.trim()).filter(Boolean),
            colors: (f['colors (Red,Blue)'] || '').split(',').map(x => x.trim()).filter(Boolean),
            stock: +f.stock || 0
          }
        });
        setM(r.created + __("টি তৈরি"));
        load();
      }} />{m}</div>
  <div style={box}><b>{__("সাপ্লায়ার")}</b><Form label={__("যোগ")} fields={['name', 'phone']} onSubmit={async f => {
        await api('/suppliers', {
          method: 'POST',
          body: {
            name: f.name,
            phone: f.phone || undefined
          }
        });
        load();
      }} />
   {sup.map(s => <div key={s.id}>{s.name}{__(" — পাওনা: ")}{s.due} {s.due > 0 && <button onClick={() => { setPayErr(''); setPaySup(s); }}>{__("পরিশোধ")}</button>}</div>)}
   {payErr && <p role="alert" className="err-text">{payErr}</p>}
   <PromptModal open={!!paySup} title={__('সাপ্লায়ার পেমেন্ট')} initial={{}} submitLabel={__('পরিশোধ')}
     fields={[{ key: 'amount', label: __('কত দিলেন?'), type: 'number', required: true, min: 0 }]}
     onSubmit={async vals => { const a = Number(vals.amount); if (!(a > 0)) return; try { await api(`/suppliers/${paySup.id}/pay`, { method: 'POST', body: { amount: a } }); setPaySup(null); load(); } catch (e) { setPayErr(e.message); } }}
     onClose={() => setPaySup(null)} /></div>
  <div style={box}><b>{__("মাল কেনা (পারচেজ)")}</b><Form label={__("স্টক যোগ")} options={{ supplierId: supOpts, productId: prOpts }} fields={['supplierId', 'productId', 'qty', 'cost', 'paid']} onSubmit={async f => {
        await api('/purchases', {
          method: 'POST',
          body: {
            supplierId: +f.supplierId,
            paid: +f.paid || 0,
            items: [{
              id: +f.productId,
              qty: +f.qty,
              cost: +f.cost
            }]
          }
        });
        load();
      }} />
   </div>
  <div style={box}><b>{__("স্টক সমন্বয় (ড্যামেজ/গণনা)")}</b><Form label={__("সমন্বয়")} options={{ productId: prOpts }} fields={['productId', 'delta (+/-)', 'reason']} onSubmit={async f => {
        await api(`/products/${+f.productId}/adjust`, {
          method: 'POST',
          body: {
            delta: +f['delta (+/-)'],
            reason: f.reason
          }
        });
        load();
      }} /></div>
  <div className="scroll"><table><thead><tr><th>{__('পণ্য')}</th><th>{__('স্টক ')}</th></tr></thead><tbody>{pr.map(p => <tr key={p.id}><td>{p.name} {p.size} {p.color}</td><td>{p.stock}</td></tr>)}</tbody></table></div></div>;
}
const tk = n => (n < 0 ? '−' : '') + __("৳") + Math.abs(Number(n)).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });
export function Finance() {
  const role = JSON.parse(sessionStorage.getItem('u')).role;
  const [g, setG] = useState('day');
  const [from, setFrom] = useState(dh(-29));
  const [to, setTo] = useState(dh(0));
  const [rows, setRows] = useState([]);
  const [ex, setEx] = useState([]);
  const [f, setF] = useState({
    category: 'Rent'
  });
  const [e, setE] = useState('');
  const [delExpense, setDelExpense] = useState(null);
  const load = () => {
    api(`/reports/series?group=${g}&from=${from}&to=${to}`).then(setRows);
    api(`/expenses?from=${from}&to=${to}`).then(setEx);
  };
  useEffect(() => {
    load();
  }, [g, from, to]);
  const T = k => rows.reduce((a, r) => a + r[k], 0);
  const mx = Math.max(1, ...rows.map(r => Math.abs(r.profit)));
  const card = (l, v, c) => <div style={{
    ...box,
    flex: 1,
    minWidth: 180,
    marginBottom: 0
  }}><small>{l}</small><div title={tk(v)} style={{
      fontSize: 22,
      fontWeight: 700,
      color: c,
      overflowWrap: 'anywhere',
      fontFamily: 'Inter,"Hind Siliguri","Noto Sans Bengali","SolaimanLipi",system-ui,-apple-system,"Segoe UI","Nirmala UI",sans-serif'
    }}>{tk(v)}</div></div>;
  return <div>
  <div style={{
      display: 'flex',
      gap: 8,
      marginBottom: 12,
      alignItems: 'center',
      flexWrap: 'wrap'
    }}>
   <div className="seg" role="group" aria-label={__("হিসাবের ধরন")}>
    <button aria-pressed={g === 'day'} onClick={() => { setG('day'); setFrom(dh(-29)); }}>{g === 'day' && '✓ '}{__("দৈনিক")}</button>
    <button aria-pressed={g === 'month'} onClick={() => { setG('month'); setFrom(dh(-364)); }}>{g === 'month' && '✓ '}{__("মাসিক")}</button>
   </div>
   <input type="date" value={from} onChange={x => setFrom(x.target.value)} />{__(" থেকে ")}<input type="date" value={to} onChange={x => setTo(x.target.value)} /></div>
  <div style={{
      display: 'flex',
      gap: 10,
      flexWrap: 'wrap',
      marginBottom: 12
    }}>{card(__("বিক্রি"), T('revenue'), 'inherit')}{card(__("পণ্যের খরচ"), T('cogs'), 'var(--warn)')}{card(__("অন্যান্য খরচ"), T('expenses'), 'var(--warn)')}{card(T('profit') >= 0 ? __("নিট লাভ") : __("নিট ক্ষতি"), Math.abs(T('profit')), T('profit') >= 0 ? 'var(--good)' : 'var(--bad)')}</div>
  {rows.length > 0 && <div style={{
      ...box,
      overflowX: 'auto'
    }}><svg width={Math.max(400, rows.length * 34)} height="150">{rows.map((r, i) => {
          const h = Math.abs(r.profit) / mx * 60;
          return <g key={r.period}>
   <rect x={i * 34 + 6} y={r.profit >= 0 ? 70 - h : 70} width="22" height={h || 1} fill={r.profit >= 0 ? '#16a34a' : '#dc2626'}><title>{r.period}: {tk(r.profit)}</title></rect>
   <text x={i * 34 + 17} y="145" fontSize="11" textAnchor="middle" fill="currentColor">{r.period.slice(g === 'day' ? 8 : 5)}</text></g>;
        })}<line x1="0" x2="100%" y1="70" y2="70" stroke="#999" /></svg></div>}
  <div className="scroll" style={{ marginBottom: 16 }}><table width="100%"><thead><tr><th align="left">{g === 'day' ? __("তারিখ") : __("মাস")}</th><th align="right">{__("বিক্রি")}</th><th align="right">{__("পণ্য ফেরত")}</th><th align="right">{__("পণ্যের খরচ")}</th><th align="right">{__("খরচ")}</th><th align="right">{__("লাভ/ক্ষতি")}</th></tr></thead><tbody>
   {[...rows].reverse().map(r => <tr key={r.period}><td>{r.period}</td><td align="right" className="num">{tk(r.revenue)}</td><td align="right" className="num">{tk(r.returns)}</td><td align="right" className="num">{tk(r.cogs)}</td><td align="right" className="num">{tk(r.expenses)}</td><td align="right" className="num" style={{
            color: r.profit >= 0 ? 'var(--good)' : 'var(--bad)',
            fontWeight: 600
          }}>{tk(r.profit)}</td></tr>)}</tbody></table></div>
  <div style={box}><b>{__("দৈনিক খরচ যোগ")}</b><div style={{
        display: 'flex',
        gap: 6,
        flexWrap: 'wrap',
        margin: '8px 0'
      }}>
   <select value={f.category} onChange={x => setF({
          ...f,
          category: x.target.value
        })}>{['Rent', 'Salary', 'Utilities', 'Transport', 'Marketing', 'Packaging', 'Other'].map(c => <option key={c} value={c}>{cat(c)}</option>)}</select>
   <input placeholder={__("বিবরণ")} value={f.title || ''} onChange={x => setF({
          ...f,
          title: x.target.value
        })} /><input type="number" placeholder={__("টাকা")} value={f.amount || ''} onChange={x => setF({
          ...f,
          amount: x.target.value
        })} />
   <input type="date" value={f.date || dh(0)} onChange={x => setF({
          ...f,
          date: x.target.value
        })} />
   <button style={b} onClick={async () => {
          if (!String(f.title || '').trim()) return setE(__('বিবরণ লিখুন'));
          if (!(Number(f.amount) > 0)) return setE(__('টাকার পরিমাণ ০-র বেশি দিন'));
          try {
            await api('/expenses', {
              method: 'POST',
              body: {
                title: String(f.title).trim(),
                amount: +f.amount,
                category: f.category,
                date: f.date || dh(0)
              }
            });
            setF({
              category: f.category
            });
            setE('');
            load();
          } catch (x) {
            setE(x.message);
          }
        }}>{__("যোগ")}</button><span className="err-text">{e}</span></div>
   {ex.map(x => <div key={x.id} style={{
        display: 'flex',
        justifyContent: 'space-between',
        borderTop: '1px solid #eee',
        padding: '4px 0'
      }}><span>{x.date} · {cat(x.category)} · {x.title}</span><span style={{whiteSpace:'nowrap'}}>{tk(x.amount)} {role === 'admin' && <button onClick={() => setDelExpense(x)}><X size={14} /></button>}</span></div>)}
   <ConfirmModal open={!!delExpense} title={__('খরচ মুছুন')} danger confirmLabel={__('মুছুন')} message={__('মুছবেন?')}
     onConfirm={async () => { const id = delExpense.id; setDelExpense(null); await api('/expenses/' + id, { method: 'DELETE' }); load(); }} onClose={() => setDelExpense(null)} /></div>
  </div>;
}