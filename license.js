// Foldshot Pro: Polar license keys, checked from the browser (Polar's customer-portal API allows CORS).
// The key is kept in this browser's localStorage; nothing else is sent anywhere.
export const POLAR = {
  api: 'https://api.polar.sh/v1/customer-portal/license-keys',
  orgId: '3031b68f-a5f1-45ee-a9b0-b52cd7c13f12',
  benefitId: 'fa57351f-5fb8-4221-a210-5032de300170',
  checkoutUrl: 'https://buy.polar.sh/polar_cl_rK7vlrWDcrUhaa2UOOsWzcVZxfpFdQ3fbOOxA1x97w8',
};
const KEY = 'foldshot.license';
const RECHECK_MS = 7 * 86_400_000;
const GRACE_MS = 30 * 86_400_000;

export const isConfigured = () => !POLAR.benefitId.startsWith('REPLACE_');

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}
function save(v) {
  try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
}

async function post(path, body) {
  let res;
  try {
    res = await fetch(`${POLAR.api}/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organization_id: POLAR.orgId, ...body }),
    });
  } catch { throw new Error('network'); }
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  if (res.ok) return data;
  if (res.status === 404) throw new Error('invalid');
  if (res.status === 403 && /limit/i.test(JSON.stringify(data))) throw new Error('limit');
  if (res.status === 403) throw new Error('revoked');
  throw new Error('server');
}

export function isPro() {
  const lic = load();
  if (!lic || lic.status !== 'granted') return false;
  return Date.now() - (lic.checkedAt || 0) < GRACE_MS;
}

export async function revalidateIfDue() {
  const lic = load();
  if (!lic || Date.now() - (lic.checkedAt || 0) < RECHECK_MS) return isPro();
  try {
    const v = await post('validate', { key: lic.key, activation_id: lic.activationId, benefit_id: POLAR.benefitId });
    save({ ...lic, status: v?.status || 'granted', checkedAt: Date.now() });
  } catch (e) {
    if (e.message === 'invalid' || e.message === 'revoked') save({ ...lic, status: 'revoked', checkedAt: Date.now() });
  }
  return isPro();
}

export async function activate(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key) throw new Error('invalid');
  const check = await post('validate', { key, benefit_id: POLAR.benefitId });
  if (check?.benefit_id && check.benefit_id !== POLAR.benefitId) throw new Error('wrong_product');
  const act = await post('activate', { key, label: `Foldshot web (${navigator.platform || 'browser'})` });
  save({ key, activationId: act?.id, status: act?.license_key?.status || 'granted', checkedAt: Date.now() });
  return true;
}

export async function deactivate() {
  const lic = load();
  if (lic?.activationId) { try { await post('deactivate', { key: lic.key, activation_id: lic.activationId }); } catch { /* remove locally anyway */ } }
  save(null);
}

export const MESSAGES = {
  invalid: 'That key was not found. Check for typos (copy it from your Polar receipt).',
  wrong_product: 'That key belongs to a different product.',
  limit: 'This key has reached its activation limit. Deactivate it in another browser first.',
  revoked: 'This key is no longer active.',
  network: 'Could not reach the license server. Check your connection and try again.',
  server: 'The license server had a problem. Please try again in a minute.',
};
