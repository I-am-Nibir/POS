// @vitest-environment jsdom
// v15.4 Bug 2 regression: after a payment, the success banner + both receipt
// print buttons must stay until a genuinely new sale starts; the first product
// added into the empty cart drops them, and an out-of-stock tap must not
// reach dropStaleReceipt (the receipt stays reprintable).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import React from 'react';

const { api, receipt } = vi.hoisted(() => {
  const api = vi.fn(async (url, opts) => {
    if (url === '/products') return [
      { id: 1, name: 'Shirt', sku: 'SH-1', barcode: '', price: 100, stock: 10, low_stock: 2, category: '' },
      { id: 2, name: 'Pants', sku: 'PA-1', barcode: '', price: 200, stock: 10, low_stock: 2, category: '' },
      { id: 3, name: 'Sold Out Hat', sku: 'HA-1', barcode: '', price: 50, stock: 0, low_stock: 2, category: '' },
    ];
    if (url === '/customers') return [];
    if (url === '/receipt-settings') return { paper: '80', printMode: 'manual' };
    if (url === '/loyalty-settings') return { enabled: true, earnAmount: 100, earnPoints: 1, redeemValue: 1, minRedeemPoints: 10, maxRedeemPoints: 500 };
    if (url === '/rounding-settings') return { enabled: false };
    if (url === '/vat-settings') return { enabled: false, rate: 0, exempt: [] };
    if (url === '/sales' && opts?.method === 'POST') return { invoice: 'INV-1', change: 400, due: 0 };
    return {};
  });
  return { api, receipt: vi.fn(() => true) };
});

vi.mock('../App.jsx', () => ({ api, receipt }));
vi.mock('../Extra2.jsx', () => ({ CameraScan: () => null }));
vi.mock('../offline.js', () => ({
  isNet: () => false,
  qget: () => [],
  qadd: vi.fn(),
  syncQueue: async () => ({ done: 0, failed: [], blocked: false }),
  cacheGet: () => [],
  cacheSet: vi.fn(),
  subExpired: () => false,
}));
vi.mock('../store.js', () => ({ shopKey: k => k }));

import Sell from '../Sell.jsx';

async function completeOneSale() {
  sessionStorage.setItem('u', JSON.stringify({ username: 'admin', role: 'admin' }));
  render(<Sell dark={false} onToggleTheme={() => {}} />);
  // products load
  await screen.findByText('Shirt');
  // add Shirt, open payment, pay 500 cash for a 100 total
  fireEvent.click(screen.getByText('Shirt').closest('.prow'));
  fireEvent.click(screen.getByRole('button', { name: /পেমেন্ট করুন/ }));
  fireEvent.change(screen.getByPlaceholderText('ক্রেতার দেওয়া টাকা'), { target: { value: '500' } });
  fireEvent.click(screen.getByRole('button', { name: /নিশ্চিত করুন/ }));
  // success banner appears
  await screen.findByText(/বিল সম্পন্ন INV-1/);
}

describe('stale receipt (Bug 2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    document.body.innerHTML = '';
  });

  it('(1) after payment, banner + both print buttons are present', async () => {
    await completeOneSale();
    expect(screen.getByText(/বিল সম্পন্ন INV-1/)).toBeTruthy();
    expect(screen.getByText(/ফেরত দিন:/)).toBeTruthy();
    // print button inside the banner + receipt button in the toolbox
    expect(screen.getByRole('button', { name: /রসিদ প্রিন্ট/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /রসিদ$/ })).toBeTruthy();
    // cart is empty again after payment
    expect(screen.getByText(/কার্ট খালি/)).toBeTruthy();
  });

  it('(2) after the first product is added, success text and both print buttons are gone, cart has 1 item', async () => {
    await completeOneSale();
    fireEvent.click(screen.getByText('Shirt').closest('.prow'));
    await waitFor(() => expect(screen.queryByText(/বিল সম্পন্ন INV-1/)).toBeNull());
    expect(screen.queryByRole('button', { name: /রসিদ প্রিন্ট/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /রসিদ$/ })).toBeNull();
    // cart badge shows 1 line
    expect(document.querySelector('.badge')?.textContent).toBe('1');
  });

  it('(3) second product does not over-clear, and an out-of-stock tap does not drop the receipt', async () => {
    await completeOneSale();
    // out-of-stock tap: stock guard returns before dropStaleReceipt, so the
    // receipt (last) stays reprintable — the toolbox receipt button remains.
    fireEvent.click(screen.getByText('Sold Out Hat').closest('.prow'));
    expect(screen.getByRole('button', { name: /রসিদ$/ })).toBeTruthy();
    // first real product drops the banner
    fireEvent.click(screen.getByText('Shirt').closest('.prow'));
    await waitFor(() => expect(screen.queryByText(/বিল সম্পন্ন INV-1/)).toBeNull());
    // second product: cart grows to 2, nothing else is cleared — both names
    // now appear twice (product list + cart row)
    fireEvent.click(screen.getByText('Pants').closest('.prow'));
    await waitFor(() => expect(document.querySelector('.badge')?.textContent).toBe('2'));
    expect(screen.getAllByText('Shirt').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Pants').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/বিল সম্পন্ন INV-1/)).toBeNull();
  });
});
