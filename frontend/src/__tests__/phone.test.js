// Unit tests for the shared Bangladeshi mobile validation (phone.js).
// Run: npm test   (vitest, node environment — no DOM needed for these pure fns)
import { describe, it, expect } from 'vitest';
import { normalizePhone, validPhone } from '../phone.js';

describe('normalizePhone', () => {
  it('accepts 11-digit 01[3-9] numbers as-is', () => {
    expect(normalizePhone('01712345678')).toBe('01712345678');
    expect(normalizePhone('01999999999')).toBe('01999999999');
    expect(normalizePhone('01300000000')).toBe('01300000000');
  });
  it('normalises the +880 form to the 01... form', () => {
    expect(normalizePhone('+8801712345678')).toBe('01712345678');
    expect(normalizePhone('+880 191-1111 111')).toBe('01911111111');
  });
  it('strips spaces and dashes first', () => {
    expect(normalizePhone('0171 234-5678')).toBe('01712345678');
  });
  it('rejects anything else', () => {
    for (const bad of ['', '   ', '12345', '01234567890', '0171234567', '017123456789', '+8801212345678', '+441234567890', 'abc', null, undefined, 1712345678]) {
      expect(normalizePhone(bad)).toBe(null);
    }
  });
});

describe('validPhone', () => {
  it('is true only for accepted numbers', () => {
    expect(validPhone('01712345678')).toBe(true);
    expect(validPhone('+8801712345678')).toBe(true);
    expect(validPhone('12345')).toBe(false);
    expect(validPhone('')).toBe(false);
  });
});
