import { optionsFor, request, required } from '../../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.FINANCE_URL || 'http://127.0.0.1:15016',
  transferId: required('TRANSFER_ID'),
  reason: __ENV.REASON || 'k6 test reversal',
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  request(config, 'POST', `/api/transfers/${config.transferId}/reverse`, 200, {
    requestId: crypto.randomUUID(),
    reason: config.reason,
  });
}
