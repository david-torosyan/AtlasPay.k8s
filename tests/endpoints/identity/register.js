import { optionsFor, request, required, testEmail } from '../../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.IDENTITY_URL || 'http://127.0.0.1:17001',
  token: required('IDENTITY_TOKEN'),
  customerId: required('CUSTOMER_ID'),
  firstName: __ENV.FIRST_NAME || 'Atlas',
  lastName: __ENV.LAST_NAME || 'Test',
  email: required('EMAIL'),
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  request(config, 'POST', '/api/users', 200, {
    requestId: crypto.randomUUID(),
    customerId: config.customerId === 'auto' ? crypto.randomUUID() : config.customerId,
    email: testEmail(config.email),
    firstName: config.firstName,
    lastName: config.lastName,
  });
}
