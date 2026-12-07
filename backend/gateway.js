// Payment gateway abstraction (Phase 2 P1).
// SCAFFOLD ONLY: no real bKash/Nagad API calls are made here and no credentials
// are stored. Manual bKash/Nagad payments (cashier collects the money and records
// method=bkash/nagad on the sale) keep working exactly as before.
// To go live, an admin must set env vars and implement the marked integration
// points; see the "Phase 2 (v15 P1)" section at the end of README.md.
//
// Env:
//   GATEWAY_PROVIDER  bkash | nagad | none   (default: none)
//   GATEWAY_ENABLED   1 to enable            (default: off)
//   GATEWAY_SANDBOX   0 for production       (default: 1, sandbox)
const config = () => ({
  provider: process.env.GATEWAY_PROVIDER || 'none',
  enabled: process.env.GATEWAY_ENABLED === '1',
  sandbox: process.env.GATEWAY_SANDBOX !== '0',
});

const SUPPORTED = ['bkash', 'nagad'];

// Starts an online payment. Returns {ok:false, error} until a provider is
// configured AND its integration is implemented below.
async function initiatePayment({ provider, amount, orderRef }) {
  const cfg = config();
  if (!cfg.enabled) return { ok: false, error: 'Payment gateway is disabled. Set GATEWAY_ENABLED=1 and provider credentials to enable online payments.' };
  const p = provider || cfg.provider;
  if (!SUPPORTED.includes(p)) return { ok: false, error: `Unsupported gateway provider: ${p}` };
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return { ok: false, error: 'Invalid amount' };
  // REAL INTEGRATION POINT: call the provider's create-payment API here with
  // credentials from env (never hardcoded):
  //   bKash: BKASH_USERNAME, BKASH_PASSWORD, BKASH_APP_KEY, BKASH_APP_SECRET
  //   Nagad: NAGAD_MERCHANT_ID, NAGAD_MERCHANT_KEY (and public/private keys)
  // Return {ok:true, paymentUrl, reference, raw} on success.
  return { ok: false, error: `Online ${p} payments are not configured yet. See README (Phase 2 v15 P1 section) for the credentials needed.` };
}

// SIGNATURE VERIFICATION POINT: verify the provider's webhook signature here
// (bKash/Nagad send signed callbacks). Until a signing secret is configured
// this returns false, so no callback is ever trusted.
function verifySignature(provider, body, headers) {
  void provider; void body; void headers;
  return false;
}

// Handles a provider webhook/callback. Returns {ok, status, error}.
// The route using this must NOT require a JWT: providers cannot sign in.
async function handleCallback(provider, body, headers) {
  const cfg = config();
  if (!cfg.enabled) return { ok: false, status: 503, error: 'Payment gateway is disabled' };
  if (!SUPPORTED.includes(provider)) return { ok: false, status: 400, error: `Unsupported gateway provider: ${provider}` };
  if (!verifySignature(provider, body, headers)) return { ok: false, status: 401, error: 'Invalid webhook signature' };
  // REAL INTEGRATION POINT: after signature verification, look up the
  // payment_attempts row by reference, verify the amount/status with the
  // provider, then mark the sale reconciliation_status verified/failed.
  return { ok: false, status: 501, error: `Webhook handling is not implemented for ${provider}` };
}

module.exports = { config, initiatePayment, verifySignature, handleCallback, SUPPORTED };
