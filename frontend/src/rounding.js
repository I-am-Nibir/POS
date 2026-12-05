// backend/rounding.js-এর একই হিসাব (বিক্রির আগে অঙ্ক দেখানো ও অফলাইন বিক্রির জন্য)
export const roundingDefaults = { enabled: true, threshold: 70, apply: 'all' };
export function roundingFor(amount, rule, method) {
  if (!rule.enabled || (rule.apply === 'cash' && method !== 'cash')) return 0;
  const paisa = Math.round(amount * 100), part = paisa % 100;
  if (!part) return 0;
  return (part > rule.threshold ? 100 - part : -part) / 100;
}
