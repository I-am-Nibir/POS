// Bangladeshi mobile numbers.
// Accepted: 11 digits starting 01[3-9] (e.g. 01712345678), or the +880 form
// (e.g. +8801712345678). Spaces and dashes are stripped first.
// Stored form is always the 11-digit 01... form. Anything else -> null.
export function normalizePhone(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\s-]/g, '');
  let digits = cleaned;
  if (digits.startsWith('+880')) digits = '0' + digits.slice(4);
  else if (digits.startsWith('+')) return null; // other country codes are not accepted
  return /^01[3-9]\d{8}$/.test(digits) ? digits : null;
}
export function validPhone(raw) { return normalizePhone(raw) !== null; }
