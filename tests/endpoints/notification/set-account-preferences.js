import { flag, optionsFor, request, required } from '../../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.NOTIFICATION_URL || 'http://127.0.0.1:15100',
  token: required('BEARER_TOKEN'),
  userId: required('USER_ID'),
  accountId: required('ACCOUNT_ID'),
  notificationType: Number(__ENV.NOTIFICATION_TYPE || 3),
  channel: Number(__ENV.CHANNEL || 1),
  enabled: flag('ENABLED', true),
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  request(config, 'PUT', '/api/account-notification-preferences', 204, {
    userId: config.userId,
    accountId: config.accountId,
    notificationType: config.notificationType,
    channel: config.channel,
    enabled: config.enabled,
  });
}
