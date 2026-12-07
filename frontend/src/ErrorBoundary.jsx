// React error boundary — catches render crashes so the app shows a recovery
// screen instead of a white screen. Wrap the whole app in main.jsx.
import React from 'react';
import { __ } from './i18n.js';

export class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('UI crash caught by ErrorBoundary', error, info); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: '#111827', color: '#e5e7eb', fontFamily: 'Inter,"Hind Siliguri","Noto Sans Bengali","SolaimanLipi",system-ui,-apple-system,"Segoe UI","Nirmala UI",sans-serif' }}>
      <div style={{ maxWidth: 480, background: '#1f2937', borderRadius: 12, padding: 24 }}>
        <h2 style={{ marginTop: 0 }}>{__('কিছু একটা ভুল হয়েছে')}</h2>
        <p style={{ color: '#d1d5db' }}>{__('পাতাটি লোড করতে সমস্যা হয়েছে। আপনার কাজ হারায়নি — বিক্রির তথ্য সার্ভারে থাকে।')}</p>
        <p style={{ fontSize: 13, color: '#9ca3af', wordBreak: 'break-word' }}>{String(this.state.error?.message || this.state.error)}</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={{ padding: '10px 16px', borderRadius: 6, border: 0, background: '#0f766e', color: '#fff', fontWeight: 700, cursor: 'pointer' }} onClick={() => this.setState({ error: null })}>{__('আবার চেষ্টা করুন')}</button>
          <button type="button" style={{ padding: '10px 16px', borderRadius: 6, border: '1px solid #4b5563', background: 'transparent', color: '#e5e7eb', cursor: 'pointer' }} onClick={() => location.reload()}>{__('পাতা রিলোড করুন')}</button>
        </div>
      </div>
    </div>;
  }
}
export default ErrorBoundary;
