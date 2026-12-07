// দোকানের subscription: মেয়াদ, plan, bKash/Nagad-এ পাঠানো টাকার Transaction ID জমা
import { useEffect, useState } from 'react';
import { api } from './App.jsx';
import { __, tv, day } from './i18n.js';

const money = n => __('৳') + Number(n).toLocaleString('en-IN');
const STATUS = { pending: 'অনুমোদনের অপেক্ষায়', approved: 'অনুমোদিত', rejected: 'বাতিল হয়েছে' };

export function subText(s) {
  if (s.expiresAt === null) return __('আপনার দোকানের কোনো মেয়াদ নেই (আজীবন)।');
  if (s.expired) return __('মেয়াদ শেষ ({0})। দোকান এখন শুধু দেখা যাবে; নতুন বিক্রি ও পরিবর্তন বন্ধ।', [day(s.expiresAt)]);
  return __(s.trial ? 'ফ্রি ট্রায়াল চলছে: {0} দিন বাকি ({1} পর্যন্ত)' : 'সাবস্ক্রিপশন চালু: {0} দিন বাকি ({1} পর্যন্ত)', [s.daysLeft, day(s.expiresAt)]);
}

export default function Subscription({ onChange }) {
  const [s, setS] = useState(null), [f, setF] = useState({ planId: 0, method: '', sender: '', trxId: '' }), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
  const load = () => api('/subscription').then(x => { setS(x); onChange?.(x); }).catch(e => setMsg({ t: e.message, bad: true }));
  useEffect(() => { load(); }, []);
  if (!s) return <p>{msg ? msg.t : __('লোড হচ্ছে...')}</p>;
  const methods = ['bkash', 'nagad'].filter(m => s.billing?.[m]);
  const plan = s.plans?.find(p => p.id === f.planId) || s.plans?.[0];
  const method = methods.includes(f.method) ? f.method : methods[0];
  const pending = s.payments?.some(p => p.status === 'pending');
  const submit = async e => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      await api('/subscription/payments', { method: 'POST', body: { planId: plan.id, amount: plan.price, method, sender: f.sender.trim(), trxId: f.trxId.trim() } });
      setF({ ...f, sender: '', trxId: '' });
      setMsg({ t: __('জমা হয়েছে। যাচাই করে অনুমোদন দিলে মেয়াদ বাড়বে।') });
    } catch (x) { setMsg({ t: x.message, bad: true }); }
    await load(); setBusy(false);
  };
  return <div className="sub">
    <div className={'subcard ' + (s.expired ? 'bad' : '')}><b>{subText(s)}</b><button type="button" onClick={load}>{__('রিফ্রেশ')}</button></div>
    {msg && <p role="status" className={msg.bad ? 'suberr' : 'subok'}>{msg.t}</p>}
    {s.plans && <>
      <h3>{__('Plan ও payment')}</h3>
      {!plan || !method ? <p>{__('এখনো plan বা payment নম্বর বসানো হয়নি। সেবাদাতার সাথে যোগাযোগ করুন।')}</p>
        : pending ? <p>{__('একটা payment অনুমোদনের অপেক্ষায় আছে।')}</p>
          : <form onSubmit={submit} className="subform">
            <div className="plans">{s.plans.map(p => <label key={p.id} className={p.id === plan.id ? 'on' : ''}><input type="radio" name="plan" checked={p.id === plan.id} onChange={() => setF({ ...f, planId: p.id })} /><span><b>{p.name}</b><br />{money(p.price)} · {__('{0} দিন', [p.days])}</span></label>)}</div>
            <ol>
              <li>{__('নিচের নম্বরে {0} পাঠান:', [money(plan.price)])} {methods.map(m => <div key={m}>{tv(m)}: <b className="paynum">{s.billing[m]}</b></div>)}{s.billing.note && <div className="paynote">{s.billing.note}</div>}</li>
              <li>{__('তারপর নিচের তথ্য জমা দিন।')}</li>
            </ol>
            <label>{__('কোন মাধ্যমে পাঠালেন')}<select value={method} onChange={e => setF({ ...f, method: e.target.value })}>{methods.map(m => <option key={m} value={m}>{tv(m)}</option>)}</select></label>
            <label>{__('যে নম্বর থেকে পাঠালেন')}<input required inputMode="numeric" pattern="01[3-9][0-9]{8}" maxLength={11} placeholder="01XXXXXXXXX" value={f.sender} onChange={e => setF({ ...f, sender: e.target.value })} /></label>
            <label>{__('Transaction ID')}<input required pattern="\s*[A-Za-z0-9]{6,30}\s*" autoCapitalize="characters" value={f.trxId} onChange={e => setF({ ...f, trxId: e.target.value })} /></label>
            <button disabled={busy}>{__('Payment জমা দিন')}</button>
          </form>}
      <h3>{__('আগের payment')}</h3>
      {!s.payments.length ? <p>{__('এখনো কোনো জমা নেই')}</p> : <div className="scroll"><table><thead><tr>{['তারিখ', 'Plan', 'টাকা', 'মাধ্যম', 'Transaction ID', 'অবস্থা'].map(h => <th key={h}>{__(h)}</th>)}</tr></thead><tbody>
        {s.payments.map(p => <tr key={p.id}><td>{day(p.created_at)}</td><td>{p.plan_name} ({__('{0} দিন', [p.days])})</td><td>{money(p.amount)}</td><td>{tv(p.method)} · {p.sender}</td><td>{p.trx_id}</td><td className={'st-' + p.status}>{__(STATUS[p.status])}{p.note && <><br /><small>{p.note}</small></>}</td></tr>)}
      </tbody></table></div>}
    </>}
  </div>;
}
