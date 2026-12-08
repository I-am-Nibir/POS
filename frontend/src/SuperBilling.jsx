// Super Admin: payment অনুমোদন, plan আর bKash/Nagad নম্বর
import { useEffect, useState } from 'react';
import { __, tv } from './i18n.js';
import { ConfirmModal, PromptModal } from './Modal.jsx';

const money = n => __('৳') + Number(n).toLocaleString('en-IN');
const STATUS = { pending: 'অনুমোদনের অপেক্ষায়', approved: 'অনুমোদিত', rejected: 'বাতিল হয়েছে' };
const NEW_PLAN = { name: '', price: '', days: '30' };

export function Payments({ api, say, when, payments, reload }) {
  const [busy, setBusy] = useState(false);
  const [approvePay, setApprovePay] = useState(null);
  const [rejectPay, setRejectPay] = useState(null);
  const decide = async (p, approve, note) => {
    setBusy(true);
    try { await api(`/payments/${p.id}/${approve ? 'approve' : 'reject'}`, { method: 'POST', body: note ? { note: note.slice(0, 200) } : {} }); say(__(approve ? 'অনুমোদন হয়েছে' : 'বাতিল করা হয়েছে')); }
    catch (e) { say(e.message, true); }
    await reload(); setBusy(false);
  };
  const waiting = payments.filter(p => p.status === 'pending').length;
  return <><h3>{__('পেমেন্ট')} ({__('অপেক্ষায় {0}টি', [waiting])})</h3>
    {!payments.length ? <p>{__('এখনো কোনো জমা নেই')}</p> : <div className="scroll"><table><thead><tr>{['সময়', 'দোকান', 'Plan', 'টাকা', 'মাধ্যম', 'Transaction ID', 'অবস্থা'].map(h => <th key={h}>{__(h)}</th>)}<th /></tr></thead><tbody>
      {payments.map(p => <tr key={p.id}><td>{when(p.created_at)}</td><td><b>{p.shop}</b><br />{p.shop_name}</td><td>{p.plan_name} ({__('{0} দিন', [p.days])})</td><td>{money(p.amount)}</td><td>{tv(p.method)}<br />{p.sender}</td><td><b>{p.trx_id}</b></td><td className={'st-' + p.status}>{__(STATUS[p.status])}{p.note && <><br /><small>{p.note}</small></>}</td>
        <td className="acts">{p.status === 'pending' && <><button disabled={busy} onClick={() => setApprovePay(p)}>{__('অনুমোদন')}</button> <button disabled={busy} onClick={() => setRejectPay(p)}>{__('বাতিল')}</button></>}</td></tr>)}
    </tbody></table></div>}
    <ConfirmModal open={!!approvePay} title={__('পেমেন্ট অনুমোদন')} confirmLabel={__('অনুমোদন')}
      message={approvePay ? __('{0} account-এ টাকা মিলিয়ে দেখেছেন?', [tv(approvePay.method)]) + `\n${approvePay.shop} · ${money(approvePay.amount)} · ${approvePay.trx_id}` : ''}
      onConfirm={() => { const p = approvePay; setApprovePay(null); decide(p, true); }} onClose={() => setApprovePay(null)} />
    <PromptModal open={!!rejectPay} title={__('পেমেন্ট বাতিল')} initial={{}} submitLabel={__('বাতিল করুন')}
      fields={[{ key: 'note', label: __('বাতিলের কারণ (দোকান দেখতে পাবে)'), type: 'textarea' }]}
      onSubmit={vals => { const p = rejectPay; setRejectPay(null); decide(p, false, vals.note); }} onClose={() => setRejectPay(null)} /></>;
}

function PlanRow({ plan, save }) {
  const [f, setF] = useState(plan);
  useEffect(() => { setF(plan); }, [plan]);
  const input = (k, props) => <input {...props} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />;
  return <tr><td>{input('name', { maxLength: 60 })}</td><td>{input('price', { type: 'number', min: 1, step: '0.01' })}</td><td>{input('days', { type: 'number', min: 1, max: 3650 })}</td><td>{plan.active ? __('চালু') : __('বন্ধ আছে')}</td>
    <td className="acts"><button onClick={() => save(plan.id, { name: f.name, price: Number(f.price), days: Number(f.days) })}>{__('সেভ')}</button> <button onClick={() => save(plan.id, { active: !plan.active })}>{plan.active ? __('বন্ধ করুন') : __('চালু করুন')}</button></td></tr>;
}

export function Plans({ api, say, part }) {
  const [plans, setPlans] = useState([]), [f, setF] = useState(NEW_PLAN), [billing, setBilling] = useState(null);
  const load = () => api('/plans').then(setPlans).catch(e => say(e.message, true));
  useEffect(() => { load(); api('/billing').then(setBilling).catch(e => say(e.message, true)); }, []);
  const run = async (work, done) => { try { await work(); say(done); await load(); return true; } catch (e) { say(e.message, true); return false; } };
  const save = (id, body) => run(() => api(`/plans/${id}`, { method: 'PUT', body }), __('সেভ হয়েছে'));
  const add = async e => { e.preventDefault(); if (await run(() => api('/plans', { method: 'POST', body: { name: f.name, price: Number(f.price), days: Number(f.days) } }), __('সেভ হয়েছে'))) setF(NEW_PLAN); };
  const field = (k, label, props) => <input required placeholder={label} aria-label={label} {...props} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />;
  const bill = (k, label) => <label>{label}<input inputMode="numeric" maxLength={11} placeholder="01XXXXXXXXX" value={billing[k]} onChange={e => setBilling({ ...billing, [k]: e.target.value })} /></label>;
  return <>{part !== 'billing' && <><h3>{__('Plan')}</h3>
    {!!plans.length && <div className="scroll"><table><thead><tr>{['নাম', 'দাম', 'মেয়াদ (দিন)', 'অবস্থা'].map(h => <th key={h}>{__(h)}</th>)}<th /></tr></thead><tbody>{plans.map(p => <PlanRow key={p.id} plan={p} save={save} />)}</tbody></table></div>}
    <form className="superform" onSubmit={add}>{field('name', __('Plan-এর নাম'), { maxLength: 60 })}{field('price', __('দাম'), { type: 'number', min: 1, step: '0.01' })}{field('days', __('মেয়াদ (দিন)'), { type: 'number', min: 1, max: 3650 })}<button>{__('Plan যোগ করুন')}</button></form>
    </>}
    {part !== 'plans' && <><h3>{__('টাকা নেওয়ার নম্বর')}</h3>
    {billing && <form className="superform billing" onSubmit={e => { e.preventDefault(); run(() => api('/billing', { method: 'PUT', body: billing }), __('সেভ হয়েছে')); }}>
      {bill('bkash', __('বিকাশ নম্বর'))}{bill('nagad', __('নগদ নম্বর'))}<label className="wide">{__('দোকানের জন্য নির্দেশনা')}<textarea maxLength={500} rows={2} value={billing.note} onChange={e => setBilling({ ...billing, note: e.target.value })} /></label><button>{__('সেভ')}</button></form>}</>}</>;
}

export function Expiry({ api, say, shop, reload }) {
  const [date, setDate] = useState('');
  const [confirmExpiry, setConfirmExpiry] = useState(undefined); // undefined=closed, null=lifetime, date string=date
  const set = async expiresOn => {
    try { await api(`/shops/${shop.id}/subscription`, { method: 'PUT', body: { expiresOn } }); say(__('সেভ হয়েছে')); await reload(); }
    catch (e) { say(e.message, true); }
  };
  return <><h4>{__('মেয়াদ')}: {shop.name} ({shop.code})</h4><div className="superform"><input type="date" aria-label={__('মেয়াদ')} min="2000-01-01" max="2099-12-31" value={date} onChange={e => setDate(e.target.value)} /><button disabled={!date} onClick={() => setConfirmExpiry(date)}>{__('এই তারিখ পর্যন্ত')}</button><button onClick={() => setConfirmExpiry(null)}>{__('আজীবন')}</button></div>
  <ConfirmModal open={confirmExpiry !== undefined} title={__('মেয়াদ বদলান')} confirmLabel={__('বদলান')}
    message={__('{0} দোকানের মেয়াদ বদলাবেন?', [shop.name])}
    onConfirm={() => { const v = confirmExpiry; setConfirmExpiry(undefined); set(v); }} onClose={() => setConfirmExpiry(undefined)} /></>;
}
