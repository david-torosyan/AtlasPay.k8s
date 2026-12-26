import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('settings.local.json', import.meta.url);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function lookup(pod, user, database, query) {
  const output = execFileSync('kubectl', [
    '-n', 'atlaspay', 'exec', '-i', pod, '--', 'psql', '-XqAtw',
    '-v', 'ON_ERROR_STOP=1', '-U', user, '-d', database,
  ], {
    input: 'BEGIN READ ONLY;\n' + query + ';\nROLLBACK;\n',
    encoding: 'utf8', timeout: 20000,
  }).trim();
  if (!uuid.test(output)) throw new Error(database + ': expected exactly one match. Settings unchanged.');
  return output;
}

function sync() {
  const settings = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const config = settings.defaults;
  const email = (process.argv[2] || settings.destinationEmail || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Supply the exact destination email.');
  if (!uuid.test(config.FROM_ACCOUNT_ID) || !uuid.test(config.CUSTOMER_ID) ||
      !['AMD', 'EUR', 'USD'].includes(config.CURRENCY)) {
    throw new Error('Sync the source customer and funded account first.');
  }
  // Keep the address out of process arguments to kubectl and out of SQL syntax.
  const hex = Buffer.from(email).toString('hex');
  const recipient = lookup('identity-db-0', 'identity_app', 'atlaspay_identity', `
    SELECT DISTINCT r."CustomerId"
    FROM "Registrations" r JOIN "Users" u ON u."CustomerId" = r."CustomerId"
      AND u."KeycloakUserId" = r."KeycloakUserId"
    WHERE r."Status" = 'Completed'
      AND lower(r."Email") = lower(convert_from(decode('${hex}', 'hex'), 'UTF8'))
    LIMIT 2`);
  const account = lookup('finance-db-0', 'atlaspay', 'atlaspay_finance', `
    SELECT dest."Id" FROM accounts dest
    JOIN accounts src ON src."Currency" = dest."Currency" AND src."Id" <> dest."Id"
    WHERE src."Id" = '${config.FROM_ACCOUNT_ID}' AND src."CustomerId" = '${config.CUSTOMER_ID}'
      AND src."Currency" = '${config.CURRENCY}' AND src."Status" = 'Active'
      AND dest."CustomerId" = '${recipient}' AND dest."Status" = 'Active'
    LIMIT 2`);
  settings.destinationEmail = email;
  config.TO_ACCOUNT_ID = account;
  writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
  console.log('Saved one active ' + config.CURRENCY + ' destination. No funds moved.');
}

try {
  sync();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
