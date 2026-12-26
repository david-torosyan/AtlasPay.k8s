import { expect, optionsFor, request, required } from '../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.WEB_URL || 'http://127.0.0.1:5190',
  token: required('BEARER_TOKEN'),
  fromAccountId: required('FROM_ACCOUNT_ID'),
  toAccountId: required('TO_ACCOUNT_ID'),
  amount: Number(__ENV.AMOUNT || 1),
  transferStep: Number(__ENV.TRANSFER_STEP || 0),
  currency: __ENV.CURRENCY || 'USD',
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  const path = '/gateway/finance/api/transfers';
  const created = request(config, 'POST', path, 200, {
    requestId: crypto.randomUUID(),
    fromAccountId: config.fromAccountId,
    toAccountId: config.toAccountId,
    amount: config.amount + __ITER * config.transferStep,
    currency: config.currency,
  });
  expect(created.transferId, 'transfer created');
  const transfer = request(config, 'GET', path + '/' + created.transferId);
  expect(transfer.id === created.transferId && transfer.status === 'Completed', 'transfer completed');
  request(config, 'GET', path + '/' + config.fromAccountId + '/transactions?page=1&pageSize=20');
}
