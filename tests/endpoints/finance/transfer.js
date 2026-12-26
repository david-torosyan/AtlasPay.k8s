import { optionsFor, request, required } from '../../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.FINANCE_URL || 'http://127.0.0.1:15016',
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
  request(config, 'POST', '/api/transfers', 200, {
    requestId: crypto.randomUUID(),
    fromAccountId: config.fromAccountId,
    toAccountId: config.toAccountId,
    amount: config.amount + __ITER * config.transferStep,
    currency: config.currency,
  });
}
