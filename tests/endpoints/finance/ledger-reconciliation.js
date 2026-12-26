import { optionsFor, request } from '../../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.FINANCE_URL || 'http://127.0.0.1:15016',
};

export const options = optionsFor(config);

export default function () {
  request(config, 'GET', '/api/ledger/reconciliation');
}
