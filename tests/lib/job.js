import http from 'k6/http';
import { check, fail } from 'k6';

export function required(name) {
  const value = (__ENV[name] || '').trim();
  if (!value) throw new Error('Set ' + name + ' before running this job');
  return value;
}

export function flag(name, fallback) {
  const value = __ENV[name] || String(fallback);
  if (value !== 'true' && value !== 'false') throw new Error(name + ' must be true or false');
  return value === 'true';
}

export function testEmail(template) {
  return template.replace('{id}', crypto.randomUUID());
}

export function optionsFor(config) {
  const { vus, iterations, writes } = config;
  if (![vus, iterations].every(n => Number.isInteger(n) && n > 0)) {
    throw new Error('VUS and ITERATIONS must be positive integers');
  }
  if (writes && __ENV.ALLOW_WRITES !== 'true') {
    throw new Error('Use ALLOW_WRITES=true only with disposable test data');
  }
  if (config.email && vus * iterations > 1 && !config.email.includes('{id}')) {
    throw new Error('For multiple registrations use EMAIL with {id}, e.g. atlas+{id}@example.test');
  }
  if (config.email && config.customerId && vus * iterations > 1 && config.customerId !== 'auto') {
    throw new Error('Use CUSTOMER_ID=auto for multiple registrations');
  }
  if (config.amount !== undefined && !(Number.isFinite(config.amount) && config.amount > 0)) {
    throw new Error('AMOUNT must be positive');
  }
  if (config.transferStep !== undefined && !(Number.isFinite(config.transferStep) && config.transferStep >= 0)) {
    throw new Error('TRANSFER_STEP must be zero or positive');
  }
  if (config.fromAccountId && config.fromAccountId.toLowerCase() === config.toAccountId.toLowerCase()) {
    throw new Error('Choose different source and destination accounts');
  }
  return {
    scenarios: {
      job: { executor: 'per-vu-iterations', vus, iterations, maxDuration: __ENV.MAX_DURATION || '10m' },
    },
    systemTags: ['method', 'name', 'status', 'scenario', 'error_code', 'expected_response'],
    thresholds: {
      checks: ['rate==1'],
      http_req_failed: ['rate==0'],
      iterations: ['count>=' + vus * iterations],
    },
  };
}

export function expect(value, description) {
  if (!check(value, { [description]: result => Boolean(result) })) fail(description);
}

// Keep dynamic IDs out of metric names and never log credentials or response bodies.
export function request(config, method, path, status = 200, body) {
  const headers = {};
  if (config.token) headers.Authorization = 'Bearer ' + config.token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const route = path.split('?')[0].replace(/\/by-keycloak\/[^/]+/, '/by-keycloak/:id');
  const name = method + ' ' + route.replace(/\/[\da-f-]{36}(?=\/|$)/gi, '/:id');
  const response = http.request(method, config.url.replace(/\/+$/, '') + path,
    body === undefined ? null : JSON.stringify(body), {
      headers, redirects: 0, timeout: __ENV.REQUEST_TIMEOUT || '15s', tags: { name },
    });
  const label = name + ' returns ' + status;
  if (!check(response, { [label]: r => r.status === status })) {
    fail(name + ' expected ' + status + ', got ' + response.status);
  }
  if (status === 204) return;
  if (path === '/health') return expect(response.body === 'Healthy', 'service is healthy');
  if (path === '/') return expect(response.body.includes('<html'), 'web page loaded');
  expect((response.headers['Content-Type'] || '').includes('json'), name + ' returns JSON');
  let data;
  try {
    data = response.json();
  } catch {
    expect(false, name + ' contains valid JSON');
  }
  expect(data != null, name + ' contains a result');
  return data;
}
