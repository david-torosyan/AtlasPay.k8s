import { optionsFor, request, required, testEmail } from '../../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.WEB_URL || 'http://127.0.0.1:5190',
  firstName: __ENV.FIRST_NAME || 'Atlas',
  lastName: __ENV.LAST_NAME || 'Test',
  email: required('EMAIL'),
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  request(config, 'POST', '/api/registration', 200, {
    firstName: config.firstName,
    lastName: config.lastName,
    email: testEmail(config.email),
  });
}
