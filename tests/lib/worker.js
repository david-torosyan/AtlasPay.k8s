import { sleep } from 'k6';
import { expect, request } from './job.js';

function successes(config) {
  const query = 'sum(' + config.metric + ') or vector(0)';
  const data = request(config, 'GET', '/api/v1/query?query=' + encodeURIComponent(query));
  expect(data.status === 'success' && data.data.result.length === 1, 'Prometheus returned a count');
  return Number(data.data.result[0].value[1]);
}

// Run against an isolated worker with queued work or a separate producer job.
export function observe(config) {
  const baseline = successes(config);
  const deadline = Date.now() + config.waitSeconds * 1000;
  let current = baseline;
  while (current <= baseline && Date.now() < deadline) {
    sleep(Math.max(0, Math.min(5, (deadline - Date.now()) / 1000)));
    current = successes(config);
  }
  expect(current > baseline, 'worker processed new work');
}
