// Shared in-app modal components — replaces window.prompt/confirm/alert everywhere.
// Usage: <ConfirmModal open title message confirmLabel onConfirm onClose />
//        <PromptModal open title fields={[{key,label,type,placeholder,required}]} initial onSubmit onClose />
//        <Modal open title onClose>children</Modal>  + <NoticeModal open message kind onClose />
import { useState, useEffect } from 'react';
import { __ } from './i18n.js';
import { X } from 'lucide-react';

export function Modal({ open, title, onClose, children, wide, dlgClass }) {
  useEffect(() => {
    if (!open) return;
    const k = e => { if (e.key === 'Escape' && onClose) onClose(); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return <div className="mdl" role="dialog" aria-modal="true" aria-label={title || ''} onClick={onClose}>
    <div className={'dlg' + (dlgClass ? ' ' + dlgClass : '')} style={wide ? { maxWidth: 720 } : { maxWidth: 420 }} onClick={e => e.stopPropagation()}>
      <div className="dh"><b>{title}</b><button type="button" aria-label={__('বন্ধ')} onClick={onClose}><X size={16} /></button></div>
      <div className="pb" style={{ display: 'block' }}>{children}</div>
    </div>
  </div>;
}

// variant: 'warn' gives an amber confirm button + amber top border, so a
// due-collect confirmation no longer looks like an ordinary green submit.
export function ConfirmModal({ open, title, message, rows, confirmLabel, danger, variant, busy, onConfirm, onClose }) {
  const cls = variant === 'warn' ? 'b-warn' : danger ? 'b-void' : 'b-pay';
  return <Modal open={open} title={title || __('নিশ্চিত করুন')} onClose={onClose} dlgClass={variant === 'warn' ? 'warn' : ''}>
    {rows ? <dl className="confirm-rows">{rows.map(([k, v, strong], i) => <div key={i} className={strong ? 'strong' : ''}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      : <p style={{ margin: '0 0 14px', whiteSpace: 'pre-wrap' }}>{message}</p>}
    <div className="df" style={{ border: 0, padding: 0 }}>
      <button type="button" onClick={onClose}>{__('বাতিল')}</button>
      <button type="button" className={cls} disabled={busy} onClick={onConfirm}>
        {busy ? <span className="spin" aria-hidden="true" /> : null}{confirmLabel || __('নিশ্চিত করুন')}
      </button>
    </div>
  </Modal>;
}

// fields: [{key,label,type:'text'|'number'|'password'|'textarea',placeholder,required,min,step,validate}]
// validate: optional fn(value) -> '' when ok, or an error message string to show inline.
export function PromptModal({ open, title, fields = [], initial = {}, submitLabel, onSubmit, onClose }) {
  const [vals, setVals] = useState(initial);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setVals(initial); setErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const submit = () => {
    for (const f of fields) {
      if (f.validate) { const m = f.validate(vals[f.key]); if (m) { setErr(m); return; } }
      if (f.required && !String(vals[f.key] ?? '').trim()) { setErr(__('এই ঘরটি পূরণ করুন')); return; }
      if (f.minLength && String(vals[f.key] || '').length < f.minLength) { setErr(__('কমপক্ষে {0} অক্ষর লিখুন', [f.minLength])); return; }
    }
    onSubmit(vals);
  };
  return <Modal open={open} title={title} onClose={onClose}>
    <div style={{ display: 'grid', gap: 10 }}>
      {fields.map(f => <label key={f.key} style={{ display: 'grid', gap: 4, fontWeight: 600 }}>
        {f.label}
        {f.type === 'textarea'
          ? <textarea rows={3} placeholder={f.placeholder || ''} value={vals[f.key] ?? ''} onChange={e => setVals(v => ({ ...v, [f.key]: e.target.value }))} />
          : <input type={f.type || 'text'} min={f.min} step={f.step} placeholder={f.placeholder || ''} autoFocus={f === fields[0]} value={vals[f.key] ?? ''} onChange={e => setVals(v => ({ ...v, [f.key]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') submit(); }} />}
      </label>)}
      {err && <div className="msg err" role="alert" style={{ margin: 0 }}>{err}</div>}
      <div className="df" style={{ border: 0, padding: 0 }}>
        <button type="button" onClick={onClose}>{__('বাতিল')}</button>
        <button type="button" className="b-pay" onClick={submit}>{submitLabel || __('ঠিক আছে')}</button>
      </div>
    </div>
  </Modal>;
}

// Inline notice (replaces alert() for informational messages shown in a modal).
export function NoticeModal({ open, title, message, onClose }) {
  return <Modal open={open} title={title || __('বার্তা')} onClose={onClose}>
    <p style={{ margin: '0 0 14px', whiteSpace: 'pre-wrap' }}>{message}</p>
    <div className="df" style={{ border: 0, padding: 0, justifyContent: 'flex-end' }}>
      <button type="button" className="b-pay" onClick={onClose}>{__('ঠিক আছে')}</button>
    </div>
  </Modal>;
}
