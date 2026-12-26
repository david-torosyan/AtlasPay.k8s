import { optionsFor, request, required } from '../../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.FINANCE_URL || 'http://127.0.0.1:15016',
  token: required('BEARER_TOKEN'),
  accountId: required('ACCOUNT_ID'),
  page: Number(__ENV.PAGE || 1),
  pageSize: Number(__ENV.PAGE_SIZE || 20),
};

export const options = optionsFor(config);

export default function () {
  request(config, 'GET', `/api/transfers/${config.accountId}/transactions?page=${config.page}&pageSize=${config.pageSize}`);
}
