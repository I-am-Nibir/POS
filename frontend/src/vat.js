// backend/vat.js-এর সাথে একই হিসাব
export const vatDefaults = { enabled: false, rate: 0, exempt: [], bin: '', inclusive: false };
export const vatRate = (rule, productId) => (rule.enabled && !rule.exempt.includes(productId) ? rule.rate : 0);
