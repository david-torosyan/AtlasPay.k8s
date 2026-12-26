import { optionsFor } from '../lib/job.js';
import { observe } from '../lib/worker.js';

const config = {
  vus: Number(__ENV.VUS || 1),
  iterations: Number(__ENV.ITERATIONS || 1),
  url: __ENV.PROMETHEUS_URL || 'http://127.0.0.1:9090',
  token: __ENV.PROMETHEUS_TOKEN,
  waitSeconds: Number(__ENV.WAIT_SECONDS || 120),
  metric: 'atlaspay_event_processing_attempts_total{job="notification-worker",outcome="success",source="deferred"}',
};

export const options = optionsFor(config);

export default function () {
  observe(config);
}
