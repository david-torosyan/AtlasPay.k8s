import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
    vus: 5,
    duration: '30s',

    thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<500'],
        checks: ['rate==1'],
    },
};

const BASE_URL = 'http://finance-api.atlaspay.svc.cluster.local:8080';

export default function () {
    const response = http.get(`${BASE_URL}/health`);

    check(response, {
        'status is 200': (r) => r.status === 200,
    });

    sleep(1);
}