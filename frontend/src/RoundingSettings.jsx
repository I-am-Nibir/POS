// পয়সা round করার নিয়ম (শুধু admin)
import { useEffect, useState } from 'react';
import { api } from './App.jsx';
import { __ } from './i18n.js';
import { roundingFor } from './rounding.js';

export default function RoundingSettings() {
  const [f, setF] = useState(null), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => { api('/rounding-settings').then(setF).catch(e => setMsg({ t: e.message, bad: true })); }, []);
  if (!f) return <p>{msg ? msg.t : __('লোড হচ্ছে...')}</p>;
  const set = x => { setF({ ...f, ...x }); setMsg(null); };
  const threshold = Number(f.threshold), valid = f.threshold !== '' && Number.isInteger(threshold) && threshold >= 0 && threshold <= 99;
  const save = async e => {
    e.preventDefault(); setBusy(true);
    try {
      setF(await api('/rounding-settings', { method: 'PUT', body: { enabled: f.enabled, threshold, apply: f.apply } }));
      setMsg({ t: __('সেভ হয়েছে') });
    } catch (x) { setMsg({ t: x.message, bad: true }); }
    setBusy(false);
  };
  const samples = valid ? [...new Set([100.25, 100 + threshold / 100, 100 + Math.min(99, threshold + 1) / 100, 100.99])].sort((a, b) => a - b) : [];
  return <form className="form-card" onSubmit={save}>
    <p>{__('বিলের পয়সার অংশ নিজে থেকে পুরো টাকায় রাউন্ড হয়। রসিদে আলাদা করে দেখানো হয়।')}</p>
    <label className="check"><input type="checkbox" checked={f.enabled} onChange={e => set({ enabled: e.target.checked })} />{__('রাউন্ডিং চালু')}</label>
    <fieldset disabled={!f.enabled}>
      <label>{__('সীমা (পয়সা, ০ থেকে ৯৯)')}<input type="number" min="0" max="99" step="1" required value={f.threshold} onChange={e => set({ threshold: e.target.value })} /></label>
      <div className="presets">{[[70, 'ডিফল্ট (৭০ পয়সা)'], [49, 'সাধারণ নিয়ম (৫০ পয়সা থেকে উপরে)'], [99, 'সবসময় নিচে (দোকান বহন করে)'], [0, 'সবসময় উপরে (ক্রেতা দেয়)']].map(([v, l]) => <button type="button" key={v} className={threshold === v ? 'on' : ''} onClick={() => set({ threshold: v })}>{__(l)}</button>)}</div>
      <label>{__('কোন বিক্রিতে খাটবে')}<select value={f.apply} onChange={e => set({ apply: e.target.value })}><option value="all">{__('সব পেমেন্ট মাধ্যমে')}</option><option value="cash">{__('শুধু ক্যাশ বিক্রিতে')}</option></select></label>
    </fieldset>
    {f.enabled && valid && <div className="note"><b>{__('{0} পয়সার বেশি হলে পরের টাকা (ক্রেতা দেয়), নাহলে পয়সা বাদ (দোকান বহন করে)।', [threshold])}</b>
      <ul>{samples.map(x => { const to = x + roundingFor(x, { ...f, threshold }, 'cash'); return <li key={x}>৳{x.toFixed(2)} → <b>৳{to.toFixed(0)}</b> · {to < x ? __('দোকান বহন করে') : __('ক্রেতা দেয়')}</li>; })}</ul></div>}
    <button className="primary" disabled={busy || !valid}>{__('সেভ')}</button>
    {msg && <p role="status" className={msg.bad ? 'suberr' : 'subok'}>{msg.t}</p>}
  </form>;
}
