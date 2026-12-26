import { expect, flag, optionsFor, request, required } from '../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.WEB_URL || 'http://127.0.0.1:5190',
  token: required('BEARER_TOKEN'),
  notificationType: Number(__ENV.NOTIFICATION_TYPE || 3),
  channel: Number(__ENV.CHANNEL || 1),
  enabled: flag('ENABLED', true),
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  const profile = request(config, 'GET', '/api/profile');
  expect(profile.id, 'profile contains an AtlasPay user ID');
  const path = '/gateway/notification/api/notification-preferences';
  request(config, 'PUT', path, 204, {
    userId: profile.id,
    notificationType: config.notificationType,
    channel: config.channel,
    enabled: config.enabled,
  });
  const preferences = request(config, 'GET', path + '/' + profile.id);
  expect(Array.isArray(preferences) && preferences.some(item =>
    item.notificationType === config.notificationType &&
    item.channel === config.channel && item.enabled === config.enabled),
    'saved preference matches');
}
