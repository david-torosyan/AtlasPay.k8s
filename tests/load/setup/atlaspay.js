import http from 'k6/http';
import { check, sleep } from 'k6';

const profile = __ENV.PROFILE || 'smoke';
const target = __ENV.APP || 'all';
const web = 'http://web.atlaspay.svc.cluster.local:8080';
const services = ['web', 'identity', 'finance', 'notification'];
const token = (__ENV.CUSTOMER_TOKEN || '').trim();
if (!['smoke', 'customer'].includes(profile) || !['all', ...services].includes(target)) {
    throw new Error('Unknown profile or application.');
}
if (profile === 'customer' && !token) {
    throw new Error('The customer profile requires a test customer access token.');
}

const routes = [];
function add(app, name, url, validate, authenticated = false) {
    if (target === 'all' || target === app) {
        routes.push({ app, name, url, validate, authenticated });
    }
}

if (profile === 'smoke') {
    for (const app of services) {
        const host = app === 'web' ? web : `http://${app}-api.atlaspay.svc.cluster.local:8080`;
        add(app, app + '-health', host + '/health', r => r.body === 'Healthy');
    }
}
add('web', 'web-config', web + '/api/config', r => Boolean(r.json('applicationName')));
if (profile === 'customer') {
    add('identity', 'profile', web + '/api/profile', r => Boolean(r.json('customerId')), true);
    add('finance', 'accounts', web + '/gateway/finance/api/accounts', r => Array.isArray(r.json()), true);
    add('notification', 'channels', web + '/gateway/notification/api/notification-channels',
        r => Array.isArray(r.json()), true);
}

// Evaluate the latency budget separately so a slow route cannot hide behind fast probes.
const thresholds = { checks: ['rate==1'], http_req_failed: ['rate<0.01'] };
for (const route of routes) {
    thresholds['http_req_duration{name:' + route.name + '}'] = ['p(95)<500'];
    thresholds['http_reqs{name:' + route.name + '}'] = ['count>0'];
}
export const options = {
    vus: Number(__ENV.VUS || 2),
    duration: (__ENV.SECONDS_TO_RUN || '30') + 's',
    gracefulStop: '30s',
    thresholds,
    maxRedirects: 0,
    tags: { profile },
};

export default function () {
    for (const route of routes) {
        const tags = { app: route.app, name: route.name };
        const headers = route.authenticated ? { Authorization: 'Bearer ' + token } : {};
        const response = http.get(route.url, { headers, tags, timeout: '5s' });
        let valid = false;
        try {
            valid = response.status === 200 && route.validate(response);
        } catch (_) {
            // Invalid JSON fails this check without logging customer data.
        }
        check(response, { [route.name + ' returned expected data']: () => valid }, tags);
        if (!valid && __ITER === 0 && __VU === 1) {
            console.warn(route.name + ' failed, HTTP ' + response.status);
        }
    }
    sleep(1);
}
