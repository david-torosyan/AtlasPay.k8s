import { expect, optionsFor, request, required } from '../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.WEB_URL || 'http://127.0.0.1:5190',
  token: required('BEARER_TOKEN'),
};

export const options = optionsFor(config);

export default function () {
  const profile = request(config, 'GET', '/api/profile');
  expect(profile.id, 'profile contains an AtlasPay user ID');
  const accounts = request(config, 'GET', '/gateway/finance/api/accounts');
  expect(Array.isArray(accounts), 'accounts returned');
  request(config, 'GET', '/gateway/notification/api/notification-channels');
  request(config, 'GET', '/gateway/notification/api/notification-preferences/' + profile.id);
  request(config, 'GET', '/gateway/notification/api/account-notification-preferences/' + profile.id);
}
