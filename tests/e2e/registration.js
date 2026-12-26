import { expect, optionsFor, request, required, testEmail } from '../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.WEB_URL || 'http://127.0.0.1:5190',
  firstName: __ENV.FIRST_NAME || 'Atlas',
  lastName: __ENV.LAST_NAME || 'Test',
  email: required('EMAIL'),
  identityUrl: __ENV.IDENTITY_URL || 'http://127.0.0.1:17001',
  identityToken: required('IDENTITY_TOKEN'),
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  const created = request(config, 'POST', '/api/registration', 200, {
    firstName: config.firstName,
    lastName: config.lastName,
    email: testEmail(config.email),
  });
  expect(created.customerId && created.userId, 'registration returned both IDs');
  const identity = { url: config.identityUrl, token: config.identityToken };
  const user = request(identity, 'GET', '/api/users/by-customer/' + created.customerId);
  expect(user.id === created.userId, 'registered user found in Identity');
}
