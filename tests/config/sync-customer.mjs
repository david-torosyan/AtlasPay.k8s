import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const file = name => new URL(name, import.meta.url);
const read = name => readFileSync(file(name), 'utf8').replace(/^\uFEFF/, '').trim();

async function sync() {
  const settings = JSON.parse(read(existsSync(file('settings.local.json'))
    ? 'settings.local.json' : 'settings.example.json'));
  const config = settings.defaults;
  const token = process.env.BEARER_TOKEN || (existsSync(file('customer.token')) && read('customer.token'));
  if (!token) throw new Error('Supply the test user access token in customer.token or BEARER_TOKEN.');

  async function get(path) {
    const url = new URL(path, config.WEB_URL);
    if (url.protocol !== 'https:' && !['atlaspay.test', 'localhost', '127.0.0.1'].includes(url.hostname)) {
      throw new Error('Use HTTPS for remote Web targets.');
    }
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(path + ' returned HTTP ' + response.status);
    return response.json();
  }

  const profile = await get('/api/profile');
  if (!profile.id || !profile.customerId || !profile.keycloakUserId) throw new Error('Incomplete profile.');
  if (settings.customerEmail) {
    // Web has already authenticated this same token. Match its claims to the returned profile.
    const user = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (user.sub !== profile.keycloakUserId ||
        user.email?.toLowerCase() !== settings.customerEmail.toLowerCase()) {
      throw new Error('The token does not match the configured customer email and profile.');
    }
  }
  const accounts = await get('/gateway/finance/api/accounts');
  const owned = accounts.filter(a => a.customerId === profile.customerId);
  const active = owned.filter(a => a.status === 'Active');
  const destination = source => active.find(a =>
    a.accountId !== source.accountId && a.currency === source.currency);
  // Each VU starts at the same amount and increments independently.
  const starts = settings.transferStarts || { [config.CURRENCY]: config.AMOUNT };
  const count = config.VUS * config.ITERATIONS;
  const increase = (config.ITERATIONS - 1) * (config.TRANSFER_STEP || 0) / 2;
  let source;
  for (const [currency, start] of Object.entries(starts)) {
    const total = count * (Number(start) + increase);
    source = active.find(a => a.currency === currency && a.balance >= total && destination(a));
    if (source) break;
  }
  const target = !settings.destinationEmail && source && destination(source);
  source ??= active[0] || owned[0];
  const history = source && await get('/gateway/finance/api/transfers/' +
    encodeURIComponent(source.accountId) + '/transactions?page=1&pageSize=20');

  Object.assign(config, {
    CUSTOMER_ID: profile.customerId,
    USER_ID: profile.id,
    KEYCLOAK_USER_ID: profile.keycloakUserId,
    ACCOUNT_ID: source?.accountId || '',
    CURRENCY: source?.currency || config.CURRENCY,
    AMOUNT: starts[source?.currency] ?? config.AMOUNT,
    FROM_ACCOUNT_ID: source?.status === 'Active' && source.balance >= count * (Number(starts[source.currency]) + increase)
      ? source.accountId : '',
    TO_ACCOUNT_ID: target ? target.accountId : '',
    TRANSFER_ID: history?.items[0]?.id || '',
  });
  for (const [job, status] of [['activate', 'Pending'], ['unfreeze', 'Frozen']]) {
    const key = 'endpoints/finance/' + job;
    settings.jobs[key] ??= {};
    settings.jobs[key].ACCOUNT_ID = owned.find(a => a.status === status)?.accountId || '';
  }
  writeFileSync(file('settings.local.json'), JSON.stringify(settings, null, 2) + '\n');
  console.log('Updated settings.local.json from the current profile and ' + owned.length + ' accounts.');
  if (settings.destinationEmail) console.warn('Revalidate the recipient with node config/sync-destination.mjs.');
  else if (!target) console.warn('No same-currency pair funded for a full run. Destination left blank.');
  if (!config.TRANSFER_ID) console.warn('No recent transfer found for this account.');
}

sync().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
