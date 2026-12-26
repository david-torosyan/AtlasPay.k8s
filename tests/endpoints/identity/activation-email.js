import { optionsFor, request, required } from '../../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.IDENTITY_URL || 'http://127.0.0.1:17001',
  token: required('IDENTITY_TOKEN'),
  customerId: required('CUSTOMER_ID'),
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  request(config, 'POST', `/api/users/by-customer/${config.customerId}/activation-email`, 204);
}
