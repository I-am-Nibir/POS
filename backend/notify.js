// SMS / WhatsApp notification abstraction (Phase 2 P1).
// Sending is OFF by default and no provider key is ever hardcoded.
// Templates only render text; the actual send happens in `send`, which returns
// {sent:false, reason} until a provider is configured.
//
// Env:
//   NOTIFY_ENABLED   1 to enable            (default: off)
//   NOTIFY_PROVIDER  e.g. twilio | sslwireless | none   (default: none)
// Provider credentials (API key / sender id) belong in env vars, never in code.
const config = () => ({
  enabled: process.env.NOTIFY_ENABLED === '1',
  provider: process.env.NOTIFY_PROVIDER || 'none',
});

const templates = {
  due_reminder: ({ name, due, shop }) =>
    `Hello ${name}, your due at ${shop} is ৳${Number(due || 0).toFixed(2)}. Please pay at your convenience. Thank you!`,
  offer: ({ name, text, shop }) =>
    `Hello ${name}, ${text} - ${shop}`,
  digital_receipt: ({ name, invoice, total, shop }) =>
    `Hello ${name}, your receipt ${invoice} from ${shop}: total ৳${Number(total || 0).toFixed(2)}. Thank you for shopping with us!`,
};

function render(name, vars) {
  const t = templates[name];
  if (!t) throw new Error('Unknown notification template: ' + name);
  return t(vars || {});
}

// Renders + (when enabled and a provider is configured) sends one message.
// Today this always reports not-sent: there is no provider integration yet.
async function send({ channel, to, template, vars }) {
  const cfg = config();
  const message = render(template, vars);
  if (!cfg.enabled) return { sent: false, reason: 'Notifications are disabled (NOTIFY_ENABLED is not 1)', message };
  if (!to) return { sent: false, reason: 'No recipient phone number', message };
  // PROVIDER INTEGRATION POINT: call the configured SMS/WhatsApp provider here
  // (e.g. Twilio, SSL Wireless, Meta WhatsApp Cloud API) with credentials
  // from env vars. Return {sent:true, providerMessageId} on success.
  return { sent: false, reason: `No ${channel || 'sms'} provider is configured (NOTIFY_PROVIDER=${cfg.provider})`, message };
}

module.exports = { config, templates, render, send };
