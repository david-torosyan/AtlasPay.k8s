import { expect, optionsFor, request, required } from '../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.WEB_URL || 'http://127.0.0.1:5190',
  token: required('BEARER_TOKEN'),
  currency: __ENV.CURRENCY || 'USD',
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  const path = '/gateway/finance/api/accounts';
  const account = request(config, 'POST', path, 201, { currency: config.currency });
  expect(account.accountId, 'account created');
  const accountPath = path + '/' + account.accountId;
  for (const action of ['activate', 'freeze', 'unfreeze']) {
    request(config, 'POST', accountPath + '/' + action, 204);
  }
  const current = request(config, 'GET', accountPath);
  expect(current.status === 'Active', 'account is active after unfreezing');
}
