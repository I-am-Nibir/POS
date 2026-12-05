// Reward point-এর নিয়ম (শুধু admin)
import { useEffect, useState } from 'react';
import { api } from './App.jsx';
import { __ } from './i18n.js';
const defaults = { enabled: true, earnAmount: 100, earnPoints: 1, redeemValue: 1, minRedeemPoints: 10, maxRedeemPoints: 500 };

export default function LoyaltySettings() {
  const [s, setS] = useState(defaults), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  useEffect(() => { api('/loyalty-settings').then(x => setS({ ...defaults, ...x })).catch(e => setMsg({ t: e.message, bad: true })); }, []);
  const set = (k, v) => { setS(x => ({ ...x, [k]: v })); setMsg(null); };
  const save = async e => {
    e.preventDefault(); setBusy(true);
    try { setS(await api('/loyalty-settings', { method: 'PUT', body: s })); setMsg({ t: __('সেভ হয়েছে') }); }
    catch (x) { setMsg({ t: x.message, bad: true }); }
    setBusy(false);
  };
  const num = (k, label, step = '1') => <label>{__(label)}<input type="number" required min={step} step={step} value={s[k]} onChange={e => set(k, e.target.value === '' ? '' : Number(e.target.value))} /></label>;
  return <form className="form-card" onSubmit={save}>
    <label className="check"><input type="checkbox" checked={!!s.enabled} onChange={e => set('enabled', e.target.checked)} />{__('রিওয়ার্ড পয়েন্ট চালু')}</label>
    <p className="mut">{__('ডিসকাউন্ট বাদ দেওয়ার পর পণ্যের দামে (ভ্যাট ছাড়া) পয়েন্ট জমে। খুচরা ক্রেতা পয়েন্ট পায় না।')}</p>
    {num('earnAmount', 'কত টাকার কেনায় পয়েন্ট জমবে (৳)', '0.01')}{num('earnPoints', 'ওই টাকায় কত পয়েন্ট')}
    {num('redeemValue', 'প্রতি পয়েন্ট-এর মূল্য (৳)', '0.01')}{num('minRedeemPoints', 'কমপক্ষে কত পয়েন্ট ভাঙানো যাবে')}{num('maxRedeemPoints', 'এক বিলে সর্বোচ্চ কত পয়েন্ট')}
    <div className="note">{__('প্রতি ৳{0} কেনায় {1} পয়েন্ট। প্রতি পয়েন্ট ৳{2}।', [s.earnAmount || 0, s.earnPoints || 0, s.redeemValue || 0])}</div>
    <button className="primary" disabled={busy}>{__('সেভ')}</button>
    {msg && <p role="status" className={msg.bad ? 'suberr' : 'subok'}>{msg.t}</p>}
  </form>;
}
