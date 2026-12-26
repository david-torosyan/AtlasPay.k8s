import { flag, optionsFor, request, required } from '../../lib/job.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.NOTIFICATION_URL || 'http://127.0.0.1:15100',
  token: required('NOTIFICATION_ADMIN_TOKEN'),
  channel: Number(__ENV.CHANNEL || 1),
  isActive: flag('IS_ACTIVE', true),
  writes: true,
};

export const options = optionsFor(config);

export default function () {
  request(config, 'PUT', '/api/notification-channels', 204, {
    channel: config.channel,
    isActive: config.isActive,
  });
}
